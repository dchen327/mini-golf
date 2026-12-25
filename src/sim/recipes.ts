// Each recipe turns random numbers into a hole of one style. Most results are
// poor; scripts/generate.ts scores them and keeps the best.
import { POST_R, wreckerAt, CANNON_RANGE, CURB_R, curbWalls, type Cannon, type Rail, type Turner, BASKET, CATCH, type Bumper, type Chute, type Gate, MAGNET_R, MILL_SIDE, chuteWalls, millWalls, type Hole, type Pipe, type Slider, type Spinner, type Vec, type Wall, type Zone, BALL_R, CUP_R, MOUTH, USED, DEFAULT_TUNING, newWorld, shoot } from './physics.ts'
import { ellipse } from './holes.ts'

export type Rng = () => number
export function rng(seed: number): Rng {
  let s = seed | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const v = (x: number, y: number): Vec => ({ x, y })
export const between = (r: Rng, a: number, b: number) => a + (b - a) * r()
export const pick = <T>(r: Rng, xs: readonly T[]) => xs[Math.floor(r() * xs.length)]
export const UP = -Math.PI / 2
export type Draft = Omit<Hole, 'name'>
export const blank = { walls: [], spinners: [], pads: [] }

/** Points down the right wall (top to bottom) or up the left wall, with teeth. */
interface Tooth { y: number; half: number; tip: number; flat: number }
function side(x: number, teeth: Tooth[], up: boolean) {
  const pts = teeth.flatMap((t) => [v(x, t.y - t.half), ...(t.flat ? [v(t.tip, t.y - t.flat), v(t.tip, t.y + t.flat)] : [v(t.tip, t.y)]), v(x, t.y + t.half)])
  return up ? pts.reverse() : pts
}
export function room(r: Rng, left: Tooth[] = [], right: Tooth[] = []): Vec[] {
  const c = [0, 1, 2, 3].map(() => pick(r, [0, 14, 22]))
  // Sometimes a top corner is a smooth curve, bigger when no tooth is in the way.
  const bend = [left, right].map((teeth) => (r() < 0.35 ? between(r, 20, teeth.length ? 26 : 42) : 0))
  const corner = (i: number, a: Vec, b: Vec, sharp: Vec) => (c[i] ? [a, b] : [sharp])
  return [
    ...bend[0] ? ellipse(v(5 + bend[0], 5 + bend[0]), bend[0] - BALL_R, bend[0] - BALL_R, 180, 270, 24) : corner(0, v(5, 5 + c[0]), v(5 + c[0], 5), v(5, 5)),
    ...bend[1] ? ellipse(v(95 - bend[1], 5 + bend[1]), bend[1] - BALL_R, bend[1] - BALL_R, 270, 360, 24) : corner(1, v(95 - c[1], 5), v(95, 5 + c[1]), v(95, 5)),
    ...side(95, right, false),
    ...corner(2, v(95, 165 - c[2] / 2), v(95 - c[2] / 2, 165), v(95, 165)),
    ...corner(3, v(5 + c[3] / 2, 165), v(5, 165 - c[3] / 2), v(5, 165)),
    ...side(5, left, true),
  ]
}

function zigzag(r: Rng): Draft {
  const count = pick(r, [2, 2, 3])
  const half = count === 2 ? between(r, 16, 26) : between(r, 12, 15)
  const top = 34 + half, bottom = 136 - half
  const left: Tooth[] = [], right: Tooth[] = []
  for (let i = 0; i < count; i++) {
    const y = top + ((bottom - top) * i) / (count - 1) + between(r, -3, 3)
    const reach = between(r, 40, 56)
    const tooth = { y, half, flat: pick(r, [0, 0, half * 0.4]) }
    if (i % 2) left.push({ ...tooth, tip: 5 + reach })
    else right.push({ ...tooth, tip: 95 - reach })
  }
  return { ...blank, tee: v(between(r, 18, 82), 147), cup: v(between(r, 22, 78), between(r, 18, 26)), outline: room(r, left, right) }
}

function propeller(r: Rng): Draft {
  const y = between(r, 72, 98)
  const spin = () => between(r, 1.3, 2.2) * pick(r, [-1, 1])
  const tee = v(between(r, 25, 75), 146), cup = v(between(r, 22, 78), between(r, 20, 28))
  const style = pick(r, ['gate', 'gate', 'gate', 'twin', 'stack'])
  if (style === 'twin') {
    // Two propellers side by side with a wall stub between and outside them.
    const speed = spin(), arms = pick(r, [2, 3]), phase = between(r, 0, 3)
    const s = (x: number, k: number): Spinner => ({ c: v(x, y), arms, len: 18, r: 2, speed: speed * k, phase: phase * k })
    return { ...blank, tee, cup, outline: room(r), spinners: [s(27, 1), s(73, pick(r, [-1, 1]))] }
  }
  const tooth = (tip: number): Tooth => ({ y, half: between(r, 26, 34), tip, flat: between(r, 6, 14) })
  const mid = between(r, 42, 58), wide = between(r, 20, 27)
  const outline = room(r, [tooth(mid - wide)], [tooth(mid + wide)])
  const spinners: Spinner[] = [{ c: v(mid + between(r, -6, 6), y), arms: pick(r, [2, 3, 3, 4]), len: wide - between(r, 3, 6), r: 2, speed: spin(), phase: 0 }]
  if (style === 'stack') spinners.push({ c: v(between(r, 30, 70), y - 40), arms: 2, len: between(r, 10, 14), r: 2, speed: spin(), phase: 1 })
  return { ...blank, tee, cup, outline, spinners }
}

/** A boost pad fires the ball around a bend, smooth or many-sided. */
function slingshot(r: Rng): Draft {
  const lane = between(r, 21, 30), cy = between(r, 50, 62)
  const end = cy + between(r, 45, 95)
  const sides = pick(r, [64, 64, 4, 6])
  const inner = 45 - lane
  const x = 95 - lane / 2 + between(r, -2, 2), far = 5 + lane / 2
  const cup = v(far + between(r, -3, 3), end - between(r, 14, 30))
  const walls: Wall[] = []
  if (r() < 0.35) {
    const px = far + between(r, -7, 7), py = cup.y - between(r, 16, 28)
    walls.push({ a: v(px, py), b: v(px + 0.1, py), r: 2.5 })
  }
  return {
    ...blank, walls, cup, tee: v(x, 146),
    outline: [...ellipse(v(50, cy), 45 - BALL_R, 45 - BALL_R, 180, 360, sides), v(95, 165), v(95 - lane, 165), ...ellipse(v(50, cy), inner - BALL_R, inner - BALL_R, 360, 180, Math.min(sides, 32)), v(5 + lane, end), v(5, end)],
    pads: [{ c: v(x, between(r, 96, 122)), w: 16, h: 22, angle: UP }],
  }
}

/** Pads in an open room. The cup goes where a boosted ball really ends up. */
function pinball(r: Rng): Draft {
  const pads = Array.from({ length: pick(r, [1, 2, 2]) }, (_, i) => ({
    c: v(between(r, 24, 76), i ? between(r, 40, 70) : between(r, 90, 118)), w: 16, h: 20,
    angle: (pick(r, [-150, -135, -120, -60, -45, -30]) * Math.PI) / 180,
  }))
  const walls: Wall[] = Array.from({ length: pick(r, [1, 2]) }, () => {
    const c = v(between(r, 25, 75), between(r, 35, 110)), a = pick(r, [0, 30, 60, 120, 150]) * (Math.PI / 180), l = between(r, 9, 17)
    return { a: v(c.x - Math.cos(a) * l, c.y - Math.sin(a) * l), b: v(c.x + Math.cos(a) * l, c.y + Math.sin(a) * l), r: 2.5 }
  })
  const draft: Draft = { ...blank, tee: v(between(r, 22, 78), 146), cup: v(-99, -99), outline: room(r), walls, pads }
  const aim = pads[0].c
  const angle = Math.atan2(aim.y - draft.tee.y, aim.x - draft.tee.x)
  let last: Vec | null = null
  let speed = 0
  shoot(newWorld({ ...draft, name: '' }, DEFAULT_TUNING), draft.tee, angle, 0.5, 0, (b) => {
    speed = Math.hypot(b.vx, b.vy)
    if (speed > 70) last = v(b.x, b.y)
  })
  return last ? { ...draft, cup: last } : draft
}

/** Curved walls that carry the ball from tee to cup, with something in the way. */
function whisper(r: Rng): Draft {
  if (r() < 0.45) {
    // A curved back wall behind a shielded cup.
    const cup = v(50, between(r, 32, 42)), tee = v(50, 147)
    const c = (tee.y - cup.y) / 2, mid = (tee.y + cup.y) / 2, ry = mid - 8, rx = Math.sqrt(ry * ry - c * c)
    const edge = (Math.acos(Math.min(1, 43 / rx)) * 180) / Math.PI
    const arc = ellipse(v(50, mid), rx, ry, 180 + edge, 360 - edge)
    const w = between(r, 16, 28), y = cup.y + between(r, 18, 28), slant = between(r, -8, 10)
    const walls: Wall[] = pick(r, [true, false])
      ? [{ a: v(50 - w, y + slant), b: v(50, y), r: 2.5 }, { a: v(50, y), b: v(50 + w, y + slant), r: 2.5 }]
      : [{ a: v(50 - w, y + slant), b: v(43, y), r: 2.5 }, { a: v(57, y), b: v(50 + w, y + slant), r: 2.5 }]
    const spinners: Spinner[] = r() < 0.4 ? [{ c: v(50, 105), arms: 2, len: between(r, 14, 24), r: 2, speed: between(r, 1.3, 2), phase: 0 }] : []
    return { ...blank, tee, cup, walls, spinners, outline: [...arc, v(95, 165), v(5, 165)] }
  }
  const rx = between(r, 38, 43), ry = 77, c = Math.sqrt(ry * ry - rx * rx), cx = 7.8 + rx
  const x = between(r, 28, 42), bite = between(r, 0, 30), y = between(r, 60, 110)
  const w = between(r, 10, 20)
  return {
    ...blank, tee: v(cx, 85 + c), cup: v(cx, 85 - c),
    outline: [...ellipse(v(cx, 85), rx, ry, 90, 270), v(cx + x, 5.2), v(95, 24), v(95, y - 20), v(95 - bite, y), v(95, y + 20), v(95, 146), v(cx + x, 164.8)],
    walls: pick(r, [
      [{ a: v(cx - w, 85 + w * 0.6), b: v(cx + w, 85 - w * 0.6), r: 3 }],
      [{ a: v(cx - w, 85), b: v(cx, 85 - w), r: 3 }, { a: v(cx, 85 - w), b: v(cx + w, 85), r: 3 }],
      [{ a: v(cx - w, 70), b: v(cx + w, 70), r: 3 }, { a: v(cx - w, 100), b: v(cx + w, 100), r: 3 }],
    ]),
  }
}

/** Fences with several gaps, one straight line through. Spot it, hit it. */
function sprint(r: Rng): Draft {
  const tee = v(between(r, 20, 80), 146), cup = v(between(r, 20, 80), between(r, 20, 34))
  const walls: Wall[] = []
  for (const y of pick(r, [[between(r, 65, 105)], [between(r, 58, 78), between(r, 98, 118)]])) {
    const line = tee.x + ((cup.x - tee.x) * (tee.y - y)) / (tee.y - cup.y)
    const gaps = [line]
    for (const x of [between(r, 14, 86), between(r, 14, 86)]) if (gaps.every((g) => Math.abs(g - x) > 24)) gaps.push(x)
    const half = between(r, 7.5, 9)
    let x = 5
    for (const g of gaps.sort((a, b) => a - b)) {
      if (g - half > x + 1) walls.push({ a: v(x, y), b: v(g - half, y), r: 2.5 })
      x = g + half
    }
    if (x < 94) walls.push({ a: v(x, y), b: v(95, y), r: 2.5 })
  }
  return { ...blank, tee, cup, outline: room(r), walls }
}

/** A wall across the course at height y, open at the given gaps. */
export function fence(y: number, gaps: { x: number; half: number }[] = []): Wall[] {
  const walls: Wall[] = []
  let x = 5
  for (const g of [...gaps].sort((a, b) => a.x - b.x)) {
    if (g.x - g.half > x + 1) walls.push({ a: v(x, y), b: v(g.x - g.half, y), r: 2.5 })
    x = g.x + g.half
  }
  if (x < 94) walls.push({ a: v(x, y), b: v(95, y), r: 2.5 })
  return walls
}
export const rad = (deg: number) => (deg * Math.PI) / 180
const DOWN = Math.PI / 2
const teeAt = (r: Rng) => v(between(r, 22, 78), 147)
const cupAt = (r: Rng) => v(between(r, 22, 78), between(r, 20, 30))

const middle = (o: { a: Vec; b: Vec }) => v((o.a.x + o.b.x) / 2, (o.a.y + o.b.y) / 2)
const reach = (o: Bumper) => o.r + apart(o.a, o.b) / 2

/** Flat kicker bars and round posts, spread out. */
function scatter(r: Rng, avoid: Vec[], bars: number, posts: number, low: number): Bumper[] {
  const list: Bumper[] = []
  for (let i = 0; i < 90 && list.length < bars + posts; i++) {
    const c = v(between(r, 14, 86), between(r, 18, low)), bar = list.length < bars
    const a = rad(pick(r, [0, 30, 45, 60, 90, 120, 135, 150])), l = bar ? between(r, 7, 11) : 0
    const next = { a: v(c.x - Math.cos(a) * l, c.y - Math.sin(a) * l), b: v(c.x + Math.cos(a) * l, c.y + Math.sin(a) * l), r: bar ? 2.8 : 5 }
    if (list.every((p) => apart(middle(p), c) > reach(p) + reach(next) + 7) && avoid.every((p) => apart(p, c) > reach(next) + 15)) list.push(next)
  }
  return list
}

/** Every way through the fence runs into a kicker, which throws the ball to the cup. */
function bumpers(r: Rng): Draft {
  const y = between(r, 88, 102), two = r() < 0.6
  const gaps = (two ? [between(r, 22, 38), between(r, 62, 78)] : [between(r, 30, 70)]).map((x) => ({ x, half: between(r, 10, 13) }))
  const list: Bumper[] = gaps.map(({ x }) => {
    const c = v(x + between(r, -3, 3), y - between(r, 20, 30)), a = rad(between(r, 22, 55) * pick(r, [-1, 1])), l = between(r, 10, 13)
    return { a: v(c.x - Math.cos(a) * l, c.y - Math.sin(a) * l), b: v(c.x + Math.cos(a) * l, c.y + Math.sin(a) * l), r: 2.8 }
  })
  // Posts further up get in the way of loose shots, or give a second kick.
  for (let i = 0; i < 40 && list.length < gaps.length + 2; i++) {
    const c = v(between(r, 16, 84), between(r, 20, y - 45))
    if (list.every((o) => apart(middle(o), c) > reach(o) + 14)) list.push({ a: c, b: c, r: 5 })
  }
  const h: Draft = { ...blank, tee: teeAt(r), cup: v(0, 0), outline: room(r), bumpers: list, walls: fence(y, gaps) }
  return cupAfter(r, h, v(pick(r, gaps).x, y), USED.bumper)
}

/** A solid wall with two pipes through it: one points at the cup, one banks off a side wall. */
function pipes(r: Rng): Draft {
  const y = between(r, 78, 92), crossed = r() < 0.5, direct = pick(r, [0, 1]), cup = cupAt(r)
  const list: Pipe[] = [0, 1].map((i) => {
    const to = v((i === 1) !== crossed ? between(r, 62, 84) : between(r, 16, 38), y - between(r, 12, 18))
    // To bank off a wall, aim at the cup's mirror image in it.
    const wall = pick(r, [5 + BALL_R, 95 - BALL_R])
    const aim = i === direct ? cup.x : 2 * wall - cup.x
    return { from: v(i ? between(r, 66, 84) : between(r, 16, 34), y + between(r, 12, 26)), to, angle: Math.atan2(cup.y - to.y, aim - to.x) + between(r, -0.04, 0.04) }
  })
  return { ...blank, tee: v(between(r, 40, 60), 147), cup, outline: room(r), walls: fence(y), pipes: list }
}

/** A side slope bends every shot, so aim off to one side. */
function sidewind(r: Rng): Draft {
  const y = between(r, 80, 100), h = between(r, 44, 60), dir = pick(r, [0, Math.PI])
  const zones: Zone[] = [{ kind: 'slope', c: v(50, y), w: h, h: 90, angle: dir, push: between(r, 130, 210) }]
  const gap = between(r, 26, 74)
  return { ...blank, tee: teeAt(r), cup: cupAt(r), outline: room(r), zones, walls: r() < 0.8 ? fence(y - h / 2 - 8, [{ x: gap, half: between(r, 10, 14) }]) : [] }
}

/** The cup is on top of a hill: too soft rolls back, too hard flies over. */
function volcano(r: Rng): Draft {
  const cup = v(between(r, 40, 60), between(r, 42, 58)), hill = between(r, 24, 32), side = pick(r, [-1, 1])
  const y = cup.y + hill + between(r, 6, 12), w = between(r, 14, 26)
  return {
    ...blank, tee: teeAt(r), cup, outline: room(r), hills: [{ c: cup, r: hill, push: between(r, 130, 190) }],
    walls: [{ a: v(cup.x - w + side * 6, y), b: v(cup.x + w + side * 6, y), r: 2.5 }],
  }
}

/** Dips bend the ball's path like planets do. */
function orbit(r: Rng): Draft {
  const y = between(r, 74, 96), x = between(r, 36, 64)
  const hills = [{ c: v(x, y), r: between(r, 24, 32), push: -between(r, 170, 260) }]
  if (r() < 0.5) hills.push({ c: v(100 - x + between(r, -8, 8), y - 46), r: between(r, 15, 19), push: -between(r, 150, 240) })
  const w = between(r, 8, 16)
  return { ...blank, tee: teeAt(r), cup: cupAt(r), outline: room(r), hills, walls: [{ a: v(x - w, y - hills[0].r - 6), b: v(x + w, y - hills[0].r - 6), r: 2.5 }] }
}

/** Water right across the course: hit the ramp fast enough to clear it. */
function splash(r: Rng): Draft {
  const wide = between(r, 24, 40), y = between(r, 68, 82), x = between(r, 26, 74)
  const lean = between(r, -0.35, 0.35), ramp = v(x, y + wide / 2 + 12)
  const tee = v(Math.max(18, Math.min(82, x - Math.tan(lean) * 40 + between(r, -14, 14))), 147)
  const walls: Wall[] = r() < 0.5 ? [{ a: v(x - 14, y - wide / 2 - 9), b: v(x + 14, y - wide / 2 - 9), r: 2.5 }] : []
  return { ...blank, tee, cup: v(between(r, 20, 80), between(r, 18, 28)), outline: room(r), walls, zones: [{ kind: 'water', c: v(50, y), w: 90, h: wide, angle: UP, push: 0 }], ramps: [{ c: ramp, w: 20, h: 13, angle: UP + lean }] }
}

/** Sliding blocks cover and uncover the gaps. */
function shutters(r: Rng): Draft {
  const period = between(r, 1.8, 2.8), walls: Wall[] = [], sliders: Slider[] = []
  for (const y of pick(r, [[84], [66, 108], [64, 106]])) {
    const x = between(r, 32, 68), half = between(r, 15, 19), l = between(r, 7, 9)
    walls.push(...fence(y, [{ x, half: half + 2.5 }]))
    sliders.push({ a: v(x - l, y), b: v(x + l, y), r: 2.5, move: v(half - l - 2.9, 0), period, phase: between(r, 0, 6) })
  }
  return { ...blank, tee: teeAt(r), cup: cupAt(r), outline: room(r), walls, sliders }
}

/** Ice carries the ball for miles, sand stops it dead. */
function frostbite(r: Rng): Draft {
  const y = between(r, 88, 104), cup = cupAt(r), half = between(r, 14, 20), left = r() < 0.5
  const tip = between(r, 46, 58)
  const tooth: Tooth = { y, half, tip: left ? tip : 100 - tip, flat: pick(r, [0, 7]) }
  const zones: Zone[] = [{ kind: 'ice', c: v(50, y), w: 90, h: between(r, 50, 64), angle: UP, push: 0 }]
  // Sand short of the cup on one side of it.
  zones.push({ kind: 'sand', c: v(cup.x + between(r, -8, 8), cup.y + 24), w: between(r, 26, 40), h: 14, angle: UP, push: 0 })
  return { ...blank, tee: v(left ? between(r, 18, 40) : between(r, 60, 82), 147), cup, outline: room(r, left ? [tooth] : [], left ? [] : [tooth]), zones }
}

/** The cup sits in a box you can only enter through its one-way doors. */
function mousetrap(r: Rng): Draft {
  const c = v(between(r, 32, 68), between(r, 50, 74)), w = between(r, 13, 17), h = between(r, 13, 18)
  const p = [v(c.x - w, c.y - h), v(c.x + w, c.y - h), v(c.x + w, c.y + h), v(c.x - w, c.y + h)]
  const open = pick(r, [[0], [1], [3], [0, 1], [0, 3]])
  const facing = [DOWN, Math.PI, UP, 0]
  const walls: Wall[] = [], doors: Hole['doors'] = []
  p.forEach((a, i) => {
    const b = p[(i + 1) % 4]
    if (open.includes(i)) doors.push({ a, b, angle: facing[i] })
    else walls.push({ a, b, r: 2.5 })
  })
  return { ...blank, tee: teeAt(r), cup: v(c.x + between(r, -5, 5), c.y + between(r, -5, 5)), outline: room(r), walls, doors }
}

/** Everything at the fair: jump the fence, then posts and a slope. */
function funfair(r: Rng): Draft {
  const y = between(r, 82, 94), x = between(r, 28, 72), cup = cupAt(r)
  const posts = scatter(r, [cup], pick(r, [1, 2]), 1, 56)
  const zones: Zone[] = [pick(r, [
    { kind: 'slope', c: v(50, y - 28), w: 22, h: 90, angle: pick(r, [0, Math.PI]), push: between(r, 120, 200) },
    { kind: 'ice', c: v(50, y - 28), w: 90, h: 24, angle: UP, push: 0 },
  ] as Zone[])]
  return { ...blank, tee: teeAt(r), cup, outline: room(r), walls: fence(y), bumpers: posts, zones, ramps: [{ c: v(x, y + 13), w: 22, h: 13, angle: UP + rad(between(r, -15, 15)) }] }
}

export const lake = (y: number, h: number): Zone => ({ kind: 'water', c: v(50, y), w: 90, h, angle: UP, push: 0 })
export const bridge = (x: number, y: number, over: number, w: number) => ({ c: v(x, y), w, h: over + 6, angle: UP })
/** A patch of ground that pushes the ball the way its arrows point. */
export function arrows(x: number, y: number, wide: number, tall: number, angle: number, push: number): Zone {
  const upright = Math.abs(Math.sin(angle)) > 0.5
  return { kind: 'slope', c: v(x, y), w: upright ? wide : tall, h: upright ? tall : wide, angle, push }
}

/**
 * Take a shot at `target` and put the cup where it really ends up, so the
 * pieces it met on the way are needed. Off the course if it missed any of `must`.
 */
function cupAfter(r: Rng, h: Draft, target: Vec, must: number): Draft {
  const angle = Math.atan2(target.y - h.tee.y, target.x - h.tee.x) + between(r, -0.05, 0.05)
  let last: Vec | null = null
  shoot(newWorld({ ...h, cup: v(-99, -99), name: '' }, DEFAULT_TUNING), h.tee, angle, between(r, 0.6, 0.85), 0, (b) => {
    if ((b.used & must) === must && b.air <= 0 && Math.hypot(b.vx, b.vy) > 75) last = v(b.x, b.y)
  })
  return { ...h, cup: last ?? v(-99, -99) }
}

/** Jump the fence, then bounce off a kicker to reach the cup. */
function stunt(r: Rng): Draft {
  const y = between(r, 86, 98), x = between(r, 28, 72)
  const bars = scatter(r, [], pick(r, [2, 3]), 0, 62)
  const block = v(between(r, 25, 75), between(r, 30, 62)), l = between(r, 7, 12)
  const h: Draft = {
    ...blank, tee: v(x + between(r, -14, 14), 147), cup: v(0, 0), outline: room(r), bumpers: bars,
    walls: [...fence(y), { a: v(block.x - l, block.y), b: v(block.x + l, block.y), r: 2.5 }],
    ramps: [{ c: v(x, y + 13), w: 22, h: 13, angle: UP + rad(between(r, -20, 20)) }],
  }
  return cupAfter(r, h, h.ramps![0].c, USED.jump | USED.bumper)
}

/** A field of arrows carries the ball up to a ramp and over a lake. */
function rocket(r: Rng): Draft {
  const x = between(r, 30, 70), wide = between(r, 34, 46), ramp = v(x, between(r, 92, 98))
  const h: Draft = {
    ...blank, tee: v(x + between(r, -18, 18), 148), cup: v(0, 0), outline: room(r),
    ramps: [{ c: ramp, w: 24, h: 12, angle: UP + rad(between(r, -12, 12)) }],
    zones: [arrows(x, 124, 38, 32, UP, between(r, 180, 300)), lake(ramp.y - 10 - wide / 2, wide)],
  }
  return cupAfter(r, h, ramp, USED.jump | USED.slope)
}

/** Time the propeller, or leap right over it. */
function leapfrog(r: Rng): Draft {
  const y = between(r, 70, 84), mid = between(r, 42, 58), wide = between(r, 21, 26), flat = between(r, 6, 10)
  const tooth = (tip: number): Tooth => ({ y, half: between(r, 24, 30), tip, flat })
  return {
    ...blank, tee: teeAt(r), cup: cupAt(r), outline: room(r, [tooth(mid - wide)], [tooth(mid + wide)]),
    spinners: [{ c: v(mid, y), arms: pick(r, [3, 4]), len: wide - 4, r: 2, speed: between(r, 1.6, 2.4) * pick(r, [-1, 1]), phase: 0 }],
    ramps: [{ c: v(mid + between(r, -10, 10), y + wide + between(r, 10, 16)), w: 16, h: 12, angle: UP + rad(between(r, -14, 14)) }],
  }
}

/** The cup is on a sandy island: jump the water and stop in time. */
function island(r: Rng): Draft {
  const cup = v(between(r, 34, 66), between(r, 36, 48)), w = between(r, 17, 22), top = cup.y - between(r, 16, 20), low = cup.y + between(r, 16, 20)
  const shore = low + between(r, 18, 28), x = cup.x + between(r, -22, 22), ramp = v(Math.max(20, Math.min(80, x)), shore + 11)
  const water = (l: number, t: number, right: number, b: number): Zone => ({ kind: 'water', c: v((l + right) / 2, (t + b) / 2), w: right - l, h: b - t, angle: UP, push: 0 })
  return {
    ...blank, tee: v(ramp.x + between(r, -14, 14), 147), cup, outline: room(r),
    zones: [water(5, 5, 95, top), water(5, top, cup.x - w, low), water(cup.x + w, top, 95, low), water(5, low, 95, shore),
      { kind: 'sand', c: v(cup.x, (top + low) / 2), w: w * 2, h: low - top, angle: UP, push: 0 }],
    ramps: [{ c: ramp, w: 20, h: 13, angle: Math.atan2(cup.y - ramp.y, cup.x - ramp.x) }],
  }
}

/** Two rivers: jump both, or thread a pair of narrow bridges. */
function hopscotch(r: Rng): Draft {
  const x1 = between(r, 30, 70), x2 = x1 + between(r, -16, 16)
  const first = v(x1, 130), second = v(x2, between(r, 68, 76))
  const lean = Math.atan2(second.y - first.y, second.x - first.x)
  const river = (y: number, h: number): Zone => ({ kind: 'water', c: v(50, y), w: 90, h, angle: UP, push: 0 })
  const h: Draft = {
    ...blank, tee: v(x1 - Math.cos(lean) * 22, 148), cup: v(0, 0), outline: room(r),
    zones: [river(112, 18), river(second.y - 19, 16)],
    ramps: [{ c: first, w: 20, h: 12, angle: lean }, { c: second, w: 26, h: 13, angle: UP + rad(between(r, -16, 16)) }],
  }
  const { cup } = cupAfter(r, h, h.ramps![0].c, USED.jump)
  const bridges = h.zones!.map((z) => bridge(cup.x < 50 ? between(r, 14, 40) : between(r, 60, 86), z.c.y, z.h, between(r, 11, 15)))
  return { ...h, cup, bridges }
}

/** Jump a river, land on a side slope, and let it carry the ball round to the cup. */
function landslide(r: Rng): Draft {
  const x = between(r, 28, 72), shore = between(r, 104, 112), wide = between(r, 14, 20)
  const top = shore - wide - between(r, 0, 6), deep = between(r, 36, 50)
  const h: Draft = {
    ...blank, tee: v(x + between(r, -16, 16), 148), cup: v(0, 0), outline: room(r),
    ramps: [{ c: v(x, shore + 11), w: 20, h: 12, angle: UP + rad(between(r, -20, 20)) }],
    zones: [{ kind: 'water', c: v(50, shore - wide / 2), w: 90, h: wide, angle: UP, push: 0 },
      { kind: 'slope', c: v(50, top - deep / 2), w: deep, h: 90, angle: pick(r, [0, Math.PI]), push: between(r, 130, 210) }],
    walls: r() < 0.6 ? fence(top - deep - 4, [{ x: between(r, 24, 76), half: between(r, 11, 15) }]) : [],
  }
  return cupAfter(r, h, h.ramps![0].c, USED.jump | USED.slope)
}

/** Swing round a dip to line up with a ramp over the fence. */
function comet(r: Rng): Draft {
  const y = between(r, 60, 72), side = pick(r, [-1, 1])
  const dip = v(50 - side * between(r, 6, 16), between(r, 112, 118)), ramp = v(50 + side * between(r, 8, 24), y + 14)
  const h: Draft = {
    ...blank, tee: v(50 + side * between(r, -28, 28), 149), cup: v(0, 0), outline: room(r), walls: fence(y),
    hills: [{ c: dip, r: between(r, 22, 26), push: -between(r, 190, 280) }],
    ramps: [{ c: ramp, w: 24, h: 13, angle: UP + rad(side * between(r, 0, 30)) }],
  }
  return cupAfter(r, h, v(dip.x + side * between(r, 6, 20), dip.y), USED.jump | USED.slope)
}

/** The cup is up a hill on the far bank: too slow and you're in the river. */
function summit(r: Rng): Draft {
  const cup = v(between(r, 34, 66), between(r, 42, 52)), hill = between(r, 22, 27), low = cup.y + hill + between(r, 3, 8), wide = between(r, 16, 24)
  const ramp = v(cup.x + between(r, -20, 20), low + wide + 11)
  return {
    ...blank, tee: v(ramp.x + between(r, -14, 14), 148), cup, outline: room(r),
    hills: [{ c: cup, r: hill, push: between(r, 120, 180) }],
    zones: [{ kind: 'water', c: v(50, low + wide / 2), w: 90, h: wide, angle: UP, push: 0 }],
    ramps: [{ c: ramp, w: 20, h: 12, angle: Math.atan2(cup.y - ramp.y, cup.x - ramp.x) + between(r, -0.15, 0.15) }],
  }
}

/** The ground tips one way, then the other. */
function rapids(r: Rng): Draft {
  const dir = pick(r, [0, Math.PI]), push = between(r, 130, 220)
  const h: Draft = {
    ...blank, tee: teeAt(r), cup: v(0, 0), outline: room(r), walls: fence(80, [{ x: between(r, 28, 72), half: between(r, 14, 18) }]),
    zones: [arrows(50, 106, 90, 38, dir, push), arrows(50, 52, 90, 42, Math.PI - dir, push)],
  }
  // The cup has to be past the gap, or the second field is only decoration.
  const done = cupAfter(r, h, v(between(r, 25, 75), 82), USED.slope)
  return done.cup.y < 66 ? done : h
}

/** A sideways field in front of a bridge: aim off, and let it carry the ball on. */
function crossing(r: Rng): Draft {
  const wide = between(r, 18, 28), y = between(r, 58, 68), x = between(r, 24, 76)
  return {
    ...blank, tee: teeAt(r), cup: cupAt(r), outline: room(r), bridges: [bridge(x, y, wide, between(r, 14, 18))],
    zones: [arrows(50, y + wide / 2 + 25, 90, 40, pick(r, [0, Math.PI]), between(r, 130, 200)), lake(y, wide)],
  }
}

/** A field of small bumps and hollows to weave through. */
function moguls(r: Rng): Draft {
  const x = between(r, 36, 64), up = pick(r, [-1, 1])
  const hills = [[x - 22, 104, up], [x + 22, 98, -up], [x, 60, up]].map(([hx, y, sign]) => ({ c: v(hx, y), r: between(r, 15, 19), push: sign * between(r, 150, 230) }))
  const h: Draft = { ...blank, tee: teeAt(r), cup: v(0, 0), outline: room(r), hills }
  return cupAfter(r, h, v(x + between(r, -20, 20), 80), USED.slope)
}

/** Time the sliding gate, or jump the fence beside it. */
function drawgate(r: Rng): Draft {
  const y = between(r, 82, 94), flip = r() < 0.5, x = flip ? between(r, 28, 36) : between(r, 64, 72), half = between(r, 15, 18), l = between(r, 7, 9)
  return {
    ...blank, tee: v(between(r, 40, 60), 147), cup: cupAt(r), outline: room(r), walls: fence(y, [{ x, half: half + 2.5 }]),
    sliders: [{ a: v(x - l, y), b: v(x + l, y), r: 2.5, move: v(half - l - 2.9, 0), period: between(r, 2, 2.8), phase: between(r, 0, 6) }],
    ramps: [{ c: v(100 - x + between(r, -5, 5), y + 14), w: 18, h: 12, angle: UP + rad(between(r, -20, 20)) }],
  }
}

/** Out of a pipe and onto a sideways field. */
function waterslide(r: Rng): Draft {
  const y = between(r, 94, 104), x = between(r, 28, 72), dir = pick(r, [0, Math.PI])
  const h: Draft = {
    ...blank, tee: v(between(r, 35, 65), 148), cup: v(0, 0), outline: room(r), walls: fence(y),
    pipes: [{ from: v(100 - x, y + 20), to: v(x, y - 13), angle: UP + rad(between(r, -35, 35)) }],
    zones: [arrows(50, y - 48, 90, 44, dir, between(r, 130, 210))],
  }
  return cupAfter(r, h, h.pipes![0].from, USED.pipe | USED.slope)
}

/** A field of arrows sweeps the ball at a propeller. */
function windtunnel(r: Rng): Draft {
  const y = between(r, 66, 74), mid = between(r, 38, 62), wide = between(r, 21, 25)
  const tooth = (tip: number): Tooth => ({ y, half: between(r, 20, 26), tip, flat: 8 })
  return {
    ...blank, tee: teeAt(r), cup: cupAt(r), outline: room(r, [tooth(mid - wide)], [tooth(mid + wide)]),
    spinners: [{ c: v(mid, y), arms: 2, len: wide - 5, r: 2, speed: between(r, 1.3, 1.8) * pick(r, [-1, 1]), phase: 0 }],
    zones: [arrows(mid, 116, 46, 32, UP + pick(r, [0, 0, 0.35, -0.35]), between(r, 130, 220))],
  }
}

/** Jump a fence and land on an ice rink. */
function icejump(r: Rng): Draft {
  const y = between(r, 92, 102), x = between(r, 28, 72), l = between(r, 9, 14), block = v(between(r, 30, 70), between(r, 40, 58))
  const h: Draft = {
    ...blank, tee: v(x + between(r, -14, 14), 148), cup: v(0, 0), outline: room(r),
    walls: [...fence(y), { a: v(block.x - l, block.y), b: v(block.x + l, block.y), r: 2.5 }],
    ramps: [{ c: v(x, y + 14), w: 20, h: 13, angle: UP + rad(between(r, -20, 20)) }],
    zones: [{ kind: 'ice', c: v(50, y - 40), w: 90, h: 50, angle: UP, push: 0 }],
  }
  return cupAfter(r, h, h.ramps![0].c, USED.jump | USED.ground)
}

/** Round the bends, with the ground tipping toward the walls. */
function chute(r: Rng): Draft {
  const h = zigzag(r), y = between(r, 80, 90)
  return { ...h, zones: [arrows(50, y, 90, between(r, 26, 36), pick(r, [0, Math.PI, UP]), between(r, 120, 200))] }
}

/** Through the pass between two hills, then over the water or the bridge. */
function pass(r: Rng): Draft {
  const x = between(r, 38, 62), wide = between(r, 16, 22), y = between(r, 56, 64), rad1 = between(r, 17, 21)
  return {
    ...blank, tee: teeAt(r), cup: cupAt(r), outline: room(r),
    hills: [-1, 1].map((k) => ({ c: v(x + k * (rad1 + between(r, -2, 3)), 108 + k * between(r, -6, 6)), r: rad1, push: between(r, 150, 220) })),
    zones: [lake(y, wide)], bridges: [bridge(between(r, 24, 76), y, wide, between(r, 14, 18))],
  }
}

/** The pipe is on top of a hill: roll up with just enough pace to drop in. */
function chimney(r: Rng): Draft {
  const y = between(r, 66, 74), c = v(between(r, 34, 66), y + between(r, 30, 34)), x = 100 - c.x + between(r, -8, 8)
  const h: Draft = {
    ...blank, tee: teeAt(r), cup: v(0, 0), outline: room(r), walls: fence(y), hills: [{ c, r: between(r, 21, 25), push: between(r, 150, 230) }],
    pipes: [{ from: c, to: v(x, y - 13), angle: UP + rad(between(r, -50, 50)) }],
  }
  return cupAfter(r, h, c, USED.pipe | USED.slope)
}

/** Arrow fields chase each other round an island in the middle. */
function roundabout(r: Rng): Draft {
  const push = between(r, 140, 230), y = between(r, 80, 88), half = between(r, 11, 15), k = pick(r, [1, -1])
  const ring: [number, number, number, number, number][] = [[80, y, 30, 56, UP * k], [20, y, 30, 56, -UP * k], [50, y - 42, 90, 24, k > 0 ? Math.PI : 0]]
  const box = [v(50 - half, y - 18), v(50 + half, y - 18), v(50 + half, y + 18), v(50 - half, y + 18)]
  const h: Draft = {
    ...blank, tee: teeAt(r), cup: v(0, 0), outline: room(r), zones: ring.map((o) => arrows(...o, push)),
    walls: box.map((a, i) => ({ a, b: box[(i + 1) % 4], r: 2.5 })),
  }
  const done = cupAfter(r, h, v(k > 0 ? between(r, 74, 86) : between(r, 14, 26), y), USED.slope)
  return done.cup.y < y + 20 ? done : h
}

/** Uphill all the way to a sliding gate: enough pace, at the right moment. */
function climb(r: Rng): Draft {
  const y = between(r, 62, 72), x = between(r, 32, 68), half = between(r, 15, 18), l = between(r, 7, 9)
  return {
    ...blank, tee: teeAt(r), cup: cupAt(r), outline: room(r), walls: fence(y, [{ x, half: half + 2.5 }]),
    sliders: [{ a: v(x - l, y), b: v(x + l, y), r: 2.5, move: v(half - l - 2.9, 0), period: between(r, 2.2, 3), phase: between(r, 0, 6) }],
    zones: [arrows(50, y + 34, 90, 48, -UP + pick(r, [0, 0.4, -0.4]), between(r, 110, 180))],
  }
}

/** An island green: thread the bridge or take the ramp beside it. */
function moat(r: Rng): Draft {
  const cup = v(between(r, 42, 58), between(r, 48, 58)), w = between(r, 20, 24), top = cup.y - 20, low = cup.y + 20, out = between(r, 14, 18)
  const water = (l: number, t: number, right: number, b: number): Zone => ({ kind: 'water', c: v((l + right) / 2, (t + b) / 2), w: right - l, h: b - t, angle: UP, push: 0 })
  const side = pick(r, [-1, 1]), x = cup.x - side * between(r, 6, 14)
  return {
    ...blank, tee: v(between(r, 25, 75), 147), cup, outline: room(r),
    zones: [water(cup.x - w - out, top - out, cup.x + w + out, top), water(cup.x - w - out, low, cup.x + w + out, low + out), water(cup.x - w - out, top, cup.x - w, low), water(cup.x + w, top, cup.x + w + out, low)],
    bridges: [bridge(cup.x + side * between(r, 8, 14), low + out / 2, out, between(r, 11, 14))],
    ramps: [{ c: v(x, low + out + 11), w: 18, h: 12, angle: Math.atan2(-low - out - 11 + cup.y, cup.x - x) }],
  }
}

/** A propeller fills the gap in the middle of an ice rink. */
function carousel(r: Rng): Draft {
  const y = between(r, 76, 88), x = between(r, 40, 60), len = between(r, 17, 22)
  return {
    ...blank, tee: teeAt(r), cup: cupAt(r), outline: room(r),
    spinners: [{ c: v(x, y), arms: 2, len, r: 2, speed: between(r, 1.1, 1.6) * pick(r, [-1, 1]), phase: 0 }],
    zones: [{ kind: 'ice', c: v(50, y), w: 90, h: 64, angle: UP, push: 0 }],
    walls: [-1, 1].map((k) => ({ a: v(50 + k * 45, y), b: v(x + k * (len + 7), y), r: 2.5 })),
  }
}

/** Jump the lake, then drop into a pipe through the wall. */
function lakepipe(r: Rng): Draft {
  const x = between(r, 26, 74), wide = between(r, 16, 24), y = between(r, 46, 54), low = 118
  const from = v(Math.max(15, Math.min(85, x + between(r, -16, 16))), y + 17)
  const h: Draft = {
    ...blank, tee: v(x + between(r, -14, 14), 149), cup: v(0, 0), outline: room(r), walls: fence(y), zones: [lake(low - wide / 2, wide)],
    ramps: [{ c: v(x, low + 11), w: 20, h: 12, angle: Math.atan2(from.y - low - 11, from.x - x) }],
    pipes: [{ from, to: v(100 - from.x, y - 12), angle: UP + rad(between(r, -60, 60)) }],
  }
  return cupAfter(r, h, h.ramps![0].c, USED.jump | USED.pipe)
}

/** A bridge with a propeller standing guard, or a ramp for the brave. */
function guard(r: Rng): Draft {
  const y = between(r, 88, 96), wide = between(r, 16, 22), side = pick(r, [-1, 1]), x = 50 + side * between(r, 16, 24), len = between(r, 11, 14)
  return {
    ...blank, tee: v(between(r, 40, 60), 148), cup: cupAt(r), outline: room(r), zones: [lake(y, wide)], bridges: [bridge(x, y, wide, between(r, 15, 19))],
    spinners: [{ c: v(x + between(r, -5, 5), y - wide / 2 - len - 6), arms: 2, len, r: 2, speed: between(r, 1.2, 1.7) * pick(r, [-1, 1]), phase: 0 }],
    ramps: [{ c: v(50 - side * between(r, 16, 28), y + wide / 2 + 11), w: 18, h: 12, angle: UP + rad(between(r, -20, 20)) }],
  }
}

/** The straight line to the bridge is walled off, so bank it in. */
function detour(r: Rng): Draft {
  const y = between(r, 68, 78), wide = between(r, 18, 26), x = between(r, 26, 74), tee = teeAt(r), cup = cupAt(r), f = between(r, 0.4, 0.6), l = between(r, 11, 16)
  const low = y + wide / 2 + 6, c = v(tee.x + (x - tee.x) * f, tee.y + (low - tee.y) * f)
  return {
    ...blank, tee, cup, outline: room(r), zones: [lake(y, wide)], bridges: [bridge(x, y, wide, between(r, 15, 19))],
    walls: [{ a: v(c.x - l, c.y), b: v(c.x + l, c.y), r: 2.5 }],
    hills: r() < 0.5 ? [{ c: v(100 - x, y - wide / 2 - 22), r: 17, push: pick(r, [-1, 1]) * between(r, 130, 200) }] : [],
  }
}

/** The cup hides behind a wall: go past it and kick back off the bumpers. */
function kickback(r: Rng): Draft {
  const x = between(r, 38, 62), y = between(r, 66, 76), l = between(r, 16, 21), tilt = rad(between(r, 8, 24))
  const kicker = (k: number): Bumper => {
    const c = v(50 + k * between(r, 20, 27), between(r, 24, 32)), a = k * tilt
    return { a: v(c.x - Math.cos(a) * 11, c.y - Math.sin(a) * 11), b: v(c.x + Math.cos(a) * 11, c.y + Math.sin(a) * 11), r: 2.8 }
  }
  const h: Draft = { ...blank, tee: teeAt(r), cup: v(0, 0), outline: room(r), bumpers: [kicker(-1), kicker(1)], walls: [{ a: v(x - l, y), b: v(x + l, y), r: 2.5 }] }
  const done = cupAfter(r, h, v(50 + pick(r, [-1, 1]) * between(r, 18, 30), 28), USED.bumper)
  return done.cup.y < y - 6 ? done : h
}

/** Deep sand drags on the ball: power through a narrow strip, or fly over the lot. */
function dunes(r: Rng): Draft {
  const y = between(r, 74, 84), tall = between(r, 40, 50), x = between(r, 28, 72), l = between(r, 10, 15), wx = between(r, 30, 70)
  return {
    ...blank, tee: teeAt(r), cup: cupAt(r), outline: room(r),
    zones: [{ kind: 'sand', c: v(50, y), w: 90, h: tall, angle: UP, push: 0 }],
    ramps: [{ c: v(x, y + tall / 2 + 12), w: 18, h: 12, angle: UP + rad(between(r, -25, 25)) }],
    walls: [{ a: v(wx - l, y - tall / 2 - 8), b: v(wx + l, y - tall / 2 - 8), r: 2.5 }],
  }
}

/** Fences and lakes that run right across the course with no gap or bridge. */
export function barriers(h: Draft) {
  return {
    fences: h.walls.filter((w) => w.a.y === w.b.y && Math.min(w.a.x, w.b.x) <= 6 && Math.max(w.a.x, w.b.x) >= 94),
    lakes: (h.zones ?? []).filter((z) => z.kind === 'water' && z.w >= 89 && !h.chutes?.length && !h.bridges?.some((o) => Math.abs(o.c.y - z.c.y) < 2)),
  }
}

/** Put a gap in every full fence and a bridge over every full lake, so a jump or a pipe is never the only way. */
export function openUp(h: Draft, at: () => { x: number; half: number }): Draft {
  const { fences, lakes } = barriers(h)
  return {
    ...h,
    walls: h.walls.flatMap((w) => {
      if (!fences.includes(w)) return [w]
      const { x, half } = at()
      return [{ a: v(5, w.a.y), b: v(x - half - w.r, w.a.y), r: w.r }, { a: v(x + half + w.r, w.a.y), b: v(95, w.a.y), r: w.r }].filter((o) => o.b.x - o.a.x > 1)
    }),
    ...(lakes.length && { bridges: [...h.bridges ?? [], ...lakes.map((z) => { const { x, half } = at(); return bridge(x, z.c.y, z.h, half * 2 - 4) })] }),
  }
}

/** A walled bridge set at an angle, which steers whatever rolls onto it. */
export function walled(x: number, y: number, over: number, w: number, tilt: number) {
  return { c: v(x, y), w, h: (over + 6) / Math.cos(tilt) + w * Math.abs(Math.tan(tilt)), angle: UP + tilt, rails: true }
}

/** A walled bridge that turns the ball, or a narrow open one that doesn't. */
function switchyard(r: Rng): Draft {
  const y = between(r, 82, 92), wide = between(r, 20, 28), side = pick(r, [-1, 1]), x = 50 + side * between(r, 14, 22)
  const h: Draft = {
    ...blank, tee: v(between(r, 35, 65), 147), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    bridges: [walled(x, y, wide, between(r, 12, 15), rad(-side * between(r, 18, 38))), bridge(50 - side * between(r, 22, 32), y, wide, between(r, 10, 12))],
    walls: r() < 0.6 ? [{ a: v(50 - 9, y - wide / 2 - 18), b: v(50 + 9, y - wide / 2 - 18), r: 2.5 }] : [],
  }
  return cupAfter(r, h, v(x + side * 4, y + wide / 2 + 6), USED.bridge | USED.block)
}

/** A walled bridge at an angle beside a ramp. */
function railway(r: Rng): Draft {
  const y = between(r, 78, 90), wide = between(r, 22, 32), side = pick(r, [-1, 1]), x = 50 + side * between(r, 12, 22)
  const h: Draft = {
    ...blank, tee: teeAt(r), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    bridges: [walled(x, y, wide, between(r, 11, 14), rad(side * between(r, -36, 20)))],
    ramps: [{ c: v(50 - side * between(r, 18, 30), y + wide / 2 + 11), w: 18, h: 12, angle: UP + rad(between(r, -20, 20)) }],
  }
  return cupAfter(r, h, v(x, y + wide / 2 + 6), USED.bridge | USED.block)
}

/** A long walled bridge over a wide lake, with ground that tips sideways beyond it. */
function viaduct(r: Rng): Draft {
  const y = between(r, 88, 94), wide = between(r, 38, 46), side = pick(r, [-1, 1]), x = 50 + side * between(r, 6, 24), top = y - wide / 2
  const h: Draft = {
    ...blank, tee: teeAt(r), cup: v(0, 0), outline: room(r), zones: [lake(y, wide), arrows(50, top - 24, 90, 32, side > 0 ? Math.PI : 0, between(r, 120, 190))],
    bridges: [walled(x, y, wide, between(r, 11, 13), rad(between(r, -16, 16)))],
    ramps: [{ c: v(50 - side * between(r, 16, 30), y + wide / 2 + 11), w: 18, h: 12, angle: UP + rad(between(r, -20, 20)) }],
  }
  return cupAfter(r, h, v(x, y + wide / 2 + 6), USED.bridge | USED.slope)
}

/** An ice slide that leaves `a` heading along `from` and arrives at `b` heading along `to`. */
export function slide(a: Vec, from: number, b: Vec, to: number, w: number): Chute {
  const l = apart(a, b) * 0.45, p = v(a.x + Math.cos(from) * l, a.y + Math.sin(from) * l), q = v(b.x - Math.cos(to) * l, b.y - Math.sin(to) * l)
  const mix = (t: number, k: 'x' | 'y') => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * p[k] + 3 * (1 - t) * t * t * q[k] + t ** 3 * b[k]
  return { w, points: Array.from({ length: 17 }, (_, i) => v(mix(i / 16, 'x'), mix(i / 16, 'y'))) }
}
const plate = (r: Rng, x: number, y: number) => ({ c: v(x, y), r: between(r, 6, 7) })
/** A narrow way through that needs no button, so there's always a choice. */
const slit = (r: Rng, x: number) => ({ x, half: between(r, 7.5, 9.5) })
const above = (h: Draft, y: number): Draft => (h.cup.y < y ? h : { ...h, cup: v(-99, -99) })

/** A curved ice slide over a lake, or a ramp. */
function toboggan(r: Rng): Draft {
  const y = between(r, 82, 92), wide = between(r, 24, 36), s = pick(r, [-1, 1]), low = y + wide / 2
  const a = v(50 + s * between(r, 14, 30), low + between(r, 5, 9)), b = v(a.x - s * between(r, 14, 38), y - wide / 2 - between(r, 5, 10))
  const h: Draft = {
    ...blank, tee: v(between(r, 35, 65), 147), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    chutes: [slide(a, UP + rad(s * between(r, -10, 15)), b, UP - rad(s * between(r, 15, 75)), between(r, 12, 15))],
    ramps: [{ c: v(50 - s * between(r, 18, 30), low + 11), w: 18, h: 12, angle: UP + rad(between(r, -20, 20)) }],
  }
  return above(cupAfter(r, h, v(a.x, a.y - 2), USED.chute), y - wide / 2 - 14)
}

/** Two slides over one lake that send the ball opposite ways. */
function luge(r: Rng): Draft {
  const y = between(r, 80, 90), wide = between(r, 15, 23), low = y + wide / 2 + 6, top = y - wide / 2 - 7
  const xs = [between(r, 22, 34), between(r, 66, 78)], w = between(r, 14, 18)
  const h: Draft = {
    ...blank, tee: v(between(r, 38, 62), 147), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    chutes: xs.map((x, i) => slide(v(x, low), UP, v(x + (i ? -1 : 1) * between(r, 0, 10), top), UP + rad((i ? -1 : 1) * between(r, 0, 45)), w)),
  }
  return above(cupAfter(r, h, v(pick(r, xs), low - 2), USED.chute), top - 8)
}

/** Roll over the button to slide the gate out of the gap, or squeeze through the slit. */
function lightswitch(r: Rng): Draft {
  const y = between(r, 74, 86), s = pick(r, [-1, 1]), gap = { x: 50 + s * between(r, 6, 24), half: between(r, 11, 14) }
  const h: Draft = {
    ...blank, tee: v(between(r, 30, 70), 147), cup: v(0, 0), outline: room(r), walls: fence(y, [gap, slit(r, 50 - s * between(r, 24, 34))]),
    buttons: [plate(r, 50 + pick(r, [-1, 1]) * between(r, 8, 34), between(r, 98, 124))],
    gates: [{ a: v(gap.x - gap.half + 1, y), b: v(gap.x + gap.half - 1, y), r: 2, move: v(-s * gap.half * 2, 0), button: 0 }],
  }
  return above(cupAfter(r, h, h.buttons![0].c, USED.button), y - 14)
}

/** Bounce off the target in the side wall, as in pinball, and it opens the gate. */
function trigger(r: Rng): Draft {
  const y = between(r, 68, 80), s = pick(r, [-1, 1]), gap = { x: 50 - s * between(r, -4, 18), half: between(r, 12, 15) }
  const x = 50 + s * 44, mid = between(r, 98, 114), l = between(r, 8, 11)
  const h: Draft = {
    ...blank, tee: v(50 - s * between(r, -14, 26), 147), cup: v(0, 0), outline: room(r), walls: fence(y, [gap, slit(r, 50 + s * between(r, 28, 34))]),
    buttons: [{ c: v(x, mid - l), to: v(x, mid + l), r: 2.6 }],
    gates: [{ a: v(gap.x - gap.half + 1, y), b: v(gap.x + gap.half - 1, y), r: 2, move: v(-s * gap.half * 2, 0), button: 0 }],
  }
  return above(cupAfter(r, h, v(x, mid + between(r, -5, 5)), USED.button), y - 14)
}

/** The button slides the bridge along to where the ball is heading, or there's the ramp. */
function drawbridge(r: Rng): Draft {
  const y = between(r, 70, 82), wide = between(r, 20, 28), s = pick(r, [-1, 1]), x = 50 - s * between(r, 14, 30), to = 50 + s * between(r, 8, 30)
  const h: Draft = {
    ...blank, tee: v(between(r, 30, 70), 147), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    bridges: [{ ...bridge(x, y, wide, between(r, 17, 21)), move: v(to - x, 0), button: 0 }],
    buttons: [plate(r, 50 + s * between(r, -10, 34), between(r, 108, 126))],
    ramps: [{ c: v(x + between(r, -8, 8), y + wide / 2 + 12), w: 18, h: 12, angle: UP + rad(between(r, -20, 20)) }],
  }
  return above(cupAfter(r, h, h.buttons![0].c, USED.button | USED.bridge), y - wide / 2 - 12)
}

/** Two lanes: sand needs a big hit, ice barely a touch. */
function sandbar(r: Rng): Draft {
  const y = between(r, 80, 90), tall = between(r, 44, 60), x = between(r, 42, 58), s = pick(r, [-1, 1]), top = y - tall / 2, l = between(r, 9, 13), k = pick(r, [-1, 1])
  const lane = (kind: 'sand' | 'ice', side: number): Zone => {
    const from = side < 0 ? 5 : x, to = side < 0 ? x : 95
    return { kind, c: v((from + to) / 2, y), w: to - from, h: tall, angle: UP, push: 0 }
  }
  const h: Draft = {
    ...blank, tee: v(x + between(r, -12, 12), 147), cup: v(0, 0), outline: room(r), zones: [lane('sand', s), lane('ice', -s)],
    walls: [{ a: v(x, top), b: v(x, y + tall / 2), r: 2.5 }, { a: v(50 + k * 14 - l, top - 14), b: v(50 + k * 14 + l, top - 14), r: 2.5 }],
  }
  return above(cupAfter(r, h, v(x + pick(r, [-1, 1]) * between(r, 12, 30), y), USED.ground), top - 6)
}

/** Time the tunnel under the windmill, or bank through the slit. */
function windmill(r: Rng): Draft {
  const y = between(r, 88, 98), s = pick(r, [-1, 1]), half = between(r, 9, 11), x = 50 + s * between(r, 8, 18), deep = between(r, 26, 32)
  return {
    ...blank, tee: v(between(r, 35, 65), 147), cup: cupAt(r), outline: room(r),
    mills: [{ c: v(x, y), half, deep, len: between(r, 18, 21), arms: 4, speed: between(r, 0.75, 1) * pick(r, [-1, 1]), phase: 0 }],
    walls: fence(y - deep / 2, [{ x, half: half + MILL_SIDE - 1 }, slit(r, 50 - s * between(r, 28, 34))]),
    ...(r() < 0.5 && { zones: [arrows(50, y - deep - 14, 90, 24, pick(r, [0, Math.PI]), between(r, 110, 170))] }),
  }
}

/** Past the magnet, which bends the shot round behind the wall. */
function compass(r: Rng): Draft {
  const y = between(r, 92, 104), s = pick(r, [-1, 1]), gap = { x: 50 + s * between(r, 4, 24), half: between(r, 11, 15) }, c = v(gap.x - s * between(r, 14, 26), y - between(r, 26, 42)), l = between(r, 9, 14)
  const h: Draft = {
    ...blank, tee: v(between(r, 30, 70), 147), cup: v(0, 0), outline: room(r), magnets: [{ c, r: between(r, 30, 38), push: between(r, 260, 430) }],
    walls: [...fence(y, [gap, slit(r, 50 - s * between(r, 28, 34))]), { a: v(c.x + s * 4 - l, c.y - 20), b: v(c.x + s * 4 + l, c.y - 20), r: 2.5 }],
  }
  return above(cupAfter(r, h, v(gap.x, y), USED.magnet), y - 20)
}

/** A bridge that sails to and fro across the lake, or a slim one that stays put. */
function ferry(r: Rng): Draft {
  const y = between(r, 74, 86), wide = between(r, 18, 26), s = pick(r, [-1, 1]), x = 50 + s * between(r, 10, 16)
  return {
    ...blank, tee: v(between(r, 35, 65), 147), cup: cupAt(r), outline: room(r),
    zones: [lake(y, wide), ...(r() < 0.6 ? [arrows(50, y - wide / 2 - 22, 90, 28, pick(r, [0, Math.PI]), between(r, 110, 180))] : [])],
    bridges: [{ ...bridge(x, y, wide, between(r, 21, 26)), move: v(between(r, 12, 18), 0), period: between(r, 3.4, 4.6), phase: 0 }, bridge(50 - s * between(r, 32, 36), y, wide, between(r, 10, 13))],
  }
}

/** Jump the river onto ice that tips sideways, or cross by the bridge. */
function snowslide(r: Rng): Draft {
  const x = between(r, 30, 70), shore = between(r, 104, 110), wide = between(r, 15, 20), top = shore - wide - 4, deep = between(r, 40, 52), s = x < 50 ? 1 : -1
  const h: Draft = {
    ...blank, tee: v(x + between(r, -14, 14), 147), cup: v(0, 0), outline: room(r),
    ramps: [{ c: v(x, shore + 11), w: 19, h: 12, angle: UP + rad(between(r, -20, 20)) }],
    zones: [lake(shore - wide / 2, wide), { kind: 'ice', c: v(50, top - deep / 2), w: 90, h: deep, angle: UP, push: 0 }, arrows(50, top - deep / 2, 90, deep, pick(r, [0, Math.PI]), between(r, 45, 95))],
    bridges: [walled(50 + s * between(r, 22, 32), shore - wide / 2, wide, between(r, 11, 14), rad(between(r, -20, 20)))],
    walls: r() < 0.6 ? fence(top - deep - 4, [{ x: between(r, 24, 76), half: between(r, 12, 16) }]) : [],
  }
  return cupAfter(r, h, h.ramps![0].c, USED.jump | USED.slope)
}

/** A button lying on the way from `tee` to `goal`, give or take. */
function onLine(r: Rng, tee: Vec, goal: Vec, y: number) {
  return plate(r, tee.x + ((goal.x - tee.x) * (tee.y - y)) / (tee.y - goal.y) + between(r, -4, 4), y)
}

/** A red button and a blue one, each sliding its own bridge to where you're heading. */
function signals(r: Rng): Draft {
  const y = between(r, 62, 72), wide = between(r, 18, 24), k = pick(r, [0, 1]), tee = v(between(r, 42, 58), 147), on = [between(r, 28, 36), between(r, 64, 72)]
  const h: Draft = {
    ...blank, tee, cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    bridges: [14, 86].map((x, i) => ({ ...bridge(x, y, wide, 15), move: v(on[i] - x, 0), button: i })),
    buttons: on.map((x) => onLine(r, tee, v(x, y), between(r, 108, 120))),
  }
  return above(cupAfter(r, h, h.buttons![k].c, USED.button | USED.bridge), y - wide / 2 - 8)
}

/** Down an ice slide onto a hillside that sweeps the ball along, or over the bridge. */
function slalom(r: Rng): Draft {
  const y = between(r, 92, 100), wide = between(r, 18, 26), s = pick(r, [-1, 1]), low = y + wide / 2, top = y - wide / 2, deep = between(r, 32, 44)
  const a = v(50 + s * between(r, 12, 26), low + between(r, 5, 8)), b = v(a.x - s * between(r, 8, 24), top - between(r, 5, 8))
  const h: Draft = {
    ...blank, tee: v(between(r, 35, 65), 147), cup: v(0, 0), outline: room(r),
    zones: [lake(y, wide), arrows(50, top - 12 - deep / 2, 90, deep, pick(r, [0, Math.PI]), between(r, 110, 190))],
    chutes: [slide(a, UP + rad(s * between(r, -10, 10)), b, UP - rad(s * between(r, 10, 55)), between(r, 13, 16))],
    bridges: [bridge(50 - s * between(r, 26, 34), y, wide, between(r, 11, 14))],
  }
  return above(cupAfter(r, h, v(a.x, a.y - 2), USED.chute | USED.slope), top - 20)
}

/** The button slides the bridge across, and the far bank is sloping ice. */
function icebreaker(r: Rng): Draft {
  const y = between(r, 70, 80), wide = between(r, 18, 24), s = pick(r, [-1, 1]), x = 50 - s * between(r, 22, 32), to = 50 + s * between(r, 6, 28), top = y - wide / 2 - 4, deep = between(r, 22, 34), tee = v(between(r, 32, 68), 147)
  const h: Draft = {
    ...blank, tee, cup: v(0, 0), outline: room(r),
    zones: [lake(y, wide), { kind: 'ice', c: v(50, top - deep / 2), w: 90, h: deep, angle: UP, push: 0 }, arrows(50, top - deep / 2, 90, deep, pick(r, [0, Math.PI]), between(r, 40, 85))],
    bridges: [{ ...bridge(x, y, wide, between(r, 16, 20)), move: v(to - x, 0), button: 0 }],
    buttons: [onLine(r, tee, v(to, y), between(r, 113, 124))],
  }
  return above(cupAfter(r, h, h.buttons![0].c, USED.button | USED.bridge), top - 4)
}

/** Catch the moving bridge, or take the ice slide. */
function gondola(r: Rng): Draft {
  const y = between(r, 80, 90), wide = between(r, 20, 28), s = pick(r, [-1, 1]), low = y + wide / 2, top = y - wide / 2
  const a = v(50 + s * between(r, 24, 30), low + between(r, 5, 8)), b = v(a.x - s * between(r, 0, 14), top - between(r, 5, 8))
  const h: Draft = {
    ...blank, tee: v(between(r, 38, 62), 147), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    chutes: [slide(a, UP, b, UP - rad(s * between(r, 10, 60)), between(r, 13, 16))],
    bridges: [{ ...bridge(50 - s * between(r, 17, 22), y, wide, between(r, 19, 23)), move: v(between(r, 9, 13), 0), period: between(r, 3.4, 4.6), phase: 0 }],
  }
  return above(cupAfter(r, h, v(a.x, a.y - 2), USED.chute), top - 14)
}

/** A long S-shaped slide over a wide lake, or a slim bridge. */
function bobrun(r: Rng): Draft {
  const y = between(r, 80, 88), wide = between(r, 40, 52), s = pick(r, [-1, 1]), low = y + wide / 2 + 6, top = y - wide / 2 - 7
  const a = v(50 + s * between(r, 6, 26), low), b = v(a.x + s * between(r, -24, 10), top), turn = between(r, 15, 50)
  const mid = v((a.x + b.x) / 2, y), lean = Math.atan2(b.y - a.y, b.x - a.x) + rad(s * turn)
  const w = between(r, 14, 17), one = slide(a, UP, mid, lean, w), two = slide(mid, lean, b, UP + rad(s * between(r, -40, 20)), w)
  const h: Draft = {
    ...blank, tee: v(between(r, 35, 65), 147), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    chutes: [{ w, points: [...one.points, ...two.points.slice(1)].filter((_, i) => i % 2 === 0) }],
    bridges: [bridge(50 - s * between(r, 26, 34), y, wide, between(r, 11, 14))],
  }
  return above(cupAfter(r, h, v(a.x, a.y - 2), USED.chute), top - 10)
}

/** The cup sits in a sandy bunker, which catches fast shots. Jump over or cross the tilted bridge. */
function bunker(r: Rng): Draft {
  const y = between(r, 84, 94), wide = between(r, 18, 26), s = pick(r, [-1, 1]), cup = v(between(r, 28, 72), between(r, 34, 48))
  return {
    ...blank, tee: v(between(r, 35, 65), 147), cup, outline: room(r),
    zones: [lake(y, wide), { kind: 'sand', c: v(Math.max(26, Math.min(74, cup.x)), cup.y + 3), w: between(r, 34, 42), h: between(r, 28, 36), angle: UP, push: 0 }],
    ramps: [{ c: v(50 - s * between(r, 14, 28), y + wide / 2 + 11), w: 19, h: 12, angle: UP + rad(between(r, -22, 22)) }],
    bridges: [walled(50 + s * between(r, 14, 28), y, wide, between(r, 12, 15), rad(between(r, -28, 28)))],
  }
}

/** Ice on both banks, and two tilted bridges that send the ball different ways. */
function glacier(r: Rng): Draft {
  const y = between(r, 82, 90), wide = between(r, 18, 26), xs = [between(r, 24, 32), between(r, 68, 76)], w = between(r, 13, 16)
  const h: Draft = {
    ...blank, tee: v(between(r, 38, 62), 147), cup: v(0, 0), outline: room(r),
    zones: [{ kind: 'ice', c: v(50, y), w: 90, h: wide + between(r, 36, 48), angle: UP, push: 0 }, lake(y, wide)],
    bridges: xs.map((x, i) => walled(x, y, wide, w, rad((i ? -1 : 1) * between(r, -12, 32)))),
    walls: r() < 0.7 ? [{ a: v(40, y - wide / 2 - 30), b: v(60, y - wide / 2 - 30), r: 2.5 }] : [],
  }
  return above(cupAfter(r, h, v(pick(r, xs), y), USED.bridge), y - wide / 2 - 12)
}

/** Two rivers with an island between: slide or bridge, then either of two bridges. */
function islandhop(r: Rng): Draft {
  const low = between(r, 108, 112), high = between(r, 60, 66), wide = between(r, 14, 18), s = pick(r, [-1, 1])
  const a = v(50 + s * between(r, 14, 26), low + wide / 2 + 5), b = v(a.x - s * between(r, 0, 14), low - wide / 2 - 6)
  const h: Draft = {
    ...blank, tee: v(between(r, 38, 62), 147), cup: v(0, 0), outline: room(r), zones: [lake(low, wide), lake(high, wide)],
    chutes: [slide(a, UP, b, UP - rad(s * between(r, 0, 45)), between(r, 14, 17))],
    bridges: [bridge(50 - s * between(r, 20, 32), low, wide, between(r, 14, 18)), bridge(between(r, 20, 34), high, wide, between(r, 16, 21)), bridge(between(r, 64, 80), high, wide, between(r, 16, 21))],
  }
  return above(cupAfter(r, h, v(a.x, a.y - 2), USED.chute | USED.bridge), high - wide / 2 - 10)
}

/** Bounce off the target in the side wall and the bridge slides over to catch the ball. */
function flipper(r: Rng): Draft {
  const y = between(r, 66, 76), wide = between(r, 18, 24), s = pick(r, [-1, 1]), x = 50 + s * between(r, 22, 32), to = 50 - s * between(r, -6, 24)
  const mid = between(r, 102, 116), l = between(r, 8, 11), wall = 50 + s * 44
  const h: Draft = {
    ...blank, tee: v(50 - s * between(r, -14, 26), 147), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    bridges: [{ ...bridge(x, y, wide, between(r, 17, 21)), move: v(to - x, 0), button: 0 }],
    buttons: [{ c: v(wall, mid - l), to: v(wall, mid + l), r: 2.6 }],
  }
  return above(cupAfter(r, h, v(wall, mid + between(r, -5, 5)), USED.button | USED.bridge), y - wide / 2 - 12)
}

export const ice = (y: number, tall: number): Zone => ({ kind: 'ice', c: v(50, y), w: 90, h: tall, angle: UP, push: 0 })
const sand = (cup: Vec, w: number, h: number): Zone => ({ kind: 'sand', c: v(Math.max(26, Math.min(74, cup.x)), cup.y), w, h, angle: UP, push: 0 })
/** An ice slide straight up over a lake that bends at the top, starting at `x` on side `s`. */
function over(r: Rng, x: number, s: number, low: number, top: number): Chute {
  const a = v(x, low + between(r, 5, 8)), b = v(x - s * between(r, 4, 20), top - between(r, 5, 8))
  return slide(a, UP + rad(s * between(r, -8, 8)), b, UP - rad(s * between(r, 5, 50)), between(r, 13, 16))
}

/** Slide or bridge onto fast ice, with slow sand round the cup to stop the ball. */
function curling(r: Rng): Draft {
  const y = between(r, 92, 100), wide = between(r, 17, 24), s = pick(r, [-1, 1]), low = y + wide / 2, top = y - wide / 2, deep = between(r, 24, 32), cup = v(between(r, 26, 74), between(r, 28, 36))
  return {
    ...blank, tee: v(between(r, 36, 64), 147), cup, outline: room(r), zones: [lake(y, wide), ice(top - 3 - deep / 2, deep), sand(cup, between(r, 32, 42), 24)],
    chutes: [over(r, 50 + s * between(r, 12, 26), s, low, top)], bridges: [bridge(50 - s * between(r, 20, 32), y, wide, between(r, 13, 16))],
  }
}

/** Two rivers, and the island between them tips sideways. */
function delta(r: Rng): Draft {
  const low = between(r, 104, 108), high = between(r, 54, 60), wide = between(r, 14, 18), s = pick(r, [-1, 1]), mid = (low + high) / 2
  const h: Draft = {
    ...blank, tee: v(between(r, 38, 62), 147), cup: v(0, 0), outline: room(r),
    zones: [lake(low, wide), lake(high, wide), arrows(50, mid, 90, between(r, 18, 24), pick(r, [0, Math.PI]), between(r, 80, 140))],
    ramps: [{ c: v(50 + s * between(r, 12, 28), low + wide / 2 + 11), w: 19, h: 12, angle: UP + rad(between(r, -20, 20)) }],
    bridges: [bridge(50 - s * between(r, 18, 32), low, wide, between(r, 14, 18)), bridge(between(r, 20, 34), high, wide, between(r, 17, 22)), bridge(between(r, 66, 80), high, wide, between(r, 17, 22))],
  }
  return above(cupAfter(r, h, h.ramps![0].c, USED.jump | USED.bridge | USED.slope), high - wide / 2 - 8)
}

/** The cup is at the bottom of a dip that curls passing shots. */
function punchbowl(r: Rng): Draft {
  const y = between(r, 90, 100), wide = between(r, 18, 26), s = pick(r, [-1, 1]), cup = v(between(r, 34, 66), between(r, 36, 46))
  return {
    ...blank, tee: v(between(r, 35, 65), 147), cup, outline: room(r), zones: [lake(y, wide)], hills: [{ c: cup, r: between(r, 15, 19), push: -between(r, 60, 110) }],
    ramps: [{ c: v(50 - s * between(r, 16, 30), y + wide / 2 + 11), w: 19, h: 12, angle: UP + rad(between(r, -22, 22)) }],
    bridges: [walled(50 + s * between(r, 14, 28), y, wide, between(r, 12, 15), rad(between(r, -30, 30)))],
  }
}

/** The far bank tips one way, then the other, so the ball weaves. */
function crosswinds(r: Rng): Draft {
  const y = between(r, 100, 106), wide = between(r, 16, 22), s = pick(r, [-1, 1]), low = y + wide / 2, top = y - wide / 2, deep = between(r, 22, 28), way = pick(r, [0, Math.PI]), push = between(r, 110, 180)
  const h: Draft = {
    ...blank, tee: v(between(r, 36, 64), 147), cup: v(0, 0), outline: room(r),
    zones: [lake(y, wide), arrows(50, top - 12 - deep / 2, 90, deep, way, push), arrows(50, top - 12 - deep * 1.5, 90, deep, Math.PI - way, push)],
    chutes: [over(r, 50 + s * between(r, 12, 26), s, low, top)], bridges: [bridge(50 - s * between(r, 22, 33), y, wide, between(r, 12, 15))],
  }
  return above(cupAfter(r, h, v(h.chutes![0].points[0].x, low + 3), USED.chute | USED.slope), top - 12 - deep * 1.6)
}

/** Two rivers with an island of ice, so there's no slowing down between them. */
function iceisland(r: Rng): Draft {
  const low = between(r, 106, 110), high = between(r, 58, 64), wide = between(r, 14, 18), s = pick(r, [-1, 1])
  const h: Draft = {
    ...blank, tee: v(between(r, 38, 62), 147), cup: v(0, 0), outline: room(r), zones: [ice((low + high) / 2, low - high), lake(low, wide), lake(high, wide)],
    ramps: [{ c: v(50 + s * between(r, 12, 28), low + wide / 2 + 11), w: 19, h: 12, angle: UP + rad(between(r, -20, 20)) }],
    bridges: [walled(50 - s * between(r, 14, 28), low, wide, between(r, 13, 16), rad(between(r, -20, 20))), bridge(between(r, 20, 34), high, wide, between(r, 17, 22)), bridge(between(r, 66, 80), high, wide, between(r, 17, 22))],
  }
  return above(cupAfter(r, h, h.ramps![0].c, USED.jump | USED.bridge), high - wide / 2 - 8)
}

/** One bridge lands on sand, the other on ice. */
function beachhead(r: Rng): Draft {
  const y = between(r, 86, 94), wide = between(r, 18, 26), top = y - wide / 2, deep = between(r, 20, 30), k = pick(r, [0, 1]), xs = [between(r, 24, 32), between(r, 68, 76)]
  const half = (kind: 'sand' | 'ice', x: number): Zone => ({ kind, c: v(x, top - deep / 2), w: 45, h: deep, angle: UP, push: 0 })
  const h: Draft = {
    ...blank, tee: v(between(r, 38, 62), 147), cup: v(0, 0), outline: room(r), zones: [half('sand', k ? 72.5 : 27.5), half('ice', k ? 27.5 : 72.5), lake(y, wide)],
    bridges: xs.map((x, i) => walled(x, y, wide, between(r, 13, 16), rad((i ? -1 : 1) * between(r, -10, 30)))),
  }
  return above(cupAfter(r, h, v(pick(r, xs), y), USED.bridge), top - deep - 4)
}

/** Down an ice slide and off a ramp over the river. */
function skijump(r: Rng): Draft {
  const s = pick(r, [-1, 1]), y = between(r, 66, 72), wide = between(r, 18, 24), w = between(r, 13, 16), to = UP - rad(s * between(r, 0, 25))
  const a = v(50 + s * between(r, 14, 28), 129), b = v(a.x - s * between(r, 0, 12), 108), ramp = v(b.x + Math.cos(to) * 15, b.y + Math.sin(to) * 15)
  const h: Draft = {
    ...blank, tee: v(between(r, 34, 66), 149), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    chutes: [slide(a, UP, b, to, w)], ramps: [{ c: ramp, w: 21, h: 12, angle: to }], bridges: [walled(50 - s * between(r, 16, 30), y, wide, between(r, 13, 16), rad(between(r, -22, 22)))],
  }
  return above(cupAfter(r, h, v(a.x, a.y - 2), USED.chute | USED.jump), y - wide / 2 - 10)
}

/** Two bridges onto an ice rink with a slow propeller to slip past. */
function skater(r: Rng): Draft {
  const y = between(r, 102, 108), wide = between(r, 15, 20), top = y - wide / 2, deep = between(r, 38, 46), len = between(r, 12, 16)
  const h: Draft = {
    ...blank, tee: v(between(r, 40, 60), 147), cup: v(0, 0), outline: room(r), zones: [ice(top - deep / 2, deep), lake(y, wide)],
    bridges: [bridge(between(r, 20, 32), y, wide, between(r, 14, 18)), bridge(between(r, 68, 80), y, wide, between(r, 14, 18))],
    spinners: [{ c: v(between(r, 40, 60), top - deep / 2), arms: 2, len, r: 2, speed: between(r, 1, 1.4) * pick(r, [-1, 1]), phase: 0 }],
  }
  return above(cupAfter(r, h, v(h.bridges![pick(r, [0, 1])].c.x, y), USED.bridge | USED.ground), top - deep - 4)
}

/** Off the slide and round the side of a hill. */
function foothill(r: Rng): Draft {
  const y = between(r, 100, 106), wide = between(r, 17, 23), s = pick(r, [-1, 1]), low = y + wide / 2, top = y - wide / 2, size = between(r, 20, 25)
  const h: Draft = {
    ...blank, tee: v(between(r, 36, 64), 147), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    hills: [{ c: v(between(r, 38, 62), top - size - between(r, 2, 8)), r: size, push: between(r, 130, 210) }],
    chutes: [over(r, 50 + s * between(r, 12, 28), s, low, top)], bridges: [bridge(50 - s * between(r, 20, 32), y, wide, between(r, 13, 16))],
  }
  return above(cupAfter(r, h, v(h.chutes![0].points[0].x, low + 3), USED.chute | USED.slope), top - size)
}

/** One long slide over two rivers, or hop between them by bridge. */
function expressway(r: Rng): Draft {
  const low = between(r, 104, 108), high = between(r, 66, 72), wide = between(r, 13, 16), s = pick(r, [-1, 1]), w = between(r, 14, 17)
  const a = v(50 + s * between(r, 12, 28), low + wide / 2 + 6), b = v(a.x - s * between(r, 0, 22), high - wide / 2 - 7)
  const h: Draft = {
    ...blank, tee: v(between(r, 36, 64), 147), cup: v(0, 0), outline: room(r), zones: [lake(low, wide), lake(high, wide)],
    chutes: [slide(a, UP + rad(s * between(r, -5, 25)), b, UP + rad(s * between(r, -45, 20)), w)],
    bridges: [bridge(50 - s * between(r, 18, 32), low, wide, between(r, 15, 19)), bridge(50 - s * between(r, 18, 32), high, wide, between(r, 17, 21))],
  }
  return above(cupAfter(r, h, v(a.x, a.y - 2), USED.chute), high - wide / 2 - 10)
}

/** Where a cannon's shot comes down, f from -1 to 1 across its swing. */
function lands(o: Cannon, f = 0, far = 1) {
  const a = o.angle + f * (o.swing ?? 0), d = o.reach * far
  return v(o.c.x + Math.cos(a) * d, o.c.y + Math.sin(a) * d)
}
export const cannon = (c: Vec, to: Vec, swing = 0, period = 0): Cannon => ({ c, angle: Math.atan2(to.y - c.y, to.x - c.x), reach: apart(c, to), ...(period && { swing, period, phase: 0 }) })

/** Bank round a wall into a cannon that lobs you over the river, or take the tilted bridge. */
function cannonade(r: Rng): Draft {
  const y = between(r, 80, 90), wide = between(r, 24, 34), s = pick(r, [-1, 1]), c = v(50 + s * between(r, 18, 32), y + wide / 2 + between(r, 13, 18)), tee = v(between(r, 38, 62), 149)
  const mid = v(tee.x + (c.x - tee.x) * 0.55, tee.y + (c.y - tee.y) * 0.55), a = Math.atan2(c.y - tee.y, c.x - tee.x) + Math.PI / 2, l = between(r, 5, 8)
  const h: Draft = {
    ...blank, tee, cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    cannons: [cannon(c, v(50 + s * between(r, -20, 26), y - wide / 2 - between(r, 10, 26)))],
    walls: [{ a: v(mid.x - Math.cos(a) * l, mid.y - Math.sin(a) * l), b: v(mid.x + Math.cos(a) * l, mid.y + Math.sin(a) * l), r: 2.5 }],
    bridges: [walled(50 - s * between(r, 16, 30), y, wide, between(r, 12, 15), rad(between(r, -26, 26)))],
  }
  // The cup goes where the ball rolls to after landing.
  let last: Vec | null = null
  const o = h.cannons![0], ghost = newWorld({ ...h, cup: v(-99, -99), name: '' }, DEFAULT_TUNING)
  for (let k = 0; k < 40 && !last; k++) {
    let hits = -1
    shoot(ghost, h.tee, r() * Math.PI * 2, between(r, 0.4, 0.95), 0, (b) => {
      if (!(b.used & USED.cannon) || b.air > 0 || b.gun || apart(b, o.c) < 20) return
      // Only after a bounce, or any power would do.
      if (hits < 0) hits = b.bounces
      if (b.bounces > hits && Math.hypot(b.vx, b.vy) > 50) last = v(b.x, b.y)
    })
  }
  return above({ ...h, cup: last ?? v(-99, -99) }, y - wide / 2 - 10)
}

/** A cannon that swings from side to side, so when you roll in decides where you land. */
function broadside(r: Rng): Draft {
  const y = between(r, 84, 92), wide = between(r, 24, 34), top = y - wide / 2, x = between(r, 42, 58), c = v(x, y + wide / 2 + between(r, 12, 16)), cup = v(between(r, 28, 72), between(r, 28, 42)), s = cup.x > x ? -1 : 1
  return {
    ...blank, tee: v(x + pick(r, [-1, 1]) * between(r, 6, 24), 149), cup, outline: room(r), zones: [lake(y, wide)],
    cannons: [cannon(c, v(50, top - between(r, 12, 22)), rad(between(r, 16, 26)), between(r, 4.5, 6))],
    bridges: [walled(50 + s * between(r, 20, 31), y, wide, between(r, 14, 18), rad(between(r, -32, 32)))],
  }
}

/** A swinging cannon over two rivers into a sandy bunker, or hop across the island. */
function howitzer(r: Rng): Draft {
  const low = between(r, 98, 102), high = between(r, 62, 68), wide = between(r, 14, 17), s = pick(r, [-1, 1]), cup = v(between(r, 34, 66), between(r, 30, 38)), c = v(50 + s * between(r, 10, 24), low + wide / 2 + 14)
  return {
    ...blank, tee: v(between(r, 36, 64), 149), cup, outline: room(r), zones: [lake(low, wide), lake(high, wide), sand(cup, between(r, 34, 44), between(r, 26, 30))],
    cannons: [cannon(c, v(cup.x, cup.y + between(r, 4, 10)), rad(between(r, 10, 17)), between(r, 4.5, 6))],
    bridges: [bridge(50 - s * between(r, 18, 32), low, wide, between(r, 17, 22)), bridge(between(r, 20, 34), high, wide, between(r, 20, 25)), bridge(between(r, 66, 80), high, wide, between(r, 20, 25))],
  }
}

/** Two rivers, with an island of ice that tips sideways. */
function glissade(r: Rng): Draft {
  const low = between(r, 105, 109), high = between(r, 56, 62), wide = between(r, 14, 18), s = pick(r, [-1, 1]), mid = (low + high) / 2, deep = low - high - wide - 2
  const h: Draft = {
    ...blank, tee: v(between(r, 38, 62), 147), cup: v(0, 0), outline: room(r),
    zones: [ice(mid, deep), arrows(50, mid, 90, deep, pick(r, [0, Math.PI]), between(r, 30, 65)), lake(low, wide), lake(high, wide)],
    chutes: [over(r, 50 + s * between(r, 14, 28), s, low + wide / 2, low - wide / 2)],
    bridges: [bridge(50 - s * between(r, 18, 32), low, wide, between(r, 14, 18)), bridge(between(r, 20, 34), high, wide, between(r, 18, 23)), bridge(between(r, 66, 80), high, wide, between(r, 18, 23))],
  }
  return above(cupAfter(r, h, v(h.chutes![0].points[0].x, low + wide / 2 + 3), USED.chute | USED.bridge), high - wide / 2 - 8)
}

/** Two rivers with a ramp for each, or a bridge for each. */
function doublejump(r: Rng): Draft {
  const low = between(r, 104, 108), high = between(r, 48, 54), wide = between(r, 13, 17), s = pick(r, [-1, 1]), x = 50 + s * between(r, 14, 26), lean = rad(-s * between(r, 0, 22)), y2 = high + wide / 2 + 11
  const h: Draft = {
    ...blank, tee: v(between(r, 36, 64), 147), cup: v(0, 0), outline: room(r), zones: [lake(low, wide), lake(high, wide)],
    ramps: [{ c: v(x, low + wide / 2 + 11), w: 20, h: 12, angle: UP + lean }, { c: v(x + Math.tan(lean) * (low + wide / 2 + 11 - y2), y2), w: 24, h: 12, angle: UP + lean }],
    bridges: [bridge(50 - s * between(r, 18, 32), low, wide, between(r, 14, 18)), bridge(50 - s * between(r, 18, 32), high, wide, between(r, 17, 22))],
  }
  return above(cupAfter(r, h, h.ramps![0].c, USED.jump), high - wide / 2 - 7)
}

/** Two slow propellers on an ice rink, with bridges on to it at each side. */
function duet(r: Rng): Draft {
  const y = between(r, 106, 110), wide = between(r, 14, 18), top = y - wide / 2, deep = between(r, 50, 58), way = pick(r, [-1, 1]), speed = between(r, 0.9, 1.25)
  const h: Draft = {
    ...blank, tee: v(between(r, 40, 60), 147), cup: v(0, 0), outline: room(r), zones: [ice(top - deep / 2, deep), lake(y, wide)],
    bridges: [bridge(between(r, 20, 32), y, wide, between(r, 15, 19)), bridge(between(r, 68, 80), y, wide, between(r, 15, 19))],
    spinners: [0, 1].map((i) => ({ c: v(50 + (i ? 1 : -1) * between(r, 12, 20), top - 14 - i * between(r, 20, 26)), arms: 2, len: between(r, 10, 13), r: 2, speed: speed * way * (i ? -1 : 1), phase: 0 })),
  }
  return above(cupAfter(r, h, v(h.bridges![pick(r, [0, 1])].c.x, y), USED.bridge | USED.ground), top - deep - 4)
}

/** The far bank is a patchwork of sand and ice. */
function patchwork(r: Rng): Draft {
  const y = between(r, 100, 106), wide = between(r, 16, 22), top = y - wide / 2, deep = between(r, 16, 21), flip = pick(r, [0, 1]), s = pick(r, [-1, 1])
  const h: Draft = {
    ...blank, tee: v(between(r, 38, 62), 147), cup: v(0, 0), outline: room(r),
    zones: [...[0, 1, 2, 3].map((i): Zone => ({ kind: ((i % 2) ^ (i >> 1) ^ flip) ? 'sand' : 'ice', c: v(i % 2 ? 72.5 : 27.5, top - 3 - deep * ((i >> 1) + 0.5)), w: 45, h: deep, angle: UP, push: 0 })), lake(y, wide)],
    ramps: [{ c: v(50 + s * between(r, 12, 28), y + wide / 2 + 11), w: 19, h: 12, angle: UP + rad(between(r, -22, 22)) }],
    bridges: [walled(50 - s * between(r, 14, 28), y, wide, between(r, 13, 16), rad(between(r, -26, 26)))],
  }
  return above(cupAfter(r, h, h.ramps![0].c, USED.jump), top - deep * 2 - 6)
}

/** A sandy island between two rivers: hit it hard, or fly past the worst of it. */
function sandbank(r: Rng): Draft {
  const low = between(r, 104, 108), high = between(r, 66, 72), wide = between(r, 14, 17), s = pick(r, [-1, 1]), mid = (low + high) / 2, deep = between(r, 12, 17)
  const h: Draft = {
    ...blank, tee: v(between(r, 38, 62), 147), cup: v(0, 0), outline: room(r), zones: [{ kind: 'sand', c: v(50, mid), w: 90, h: deep, angle: UP, push: 0 }, lake(low, wide), lake(high, wide)],
    ramps: [{ c: v(50 + s * between(r, 12, 28), low + wide / 2 + 11), w: 20, h: 12, angle: UP + rad(between(r, -18, 18)) }],
    bridges: [bridge(50 - s * between(r, 18, 32), low, wide, between(r, 15, 19)), bridge(between(r, 20, 34), high, wide, between(r, 18, 23)), bridge(between(r, 66, 80), high, wide, between(r, 18, 23))],
  }
  return above(cupAfter(r, h, h.ramps![0].c, USED.jump | USED.bridge), high - wide / 2 - 8)
}

/** Catch the moving bridge on to an island, or take the still one, then cross again. */
function harbor(r: Rng): Draft {
  const low = between(r, 100, 105), high = between(r, 58, 64), wide = between(r, 14, 18), s = pick(r, [-1, 1])
  const h: Draft = {
    ...blank, tee: v(between(r, 40, 60), 147), cup: v(0, 0), outline: room(r), zones: [lake(low, wide), lake(high, wide)],
    bridges: [{ ...bridge(50 + s * between(r, 14, 18), low, wide, between(r, 20, 24)), move: v(between(r, 11, 15), 0), period: between(r, 3.6, 4.8), phase: 0 }, bridge(50 - s * between(r, 28, 34), low, wide, between(r, 12, 15)),
      bridge(between(r, 20, 34), high, wide, between(r, 18, 23)), bridge(between(r, 66, 80), high, wide, between(r, 18, 23))],
  }
  return above(cupAfter(r, h, v(h.bridges![0].c.x, low), USED.bridge | USED.ferry), high - wide / 2 - 8)
}

/** Down a slide, off a ramp and on to an ice field. */
function icebound(r: Rng): Draft {
  const s = pick(r, [-1, 1]), y = between(r, 72, 77), wide = between(r, 17, 22), top = y - wide / 2, deep = between(r, 18, 26), to = UP - rad(s * between(r, 0, 28))
  const a = v(50 + s * between(r, 14, 28), 131), b = v(a.x - s * between(r, 0, 12), 112), ramp = v(b.x + Math.cos(to) * 14, b.y + Math.sin(to) * 14)
  const h: Draft = {
    ...blank, tee: v(between(r, 34, 66), 150), cup: v(0, 0), outline: room(r), zones: [ice(top - 3 - deep / 2, deep), lake(y, wide)],
    chutes: [slide(a, UP, b, to, between(r, 14, 16))], ramps: [{ c: ramp, w: 22, h: 12, angle: to }], bridges: [walled(50 - s * between(r, 16, 30), y, wide, between(r, 13, 16), rad(between(r, -26, 26)))],
  }
  return above(cupAfter(r, h, v(a.x, a.y - 2), USED.chute | USED.jump), top - deep - 7)
}

/** Dips on the far bank bend every shot on its way to the cup. */
function craters(r: Rng): Draft {
  const y = between(r, 102, 108), wide = between(r, 16, 21), s = pick(r, [-1, 1]), low = y + wide / 2, top = y - wide / 2
  const h: Draft = {
    ...blank, tee: v(between(r, 36, 64), 147), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    hills: [{ c: v(between(r, 26, 38), top - between(r, 22, 30)), r: between(r, 17, 20), push: -between(r, 120, 190) }, { c: v(between(r, 62, 74), top - between(r, 34, 46)), r: between(r, 17, 20), push: -between(r, 120, 190) }],
    chutes: [over(r, 50 + s * between(r, 12, 28), s, low, top)], bridges: [bridge(50 - s * between(r, 20, 32), y, wide, between(r, 13, 16))],
  }
  return above(cupAfter(r, h, v(h.chutes![0].points[0].x, low + 3), USED.chute | USED.slope), top - 40)
}

/** A ramp up the middle and a tilted bridge each side, all on to ice. */
function trident(r: Rng): Draft {
  const y = between(r, 88, 96), wide = between(r, 18, 24), top = y - wide / 2, deep = between(r, 26, 36), l = between(r, 9, 13), x = between(r, 40, 60)
  const h: Draft = {
    ...blank, tee: v(between(r, 40, 60), 147), cup: v(0, 0), outline: room(r), zones: [ice(top - 3 - deep / 2, deep), lake(y, wide)],
    ramps: [{ c: v(between(r, 46, 54), y + wide / 2 + 11), w: 18, h: 12, angle: UP + rad(between(r, -14, 14)) }],
    bridges: [-1, 1].map((k) => walled(50 + k * between(r, 27, 32), y, wide, between(r, 12, 14), rad(-k * between(r, 0, 24)))),
    walls: [{ a: v(x - l, top - deep - 10), b: v(x + l, top - deep - 10), r: 2.5 }],
  }
  return above(cupAfter(r, h, h.ramps![0].c, USED.jump), top - deep - 16)
}

/** The ground tips sideways on the way to the river, so aim uphill of the bridge you want. */
function sidehill(r: Rng): Draft {
  const y = between(r, 72, 80), wide = between(r, 17, 23), low = y + wide / 2, top = y - wide / 2, deep = between(r, 26, 32)
  const h: Draft = {
    ...blank, tee: v(between(r, 36, 64), 150), cup: v(0, 0), outline: room(r), zones: [arrows(50, low + 6 + deep / 2, 90, deep, pick(r, [0, Math.PI]), between(r, 90, 160)), ice(top - 3 - 9, 18), lake(y, wide)],
    bridges: [walled(between(r, 22, 33), y, wide, between(r, 14, 17), rad(between(r, -8, 26))), walled(between(r, 67, 78), y, wide, between(r, 14, 17), rad(between(r, -26, 8)))],
  }
  return above(cupAfter(r, h, v(h.bridges![pick(r, [0, 1])].c.x, y), USED.bridge | USED.slope), top - 24)
}

/** A slide over each river, on opposite sides, or bridges the other way round. */
function serpentine(r: Rng): Draft {
  const low = between(r, 106, 110), high = between(r, 58, 64), wide = between(r, 13, 16), s = pick(r, [-1, 1])
  const h: Draft = {
    ...blank, tee: v(between(r, 36, 64), 147), cup: v(0, 0), outline: room(r), zones: [lake(low, wide), lake(high, wide)],
    chutes: [over(r, 50 + s * between(r, 16, 28), s, low + wide / 2, low - wide / 2), over(r, 50 - s * between(r, 12, 26), -s, high + wide / 2, high - wide / 2)],
    bridges: [bridge(50 - s * between(r, 20, 32), low, wide, between(r, 15, 19)), bridge(50 + s * between(r, 18, 32), high, wide, between(r, 18, 23))],
  }
  return above(cupAfter(r, h, v(h.chutes![0].points[0].x, low + wide / 2 + 3), USED.chute), high - wide / 2 - 9)
}

/** A grind rail, sometimes with a full loop part way along. */
export function grind(a: Vec, from: number, b: Vec, to: number, loop = 0): Rail {
  const { points } = slide(a, from, b, to, 0)
  if (!loop) return { points }
  const p = points[8], t = Math.atan2(points[9].y - points[7].y, points[9].x - points[7].x), turn = Math.sign(loop), big = Math.abs(loop)
  const c = v(p.x - Math.sin(t) * loop, p.y + Math.cos(t) * loop)
  const ring = Array.from({ length: 23 }, (_, i) => { const k = t - (turn * Math.PI) / 2 + (turn * (i + 1) * Math.PI) / 12; return v(c.x + Math.cos(k) * big, c.y + Math.sin(k) * big) })
  return { points: [...points.slice(0, 9), ...ring, ...points.slice(8)] }
}

/** Ride a looping rail over the lake and out sideways, or bank off a tilted bridge. */
function coaster(r: Rng): Draft {
  const y = between(r, 82, 92), wide = between(r, 26, 36), s = pick(r, [-1, 1]), low = y + wide / 2, top = y - wide / 2
  const a = v(50 + s * between(r, 14, 30), low + between(r, 9, 14)), b = v(50 + s * between(r, -26, 10), top - between(r, 10, 24))
  const h: Draft = {
    ...blank, tee: v(between(r, 34, 66), 148), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    grinds: [grind(a, UP + rad(s * between(r, -25, 25)), b, UP - rad(s * between(r, 20, 100)), r() < 0.75 ? pick(r, [-1, 1]) * between(r, 7, 10) : 0)],
    bridges: [walled(50 - s * between(r, 18, 30), y, wide, between(r, 13, 16), rad(between(r, -28, 28)))],
  }
  return above(cupAfter(r, h, a, USED.grind), top - 12)
}

/** Two rails that cross in mid air, so each comes out on the far side. */
function crossover(r: Rng): Draft {
  const y = between(r, 84, 94), wide = between(r, 24, 34), low = y + wide / 2, top = y - wide / 2
  const one = (s: number, loop: number) => grind(v(50 + s * between(r, 16, 28), low + between(r, 9, 14)), UP + rad(s * between(r, -10, 20)), v(50 - s * between(r, 10, 28), top - between(r, 9, 26)), UP - rad(s * between(r, -15, 75)), loop)
  const h: Draft = {
    ...blank, tee: v(between(r, 40, 60), 148), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    grinds: [one(-1, 0), one(1, r() < 0.5 ? pick(r, [-1, 1]) * between(r, 7, 9) : 0)],
    walls: r() < 0.6 ? [{ a: v(50 - 9, top - 34), b: v(50 + 9, top - 34), r: 2.5 }] : [],
  }
  return above(cupAfter(r, h, pick(r, h.grinds!).points[0], USED.grind), top - 12)
}

export const spin = (r: Rng, x: number, y: number, wide: number, swing: number): Turner => {
  const w = between(r, 14, 17), len = swing ? (wide / 2 + 5) / Math.cos(swing) + (w / 2) * Math.tan(swing) : wide / 2 + between(r, 8, 11)
  return { c: v(x, y), len, w, angle: swing ? UP : UP + between(r, 0, 3), period: swing ? between(r, 5, 6.5) : between(r, 5.5, 7.5), ...(swing && { swing, phase: 0 }) }
}
/** Swing bridge: always open, but where it lets you off depends on when you get there. */
function drawspan(r: Rng): Draft {
  const y = between(r, 84, 94), wide = between(r, 24, 32), s = pick(r, [-1, 1]), top = y - wide / 2
  const h: Draft = {
    ...blank, tee: v(between(r, 36, 64), 149), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    turners: [spin(r, 50 + s * between(r, 4, 14), y, wide, rad(between(r, 18, 30)))],
    bridges: [walled(50 - s * between(r, 28, 33), y, wide, between(r, 12, 14), rad(between(r, -14, 14)))],
  }
  return above(cupAfter(r, h, v(h.turners![0].c.x, y + wide / 2), USED.turner), top - 16)
}
/** A bridge that never stops turning, so half the time there's no way on. */
function turntable(r: Rng): Draft {
  const y = between(r, 84, 94), wide = between(r, 20, 27), s = pick(r, [-1, 1]), top = y - wide / 2
  const h: Draft = {
    ...blank, tee: v(between(r, 36, 64), 149), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    turners: [spin(r, 50 + s * between(r, 6, 16), y, wide, 0)],
    bridges: [walled(50 - s * between(r, 28, 33), y, wide, between(r, 12, 14), rad(between(r, -14, 14)))],
  }
  return above(cupAfter(r, h, v(h.turners![0].c.x, y + wide / 2), USED.turner), top - 16)
}

/** Two trapdoors that take turns, so there's always one to use, then a second river. */
function trapdoors(r: Rng): Draft {
  const low = between(r, 98, 106), high = between(r, 58, 64), wide = between(r, 18, 24), two = r() < 0.6, period = between(r, 3.6, 4.8)
  const h: Draft = {
    ...blank, tee: v(between(r, 40, 60), 148), cup: v(0, 0), outline: room(r), zones: [lake(low, wide), ...(two ? [lake(high, 15)] : [])],
    traps: [0, 1].map((i) => ({ ...bridge(i ? between(r, 66, 78) : between(r, 22, 34), low, wide, between(r, 18, 23)), period, phase: i / 2 })),
    ...(two && { bridges: [bridge(between(r, 20, 34), high, 15, between(r, 18, 23)), bridge(between(r, 66, 80), high, 15, between(r, 18, 23))] }),
    walls: two ? [] : [{ a: v(between(r, 36, 44), between(r, 58, 70)), b: v(between(r, 56, 64), between(r, 58, 70)), r: 2.5 }],
  }
  return above(cupAfter(r, h, v(h.traps![0].c.x, low), USED.trap), two ? high - 16 : low - 40)
}

/** Off a ramp and across the lake in hops, or the long bridge. Hop length is all power. */
function trampolines(r: Rng): Draft {
  const count = pick(r, [1, 2, 2]), hop = between(r, 27, count > 1 ? 32 : 40), s = pick(r, [-1, 1]), low = between(r, 112, 118), lean = rad(-s * between(r, 0, 24)), x = 50 + s * between(r, 10, 28)
  const ramp = { c: v(x, low + 11), w: 20, h: 12, angle: UP + lean }, dx = Math.cos(ramp.angle), dy = Math.sin(ramp.angle)
  // It takes off as it rolls on to the ramp.
  const at = (d: number) => v(ramp.c.x + dx * (d - 6), ramp.c.y + dy * (d - 6)), wide = low - at(hop * count).y + between(r, 12, 15), y = low - wide / 2
  const h: Draft = {
    ...blank, tee: v(between(r, 36, 64), 149), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)], ramps: [ramp],
    trampolines: Array.from({ length: count }, (_, i) => ({ c: at(hop * (i + 1)), r: between(r, 8.5, 10) })),
    bridges: [walled(50 - s * between(r, 22, 32), y, wide, between(r, 13, 16), rad(between(r, -12, 12)))],
  }
  return above(cupAfter(r, h, ramp.c, USED.jump | USED.trampoline), y - wide / 2 - 9)
}

