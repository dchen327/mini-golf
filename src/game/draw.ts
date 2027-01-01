// Canvas drawing. Everything here is in course units; Game sets the transform.
import { type Wrecker, POST_R, wreckerAt, type Pane, type Hill, type Disc, type Hole, type Vec, type Zone, BALL_R, RIM, dishAt, discTurn, hoopAngle, CUP_R, CATCH, MOUTH, sliderShift, spinnerAngle, rails, type Ball, type Bridge, MAGNET_R, MILL_SIDE, bridgeShift, chuteWalls, pressedShift, sailAngle, FUSE, CANNON_RANGE, cannonAngle, cannonReach, RAIL, SHUT, trapTime, turnerAngle, CURB_R } from '../sim/physics.ts'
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
    } else c.fillStyle = z.skip ? '#1fb3bf' : GROUND[z.kind]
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
      if (z.kind === 'water' && !z.skip && i % 3 === 0) line(c, { x, y: y - 3 }, { x, y: y + 3 }, 0.9, 'rgba(255,255,255,0.45)')
    }
    c.restore()
    if (z.skip) for (const side of [-1, 1]) line(c, { x: -z.h / 2 + 0.6, y: (side * z.w) / 2 }, { x: z.h / 2 - 0.6, y: (side * z.w) / 2 }, 1.2, 'rgba(255,255,255,0.75)')
  })
  for (const o of hole.bridges ?? []) if (!o.move) drawPlanks(c, o)
  // Walls look like the course's own walls, because the ball bounces off them the same way.
  for (const w of (hole.bridges ?? []).flatMap(rails)) {
    line(c, w.a, w.b, w.r * 2 + 0.6, '#8f5f33', 1.6)
    line(c, w.a, w.b, w.r * 2 + 0.6, CREAM)
  }
  for (const h of hole.hills ?? []) drawHill(c, h)
  for (const o of hole.mushrooms ?? []) {
    const disc = (x: number, y: number, r: number, fill: string) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill() }
    // Arrows point in from every corner: this makes things smaller.
    for (let k = 0; k < 4; k++) {
      const a = Math.PI * (k / 2 + 0.25), r = o.r + 3.2
      c.save()
      c.translate(o.c.x + Math.cos(a) * r, o.c.y + Math.sin(a) * r)
      c.rotate(a + Math.PI)
      chevron(c, 0, 0, 1.9, 1.1, 'rgba(255,255,255,0.9)')
      c.restore()
    }
    disc(o.c.x + 0.6, o.c.y + 1.8, o.r, 'rgba(15,70,20,0.35)')
    disc(o.c.x, o.c.y, o.r, '#eaf4ff')
    disc(o.c.x, o.c.y, o.r - 0.9, '#2f7df0')
    for (const [x, y, r] of [[0, 0, 0.27], [-0.52, -0.3, 0.17], [0.5, -0.38, 0.19], [0.42, 0.5, 0.16], [-0.42, 0.48, 0.19]]) disc(o.c.x + x * o.r, o.c.y + y * o.r, r * o.r, '#eaf4ff')
  }
  // A ring at the start of each rail, as big as the area it catches the ball in.
  for (const { points: [p, q], mouth = CATCH } of hole.grinds ?? []) {
    c.beginPath()
    c.arc(p.x, p.y, mouth, 0, 7)
    c.fillStyle = 'rgba(164,91,224,0.32)'
    c.fill()
    c.lineWidth = 1
    c.strokeStyle = '#a45be0'
    c.stroke()
    c.save()
    c.translate(p.x, p.y)
    c.rotate(Math.atan2(q.y - p.y, q.x - p.x))
    chevron(c, -mouth * 0.5, 0, 2.4, 1.2, '#fff')
    c.restore()
  }
  for (const o of hole.chutes ?? []) {
    const lane = new Path2D()
    o.points.forEach((p) => lane.lineTo(p.x, p.y))
    c.save()
    c.lineCap = 'butt'
    for (const [width, color] of [[o.w + 1, '#9fdcf5'], [o.w - 2, '#cdf3ff'], [o.w * 0.35, '#e9fbff']] as const) {
      c.lineWidth = width
      c.strokeStyle = color
      c.stroke(lane)
    }
    c.restore()
    const sides = chuteWalls(o)
    for (const w of sides) line(c, w.a, w.b, w.r * 2 + 0.6, '#8f5f33', 1.6)
    for (const w of sides) line(c, w.a, w.b, w.r * 2 + 0.6, o.soft ? '#2cc7c9' : CREAM)
  }
  // Soft walls look like foam, with dots along them. Bouncy curves are gold.
  for (const { points, mirror } of hole.curbs ?? []) {
    const path = new Path2D(), low = new Path2D()
    points.forEach((p) => { path.lineTo(p.x, p.y); low.lineTo(p.x, p.y + 1.6) })
    c.save()
    c.lineWidth = CURB_R * 2
    c.strokeStyle = mirror ? '#a8680c' : '#0f7f86'
    c.stroke(low)
    c.strokeStyle = mirror ? '#ffc52e' : '#2cc7c9'
    c.stroke(path)
    // A solid shine on the bouncy ones.
    if (!mirror) c.setLineDash([0.1, 4.2])
    c.lineWidth = mirror ? 1.1 : 1.7
    c.strokeStyle = mirror ? '#fff3c4' : '#d6fbf7'
    c.stroke(path)
    c.restore()
  }
  for (const m of hole.magnets ?? []) {
    for (const f of [1, 0.75, 0.5]) {
      c.beginPath()
      c.arc(m.c.x, m.c.y, m.r * f, 0, 7)
      c.fillStyle = 'rgba(150,60,200,0.13)'
      c.fill()
    }
  }
}

function drawPlanks(c: Ctx, o: Bridge) {
  turned(c, o, () => {
    c.fillStyle = 'rgba(8,40,90,0.35)'
    c.fillRect(-o.h / 2 + 1, -o.w / 2 + 1.5, o.h, o.w)
    const planks = Math.round(o.h / 3.4), step = o.h / planks
    for (let i = 0; i < planks; i++) {
      c.fillStyle = i % 2 ? '#c98f52' : '#d8a266'
      c.fillRect(-o.h / 2 + i * step, -o.w / 2, step - 0.4, o.w)
    }
    if (!o.rails) for (const side of [-1, 1]) line(c, { x: -o.h / 2, y: (side * o.w) / 2 }, { x: o.h / 2, y: (side * o.w) / 2 }, 1.1, '#8a5a2b')
  })
}

/** How strongly a hill is lit or shaded from its middle (0) to its edge (1), the same all the way round. */
function hillShade(t: number, up: boolean) {
  const height = (f: number) => Math.cos((Math.PI * f) / 2) ** 2
  return up
    ? 0.78 * height(t * 0.92) - 0.46 * Math.max(0, Math.sin(Math.PI * t ** 1.7)) ** 1.3
    : 0.3 * Math.sin(Math.PI * t ** 5) ** 2 - 0.8 * height(t)
}

