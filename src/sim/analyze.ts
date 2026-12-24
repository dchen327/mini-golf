// Fires every angle and power at a hole and groups the winners into "ways in".
// This is what a level generator will use to score its layouts.
import { type Hole, type Tuning, type Vec, newWorld, shoot } from './physics.ts'

export const ANGLES = 720
export const POWERS = 50
export const powerAt = (j: number) => (j + 1) / POWERS
export const angleAt = (i: number) => (i / ANGLES) * Math.PI * 2

export interface Way {
  cells: number
  /** Widest angle spread in degrees, and widest power spread as a % of full power. */
  angle: number
  power: number
  bounces: number
  /** A shot well inside the patch. */
  best: { angle: number; power: number }
}
export interface AceMap { phases: number; /** wins per cell, 0..phases */ wins: Uint8Array; ways: Way[] }

/** Time for all spinners to look the same again. */
export function loopTime(hole: Hole) {
  return Math.max(0, ...hole.spinners.map((s) => (Math.PI * 2) / s.arms / Math.abs(s.speed)))
}

export function analyze(hole: Hole, tuning: Tuning, from: Vec = hole.tee, phases = hole.spinners.length ? 8 : 1): AceMap {
  const w = newWorld(hole, tuning)
  const loop = loopTime(hole)
  const wins = new Uint8Array(ANGLES * POWERS)
  const bounces = new Uint8Array(ANGLES * POWERS)
  for (let p = 0; p < phases; p++)
    for (let i = 0; i < ANGLES; i++)
      for (let j = 0; j < POWERS; j++) {
        const r = shoot(w, from, angleAt(i), powerAt(j), (loop * p) / phases)
        if (r.sunk) { wins[i * POWERS + j]++; bounces[i * POWERS + j] = r.bounces }
      }
  return { phases, wins, ways: findWays(wins, bounces) }
}

function findWays(wins: Uint8Array, bounces: Uint8Array): Way[] {
  const seen = new Uint8Array(wins.length)
  const ways: Way[] = []
  for (let s = 0; s < wins.length; s++) {
    if (!wins[s] || seen[s]) continue
    const cells = [s]
    seen[s] = 1
    for (let k = 0; k < cells.length; k++) {
      const i = Math.floor(cells[k] / POWERS), j = cells[k] % POWERS
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nj = j + dj
        if (nj < 0 || nj >= POWERS) continue
        const c = ((i + di + ANGLES) % ANGLES) * POWERS + nj
        if (wins[c] && !seen[c] && bounces[c] === bounces[s]) { seen[c] = 1; cells.push(c) }
      }
    }
    const at = new Set(cells)
    const run = (c: number, di: number, dj: number) => {
      let len = 0
      let i = Math.floor(c / POWERS), j = c % POWERS
      while (len < ANGLES) {
        i = (i + di + ANGLES) % ANGLES
        j += dj
        if (j < 0 || j >= POWERS || !at.has(i * POWERS + j)) break
        len++
      }
      return len
    }
    let angle = 0, power = 0, bestScore = -1, best = s
    for (const c of cells) {
      const l = run(c, -1, 0), r = run(c, 1, 0), d = run(c, 0, -1), u = run(c, 0, 1)
      angle = Math.max(angle, l + r + 1)
      power = Math.max(power, d + u + 1)
      const score = Math.min(l, r, d, u) * 10 + Math.min(l, r) + Math.min(d, u) + wins[c] * 5
      if (score > bestScore) { bestScore = score; best = c }
    }
    ways.push({
      cells: cells.length,
      angle: (angle * 360) / ANGLES,
      power: (power * 100) / POWERS,
      bounces: bounces[s],
      best: { angle: angleAt(Math.floor(best / POWERS)), power: powerAt(best % POWERS) },
    })
  }
  return ways.sort((a, b) => b.cells - a.cells)
}
