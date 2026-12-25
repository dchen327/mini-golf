// Winning shots worked out ahead of time by `npm run shots`, so the game can
// show them at once. They only hold for the default physics settings.
import type { AceMap, Route } from './analyze.ts'
import { type Hole, type Tuning, DEFAULT_TUNING } from './physics.ts'

export type RatedMap = Omit<AceMap, 'ways'> & { routes: Route[] }
/** runs: gap since the last run, length, wins, repeated. */
export interface Saved { key: string; angles: number; powers: number; phases: number; runs: number[]; routes: Route[] }
export interface ShotFile { rules: string; holes: Record<string, Saved> }

/** Changes whenever the hole's layout does. */
export function holeKey(hole: Hole) {
  let h = 0
  for (const ch of JSON.stringify(hole)) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0
  return (h >>> 0).toString(36)
}

export function pack(hole: Hole, m: RatedMap): Saved {
  const runs: number[] = []
  for (let i = 0, end = 0; i < m.wins.length; ) {
    let j = i + 1
    while (j < m.wins.length && m.wins[j] === m.wins[i]) j++
    if (m.wins[i]) { runs.push(i - end, j - i, m.wins[i]); end = j }
    i = j
  }
  return { key: holeKey(hole), angles: m.angles, powers: m.powers, phases: m.phases, runs, routes: m.routes }
}

export function unpack({ angles, powers, phases, runs, routes }: Saved): RatedMap {
  const wins = new Uint8Array(angles * powers)
  for (let k = 0, at = 0; k < runs.length; k += 3) {
    at += runs[k]
    wins.fill(runs[k + 2], at, at += runs[k + 1])
  }
  return { angles, powers, phases, wins, routes }
}

const file = () => import('./shots.json').then((m) => m.default as unknown as ShotFile)
let loading: ReturnType<typeof file> | null = null
/** Fetch the saved shots in the background. */
export const loadShots = () => (loading ??= file())

/** The saved shots for a hole, or null if they have to be worked out. */
export async function savedShots(hole: Hole, tuning: Tuning) {
  if ((Object.keys(DEFAULT_TUNING) as (keyof Tuning)[]).some((k) => tuning[k] !== DEFAULT_TUNING[k])) return null
  try {
    const saved = (await loadShots()).holes[hole.name]
    return saved?.key === holeKey(hole) ? unpack(saved) : null
  } catch {
    loading = null
    return null
  }
}
