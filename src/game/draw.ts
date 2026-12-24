// Canvas drawing. Everything here is in course units; Game sets the transform.
import { type Hole, type Vec, BALL_R, CUP_R, spinnerAngle } from '../sim/physics.ts'
import { type AceMap, ANGLES, POWERS, angleAt } from '../sim/analyze.ts'

export const COURSE_W = 100
export const COURSE_H = 170
type Ctx = CanvasRenderingContext2D

const CREAM = '#f7e4b8'
const WALL_SIDE = '#8f6237'

function loop(points: Vec[]) {
  const p = new Path2D()
  points.forEach((q, i) => (i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y)))
  p.closePath()
  return p
}

function line(c: Ctx, a: Vec, b: Vec, width: number, color: string, dy = 0) {
  c.beginPath()
  c.moveTo(a.x, a.y + dy)
  c.lineTo(b.x, b.y + dy)
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
}

/** The parts that never move. Drawn once per hole. */
export function drawCourse(c: Ctx, hole: Hole) {
  c.lineCap = c.lineJoin = 'round'
  const slab = (dy: number, color: string) => {
    c.beginPath()
    c.roundRect(-1, -1 + dy, COURSE_W + 2, COURSE_H + 2, 7)
    c.fillStyle = color
    c.fill()
  }
  slab(9, 'rgba(0,60,110,0.22)')
  slab(6, '#7d3f2a')
  slab(3, '#a4583a')
  slab(0, '#2f9a2b')

  const shape = loop(hole.outline)
  c.lineWidth = 22
  const placed: Vec[] = []
  for (let i = 1; i < 400 && placed.length < 9; i++) {
    // Scattered, but the same every time.
    const x = 6 + ((Math.sin(i * 12.99) * 43758.5) % 1 + 1) % 1 * 88, y = 7 + ((Math.sin(i * 78.23) * 12543.1) % 1 + 1) % 1 * 156
    if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < 14)) continue
    if (c.isPointInPath(shape, ...device(c, x, y)) || c.isPointInStroke(shape, ...device(c, x, y))) continue
    placed.push({ x, y })
    for (const [dx, dy, r, color] of [[0, 1, 4.4, '#1f7420'], [0, 0, 4.2, '#3fb537'], [-1.2, -1.2, 1.6, '#6bd45b']] as const) {
      c.beginPath()
      c.arc(x + dx, y + dy, r, 0, 7)
      c.fillStyle = color
      c.fill()
    }
  }

  // Border sits outside the outline, so the ball touches exactly what you see.
  c.lineWidth = 9
  c.strokeStyle = CREAM
  c.stroke(shape)

  c.save()
  c.clip(shape)
  for (let y = 0; y < 17; y++)
    for (let x = 0; x < 10; x++) {
      c.fillStyle = (x + y) % 2 ? '#74dd63' : '#66d057'
      c.fillRect(x * 10, y * 10, 10.05, 10.05)
    }
  c.save()
  c.beginPath()
  c.rect(-20, -20, 140, 220)
  const outside = new Path2D(shape)
  outside.rect(-20, -20, 140, 220)
  c.translate(0, 2)
  c.fillStyle = WALL_SIDE
  c.fill(outside, 'evenodd')
  c.restore()
  for (const w of hole.walls) line(c, w.a, w.b, w.r * 2, 'rgba(20,80,20,0.3)', 3)
  c.restore()
  for (const w of hole.walls) line(c, w.a, w.b, w.r * 2, WALL_SIDE, 1.6)
  for (const w of hole.walls) line(c, w.a, w.b, w.r * 2, CREAM)
}

/** isPointInPath wants canvas pixels, not course units. */
function device(c: Ctx, x: number, y: number): [number, number] {
  const p = c.getTransform().transformPoint({ x, y })
  return [p.x, p.y]
}

export function drawPads(c: Ctx, hole: Hole, time: number) {
  for (const p of hole.pads) {
    c.save()
    c.translate(p.c.x, p.c.y)
    c.rotate(p.angle)
    c.beginPath()
    c.roundRect(-p.h / 2, -p.w / 2, p.h, p.w, 2)
    c.fillStyle = '#ff9d2e'
    c.fill()
    c.clip()
    c.lineWidth = 2.2
    c.strokeStyle = '#fff1c4'
    const slide = (time * 16) % 7
    for (let x = -p.h; x < p.h; x += 7) {
      c.beginPath()
      c.moveTo(x + slide - 3, -p.w / 3.2)
      c.lineTo(x + slide, 0)
      c.lineTo(x + slide - 3, p.w / 3.2)
      c.stroke()
    }
    c.restore()
  }
}

export function drawSpinners(c: Ctx, hole: Hole, time: number) {
  for (const s of hole.spinners) {
    const tips = Array.from({ length: s.arms }, (_, i) => {
      const a = spinnerAngle(s, time, i)
      return { x: s.c.x + Math.cos(a) * s.len, y: s.c.y + Math.sin(a) * s.len }
    })
    for (const t of tips) line(c, s.c, t, s.r * 2, 'rgba(20,80,20,0.3)', 3)
    for (const t of tips) line(c, s.c, t, s.r * 2, '#a82238', 1.4)
    for (const t of tips) line(c, s.c, t, s.r * 2, '#ef4a5f')
    c.beginPath()
    c.arc(s.c.x, s.c.y, 3.4, 0, 7)
    c.fillStyle = CREAM
    c.fill()
  }
}

export function drawCup(c: Ctx, cup: Vec) {
  c.beginPath()
  c.arc(cup.x, cup.y, CUP_R + 1, 0, 7)
  c.fillStyle = '#e8f7a0'
  c.fill()
  c.beginPath()
  c.arc(cup.x, cup.y, CUP_R, 0, 7)
  c.fillStyle = '#23180f'
  c.fill()
  c.beginPath()
  c.ellipse(cup.x, cup.y + 1.4, CUP_R - 0.6, CUP_R - 1.6, 0, 0, 7)
  c.fillStyle = '#3d2a1b'
  c.fill()
}