/** A mound, brightest at the top, or a hollow, darkest at the bottom, with the grass checks curving over it. */
function drawHill(c: Ctx, { c: at, r, push }: Hill) {
  const up = push > 0
  c.save()
  c.beginPath()
  c.arc(at.x, at.y, r, 0, 7)
  c.fillStyle = CHECKS[0]
  c.fill()
  c.clip()
  // Checks swell a little on a mound and shrink a little in a hollow.
  const bend = (x: number, y: number) => {
    const dx = x - at.x, dy = y - at.y, t = Math.min(1, Math.hypot(dx, dy) / r)
    const f = 1 + (up ? 0.3 : -0.3) * Math.cos((Math.PI * t) / 2) ** 2
    return { x: at.x + dx * f, y: at.y + dy * f }
  }
  c.fillStyle = CHECKS[1]
  for (let cy = Math.floor((at.y - r) / 10) - 1; cy <= (at.y + r) / 10 + 1; cy++)
    for (let cx = Math.floor((at.x - r) / 10) - 1; cx <= (at.x + r) / 10 + 1; cx++) {
      if (!((cx + cy) % 2)) continue
      c.beginPath()
      for (let k = 0; k < 40; k++) {
        const f = (k % 10), [x, y] = [[f, 0], [10, f], [10 - f, 10], [0, 10 - f]][Math.floor(k / 10)]
        const p = bend(cx * 10 + x, cy * 10 + y)
        c.lineTo(p.x, p.y)
      }
      c.fill()
    }
  const g = c.createRadialGradient(at.x, at.y, 0, at.x, at.y, r)
  for (let i = 0; i <= 40; i++) {
    const v = hillShade(i / 40, up)
    g.addColorStop(i / 40, `rgba(${v > 0 ? '250,255,185' : '0,58,38'},${Math.abs(v).toFixed(3)})`)
  }
  c.fillStyle = g
  c.fillRect(at.x - r, at.y - r, r * 2, r * 2)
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

/** Rings spread across shallows one after another, the way a stone skips, to show a ball can too. */
export function drawRipples(c: Ctx, hole: Hole, time: number) {
  for (const z of hole.zones ?? []) if (z.skip) turned(c, z, () => {
    c.beginPath()
    c.rect(-z.h / 2, -z.w / 2, z.h, z.w)
    c.clip()
    const count = Math.max(3, Math.round(z.h / 10)), big = Math.min(z.w * 0.46, 9)
    for (let k = 0; k < count; k++) {
      const x = ((k + 0.5) / count - 0.5) * z.h, y = (k % 2 ? 1 : -1) * z.w * 0.13, beat = time * 0.12 - k * 0.2
      for (let ring = 0; ring < 3; ring++) {
        const f = (((beat + ring / 3) % 1) + 1) % 1
        c.beginPath()
        c.arc(x, y, 1 + f * big, 0, 7)
        c.lineWidth = 1.1 - 0.4 * f
        // Fades in softly, then away.
        c.strokeStyle = `rgba(255,255,255,${0.7 * Math.min(1, f / 0.25) * (1 - f)})`
        c.stroke()
      }
      c.beginPath()
      c.arc(x, y, 0.9, 0, 7)
      c.fillStyle = 'rgba(255,255,255,0.6)'
      c.fill()
    }
  })
}

/** Planks that rock on a barrel. The raised end is drawn bigger, and arrows point downhill. */
export function drawSeesaws(c: Ctx, hole: Hole, b: Ball) {
  hole.seesaws?.forEach((o, i) => {
    const t = b.tilts[i] ?? -1, half = o.h / 2, wide = (x: number) => (o.w / 2 + RAIL * 2) * (1 - (x / half) * t * 0.1)
    turned(c, o, () => {
      // The barrel it rocks on, sticking out of the water each side.
      c.beginPath()
      c.roundRect(-3, -o.w / 2 - 6, 6, o.w + 12, 2.5)
      c.fillStyle = '#5c3414'
      c.fill()
      c.fillStyle = '#8a5a2b'
      c.fillRect(-1.6, -o.w / 2 - 5.4, 1.8, o.w + 10.8)
      const shape = (dy: number, fill: string) => {
        c.beginPath()
        c.moveTo(-half, -wide(-half) + dy); c.lineTo(half, -wide(half) + dy); c.lineTo(half, wide(half) + dy); c.lineTo(-half, wide(-half) + dy)
        c.closePath()
        c.fillStyle = fill
        c.fill()
      }
      shape(2.2, 'rgba(8,40,90,0.4)')
      shape(0, '#d99a3a')
      const planks = Math.round(o.h / 3.4), step = o.h / planks
      for (let k = 0; k < planks; k++) {
        const x = -half + k * step, y = wide(x + step / 2) - RAIL * 2
        c.fillStyle = k % 2 ? '#f4c565' : '#fbd884'
        c.fillRect(x, -y, step - 0.4, y * 2)
      }
      // Darker towards the low end.
      const shade = c.createLinearGradient(-half, 0, half, 0), dark = `rgba(90,45,0,${0.42 * Math.abs(t)})`
      shade.addColorStop(0, t < 0 ? dark : 'rgba(255,255,255,0.18)')
      shade.addColorStop(1, t < 0 ? 'rgba(255,255,255,0.18)' : dark)
      shape(0, '')
      c.fillStyle = shade
      c.fill()
      for (const side of [-1, 1]) line(c, { x: -half, y: side * (wide(-half) - RAIL) }, { x: half, y: side * (wide(half) - RAIL) }, RAIL * 2, '#e8593a')
      for (const x of [-half * 0.58, half * 0.58]) {
        const s = Math.sign(t) || 1, big = 2.6
        line(c, { x: x - s * big * 0.5, y: -big }, { x: x + s * big * 0.5, y: 0 }, 1.4, '#a8561c')
        line(c, { x: x - s * big * 0.5, y: big }, { x: x + s * big * 0.5, y: 0 }, 1.4, '#a8561c')
      }
      line(c, { x: 0, y: -o.w / 2 }, { x: 0, y: o.w / 2 }, 1.2, '#a8561c')
    })
  })
}

/** The path a wrecking ball swings along, under everything. */
export function drawSwings(c: Ctx, hole: Hole) {
  for (const o of hole.wreckers ?? []) {
    c.beginPath()
    c.arc(o.c.x, o.c.y, o.len, o.angle - o.swing, o.angle + o.swing)
    c.lineWidth = o.r * 2
    c.strokeStyle = 'rgba(20,70,20,0.16)'
    c.stroke()
    c.setLineDash([0.1, 3])
    c.lineWidth = 1.2
    c.strokeStyle = 'rgba(255,255,255,0.7)'
    c.stroke()
    c.setLineDash([])
  }
}

/** Over the ball: a post, a chain, and a heavy iron ball. */
export function drawWreckers(c: Ctx, hole: Hole, time: number) {
  hole.wreckers?.forEach((o: Wrecker) => {
    const at = wreckerAt(o, time), dx = (at.x - o.c.x) / o.len, dy = (at.y - o.c.y) / o.len
    const disc = (p: Vec, r: number, fill: string) => { c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fillStyle = fill; c.fill() }
    line(c, { x: o.c.x + 1, y: o.c.y + 3 }, { x: at.x + 1, y: at.y + 3 }, 1.2, 'rgba(20,70,20,0.28)')
    disc({ x: at.x + 1.4, y: at.y + 3 }, o.r, 'rgba(20,70,20,0.32)')
    for (let d = POST_R; d < o.len - o.r; d += 2.6) line(c, { x: o.c.x + dx * d, y: o.c.y + dy * d }, { x: o.c.x + dx * (d + 1.3), y: o.c.y + dy * (d + 1.3) }, 1.7, '#59606e')
    disc(at, o.r, '#23272f')
    disc({ x: at.x - o.r * 0.08, y: at.y - o.r * 0.1 }, o.r * 0.84, '#3d4450')
    disc({ x: at.x - o.r * 0.32, y: at.y - o.r * 0.36 }, o.r * 0.26, 'rgba(255,255,255,0.55)')
    disc({ x: o.c.x + 0.6, y: o.c.y + 1.8 }, POST_R, 'rgba(20,70,20,0.35)')
    disc(o.c, POST_R, '#f2a516')
    disc(o.c, POST_R * 0.5, '#23272f')
  })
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

/** A ball's path. It lifts off the page where a portal moved the ball. */
function trace(c: Ctx, points: Vec[]) {
  points.forEach((p, i) => (i && Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) < 13 ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)))
}

