// How good each shot is on a hole with pegs, where the same shot can go in or miss.
import { angleAt, powerAt } from './analyze.ts'
import { type Hole, type Tuning, newWorld, shoot } from './physics.ts'
import type { RatedMap } from './shots.ts'

const GRID = { angles: 120, powers: 16 }
/** Each shot is played this many times, with different luck and aimed up to a step off. `wins` counts how many went in. */
const PLAYS = 50

/** Spreads the misses evenly, from -1 to 1. */
const off = (p: number, k: number) => (((p + 1) * k) % 1) * 2 - 1

/** No shot is sure to go in, so there are no winning routes to list. */
export function luckMap(hole: Hole, tuning: Tuning): RatedMap {
  const { angles, powers } = GRID, w = newWorld(hole, tuning), wins = new Uint8Array(angles * powers)
  for (let c = 0; c < wins.length; c++)
    for (let p = 0; p < PLAYS; p++) if (shoot(w, hole.tee, angleAt(GRID, Math.floor(c / powers) + off(p, 0.618034)), Math.max(0.02, Math.min(1, powerAt(GRID, c % powers + off(p, 0.754878)))), 0, undefined, c * PLAYS + p).sunk) wins[c]++
  return { ...GRID, phases: PLAYS, wins, routes: [] }
}