/** lift: 0 in the cup, 1 pulled up out of the way. */
export function drawFlag(c: Ctx, cup: Vec, lift: number, time: number) {
  c.save()
  c.globalAlpha = 1 - lift * 0.75
  c.translate(cup.x, cup.y - lift * 7)
  line(c, { x: 0, y: 0 }, { x: 0, y: -17 }, 1.1, '#fff')
  const wave = Math.sin(time * 3) * 0.8
  c.beginPath()
  c.moveTo(0.4, -17)
  c.quadraticCurveTo(5, -18.5 + wave, 10, -15.5 + wave)
  c.lineTo(9, -10.5 + wave)
  c.quadraticCurveTo(5, -12.5 + wave, 0.4, -10.5)
  c.fillStyle = '#ef3d64'
  c.fill()
  c.restore()
}

export function drawBall(c: Ctx, p: Vec, size: number) {
  const r = BALL_R * size
  c.beginPath()
  c.arc(p.x + 0.7, p.y + 1.1, r, 0, 7)
  c.fillStyle = 'rgba(15,70,20,0.35)'
  c.fill()
  c.beginPath()
  c.arc(p.x, p.y, r, 0, 7)
  c.fillStyle = '#fff'
  c.fill()
  c.beginPath()
  c.arc(p.x + r * 0.2, p.y + r * 0.25, r * 0.7, 0, 7)
  c.fillStyle = 'rgba(190,205,220,0.35)'
  c.fill()
}

/** Fading streak behind a moving ball. */
export function drawStreak(c: Ctx, points: Vec[]) {
  for (let i = 1; i < points.length; i++) {
    const f = i / points.length
    line(c, points[i - 1], points[i], BALL_R * 1.6 * f, `rgba(255,255,255,${0.35 * f})`)
  }
}

/** Where the last tee shot went. */
export function drawGhost(c: Ctx, points: Vec[]) {
  if (points.length < 2) return
  c.beginPath()
  points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)))
  c.setLineDash([0.1, 3])
  c.lineWidth = 1
  c.strokeStyle = 'rgba(255,255,255,0.6)'
  c.stroke()
  c.setLineDash([])
}

export function drawAim(c: Ctx, ball: Vec, angle: number, power: number, pull: number) {
  const dx = Math.cos(angle), dy = Math.sin(angle)
  const hue = 300 + 50 * power
  const len = 4 + pull * power
  const end = { x: ball.x - dx * len, y: ball.y - dy * len }
  // A stretched wedge from the finger to the ball.
  c.beginPath()
  c.moveTo(ball.x - dx * 4, ball.y - dy * 4)
  c.lineTo(end.x - dy * 2.6, end.y + dx * 2.6)
  c.lineTo(end.x + dy * 2.6, end.y - dx * 2.6)
  c.closePath()
  c.fillStyle = `hsl(${hue} 85% 55%)`
  c.strokeStyle = '#fff'
  c.lineWidth = 1.2
  c.stroke()
  c.fill()
  c.beginPath()
  c.arc(end.x, end.y, 4.2, 0, 7)
  c.stroke()
  c.fill()
  // Only a hint of direction: working out the rest is the game.
  for (let i = 0; i < 6; i++) {
    const d = 6 + i * (1.5 + 4 * power)
    c.beginPath()
    c.arc(ball.x + dx * d, ball.y + dy * d, 0.9 - i * 0.08, 0, 7)
    c.fillStyle = `rgba(255,255,255,${0.95 - i * 0.12})`
    c.fill()
  }
}

/** Ring marking where the last tee shot was pulled to. */
export function drawLastPull(c: Ctx, ball: Vec, angle: number, power: number, pull: number) {
  const len = 4 + pull * power
  c.beginPath()
  c.arc(ball.x - Math.cos(angle) * len, ball.y - Math.sin(angle) * len, 4.2, 0, 7)
  c.lineWidth = 0.8
  c.strokeStyle = 'rgba(255,255,255,0.85)'
  c.stroke()
}

const MAP_IN = 5, MAP_OUT = 62
const mapRadius = (power: number) => MAP_IN + (MAP_OUT - MAP_IN) * power

/** Every winning shot: direction from the ball is aim, distance out is power. */
export function drawAceMap(c: Ctx, tee: Vec, map: AceMap) {
  c.beginPath()
  c.arc(tee.x, tee.y, MAP_OUT, 0, 7)
  c.fillStyle = 'rgba(10,25,60,0.45)'
  c.fill()
  const half = Math.PI / ANGLES
  for (let i = 0; i < ANGLES; i++)
    for (let j = 0; j < POWERS; j++) {
      const wins = map.wins[i * POWERS + j]
      if (!wins) continue
      const a = angleAt(i)
      c.beginPath()
      c.arc(tee.x, tee.y, mapRadius((j + 1.5) / POWERS), a - half, a + half)
      c.arc(tee.x, tee.y, mapRadius((j + 0.5) / POWERS), a + half, a - half, true)
      c.fillStyle = `rgba(255,214,64,${0.25 + (0.75 * wins) / map.phases})`
      c.fill()
    }
}

export function drawMapCursor(c: Ctx, tee: Vec, angle: number, power: number) {
  const r = mapRadius(power)
  c.beginPath()
  c.arc(tee.x + Math.cos(angle) * r, tee.y + Math.sin(angle) * r, 1.6, 0, 7)
  c.lineWidth = 0.8
  c.strokeStyle = '#fff'
  c.stroke()
}
