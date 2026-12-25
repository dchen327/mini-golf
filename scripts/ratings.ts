// npm run ratings: read everyone's ratings from the live site, best holes first.
import { get, list } from '@vercel/blob'
import { COURSE } from '../src/sim/course.ts'

const { blobs } = await list({ prefix: 'ratings/' })
const players = await Promise.all(blobs.map(async (b) => {
  const file = await get(b.pathname, { access: 'private', useCache: false })
  return { id: b.pathname.slice(8, 16), at: b.uploadedAt, ratings: (file?.stream ? await new Response(file.stream).json() : {}) as Record<string, number | string> }
}))
for (const p of players) console.log(`Player ${p.id}: ${Object.keys(p.ratings).length} ratings, last ${p.at.toLocaleString()}`)
const names = new Set([...COURSE.map((h) => h.name), ...players.flatMap((p) => Object.keys(p.ratings))])
const rows = [...names].map((name) => {
  const all = players.flatMap((p) => p.ratings[name] ?? [])
  const stars = all.filter((r) => typeof r === 'number')
  return { name, all, mean: stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : -1 }
}).filter((r) => r.all.length).sort((a, b) => b.mean - a.mean)
for (const r of rows) console.log(`${r.mean < 0 ? ' - ' : r.mean.toFixed(1)}  ${r.name}  (${r.all.join(', ')})`)