/** Where the last tee shot went. */
/** `bold` for looking back at a winning shot. */
export function drawGhost(c: Ctx, points: Vec[], bold = false) {
  if (points.length < 2) return
  c.beginPath()
  trace(c, points)
  c.setLineDash([0.1, 3])
  c.lineWidth = bold ? 1.4 : 1
  c.strokeStyle = bold ? '#fff' : 'rgba(255,255,255,0.6)'
  c.stroke()
  c.setLineDash([])
}

/** Winning shots drawn from the tee to the cup, each in its own colour. */
export function drawPaths(c: Ctx, paths: Vec[][]) {
  paths.forEach((points, i) => {
    c.beginPath()
    trace(c, points)
    for (const [width, color] of [[1.4, 'rgba(13,36,80,0.4)'], [0.8, ['#ff7ac0', '#ffa03a', '#b98cff'][i % 3]]] as const) {
      c.lineWidth = width
      c.strokeStyle = color
      c.stroke()
    }
  })
}

/** A finger slowly pulling back and letting go, over and over, to show how it's done. */
export function drawLesson(c: Ctx, ball: Vec, shot: { angle: number; power: number }, pull: number, time: number) {
  const t = (time % 4) / 4, k = Math.min(1, Math.max(0, (t - 0.12) / 0.5)), far = k * k * (3 - 2 * k)
  c.save()
  c.globalAlpha = 0.85 * Math.min(1, t / 0.1, Math.max(0, (0.84 - t) / 0.08))
  if (far > 0.05) drawAim(c, ball, shot.angle, shot.power * far, pull)
  const len = 4 + pull * shot.power * far
  c.beginPath()
  c.arc(ball.x - Math.cos(shot.angle) * len, ball.y - Math.sin(shot.angle) * len, 6, 0, 7)
  c.fillStyle = 'rgba(255,255,255,0.75)'
  c.strokeStyle = '#1d2f63'
  c.lineWidth = 1
  c.fill()
  c.stroke()
  c.restore()
}

/** `wins` turns the dots green: letting go now would sink it. */
export function drawAim(c: Ctx, ball: Vec, angle: number, power: number, pull: number, wins = false) {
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
    c.arc(ball.x + dx * d, ball.y + dy * d, wins ? 1.5 - i * 0.08 : 0.9 - i * 0.08, 0, 7)
    c.fillStyle = wins ? WIN : `rgba(255,255,255,${0.95 - i * 0.12})`
    if (wins) {
      c.lineWidth = 0.9
      c.strokeStyle = '#0d2450'
      c.stroke()
    }
    c.fill()
  }
}

const WIN = '#3dff7c'
/** Small enough to stay above the bottom of the screen. */
const MAP_IN = 5, MAP_OUT = 50
const mapRadius = (power: number) => MAP_IN + (MAP_OUT - MAP_IN) * power

/**
 * The winning patches worth showing. Hairline gaps are closed so each patch
 * reads as one shape, and specks that nobody could hit on purpose are left out,
 * unless `specks` asks for them.
 */
export function clearPatches({ angles, powers, phases, wins }: Omit<AceMap, 'ways'>, specks = false) {
  const at = (i: number, j: number) => ((i + angles) % angles) * powers + j
  // Join cells a few steps apart, about 1.5 degrees or 4% power.
  const di = Math.max(1, Math.round(angles / 360)), dj = Math.max(1, Math.round(powers * 0.04))
  const group = new Int32Array(wins.length).fill(-1), sizes: number[] = []
  for (let start = 0; start < wins.length; start++) {
    if (!wins[start] || group[start] >= 0) continue
    const id = sizes.length, queue = [start]
    let size = 0
    group[start] = id
    while (queue.length) {
      const k = queue.pop()!, i = Math.floor(k / powers), j = k % powers
      // Size as drawn: cells further out are bigger.
      size += (mapRadius((j + 0.5) / powers) * wins[k]) / phases / angles / powers
      for (let a = -di; a <= di; a++) for (let p = Math.max(0, j - dj); p <= Math.min(powers - 1, j + dj); p++) {
        const n = at(i + a, p)
        if (wins[n] && group[n] < 0) { group[n] = id; queue.push(n) }
      }
    }
    sizes.push(size)
  }
  const least = specks ? 0 : Math.max(...sizes, 0) * SPECK
  const kept = wins.map((n, k) => (n && sizes[group[k]] >= least ? n : 0)), shown = kept.slice()
  // Fill a gap when the same patch is on both sides of it.
  for (let i = 0; i < angles; i++) for (let j = 0; j < powers; j++) {
    if (kept[at(i, j)]) continue
    const across = (a: number, p: number, far: number) => {
      for (let n = 1; n <= far; n++) {
        const q = j + p * n
        if (q < 0 || q >= powers) return 0
        if (kept[at(i + a * n, q)]) return kept[at(i + a * n, q)]
      }
      return 0
    }
    const side = Math.min(across(-1, 0, di), across(1, 0, di)), along = Math.min(across(0, -1, dj), across(0, 1, dj))
    shown[at(i, j)] = Math.max(side, along)
  }
  return shown
}
/** Patches smaller than this share of the biggest one are left out. */
const SPECK = 0.12

/** The winning shots: direction from the ball is aim, distance out is power. */
export function drawAceMap(c: Ctx, tee: Vec, map: Omit<AceMap, 'ways'>, lucky = false) {
  c.beginPath()
  c.arc(tee.x, tee.y, MAP_OUT, 0, 7)
  c.fillStyle = 'rgba(10,25,60,0.45)'
  c.fill()
  const half = Math.PI / map.angles, thick = 0.5 / map.powers, shown = lucky ? map.wins : clearPatches(map, true), most = Math.max(...shown)
  for (let i = 0; i < map.angles; i++)
    for (let j = 0; j < map.powers; j++) {
      const wins = shown[i * map.powers + j]
      // With luck about, nearly any shot can go in, so only good bets show, the best ones brightest.
      if (!wins || (lucky && wins < most * 0.55)) continue
      const a = angleAt(map, i), p = powerAt(map, j)
      c.beginPath()
      c.arc(tee.x, tee.y, mapRadius(p + thick), a - half, a + half)
      c.arc(tee.x, tee.y, mapRadius(p - thick), a + half, a - half, true)
      c.fillStyle = `rgba(110,215,255,${lucky ? (wins / most) ** 1.5 : 0.5 + (0.5 * wins) / map.phases})`
      c.fill()
    }
}

/** Where the current pull lands on the map: on yellow it goes in, and the dot turns green. */
export function drawMapDot(c: Ctx, tee: Vec, angle: number, power: number, wins: boolean) {
  const r = mapRadius(power)
  c.beginPath()
  c.arc(tee.x + Math.cos(angle) * r, tee.y + Math.sin(angle) * r, 1.3, 0, 7)
  c.lineWidth = 0.9
  c.strokeStyle = '#0d2450'
  c.stroke()
  c.fillStyle = wins ? WIN : '#fff'
  c.fill()
}

