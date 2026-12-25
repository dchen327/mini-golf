// Fires every angle and power at a hole and groups the winners into "ways in".
// This is what a level generator will use to score its layouts.
import { type Hole, type Tuning, newWorld, shoot, discTurn } from './physics.ts'

/** How finely to sample shots. */
export interface Grid { angles: number; powers: number }
const FINE: Grid = { angles: 720, powers: 50 }
/** Holes with moving parts are tried at several start times, so use fewer shots each. */
const COARSE: Grid = { angles: 360, powers: 25 }
export const powerAt = (g: Grid, j: number) => (j + 1) / g.powers
export const angleAt = (g: Grid, i: number) => (i / g.angles) * Math.PI * 2

export interface Way {
  cells: number
  /** Widest angle spread in degrees, and widest power spread as a % of full power. */
  angle: number
  power: number
  bounces: number
  /** A shot well inside the patch. */
  best: { angle: number; power: number }
  /** Share of start times that shot works, 1 when nothing moves. */
  odds: number
}
export interface AceMap extends Grid { phases: number; /** wins per cell, 0..phases */ wins: Uint8Array; ways: Way[] }

/** Time for the moving parts to look the same again. */
export function loopTime(hole: Hole) {
  return Math.max(0, ...hole.spinners.map((s) => (Math.PI * 2) / s.arms / Math.abs(s.speed)), ...(hole.sliders ?? []).map((s) => s.period),
    ...(hole.bridges ?? []).map((o) => o.period ?? 0), ...(hole.cannons ?? []).map((o) => o.period ?? 0), ...(hole.turners ?? []).map((o) => Math.abs(o.period)), ...(hole.traps ?? []).map((o) => o.period), ...(hole.wreckers ?? []).map((o) => o.period), ...(hole.discs ?? []).map((o) => (o.dishes ? (Math.PI * 2) / Math.abs(discTurn(o)) / o.dishes.count : 0)), ...(hole.hoops ?? []).map((o) => Math.abs(o.period)), ...(hole.wheels ?? []).map((o) => Math.abs(o.period) / o.baskets), ...(hole.mills ?? []).map((m) => (Math.PI * 2) / m.arms / Math.abs(m.speed)))
}

export function analyze(hole: Hole, tuning: Tuning, phases = loopTime(hole) ? 8 : 1, grid = loopTime(hole) ? COARSE : FINE): AceMap {
  const { angles, powers } = grid
  const w = newWorld(hole, tuning)
  const loop = loopTime(hole)
  const wins = new Uint8Array(angles * powers)
  const bounces = new Uint8Array(angles * powers)
  for (let p = 0; p < phases; p++)
    for (let i = 0; i < angles; i++)
      for (let j = 0; j < powers; j++) {
        const r = shoot(w, hole.tee, angleAt(grid, i), powerAt(grid, j), (loop * p) / phases)
        if (r.sunk) { wins[i * powers + j]++; bounces[i * powers + j] = r.bounces }
      }
  return { ...grid, phases, wins, ways: findWays(grid, wins, bounces, phases) }
}

/**
 * A quick version for judging layouts: tries every other angle and power, then
 * looks closely only around shots that went in. Can miss the tiniest patches.
 */
export function sketch(hole: Hole, tuning: Tuning, phases: number, grid: Grid): AceMap {
  const { angles, powers } = grid, w = newWorld(hole, tuning), loop = loopTime(hole)
  const wins = new Uint8Array(angles * powers), bounces = new Uint8Array(angles * powers), done = new Uint8Array(angles * powers)
  const found: number[] = []
  const look = (i: number, j: number) => {
    const c = i * powers + j
    if (done[c]) return
    done[c] = 1
    for (let p = 0; p < phases; p++) {
      const r = shoot(w, hole.tee, angleAt(grid, i), powerAt(grid, j), (loop * p) / phases)
      if (r.sunk) { wins[c]++; bounces[c] = r.bounces }
    }
    if (wins[c]) found.push(c)
  }
  // Staggered, so thin patches are less likely to slip between the samples.
  for (let i = 0; i < angles; i++) for (let j = i % 2; j < powers; j += 2) if ((i + j) % 4 < 2) look(i, j)
  for (const c of found) for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const j = (c % powers) + dj
    if (j >= 0 && j < powers) look((Math.floor(c / powers) + di + angles) % angles, j)
  }
  return { ...grid, phases, wins, ways: findWays(grid, wins, bounces, phases) }
}

