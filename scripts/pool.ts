// npm run pool -- <kind> <seconds> <seed>: search for pool table holes, with
// several balls to bounce off or steer around, and print the best as JSON.
import { analyze, rateRoutes, sketch, type Route } from '../src/sim/analyze.ts'
import { type Hole, type Loose, type Vec, DEFAULT_TUNING as T, USED as U, newWorld, shoot } from '../src/sim/physics.ts'
import { type Draft, type Rng, between, blank, fence, pick, rng, room, tidy, v } from '../src/sim/recipes.ts'

/** Bigger than a lone 8 ball: glancing off a small one makes any slip in aim much worse. */
const R = 5, apart = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y)
interface Table { balls: Vec[]; walls?: Draft['walls']; cup?: Vec; low?: number }
/** Rows of 1, 2, 3... with the point towards the tee, just not touching. */
const triangle = (c: Vec, rows: number) => Array.from({ length: rows }, (_, i) => Array.from({ length: i + 1 }, (_, k) => v(c.x + (k - i / 2) * 10.3, c.y - i * 9))).flat()
const KINDS: Record<string, (r: Rng) => Table> = {
  scatter: (r) => {
    const balls: Vec[] = [], n = pick(r, [4, 5, 5, 6, 7])
    for (let i = 0; i < 200 && balls.length < n; i++) { const c = v(between(r, 14, 86), balls.length < 2 ? between(r, 92, 120) : between(r, 34, 118)); if (balls.every((b) => apart(b, c) > 17)) balls.push(c) }
    return { balls }
  },
  carom: (r) => {
    const a = v(between(r, 24, 76), between(r, 88, 120)), s = pick(r, [-1, 1]), b = v(a.x + s * between(r, 14, 40), a.y - between(r, -8, 34)), c = v(a.x - s * between(r, 12, 36), a.y - between(r, 6, 46))
    return { balls: [a, b, c] }
  },
  rack: (r) => ({ balls: triangle(v(between(r, 34, 66), between(r, 96, 122)), pick(r, [2, 2, 3])) }),
  guard: (r) => {
    // A ring round the hole with one or two balls left out.
    const cup = v(between(r, 26, 74), between(r, 34, 66)), n = 7, far = between(r, 14.5, 18), turn = between(r, 0, 7), gone = pick(r, [[0], [0, 3], [0, 2], [0, 4]])
    return { cup, balls: Array.from({ length: n }, (_, i) => i).filter((i) => !gone.includes(i)).map((i) => v(cup.x + Math.cos(turn + (i / n) * Math.PI * 2) * far, cup.y + Math.sin(turn + (i / n) * Math.PI * 2) * far)) }
  },
  door: (r) => {
    // Balls stand in the only way through a fence, with more behind them.
    const y = between(r, 92, 116), x = between(r, 28, 72), n = pick(r, [2, 3, 3]), gap = between(r, 11, 14)
    const row = Array.from({ length: n }, (_, i) => v(x + (i - (n - 1) / 2) * gap, y)), far = Array.from({ length: pick(r, [1, 2]) }, () => v(between(r, 16, 84), y - between(r, 16, 50)))
    return { balls: [...row, ...far], walls: fence(y, [{ x, half: ((n - 1) * gap) / 2 + R + 4 }]), low: y - 14 }
  },
}
const LEVELS = [128, 116, 104, 92, 80, 68, 56]
/** Follow one shot: where it goes, and which balls it touches. */
function follow(hole: Hole, r: { best: { angle: number; power: number } }) {
  const at = LEVELS.map(() => NaN), hits: number[] = [], near = new Set<number>()
  let off = 0, kicked = false, still = false
  shoot(newWorld(hole, T), hole.tee, r.best.angle, r.best.power, 0, (b) => {
    LEVELS.forEach((y, i) => { if (Number.isNaN(at[i]) && b.y < y) at[i] = b.x })
    if (b.y < hole.tee.y && b.y > hole.cup.y) off = Math.max(off, Math.abs(b.x - hole.tee.x - ((hole.cup.x - hole.tee.x) * (hole.tee.y - b.y)) / (hole.tee.y - hole.cup.y)))
    const slow = Math.hypot(b.vx, b.vy) < 1
    if (still && !slow) kicked = true
    still = slow
    b.loose.forEach((o, i) => { const d = apart(b, o) - b.r - o.r; if (d < 4.5) near.add(i); if (d < 0.02 && hits[hits.length - 1] !== i) hits.push(i) })
  })
  return { at, off, hits, near, kicked }
}
/** Does shooting at the flag, or a hair beside it, go in? */
function open(hole: Hole) {
  const w = newWorld(hole, T), flag = Math.atan2(hole.cup.y - hole.tee.y, hole.cup.x - hole.tee.x)
  return [-0.03, -0.015, 0, 0.015, 0.03].some((off) => { let n = 0; for (let p = 0.24; p <= 1; p += 0.04) if (shoot(w, hole.tee, flag + off, p).sunk) n++; return n > 1 })
}
/** A coarse sweep for shots that go in without coming near any ball, or for too many that win at all. */
function loose(hole: Hole) {
  const w = newWorld(hole, T)
  let free = 0
  for (let i = 0; i < 240; i++) for (const p of [0.45, 0.6, 0.75, 0.9]) {
    let near = false
    if (shoot(w, hole.tee, (i / 120) * Math.PI, p, 0, (b) => { if (!near) near = b.loose.some((o) => apart(b, o) - b.r - o.r < 4.5) }).sunk && !near && ++free > 2) return true
  }
  return false
}
type Found = { hole: Hole; note: string; score: number; special: number; plain: number }
function judge(hole: Hole, fine: boolean): Omit<Found, 'hole'> | string {
  const w = newWorld(hole, T)
  if (open(hole)) return 'aim at the flag'
  const routes = rateRoutes(hole, T, (fine ? analyze(hole, T, 1) : sketch(hole, T, 1, { angles: 360, powers: 25 })).ways, 14)
  if (routes.some((r) => !r.bounces && r.chance > 0.45)) return 'straight'
  const good = routes.filter((r) => r.bounces <= 4 && r.chance >= 0.52)
  if (good.length < 2) return 'few ways'
  if (!good.some((r) => r.used & U.knock && r.chance >= 0.6)) return 'no ball needed'
  const seen = new Map(good.map((r) => [r, follow(hole, r)]))
  // Steering past the balls is a good way in too, as long as it's a squeeze.
  if (good.some((r) => !(r.used & U.knock) && r.chance > (seen.get(r)!.near.size ? 0.93 : 0.6))) return 'way round'
  if ([...seen.values()].some((s) => s.off < 8)) return 'aim at the flag'
  const kinds: Route[] = []
  for (const r of good) if (kinds.every((q) => seen.get(q)!.at.some((x, i) => Math.abs(x - seen.get(r)!.at[i]) > 10))) kinds.push(r)
  if (kinds.length < 2) return 'same shot'
  if (!kinds.slice(0, 4).some((r) => r.used & U.knock)) return 'no ball needed'
  // A ball counts if a good shot hits it or only just misses it, or if it stands in the way of the flag.
  const lx = hole.cup.x - hole.tee.x, ly = hole.cup.y - hole.tee.y, l = Math.hypot(lx, ly), counts = new Set(kinds.flatMap((r) => [...seen.get(r)!.near]))
  hole.balls!.forEach((o, i) => { if (Math.abs((o.c.x - hole.tee.x) * ly - (o.c.y - hole.tee.y) * lx) / l < R + 4) counts.add(i) })
  if (counts.size < hole.balls!.length * 0.7) return 'spare balls'
  let ease = 0
  for (const r of kinds.slice(0, 4)) {
    let sunk = 0
    for (let p = 0.2; p <= 1; p += 0.04) if (shoot(w, hole.tee, r.best.angle, p).sunk) sunk++
    ease = Math.max(ease, sunk / 21)
    if ([0.96, 1].every((p) => shoot(w, hole.tee, r.best.angle, p).sunk)) return 'full power'
  }
  if (ease > 0.42) return 'any power'
  const most = Math.max(...kinds.map((r) => new Set(seen.get(r)!.hits).size)), kicked = kinds.some((r) => seen.get(r)!.kicked)
  return { score: kinds[0].chance + Math.min(4, kinds.length) * 0.2 + most * 0.4 + (kicked ? 0.6 : 0), special: kinds[0].chance, plain: kinds.length,
    note: `${kinds.slice(0, 4).map((r) => `${Math.round(r.chance * 100)}/${r.bounces}b/${new Set(seen.get(r)!.hits).size}h${seen.get(r)!.kicked ? 'K' : ''}`).join(' ')} e${Math.round(ease * 100)}` }
}

