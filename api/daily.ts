// The daily race's leaderboard. One small private file for each player and day. Only a player's first run counts.
import { createHash } from 'node:crypto'
import { get, list, put } from '@vercel/blob'

const LEVELS = 5, MOST = 200, DAY = 24 * 60 * 60 * 1000
interface Run { name: string; splits: number[] }

/** Any day it could be somewhere in the world right now. */
const open = (day: unknown): day is string => typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day) && Math.abs(Date.parse(day) + DAY / 2 - Date.now()) <= DAY * 1.6
/** Tells players apart without giving away their ids, which would let others change their name. */
const tag = (player: string) => createHash('sha256').update(player).digest('hex').slice(0, 12)
const path = (day: string, player: string) => `daily/${day}/${player}.json`

async function read(pathname: string): Promise<Run | null> {
  try {
    const file = await get(pathname, { access: 'private', useCache: false })
    return file?.stream ? (JSON.parse(await new Response(file.stream).text()) as Run) : null
  } catch { return null }
}
async function board(day: string) {
  const { blobs } = await list({ prefix: `daily/${day}/`, limit: MOST })
  const runs = await Promise.all(blobs.map(async (b) => {
    const run = await read(b.pathname)
    return run && { id: tag(b.pathname.split('/')[2].replace('.json', '')), ...run }
  }))
  return runs.filter((r) => r !== null)
}

export async function GET(request: Request) {
  const day = new URL(request.url).searchParams.get('day')
  if (!open(day)) return new Response(null, { status: 400 })
  return Response.json({ runs: await board(day) }, { headers: { 'cache-control': 'public, max-age=0, s-maxage=5' } })
}

/** Add a run, or change the name on the one already there. Answers with the whole board. */
export async function POST(request: Request) {
  const text = await request.text()
  if (text.length > 500) return new Response(null, { status: 413 })
  let body: { player?: unknown; day?: unknown; name?: unknown; splits?: unknown }
  try { body = JSON.parse(text) } catch { return new Response(null, { status: 400 }) }
  const { player, day, name, splits } = body ?? {}
  if (typeof player !== 'string' || !/^[0-9a-f-]{36}$/.test(player) || !open(day)) return new Response(null, { status: 400 })
  if (typeof name !== 'string' || !/^[\p{L}\p{N}\p{M} .'_-]{1,14}$/u.test(name) || !name.trim()) return new Response(null, { status: 400 })
  // Tenths of a second for each level, from half a second to three days.
  if (!Array.isArray(splits) || splits.length !== LEVELS || !splits.every((s) => Number.isInteger(s) && s >= 5 && s <= 3_000_000)) return new Response(null, { status: 400 })
  const at = path(day, player), before = await read(at), run: Run = { name: name.trim(), splits: before?.splits ?? splits }
  await put(at, JSON.stringify(run), { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json' })
  const others = (await board(day)).filter((r) => r.id !== tag(player))
  return Response.json({ runs: [...others, { id: tag(player), ...run }] })
}
