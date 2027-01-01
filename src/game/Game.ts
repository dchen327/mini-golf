import { bestTimes, saveTime } from '../played.ts'
import { type Ball, BALL_R, type Hole, type Tuning, type Vec, type World, CUP_R, cannonAngle, DT, launchSpeed, moving, newBall, newWorld, shoot, step } from '../sim/physics.ts'
import { type RatedMap, loadShots, savedShots } from '../sim/shots.ts'
import { Trail, easiest } from '../sim/review.ts'
import { COURSE } from '../sim/course.ts'
import { PRACTICE } from '../sim/practice.ts'
import * as draw from './draw.ts'
import { sound, unlockSound } from './sound.ts'

export interface GameState {
  index: number
  /** Shots taken since the clock started. */
  tries: number
  /** The race clock, in tenths of a second. */
  tenths: number
  /** Best time per hole in tenths, 0 if not aced yet. */
  best: number[]
  done: boolean
  /** Aiming, or the ball is rolling. */
  busy: boolean
  aiming: boolean
  map: RatedMap | null
  /** Winning shots are switched on, for this hole only. */
  revealed: boolean
  /** After an ace: looking at the winning paths, with the result kept. */
  review: boolean
  /** Which tutorial hole this is, counting from 1. 0 on the real course. */
  practice: number
  /** What was off about the last tutorial shot. */
  tip: '' | 'more' | 'less' | 'aim'
}

interface Aim { angle: number; power: number }
interface Bit { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }

/** How far off a pull can be and still snap to a winning shot, when those are showing. */
const SNAP = { angle: Math.PI / 60, power: 0.05 }
const DEAD_ZONE = 14
/** A mouse or trackpad must travel this much further than a finger for the same shot. */
const MOUSE_TRAVEL = 1.4
const CONFETTI = ['#ffd23f', '#ef3d64', '#3da9fc', '#fff', '#b15cff']

/** How much of a slip is left after each tick: nearly gone after a fifth of a second. */
const SLIP = Math.exp(-DT * 15)

export class Game {
  state: GameState = { index: 0, tries: 0, tenths: 0, best: bestTimes(), done: false, busy: false, aiming: false, map: null, revealed: false, review: false, practice: 0, tip: '' }

  /** Called with the level's number the moment a ball drops. */
  onAce: ((index: number) => void) | null = null

  private hole: Hole = COURSE[0]
  private world: World
  private ball: Ball
  private prev: Vec
  /** How far the ball is drawn from where it really is. A ball that lands on top of a wall is pushed off it at once, and a rail pulls one in from the edge of its ring, so this lets it be seen sliding across. */
  private slip: Vec = { x: 0, y: 0 }
  private ticks = 0
  /** Holes with a hoop start their moving parts over on every shot, so a miss never means waiting for the gap to come round again. This is when they last did. */
  private since = 0
  /** How far the hoops still have to turn back, just for show. */
  private back = 0
  private get now() { return (this.ticks - this.since) * DT }
  private leftover = 0
  private lastFrame = 0
  private frame = 0

  private drag: { id: number; from: Vec; to: Vec; travel: number } | null = null
  /** The path of the last shot. Where it was pulled from is left for the player to remember. */
  private ghost: Vec[] | null = null
  private recording: Trail | null = null
  private last: Aim = { angle: 0, power: 0 }
  private streak: Vec[] = []
  private bits: Bit[] = []
  private sinkAge = 0
  /** How far open each one-way door is, 0-1. */
  private swing: number[] = []
  /** How far each cannon has sprung back from its last shot, 0-1. */
  private recoil: number[] = []
  /** The same for trampolines. */
  private squash: number[] = []
  /** Which way each pool or beach ball has rolled round. */
  private turns: draw.Turn[] = []
  /** How brightly each peg is still glowing from a hit, 0-1. */
  private lit: number[] = []
  /** When a peg last rang. */
  private rang = 0
  private onPad = false

