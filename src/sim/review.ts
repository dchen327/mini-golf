// Which winning shots to draw after an ace.
import type { Route } from './analyze.ts'
import { type Hole, type Tuning, type Vec, newWorld, shoot } from './physics.ts'

/** Shots a decent player sinks less often than this aren't worth showing. */
const FORGIVING = 0.4

/**
 * The same way in: one starts out along the other. A harder shot may end
 * differently, and a bounce off the back wall first may lead onto the same line.
 */
const alike = (a: Vec[], b: Vec[]) => follows(a, b) || follows(b, a)
function follows(path: Vec[], other: Vec[]) {
  const far = (list: Vec[]) => list.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - list[i - 1].x, p.y - list[i - 1].y) : 0), 0)
  const most = 0.4 * Math.min(far(path), far(other))
  if (!most) return false
  for (let i = 1, gone = 0; i < path.length && gone < most; i++) {
    const p = path[i]
    gone += Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y)
    if (!other.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 10)) return false
  }
  return true
}

/** Shots leaving the tee closer together than this look like the same one. */
const APART = (6 * Math.PI) / 180
const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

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
    if (sunk && !alike(path, mine) && !picked.some((p) => turn(route.best.angle, p.route.best.angle) < APART || alike(path, p.path))) picked.push({ route, path })
  }
  return picked
}
