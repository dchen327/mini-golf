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

const BEFORE = 'mini-golf-before'
/** What was already played when the game was opened. Levels beaten since then stay in New until next time, so they can be replayed. */
let begun = false
const before = new Set<string>((() => {
  try {
    // Left by an update, which reloads the page in the middle of a session.
    const kept = sessionStorage.getItem(BEFORE)
    sessionStorage.removeItem(BEFORE)
    if (kept) {
      const names = JSON.parse(kept) as string[]
      begun = true
      return names
    }
  } catch { /* Start afresh. */ }
  return []
})())
/** Is it still in New? */
export function isNew(hole: number, ratings: Ratings) {
  if (!begun) {
    begun = true
    for (const i of FRESH) if (isPlayed(i, ratings)) before.add(COURSE[i].name)
  }
  return !(before.has(COURSE[hole].name) && isPlayed(hole, ratings))
}
/** Carry the session over a reload. */
export function keepSession() { try { sessionStorage.setItem(BEFORE, JSON.stringify([...before])) } catch { /* They just move to Played sooner. */ } }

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
