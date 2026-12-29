// npm run ratings: read everyone's ratings, best holes first. Ones from the public site, where friends play too, come after "public".
import { get, list } from '@vercel/blob'
import { COURSE } from '../src/sim/course.ts'

const { blobs } = await list({ prefix: 'ratings/' })
const players = await Promise.all(blobs.map(async (b) => {
  const file = await get(b.pathname, { access: 'private', useCache: false })
  const name = b.pathname.slice(8), open = name.startsWith('public-')
  return { open, id: open ? name.slice(0, 15) : name.slice(0, 8), at: b.uploadedAt, ratings: (file?.stream ? await new Response(file.stream).json() : {}) as Record<string, number | string> }
}))
for (const p of players) console.log(`Player ${p.id}: ${Object.keys(p.ratings).length} ratings, last ${p.at.toLocaleString()}`)
const names = new Set([...COURSE.map((h) => h.name), ...players.flatMap((p) => Object.keys(p.ratings))])
const rows = [...names].map((name) => {
  const from = (open: boolean) => players.flatMap((p) => (p.open === open ? p.ratings[name] ?? [] : []))
  const mine = from(false), open = from(true), all = [...mine, ...open]
  const stars = all.filter((r) => typeof r === 'number')
  return { name, all, mine, open, mean: stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : -1 }
}).filter((r) => r.all.length).sort((a, b) => b.mean - a.mean)
for (const r of rows) console.log(`${r.mean < 0 ? ' - ' : r.mean.toFixed(1)}  ${r.name}  (${[r.mine.join(', '), r.open.length ? `public ${r.open.join(', ')}` : ''].filter(Boolean).join(', ')})`)