function findWays(grid: Grid, wins: Uint8Array, bounces: Uint8Array, phases: number): Way[] {
  const { angles, powers } = grid
  const seen = new Uint8Array(wins.length)
  const ways: Way[] = []
  for (let s = 0; s < wins.length; s++) {
    if (!wins[s] || seen[s]) continue
    const cells = [s]
    seen[s] = 1
    for (let k = 0; k < cells.length; k++) {
      const i = Math.floor(cells[k] / powers), j = cells[k] % powers
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nj = j + dj
        if (nj < 0 || nj >= powers) continue
        const c = ((i + di + angles) % angles) * powers + nj
        if (wins[c] && !seen[c] && bounces[c] === bounces[s]) { seen[c] = 1; cells.push(c) }
      }
    }
    const at = new Set(cells)
    const run = (c: number, di: number, dj: number) => {
      let len = 0
      let i = Math.floor(c / powers), j = c % powers
      while (len < angles) {
        i = (i + di + angles) % angles
        j += dj
        if (j < 0 || j >= powers || !at.has(i * powers + j)) break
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
      angle: (angle * 360) / angles,
      power: (power * 100) / powers,
      bounces: bounces[s],
      best: { angle: angleAt(grid, Math.floor(best / powers)), power: powerAt(grid, best % powers) },
      odds: wins[best] / phases,
    })
  }
  return ways.sort((a, b) => b.cells - a.cells)
}

/** How far off a decent player's shot tends to be (one standard deviation). */
const SLIP = { angle: Math.PI / 180, power: 0.03, time: 0.08 }

export interface Route extends Way {
  /** How often a decent player sinks this, if they pick the right shot. 0-1. */
  chance: number
  seconds: number
  /** Kinds of thing it uses, from USED. */
  used: number
  /** Start time it works best at, within the spinners' loop. */
  start: number
}

/** The same bell-curve misses every time, so results repeat. */
const MISSES = Array.from({ length: 80 }, (_, i) => {
  const u = (k: number) => ((i + 0.5) * k) % 1
  const bell = (a: number, b: number) => Math.sqrt(-2 * Math.log(1 - a * 0.999)) * Math.cos(Math.PI * 2 * b)
  return [bell(u(0.8191725), u(0.6710436)), bell(u(0.5497005), u(0.4503)), bell(u(0.3688), u(0.3021))]
})

/** Miss each way's best shot in aim, power and timing at once, and see how often it still goes in. */
export function rateRoutes(hole: Hole, tuning: Tuning, ways: Way[], most = 16): Route[] {
  const w = newWorld(hole, tuning), loop = loopTime(hole)
  const chanceAt = (way: Way, start: number, misses: number[][]) =>
    misses.filter(([a, p, t]) => shoot(w, hole.tee, way.best.angle + a * SLIP.angle, Math.min(1, Math.max(0.02, way.best.power + p * SLIP.power)), start + loop + (loop && t * SLIP.time)).sunk).length / misses.length
  return ways.filter((way) => way.cells >= 4).slice(0, most).map((way) => {
    let start = 0
    if (loop) {
      let top = -1
      for (let k = 0; k < 16; k++) {
        const c = chanceAt(way, (loop * k) / 16, MISSES.slice(0, 16))
        if (c > top) { top = c; start = (loop * k) / 16 }
      }
    }
    const shot = shoot(w, hole.tee, way.best.angle, way.best.power, start + loop)
    return { ...way, start, chance: chanceAt(way, start, MISSES), seconds: shot.time, used: shot.ball.used }
  }).sort((a, b) => b.chance - a.chance)
}
