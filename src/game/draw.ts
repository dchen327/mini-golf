// Canvas drawing. Everything here is in course units; Game sets the transform.
import { type Hill, type Hole, type Vec, type Zone, BALL_R, CUP_R, MOUTH, sliderShift, spinnerAngle, rails } from '../sim/physics.ts'
import { type AceMap, angleAt, powerAt } from '../sim/analyze.ts'

export const COURSE_W = 100
export const COURSE_H = 170
type Ctx = CanvasRenderingContext2D

const CREAM = '#f7e4b8'
const WALL_SIDE = '#8f6237'
const CHECKS = ['#66d057', '#74dd63']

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
      c.fillStyle = CHECKS[(x + y) % 2]
      c.fillRect(x * 10, y * 10, 10.05, 10.05)
    }
  drawGround(c, hole)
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
  drawGadgets(c, hole)
}

/** Work in a patch's own frame: x runs along its angle. */
function turned(c: Ctx, o: { c: Vec; angle: number }, paint: () => void) {
  c.save()
  c.translate(o.c.x, o.c.y)
  c.rotate(o.angle)
  paint()
  c.restore()
}

const GROUND: Record<Zone['kind'], string> = { sand: '#f2d68c', ice: '#cdf3ff', water: '#2f8fea', slope: '' }

function drawGround(c: Ctx, hole: Hole) {
  for (const z of hole.zones ?? []) turned(c, z, () => {
    if (z.kind === 'slope') {
      const g = c.createLinearGradient(-z.h / 2, 0, z.h / 2, 0)
      g.addColorStop(0, 'rgba(255,255,255,0.4)')
      g.addColorStop(1, 'rgba(0,70,40,0.4)')
      c.fillStyle = g
    } else c.fillStyle = GROUND[z.kind]
    c.beginPath()
    c.roundRect(-z.h / 2, -z.w / 2, z.h, z.w, z.kind === 'slope' || z.kind === 'water' ? 0 : 3)
    c.fill()
    c.save()
    c.clip()
    // Speckles on sand, scratches on ice, ripples on water.
    for (let i = 1; i < (z.w * z.h) / 40; i++) {
      const x = (((i * 0.618) % 1) - 0.5) * z.h, y = (((i * 0.7549) % 1) - 0.5) * z.w
      if (z.kind === 'sand') { c.fillStyle = '#d9b562'; c.fillRect(x, y, 1, 1) }
      if (z.kind === 'ice' && i % 3 === 0) line(c, { x: x - 2.5, y: y - 2.5 }, { x: x + 2.5, y: y + 2.5 }, 0.7, '#fff')
      if (z.kind === 'water' && i % 3 === 0) line(c, { x, y: y - 3 }, { x, y: y + 3 }, 0.9, 'rgba(255,255,255,0.45)')
    }
    c.restore()
  })
  for (const o of hole.bridges ?? []) turned(c, o, () => {
    c.fillStyle = 'rgba(8,40,90,0.35)'
    c.fillRect(-o.h / 2 + 1, -o.w / 2 + 1.5, o.h, o.w)
    const planks = Math.round(o.h / 3.4), step = o.h / planks
    for (let i = 0; i < planks; i++) {
      c.fillStyle = i % 2 ? '#c98f52' : '#d8a266'
      c.fillRect(-o.h / 2 + i * step, -o.w / 2, step - 0.4, o.w)
    }
    if (!o.rails) for (const side of [-1, 1]) line(c, { x: -o.h / 2, y: (side * o.w) / 2 }, { x: o.h / 2, y: (side * o.w) / 2 }, 1.1, '#8a5a2b')
  })
  // Walls look like the course's own walls, because the ball bounces off them the same way.
  for (const w of (hole.bridges ?? []).flatMap(rails)) {
    line(c, w.a, w.b, w.r * 2 + 0.6, '#8f5f33', 1.6)
    line(c, w.a, w.b, w.r * 2 + 0.6, CREAM)
  }
  for (const h of hole.hills ?? []) drawHill(c, h)
}

