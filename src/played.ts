// Which levels this player has beaten, and how fast. Kept in this browser by
// name, so it survives new levels being added.
import { COURSE, FRESH } from './sim/course.ts'
import type { Ratings } from './ratings.ts'

const KEY = 'mini-golf-best', SENT = 'mini-golf-played-sent', PLAYER = 'mini-golf-ratings-player'
const times: Record<string, number> = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } })()

/** Best time for every hole in COURSE, in tenths of a second. 0 if not beaten yet. */
export const bestTimes = () => COURSE.map((h) => times[h.name] ?? 0)
export function saveTime(name: string, tenths: number) {
  times[name] = tenths
  try { localStorage.setItem(KEY, JSON.stringify(times)) } catch { /* Private browsing: it lasts until the page closes. */ }
}

/** Drop the time for a hole that has changed, so it counts as new again. */
export function forget(name: string) {
  if (!times[name]) return
  delete times[name]
  try { localStorage.setItem(KEY, JSON.stringify(times)) } catch { /* As above. */ }
}

/** Beaten, or given stars: either way this player is done with it. */
export const isPlayed = (hole: number, ratings: Ratings) => { const { name } = COURSE[hole]; return !!times[name] || !!ratings[name] }

/** Tell the site how many of the new levels are used up, so more get made before they run out. Just a number. */
export async function sendPlayed(ratings: Ratings) {
  if (!import.meta.env.PROD) return
  const played = String(FRESH.filter((i) => isPlayed(i, ratings)).length)
  try {
    if (played === (localStorage.getItem(SENT) ?? '0')) return
    let player = localStorage.getItem(PLAYER)
    if (!player) localStorage.setItem(PLAYER, (player = crypto.randomUUID()))
    const reply = await fetch('/api/played', { method: 'POST', body: `{"player":"${player}","played":${played}}`, keepalive: true })
    if (reply.ok) localStorage.setItem(SENT, played)
  } catch { /* Offline: next time. */ }
}
