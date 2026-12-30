// How many of the new levels each player has used up. GET gives the highest
// number, which the "Restock" job on GitHub reads to decide when to make more.
import { get, list, put } from '@vercel/blob'

const RECENT = 14 * 24 * 60 * 60 * 1000

export async function GET() {
  const { blobs } = await list({ prefix: 'played/' })
  const recent = blobs.filter((b) => Date.now() - b.uploadedAt.getTime() < RECENT).sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime()).slice(0, 30)
  const all = await Promise.all(recent.map(async (b) => {
    const file = await get(b.pathname, { access: 'private', useCache: false })
    return file?.stream ? Number(await new Response(file.stream).text()) || 0 : 0
  }))
  return Response.json({ most: Math.max(0, ...all) }, { headers: { 'cache-control': 'public, max-age=0, s-maxage=600' } })
}

export async function POST(request: Request) {
  const text = await request.text()
  if (text.length > 200) return new Response(null, { status: 413 })
  let body: { player?: unknown; played?: unknown }
  try { body = JSON.parse(text) } catch { return new Response(null, { status: 400 }) }
  const { player, played } = body ?? {}
  if (typeof player !== 'string' || !/^[0-9a-f-]{36}$/.test(player) || !Number.isInteger(played) || (played as number) < 0 || (played as number) > 5000) return new Response(null, { status: 400 })
  await put(`played/${player}.json`, String(played), { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json' })
  return new Response(null, { status: 204 })
}
