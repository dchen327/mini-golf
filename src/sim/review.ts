// Which winning shots to draw after an ace.
import type { Route } from './analyze.ts'
import { type Ball, type Hole, type Tuning, type Vec, CATCH, MOUTH, USED, newWorld, shoot } from './physics.ts'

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

/** Records where a shot goes. After a prism splits it, all three are followed, and only the one that counts is kept. */
export class Trail {
  private points: (Vec & { id: number })[] = []
  private together = Infinity
  add(b: Ball) {
    if (b.split && this.together === Infinity) this.together = this.points.length
    this.points.push({ x: b.x, y: b.y, id: b.id })
    for (const t of b.twins) this.points.push({ x: t.x, y: t.y, id: t.id })
  }
  path(id: number): Vec[] {
    return this.points.filter((p, i) => i < this.together || p.id === id).map(({ x, y }) => ({ x, y }))
  }
}

/** Obstacles that send the ball somewhere new. Rolling past a hill or a plain wall doesn't make a different shot. */
const U = USED, TRICKS = U.pad | U.bumper | U.pipe | U.jump | U.door | U.bridge | U.chute | U.mill | U.cannon | U.grind | U.turner | U.trap | U.trampoline | U.curb | U.mirror | U.portal | U.pane | U.skip | U.disc | U.brick | U.gap | U.seesaw
/** Start the same but use different obstacles, and spend a good part of the way apart: like going through some bricks or round them. */
function split(a: Vec[], usedA: number, b: Vec[], usedB: number) {
  if (((usedA ^ usedB) & TRICKS) === 0) return false
  const alone = (p: Vec[], q: Vec[]) => p.filter((x) => !q.some((y) => Math.hypot(x.x - y.x, x.y - y.y) < 8)).length / p.length
  return Math.max(alone(a, b), alone(b, a)) > 0.25
}

/** The first cannon or rail a path goes into. Different ways into the same one are really one way in. */
function via(hole: Hole, path: Vec[]) {
  const mouths = [...(hole.cannons ?? []).map((o) => ({ c: o.c, r: MOUTH })), ...(hole.grinds ?? []).map((o) => ({ c: o.points[0], r: o.mouth ?? CATCH }))]
  for (const p of path) {
    const i = mouths.findIndex((m) => Math.hypot(p.x - m.c.x, p.y - m.c.y) < m.r)
    if (i >= 0) return i
  }
  return -1
}

/**
 * The shots with the biggest winning areas, so the least precision. Patches that
 * leave the tee the same way count as one area, unless they split up later. Leaves out `mine`, and long thin
 * patches that look big but rarely go in when the aim is a bit off.
 */
export function easiest(hole: Hole, tuning: Tuning, routes: Route[], mine: Vec[] = [], mineUsed = 0, most = 3) {
  const world = newWorld(hole, tuning)
  const fair = routes.filter((r) => r.chance >= FORGIVING)
  // Always something to show, even on the hardest holes.
  const list = fair.length ? fair : [...routes].sort((a, b) => b.chance - a.chance).slice(0, 1)
  const off = mine.find((p) => Math.hypot(p.x - hole.tee.x, p.y - hole.tee.y) > 2)
  const aim = off && Math.atan2(off.y - hole.tee.y, off.x - hole.tee.x)
  const mineVia = via(hole, mine)
  const areas: { route: Route; path: Vec[]; size: number; via: number }[] = []
  for (const route of [...list].sort((a, b) => b.cells - a.cells)) {
    const trail = new Trail()
    let n = 0
    const { sunk, ball } = shoot(world, hole.tee, route.best.angle, route.best.power, route.start, (b) => { if (++n % 4 === 0) trail.add(b) })
    if (!sunk) continue
    const path = [hole.tee, ...trail.path(ball.id)]
    const into = via(hole, path)
    const same = areas.find((o) => (into >= 0 && into === o.via) || ((turn(route.best.angle, o.route.best.angle) < APART || alike(path, o.path)) && !split(path, route.used, o.path, o.route.used)))
    if (same) same.size += route.cells
    else areas.push({ route, path, size: route.cells, via: into })
  }
  return areas.filter((o) => !(mineVia >= 0 && o.via === mineVia) && !(((aim !== undefined && turn(aim, o.route.best.angle) < APART) || alike(o.path, mine)) && !split(o.path, o.route.used, mine, mineUsed)))
    .sort((a, b) => b.size - a.size).slice(0, most)
}