/** Other looks for hills to compare: add ?hills=bold or ?hills=smooth to the address. */
const LOOK = new URLSearchParams(location.search).get('hills')
const BOLD = LOOK === 'bold'
/** Colours from the outer layer to the middle. */
const HILL = ['rgba(150,232,105,0.75)', 'rgba(200,246,130,0.85)', 'rgba(243,255,190,0.92)']
const HOLLOW = ['rgba(48,150,72,0.75)', 'rgba(22,102,58,0.85)', 'rgba(6,52,40,0.92)']

/** One continuous curve from rim to middle, like a ball under the turf or a bowl cut out of it. */
function shadeRound(c: Ctx, at: Vec, r: number, up: boolean) {
  const fill = (x: number, y: number, from: number, to: number, stops: [number, string][]) => {
    const g = c.createRadialGradient(x, y, from, x, y, to)
    for (const [f, color] of stops) g.addColorStop(f, color)
    c.fillStyle = g
    c.fillRect(at.x - r, at.y - r, r * 2, r * 2)
  }
  if (up) {
    fill(at.x - r * 0.32, at.y - r * 0.36, 0, r * 1.42, [[0, 'rgba(250,255,190,0.85)'], [0.3, 'rgba(215,250,140,0.55)'], [0.58, 'rgba(120,215,90,0.1)'], [0.8, 'rgba(10,95,45,0.45)'], [1, 'rgba(0,60,35,0.75)']])
    fill(at.x, at.y, r * 0.86, r, [[0, 'rgba(102,208,87,0)'], [1, 'rgba(102,208,87,0.45)']])
  } else {
    // The near wall is hidden from the light, the far wall catches it.
    fill(at.x + r * 0.3, at.y + r * 0.34, 0, r * 1.44, [[0, 'rgba(4,50,38,0.72)'], [0.35, 'rgba(5,62,42,0.72)'], [0.7, 'rgba(4,70,42,0.62)'], [1, 'rgba(0,55,35,0.8)']])
    const g = c.createLinearGradient(at.x - r * 0.1, at.y - r * 0.1, at.x + r * 0.75, at.y + r * 0.75)
    g.addColorStop(0, 'rgba(190,245,130,0)')
    g.addColorStop(1, 'rgba(205,250,145,0.85)')
    c.fillStyle = g
    c.fillRect(at.x - r, at.y - r, r * 2, r * 2)
    fill(at.x, at.y, 0, r, [[0, 'rgba(3,40,32,0.75)'], [0.45, 'rgba(3,45,34,0.4)'], [0.85, 'rgba(3,45,34,0)']])
  }
}