/** Part of a circle, in degrees: 180 is its left side, 270 its top. */
export const arc = (c: Vec, big: number, from: number, to: number) => ({ points: Array.from({ length: 25 }, (_, i) => { const a = rad(from + ((to - from) * i) / 24); return v(c.x + Math.cos(a) * big, c.y + Math.sin(a) * big) }) })

/** Cross on one side and ride a soft wall round to the cup, or cross on the other and bank it in. */
function wallride(r: Rng): Draft {
  const y = between(r, 98, 108), wide = between(r, 17, 24), top = y - wide / 2, s = pick(r, [-1, 1]), big = between(r, 24, 34)
  const c = v(50 + s * between(r, -6, 10), top - between(r, 12, 24) - big * 0.3), x = c.x + s * (big - between(r, 6, 14))
  // Starts on the outside, runs over the top and lets go on the way down the far side.
  const span = between(r, 120, 215), h: Draft = {
    ...blank, tee: v(between(r, 36, 64), 148), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)],
    curbs: [s < 0 ? arc(c, big, 172, 172 + span) : arc(c, big, 8, 8 - span)],
    bridges: [bridge(Math.max(18, Math.min(82, x)), y, wide, between(r, 16, 20)), walled(50 - s * between(r, 22, 32), y, wide, between(r, 13, 16), rad(between(r, -24, 24)))],
  }
  return above(cupAfter(r, h, v(h.bridges![0].c.x, y), USED.bridge | USED.curb), top - 9)
}

