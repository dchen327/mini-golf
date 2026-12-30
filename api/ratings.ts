// Saves one player's hole ratings. Each player is a random id with one small private file.
// Nothing here reads ratings back: use `npm run ratings` for that.
import { put } from '@vercel/blob'

const RATINGS: unknown[] = [1, 2, 3, 4, 5, 'like', 'dislike']

export async function POST(request: Request) {
  const text = await request.text()
  if (text.length > 100_000) return new Response(null, { status: 413 })
  let body: { player?: unknown; ratings?: unknown; site?: unknown }
  try { body = JSON.parse(text) } catch { return new Response(null, { status: 400 }) }
  const { player, ratings, site } = body ?? {}
  if (typeof player !== 'string' || !/^[0-9a-f-]{36}$/.test(player) || typeof ratings !== 'object' || !ratings) return new Response(null, { status: 400 })
  const entries = Object.entries(ratings)
  if (entries.length > 3000 || !entries.every(([name, r]) => /^[A-Za-z0-9 '&.!-]{1,40}$/.test(name) && RATINGS.includes(r))) return new Response(null, { status: 400 })
  // Anyone can play the public site, so its ratings are kept apart from those made in god mode.
  await put(`ratings/${site === 'public' ? 'public-' : ''}${player}.json`, JSON.stringify(Object.fromEntries(entries)), {
    access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json',
  })
  return new Response(null, { status: 204 })
}