/** Each button and whatever it moves share a colour. */
const BUTTONS = [['#ef3d4f', '#9c1b2e'], ['#2f7bff', '#173f94']]
const moved = (p: Vec, by: Vec, k: number) => ({ x: p.x + by.x * k, y: p.y + by.y * k })

/** A dashed outline of where something will slide to, or came from. */
function outlineOf(c: Ctx, a: Vec, b: Vec, half: number, color: string) {
  const l = Math.hypot(b.x - a.x, b.y - a.y)
  turned(c, { c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, angle: Math.atan2(b.y - a.y, b.x - a.x) }, () => {
    c.beginPath()
    c.roundRect(-l / 2 - half, -half, l + half * 2, half * 2, half)
    c.setLineDash([2, 2])
    c.lineWidth = 0.8
    c.strokeStyle = color
    c.stroke()
    c.setLineDash([])
  })
}

/** Moving bridges and flat buttons, under the ball. */
export function drawMovers(c: Ctx, hole: Hole, b: Ball, time: number) {
  for (const o of hole.bridges ?? []) if (o.move) {
    const k = bridgeShift(o, b, time)
    if (o.button !== undefined) turned(c, { ...o, c: moved(o.c, o.move, k < 0.5 ? 1 : 0) }, () => {
      c.setLineDash([2.5, 2.5])
      c.lineWidth = 0.9
      c.strokeStyle = BUTTONS[o.button!][0]
      c.strokeRect(-o.h / 2, -o.w / 2, o.h, o.w)
      c.setLineDash([])
    })
    const at = { ...o, c: moved(o.c, o.move, k) }
    drawPlanks(c, at)
    turned(c, at, () => {
      for (const side of [-1, 1]) line(c, { x: -o.h / 2, y: (side * o.w) / 2 }, { x: o.h / 2, y: (side * o.w) / 2 }, 1.8, o.button === undefined ? '#ef4a5f' : BUTTONS[o.button][0])
    })
  }
  hole.buttons?.forEach((o, i) => {
    const on = b.pressed[i] !== undefined, [color, side] = BUTTONS[i]
    const disc = (r: number, dy: number, fill: string) => { c.beginPath(); c.arc(o.c.x, o.c.y + dy, r, 0, 7); c.fillStyle = fill; c.fill() }
    if (o.to) {
      line(c, o.c, o.to, o.r * 2, side, 1.6)
      line(c, o.c, o.to, o.r * 2, color)
      line(c, o.c, o.to, o.r * 0.8, on ? '#fff6a8' : '#ffd9de')
      return
    }
    disc(o.r + 1.4, 0, CREAM)
    disc(o.r, 0, side)
    disc(o.r - 0.6, on ? 0 : -1.2, on ? side : color)
    if (!on) disc(o.r * 0.45, -1.6, 'rgba(255,255,255,0.45)')
  })
}

export function drawGates(c: Ctx, hole: Hole, b: Ball) {
  for (const o of hole.gates ?? []) {
    const k = pressedShift(b, o.button), [color, side] = BUTTONS[o.button], end = k < 0.5 ? 1 : 0
    outlineOf(c, moved(o.a, o.move, end), moved(o.b, o.move, end), o.r, color)
    const p = moved(o.a, o.move, k), q = moved(o.b, o.move, k)
    line(c, p, q, o.r * 2, 'rgba(20,80,20,0.3)', 3)
    line(c, p, q, o.r * 2, side, 1.4)
    line(c, p, q, o.r * 2, color)
  }
}

const PORTALS = [['#12c9e8', '#0a4a7a'], ['#ff9a2e', '#8a3a10']]
/** Swirling rings. Two of the same colour are joined. */
export function drawPortals(c: Ctx, hole: Hole, time: number) {
  hole.portals?.forEach((o, i) => {
    const [color, deep] = PORTALS[i % PORTALS.length]
    for (const at of [o.a, o.b]) {
      const disc = (r: number, fill: string) => { c.beginPath(); c.arc(at.x, at.y, r, 0, 7); c.fillStyle = fill; c.fill() }
      disc(o.r + 1.2, '#fff')
      disc(o.r, deep)
      c.lineWidth = 1.5
      c.strokeStyle = color
      for (let k = 0; k < 3; k++) {
        const turn = time * 1.3 + (k * Math.PI * 2) / 3
        c.beginPath()
        for (let j = 0; j <= 14; j++) { const r = (o.r - 0.8) * (1 - j / 16), a = turn + j * 0.22; c.lineTo(at.x + Math.cos(a) * r, at.y + Math.sin(a) * r) }
        c.stroke()
      }
      c.beginPath()
      c.arc(at.x, at.y, o.r, 0, 7)
      c.stroke()
    }
  })
}

