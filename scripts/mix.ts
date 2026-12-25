// npm run mix -- "Rated Hole" ... --first "Prototype" ...: shuffle New so holes with the same obstacle are far apart.
// Names given go last, for ones already rated. Names after --first stay at the front in that order, for new things to try first.
import { readFileSync, writeFileSync } from 'node:fs'
import { COURSE } from '../src/sim/course.ts'

const file = new URL('../src/sim/fresh.json', import.meta.url)
const names = JSON.parse(readFileSync(file, 'utf8')) as string[]
const args = process.argv.slice(2), cut = args.indexOf('--first'), first = cut < 0 ? [] : args.slice(cut + 1), last = cut < 0 ? args : args.slice(0, cut), list = names.filter((n) => !last.includes(n) && !first.includes(n))
const PLAIN = ['name', 'tee', 'cup', 'outline', 'walls', 'zones']
const parts = new Map(list.map((name) => {
  const hole = COURSE.find((h) => h.name === name)!
  const kinds = Object.entries(hole).filter(([k, v]) => !PLAIN.includes(k) && Array.isArray(v) && v.length).map(([k]) => k)
  if (hole.panes?.some((p) => p.brick)) kinds.push('bricks')
  return [name, new Set([...kinds, ...(hole.zones ?? []).map((z) => (z.skip ? 'skip' : z.kind))])]
}))
const count = new Map<string, number>()
for (const set of parts.values()) for (const k of set) count.set(k, (count.get(k) ?? 0) + 1)
/** How alike two holes are. Sharing a rare obstacle counts for more than sharing water. */
const alike = (a: string, b: string) => [...parts.get(a)!].reduce((sum, k) => sum + (parts.get(b)!.has(k) ? Math.log(list.length / count.get(k)!) : 0), 0)
const like = list.map((a) => list.map((b) => alike(a, b)))

const REACH = 6
const order = list.map((_, i) => i)
for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
const near = () => {
  let sum = 0
  for (let i = 0; i < order.length; i++) for (let d = 1; d <= REACH && i + d < order.length; d++) sum += like[order[i]][order[i + d]] / d ** 2
  return sum
}
let best = near()
for (let n = 0; n < 60000; n++) {
  const i = Math.floor(Math.random() * order.length), j = Math.floor(Math.random() * order.length)
  ;[order[i], order[j]] = [order[j], order[i]]
  const now = near()
  if (now <= best) best = now
  else [order[i], order[j]] = [order[j], order[i]]
}
const mixed = [...first, ...order.map((i) => list[i]), ...names.filter((n) => last.includes(n))]
writeFileSync(file, JSON.stringify(mixed, null, 2) + '\n')
mixed.slice(0, 25).forEach((n, i) => console.log(i + 1, n, '|', [...(parts.get(n) ?? [])].join(' ')))
for (const [k, c] of [...count].sort((a, b) => a[1] - b[1])) {
  const at = mixed.flatMap((n, i) => (parts.get(n)?.has(k) ? [i] : []))
  if (c > 1) console.log(k, c, 'closest', Math.min(...at.slice(1).map((x, i) => x - at[i])))
}
