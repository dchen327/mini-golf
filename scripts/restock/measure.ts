// measure.ts <folder of finds> <out.json> [seconds]: the strict checks from docs/levels.md. Keeps only levels that pass them all.
// With "one <part> <parts>" in front it does a share of them; without, it splits them over every core.
import { execFile } from 'node:child_process'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { analyze, loopTime, rateRoutes } from '../../src/sim/analyze.ts'
import { type Ball, type Hole, DEFAULT_TUNING as T, newWorld, shoot } from '../../src/sim/physics.ts'

type Route = ReturnType<typeof rateRoutes>[number]
export interface Kept { kind: string; hole: Hole; chance: number; second: number; ease: number; wait: number; share: number }
const PER = 4
/** Every list of pieces a hole can have. Fences and plain bridges are allowed to only block or only help. */
const PIECES = ['portals', 'pipes', 'grinds', 'cannons', 'ramps', 'chutes', 'trampolines', 'traps', 'seesaws', 'magnets', 'hills', 'spinners', 'wreckers', 'bumpers', 'discs', 'prisms', 'curbs', 'balls', 'hoops', 'mushrooms', 'panes', 'sliders', 'pads', 'turners', 'mills', 'zones', 'walls', 'bridges']

function inside(o: { x: number; y: number }[], x: number, y: number) {
  let k = false
  for (let i = 0, j = o.length - 1; i < o.length; j = i++) if ((o[i].y > y) !== (o[j].y > y) && x < ((o[j].x - o[i].x) * (y - o[i].y)) / (o[j].y - o[i].y) + o[i].x) k = !k
  return k
}

/** How far a spot is outside the course. 0 inside. */
function outside(o: { x: number; y: number }[], p: { x: number; y: number }) {
  if (inside(o, p.x, p.y)) return 0
  return Math.min(...o.map((b, i) => {
    const a = o.at(i - 1)!, dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
  }))
}

function measure(kind: string, h: Hole): Kept | string {
  // Bricks may end inside the border, but not come out the other side.
  if (h.panes?.some((p) => outside(h.outline, p.a) > 3 || outside(h.outline, p.b) > 3)) return 'sticks out'
  const L = loopTime(h), w = newWorld(h, T), { tee, cup } = h, times = L ? [0, 0.25, 0.5, 0.75] : [0]
  const wins = (r: Route, t = r.start + L, power = r.best.power, world = w) => shoot(world, tee, r.best.angle, power, t).sunk
  const routes = rateRoutes(h, T, analyze(h, T, L ? 4 : 1, { angles: 720, powers: 32 }).ways, 14).filter((r) => r.bounces <= 3 && r.chance > 0.55)
  // Ways that go through different places.
  const Y = [128, 116, 104, 92, 80, 68, 56], ways: { r: Route; at: number[] }[] = []
  let flag = false
  for (const r of routes) {
    const at = Y.map(() => NaN); let off = 0
    shoot(w, tee, r.best.angle, r.best.power, r.start + L, (b: Ball) => {
      Y.forEach((y, i) => { if (Number.isNaN(at[i]) && b.y < y) at[i] = b.x })
      if (b.y < tee.y && b.y > cup.y) off = Math.max(off, Math.abs(b.x - tee.x - ((cup.x - tee.x) * (tee.y - b.y)) / (tee.y - cup.y)))
    })
    if (ways.every((q) => q.at.some((x, i) => Math.abs(x - at[i]) > 12))) { ways.push({ r, at }); flag ||= off < 8 }
  }
  if (!ways.length) return 'no way'
  if (flag) return 'aiming at the flag'
  const top = ways.slice(0, 3).map((x) => x.r), [first] = top
  if (first.chance < 0.76) return 'hard'
  if (first.bounces > 2) return 'bounces'
  if (kind.endsWith('!') && ways.length < 2 && first.chance < 0.9) return 'one hard way'
  const ease = Math.max(...top.map((r) => { let n = 0; for (let p = 0.2; p <= 1.001; p += 0.04) if (wins(r, undefined, Math.min(1, p))) n++; return n / 21 }))
  if (ease > 0.42) return 'any power'
  if (top.some((r) => [0.96, 1].every((p) => wins(r, undefined, p)))) return 'full power'
  // Timing: open for long enough, soon after the start, and again before long.
  let wait = 0
  if (L) {
    let s = ''
    for (let t = 0; t < L; t += L / 80) s += wins(first, t) ? '#' : '.'
    const d = s + s, second = 80 / L, runs = (c: string) => Math.max(0, ...d.split(c === '#' ? '.' : '#').map((x) => Math.min(80, x.length)))
    wait = runs('.') / second
    if (runs('#') / second < 0.6) return 'opens too briefly'
    if (wait > 2.25) return 'long wait'
    const from = d.slice(Math.ceil(second)), at = from.search(new RegExp(`#{${Math.max(1, Math.round(second / 2))}}`))
    if (at < 0 || at / second > 2.2) return 'opens late'
  }
  // Every piece has to change something. A fence or plain bridge may just block the flag.
  const lists = h as unknown as Record<string, { kind?: string; skip?: unknown; a?: { x: number }; b?: { x: number } }[] | undefined>
  for (const key of PIECES) for (const one of lists[key] ?? []) {
    if (key === 'zones' && (one.kind === 'water' || one.skip)) continue
    if (key === 'walls' && one.a && one.b && (Math.min(one.a.x, one.b.x) < 8 || Math.max(one.a.x, one.b.x) > 92)) continue
    const less = newWorld({ ...h, [key]: lists[key]!.filter((x) => x !== one) }, T)
    if (!top.every((r) => times.every((q) => wins(r, r.start + L + L * q) === wins(r, r.start + L + L * q, undefined, less)))) continue
    if (key !== 'walls') return `idle ${key}`
    const f = Math.atan2(cup.y - tee.y, cup.x - tee.x); let was = 0, now = 0
    for (const off of [-0.03, 0, 0.03]) for (let p = 0.25; p <= 1; p += 0.05) for (const q of times) { if (shoot(w, tee, f + off, p, L * q).sunk) was++; if (shoot(less, tee, f + off, p, L * q).sunk) now++ }
    if (now < was + 3) return 'idle walls'
  }
  // Shots all over the place. Aim, power and time move by unrelated steps, so they cover every mix.
  let won = 0, slow = 0
  for (let i = 0; i < 6000; i++) {
    const s = shoot(w, tee, i * 2.399963, 0.2 + 0.8 * ((i * 0.7548777) % 1), L * ((i * 0.5698403) % 1))
    if (s.sunk) won++
    if (s.time > 7) slow++
    if (!inside(h.outline, s.ball.x, s.ball.y)) return 'ball got out'
  }
  const share = won / 60
  if (share < 0.4) return 'rarely wins'
  if (share > 3.2) return 'wins too often'
  if (slow > 12) return 'rolls for too long'
  return { kind, hole: h, chance: first.chance, second: ways[1]?.r.chance ?? 0, ease, wait, share }
}