/** Records spinning on the floor, or floating on water. */
/** Dim sum riding round on a wooden turntable. */
function lazySusan(c: Ctx, o: Disc, time: number) {
  const turn = time * discTurn(o), way = Math.sign(o.spin), { count, at, r } = o.dishes!
  const round = (x: number, y: number, size: number, fill: string) => { c.beginPath(); c.arc(x, y, size, 0, 7); c.fillStyle = fill; c.fill() }
  const ring = (x: number, y: number, size: number, width: number, color: string) => { c.beginPath(); c.arc(x, y, size, 0, 7); c.lineWidth = width; c.strokeStyle = color; c.stroke() }
  round(o.c.x, o.c.y + 2, o.r + 0.8, 'rgba(10,30,40,0.35)')
  round(o.c.x, o.c.y, o.r + 0.8, '#7a3b1d')
  round(o.c.x, o.c.y, o.r - 0.6, '#c9834a')
  ring(o.c.x, o.c.y, o.r - 2.2, 0.7, '#f3cf8e')
  // Between the dishes, arrows for the way it turns.
  for (let k = 0; k < count; k++) {
    const a = turn + ((k + 0.5) / count) * Math.PI * 2
    c.save()
    c.translate(o.c.x + Math.cos(a) * at, o.c.y + Math.sin(a) * at)
    c.rotate(a + (way * Math.PI) / 2)
    chevron(c, 0, 0, 2.6, 1.2, 'rgba(255,240,205,0.85)')
    c.restore()
  }
  round(o.c.x, o.c.y, o.r * 0.17, '#d8432f')
  ring(o.c.x, o.c.y, o.r * 0.1, 0.6, '#ffd98a')
  for (let k = 0; k < count; k++) {
    const p = dishAt(o, k, time), kind = k % 3
    round(p.x + 0.5, p.y + 1.5, r, 'rgba(60,20,5,0.4)')
    c.save()
    c.translate(p.x, p.y)
    c.rotate(turn)
    if (kind === 1) {
      // A plate of egg tarts.
      round(0, 0, r, '#b9c6d8')
      round(0, 0, r * 0.92, '#fff')
      for (let j = 0; j < 3; j++) {
        const x = Math.cos((j * Math.PI * 2) / 3) * r * 0.42, y = Math.sin((j * Math.PI * 2) / 3) * r * 0.42
        round(x, y, r * 0.35, '#c9782b')
        round(x, y, r * 0.3, '#eeb765')
        round(x, y, r * 0.22, '#ffd52e')
        round(x - r * 0.06, y - r * 0.07, r * 0.06, '#fff3a8')
      }
    } else if (kind === 0) {
      // Shrimp dumplings (har gow) in a bamboo steamer: see-through pleated wrappers, with pink shrimp inside.
      round(0, 0, r, '#8f5520')
      round(0, 0, r * 0.93, '#e3b266')
      round(0, 0, r * 0.82, '#9c6a33')
      round(0, 0, r * 0.78, '#f1d9a4')
      for (const [x, y] of [[0, -0.37], [-0.37, 0.25], [0.37, 0.25]]) {
        c.save()
        c.translate(x * r, y * r)
        c.scale(r * 0.4, r * 0.4)
        const body = (grow: number, fill: string, dy = 0) => { c.beginPath(); c.moveTo(-grow, 0.3 + dy); c.bezierCurveTo(-grow, -0.75 * grow + dy, grow, -0.75 * grow + dy, grow, 0.3 + dy); c.bezierCurveTo(0.75 * grow, 0.85 * grow + dy, -0.75 * grow, 0.85 * grow + dy, -grow, 0.3 + dy); c.fillStyle = fill; c.fill() }
        body(1, 'rgba(110,65,20,0.45)', 0.16)
        // The pinched ridge along the top, then the plump wrapper with shrimp showing through.
        for (let k = -3; k <= 3; k++) round(k * 0.25, -0.46 + k * k * 0.05, 0.19, k % 2 ? '#ecd9cd' : '#fffdfa')
        body(1, '#fff7f1')
        body(0.76, '#ffdccf', 0.1)
        body(0.52, '#ffab93', 0.17)
        for (let k = -2; k <= 2; k++) line(c, { x: k * 0.25, y: -0.36 + k * k * 0.06 }, { x: k * 0.17, y: -0.04 + k * k * 0.02 }, 0.06, '#dfc4b5')
        c.restore()
      }
    } else {
      // Baked BBQ pork buns: shiny, golden brown, with sesame on top.
      round(0, 0, r, '#b9c6d8')
      round(0, 0, r * 0.92, '#fff')
      for (let j = 0; j < 3; j++) {
        const x = Math.cos((j * Math.PI * 2) / 3) * r * 0.41, y = Math.sin((j * Math.PI * 2) / 3) * r * 0.41
        round(x, y, r * 0.4, '#a8501a')
        round(x, y - r * 0.02, r * 0.36, '#d97a26')
        round(x - r * 0.03, y - r * 0.05, r * 0.26, '#eb9a3c')
        round(x - r * 0.12, y - r * 0.14, r * 0.08, '#ffe0a3')
        for (const [dx, dy] of [[0.06, -0.1], [0.13, 0.04], [0, 0.07], [-0.1, 0.04]]) round(x + dx * r, y + dy * r, r * 0.028, '#fff3cf')
      }
    }
    c.restore()
  }
}

export function drawDiscs(c: Ctx, hole: Hole, time: number) {
  for (const o of hole.discs ?? []) {
    const disc = (r: number, fill: string, dy = 0) => { c.beginPath(); c.arc(o.c.x, o.c.y + dy, r, 0, 7); c.fillStyle = fill; c.fill() }
    const turn = time * discTurn(o), way = Math.sign(o.spin)
    if (o.dishes) { lazySusan(c, o, time); continue }
    disc(o.r + 0.8, 'rgba(10,30,40,0.35)', 1.8)
    disc(o.r + 0.8, '#e9e4f5')
    disc(o.r, '#2a2340')
    c.lineWidth = 0.5
    c.strokeStyle = 'rgba(255,255,255,0.13)'
    for (let r = o.r - 2; r > o.r * 0.42; r -= 2) { c.beginPath(); c.arc(o.c.x, o.c.y, r, 0, 7); c.stroke() }
    // Arrows chase each other round, so the way it turns is clear at a glance.
    for (let k = 0; k < 3; k++) {
      const a = turn + (k * Math.PI * 2) / 3, r = o.r * 0.74
      c.beginPath()
      c.arc(o.c.x, o.c.y, r, a - way * 0.95, a, way < 0)
      c.lineWidth = 1.7
      c.strokeStyle = '#ffd23f'
      c.stroke()
      c.save()
      c.translate(o.c.x + Math.cos(a) * r, o.c.y + Math.sin(a) * r)
      c.rotate(a + (way * Math.PI) / 2)
      c.beginPath()
      c.moveTo(3.4, 0)
      c.lineTo(-0.8, -2.7)
      c.lineTo(-0.8, 2.7)
      c.fillStyle = '#ffd23f'
      c.fill()
      c.restore()
    }
    disc(o.r * 0.36, '#ff5d8f')
    c.beginPath()
    c.moveTo(o.c.x, o.c.y)
    c.arc(o.c.x, o.c.y, o.r * 0.36, turn, turn + 1.6)
    c.fillStyle = '#ffa3c0'
    c.fill()
    disc(1.1, '#fff')
  }
}

function drawBrick(c: Ctx, { a, b, r }: Pane, gone: boolean) {
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy), n = Math.max(2, Math.round(l / 6)), wide = l / n
  turned(c, { c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, angle: Math.atan2(dy, dx) }, () => {
    for (let k = 0; k < n; k++) {
      const x = -l / 2 + k * wide
      // Crumbs mark where it stood.
      if (gone) { c.fillStyle = 'rgba(190,84,40,0.75)'; c.fillRect(x + wide * 0.3, (k % 2) * 2 - 1.4, 1.3, 1.3); continue }
      c.beginPath()
      c.roundRect(x + 0.3, -r + 1.3, wide - 0.6, r * 2, 0.8)
      c.fillStyle = '#8a3517'
      c.fill()
      c.beginPath()
      c.roundRect(x + 0.3, -r, wide - 0.6, r * 2, 0.8)
      c.fillStyle = k % 2 ? '#f0783c' : '#e4642b'
      c.fill()
    }
  })
}

/** Glass, until this shot smashes it. Bricks, until they've bounced the ball once. */
export function drawPanes(c: Ctx, hole: Hole, b: Ball) {
  hole.panes?.forEach((o, i) => {
    if (o.brick) { drawBrick(c, o, !!b.broken[i]); return }
    const dx = o.b.x - o.a.x, dy = o.b.y - o.a.y, l = Math.hypot(dx, dy), on = (d: number, off = 0) => ({ x: o.a.x + (dx * d) / l - (dy / l) * off, y: o.a.y + (dy * d) / l + (dx / l) * off })
    if (b.broken[i]) {
      for (let k = 0; k < l; k += 3.1) if (k < 5 || k > l - 5) line(c, on(k, -0.6), on(k + 1.6, 0.7), 0.8, 'rgba(216,244,255,0.9)')
    } else {
      line(c, o.a, o.b, o.r * 2, 'rgba(20,80,20,0.25)', 2)
      line(c, o.a, o.b, o.r * 2, '#8fdcf5')
      line(c, o.a, o.b, o.r * 1.1, '#dff7ff')
      for (let k = 4; k < l - 3; k += 8) line(c, on(k, 1), on(k + 2, -1), 0.7, '#fff')
    }
    for (const p of [o.a, o.b]) { c.beginPath(); c.arc(p.x, p.y, o.r + 0.6, 0, 7); c.fillStyle = CREAM; c.fill() }
  })
}