  private scale = 1
  private origin = { x: 0, y: 0 }
  private course = document.createElement('canvas')
  private mapLayer: HTMLCanvasElement | null = null
  /** The pull as last drawn. */
  private seen: Aim | null = null
  /** Winning paths to show in a review. */
  private paths: Vec[][] = []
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
    this.slip = { x: 0, y: 0 }
    canvas.addEventListener('pointerdown', this.down)
    canvas.addEventListener('pointermove', this.move)
    canvas.addEventListener('pointerup', this.up)
    canvas.addEventListener('pointercancel', this.cancel)
    window.addEventListener('resize', this.resize)
    this.resize()
    this.frame = requestAnimationFrame(this.tick)
    void loadShots().catch(() => {})
  }

  destroy() {
    this.state.revealed = false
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
    this.set({ index, practice: 0 })
    this.open(COURSE[index])
  }

  /** Play a tutorial hole, counting from 1. */
  practice(n: number) {
    this.set({ practice: n, tip: '' })
    this.open(PRACTICE[n - 1].hole)
  }

  private open(hole: Hole) {
    this.hole = hole
    this.world = newWorld(this.hole, this.tuning)
    this.ghost = this.drag = null
    this.bits = this.swing = this.recoil = this.squash = this.lit = []
    this.set({ revealed: false })
    this.paintCourse()
    this.restart()
    void this.refreshMap()
  }

  /** Start the hole and its clock again, with moving parts in the same place every time. */
  restart() {
    this.ticks = this.since = this.back = 0
    this.toTee()
    this.recording = null
    this.paths = []
    this.set({ tries: 0, tenths: 0, done: false, review: false })
  }

  /** Every shot is from the tee. The clock keeps running. */
  private toTee() {
    const o = this.hole.hoops?.[0]
    if (o) {
      const turned = (this.now / o.period) * Math.PI * 2
      this.back = Math.atan2(Math.sin(turned), Math.cos(turned))
      this.since = this.ticks
    }
    this.ball = newBall(this.hole.tee)
    this.prev = this.hole.tee
    this.slip = { x: 0, y: 0 }
    this.streak = []
    this.turns = []
    this.sinkAge = 0
    this.set({ busy: !!this.drag })
  }

  setShowMap(on: boolean) {
    this.set({ revealed: on })
    void this.refreshMap()
  }

  /** Show how else the hole just aced could be won. The result stays until the next hole or another go. */
  async setReview(on: boolean) {
    if (!this.state.done) return
    this.set({ review: on })
    if (!on || this.paths.length) return
    const { hole, tuning } = this
    const saved = await savedShots(hole, tuning)
    if (!saved || hole !== this.hole || !this.state.review) return
    // Only shots with a patch on the winning shots circle: the rest are too small to aim for.
    const shown = draw.clearPatches(saved), seen = saved.routes.filter(({ best }) => shown[Math.round((best.angle / (Math.PI * 2)) * saved.angles) % saved.angles * saved.powers + Math.round(best.power * saved.powers) - 1])
    this.paths = easiest(hole, tuning, seen, this.ghost ?? [], this.ball.used).map((p) => p.path)
  }

  private set(change: Partial<GameState>) {
    this.state = { ...this.state, ...change }
    this.onChange(this.state)
  }

  /** Saved winning shots if there are any, otherwise work them out in the background. */
  private async refreshMap() {
    this.worker?.terminate()
    this.worker = null
    this.mapLayer = null
    this.set({ map: null })
    if (!this.state.revealed) return
    const { hole, tuning } = this
    const saved = await savedShots(hole, tuning)
    // The player may have moved on while the file loaded.
    if (!this.state.revealed || hole !== this.hole || tuning !== this.tuning || this.worker || this.state.map) return
    if (saved) {
      this.set({ map: saved })
      this.paintMap()
      return
    }
    this.worker = new Worker(new URL('./analyze.worker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = (e: MessageEvent<RatedMap>) => {
      this.set({ map: e.data })
      this.paintMap()
    }
    this.worker.postMessage({ hole, tuning })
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

  /**
   * With the winning shots showing, a pull that's nearly right snaps to the closest one.
   * Tried at this very moment, so it's also right for holes with moving parts.
   */
  private snap(aim: Aim): { aim: Aim; wins: boolean } {
    const { map } = this.state
    // With pegs about, nobody can promise a win.
    if (!map || !this.mapLayer || this.hole.pegs) return { aim, wins: false }
    const sinks = (a: Aim) => shoot(this.world, this.hole.tee, a.angle, a.power, this.now).sunk
    if (sinks(aim)) return { aim, wins: true }
    const { angles, powers, wins } = map, near: { aim: Aim; off: number }[] = []
    const i0 = Math.round((aim.angle / (Math.PI * 2)) * angles), j0 = Math.round(aim.power * powers) - 1
    const wide = Math.ceil((SNAP.angle / (Math.PI * 2)) * angles), deep = Math.ceil(SNAP.power * powers)
    for (let i = i0 - wide; i <= i0 + wide; i++) for (let j = Math.max(0, j0 - deep); j <= Math.min(powers - 1, j0 + deep); j++) {
      if (!wins[((i + angles) % angles) * powers + j]) continue
      const a = { angle: (i / angles) * Math.PI * 2, power: (j + 1) / powers }
      const off = Math.hypot((a.angle - aim.angle) / SNAP.angle, (a.power - aim.power) / SNAP.power)
      if (off < 1) near.push({ aim: a, off })
    }
    near.sort((a, b) => a.off - b.off)
    // Only a few, to keep phones smooth.
    for (const n of near.slice(0, 6)) if (sinks(n.aim)) return { aim: n.aim, wins: true }
    return { aim, wins: false }
  }

  private down = (e: PointerEvent) => {
    unlockSound()
    // You can start the next pull while the ball is still rolling.
    if (this.drag || this.ball.sunk) return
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
    let aim = this.aim
    this.drag = null
    // Lifting a finger nudges it a little. With winning shots showing, play the shot that was on screen.
    if (aim && this.mapLayer) {
      const seen = this.seen
      if (seen && Math.abs(Math.sin((aim.angle - seen.angle) / 2)) < 0.04 && Math.abs(aim.power - seen.power) < 0.06) aim = seen
      aim = this.snap(aim).aim
    }
    this.seen = null
    if (moving(this.ball) || this.ball.sunk) return
    if (!aim) { this.set({ busy: false }); return }
    this.set({ tries: this.state.tries + 1 })
    this.last = aim
    this.launch(aim)
  }
  private cancel = () => {
    if (this.drag) this.set({ busy: moving(this.ball) })
    this.drag = null
  }

  private launch(aim: Aim) {
    const v = launchSpeed(aim.power, this.tuning)
    this.ball.boosted = this.ball.age = this.ball.used = 0
    this.ball.luck = Math.floor(Math.random() * 2 ** 31)
    this.ball.vx = Math.cos(aim.angle) * v
    this.ball.vy = Math.sin(aim.angle) * v
    this.recording = new Trail()
    this.recording.add(this.ball)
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
    const time = this.now
    const was = moving(b)
    this.prev = { x: b.x, y: b.y }
    const { air, tube, kicks, pressed, gun, ride, warped, broken, tilts, r, split, id } = b, others = b.twins.filter(moving), speeds = b.loose.map((o) => Math.hypot(o.vx, o.vy)), sunken = b.loose.map((o) => o.gone), spots = b.loose.map((o) => ({ x: o.x, y: o.y }))
    const speed = Math.hypot(b.vx, b.vy)
    const plinks = b.plinks + b.twins.reduce((n, t) => n + t.plinks, 0)
    step(this.world, b, time, this.hit)
    if (this.hole.pegs) this.plink(b.plinks + b.twins.reduce((n, t) => n + t.plinks, 0) - plinks)
    this.slip.x *= SLIP
    this.slip.y *= SLIP
    if (tube <= 0 && b.tube <= 0 && b.warped === warped && b.id === id) {
      const dx = b.x - this.prev.x - b.vx * DT, dy = b.y - this.prev.y - b.vy * DT
      if (Math.hypot(b.x - this.prev.x, b.y - this.prev.y) > Math.max(speed, Math.hypot(b.vx, b.vy)) * DT + 1) {
        this.slip.x -= dx
        this.slip.y -= dy
        this.prev = { x: b.x - b.vx * DT, y: b.y - b.vy * DT }
      }
    }
    if (gun && !b.gun) this.fire(gun - 1, time)
    else if (b.air > air) {
      const i = this.hole.trampolines?.findIndex((o) => Math.hypot(b.x - o.c.x, b.y - o.c.y) < o.r + 3) ?? -1
      if (b.fly < 0.2) {
        // Skipping over a pond: a plip, and rings where it touched.
        sound.skip()
        navigator.vibrate?.(8)
        for (let k = 0; k < 9; k++) this.burst(b.x, b.y, 34, k % 2 ? '#fff' : '#a8f0f4', 1.1)
      } else if (i < 0) sound.jump()
      else {
        sound.boing()
        navigator.vibrate?.(20)
        this.squash = [...this.squash]
        this.squash[i] = 1
      }
    }
    if (b.warped && !warped) { sound.portal(); navigator.vibrate?.(15); this.streak = []; this.prev = { x: b.x, y: b.y } }
    if (b.broken !== broken && this.hole.panes![b.broken.findIndex((x, i) => x && !broken[i])]?.brick) {
      sound.crumble()
      navigator.vibrate?.(25)
      for (let i = 0; i < 22; i++) this.burst(b.x, b.y - 3, 50, i % 3 ? '#f0783c' : '#8a3517', 1.6)
    } else if (b.broken !== broken) {
      sound.smash()
      navigator.vibrate?.(35)
      for (let i = 0; i < 26; i++) this.burst(b.x, b.y, 60, i % 3 ? '#d8f4ff' : '#fff', 1.3)
    }
    if (b.tilts.some((t, i) => Math.abs(t) === 1 && Math.abs(tilts[i] ?? -1) < 1)) { sound.thud(); navigator.vibrate?.(20) }
    if (b.ride > ride) { sound.clank(); navigator.vibrate?.(15) }
    if (b.ride && this.ticks % 5 === 0) { sound.grind(); this.burst(b.x, b.y, 34, this.ticks % 10 ? '#ffd23f' : '#fff', 1.1) }
    if (b.pressed !== pressed) { sound.button(); navigator.vibrate?.(20) }
    if (b.kicks > kicks) { sound.kick(); navigator.vibrate?.(20) }
    b.loose.forEach((o, i) => {
      const from = spots[i] ?? this.hole.balls![i].c
      this.turns[i] = draw.roll(this.turns[i] ?? draw.UPRIGHT, o.x - from.x, o.y - from.y, o.r)
      const before = speeds[i] ?? 0, now = Math.hypot(o.vx, o.vy)
      if (now > before + 4) { sound.knock(this.hole.balls![i].weight < 0.5); navigator.vibrate?.(12) }
      if (o.gone && !sunken[i]) { sound.splash(); for (let k = 0; k < 14; k++) this.burst(o.x, o.y, 34, k % 2 ? '#fff' : '#8fd0ff', 1.2) }
    })
    if (b.r < r) { sound.shrink(); navigator.vibrate?.(12); for (let k = 0; k < 12; k++) this.burst(b.x, b.y, 24, k % 2 ? '#eaf4ff' : '#2f7df0', 1.1) }
    if (b.split && !split) { sound.split(); navigator.vibrate?.(15) }
    // One of the three has stopped, and the shot carries on as another.
    if (b.id !== id) { this.prev = { x: b.x, y: b.y }; this.slip = { x: 0, y: 0 }; this.streak = [] }
    for (const t of others) if (t.lost && !b.lost) { sound.splash(); for (let k = 0; k < 12; k++) this.burst(t.x, t.y, 34, k % 2 ? '#fff' : '#8fd0ff', 1.2) }
    if (b.tube > tube) { if (b.gun) sound.fuse(); else sound.pipe(); this.streak = [] }
    this.hole.doors?.forEach((d, i) => {
      const ux = Math.cos(d.angle), uy = Math.sin(d.angle)
      const past = (b.x - d.a.x) * ux + (b.y - d.a.y) * uy
      const along = Math.abs((b.x - (d.a.x + d.b.x) / 2) * uy - (b.y - (d.a.y + d.b.y) / 2) * ux)
      if (Math.abs(past) > 4 || along > Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y) / 2 || b.vx * ux + b.vy * uy <= 0 || b.air > 0) return
      if (!((this.swing[i] ?? 0) > 0.2)) sound.door()
      this.swing[i] = 1
    })
    if (b.lost) {
      sound.splash()
      for (let i = 0; i < 24; i++) this.burst(b.x, b.y, 40, i % 2 ? '#fff' : '#8fd0ff', 1.3)
    }
    this.ticks++
    const { done, tenths } = this.state
    if (!done && Math.floor(this.ticks * DT * 10) !== tenths) this.set({ tenths: Math.floor(this.ticks * DT * 10) })
    const is = moving(b)
    if (is) {
      if (this.ticks % 4 === 0 && b.tube <= 0) {
        this.streak.push({ x: b.x + this.slip.x, y: b.y + this.slip.y })
        if (this.streak.length > 14) this.streak.shift()
        this.recording?.add(b)
      }
      const onPad = this.hole.pads.some((p) => Math.hypot(b.x - p.c.x, b.y - p.c.y) < p.h / 2)
      if (onPad && !this.onPad) { sound.boost(); navigator.vibrate?.(20) }
      this.onPad = onPad
    } else if (was) {
      this.ghost = this.recording?.path(b.id) ?? null
      this.recording = null
      if (b.sunk) this.sunk()
      else {
        this.toTee()
        if (this.state.practice) this.set({ tip: this.judge() })
      }
    }
  }

  /** Light up and ring whatever pegs were just hit. Higher up the course, higher the note. */
  private plink(hits: number) {
    if (hits <= 0) return
    const { tee, cup, pegs } = this.hole, balls = [this.ball, ...this.ball.twins]
    const near = pegs!.map((p, i) => ({ i, far: Math.min(...balls.filter((t) => t.plinks && !t.sunk).map((t) => Math.hypot(t.x - p.c.x, t.y - p.c.y))) - p.r })).sort((a, b) => a.far - b.far)
    this.lit = [...this.lit]
    for (const { i } of near.slice(0, hits)) this.lit[i] = 1
    // Spaced out a little, or a full board rattles.
    if (Math.abs(this.ticks - this.rang) < 14) return
    this.rang = this.ticks
    sound.plink((tee.y - pegs![near[0].i].c.y) / (tee.y - cup.y))
  }

  /** What to change about a tutorial shot that missed. */
  private judge() {
    const { shot } = PRACTICE[this.state.practice - 1], off = this.last.angle - shot.angle
    if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > 0.12) return 'aim'
    return this.last.power < shot.power ? 'more' : 'less'
  }

  private fire(i: number, time: number) {
    sound.boom()
    navigator.vibrate?.(45)
    this.recoil = [...this.recoil]
    this.recoil[i] = 1
    const o = this.hole.cannons![i], a = cannonAngle(o, time), x = o.c.x + Math.cos(a) * 13, y = o.c.y + Math.sin(a) * 13
    for (let k = 0; k < 26; k++) {
      this.burst(x, y, 26, k % 5 ? ['#fff', '#e8e8ee', '#cfd3de'][k % 3] : '#ffb03a', 2.6)
      const p = this.bits[this.bits.length - 1], push = 50 * Math.random()
      p.vx += Math.cos(a) * push
      p.vy += Math.sin(a) * push
    }
  }

  private hit = (impact: number, x: number, y: number) => {
    const strength = Math.min(1, impact / (260 * this.tuning.pace))
    if (strength < 0.03) return
    sound.wall(strength)
    if (strength > 0.25) navigator.vibrate?.(Math.round(12 * strength))
    for (let i = 0; i < 7 * strength; i++) this.burst(x, y, 35 * strength, '#fff6d8', 0.7)
  }

  private burst(x: number, y: number, speed: number, color: string, size: number) {
    const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random())
    this.bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color, size })
  }

  private sunk() {
    sound.sink()
    navigator.vibrate?.(35)
    const { tenths, best, index, practice } = this.state
    this.drag = null
    sound.ace()
    for (let i = 0; i < 70; i++) this.burst(this.hole.cup.x, this.hole.cup.y, 60, CONFETTI[i % CONFETTI.length], 1.4)
    if (!practice && (!best[index] || tenths < best[index])) saveTime(COURSE[index].name, Math.max(1, tenths))
    this.set({ done: true, busy: false, best: practice ? best : best.map((s, i) => (i === index && (!s || tenths < s) ? Math.max(1, tenths) : s)) })
    if (!practice) this.onAce?.(index)
  }

  private animate(dt: number) {
    if (this.state.aiming !== !!this.drag) this.set({ aiming: !!this.drag })
    if (this.ball.sunk) this.sinkAge += dt
    if (!moving(this.ball)) this.streak.shift()
    this.swing = this.swing.map((s) => s * Math.exp(-7 * dt))
    this.squash = this.squash.map((s) => (s ?? 0) * Math.exp(-6 * dt))
    this.lit = Array.from(this.lit, (s) => (s ?? 0) * Math.exp(-3 * dt))
    this.back *= Math.exp(-7 * dt)
    this.recoil = this.recoil.map((s) => (s ?? 0) * Math.exp(-6 * dt))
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
  /** The saved map is a grid, so a sliver can fall between its points. If the dot turns green on one, colour it in. */
  private addSpeck(aim: Aim) {
    const { map } = this.state
    if (!map || !this.mapLayer) return
    const i = ((Math.round((aim.angle / (Math.PI * 2)) * map.angles) % map.angles) + map.angles) % map.angles
    const k = i * map.powers + Math.max(0, Math.min(map.powers, Math.round(aim.power * map.powers)) - 1)
    if (map.wins[k]) return
    const found = map.wins.slice()
    found[k] = 1
    this.state = { ...this.state, map: { ...map, wins: found } }
    this.paintMap()
  }
  private paintMap() {
    if (!this.state.map) return
    const canvas = document.createElement('canvas')
    draw.drawAceMap(this.layer(canvas), this.hole.tee, this.state.map, !!this.hole.pegs)
    this.mapLayer = canvas
  }

  private render() {
    const c = this.canvas.getContext('2d')!
    const { hole, ball: b } = this
    const time = this.now - DT + this.leftover
    const f = this.leftover / DT
    const at = { x: this.prev.x + (b.x - this.prev.x) * f + this.slip.x, y: this.prev.y + (b.y - this.prev.y) * f + this.slip.y }

    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, this.canvas.width, this.canvas.height)
    c.drawImage(this.course, 0, 0)
    c.setTransform(this.scale, 0, 0, this.scale, this.origin.x, this.origin.y)
    c.lineCap = c.lineJoin = 'round'

    draw.drawSlopes(c, hole, time)
    draw.drawRipples(c, hole, time)
    draw.drawDiscs(c, hole, time)
    draw.drawMovers(c, hole, b, time)
    draw.drawDecks(c, hole, time, this.squash)
    draw.drawSeesaws(c, hole, b)
    draw.drawSwings(c, hole)
    draw.drawPrisms(c, hole)
    draw.drawHoops(c, hole, time, this.back)
    draw.drawPegs(c, hole, this.lit)
    draw.drawMagnets(c, hole, time)
    draw.drawPads(c, hole, time)
    draw.drawTargets(c, hole, time, b, this.tuning.pace)
    draw.drawPortals(c, hole, time)
    draw.drawCup(c, hole.cup)
    draw.drawLoose(c, hole, b, this.turns)

    this.seen = moving(b) || b.sunk ? null : this.aim
    const { aim, wins } = this.seen ? this.snap(this.seen) : { aim: null, wins: false }
    const pull = (this.maxPull * (this.canvas.width / this.canvas.clientWidth)) / this.scale
    const onTee = !moving(b) && !b.sunk
    if (onTee && this.mapLayer) {
      c.save()
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.drawImage(this.mapLayer, 0, 0)
      c.restore()
    }
    if (onTee && this.ghost) draw.drawGhost(c, this.ghost)

    if (!b.sunk && !moving(b) && !aim) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 4)
      c.beginPath()
      c.arc(at.x, at.y, 5 + pulse, 0, 7)
      c.fillStyle = `rgba(255,255,255,${0.22 + 0.12 * pulse})`
      c.fill()
    }
    if (this.state.practice && onTee && !this.drag) draw.drawLesson(c, at, PRACTICE[this.state.practice - 1].shot, pull, time)
    draw.drawStreak(c, this.streak)
    if (aim) draw.drawAim(c, at, aim.angle, aim.power, pull, wins)
    if (aim && wins) this.addSpeck(aim)
    if (aim && this.mapLayer) draw.drawMapDot(c, hole.tee, aim.angle, aim.power, wins)
    if (b.sunk) {
      const k = Math.min(1, this.sinkAge / 0.22)
      if (k < 1) draw.drawBall(c, { x: b.x + (hole.cup.x - b.x) * k, y: b.y + (hole.cup.y - b.y) * k }, 1 - 0.5 * k)
    } else if (b.tube <= 0 && b.air <= 0 && !b.ride) draw.drawBall(c, at, draw.heightScale(hole, at) * (b.r / BALL_R))
    // The other balls from a prism.
    for (const t of b.twins) if (!t.lost && t.tube <= 0) draw.drawBall(c, t, draw.heightScale(hole, t) * (t.r / BALL_R), t.air > 0 ? 0.5 : 0)

    draw.drawPanes(c, hole, b)
    draw.drawSpinners(c, hole, time)
    draw.drawWreckers(c, hole, time)
    draw.drawSliders(c, hole, time)
    draw.drawDoors(c, hole, time, this.swing)
    draw.drawGates(c, hole, b)
    draw.drawMills(c, hole, time)
    draw.drawCannons(c, hole, time, b.gun, b.tube, this.recoil)
    draw.drawGrinds(c, hole, time)
    // Over everything, so rails and cannons don't hide them.
    if (this.state.review) {
      draw.drawPaths(c, this.paths)
      if (this.ghost) draw.drawGhost(c, this.ghost, true)
      draw.drawBall(c, hole.tee, 1)
    }
    if (b.ride) draw.drawBall(c, at, 1.08, 0.12)
    // In the air the ball looks bigger and passes over everything.
    if (b.air > 0) draw.drawBall(c, at, 1, Math.sin((Math.PI * b.air) / b.fly) * (b.fly > 0.5 ? 1.5 : 1))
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
