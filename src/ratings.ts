import kept from '../ratings.json'
import { forget } from './played.ts'

/** Stars, or a thumb from before there were stars. */
export type Rating = 1 | 2 | 3 | 4 | 5 | 'like' | 'dislike'
export type Ratings = Record<string, Rating>
const KEY = 'mini-golf-ratings', SENT = `${KEY}-sent`, PLAYER = `${KEY}-player`

/** The public site has the favorites and the new holes, and takes ratings only for the new ones. Any other address is the full game; add ?public to see the public one. */
export const PUBLIC = location.hostname === 'mini-golf-zen.vercel.app' || new URLSearchParams(location.search).has('public')

/** Holes changed in any way since they were rated, even just their looks, so they need a fresh opinion. Raise the number after another rework. */
const REWORKED: Record<string, number> = { 'Dizzy Comet': 1, 'Golden River': 1, 'Bouncy Backflip': 1, 'Dizzy Mudslide': 1, 'Quiet Lookout': 1, 'Dizzy Gorge': 2, 'Swift Bumpers': 3, 'Golden Watchman': 1, 'Sly Mogul Run': 1, 'Tipsy Big Bang': 3, 'Swift Bombardier': 2, 'Sneaky Weathervane': 1, 'Sleepy Lily Pads': 1, 'Sleepy Skate Bowl': 1, 'Dizzy Clockwork': 1, 'Wild Echo Chamber': 1, 'Dizzy Icebound': 1, 'Brave Loop the Loop': 1, 'Crooked Plank Walk': 1, 'Wild Showroom': 2, 'Hidden Hatch Hill': 1, 'Golden Satellite': 2, 'Grand Loop Shot': 3, 'Tipsy Weathercock': 1, 'Tipsy Shop Window': 1, 'Tipsy Tractor Beam': 1, 'Lucky Cannon Echo': 2, 'Lucky Two Doors': 1, 'Grand Dim Sum': 1, 'Golden Ring Road': 1, 'Grand Switchback': 1, 'Swift Traffic Light': 1, 'Sly Corner Pocket': 1, 'Dizzy Garden Spinners': 1, 'Sleepy Beach Bell': 1, 'Crooked Spin Cycle': 1, 'Lucky Plinko': 1 }
const FIRST_FIVE = ['Dizzy Comet', 'Golden River', 'Bouncy Backflip', 'Dizzy Mudslide', 'Quiet Lookout']

/** Ratings made in this browser. */
export function savedRatings(): Ratings {
  try {
    const mine = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Ratings
    const note = localStorage.getItem(`${KEY}-reworked`)
    // The first version of this note was just a date, covering five holes.
    const seen: Record<string, number> = note === '2026-12-24' ? Object.fromEntries(FIRST_FIVE.map((n) => [n, 1])) : JSON.parse(note ?? '{}')
    for (const [name, version] of Object.entries(REWORKED)) if ((seen[name] ?? 0) < version) { delete mine[name]; forget(name) }
    localStorage.setItem(KEY, JSON.stringify(mine))
    localStorage.setItem(`${KEY}-reworked`, JSON.stringify(REWORKED))
    return mine
  } catch { return {} }
}

/** Four stars or more. The project's own list fills in for holes not rated in this browser. */
export function isFavorite(name: string, mine: Ratings) {
  const r = mine[name] ?? (kept as Ratings)[name]
  return r === 'like' || (typeof r === 'number' && r >= 4)
}

export function saveRatings(mine: Ratings) {
  try { localStorage.setItem(KEY, JSON.stringify(mine)) } catch { /* Private browsing: they last until the page closes. */ }
  void sendRatings()
}

let sending = false
/** Send this browser's ratings if they changed since last time. Failed sends are tried again next time. */
export async function sendRatings() {
  if (sending) return
  sending = true
  try {
    for (;;) {
      const mine = localStorage.getItem(KEY) ?? '{}'
      if (mine === (localStorage.getItem(SENT) ?? '{}')) break
      let player = localStorage.getItem(PLAYER)
      if (!player) localStorage.setItem(PLAYER, (player = crypto.randomUUID()))
      const reply = await fetch('/api/ratings', { method: 'POST', body: `{"player":"${player}",${PUBLIC ? '"site":"public",' : ''}"ratings":${mine}}`, keepalive: true })
      if (!reply.ok) break
      localStorage.setItem(SENT, mine)
    }
  } catch { /* Offline. */ } finally { sending = false }
}