/** A mound or a hollow, lit from the top left, with the grass checks curving over it. */
function drawHill(c: Ctx, { c: at, r, push }: Hill) {
  const up = push > 0
  const disc = (x: number, y: number, radius: number) => { c.beginPath(); c.arc(x, y, radius, 0, 7) }
  if (up) {
    // Shadow the mound throws on the grass, away from the light.
    const g = c.createRadialGradient(at.x + 4, at.y + 5, r * 0.8, at.x + 4, at.y + 5, r * 1.12)
    g.addColorStop(0, LOOK ? 'rgba(5,50,20,0.75)' : 'rgba(10,70,20,0.5)')
    g.addColorStop(1, 'rgba(10,70,20,0)')
    disc(at.x + 4, at.y + 5, r * 1.12)
    c.fillStyle = g
    c.fill()
  }
  c.save()
  disc(at.x, at.y, r)
  c.fillStyle = CHECKS[0]
  c.fill()
  c.clip()
  // Checks swell towards you on a mound and shrink away in a hollow.
  const bend = (x: number, y: number) => {
    const dx = x - at.x, dy = y - at.y, d = Math.hypot(dx, dy)
    if (d >= r || d === 0) return { x, y }
    const to = (up ? Math.sin((d / r) * (Math.PI / 2)) : Math.asin(d / r) / (Math.PI / 2)) * r
    return { x: at.x + (dx * to) / d, y: at.y + (dy * to) / d }
  }
  c.fillStyle = CHECKS[1]
  for (let cy = Math.floor((at.y - r) / 10); cy <= (at.y + r) / 10; cy++)
    for (let cx = Math.floor((at.x - r) / 10); cx <= (at.x + r) / 10; cx++) {
      if (!((cx + cy) % 2)) continue
      c.beginPath()
      for (let k = 0; k < 40; k++) {
        const f = (k % 10), [x, y] = [[f, 0], [10, f], [10 - f, 10], [0, 10 - f]][Math.floor(k / 10)]
        const p = bend(cx * 10 + x, cy * 10 + y)
        c.lineTo(p.x, p.y)
      }
      c.fill()
    }
  if (LOOK === 'smooth') {
    shadeRound(c, at, r, up)
    c.restore()
    return
  }
  // The side facing the light is bright: top left on a mound, bottom right in a hollow.
  const k = (up ? 1 : -1) * r * 0.75
  const light = c.createLinearGradient(at.x - k, at.y - k, at.x + k, at.y + k)
  light.addColorStop(0, 'rgba(255,255,210,0.45)')
  light.addColorStop(0.45, 'rgba(255,255,210,0)')
  light.addColorStop(0.55, 'rgba(0,60,30,0)')
  light.addColorStop(1, 'rgba(0,60,30,0.45)')
  c.fillStyle = light
  c.fillRect(at.x - r, at.y - r, r * 2, r * 2)
  // Stacked layers, each step brighter going up or darker going down.
  for (const [i, f] of [1, 0.74, 0.48].entries()) {
    const size = r * f
    if (BOLD) {
      disc(at.x, at.y, size)
      c.fillStyle = (up ? HILL : HOLLOW)[i]
      c.fill()
    }
    if (f < 1) {
      // Each step throws a small shadow: outside it on a mound, inside it in a hollow.
      c.save()
      const ring = new Path2D()
      if (up) ring.rect(at.x - r, at.y - r, r * 2, r * 2)
      ring.arc(at.x, at.y, size, 0, Math.PI * 2)
      c.clip(ring, 'evenodd')
      const edge = c.createRadialGradient(at.x + 1.5, at.y + 2, size * 0.9, at.x + 1.5, at.y + 2, size * 1.1)
      edge.addColorStop(0, up ? 'rgba(0,60,25,0.55)' : 'rgba(0,60,25,0)')
      edge.addColorStop(1, up ? 'rgba(0,60,25,0)' : 'rgba(0,60,25,0.55)')
      c.fillStyle = edge
      c.fillRect(at.x - r, at.y - r, r * 2, r * 2)
      c.restore()
      disc(at.x, at.y, size)
      c.fillStyle = up ? 'rgba(255,255,200,0.17)' : 'rgba(0,50,40,0.2)'
      c.fill()
    }
    const rim = c.createLinearGradient(at.x - k * f, at.y - k * f, at.x + k * f, at.y + k * f)
    rim.addColorStop(0, 'rgba(255,255,225,0.9)')
    rim.addColorStop(0.5, 'rgba(160,230,130,0.35)')
    rim.addColorStop(1, 'rgba(0,80,40,0.45)')
    disc(at.x, at.y, size - 0.4)
    c.lineWidth = BOLD ? 1.4 : 0.9
    c.strokeStyle = rim
    c.stroke()
  }
  c.restore()
}

const PIPE_COLORS = ['#8b5cff', '#ff7a2f', '#12a594']