/**
 * Part of an ellipse with its ends at `p` and `q`, wrapped round the `q` end:
 * whatever leaves p and bounces off it heads for q. `past`: how far beyond q it
 * is, `from` and `to`: how far round it reaches each side, in degrees.
 */
export function echo(p: Vec, q: Vec, past: number, from: number, to: number) {
  const half = apart(p, q) / 2, a = half + past, b = Math.sqrt(a * a - half * half), t = Math.atan2(q.y - p.y, q.x - p.x), c = v((p.x + q.x) / 2, (p.y + q.y) / 2)
  return { mirror: true, points: Array.from({ length: 49 }, (_, i) => {
    const k = rad(from + ((to - from) * i) / 48), nx = Math.cos(k) / a, ny = Math.sin(k) / b, l = Math.hypot(nx, ny), out = BALL_R + CURB_R
    // The ball's middle has to bounce on the ellipse, so the wall sits further out.
    const x = a * Math.cos(k) + (nx / l) * out, y = b * Math.sin(k) + (ny / l) * out
    return v(c.x + x * Math.cos(t) - y * Math.sin(t), c.y + x * Math.sin(t) + y * Math.cos(t))
  }) }
}

/** The tee and cup are the two ends of an ellipse. Something blocks the straight line, and there's a way across each side. */
function whispers(kind: 'bridges' | 'jump' | 'slide' | 'blades') {
  return (r: Rng): Draft => {
    const tee = v(between(r, 40, 60), 148), cup = v(between(r, 36, 64), between(r, 42, 58)), s = pick(r, [-1, 1])
    const y = between(r, 98, 108), wide = between(r, 16, 22), low = y + wide / 2, top = y - wide / 2, t = Math.atan2(cup.y - tee.y, cup.x - tee.x), l = between(r, 7, 11)
    const at = v(cup.x - Math.cos(t) * 17, cup.y - Math.sin(t) * 17), reachy = () => between(r, 45, 95)
    const h: Draft = {
      ...blank, tee, cup, outline: room(r), zones: [lake(y, wide)], curbs: [echo(tee, cup, between(r, 11, 20), -reachy(), reachy())],
      bridges: [bridge(50 - s * between(r, 14, 26), y, wide, between(r, 13, 17))],
      walls: [{ a: v(at.x + Math.sin(t) * l, at.y - Math.cos(t) * l), b: v(at.x - Math.sin(t) * l, at.y + Math.cos(t) * l), r: 2.5 }],
    }
    const x = 50 + s * between(r, 12, 26)
    if (kind === 'bridges') h.bridges!.push(bridge(x, y, wide, between(r, 13, 17)))
    if (kind === 'jump') h.ramps = [{ c: v(x, low + 11), w: 19, h: 12, angle: Math.atan2(low + 11 - tee.y, x - tee.x) }]
    if (kind === 'slide') h.chutes = [slide(v(x, low + 7), UP + rad(s * 12), v(x + s * between(r, -4, 6), top - 7), UP + rad(s * between(r, -10, 22)), between(r, 13, 16))]
    if (kind === 'blades') {
      h.bridges!.push(bridge(x, y, wide, between(r, 13, 17)))
      h.zones = [ice(top - 12, 18), lake(y, wide)]
      h.spinners = [{ c: v(50 + between(r, -4, 4), top - 13), arms: 2, len: between(r, 11, 15), r: 2, speed: between(r, 0.9, 1.3), phase: 0 }]
    }
    return h
  }
}
const [mirage, megaphone, amphitheatre, radar] = [whispers('bridges'), whispers('jump'), whispers('slide'), whispers('blades')]

