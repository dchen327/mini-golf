// Which winning shots to draw after an ace.
import type { Route } from './analyze.ts'
import { type Hole, type Tuning, type Vec, newWorld, shoot } from './physics.ts'

/** Shots a decent player sinks less often than this aren't worth showing. */
const FORGIVING = 0.4

/** The same way in: close together until near the end, where a harder shot may bounce once more. */
function alike(path: Vec[], other: Vec[]) {
  const far = (list: Vec[]) => list.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - list[i - 1].x, p.y - list[i - 1].y) : 0), 0)
  const most = 0.65 * Math.min(far(path), far(other))
  if (!most) return false
  for (let i = 1, gone = 0; i < path.length && gone < most; i++) {
    const p = path[i]
    gone += Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y)
    if (!other.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 10)) return false
  }
  return true
}

/**
 * The most forgiving shots: the ones that still go in when angle, power and
 * timing are each a bit off. Leaves out near-copies of each other and of `mine`.
 */
export function easiest(hole: Hole, tuning: Tuning, routes: Route[], mine: Vec[] = [], most = 3) {
  const world = newWorld(hole, tuning), picked: { route: Route; path: Vec[] }[] = []
  for (const route of [...routes].sort((a, b) => b.chance - a.chance || b.cells - a.cells)) {
    if (picked.length >= most || (picked.length && route.chance < FORGIVING)) break
    const path: Vec[] = [hole.tee]
    let n = 0
    const { sunk } = shoot(world, hole.tee, route.best.angle, route.best.power, route.start, (b) => { if (++n % 4 === 0) path.push({ x: b.x, y: b.y }) })
    if (sunk && !alike(path, mine) && !picked.some((p) => alike(path, p.path))) picked.push({ route, path })
  }
  return picked
}
