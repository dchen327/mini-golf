// Ball physics in course units (a course is 100 wide), so a hole plays the same
// on every screen. Fixed timestep and no randomness: same shot, same result.

export interface Vec { x: number; y: number }
/** A thick line. r is half its thickness. */
export interface Wall {
  a: Vec; b: Vec; r: number
  /** Normals at each end, on curves: makes a many-sided wall bounce like a true curve. */
  na?: Vec; nb?: Vec
}
export interface Spinner { c: Vec; arms: number; len: number; r: number; speed: number; phase: number }
export interface Pad { c: Vec; w: number; h: number; angle: number }
export interface Hole {
  name: string
  tee: Vec
  cup: Vec
  outline: Vec[]
  walls: Wall[]
  spinners: Spinner[]
  pads: Pad[]
}

export interface Tuning {
  /** Speeds the whole game up without changing where shots go. */
  pace: number
  /** How far a full-power shot rolls. */
  range: number
  /** Speed lost in a head-on bounce, 0-1. */
  bounceLoss: number
  /** How long the ball must be over the cup to drop. Lower is more forgiving. */
  cupTime: number
  /** 0: slows evenly and stops crisply. 1: fast start, long tail. */
  glide: number
}
export const DEFAULT_TUNING: Tuning = { pace: 1, range: 330, bounceLoss: 0.24, cupTime: 0.085, glide: 0.45 }

export const DT = 1 / 240
export const BALL_R = 2.8
export const CUP_R = 5.2
const CUP_PULL = 500
const PAD_SPEED = 340
const MAX_SPEED = 600

function friction(t: Tuning) {
  return { decel: 100 * (1 - t.glide) * t.pace * t.pace, drag: 1.5 * t.glide * t.pace }
}

function rollDistance(v: number, a: number, k: number) {
  return k < 1e-6 ? (v * v) / (2 * a) : v / k - (a / (k * k)) * Math.log(1 + (k * v) / a)
}

/** Power is distance: half the pull rolls half as far. */
export function launchSpeed(power: number, t: Tuning): number {
  const { decel, drag } = friction(t)
  const want = power * t.range
  let lo = 0, hi = MAX_SPEED * t.pace
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (rollDistance(mid, decel, drag) < want) lo = mid
    else hi = mid
  }
  return lo
}

export interface Ball {
  x: number; y: number; vx: number; vy: number
  overCup: number
  sunk: boolean
  bounces: number
  /** Distance the ball can travel before any fixed wall could touch it. */
  clear: number
}
export function newBall(p: Vec): Ball {
  return { x: p.x, y: p.y, vx: 0, vy: 0, overCup: 0, sunk: false, bounces: 0, clear: 0 }
}
export function moving(b: Ball) { return !b.sunk && (b.vx !== 0 || b.vy !== 0) }

export interface World { hole: Hole; fixed: Wall[]; tuning: Tuning }
export function newWorld(hole: Hole, tuning: Tuning): World {
  return { hole, fixed: [...loopWalls(hole.outline), ...hole.walls], tuning }
}

function loopWalls(loop: Vec[]): Wall[] {
  const count = loop.length
  const normals = loop.map((a, i) => {
    const b = loop[(i + 1) % count]
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    return { x: (b.y - a.y) / l, y: (a.x - b.x) / l }
  })
  // Neighbouring sides that turn less than ~12 degrees are parts of one curve.
  const blend = (p: Vec, q: Vec) => {
    if (p.x * q.x + p.y * q.y < 0.978) return null
    const l = Math.hypot(p.x + q.x, p.y + q.y)
    return { x: (p.x + q.x) / l, y: (p.y + q.y) / l }
  }
  return loop.map((a, i) => {
    const own = normals[i]
    const na = blend(normals[(i + count - 1) % count], own), nb = blend(own, normals[(i + 1) % count])
    const wall: Wall = { a, b: loop[(i + 1) % count], r: 0 }
    return na || nb ? { ...wall, na: na ?? own, nb: nb ?? own } : wall
  })
}

/** On curves, swap the flat side's normal for the curve's. */
function smoothNormal(w: Wall) {
  if (!w.na || !w.nb) return
  const x = w.na.x + (w.nb.x - w.na.x) * along, y = w.na.y + (w.nb.y - w.na.y) * along
  const l = Math.hypot(x, y) * (x * n.x + y * n.y < 0 ? -1 : 1)
  n.x = x / l
  n.y = y / l
}

export function spinnerAngle(s: Spinner, time: number, arm = 0) {
  return s.phase + s.speed * time + (arm * Math.PI * 2) / s.arms
}

/** Signed gap between ball and wall; leaves the contact normal in `n`. */
const n = { x: 0, y: 0 }
let along = 0
function gap(b: Ball, ax: number, ay: number, bx: number, by: number, r: number) {
  const ex = bx - ax, ey = by - ay
  const l2 = ex * ex + ey * ey
  let t = l2 === 0 ? 0 : ((b.x - ax) * ex + (b.y - ay) * ey) / l2
  t = t < 0 ? 0 : t > 1 ? 1 : t
  along = t
  const dx = b.x - ax - ex * t, dy = b.y - ay - ey * t
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d > 1e-9) { n.x = dx / d; n.y = dy / d } else { n.x = 0; n.y = -1 }
  return d - r - BALL_R
}