/** A lake with a tilted walled bridge on side `s`, shared by the mixed holes below. */
const plainWay = (r: Rng, s: number, y: number, wide: number) => walled(50 + s * between(r, 20, 32), y, wide, between(r, 10, 14), rad(between(r, -26, 26)))
/** A soft wall that takes a ball heading up at `x` and carries it over to the other side. */
export function carry(r: Rng, x: number, s: number, top: number) {
  const big = between(r, 18, 28), c = v(x - s * (big - between(r, 4, 10)), top - between(r, 12, 24)), span = between(r, 100, 190)
  return s < 0 ? arc(c, big, 172, 172 + span) : arc(c, big, 8, 8 - span)
}

/** Drop into a pipe under the lake and shoot out into a soft wall. */
function pipeline(r: Rng): Draft {
  const y = between(r, 88, 98), wide = between(r, 22, 30), s = pick(r, [-1, 1]), top = y - wide / 2, to = v(50 + s * between(r, -4, 24), top - between(r, 8, 11))
  const h: Draft = {
    ...blank, tee: v(between(r, 36, 64), 149), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)], bridges: [plainWay(r, -s, y, wide)],
    pipes: [{ from: v(50 + s * between(r, 14, 32), y + wide / 2 + between(r, 10, 15)), to, angle: UP + rad(s * between(r, -10, 25)) }], curbs: [carry(r, to.x, s, top - 6)],
  }
  return above(cupAfter(r, h, h.pipes![0].from, USED.pipe | USED.curb), top - 9)
}
/** Time the sails, then ride a soft wall round. Or squeeze through the slit. */
function millpond(r: Rng): Draft {
  const y = between(r, 104, 112), s = pick(r, [-1, 1]), half = between(r, 9, 11), x = 50 + s * between(r, 8, 18), deep = between(r, 24, 28)
  const h: Draft = {
    ...blank, tee: v(between(r, 35, 65), 149), cup: v(0, 0), outline: room(r), mills: [{ c: v(x, y), half, deep, len: between(r, 17, 20), arms: 4, speed: between(r, 0.6, 0.85) * pick(r, [-1, 1]), phase: 0 }],
    walls: fence(y - deep / 2, [{ x, half: half + MILL_SIDE - 1 }, slit(r, 50 - s * between(r, 28, 34))]), curbs: [carry(r, x, s, y - deep - 4)],
  }
  return above(cupAfter(r, h, v(x, y), USED.mill | USED.curb), y - deep - 8)
}
/** A cannon over the lake into a bumper that kicks the ball to the cup. */
function ricochet(r: Rng): Draft {
  const y = between(r, 82, 92), wide = between(r, 24, 32), s = pick(r, [-1, 1]), top = y - wide / 2, c = v(50 + s * between(r, 16, 30), y + wide / 2 + between(r, 14, 18)), o = cannon(c, v(50 + s * between(r, -14, 24), top - between(r, 12, 22)))
  const far = o.reach + between(r, 14, 26), at = v(c.x + Math.cos(o.angle) * far, c.y + Math.sin(o.angle) * far), a = rad(between(r, 15, 60) * pick(r, [-1, 1])), l = between(r, 8, 11)
  const h: Draft = {
    ...blank, tee: v(between(r, 36, 64), 149), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)], cannons: [o], bridges: [plainWay(r, -s, y, wide)],
    bumpers: [{ a: v(at.x - Math.cos(a) * l, at.y - Math.sin(a) * l), b: v(at.x + Math.cos(a) * l, at.y + Math.sin(a) * l), r: 2.8 }],
  }
  return above(cupAfter(r, h, c, USED.cannon | USED.bumper), top - 9)
}
/** A rail that lets go on a windy slope, so power sets how far you drift. */
function crossbreeze(r: Rng): Draft {
  const y = between(r, 88, 98), wide = between(r, 24, 32), s = pick(r, [-1, 1]), low = y + wide / 2, top = y - wide / 2, a = v(50 + s * between(r, 14, 30), low + between(r, 9, 13)), deep = between(r, 26, 36)
  const h: Draft = {
    ...blank, tee: v(between(r, 34, 66), 149), cup: v(0, 0), outline: room(r), zones: [lake(y, wide), arrows(50, top - 20 - deep / 2, 90, deep, pick(r, [0, Math.PI]), between(r, 90, 160))],
    grinds: [grind(a, UP + rad(s * between(r, -20, 20)), v(50 + s * between(r, -20, 20), top - 11), UP + rad(between(r, -35, 35)), r() < 0.5 ? pick(r, [-1, 1]) * between(r, 7, 10) : 0)], bridges: [plainWay(r, -s, y, wide)],
  }
  return above(cupAfter(r, h, a, USED.grind | USED.slope), top - 12)
}
/** Hop across on a lily pad past a hill, or catch the bridge that sails to and fro. */
function pogo(r: Rng): Draft {
  const h = trampolines(r), b = h.bridges![0], z = h.zones![0], c = v(between(r, 25, 75), z.c.y - z.h / 2 - between(r, 24, 34))
  const g: Draft = { ...h, hills: [{ c, r: between(r, 15, 21), push: between(r, 120, 220) }], cup: v(0, 0), bridges: [{ ...bridge(b.c.x, z.c.y, z.h, between(r, 15, 18)), move: v(between(r, 6, 10), 0), period: between(r, 5, 7), phase: 0 }] }
  return above(cupAfter(r, g, h.ramps![0].c, USED.jump | USED.trampoline), z.c.y - z.h / 2 - 9)
}
/** Jump the lake and let a magnet swing the ball round, or bend it off the bridge. */
function flyover(r: Rng): Draft {
  const y = between(r, 90, 98), wide = between(r, 20, 28), s = pick(r, [-1, 1]), top = y - wide / 2, x = 50 + s * between(r, 12, 28)
  const h: Draft = {
    ...blank, tee: v(between(r, 36, 64), 149), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)], bridges: [plainWay(r, -s, y, wide)],
    ramps: [{ c: v(x, y + wide / 2 + 11), w: 19, h: 12, angle: UP + rad(between(r, -16, 16)) }], magnets: [{ c: v(50 + s * between(r, -12, 14), top - between(r, 26, 38)), r: between(r, 28, 36), push: between(r, 260, 420) }],
  }
  return above(cupAfter(r, h, h.ramps![0].c, USED.jump | USED.magnet), top - 9)
}
/** A soft wall whose way in is guarded by a sliding block, so time it. */
function toll(r: Rng): Draft {
  const h = wallride(r), z = h.zones![0], b = h.bridges![0], y = z.c.y - z.h / 2 - 11, l = between(r, 7, 10)
  return { ...h, sliders: [{ a: v(b.c.x - l, y), b: v(b.c.x + l, y), r: 2.5, move: v(between(r, 9, 14), 0), period: between(r, 3.6, 5), phase: 0 }] }
}
/** A sticky ice slide that throws the ball across to a turning bridge over a second river. */
function toboggans(r: Rng): Draft {
  const y = between(r, 92, 100), wide = between(r, 24, 34), s = pick(r, [-1, 1]), low = y + wide / 2, top = y - wide / 2, a = v(50 + s * between(r, 16, 30), low + between(r, 6, 9)), b = v(a.x - s * between(r, 8, 26), top - between(r, 6, 10)), c = v(between(r, 26, 74), between(r, 34, 54)), l = between(r, 9, 13), k = rad(between(r, -50, 50))
  const h: Draft = {
    ...blank, tee: v(between(r, 36, 64), 149), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)], bridges: [plainWay(r, -s, y, wide)], chutes: [{ ...slide(a, UP, b, UP - rad(s * between(r, 10, 70)), between(r, 13, 16)), soft: true }],
    bumpers: [{ a: v(c.x - Math.cos(k) * l, c.y - Math.sin(k) * l), b: v(c.x + Math.cos(k) * l, c.y + Math.sin(k) * l), r: 2.8 }],
  }
  return above(cupAfter(r, h, v(a.x, a.y - 2), USED.chute | USED.bumper), top - 12)
}

