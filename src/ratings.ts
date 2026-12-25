import kept from '../ratings.json'

/** Stars, or a thumb from before there were stars. */
export type Rating = 1 | 2 | 3 | 4 | 5 | 'like' | 'dislike'
export type Ratings = Record<string, Rating>
const KEY = 'mini-golf-ratings', SENT = `${KEY}-sent`, PLAYER = `${KEY}-player`

/** The public site has only the favorites and takes no ratings. Any other address is the full game; add ?public to see the public one. */
export const PUBLIC = location.hostname === 'mini-golf-zen.vercel.app' || new URLSearchParams(location.search).has('public')

/** Holes changed in any way since they were rated, even just their looks, so they need a fresh opinion. Raise the number after another rework. */
const REWORKED: Record<string, number> = { 'Dizzy Comet': 1, 'Golden River': 1, 'Bouncy Backflip': 1, 'Dizzy Mudslide': 1, 'Quiet Lookout': 1, 'Dizzy Gorge': 2, 'Swift Bumpers': 3, 'Golden Watchman': 1, 'Sly Mogul Run': 1, 'Tipsy Big Bang': 3, 'Swift Bombardier': 2, 'Sneaky Weathervane': 1, 'Sleepy Lily Pads': 1, 'Sleepy Skate Bowl': 1, 'Dizzy Clockwork': 1, 'Wild Echo Chamber': 1, 'Dizzy Icebound': 1, 'Brave Loop the Loop': 1, 'Crooked Plank Walk': 1 }
/** Favorites added to the public site since it opened, newest round first. They come before the rest, so friends coming back see them first. */
const ROUNDS = [
  ['Cheeky Velodrome', 'Sleepy Whispering Wall', 'Cheeky Sonar', 'Grand Plank Walk'],
  ['Bouncy Mirage', 'Grand Trident', 'Bouncy Skipping Stone', 'Sleepy Sheep Track', 'Hidden Glissade', 'Bouncy Twin Skaters', 'Sly Harbor', 'Grand Moonscape'],
  ['Tipsy Polar Bear', 'Crooked Zamboni', 'Grand Delta', 'Cheeky Beachhead', 'Grand Cold Beach', 'Crooked Big Air', 'Lucky Punchbowl', 'Brave Weave', 'Lucky Expressway'],
]
export function round(name: string) {
  const i = ROUNDS.findIndex((names) => names.includes(name))
  return i < 0 ? ROUNDS.length : i
}
const FIRST_FIVE = ['Dizzy Comet', 'Golden River', 'Bouncy Backflip', 'Dizzy Mudslide', 'Quiet Lookout']

/** Ratings made in this browser. */
export function savedRatings(): Ratings {
  if (PUBLIC) return {}
  try {
    const mine = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Ratings
    const note = localStorage.getItem(`${KEY}-reworked`)
    // The first version of this note was just a date, covering five holes.
    const seen: Record<string, number> = note === '2026-12-24' ? Object.fromEntries(FIRST_FIVE.map((n) => [n, 1])) : JSON.parse(note ?? '{}')
    for (const [name, version] of Object.entries(REWORKED)) if ((seen[name] ?? 0) < version) delete mine[name]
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
  if (sending || PUBLIC) return
  sending = true
  try {
    for (;;) {
      const mine = localStorage.getItem(KEY) ?? '{}'
      if (mine === (localStorage.getItem(SENT) ?? '{}')) break
      let player = localStorage.getItem(PLAYER)
      if (!player) localStorage.setItem(PLAYER, (player = crypto.randomUUID()))
      const reply = await fetch('/api/ratings', { method: 'POST', body: `{"player":"${player}","ratings":${mine}}`, keepalive: true })
      if (!reply.ok) break
      localStorage.setItem(SENT, mine)
    }
  } catch { /* Offline. */ } finally { sending = false }
}