/**
 * Push the ball out and bounce it. The angle out always equals the angle in, so
 * you can picture a bank shot; only speed is lost, and grazing hits lose little.
 * Returns impact speed.
 */
function bounce(b: Ball, g: number, loss: number, wx: number, wy: number) {
  const rx = b.vx - wx, ry = b.vy - wy
  const into = -(rx * n.x + ry * n.y)
  // Mirror the overshoot rather than just undoing it, so bank angles are exact.
  const out = into > 0 ? 2 * g : g
  b.x -= n.x * out
  b.y -= n.y * out
  if (into <= 0) return 0
  const keep = 1 - loss * (into / Math.sqrt(rx * rx + ry * ry))
  b.vx = (rx + 2 * into * n.x) * keep + wx
  b.vy = (ry + 2 * into * n.y) * keep + wy
  b.bounces++
  return into
}

export type OnHit = (impact: number, x: number, y: number) => void

/** Advance one tick. `time` is seconds since the hole started. */
export function step(w: World, b: Ball, time: number, onHit?: OnHit) {
  if (b.sunk) return
  const { hole, tuning } = w
  const { decel, drag } = friction(tuning)

  const cx = hole.cup.x - b.x, cy = hole.cup.y - b.y
  const cd = Math.sqrt(cx * cx + cy * cy)
  if (cd < CUP_R) {
    // Over the cup: fall in if slow enough, otherwise curl around the lip.
    b.overCup += DT * tuning.pace
    if (b.overCup >= tuning.cupTime) { b.sunk = true; return }
    const pull = (CUP_PULL * tuning.pace * tuning.pace * DT) / Math.max(cd, 0.5)
    b.vx += cx * pull
    b.vy += cy * pull
  } else b.overCup = 0

  const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy)
  if (speed > 0) {
    for (const p of hole.pads) {
      const c = Math.cos(p.angle), s = Math.sin(p.angle)
      const dx = b.x - p.c.x, dy = b.y - p.c.y
      if (Math.abs(dx * c + dy * s) < p.h / 2 && Math.abs(dy * c - dx * s) < p.w / 2) {
        // Every ball leaves at about the same speed, however it was hit.
        const f = 1 - Math.exp(-30 * tuning.pace * DT)
        b.vx += (c * PAD_SPEED * tuning.pace - b.vx) * f
        b.vy += (s * PAD_SPEED * tuning.pace - b.vy) * f
      }
    }
    const next = speed - (decel + drag * speed) * DT
    if (next <= 0 && cd >= CUP_R) { b.vx = 0; b.vy = 0 }
    else {
      const f = Math.min(Math.max(next, 0), MAX_SPEED) / speed
      b.vx *= f
      b.vy *= f
    }
    b.x += b.vx * DT
    b.y += b.vy * DT
    b.clear -= Math.sqrt(b.vx * b.vx + b.vy * b.vy) * DT

    if (b.clear <= 0) {
      let nearest = Infinity
      for (const wall of w.fixed) {
        const g = gap(b, wall.a.x, wall.a.y, wall.b.x, wall.b.y, wall.r)
        if (g < 0) {
          smoothNormal(wall)
          const hit = bounce(b, g, tuning.bounceLoss, 0, 0)
          if (hit) onHit?.(hit, b.x - n.x * BALL_R, b.y - n.y * BALL_R)
          nearest = 0
        } else if (g < nearest) nearest = g
      }
      b.clear = nearest
    }
  }

  for (const s of hole.spinners) {
    const reach = s.len + s.r + BALL_R
    const dx = b.x - s.c.x, dy = b.y - s.c.y
    if (dx * dx + dy * dy > reach * reach) continue
    for (let i = 0; i < s.arms; i++) {
      const a = spinnerAngle(s, time, i)
      const g = gap(b, s.c.x, s.c.y, s.c.x + Math.cos(a) * s.len, s.c.y + Math.sin(a) * s.len, s.r)
      if (g >= 0) continue
      const hit = bounce(b, g, tuning.bounceLoss, -s.speed * (b.y - s.c.y), s.speed * (b.x - s.c.x))
      b.clear = 0
      if (hit) onHit?.(hit, b.x - n.x * BALL_R, b.y - n.y * BALL_R)
    }
  }
}

export interface ShotResult { sunk: boolean; bounces: number; time: number; ball: Ball }
export function shoot(w: World, from: Vec, angle: number, power: number, startTime = 0, onStep?: (b: Ball) => void): ShotResult {
  const b = newBall(from)
  const v = launchSpeed(power, w.tuning)
  b.vx = Math.cos(angle) * v
  b.vy = Math.sin(angle) * v
  let t = 0
  for (let i = 0; i < 240 * 12 && moving(b); i++) {
    step(w, b, startTime + t)
    t += DT
    onStep?.(b)
  }
  return { sunk: b.sunk, bounces: b.bounces, time: t, ball: b }
}