const args = process.argv.slice(2), one = args[0] === 'one', [part, parts] = one ? args.slice(1, 3).map(Number) : [0, 1], [folder, out, seconds = '900'] = one ? args.slice(3) : args
if (one) {
  const all = (readdirSync(folder, { recursive: true }) as string[]).filter((f) => f.endsWith('.json')).sort().flatMap((f) => {
    const j = JSON.parse(readFileSync(`${folder}/${f}`, 'utf8')) as { kind: string; best: { hole: Hole }[] }, kind = j.kind + (f.includes('!') && !j.kind.endsWith('!') ? '!' : '')
    return j.best.slice(0, PER).map((c) => ({ kind, hole: c.hole }))
  })
  const until = Date.now() + +seconds * 1000, kept: Kept[] = [], why: Record<string, number> = {}
  all.forEach((c, i) => {
    if (i % parts !== part) return
    const r = Date.now() > until ? 'no time' : measure(c.kind, c.hole)
    if (typeof r === 'string') why[r] = (why[r] ?? 0) + 1
    else kept.push(r)
  })
  console.log(JSON.stringify({ kept, why }))
} else {
  const cores = Math.min(10, availableParallelism()), total: Record<string, number> = {}
  const texts = await Promise.all(Array.from({ length: cores }, (_, k) => new Promise<string>((ok, fail) => execFile(process.execPath, [...process.execArgv, import.meta.filename, 'one', `${k}`, `${cores}`, folder, out, seconds], { maxBuffer: 1e9 }, (e, text) => (e ? fail(e) : ok(text))))))
  const kept = texts.flatMap((text) => { const r = JSON.parse(text) as { kept: Kept[]; why: Record<string, number> }; for (const [k, n] of Object.entries(r.why)) total[k] = (total[k] ?? 0) + n; return r.kept })
  writeFileSync(out, JSON.stringify(kept))
  console.log(kept.length, 'levels pass. Left out:', JSON.stringify(total))
}