/** Rings close in on a magnet to show it pulls. */
export function drawMagnets(c: Ctx, hole: Hole, time: number) {
  for (const m of hole.magnets ?? []) {
    for (const step of [0, 1 / 3, 2 / 3]) {
      const f = 1 - ((time * 0.18 + step) % 1)
      c.beginPath()
      c.arc(m.c.x, m.c.y, MAGNET_R + f * (m.r - MAGNET_R), 0, 7)
      c.lineWidth = 0.8
      c.strokeStyle = `rgba(140,50,190,${0.6 * (1 - f)})`
      c.stroke()
    }
    // A horseshoe magnet: red arch with white tips.
    const { x, y } = m.c
    c.beginPath()
    c.arc(x, y + 1.4, MAGNET_R, 0, 7)
    c.fillStyle = '#3b1a55'
    c.fill()
    c.beginPath()
    c.arc(x, y, MAGNET_R, 0, 7)
    c.fillStyle = '#f3e6ff'
    c.fill()
    c.save()
    c.lineCap = 'butt'
    c.lineWidth = 1.7
    c.strokeStyle = '#e8364f'
    c.beginPath()
    c.moveTo(x - 1.7, y + 1.2)
    c.arc(x, y - 0.3, 1.7, Math.PI, 0)
    c.lineTo(x + 1.7, y + 1.2)
    c.stroke()
    c.fillStyle = '#5a5a6e'
    c.fillRect(x - 2.55, y + 1.2, 1.7, 1.2)
    c.fillRect(x + 0.85, y + 1.2, 1.7, 1.2)
    c.restore()
  }
}

/** Over the ball: it rolls through the tunnel under the roof. */
export function drawMills(c: Ctx, hole: Hole, time: number) {
  for (const m of hole.mills ?? []) {
    const w = m.half + MILL_SIDE + 1.5, top = m.c.y - m.deep, x = m.c.x
    c.fillStyle = 'rgba(20,80,20,0.3)'
    c.fillRect(x - w, top + 3, w * 2, m.deep)
    c.fillStyle = '#b5523b'
    c.fillRect(x - w, top, w * 2, m.deep)
    c.fillStyle = '#d06a4c'
    c.fillRect(x - w, top, w * 2, m.deep * 0.45)
    for (let y = top + 4; y < m.c.y - 7; y += 4) line(c, { x: x - w + 1, y }, { x: x + w - 1, y }, 0.5, 'rgba(90,30,20,0.35)')
    // The front wall, with the doorway in it.
    c.fillStyle = CREAM
    c.fillRect(x - w, m.c.y - 7, w * 2, 7)
    c.fillStyle = '#4a2a1c'
    c.beginPath()
    c.roundRect(x - m.half, m.c.y - 7, m.half * 2, 7, [4, 4, 0, 0])
    c.fill()
    const hub = { x, y: m.c.y + 2 - m.len }
    for (let i = 0; i < m.arms; i++) {
      const a = sailAngle(m, time, i), tip = { x: hub.x + Math.sin(a) * m.len, y: hub.y + Math.cos(a) * m.len }
      const root = { x: hub.x + Math.sin(a) * 5, y: hub.y + Math.cos(a) * 5 }
      line(c, root, tip, 5.4, 'rgba(40,20,20,0.28)', 1.8)
      line(c, hub, tip, 1.4, '#7a4a2a')
      line(c, root, tip, 5.4, '#fff8e6')
      line(c, root, tip, 1, '#ef4a5f')
    }
    c.beginPath()
    c.arc(hub.x, hub.y, 2.8, 0, 7)
    c.fillStyle = '#ef4a5f'
    c.fill()
  }
}

/** The strip each cannon can land the ball on, and a target where it will land once it's loaded. Under the ball. */
export function drawTargets(c: Ctx, hole: Hole, time: number, b: Ball, pace: number) {
  hole.cannons?.forEach((o, i) => {
    const loaded = b.gun === i + 1, [near, far] = CANNON_RANGE
    turned(c, { c: o.c, angle: cannonAngle(o, time) }, () => {
      const from = o.reach * near, to = o.reach * far, wide = (d: number) => 2.5 + (d / to) * 2
      c.beginPath()
      c.moveTo(from, -wide(from))
      c.lineTo(to, -wide(to))
      c.arc(to, 0, wide(to), -Math.PI / 2, Math.PI / 2)
      c.lineTo(from, wide(from))
      c.arc(from, 0, wide(from), Math.PI / 2, -Math.PI / 2)
      c.fillStyle = 'rgba(255,255,255,0.16)'
      c.fill()
      c.lineWidth = 0.7
      c.strokeStyle = 'rgba(255,255,255,0.6)'
      c.stroke()
      // Arrows grow with distance: hit it harder to land further up.
      for (let k = 0; k < 4; k++) {
        const x = from + ((k + 0.5) * (to - from)) / 4, r = 1.2 + k * 0.5
        c.beginPath()
        c.moveTo(x - r * 0.6, -r)
        c.lineTo(x + r * 0.6, 0)
        c.lineTo(x - r * 0.6, r)
        c.lineWidth = 1
        c.strokeStyle = 'rgba(255,255,255,0.8)'
        c.stroke()
      }
      if (!loaded) return
      const x = cannonReach(o, Math.hypot(b.vx, b.vy), pace)
      for (const [r, color] of [[5.2, '#ef3d4f'], [3.6, '#fff'], [2, '#ef3d4f']] as const) {
        c.beginPath()
        c.arc(x, 0, r, 0, 7)
        c.fillStyle = color
        c.fill()
      }
    })
  })
}

/** Over the ball, which sits in the barrel until the fuse burns down. `fuse`: seconds left if loaded, `kick`: recoil, 0-1. */
export function drawCannons(c: Ctx, hole: Hole, time: number, gun: number, fuse: number, kick: number[]) {
  hole.cannons?.forEach((o, i) => {
    const loaded = gun === i + 1, swell = loaded ? 1 + 0.12 * Math.sin((1 - fuse / FUSE) * Math.PI) : 1
    turned(c, { c: o.c, angle: cannonAngle(o, time) }, () => {
      c.translate(-(kick[i] ?? 0) * 4, 0)
      c.scale(swell, swell)
      c.fillStyle = 'rgba(20,60,20,0.35)'
      c.beginPath()
      c.roundRect(-6, -4.5, 19, 11.5, 5)
      c.fill()
      for (const side of [-1, 1]) {
        c.beginPath()
        c.roundRect(-4.5, side * 6.6 - 1.4, 9, 2.8, 1.2)
        c.fillStyle = '#8a5a26'
        c.fill()
      }
      c.beginPath()
      c.roundRect(-6.5, -5.4, 18, 10.8, [5.4, 2, 2, 5.4])
      c.fillStyle = '#26345f'
      c.fill()
      c.beginPath()
      c.roundRect(-5.5, -4.4, 16, 3, 1.5)
      c.fillStyle = 'rgba(255,255,255,0.18)'
      c.fill()
      c.fillStyle = '#ffd23f'
      c.fillRect(1.5, -5.4, 2, 10.8)
      c.beginPath()
      c.roundRect(9.5, -6.2, 3.4, 12.4, 1.4)
      c.fillStyle = '#3a4c86'
      c.fill()
      c.beginPath()
      c.ellipse(12.4, 0, 1.2, 4, 0, 0, 7)
      c.fillStyle = '#0c1230'
      c.fill()
      if (loaded) for (let k = 0; k < 5; k++) {
        const a = k * 1.26 + time * 25
        line(c, { x: -8, y: 0 }, { x: -8 + Math.cos(a) * 3, y: Math.sin(a) * 3 }, 0.9, k % 2 ? '#ffd23f' : '#ff7a2f')
      }
    })
  })
}