function drawGadgets(c: Ctx, hole: Hole) {
  for (const o of hole.ramps ?? []) turned(c, o, () => {
    const g = c.createLinearGradient(-o.h / 2, 0, o.h / 2, 0)
    g.addColorStop(0, '#c98f4a')
    g.addColorStop(1, '#ffe9b8')
    c.fillStyle = 'rgba(20,60,20,0.35)'
    c.fillRect(o.h / 2, -o.w / 2 + 1, 3, o.w - 2)
    c.fillStyle = g
    c.fillRect(-o.h / 2, -o.w / 2, o.h, o.w)
    for (const x of [-3, 1.5]) chevron(c, x, 0, o.w / 4, 1.4, '#8a5a26')
    line(c, { x: o.h / 2, y: -o.w / 2 }, { x: o.h / 2, y: o.w / 2 }, 1.2, '#fff')
  })
  hole.pipes?.forEach((p, i) => {
    const color = PIPE_COLORS[i % PIPE_COLORS.length]
    c.save()
    c.globalAlpha = 0.45
    c.setLineDash([2, 3.5])
    line(c, p.from, p.to, 1.2, color)
    c.restore()
    turned(c, { c: p.to, angle: p.angle }, () => {
      c.fillStyle = color
      c.beginPath()
      c.roundRect(0, -MOUTH - 0.5, MOUTH + 5, MOUTH * 2 + 1, 1.5)
      c.fill()
      chevron(c, MOUTH + 2.8, 0, 2.6, 1.3, '#fff')
    })
    for (const [at, dark] of [[p.from, '#1a1230'], [p.to, color]] as const) {
      c.beginPath()
      c.arc(at.x, at.y, MOUTH, 0, 7)
      c.fillStyle = dark
      c.fill()
      c.lineWidth = 1.8
      c.strokeStyle = color
      c.stroke()
    }
  })
  for (const b of hole.bumpers ?? []) {
    line(c, b.a, { x: b.b.x + 0.01, y: b.b.y }, b.r * 2, '#8d1457', 1.6)
    line(c, b.a, { x: b.b.x + 0.01, y: b.b.y }, b.r * 2, '#ff4fa8')
    line(c, b.a, { x: b.b.x + 0.01, y: b.b.y }, b.r * 0.9, '#ffe3f1')
  }
}

/** An arrow head pointing along +x with its tip at x. */
function chevron(c: Ctx, x: number, y: number, size: number, width: number, color: string) {
  c.beginPath()
  c.moveTo(x - size * 0.7, y - size)
  c.lineTo(x, y)
  c.lineTo(x - size * 0.7, y + size)
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
}

/** Drifting arrows show which way a slope pushes. Drawn every frame. */
export function drawSlopes(c: Ctx, hole: Hole, time: number) {
  const color = 'rgba(255,255,255,0.6)', gap = 13
  const slide = (time * 9) % gap
  for (const z of hole.zones ?? []) if (z.kind === 'slope') turned(c, z, () => {
    c.beginPath()
    c.rect(-z.h / 2, -z.w / 2, z.h, z.w)
    c.clip()
    for (let x = -z.h / 2 - gap; x < z.h / 2 + gap; x += gap)
      for (let y = -z.w / 2 + 7; y < z.w / 2; y += 14) chevron(c, x + slide, y, 2, 0.9, color)
  })
  for (const h of hole.hills ?? [])
    for (let i = 0; i < 8; i++) {
      const f = ((time * 9) / h.r + (i % 2) / 2) % 1
      turned(c, { c: h.c, angle: (i * Math.PI) / 4 }, () => {
        c.globalAlpha = Math.sin(f * Math.PI)
        if (h.push > 0) chevron(c, 8 + f * (h.r - 8), 0, 2, 0.9, color)
        else { c.translate(h.r - f * (h.r - 6), 0); c.scale(-1, 1); chevron(c, 0, 0, 2, 0.9, color) }
      })
    }
}

/**
 * One-way doors: a pair of saloon doors that swing in with the ball and shut
 * behind it, with arrows leading in. swing: how far open each is, 0-1.
 */