/** Drop extra gimmicks into the free space of a hole. */
function addExtras(r: Rng, h: Draft): Draft {
  const spinners = [...h.spinners], pads = [...h.pads], walls = [...h.walls]
  // Start with whatever the hole doesn't have yet.
  const kinds = [...(pads.length ? [] : ['pad']), ...(spinners.length ? [] : ['spinner']), 'block', 'pad', 'spinner']
  const count = pick(r, [1, 2, 2, 3])
  for (let k = 0; k < count; k++) {
    const kind = k < 2 && r() < 0.8 ? kinds[k] : pick(r, kinds)
    for (let tries = 0; tries < 25; tries++) {
      const c = v(between(r, 14, 86), between(r, 32, 126))
      const next = { ...h, spinners: [...spinners], pads: [...pads], walls: [...walls] }
      if (kind === 'spinner') {
        const len = Math.min(between(r, 10, 18), clearance(h, c) - 4)
        if (len < 7) continue
        next.spinners.push({ c, arms: pick(r, [2, 2, 3]), len, r: 2, speed: between(r, 1.2, 2.2) * pick(r, [-1, 1]), phase: between(r, 0, 3) })
      } else if (kind === 'pad') {
        next.pads.push({ c, w: 16, h: 20, angle: (pick(r, [-150, -120, -105, -90, -75, -60, -30]) * Math.PI) / 180 })
      } else {
        const a = between(r, 0, Math.PI), l = pick(r, [0.05, between(r, 6, 13)])
        next.walls.push({ a: v(c.x - Math.cos(a) * l, c.y - Math.sin(a) * l), b: v(c.x + Math.cos(a) * l, c.y + Math.sin(a) * l), r: l < 1 ? 3.5 : 2.5 })
      }
      if (!tidy(next)) continue
      spinners.splice(0, 9, ...next.spinners)
      pads.splice(0, 9, ...next.pads)
      walls.splice(0, 99, ...next.walls)
      break
    }
  }
  return { ...h, spinners, pads, walls }
}