/** Trapdoors, turning bridges and trampolines, under the ball. `squash`: how far each trampoline is pushed in, 0-1. */
export function drawDecks(c: Ctx, hole: Hole, time: number, squash: number[]) {
  for (const o of hole.traps ?? []) {
    const k = trapTime(o, time), soon = SHUT - k
    // How far it hangs open, 0-1. It drops fast and swings back up a little before it can hold a ball.
    const open = k < SHUT ? 0 : Math.min(1, (k - SHUT) * o.period / 0.12, (1 - k) * o.period / 0.3)
    const warn = soon > 0 && soon * o.period < 0.7
    // A slow wobble that builds up gently.
    const shake = warn ? Math.sin(time * 20) * 0.22 * (1 - (soon * o.period) / 0.7) : 0
    turned(c, o, () => {
      // Posts on the banks show where the doors are, even while they're open.
      for (const x of [-1, 1]) for (const y of [-1, 1]) {
        c.beginPath()
        c.arc((x * o.h) / 2, y * (o.w / 2 + 1.2), 1.7, 0, 7)
        c.fillStyle = warn ? '#ffb03a' : open > 0 ? '#ef4a5f' : '#fbe6bd'
        c.fill()
      }
      const long = (o.h / 2) * (1 - 0.82 * open)
      for (const side of [-1, 1]) {
        const x = side < 0 ? -o.h / 2 : o.h / 2 - long
        c.fillStyle = open ? '#8a5a26' : '#d9a05b'
        c.fillRect(x, -o.w / 2 + shake, long, o.w)
        c.fillStyle = 'rgba(110,60,20,0.55)'
        for (let i = 1; i < 4; i++) c.fillRect(x + (long * i) / 4 - 0.3, -o.w / 2 + shake, 0.6, o.w)
        c.strokeStyle = warn ? '#ffb03a' : '#8a4f1d'
        c.lineWidth = 0.9
        c.strokeRect(x, -o.w / 2 + shake, long, o.w)
      }
    })
  }
  for (const o of hole.turners ?? []) {
    const deck = { c: o.c, w: o.w, h: o.len * 2, angle: turnerAngle(o, time) }
    // The ring its ends sweep round.
    c.beginPath()
    if (o.swing) for (const end of [0, Math.PI]) { c.moveTo(o.c.x + Math.cos(o.angle + end - o.swing) * o.len, o.c.y + Math.sin(o.angle + end - o.swing) * o.len); c.arc(o.c.x, o.c.y, o.len, o.angle + end - o.swing, o.angle + end + o.swing) }
    else c.arc(o.c.x, o.c.y, o.len, 0, 7)
    c.setLineDash([0.1, 3])
    c.lineWidth = 1.2
    c.strokeStyle = 'rgba(255,255,255,0.6)'
    c.stroke()
    c.setLineDash([])
    drawPlanks(c, deck)
    turned(c, deck, () => {
      for (const side of [-1, 1]) {
        const y = side * (o.w / 2 + RAIL)
        line(c, { x: -o.len, y }, { x: o.len, y }, RAIL * 2, '#c23349', 0.8)
        line(c, { x: -o.len, y }, { x: o.len, y }, RAIL * 2, '#ef4a5f')
      }
      c.beginPath()
      c.arc(0, 0, 2, 0, 7)
      c.fillStyle = '#8a4f1d'
      c.fill()
    })
  }
  hole.trampolines?.forEach((o, i) => {
    const dip = squash[i] ?? 0, bob = Math.sin(time * 2 + i * 2) * 0.3
    const disc = (r: number, dy: number, fill: string) => { c.beginPath(); c.arc(o.c.x, o.c.y + dy + bob, r, 0, 7); c.fillStyle = fill; c.fill() }
    disc(o.r + 0.6, 1.8, 'rgba(10,40,110,0.4)')
    disc(o.r, 0, '#fff')
    // Striped rim.
    for (let k = 0; k < 8; k += 2) {
      c.beginPath()
      c.arc(o.c.x, o.c.y + bob, o.r - 1, (k * Math.PI) / 4, ((k + 1) * Math.PI) / 4)
      c.lineWidth = 2
      c.strokeStyle = '#ff7a2f'
      c.stroke()
    }
    disc(o.r - 2, 0, '#2b2f63')
    disc((o.r - 2) * (1 - 0.35 * dip), dip * 1.2, dip > 0.05 ? '#5a62c4' : '#3c4390')
    c.beginPath()
    c.arc(o.c.x, o.c.y + bob + dip * 1.2, (o.r - 2) * 0.45, 0, 7)
    c.lineWidth = 0.7
    c.strokeStyle = 'rgba(255,255,255,0.55)'
    c.stroke()
  })
}