export function drawDoors(c: Ctx, hole: Hole, time: number, swing: number[]) {
  hole.doors?.forEach((d, i) => {
    const mid = { x: (d.a.x + d.b.x) / 2, y: (d.a.y + d.b.y) / 2 }
    const inX = Math.cos(d.angle), inY = Math.sin(d.angle)
    for (const side of [-0.27, 0.27])
      for (const step of [0, 0.5]) {
        const f = (time * 0.7 + step) % 1
        turned(c, { c: { x: mid.x + (d.b.x - d.a.x) * side, y: mid.y + (d.b.y - d.a.y) * side }, angle: d.angle }, () => {
          c.globalAlpha = Math.sin(f * Math.PI)
          chevron(c, -15 + f * 12, 0, 3.2, 2, '#1e6fe0')
        })
      }
    const turn = (swing[i] ?? 0) * 1.25
    for (const hinge of [d.a, d.b]) {
      const x = (mid.x - hinge.x) * 0.95, y = (mid.y - hinge.y) * 0.95, len = Math.hypot(x, y)
      const tip = { x: hinge.x + x * Math.cos(turn) + inX * len * Math.sin(turn), y: hinge.y + y * Math.cos(turn) + inY * len * Math.sin(turn) }
      line(c, hinge, tip, 2.6, '#134a9e', 1.2)
      line(c, hinge, tip, 2.6, '#4aa3ff')
    }
    for (const p of [d.a, d.b]) {
      c.beginPath()
      c.arc(p.x, p.y, 2.5, 0, 7)
      c.fillStyle = CREAM
      c.fill()
    }
  })
}

export function drawSliders(c: Ctx, hole: Hole, time: number) {
  for (const s of hole.sliders ?? []) {
    const k = sliderShift(s, time), at = (p: Vec) => ({ x: p.x + s.move.x * k, y: p.y + s.move.y * k })
    line(c, at(s.a), at(s.b), s.r * 2, 'rgba(20,80,20,0.3)', 3)
    line(c, at(s.a), at(s.b), s.r * 2, '#a82238', 1.4)
    line(c, at(s.a), at(s.b), s.r * 2, '#ef4a5f')
  }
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

/** The ball looks a little bigger up a hill and smaller down a dip. */
export function heightScale(hole: Hole, p: Vec) {
  let scale = 1
  for (const h of hole.hills ?? []) {
    const f = 1 - Math.hypot(p.x - h.c.x, p.y - h.c.y) / h.r
    if (f > 0) scale += (h.push > 0 ? 0.35 : -0.2) * Math.sin((f * Math.PI) / 2)
  }
  return scale
}

/** lift: 0 on the ground, 1 at the top of a jump. */
export function drawBall(c: Ctx, p: Vec, size: number, lift = 0) {
  const r = BALL_R * size * (1 + lift * 0.7)
  c.beginPath()
  c.arc(p.x + 0.7 + lift * 4, p.y + 1.1 + lift * 8, r * (1 - lift * 0.3), 0, 7)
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
export function drawAceMap(c: Ctx, tee: Vec, map: Omit<AceMap, 'ways'>) {
  c.beginPath()
  c.arc(tee.x, tee.y, MAP_OUT, 0, 7)
  c.fillStyle = 'rgba(10,25,60,0.45)'
  c.fill()
  const half = Math.PI / map.angles, thick = 0.5 / map.powers
  for (let i = 0; i < map.angles; i++)
    for (let j = 0; j < map.powers; j++) {
      const wins = map.wins[i * map.powers + j]
      if (!wins) continue
      const a = angleAt(map, i), p = powerAt(map, j)
      c.beginPath()
      c.arc(tee.x, tee.y, mapRadius(p + thick), a - half, a + half)
      c.arc(tee.x, tee.y, mapRadius(p - thick), a + half, a - half, true)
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
