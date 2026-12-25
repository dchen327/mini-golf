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
 * The shots with the biggest winning areas, so the least precision. Patches that
 * leave the tee the same way count as one area. Leaves out `mine`, and long thin
 * patches that look big but rarely go in when the aim is a bit off.
 */
export function easiest(hole: Hole, tuning: Tuning, routes: Route[], mine: Vec[] = [], most = 3) {
  const world = newWorld(hole, tuning)
  const fair = routes.filter((r) => r.chance >= FORGIVING)
  // Always something to show, even on the hardest holes.
  const list = fair.length ? fair : [...routes].sort((a, b) => b.chance - a.chance).slice(0, 1)
  const off = mine.find((p) => Math.hypot(p.x - hole.tee.x, p.y - hole.tee.y) > 2)
  const aim = off && Math.atan2(off.y - hole.tee.y, off.x - hole.tee.x)
  const areas: { route: Route; path: Vec[]; size: number }[] = []
  for (const route of [...list].sort((a, b) => b.cells - a.cells)) {
    const path: Vec[] = [hole.tee]
    let n = 0
    const { sunk } = shoot(world, hole.tee, route.best.angle, route.best.power, route.start, (b) => { if (++n % 4 === 0) path.push({ x: b.x, y: b.y }) })
    if (!sunk) continue
    const same = areas.find((o) => turn(route.best.angle, o.route.best.angle) < APART || alike(path, o.path))
    if (same) same.size += route.cells
    else areas.push({ route, path, size: route.cells })
  }
  return areas.filter((o) => !(aim !== undefined && turn(aim, o.route.best.angle) < APART) && !alike(o.path, mine))
    .sort((a, b) => b.size - a.size).slice(0, most)
}