/** Pool balls 1 to 8, in their usual colours. */
const POOL = ['#f7c52b', '#2563d9', '#e23b3b', '#7a3fc0', '#f2802b', '#1f8f4d', '#9b2f3f', '#1b1d28']
const BEACH = ['#ff5f6d', '#fff', '#ffd23f', '#fff', '#3da9fc', '#fff']
type V3 = [number, number, number]
/** Which way a ball is turned: where its number points, with z towards the player, and which way is down for that number. */
export interface Turn { face: V3; down: V3 }
export const UPRIGHT: Turn = { face: [0, 0, 1], down: [0, 1, 0] }
/** Turn a ball of size r the way it does when it rolls this far, so its top goes over and under in the direction it's heading. */
export function roll({ face, down }: Turn, dx: number, dy: number, r: number): Turn {
  const d = Math.hypot(dx, dy)
  if (d < 1e-7) return { face, down }
  const x = dx / d, y = dy / d, cos = Math.cos(d / r), sin = Math.sin(d / r)
  const spin = ([a, b, c]: V3): V3 => {
    const along = a * x + b * y, more = along * cos + c * sin - along
    return [a + x * more, b + y * more, c * cos - along * sin]
  }
  return { face: spin(face), down: spin(down) }
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** Pool balls and beach balls, turned the way they have rolled. */
export function drawLoose(c: Ctx, hole: Hole, b: Ball, turns: Turn[]) {
  hole.balls?.forEach((o, i) => {
    const at = b.loose[i], x = at?.x ?? o.c.x, y = at?.y ?? o.c.y, light = o.weight < 0.5
    if (at?.gone) return
    const disc = (px: number, py: number, r: number, fill: string) => { c.beginPath(); c.arc(px, py, r, 0, 7); c.fillStyle = fill; c.fill() }
    const { face, down } = turns[i] ?? UPRIGHT
    disc(x + 0.8, y + 1.5, o.r, 'rgba(15,70,20,0.35)')
    /** Draw on a round patch of the ball around `n`, as wide as `size`. Units inside are the ball's radius. */
    const patch = (n: V3, size: number, inside: () => void) => {
      if (n[2] < 0.03) return
      const right = cross(down, n), out = Math.sqrt(1 - size * size)
      c.save()
      c.transform(right[0] * o.r, right[1] * o.r, down[0] * o.r, down[1] * o.r, x + n[0] * out * o.r, y + n[1] * out * o.r)
      inside()
      c.restore()
    }
    const back: V3 = [-face[0], -face[1], -face[2]]
    if (light) {
      disc(x, y, o.r, '#fff')
      c.save()
      c.beginPath()
      c.arc(x, y, o.r, 0, 7)
      c.clip()
      // Coloured strips from pole to pole, in small tiles. A tile over the edge only counts up to the edge.
      const right = cross(down, face)
      BEACH.forEach((color, k) => {
        if (color === '#fff') return
        c.beginPath()
        for (let q = 0; q < 10; q++) for (let e = 0; e < 3; e++) {
          const tile = [[q, e], [q + 1, e], [q + 1, e + 1], [q, e + 1]].map(([row, part]) => {
            const a = (row / 10) * Math.PI, turn = ((k + part / 3) * Math.PI) / 3, u = Math.cos(turn) * Math.sin(a), v = Math.sin(turn) * Math.sin(a), w = Math.cos(a)
            return [0, 1, 2].map((d) => right[d] * u + down[d] * v + face[d] * w) as V3
          })
          if (tile.every((n) => n[2] <= 0)) continue
          tile.forEach((n, m) => {
            const f = n[2] < 0 ? 1 / Math.max(0.01, Math.hypot(n[0], n[1])) : 1
            if (m) c.lineTo(x + n[0] * f * o.r, y + n[1] * f * o.r)
            else c.moveTo(x + n[0] * f * o.r, y + n[1] * f * o.r)
          })
          c.closePath()
        }
        c.fillStyle = color
        c.fill()
      })
      for (const n of [face, back]) patch(n, 0.17, () => disc(0, 0, 0.17, '#fff'))
      c.restore()
      c.beginPath()
      c.arc(x, y, o.r, 0, 7)
      c.lineWidth = 0.5
      c.strokeStyle = 'rgba(20,50,90,0.35)'
      c.stroke()
      disc(x - o.r * 0.35, y - o.r * 0.4, o.r * 0.18, 'rgba(255,255,255,0.65)')
    } else {
      disc(x, y, o.r, POOL[(o.n ?? 8) - 1])
      // Like on real ones, the number is on both sides.
      for (const n of [face, back]) patch(n, 0.55, () => {
        disc(0, 0, 0.55, '#fff')
        c.fillStyle = '#1b1d28'
        // Tiny font sizes get rounded, so write it big and shrink it.
        c.scale(0.05, 0.05)
        c.font = '800 19px sans-serif'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText(`${o.n ?? 8}`, 0, 1)
      })
      disc(x - o.r * 0.42, y - o.r * 0.5, o.r * 0.17, 'rgba(255,255,255,0.6)')
    }
  })
}

/** `back`: how far it still has to turn back to its starting place after a miss. */
export function drawHoops(c: Ctx, hole: Hole, time: number, back = 0) {
  for (const o of hole.hoops ?? []) {
    const mid = hoopAngle(o, time) + back, from = mid + o.gap / 2, to = mid - o.gap / 2 + Math.PI * 2
    const arc = (width: number, color: string, dy = 0) => { c.beginPath(); c.arc(o.c.x, o.c.y + dy, o.r, from, to); c.lineWidth = width; c.strokeStyle = color; c.stroke() }
    c.beginPath()
    c.arc(o.c.x, o.c.y, o.r, 0, 7)
    c.fillStyle = 'rgba(255,255,255,0.13)'
    c.fill()
    c.lineCap = 'round'
    arc(RIM * 2, 'rgba(15,70,20,0.35)', 2.4)
    arc(RIM * 2, o.sticky ? '#0f7f86' : '#b8571a', 1.4)
    arc(RIM * 2, o.sticky ? '#2cc7c9' : '#ff9a3d')
    // Dots mean sticky, like on the curved walls.
    if (o.sticky) c.setLineDash([0.1, 4.2])
    arc(o.sticky ? 1.7 : 0.9, o.sticky ? '#d6fbf7' : '#ffd7a1', o.sticky ? 0 : -0.5)
    c.setLineDash([])
  }
}

/** Plinko pegs: round wooden studs that glow for a moment when hit. */
export function drawPegs(c: Ctx, hole: Hole, lit: number[]) {
  hole.pegs?.forEach(({ c: at, r }, i) => {
    const dot = (x: number, y: number, size: number, color: string) => { c.beginPath(); c.arc(at.x + x, at.y + y, size, 0, 7); c.fillStyle = color; c.fill() }
    const glow = lit[i] ?? 0
    if (glow > 0.02) dot(0, 0, r + 3 * glow, `rgba(255,236,150,${0.6 * glow})`)
    dot(0.5, 1.5, r, 'rgba(10,50,40,0.3)')
    dot(0, 0, r, '#b8742f')
    dot(0, -0.5, r * 0.84, glow > 0.02 ? '#fff3bf' : '#ffd9a0')
    dot(-r * 0.25, -r * 0.45, r * 0.26, '#fff')
  })
}

/** A glass triangle, with the three ways out marked. They depend on the way in, so they're only shown short and faint. */
export function drawPrisms(c: Ctx, hole: Hole) {
  for (const o of hole.prisms ?? []) {
    const corner = (k: number, r: number, dy = 0) => ({ x: o.c.x + Math.sin((k * Math.PI * 2) / 3) * r, y: o.c.y + 1 + dy - Math.cos((k * Math.PI * 2) / 3) * r })
    const shape = (r: number, dy = 0) => { c.beginPath(); for (let k = 0; k < 3; k++) { const p = corner(k, r, dy); c.lineTo(p.x, p.y) } c.closePath() }
    c.beginPath()
    c.arc(o.c.x, o.c.y, o.r, 0, 7)
    c.fillStyle = 'rgba(255,255,255,0.28)'
    c.fill()
    shape(o.r * 1.15, 1.6)
    c.fillStyle = 'rgba(15,70,60,0.3)'
    c.fill()
    const g = c.createLinearGradient(o.c.x - o.r, 0, o.c.x + o.r, 0)
    for (const [i, color] of ['#ff9ec4', '#ffd98a', '#b8f5b0', '#8fd8ff', '#c9a6ff'].entries()) g.addColorStop(i / 4, color)
    shape(o.r * 1.15)
    c.fillStyle = g
    c.fill()
    c.lineWidth = 1.1
    c.strokeStyle = '#fff'
    c.stroke()
    shape(o.r * 0.5)
    c.fillStyle = 'rgba(255,255,255,0.45)'
    c.fill()
  }
}

/** Grind rails stand above everything, with the ball on top. */
export function drawGrinds(c: Ctx, hole: Hole, time: number) {
  for (const { points } of hole.grinds ?? []) {
    const path = new Path2D(), low = new Path2D()
    points.forEach((p, i) => { path[i ? 'lineTo' : 'moveTo'](p.x, p.y); low[i ? 'lineTo' : 'moveTo'](p.x + 0.8, p.y + 3) })
    c.lineWidth = 4
    c.strokeStyle = 'rgba(10,50,40,0.22)'
    c.stroke(low)
    for (const [width, color] of [[4.6, '#5b2a86'], [3.4, '#a45be0'], [1.4, '#5b2a86']] as const) {
      c.lineWidth = width
      c.strokeStyle = color
      c.stroke(path)
    }
    // Glints run the way it carries you.
    c.setLineDash([3, 9])
    c.lineDashOffset = -time * 14
    c.lineWidth = 0.9
    c.strokeStyle = 'rgba(255,255,255,0.85)'
    c.stroke(path)
    c.setLineDash([])
    c.lineDashOffset = 0
  }
}
