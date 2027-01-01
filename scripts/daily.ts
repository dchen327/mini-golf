// npm run daily: plan more days for the daily race, in src/sim/daily.json. Days already planned never change, so
// everyone has the same five levels whatever version they're on. Uses favorites that haven't had a day yet.
import { readFileSync, writeFileSync } from 'node:fs'
import { COURSE } from '../src/sim/course.ts'
import type { Hole } from '../src/sim/physics.ts'
import { type ShotFile, unpack } from '../src/sim/shots.ts'

const at = (path: string) => new URL(path, import.meta.url), read = (path: string) => JSON.parse(readFileSync(at(path), 'utf8'))
const file = '../src/sim/daily.json', days = read(file) as string[][], stars = read('../ratings.json') as Record<string, unknown>, shots = read('../src/sim/shots.json') as ShotFile
const used = new Set(days.flat()), LEVELS = 5
/** Harder when fewer shots go in, and when even the best one often misses. */
function hard(h: Hole) {
  const m = unpack(shots.holes[h.name]), share = m.wins.reduce((a, b) => a + b, 0) / m.phases / m.wins.length
  return -Math.log(share) - 2 * Math.max(...m.routes.map((r) => r.chance))
}
const PLAIN = ['name', 'tee', 'cup', 'outline', 'walls', 'zones']
const kinds = (h: Hole) => [...Object.entries(h).filter(([k, v]) => !PLAIN.includes(k) && Array.isArray(v) && v.length).map(([k]) => k), ...(h.zones ?? []).filter((z) => z.kind !== 'water').map((z) => z.kind as string)]
// Luck has no place in a race.
const left = COURSE.filter((h) => (stars[h.name] === 'like' || Number(stars[h.name]) >= 4) && !used.has(h.name) && !h.pegs && shots.holes[h.name].routes.length)
  .map((h) => ({ name: h.name, kinds: kinds(h), hard: hard(h) })).sort((a, b) => a.hard - b.hard)
const count = Math.floor(left.length / LEVELS)
// One from each fifth of the list, easiest first. Then swap days around until levels on the same day have little in common.
const tiers = Array.from({ length: LEVELS }, (_, t) => left.slice(t * count, (t + 1) * count).map((x) => ({ x, r: Math.random() })).sort((a, b) => a.r - b.r).map(({ x }) => x))
const alike = (d: number) => tiers.reduce((sum, a, i) => sum + tiers.slice(i + 1).reduce((s, b) => s + a[d].kinds.filter((k) => b[d].kinds.includes(k)).length, 0), 0)
for (let n = 0; n < 200_000 && count > 1; n++) {
  const t = tiers[Math.floor(Math.random() * LEVELS)], i = Math.floor(Math.random() * count), j = Math.floor(Math.random() * count), before = alike(i) + alike(j)
  ;[t[i], t[j]] = [t[j], t[i]]
  if (alike(i) + alike(j) > before) [t[i], t[j]] = [t[j], t[i]]
}
for (let d = 0; d < count; d++) days.push(tiers.map((t) => t[d].name))
writeFileSync(at(file), `[\n${days.map((d) => JSON.stringify(d)).join(',\n')}\n]\n`)
console.log(`${count} days added, ${days.length} in all. Shared obstacles per day: ${(Array.from({ length: count }, (_, d) => alike(d)).reduce((a, b) => a + b, 0) / Math.max(1, count)).toFixed(2)}`)