const [kind = 'scatter', seconds = '40', start = '1'] = process.argv.slice(2), until = Date.now() + +seconds * 1000
const found: Found[] = [], why: Record<string, number> = {}, miss = (k: string) => { why[k] = (why[k] ?? 0) + 1 }
let drawn = 0
for (let seed = +start * 1_000_000; Date.now() < until && found.length < 12; seed++) {
  const r = rng(seed), table = KINDS[kind](r), tee = v(between(r, 30, 70), 149), mid = Math.floor(table.balls.length / 2)
  const numbers = [1, 2, 3, 4, 5, 6, 7].sort(() => r() - 0.5)
  const balls: Loose[] = table.balls.map((c, i) => ({ c, r: R, weight: 1, ...(i !== mid && { n: numbers[i < mid ? i : i - 1] }) }))
  const h: Draft = { ...blank, tee, cup: table.cup ?? v(-99, -99), outline: room(r), walls: table.walls ?? [], balls }
  drawn++
  if (balls.some((o) => o.c.x < 13 || o.c.x > 87 || o.c.y < 24 || o.c.y > 128)) { miss('off the table'); continue }
  if (!tidy({ ...h, cup: table.cup ?? v(50, 30) }) && (table.cup || !tidy({ ...h, cup: v(30, 60) }))) { miss('untidy'); continue }
  // Without a fixed hole, put it where a shot off a ball slows down.
  const world = newWorld({ ...h, name: '' }, T), low = table.low ?? 88
  let best: { hole: Hole; chance: number } | null = null
  for (let k = 0; k < (table.cup ? 1 : 150); k++) {
    let cup = table.cup, power = 0.6
    if (!cup) {
      const goal = pick(r, balls).c, a = Math.atan2(goal.y - tee.y, goal.x - tee.x) + between(r, -0.12, 0.12), slow = between(r, 45, 120)
      shoot(world, tee, a, (power = between(r, 0.4, 0.85)), 0, (b) => { if (!cup && b.used & U.knock && b.y < low && b.bounces <= 4 && Math.hypot(b.vx, b.vy) < slow) cup = v(b.x, b.y) })
      if (!cup || cup.y < 20 || cup.x < 13 || cup.x > 87 || balls.some((o) => apart(o.c, cup!) < 11) || !tidy({ ...h, cup })) continue
      const hole = { ...h, name: '', cup }
      // Quick looks first: is the line to the flag clear, and does nearly the same shot still go in?
      const fx = cup.x - tee.x, fy = cup.y - tee.y, fl = Math.hypot(fx, fy)
      if (!hole.walls.length && balls.every((o) => Math.abs((o.c.x - tee.x) * fy - (o.c.y - tee.y) * fx) / fl > R + 1)) continue
      const near = newWorld(hole, T)
      if ([[-0.012, 0], [0.012, 0], [-0.006, 0.02], [0.006, -0.02], [0, 0.03], [0, -0.03]].filter(([x, y]) => shoot(near, tee, a + x, power + y).sunk).length < 4 || open(hole) || loose(hole)) continue
      const aim = rateRoutes(hole, T, [{ cells: 9, angle: 0, power: 0, bounces: 0, best: { angle: a, power }, odds: 1 }], 1)[0]
      if (aim.chance > 0.6 && (!best || aim.chance > best.chance)) best = { hole, chance: aim.chance }
    } else best = { hole: { ...h, name: '', cup }, chance: 1 }
  }
  if (!best) { miss('no spot'); continue }
  if (table.cup && (open(best.hole) || loose(best.hole))) { miss('aim at the flag'); continue }
  let verdict = judge(best.hole, false)
  if (typeof verdict !== 'string') verdict = judge(best.hole, true)
  if (typeof verdict === 'string') { miss(verdict); continue }
  found.push({ hole: best.hole, ...verdict })
}
found.sort((a, b) => b.score - a.score)
console.log(JSON.stringify({ kind: `pool-${kind}`, drawn, why, passed: found.length, best: found }))