export const RECIPES = { zigzag, propeller, slingshot, pinball, whisper, sprint, bumpers, pipes, sidewind, volcano, orbit, splash, shutters, frostbite, mousetrap, funfair, stunt, rocket, leapfrog, island, hopscotch, landslide, comet, summit, rapids, crossing, moguls, drawgate, waterslide, windtunnel, icejump, chute, pass, chimney, roundabout, climb, moat, carousel, lakepipe, guard, detour, kickback, dunes, switchyard, railway, viaduct, toboggan, luge, lightswitch, trigger, drawbridge, sandbar, windmill, compass, ferry, snowslide, signals, slalom, icebreaker, gondola, bobrun, bunker, glacier, islandhop, flipper, curling, delta, punchbowl, crosswinds, iceisland, beachhead, skijump, skater, foothill, expressway, cannonade, broadside, howitzer, glissade, doublejump, duet, patchwork, sandbank, harbor, icebound, craters, trident, sidehill, serpentine, coaster, crossover, drawspan, turntable, trapdoors, trampolines, wallride, mirage, megaphone, amphitheatre, radar, pipeline, millpond, ricochet, crossbreeze, pogo, flyover, toll, toboggans }
export type Style = keyof typeof RECIPES

const FIRST = ['Crooked', 'Lucky', 'Sneaky', 'Wild', 'Sleepy', 'Dizzy', 'Hidden', 'Golden', 'Bouncy', 'Sly', 'Brave', 'Tipsy', 'Swift', 'Quiet', 'Cheeky', 'Grand']
const LAST: Record<Style, string[]> = {
  zigzag: ['Canyon', 'Teeth', 'Switchback', 'Creek', 'Stairs'],
  propeller: ['Propeller', 'Turbine', 'Fan', 'Rotor', 'Mill'],
  slingshot: ['Slingshot', 'Loop', 'Horseshoe', 'Comet', 'Hairpin'],
  pinball: ['Pinball', 'Rocket', 'Cannon', 'Launchpad', 'Catapult'],
  whisper: ['Echo', 'Whisper', 'Dome', 'Gallery', 'Mirror'],
  bumpers: ['Arcade', 'Bumpers', 'Tilt'],
  pipes: ['Pipes', 'Plumber', 'Drain'],
  sidewind: ['Sidewind', 'Hillside', 'Drift'],
  volcano: ['Volcano', 'Summit', 'Crater'],
  orbit: ['Orbit', 'Gravity', 'Moon'],
  splash: ['Splash', 'Leap', 'River'],
  shutters: ['Shutters', 'Lockgate', 'Drawbridge'],
  frostbite: ['Frostbite', 'Icicle', 'Glacier'],
  mousetrap: ['Mousetrap', 'Vault', 'Turnstile'],
  funfair: ['Funfair', 'Festival', 'Showtime'],
  stunt: ['Stunt', 'Trickshot', 'Backflip'],
  rocket: ['Liftoff', 'Blastoff', 'Moonshot'],
  leapfrog: ['Leapfrog', 'Hurdle', 'Vaulter'],
  island: ['Island', 'Castaway', 'Lagoon'],
  hopscotch: ['Hopscotch', 'Skipper', 'Stepping Stone'],
  landslide: ['Landslide', 'Avalanche', 'Mudslide'],
  comet: ['Comet', 'Slingaround', 'Flyby'],
  summit: ['Everest', 'Lookout', 'Cliffhanger'],
  rapids: ['Rapids', 'Current', 'Undertow'],
  crossing: ['Crossing', 'Bridge', 'Causeway'],
  moguls: ['Moguls', 'Bumps', 'Foothills'],
  drawgate: ['Gatecrash', 'Checkpoint', 'Tollbooth'],
  waterslide: ['Waterslide', 'Flume', 'Chute'],
  windtunnel: ['Tailwind', 'Wind Tunnel', 'Jetstream'],
  icejump: ['Ski Jump', 'Snowdrift', 'Icebreaker'],
  chute: ['Luge', 'Bobsled', 'Slalom'],
  pass: ['Pass', 'Ravine', 'Gorge'],
  chimney: ['Chimney', 'Wishing Well', 'Rabbit Hole'],
  roundabout: ['Roundabout', 'Racetrack', 'Circuit'],
  climb: ['Climb', 'Escalator', 'Uphill'],
  moat: ['Moat', 'Castle', 'Fortress'],
  carousel: ['Carousel', 'Ice Dance', 'Pirouette'],
  lakepipe: ['Plunge', 'Submarine', 'Deep Dive'],
  guard: ['Guard', 'Sentry', 'Watchman'],
  detour: ['Detour', 'Back Road', 'Long Way'],
  kickback: ['Kickback', 'Boomerang', 'Ricochet'],
  dunes: ['Dunes', 'Desert', 'Oasis'],
  switchyard: ['Switchyard', 'Junction', 'Crossroads'],
  railway: ['Railway', 'Express Line', 'Sidetrack'],
  viaduct: ['Viaduct', 'Aqueduct', 'Skyway'],
  toboggan: ['Toboggan', 'Bobsleigh', 'Ice Slide'],
  luge: ['Luge Run', 'Snake Run', 'Twin Slides'],
  lightswitch: ['Light Switch', 'Doorbell', 'Open Sesame'],
  trigger: ['Trigger', 'Big Red Button', 'Tripwire'],
  drawbridge: ['Swing Bridge', 'Gangplank', 'Signal Box'],
  sandbar: ['Sandbar', 'Beach', 'Hot and Cold'],
  windmill: ['Windmill', 'Dutch Mill', 'Miller'],
  compass: ['Magnet', 'Compass', 'North Pole'],
  ferry: ['Ferry', 'Riverboat', 'Water Taxi'],
  snowslide: ['Snowslide', 'Whiteout', 'Black Ice'],
  signals: ['Traffic Lights', 'Twin Buttons', 'Railway Points'],
  slalom: ['Slalom', 'Downhill', 'Piste'],
  icebreaker: ['Icebreaker', 'Cold Front', 'Pack Ice'],
  gondola: ['Gondola', 'Cable Car', 'Ski Lift'],
  bobrun: ['Bob Run', 'Serpent', 'Log Flume'],
  bunker: ['Bunker', 'Sand Trap', 'Desert Island'],
  glacier: ['Glacier', 'Fjord', 'Iceberg'],
  islandhop: ['Island Hop', 'Stopover', 'Archipelago'],
  flipper: ['Flipper', 'Pinball', 'Tilt'],
  curling: ['Curling', 'Bonspiel', 'Cold Beach'],
  delta: ['Delta', 'Tideway', 'Confluence'],
  punchbowl: ['Punchbowl', 'Whirlpool', 'Amphitheatre'],
  crosswinds: ['Crosswinds', 'Zephyr', 'Weave'],
  iceisland: ['Ice Floe', 'Arctic', 'Polar Bear'],
  beachhead: ['Beachhead', 'Two Shores', 'Fire and Ice'],
  skijump: ['Super Jump', 'Aerial', 'Big Air'],
  skater: ['Skater', 'Zamboni', 'Ice Rink'],
  foothill: ['Foothill', 'Mogul Run', 'Knoll'],
  expressway: ['Expressway', 'Long Slide', 'Nonstop'],
  cannonade: ['Cannonade', 'Human Cannonball', 'Big Bang'],
  broadside: ['Broadside', 'Pirate Ship', 'Loose Cannon'],
  howitzer: ['Howitzer', 'Sandcastle Siege', 'Bombardier'],
  glissade: ['Glissade', 'Tilting Floe', 'Slippery Slope'],
  doublejump: ['Double Jump', 'Skipping Stone', 'Hop Hop'],
  duet: ['Duet', 'Pas de Deux', 'Twin Skaters'],
  patchwork: ['Patchwork', 'Chessboard', 'Quilt'],
  sandbank: ['Sandbank', 'Dune Island', 'Mirage'],
  harbor: ['Harbor', 'Tugboat', 'Lighthouse'],
  icebound: ['Icebound', 'Ski Resort', 'Penguin'],
  craters: ['Craters', 'Moonscape', 'Twin Dips'],
  trident: ['Trident', 'Three Ways', 'Crossfire'],
  sidehill: ['Sidehill', 'Leaning Tower', 'Sheep Track'],
  serpentine: ['Serpentine', 'Helter Skelter', 'Water Park'],
  coaster: ['Loop the Loop', 'Rollercoaster', 'Half Pipe'],
  crossover: ['Crossover', 'Monorail', 'Spaghetti Junction'],
  drawspan: ['Swing Bridge', 'Weathervane', 'Metronome'],
  turntable: ['Turntable', 'Merry-Go-Round', 'Clockwork'],
  trapdoors: ['Trapdoor', 'Booby Trap', 'Plank Walk'],
  trampolines: ['Trampoline', 'Lily Pads', 'Bouncy Castle'],
  wallride: ['Wall Ride', 'Skate Bowl', 'Velodrome'],
  mirage: ['Echo', 'Whispering Wall', 'Boomerang Bay'],
  megaphone: ['Megaphone', 'Echo Jump', 'Sonar'],
  amphitheatre: ['Amphitheatre', 'Opera House', 'Concert Hall'],
  radar: ['Radar', 'Observatory', 'Echo Chamber'],
  pipeline: ['Pipeline', 'Surf Break', 'Tube Ride'],
  millpond: ['Mill Pond', 'Millrace', 'Old Mill'],
  ricochet: ['Ricochet', 'Clay Pigeon', 'Fireworks'],
  crossbreeze: ['Crossbreeze', 'Zipline', 'Cable Car'],
  pogo: ['Pogo', 'Frog Pond', 'Leap of Faith'],
  flyover: ['Flyover', 'Moon Landing', 'Gravity Well'],
  toll: ['Toll Road', 'Guardhouse', 'Border Patrol'],
  toboggans: ['Snowball', 'Sled Run', 'Cool Runnings'],
  sprint: ['Dash', 'Sprint', 'Arrow', 'Keyhole', 'Express'],
}

