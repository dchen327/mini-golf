import { type Ball, type Hole, type Tuning, type Vec, type World, CUP_R, DT, launchSpeed, moving, newBall, newWorld, shoot, step } from '../sim/physics.ts'
import type { AceMap } from '../sim/analyze.ts'
import { HOLES } from '../sim/holes.ts'
import * as draw from './draw.ts'
import { sound, unlockSound } from './sound.ts'

export interface GameState {
  index: number
  strokes: number
  /** Best score per hole, 0 if not finished. */
  best: number[]
  done: boolean
  demo: boolean
  /** Aiming, or the ball is rolling. */
  busy: boolean
  map: AceMap | null
}

interface Aim { angle: number; power: number }
interface Bit { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }

const DEAD_ZONE = 14
/** A mouse or trackpad must travel this much further than a finger for the same shot. */
const MOUSE_TRAVEL = 1.4
const CONFETTI = ['#ffd23f', '#ef3d64', '#3da9fc', '#fff', '#b15cff']

export class Game {
  state: GameState = { index: 0, strokes: 0, best: HOLES.map(() => 0), done: false, demo: false, busy: false, map: null }

  private hole: Hole = HOLES[0]
  private world: World
  private ball: Ball
  private prev: Vec
  private ticks = 0
  private leftover = 0
  private lastFrame = 0
  private frame = 0

  private drag: { id: number; from: Vec; to: Vec; travel: number } | null = null
  private ghost: { path: Vec[]; aim: Aim } | null = null
  private recording: Vec[] | null = null
  private streak: Vec[] = []
  private bits: Bit[] = []
  private sinkAge = 0
  private shake = 0
  private onPad = false
  private demoAim: Aim | null = null
  private demoCount = 0

  private scale = 1
  private origin = { x: 0, y: 0 }
  private course = document.createElement('canvas')
  private mapLayer: HTMLCanvasElement | null = null
  private showMap = false
  private worker: Worker | null = null

  private canvas: HTMLCanvasElement
  private tuning: Tuning
  private onChange: (s: GameState) => void

  constructor(canvas: HTMLCanvasElement, tuning: Tuning, onChange: (s: GameState) => void) {
    this.canvas = canvas
    this.tuning = tuning
    this.onChange = onChange
    this.world = newWorld(this.hole, tuning)
    this.ball = newBall(this.hole.tee)
    this.prev = this.hole.tee
    canvas.addEventListener('pointerdown', this.down)
    canvas.addEventListener('pointermove', this.move)
    canvas.addEventListener('pointerup', this.up)
    canvas.addEventListener('pointercancel', this.cancel)
    window.addEventListener('resize', this.resize)
    this.resize()
    this.frame = requestAnimationFrame(this.tick)
  }

  destroy() {
    cancelAnimationFrame(this.frame)
    this.worker?.terminate()
    this.canvas.removeEventListener('pointerdown', this.down)
    this.canvas.removeEventListener('pointermove', this.move)
    this.canvas.removeEventListener('pointerup', this.up)
    this.canvas.removeEventListener('pointercancel', this.cancel)
    window.removeEventListener('resize', this.resize)
  }

  // ---- Controls used by the interface ----

  load(index: number) {
    this.hole = HOLES[index]
    this.world = newWorld(this.hole, this.tuning)
    this.ghost = null
    this.ticks = 0
    this.demoCount = 0
    this.set({ index })
    this.paintCourse()
    this.retry()
    this.refreshMap()
  }

  /** Back to the tee, keeping the trail of the last tee shot. */
  retry() {
    this.ball = newBall(this.hole.tee)
    this.prev = this.hole.tee
    this.drag = this.recording = this.demoAim = null
    this.streak = []
    this.sinkAge = 0
    this.set({ strokes: 0, done: false, demo: false, busy: false })
  }

  setTuning(tuning: Tuning) {
    this.tuning = tuning
    this.world = newWorld(this.hole, tuning)
    this.refreshMap()
  }

  setShowMap(on: boolean) {
    this.showMap = on
    this.refreshMap()
  }

  /** Play a winning shot. Each press shows a different way in. */
  playAce() {
    const ways = this.state.map?.ways.slice(0, 5)
    if (!ways?.length) return
    unlockSound()
    this.retry()
    this.demoAim = ways[this.demoCount++ % ways.length].best
    this.set({ demo: true, busy: true })
  }

  private set(change: Partial<GameState>) {
    this.state = { ...this.state, ...change }
    this.onChange(this.state)
  }

