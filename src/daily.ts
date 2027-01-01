// The daily race: the same five levels for everyone, one clock, and only the first run counts.
import { COURSE } from './sim/course.ts'
import days from './sim/daily.json'

/** `splits`: tenths of a second for each level so far. `spent`: tenths on the next one before the last pause. `from`: when the clock last started, 0 when paused. It can be a moment from now. `fun`: a run after the one that counts. */
export interface Race { day: string; splits: number[]; spent: number; from: number; fun?: boolean }
export interface Run { id: string; name: string; splits: number[] }

const KEY = 'mini-golf-daily', NAME = 'mini-golf-name', SENT = 'mini-golf-daily-sent', PLAYER = 'mini-golf-ratings-player'
const FIRST = Date.UTC(2027, 0, 1), DAY = 24 * 60 * 60 * 1000
/** A breather to see the ball drop. The clock doesn't run. */
export const BREATHER = 900

/** Today where the player is, like 2027-01-01. */
export function today() {
  const d = new Date(), two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}
/** That day's levels, as positions in COURSE. Starts over once the plan runs out. */
export function levels(day: string) {
  const n = Math.round((Date.parse(day) - FIRST) / DAY), names = days[((n % days.length) + days.length) % days.length]
  return names.map((name) => COURSE.findIndex((h) => h.name === name)).filter((i) => i >= 0)
}
export const nice = (day: string) => new Date(`${day}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export const total = (splits: number[]) => splits.reduce((a, b) => a + b, 0)
/** 45.3s, or 1:12.4 */
export const clock = (tenths: number) => (tenths < 600 ? `${(tenths / 10).toFixed(1)}s` : `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`)
/** Each level's time, rounded: 9s · 1:30 · 12s */
export const parts = (splits: number[]) => splits.map((s) => Math.round(s / 10)).map((s) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)).join(' · ')
/** Time on the current level so far. */
const current = (race: Race) => race.spent + (race.from ? Math.max(0, Math.floor((Date.now() - race.from) / 100)) : 0)
export const running = (race: Race) => total(race.splits) + current(race)
export const finished = (race: Race | null) => !!race && race.splits.length >= levels(race.day).length

/** The run that counts, if it's been started. It's always kept as paused, so the clock stops if the game is closed. */
export function savedRace(): Race | null {
  try {
    const race = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Race | null
    return race && race.day === today() ? { ...race, spent: race.spent ?? 0, from: 0 } : null
  } catch { return null }
}
export function keepRace(race: Race) {
  if (race.fun) return
  try { localStorage.setItem(KEY, JSON.stringify({ ...race, spent: current(race), from: 0 })) } catch { /* Private browsing: it lasts until the page closes. */ }
}

export const NAME_OK = /^[\p{L}\p{N}\p{M} .'_-]{1,14}$/u
export const savedName = () => { try { return localStorage.getItem(NAME) ?? '' } catch { return '' } }
export function keepName(name: string) { try { localStorage.setItem(NAME, name) } catch { /* As above. */ } }

const unsent = (race: Race, name: string) => { try { return localStorage.getItem(SENT) !== `${race.day} ${name}` } catch { return true } }
/** Put a finished run on the leaderboard, if it isn't there yet. Gives back the whole board, or null if there was nothing to send. Throws if the site can't be reached. */
export async function sendRace(race: Race | null): Promise<Run[] | null> {
  const name = savedName()
  if (!race || race.fun || !finished(race) || !name || !unsent(race, name)) return null
  let player = localStorage.getItem(PLAYER)
  if (!player) localStorage.setItem(PLAYER, (player = crypto.randomUUID()))
  const reply = await fetch('/api/daily', { method: 'POST', body: JSON.stringify({ player, day: race.day, name, splits: race.splits }), keepalive: true })
  if (!reply.ok) throw new Error(String(reply.status))
  const { runs } = (await reply.json()) as { runs: Run[] }
  localStorage.setItem(SENT, `${race.day} ${name}`)
  return runs
}
export async function board(day: string): Promise<Run[]> {
  const reply = await fetch(`/api/daily?day=${day}`)
  if (!reply.ok) throw new Error(String(reply.status))
  return ((await reply.json()) as { runs: Run[] }).runs
}
/** Which row on the board is this player's. */
export async function myTag() {
  try {
    const player = localStorage.getItem(PLAYER)
    if (!player) return ''
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(player)))
    return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 12)
  } catch { return '' }
}

export const LINK = 'https://mini-golf-zen.vercel.app/#daily'
/** For a group chat. Gives nothing away about the levels. */
export const brag = (race: Race) => `Mini Golf Zen, ${nice(race.day)}: ${clock(total(race.splits))}\n⛳ ${parts(race.splits)}\n${LINK}`