const COMBO = ['Contraption', 'Gauntlet', 'Gizmo', 'Circus', 'Machine', 'Medley', 'Carnival', 'Clockwork']

function mirrored(h: Draft): Draft {
  const m = (p: Vec) => v(100 - p.x, p.y)
  const flip = <T extends { angle: number }>(o: T) => ({ ...o, angle: Math.PI - o.angle })
  const move = <T extends { c: Vec }>(o: T) => ({ ...o, c: m(o.c) })
  return {
    ...h,
    ...(h.bumpers && { bumpers: h.bumpers.map((o) => ({ ...o, a: m(o.a), b: m(o.b) })) }),
    ...(h.hills && { hills: h.hills.map(move) }),
    ...(h.ramps && { ramps: h.ramps.map((o) => flip(move(o))) }),
    ...(h.zones && { zones: h.zones.map((o) => flip(move(o))) }),
    ...(h.pipes && { pipes: h.pipes.map((o) => flip({ ...o, from: m(o.from), to: m(o.to) })) }),
    ...(h.doors && { doors: h.doors.map((o) => flip({ ...o, a: m(o.a), b: m(o.b) })) }),
    ...(h.sliders && { sliders: h.sliders.map((o) => ({ ...o, a: m(o.a), b: m(o.b), move: v(-o.move.x, o.move.y) })) }),
    ...(h.bridges && { bridges: h.bridges.map((o) => ({ ...flip(move(o)), ...(o.move && { move: v(-o.move.x, o.move.y) }) })) }),
    ...(h.chutes && { chutes: h.chutes.map((o) => ({ ...o, points: o.points.map(m) })) }),
    ...(h.buttons && { buttons: h.buttons.map((o) => ({ ...move(o), ...(o.to && { to: m(o.to) }) })) }),
    ...(h.gates && { gates: h.gates.map((o) => ({ ...o, a: m(o.a), b: m(o.b), move: v(-o.move.x, o.move.y) })) }),
    ...(h.mills && { mills: h.mills.map((o) => ({ ...move(o), speed: -o.speed, phase: -o.phase })) }),
    ...(h.magnets && { magnets: h.magnets.map(move) }),
    ...(h.grinds && { grinds: h.grinds.map((o) => ({ points: o.points.map(m) })) }),
    ...(h.turners && { turners: h.turners.map((o) => ({ ...flip(move(o)), ...(o.swing ? { phase: (o.phase ?? 0) + Math.PI } : { period: -o.period }) })) }),
    ...(h.curbs && { curbs: h.curbs.map((o) => ({ ...o, points: o.points.map(m) })) }),
    ...(h.traps && { traps: h.traps.map((o) => flip(move(o))) }),
    ...(h.trampolines && { trampolines: h.trampolines.map(move) }),
    ...(h.cannons && { cannons: h.cannons.map((o) => ({ ...flip(move(o)), ...(o.period && { phase: (o.phase ?? 0) + Math.PI }) })) }),
    tee: m(h.tee), cup: m(h.cup), outline: h.outline.map(m).reverse(),
    walls: h.walls.map((w) => ({ a: m(w.a), b: m(w.b), r: w.r })),
    spinners: h.spinners.map((s) => ({ ...s, c: m(s.c), speed: -s.speed, phase: Math.PI - s.phase })),
    pads: h.pads.map((p) => ({ ...p, c: m(p.c), angle: Math.PI - p.angle })),
  }
}