  private refreshMap() {
    this.worker?.terminate()
    this.worker = null
    this.mapLayer = null
    this.set({ map: null })
    if (!this.showMap) return
    this.worker = new Worker(new URL('./analyze.worker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = (e: MessageEvent<AceMap>) => {
      this.set({ map: e.data })
      this.paintMap()
    }
    this.worker.postMessage({ hole: this.hole, tuning: this.tuning })
  }

  // ---- Aiming: pull back from anywhere, let go to shoot ----

  private get maxPull() {
    return Math.min(170, this.canvas.clientWidth * 0.42)
  }

  private get aim(): Aim | null {
    if (!this.drag) return null
    const dx = this.drag.from.x - this.drag.to.x, dy = this.drag.from.y - this.drag.to.y
    const len = Math.hypot(dx, dy) / this.drag.travel
    if (len < DEAD_ZONE) return null
    return { angle: Math.atan2(dy, dx), power: Math.min(1, (len - DEAD_ZONE) / (this.maxPull - DEAD_ZONE) + 0.02) }
  }

  private down = (e: PointerEvent) => {
    unlockSound()
    if (this.drag || this.state.demo || this.ball.sunk || moving(this.ball)) return
    this.canvas.setPointerCapture(e.pointerId)
    const p = { x: e.clientX, y: e.clientY }
    this.drag = { id: e.pointerId, from: p, to: p, travel: e.pointerType === 'mouse' ? MOUSE_TRAVEL : 1 }
    this.set({ busy: true })
  }
  private move = (e: PointerEvent) => {
    if (this.drag?.id === e.pointerId) this.drag.to = { x: e.clientX, y: e.clientY }
  }
  private up = (e: PointerEvent) => {
    if (this.drag?.id !== e.pointerId) return
    this.move(e)
    const aim = this.aim
    this.drag = null
    if (!aim) { this.set({ busy: false }); return }
    this.set({ strokes: this.state.strokes + 1 })
    this.launch(aim)
  }
  private cancel = () => {
    if (this.drag) this.set({ busy: false })
    this.drag = null
  }

  private launch(aim: Aim) {
    const v = launchSpeed(aim.power, this.tuning)
    this.ball.vx = Math.cos(aim.angle) * v
    this.ball.vy = Math.sin(aim.angle) * v
    if (this.state.strokes === 1 && !this.state.demo) {
      this.recording = [{ x: this.ball.x, y: this.ball.y }]
      this.ghost = { path: this.recording, aim }
    }
    sound.putt(aim.power)
  }

  // ---- Simulation ----

  private tick = (now: number) => {
    const dt = Math.min(0.1, (now - (this.lastFrame || now)) / 1000)
    this.lastFrame = now
    this.leftover += dt
    while (this.leftover >= DT) {
      this.leftover -= DT
      this.advance()
    }
    this.animate(dt)
    this.render()
    this.frame = requestAnimationFrame(this.tick)
  }

  private advance() {
    const b = this.ball
    const time = this.ticks * DT
    // A demo shot waits for a moment when it really will go in.
    if (this.demoAim && this.ticks % 4 === 0 && shoot(this.world, this.hole.tee, this.demoAim.angle, this.demoAim.power, time).sunk) {
      this.launch(this.demoAim)
      this.demoAim = null
    }
    const was = moving(b)
    this.prev = { x: b.x, y: b.y }
    step(this.world, b, time, this.hit)
    this.ticks++
    const is = moving(b)
    if (is) {
      this.drag = null
      if (this.ticks % 4 === 0) {
        this.streak.push({ x: b.x, y: b.y })
        if (this.streak.length > 14) this.streak.shift()
        this.recording?.push({ x: b.x, y: b.y })
      }
      const onPad = this.hole.pads.some((p) => Math.hypot(b.x - p.c.x, b.y - p.c.y) < p.h / 2)
      if (onPad && !this.onPad) { sound.boost(); navigator.vibrate?.(20) }
      this.onPad = onPad
    } else if (was) {
      this.recording = null
      if (b.sunk) this.sunk()
      else if (this.state.demo) this.retry()
      else this.set({ busy: false })
    }
  }

  private hit = (impact: number, x: number, y: number) => {
    const strength = Math.min(1, impact / (260 * this.tuning.pace))
    if (strength < 0.03) return
    sound.wall(strength)
    if (strength > 0.25) navigator.vibrate?.(Math.round(12 * strength))
    this.shake = Math.max(this.shake, strength > 0.5 ? strength * 0.8 : 0)
    for (let i = 0; i < 7 * strength; i++) this.burst(x, y, 35 * strength, '#fff6d8', 0.7)
  }

  private burst(x: number, y: number, speed: number, color: string, size: number) {
    const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random())
    this.bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color, size })
  }

  private sunk() {
    sound.sink()
    navigator.vibrate?.(35)
    const { strokes, best, index, demo } = this.state
    if (demo) {
      window.setTimeout(() => { if (this.state.demo && this.ball.sunk) this.retry() }, 900)
      return
    }
    if (strokes === 1) {
      sound.ace()
      for (let i = 0; i < 70; i++) this.burst(this.hole.cup.x, this.hole.cup.y, 60, CONFETTI[i % CONFETTI.length], 1.4)
    }
    this.set({ done: true, busy: false, best: best.map((s, i) => (i === index && (!s || strokes < s) ? strokes : s)) })
  }

  private animate(dt: number) {
    if (this.ball.sunk) this.sinkAge += dt
    if (!moving(this.ball)) this.streak.shift()
    this.shake *= Math.exp(-14 * dt)
    for (const p of this.bits) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= Math.exp(-3 * dt)
      p.vy *= Math.exp(-3 * dt)
      p.life -= dt * (p.size > 1 ? 0.8 : 3)
    }
    this.bits = this.bits.filter((p) => p.life > 0)
  }

  // ---- Drawing ----

  private resize = () => {
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    this.canvas.width = w * dpr
    this.canvas.height = h * dpr
    const top = 84, bottom = 104
    const s = Math.min((w - 20) / draw.COURSE_W, (h - top - bottom) / draw.COURSE_H)
    this.scale = s * dpr
    this.origin = { x: ((w - draw.COURSE_W * s) / 2) * dpr, y: (top + (h - top - bottom - draw.COURSE_H * s) / 2) * dpr }
    this.paintCourse()
    this.paintMap()
  }

  private layer(canvas: HTMLCanvasElement) {
    canvas.width = this.canvas.width
    canvas.height = this.canvas.height
    const c = canvas.getContext('2d')!
    c.setTransform(this.scale, 0, 0, this.scale, this.origin.x, this.origin.y)
    return c
  }
  private paintCourse() {
    draw.drawCourse(this.layer(this.course), this.hole)
  }
  private paintMap() {
    if (!this.state.map) return
    const canvas = document.createElement('canvas')
    draw.drawAceMap(this.layer(canvas), this.hole.tee, this.state.map)
    this.mapLayer = canvas
  }

  private render() {
    const c = this.canvas.getContext('2d')!
    const { hole, ball: b, state } = this
    const time = (this.ticks - 1) * DT + this.leftover
    const f = this.leftover / DT
    const at = { x: this.prev.x + (b.x - this.prev.x) * f, y: this.prev.y + (b.y - this.prev.y) * f }

    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, this.canvas.width, this.canvas.height)
    const sx = (Math.random() - 0.5) * this.shake * this.scale, sy = (Math.random() - 0.5) * this.shake * this.scale
    c.drawImage(this.course, sx, sy)
    c.setTransform(this.scale, 0, 0, this.scale, this.origin.x + sx, this.origin.y + sy)
    c.lineCap = c.lineJoin = 'round'

    draw.drawPads(c, hole, time)
    draw.drawCup(c, hole.cup)

    const aim = this.aim
    const pull = (this.maxPull * (this.canvas.width / this.canvas.clientWidth)) / this.scale
    const onTee = state.strokes === 0 && !state.demo && !moving(b)
    if (onTee && this.mapLayer) {
      c.save()
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.drawImage(this.mapLayer, 0, 0)
      c.restore()
      if (aim) draw.drawMapCursor(c, hole.tee, aim.angle, aim.power)
    }
    if (onTee && this.ghost) {
      draw.drawGhost(c, this.ghost.path)
      if (aim) draw.drawLastPull(c, hole.tee, this.ghost.aim.angle, this.ghost.aim.power, pull)
    }

    if (!b.sunk && !moving(b) && !aim && !state.demo) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 4)
      c.beginPath()
      c.arc(at.x, at.y, 5 + pulse, 0, 7)
      c.fillStyle = `rgba(255,255,255,${0.22 + 0.12 * pulse})`
      c.fill()
    }
    draw.drawStreak(c, this.streak)
    if (aim) draw.drawAim(c, at, aim.angle, aim.power, pull)
    if (b.sunk) {
      const k = Math.min(1, this.sinkAge / 0.22)
      if (k < 1) draw.drawBall(c, { x: b.x + (hole.cup.x - b.x) * k, y: b.y + (hole.cup.y - b.y) * k }, 1 - 0.5 * k)
    } else draw.drawBall(c, at, 1)

    draw.drawSpinners(c, hole, time)
    const near = Math.hypot(b.x - hole.cup.x, b.y - hole.cup.y)
    draw.drawFlag(c, hole.cup, Math.max(0, Math.min(1, (CUP_R + 22 - near) / 14)), time)

    for (const p of this.bits) {
      c.globalAlpha = Math.min(1, p.life * 2)
      c.fillStyle = p.color
      c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
    }
    c.globalAlpha = 1
  }
}