/** combo: mix extra gimmicks into the style. */
export function make(style: Style, seed: number, combo = false): Hole | null {
  const r = rng(seed)
  let h = RECIPES[style](r)
  if (combo) {
    if (!tidy(h)) return null
    h = addExtras(r, h)
  }
  // These come with their own two ways across.
  if (!h.grinds && !h.turners && !h.traps && !h.trampolines && !['pipeline', 'millpond', 'ricochet', 'flyover', 'toll', 'toboggans'].includes(style)) h = openUp(h, () => ({ x: between(r, 14, 86), half: between(r, 7.5, 9) }))
  if (r() < 0.5) h = mirrored(h)
  // Three or more blades come round quickly, so keep them slow enough to time.
  h = { ...h, spinners: h.spinners.map((s) => (s.arms > 2 ? { ...s, speed: Math.sign(s.speed) * Math.min(Math.abs(s.speed), 1.3) } : s)) }
  return tidy(h) ? { name: `${pick(r, FIRST)} ${pick(r, combo ? COMBO : LAST[style])}`, ...h } : null
}

const loopWalls = (h: Draft): Wall[] => h.outline.map((a, i) => ({ a, b: h.outline[(i + 1) % h.outline.length], r: 0 }))
export const apart = (p: Vec, q: Vec) => Math.hypot(p.x - q.x, p.y - q.y)
const toWall = (p: Vec, list: Wall[]) => Math.min(Infinity, ...list.map(({ a, b, r }) => {
  const ex = b.x - a.x, ey = b.y - a.y, l2 = ex * ex + ey * ey || 1
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / l2))
  return Math.hypot(p.x - a.x - ex * t, p.y - a.y - ey * t) - r
}))
/** Clear space around a point. */
const clearance = (h: Draft, p: Vec) => toWall(p, [...loopWalls(h), ...h.walls])

/** Nothing overlaps: tee and cup have room, and moving parts stay clear of them. */
export function tidy(h: Draft) {
  const loops = loopWalls(h)
  const inside = (p: Vec) => {
    let k = false
    for (const { a, b } of loops) if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) k = !k
    return k
  }
  const built = [...(h.curbs ?? []).flatMap(curbWalls), ...(h.chutes ?? []).flatMap(chuteWalls), ...(h.mills ?? []).flatMap(millWalls)]
  const gates = (h.gates ?? []).flatMap(({ a, b, r, move }: Gate) => [{ a, b, r }, { a: v(a.x + move.x, a.y + move.y), b: v(b.x + move.x, b.y + move.y), r }])
  const all = [...loops, ...h.walls, ...built, ...(h.panes ?? [])]
  // Small round things need room for a ball to pass between them.
  const spots = [
    ...(h.bumpers ?? []).map((o) => ({ c: middle(o), r: reach(o) })),
    ...(h.pipes ?? []).flatMap((o) => [{ c: o.from, r: MOUTH }, { c: o.to, r: MOUTH }]),
    ...(h.portals ?? []).flatMap((o) => [{ c: o.a, r: o.r }, { c: o.b, r: o.r }]),
    ...(h.ramps ?? []).map((o) => ({ c: o.c, r: 7 })),
    ...(h.buttons ?? []).filter((o) => !o.to).map((o) => ({ c: o.c, r: o.r })),
    ...(h.magnets ?? []).map((o) => ({ c: o.c, r: MAGNET_R + 3 })),
    ...(h.cannons ?? []).map((o) => ({ c: o.c, r: 7 })),
    ...(h.mushrooms ?? []), ...(h.prisms ?? []), ...(h.hoops ?? []).map((o) => ({ c: o.c, r: o.r + 6 })),
  ]
  const wet = (p: Vec) => (h.zones ?? []).some((z) => z.kind === 'water' && Math.abs(p.y - z.c.y) < z.h / 2 + CUP_R + 2 && Math.abs(p.x - z.c.x) < z.w / 2 + CUP_R + 2)
  if (!spots.every((o, i) => inside(o.c) && toWall(o.c, all) > o.r + 2 && apart(o.c, h.tee) > o.r + 12 && apart(o.c, h.cup) > o.r + 9
    && spots.every((q, j) => j === i || apart(o.c, q.c) > o.r + q.r + 6))) return false
  if (wet(h.tee) || wet(h.cup)) return false
  if (!(h.discs ?? []).every((o) => inside(o.c) && toWall(o.c, all) > o.r + 1 && apart(o.c, h.tee) > o.r + 8 && apart(o.c, h.cup) > o.r + CUP_R + 2 && spots.every((q) => apart(o.c, q.c) > o.r + q.r + 3)
    && (h.discs ?? []).every((q) => q === o || apart(q.c, o.c) > q.r + o.r + 3))) return false
  // Rails can cross over anything, but both ends need open ground.
  for (const { points } of h.grinds ?? []) {
    const a = points[0], b = points[points.length - 1]
    if (!points.every((p) => inside(p) && toWall(p, loops) > 4) || [a, b].some((p) => wet(p) || toWall(p, all) < CATCH + 2 || apart(p, h.cup) < 14) || apart(a, h.tee) < 13) return false
    if ((h.grinds ?? []).some((o) => o.points !== points && (apart(o.points[0], a) < 20 || apart(o.points[o.points.length - 1], b) < 14))) return false
  }
  // A wrecking ball never pins the ball against anything, and its post stands clear.
  for (const o of h.wreckers ?? []) {
    if (!inside(o.c) || toWall(o.c, all) < POST_R + 2 * BALL_R + 1 || apart(o.c, h.cup) < POST_R + CUP_R + 7 || (h.discs ?? []).some((q) => apart(o.c, q.c) < POST_R + q.r + 5) || spots.some((q) => apart(o.c, q.c) < POST_R + q.r + 6)) return false
    for (let k = 0; k < 12; k++) {
      const p = wreckerAt(o, (o.period * k) / 12)
      if (!inside(p) || toWall(p, all) < o.r + 2 * BALL_R + 0.5 || apart(p, h.tee) < o.r + 12 || apart(p, h.cup) < o.r + CUP_R + 3 || spots.some((q) => apart(p, q.c) < o.r + q.r + 5)) return false
    }
  }
  if (!(h.seesaws ?? []).every((o) => inside(o.c) && toWall(v(o.c.x, o.c.y + o.h / 2), loops) > o.w / 2 + 4 && toWall(v(o.c.x, o.c.y - o.h / 2), loops) > o.w / 2 + 4)) return false
  // A ball has to fit past a curved wall, or it can get wedged against the edge.
  if ((h.curbs ?? []).some((o) => o.points.some((p) => toWall(p, loops) < CURB_R + 2 * BALL_R + 1))) return false
  for (const o of h.turners ?? []) if (!inside(o.c) || toWall(o.c, all) < o.len + 3 || [h.tee, h.cup].some((p) => apart(p, o.c) < o.len + 11)) return false
  for (const o of h.wheels ?? []) { const big = o.r + BASKET; if (!inside(o.c) || toWall(o.c, all) < big + 2 || [h.tee, h.cup, ...spots.map((q) => q.c)].some((p) => apart(p, o.c) < big + 9)) return false }
  for (const o of h.balls ?? []) if (!inside(o.c) || toWall(o.c, all) < o.r + 1 || wet(o.c) || apart(o.c, h.tee) < o.r + 14 || apart(o.c, h.cup) < o.r + CUP_R + 2 || spots.some((q) => apart(q.c, o.c) < q.r + o.r + 6)) return false
  // Both ends of a cradle need room for the ball, and nothing else sits against it.
  for (const o of h.cradles ?? []) {
    const row = [{ a: o.a, b: o.b, r: o.r + 3 }]
    if ([o.a, o.b].some((p) => !inside(p) || toWall(p, all) < o.r + 7) || apart(o.a, h.tee) < 16 || toWall(h.cup, row) < CUP_R + 7 || spots.some((q) => toWall(q.c, row) < q.r + 6)) return false
  }
  if (!(h.trampolines ?? []).every((o) => inside(o.c) && toWall(o.c, all) > o.r + 1)) return false
  // Cannons land the ball on the course, whichever way they point.
  for (const o of h.cannons ?? []) for (const f of [-1, 0, 1]) {
    const p = lands(o, f)
    if (!inside(p) || toWall(p, loops) < 7 || (wet(p) && !h.trampolines?.some((q) => apart(q.c, p) < 2)) || toWall(p, h.walls) < 5 || toWall(lands(o, f, CANNON_RANGE[1]), loops) < 5 || !inside(lands(o, f, CANNON_RANGE[1]))) return false
  }
  if (!built.every((w) => inside(w.a) && inside(w.b)) || !gates.every((w) => inside(w.a) && inside(w.b) && toWall(h.cup, [w]) > CUP_R + 1 && toWall(h.tee, [w]) > 10)) return false
  // Slides need room for the ball at both ends, and must not touch each other or the course.
  for (const o of h.chutes ?? []) {
    const own = chuteWalls(o), others = [...loops, ...h.walls, ...(h.chutes ?? []).filter((q) => q !== o).flatMap(chuteWalls)]
    if (own.some((w) => toWall(w.a, others) < 3 || toWall(w.b, others) < 3) || [o.points[0], o.points[16]].some((p) => toWall(p, others) < o.w / 2 + 5)) return false
    if ((h.ramps ?? []).some((q) => toWall(q.c, own) < 12)) return false
  }
  return inside(h.tee) && inside(h.cup)
    && toWall(h.tee, all) > BALL_R + 4 && toWall(h.cup, all) > CUP_R + 1.5 && apart(h.tee, h.cup) > 45
    && h.spinners.every((s) => inside(s.c) && toWall(s.c, all) > s.len + s.r && [h.tee, h.cup].every((p) => apart(p, s.c) > s.len + s.r + CUP_R + 3)
      && h.spinners.every((o) => o === s || apart(o.c, s.c) > s.len + o.len + 6))
    && h.pads.every((p) => inside(p.c) && toWall(p.c, h.walls) > 12 && toWall(p.c, loops) > 7 && [h.tee, h.cup, ...h.pads.filter((o) => o !== p).map((o) => o.c)].every((q) => apart(q, p.c) > 21) && h.spinners.every((s) => apart(s.c, p.c) > s.len + 11))
    && h.walls.every((w) => [w.a, w.b].every((p) => inside(p) || (p.x > 4 && p.x < 96)))
}
