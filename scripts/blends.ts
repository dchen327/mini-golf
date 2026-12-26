// npm run blend -- <kind> <seconds>: search for holes that mix two or more
// ideas, and print the best as JSON. Each kind draws the interesting way first.
// Its cup goes on the path of a real shot, and that shot has to be forgiving
// before any time is spent on a plain way beside it.
import { analyze, loopTime, rateRoutes, sketch, type Route } from '../src/sim/analyze.ts'
import { type Hole, type Vec, type Wall, type Wrecker, wreckerAt, BALL_R, DEFAULT_TUNING as T, MILL_SIDE, USED, newWorld, shoot } from '../src/sim/physics.ts'
import { type Draft, type Rng, UP, arc, arrows, between, blank, bridge, cannon, carry, echo, fence, grind, ice, lake, pick, rad, rng, room, slide, spin, tidy, v, walled } from '../src/sim/recipes.ts'

/** `at`: what the interesting shot aims for first. `must`: everything it has to use. `kind`: what makes it the interesting way. */
interface Idea { h: Draft; at: Vec; must: number; kind: number; low: number; plain: (r: Rng, hit?: Hit) => Partial<Draft>
  /** Where the lake or fence is that the plain way has to get past, and which side it goes on. */
  gate?: { y: number; s: number }
  /** The finishing pieces. Without them the interesting shot has to miss. */
  extra?: Partial<Draft> }
/** Where a shot that works crosses the lake or fence, and how far it leans from straight up. */
interface Hit { x: number; tilt: number; angle: number; power: number }
const U = USED
const teeNear = (r: Rng) => v(between(r, 34, 66), 149)
/** A lake with somewhere to put the plain bridge: tilted with walls, or sailing to and fro. */
function river(r: Rng, s: number, low = 88, high = 98, thin = 20, thick = 30) {
  const y = between(r, low, high), wide = between(r, thin, thick)
  const plain = (q: Rng, hit?: Hit): Partial<Draft> => {
    if (hit) return q() < 0.2 ? { bridges: [{ ...bridge(hit.x, y, wide, between(q, 15, 18)), move: v(between(q, 5, 8), 0), period: between(q, 5, 7), phase: 0 }] }
      : { bridges: [walled(hit.x + between(q, -1.5, 1.5), y, wide, between(q, 9.5, 15), Math.max(-0.5, Math.min(0.5, hit.tilt)))] }
    if (q() < 0.25) return { bridges: [{ ...bridge(50 - s * between(q, 22, 28), y, wide, between(q, 15, 18)), move: v(between(q, 6, 9), 0), period: between(q, 5, 7), phase: 0 }] }
    return { bridges: [walled(50 - s * between(q, 18, 34), y, wide, between(q, 10.5, 15), rad(between(q, -26, 26)))] }
  }
  return { y, wide, low: y + wide / 2, top: y - wide / 2, zone: lake(y, wide), plain, gate: { y, s: -s } }
}
const hood = (r: Rng, x: number, y: number, l = between(r, 7, 11)): Wall => ({ a: v(x - l, y), b: v(x + l, y), r: 2.5 })
const bar = (c: Vec, l: number, a: number) => ({ a: v(c.x - Math.cos(a) * l, c.y - Math.sin(a) * l), b: v(c.x + Math.cos(a) * l, c.y + Math.sin(a) * l) })
/** A fence with an opening on side `s`, and a plain slot elsewhere. */
function wall(y: number, x: number, half: number, s: number) {
  return (r: Rng, hit?: Hit): Partial<Draft> => ({ walls: fence(y, [{ x, half }, { x: hit ? hit.x + between(r, -1.5, 1.5) : 50 - s * between(r, 18, 36), half: between(r, 5.2, 9) }]) })
}

const IDEAS = {
  /** Through a ring by the shore, out of another somewhere else, on past a bumper. */
  wormhole(r: Rng): Idea {
    const s = pick(r, [-1, 1]), w = river(r, s), a = v(50 + s * between(r, 16, 32), w.low + between(r, 13, 20)), b = v(50 - s * between(r, 0, 34), w.top - between(r, 14, 30))
    return { h: { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), zones: [w.zone], portals: [{ a, b, r: between(r, 7, 8.5) }] }, at: a, must: U.portal, kind: U.portal, low: w.top - 9, plain: w.plain, gate: w.gate }
  },
  /** The ring puts the ball down at one end of an ellipse, with the cup at the other. */
  echoes(r: Rng): Idea {
    const s = pick(r, [-1, 1]), w = river(r, s, 96, 104, 16, 22), a = v(50 + s * between(r, 14, 30), w.low + between(r, 13, 18)), b = v(50 - s * between(r, 4, 26), w.top - between(r, 13, 18)), q = v(50 + s * between(r, 0, 26), between(r, 32, 50))
    const h: Draft = { ...blank, tee: teeNear(r), cup: q, outline: room(r), zones: [w.zone], portals: [{ a, b, r: 8 }], curbs: [echo(b, q, between(r, 9, 16), -between(r, 40, 90), between(r, 40, 90))] }
    return { h, at: a, must: U.portal | U.mirror, kind: U.portal, low: w.top - 9, plain: w.plain, gate: w.gate }
  },
  /** One ring on a windy slope: the push you get depends on how fast you came in. */
  updraft(r: Rng): Idea {
    const s = pick(r, [-1, 1]), w = river(r, s), a = v(50 + s * between(r, 16, 32), w.low + between(r, 13, 20)), y = w.top - between(r, 30, 42), b = v(50 + s * between(r, -30, 30), y + between(r, -4, 8))
    return { h: { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), zones: [w.zone, arrows(50, y, 90, between(r, 26, 36), pick(r, [0, Math.PI]), between(r, 90, 160))], portals: [{ a, b, r: 8 }] }, at: a, must: U.portal | U.slope, kind: U.portal, low: w.top - 9, plain: w.plain, gate: w.gate }
  },
  /** The ring drops the ball straight into a cannon. */
  stargate(r: Rng): Idea {
    const s = pick(r, [-1, 1]), y = 74, a = v(50 + s * between(r, 14, 30), between(r, 112, 122)), b = v(50 - s * between(r, 14, 30), between(r, 112, 124)), wide = between(r, 24, 32), z = lake(y, wide)
    const tee = v(50 + s * between(r, 4, 16), 149), t = Math.atan2(a.y - tee.y, a.x - tee.x), d = between(r, 16, 24), c = v(b.x + Math.cos(t) * d, b.y + Math.sin(t) * d)
    const plain = (q: Rng, hit?: Hit): Partial<Draft> => ({ bridges: [walled(hit?.x ?? 50 + s * between(q, 18, 34), y, wide, between(q, 11, 15), hit?.tilt ?? rad(between(q, -26, 26)))] })
    return { h: { ...blank, tee, cup: v(0, 0), outline: room(r), zones: [z], portals: [{ a, b, r: 8 }], cannons: [cannon(c, v(50 + s * between(r, -26, 26), y - wide / 2 - between(r, 14, 24)))] }, at: a, must: U.portal | U.cannon, kind: U.cannon, low: y - wide / 2 - 9, plain, gate: { y, s: 0 } }
  },
  /** Two pairs of rings: each side comes out on the other. */
  crossedwires(r: Rng): Idea {
    const s = pick(r, [-1, 1]), y = between(r, 92, 98), wide = between(r, 24, 32), low = y + wide / 2, top = y - wide / 2
    const ring = (k: number) => ({ a: v(50 + k * between(r, 18, 30), low + between(r, 13, 19)), b: v(50 - k * between(r, 14, 30), top - between(r, 14, 32)), r: 7 }), one = ring(s)
    const l = between(r, 7, 12)
    return { h: { ...blank, tee: v(between(r, 42, 58), 149), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)], portals: [one], bridges: [bridge(50, y, wide, between(r, 9, 11))], walls: [hood(r, 50, top - 16, l)] }, at: one.a, must: U.portal, kind: 0, low: top - 9, plain: () => ({ portals: [one, ring(-s)] }) }
  },
  /** A shop window in the fence. Hit it hard enough and you're through. */
  storefront(r: Rng): Idea {
    const s = pick(r, [-1, 1]), y = between(r, 86, 104), x = 50 + s * between(r, 6, 26), half = between(r, 12, 16)
    const h: Draft = { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), panes: [{ a: v(x - half, y), b: v(x + half, y), r: 1.4 }], ...(r() < 0.6 && { hills: [{ c: v(between(r, 26, 74), y - between(r, 28, 40)), r: between(r, 15, 21), push: between(r, 120, 220) }] }) }
    return { h: { ...h, walls: fence(y, [{ x, half }]) }, at: v(x, y), must: U.pane | (h.hills ? U.slope : 0), kind: U.pane, low: y - 14, plain: wall(y, x, half, s), gate: { y, s: -s } }
  },
  /** The cup sits in a glass house, open at the back. */
  greenhouse(r: Rng): Idea {
    const cup = v(between(r, 32, 68), between(r, 44, 66)), w = between(r, 14, 18), low = cup.y + between(r, 12, 16), top = cup.y - between(r, 8, 14), lean = between(r, 0, 4)
    const panes = [{ a: v(cup.x - w, low), b: v(cup.x + w, low), r: 1.4 }, { a: v(cup.x - w - lean, top), b: v(cup.x - w, low), r: 1.4 }, { a: v(cup.x + w + lean, top), b: v(cup.x + w, low), r: 1.4 }]
    const s = pick(r, [-1, 1]), y = between(r, 100, 112), plain = (q: Rng): Partial<Draft> => ({ walls: [hood(q, 50 + s * between(q, 0, 14), y, between(q, 10, 18))] })
    return { h: { ...blank, tee: teeNear(r), cup, outline: room(r), panes }, at: v(cup.x, low), must: U.pane, kind: U.pane, low: 90, plain }
  },
  /** A slippery run-up to a window. */
  icebreaker(r: Rng): Idea {
    const s = pick(r, [-1, 1]), y = between(r, 74, 84), x = 50 + s * between(r, 8, 26), half = between(r, 12, 16)
    return { h: { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), zones: [ice(y + 26, 36)], panes: [{ a: v(x - half, y), b: v(x + half, y), r: 1.4 }], bumpers: [{ ...bar(v(between(r, 28, 72), y - between(r, 26, 40)), between(r, 7, 11), rad(between(r, -50, 50))), r: 2.8 }], walls: fence(y, [{ x, half }]) }, at: v(x, y), must: U.pane | U.bumper, kind: U.pane, low: y - 14, plain: wall(y, x, half, s), gate: { y, s: -s } }
  },
  /** Fired out of a cannon on to a trampoline, and off that to the shore. */
  cannonball(r: Rng): Idea {
    const s = pick(r, [-1, 1]), low = between(r, 104, 110), hop = between(r, 24, 32), c = v(50 + s * between(r, 14, 30), low + between(r, 12, 16)), lean = UP - rad(s * between(r, 0, 26))
    const reach = between(r, 34, 44), pad = v(c.x + Math.cos(lean) * reach, c.y + Math.sin(lean) * reach), wide = low - pad.y + hop * 0.72, y = low - wide / 2
    const plain = (q: Rng, hit?: Hit): Partial<Draft> => ({ bridges: [walled(hit?.x ?? 50 - s * between(q, 20, 34), y, wide, between(q, 12, 16), hit?.tilt ?? rad(between(q, -14, 14)))] })
    return { h: { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), zones: [lake(y, wide)], trampolines: [{ c: pad, r: between(r, 9.5, 11) }], cannons: [cannon(c, pad)] }, at: c, must: U.cannon | U.trampoline, kind: U.cannon, low: low - wide - 9, plain, gate: { y, s: -s } }
  },
  /** Down a pipe under the lake, out into a kicker. */
  pinballpipe(r: Rng): Idea {
    const s = pick(r, [-1, 1]), w = river(r, s), to = v(50 + s * between(r, -10, 26), w.top - between(r, 8, 12)), a = UP + rad(between(r, -30, 30)), d = between(r, 24, 38), from = v(50 + s * between(r, 14, 32), w.low + between(r, 11, 17))
    return { h: { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), zones: [w.zone], pipes: [{ from, to, angle: a }], bumpers: [{ ...bar(v(to.x + Math.cos(a) * d, to.y + Math.sin(a) * d), between(r, 8, 12), rad(between(r, 15, 60) * pick(r, [-1, 1]))), r: 2.8 }] }, at: from, must: U.pipe | U.bumper, kind: U.pipe, low: w.top - 9, plain: w.plain, gate: w.gate }
  },
  /** Through the windmill into a hollow that gathers the ball. */
  millvalley(r: Rng): Idea {
    const s = pick(r, [-1, 1]), y = between(r, 100, 108), half = between(r, 9, 11), x = 50 + s * between(r, 8, 20), deep = between(r, 22, 27), c = v(x - s * between(r, 2, 26), y - deep - between(r, 26, 36))
    const h: Draft = { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), mills: [{ c: v(x, y), half, deep, len: between(r, 17, 20), arms: 4, speed: between(r, 0.55, 0.8) * pick(r, [-1, 1]), phase: 0 }], hills: [{ c, r: between(r, 20, 27), push: -between(r, 70, 150) }], walls: fence(y - deep / 2, [{ x, half: half + MILL_SIDE - 1 }]) }
    return { h, at: v(x, y), must: U.mill | U.slope, kind: U.mill, low: y - deep - 8, plain: wall(y - deep / 2, x, half + MILL_SIDE - 1, s), gate: { y: y - deep / 2, s: -s } }
  },
  /** A rail that lets go beside a magnet, so your speed sets how far round it swings. */
  satellite(r: Rng): Idea {
    const s = pick(r, [-1, 1]), w = river(r, s, 90, 100), a = v(50 + s * between(r, 14, 30), w.low + between(r, 10, 14)), b = v(50 + s * between(r, -14, 24), w.top - 10), c = v(b.x - s * between(r, 14, 24), w.top - between(r, 28, 42))
    return { h: { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), zones: [w.zone], grinds: [grind(a, UP + rad(s * between(r, -20, 20)), b, UP + rad(between(r, -25, 25)), r() < 0.4 ? pick(r, [-1, 1]) * between(r, 7, 10) : 0)], magnets: [{ c, r: between(r, 28, 36), push: between(r, 260, 420) }] }, at: a, must: U.grind | U.magnet, kind: U.grind, low: w.top - 12, plain: w.plain, gate: w.gate }
  },
  /** The turning bridge lets you off on to ice, past a hill. */
  skatepark(r: Rng): Idea {
    const s = pick(r, [-1, 1]), y = between(r, 90, 98), wide = between(r, 20, 26), top = y - wide / 2, t = spin(r, 50 + s * between(r, 6, 16), y, wide, rad(between(r, 14, 22))), deep = between(r, 26, 36)
    const plain = (q: Rng, hit?: Hit): Partial<Draft> => ({ bridges: [walled(hit?.x ?? 50 - s * between(q, 27, 34), y, wide, between(q, 11, 14), hit?.tilt ?? rad(between(q, -16, 16)))] })
    return { h: { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), zones: [lake(y, wide), ice(top - 16 - deep / 2, deep)], turners: [{ ...t, period: between(r, 6.5, 8.5) }], hills: [{ c: v(between(r, 28, 72), top - between(r, 34, 48)), r: between(r, 14, 19), push: between(r, 70, 130) }] }, at: v(t.c.x, y + wide / 2), must: U.turner | U.slope, kind: U.turner, low: top - 16, plain, gate: { y, s: -s } }
  },
  /** A one-way door into a soft wall that carries you round. */
  saloon(r: Rng): Idea {
    const s = pick(r, [-1, 1]), y = between(r, 100, 110), x = 50 + s * between(r, 6, 22), half = between(r, 10, 13)
    return { h: { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), doors: [{ a: v(x - half, y), b: v(x + half, y), angle: UP }], curbs: [carry(r, x, s, y - 6)], walls: fence(y, [{ x, half }]) }, at: v(x, y), must: U.door | U.curb, kind: U.curb, low: y - 14, plain: wall(y, x, half, s), gate: { y, s: -s } }
  },
  /** An ice rink with a goalie sliding across the goal mouth. */
  penalty(r: Rng): Idea {
    const cup = v(between(r, 38, 62), between(r, 40, 52)), w = between(r, 17, 22), y = cup.y + between(r, 17, 22), l = between(r, 6, 8), s = pick(r, [-1, 1])
    const frame: Wall[] = [{ a: v(cup.x - w, y), b: v(cup.x - w, cup.y - 2), r: 2 }, { a: v(cup.x + w, y), b: v(cup.x + w, cup.y - 2), r: 2 }]
    const plain = (q: Rng): Partial<Draft> => ({ walls: [...frame, hood(q, cup.x + s * between(q, 0, 10), y + between(q, 30, 40), between(q, 8, 15))] })
    return { h: { ...blank, tee: teeNear(r), cup, outline: room(r), zones: [ice(y + 24, between(r, 22, 34))], walls: frame, sliders: [{ a: v(cup.x - l, y), b: v(cup.x + l, y), r: 2.5, move: v(w - l - 4, 0), period: between(r, 3.4, 4.6), phase: 0 }] }, at: v(cup.x, y), must: U.slider, kind: U.slider, low: 90, plain }
  },
  /** Two soft walls in a row: down one side and back up the other. */
  snake(r: Rng): Idea {
    const s = pick(r, [-1, 1]), w = river(r, s, 104, 110, 14, 18), big = between(r, 17, 22), x = 50 + s * between(r, 14, 26), c = v(x - s * (big - 4), w.top - between(r, 12, 18)), far = v(c.x - s * between(r, 26, 36), c.y - between(r, 8, 24)), small = between(r, 14, 20)
    const span = between(r, 90, 130), one = s < 0 ? arc(c, big, 172, 172 + span) : arc(c, big, 8, 8 - span), two = s < 0 ? arc(far, small, 200, 200 - between(r, 90, 170)) : arc(far, small, -20, -20 + between(r, 90, 170))
    return { h: { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), zones: [w.zone], curbs: [one, two], bridges: [bridge(x, w.y, w.wide, 15)] }, at: v(x, w.y), must: U.bridge | U.curb, kind: U.curb, low: w.top - 9, plain: (q, hit) => ({ bridges: [bridge(x, w.y, w.wide, 15), ...w.plain(q, hit).bridges!] }), gate: w.gate }
  },
  /** Jump on to a side slope that rolls into a hollow. */
  halfmoon(r: Rng): Idea {
    const s = pick(r, [-1, 1]), w = river(r, s, 92, 100, 18, 26), ramp = v(50 + s * between(r, 12, 28), w.low + 11), c = v(50 - s * between(r, 0, 24), w.top - between(r, 32, 46))
    return { h: { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), zones: [w.zone], ramps: [{ c: ramp, w: 19, h: 12, angle: UP - rad(s * between(r, 0, 28)) }], hills: [{ c, r: between(r, 18, 24), push: -between(r, 90, 170) }, { c: v(c.x + s * between(r, 38, 46), c.y + between(r, -14, 6)), r: between(r, 13, 17), push: between(r, 120, 200) }] }, at: ramp, must: U.jump | U.slope, kind: U.jump, low: w.top - 9, plain: w.plain, gate: w.gate }
  },
  /** A soft-sided ice slide into the bell of an ellipse. */
  trumpet(r: Rng): Idea {
    const s = pick(r, [-1, 1]), w = river(r, s, 96, 104, 18, 24), a = v(50 + s * between(r, 14, 28), w.low + between(r, 6, 9)), b = v(50 + s * between(r, -8, 20), w.top - between(r, 6, 9)), q = v(b.x - s * between(r, 14, 34), between(r, 36, 56))
    return { h: { ...blank, tee: teeNear(r), cup: q, outline: room(r), zones: [w.zone], chutes: [{ ...slide(a, UP, b, UP + rad(s * between(r, -30, 30)), between(r, 13, 16)), soft: true }], curbs: [echo(v(b.x, b.y - 4), q, between(r, 9, 16), -between(r, 40, 90), between(r, 40, 90))] }, at: v(a.x, a.y - 2), must: U.chute | U.mirror, kind: U.chute, low: w.top - 9, plain: w.plain, gate: w.gate }
  },
  /** Trapdoors in time with a sliding block on the far shore. */
  heist(r: Rng): Idea {
    const s = pick(r, [-1, 1]), w = river(r, s, 94, 102, 18, 24), x = 50 + s * between(r, 12, 24), period = between(r, 4, 5), y = w.top - between(r, 18, 28), l = between(r, 7, 10), k = between(r, 8, 13)
    return { h: { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), zones: [w.zone], traps: [{ ...bridge(x, w.y, w.wide, between(r, 18, 23)), period, phase: 0 }], sliders: [{ a: v(x - l, y), b: v(x + l, y), r: 2.5, move: v(k, 0), period, phase: between(r, 0, 6) }] }, at: v(x, w.y), must: U.trap | U.slider, kind: U.trap, low: y - 8, plain: w.plain, gate: w.gate }
  },
  /** Bounce off a kicker into the ring on the wall side. */
  bankheist(r: Rng): Idea {
    const s = pick(r, [-1, 1]), w = river(r, s), k = v(50 + s * between(r, 26, 36), w.low + between(r, 12, 26)), a = v(50 + s * between(r, -10, 8), w.low + between(r, 12, 18)), b = v(50 + s * between(r, -28, 28), w.top - between(r, 14, 32))
    const tee = teeNear(r), i = Math.atan2(k.y - tee.y, k.x - tee.x), o = Math.atan2(a.y - k.y, a.x - k.x), nx = Math.cos(o) - Math.cos(i), ny = Math.sin(o) - Math.sin(i), face = Math.atan2(ny, nx) + Math.PI / 2
    return { h: { ...blank, tee, cup: v(0, 0), outline: room(r), zones: [w.zone], bumpers: [{ ...bar(k, between(r, 6, 8), face), r: 2.8 }], portals: [{ a, b, r: 8.5 }] }, at: k, must: U.portal, kind: U.portal, low: w.top - 9, plain: w.plain, gate: w.gate }
  },
  /** Fired out of a cannon past a magnet, or into a hollow that gathers the ball. */
  asteroid(r: Rng): Idea { return blast(r, 'magnet') },
  crater(r: Rng): Idea { return blast(r, 'hollow') },
  /** Down a pipe under the lake and out into the wind. */
  geyser(r: Rng): Idea {
    const s = pick(r, [-1, 1]), w = river(r, s, 92, 102), to = v(50 + s * between(r, -10, 26), w.top - between(r, 8, 12)), from = v(50 + s * between(r, 14, 32), w.low + between(r, 11, 17)), deep = between(r, 28, 38)
    return { h: { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), zones: [w.zone, arrows(50, w.top - 16 - deep / 2, 90, deep, pick(r, [0, Math.PI]), between(r, 90, 160))], pipes: [{ from, to, angle: UP + rad(between(r, -35, 35)) }] }, at: from, must: U.pipe | U.slope, kind: U.pipe, low: w.top - 14, plain: w.plain, gate: w.gate }
  },
  /**
   * Smash the window, and a curved mirror sends the ball home. The window is well off to the side, or the
   * ball has to come off a side wall first. Straight ahead was too obvious, so the cup isn't behind the window.
   */
  showroom(r: Rng): Idea {
    const s = pick(r, [-1, 1]), tee = teeNear(r), y = between(r, 88, 106), half = between(r, 11, 15), bank = r() < 0.6
    // Coming off a wall loses some sideways speed, so the ball seems to come from a point this far beyond it.
    const side = 50 - s * (45 - BALL_R), from = bank ? v(side + (side - tee.x) * (1 - T.bounceLoss), tee.y) : tee
    const x = 50 + s * between(r, bank ? -12 : 14, 27), at = bank ? v(side, tee.y - ((tee.y - y) * (side - tee.x)) / (side - tee.x + (side - x) / (1 - T.bounceLoss))) : v(x, y)
    const cup = v(50 - s * between(r, -4, 30), between(r, 26, 66))
    return { h: { ...blank, tee, cup, outline: room(r), panes: [{ a: v(x - half, y), b: v(x + half, y), r: 1.4 }], curbs: [echo(from, cup, between(r, 9, 22), -between(r, 25, 95), between(r, 25, 95))], walls: fence(y, [{ x, half }]) }, at, must: U.pane | U.mirror, kind: U.pane, low: y - 14, plain: wall(y, x, half, s), gate: { y, s: 0 } }
  },
  /** A rail that lets go on to ice, so the ball glides a long way. */
  icerail(r: Rng): Idea {
    const s = pick(r, [-1, 1]), w = river(r, s, 94, 104), a = v(50 + s * between(r, 14, 30), w.low + between(r, 10, 14)), deep = between(r, 26, 38)
    return { h: { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), zones: [w.zone, ice(w.top - 16 - deep / 2, deep)], grinds: [grind(a, UP + rad(s * between(r, -20, 20)), v(50 + s * between(r, -20, 24), w.top - 10), UP + rad(between(r, -45, 45)), pick(r, [-1, 1]) * between(r, 7, 10))], hills: [{ c: v(between(r, 28, 72), w.top - between(r, 34, 50)), r: between(r, 14, 19), push: between(r, 70, 130) }] }, at: a, must: U.grind | U.slope, kind: U.grind, low: w.top - 12, plain: w.plain, gate: w.gate }
  },
}
/** A cannon over the lake, landing by something that bends the ball. */
function blast(r: Rng, into: 'magnet' | 'hollow'): Idea {
  const s = pick(r, [-1, 1]), w = river(r, s, 90, 98, 20, 26), c = v(50 + s * between(r, 14, 30), w.low + between(r, 13, 18)), land = v(50 + s * between(r, -14, 26), w.top - between(r, 12, 20)), k = v(land.x - s * between(r, 8, 24), land.y - between(r, 16, 30))
  const h: Draft = { ...blank, tee: teeNear(r), cup: v(0, 0), outline: room(r), zones: [w.zone], cannons: [cannon(c, land)], ...(into === 'magnet' ? { magnets: [{ c: k, r: between(r, 28, 36), push: between(r, 260, 420) }] } : { hills: [{ c: k, r: between(r, 20, 26), push: -between(r, 80, 160) }] }) }
  return { h, at: c, must: U.cannon | (into === 'magnet' ? U.magnet : U.slope), kind: U.cannon, low: w.top - 9, plain: w.plain, gate: w.gate }
}

/** A way across: what it's made of, where it lets the ball go, and which way that heads. */
interface Way { h: Partial<Draft>; at: Vec; bit: number; exit: Vec; dir: number; low: number; plain: Idea['plain']; gate: { y: number; s: number } }
type Across = (r: Rng, s: number, tee: Vec) => Way
const overLake = (build: (r: Rng, s: number, w: ReturnType<typeof river>, tee: Vec) => Omit<Way, 'low' | 'plain' | 'gate'>, low = 90, high = 102): Across => (r, s, tee) => {
  const w = river(r, s, low, high, 18, 27), b = build(r, s, w, tee)
  return { ...b, h: { ...b.h, zones: [w.zone] }, low: w.top - 9, plain: w.plain, gate: w.gate }
}
const throughFence = (build: (r: Rng, y: number, x: number, half: number) => Partial<Draft>, bit: number, deep = 0): Across => (r, s, tee) => {
  const y = between(r, 88, 104), x = 50 + s * between(r, 8, 26), half = deep ? between(r, 9, 11) : between(r, 11, 15), hole = deep ? half + MILL_SIDE - 1 : half, line = y - deep / 2
  return { h: { ...build(r, y, x, half), walls: fence(line, [{ x, half: hole }]) }, at: v(x, y), bit, exit: v(x, y - deep - 4), dir: Math.atan2(y - tee.y, x - tee.x), low: y - deep - 12, plain: wall(line, x, hole, s), gate: { y: line, s: -s } }
}
/** Hangs so the ball swings through `at`, across a lane heading `dir`, with its post off to the side. */
function wrecker(r: Rng, at: Vec, dir: number): Wrecker {
  const len = between(r, 22, 30), back = dir + pick(r, [-1, 1]) * rad(between(r, 28, 65)), c = step(at, back, len)
  return { c, len, r: between(r, 5.2, 6.6), angle: back + Math.PI, swing: rad(between(r, 34, 55)), period: between(r, 3.4, 4.8), phase: 0 }
}
const step = (p: Vec, a: number, d: number) => v(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d)
/** A bar at `c` that turns a ball coming from `from` toward `to`. */
function toward(from: Vec, c: Vec, to: Vec, l: number) {
  const a = Math.atan2(c.y - from.y, c.x - from.x), b = Math.atan2(to.y - c.y, to.x - c.x)
  return bar(c, l, Math.atan2(Math.sin(a) + Math.sin(b), Math.cos(a) + Math.cos(b)))
}
/** Half a gap in a fence, to the middle of its rounded ends, that only a shrunken ball fits through. */
const TIGHT = 5.05
const ACROSS: Record<string, Across> = {
  seesaw: overLake((r, s, w, tee) => { const c = v(50 + s * between(r, 6, 26), w.y), dir = UP + rad(between(r, -20, 20)); void tee; return { h: { seesaws: [{ c, w: between(r, 14, 17), h: w.wide / Math.cos(dir - UP) + 9, angle: dir, push: between(r, 260, 420) }] }, at: step(c, dir, -w.wide / 2 - 4), bit: U.seesaw, exit: step(c, dir, w.wide / 2 + 5), dir } }),
  /** A gap in the fence with a wrecking ball swinging across just behind it. */
  crane: (r, s, tee) => { const y = between(r, 96, 108), x = 50 + s * between(r, 4, 20), half = between(r, 10, 14), dir = Math.atan2(y - tee.y, x - tee.x); return { h: { walls: fence(y, [{ x, half }]), wreckers: [wrecker(r, v(x + between(r, -3, 3), y - between(r, 15, 19)), dir)] }, at: v(x, y), bit: U.slider, exit: v(x, y - 24), dir, low: y - 26, plain: wall(y, x, half, s), gate: { y, s: -s } } },
/** Shallows across a deep lake: the right line isn't enough without the speed to skip all the way. */
  skip: (r, s, tee) => { const w = river(r, s, 90, 100, 28, 40), x = 50 + s * between(r, 4, 24), c = v(x, w.y); return { h: { zones: [w.zone, { ...w.zone, c, w: between(r, 17, 26), skip: true }] }, at: c, bit: U.skip, exit: v(x, w.top - 6), dir: Math.atan2(w.y - tee.y, x - tee.x), low: w.top - 9, plain: w.plain, gate: w.gate } },
  carousel: overLake((r, s, w, tee) => { const big = w.wide / 2 + between(r, 5, 9), c = v(50 + s * between(r, 8, 20), w.y), spin = pick(r, [-1, 1]) * between(r, 7, 12), dir = Math.atan2(w.y - tee.y, c.x - tee.x) + Math.sign(spin) * 0.35; return { h: { discs: [{ c, r: big, spin }] }, at: c, bit: U.disc, exit: step(c, dir, big + 4), dir } }),
/** Nearly straight ahead: the ball bounces off, comes back off the wall behind the tee, and goes through where the bricks were. */
  bricks: (r, _, tee) => { const y = between(r, 92, 112), x = tee.x + between(r, -9, 9), half = between(r, 12, 16), s = Math.sign(x - 50) || 1; return { h: { panes: [{ a: v(x - half, y), b: v(x + half, y), r: 2, brick: true }], walls: fence(y, [{ x, half }]) }, at: v((x + tee.x) / 2, y), bit: U.brick | U.gap, exit: v(x, y - 5), dir: UP, low: y - 12, plain: wall(y, x, half, s), gate: { y, s: 0 } } },
  jump: overLake((r, s, w, tee) => { const c = v(50 + s * between(r, 10, 28), w.low + 11), dir = Math.atan2(c.y - tee.y, c.x - tee.x) * 0.5 + (UP + rad(between(r, -20, 20))) * 0.5; return { h: { ramps: [{ c, w: 19, h: 12, angle: dir }] }, at: c, bit: U.jump, exit: step(c, dir, w.wide + 24), dir } }),
  portal: overLake((r, s, w, tee) => { const a = v(50 + s * between(r, 12, 32), w.low + between(r, 13, 20)), b = v(50 + s * between(r, -30, 30), w.top - between(r, 13, 24)); return { h: { portals: [{ a, b, r: between(r, 7, 8.5) }] }, at: a, bit: U.portal, exit: b, dir: Math.atan2(a.y - tee.y, a.x - tee.x) } }),
  pipe: overLake((r, s, w) => { const from = v(50 + s * between(r, 14, 32), w.low + between(r, 11, 17)), to = v(50 + s * between(r, -12, 28), w.top - between(r, 8, 12)), dir = UP + rad(between(r, -35, 35)); return { h: { pipes: [{ from, to, angle: dir }] }, at: from, bit: U.pipe, exit: to, dir } }),
  rail: overLake((r, s, w) => { const a = v(50 + s * between(r, 14, 30), w.low + between(r, 10, 14)), b = v(50 + s * between(r, -16, 26), w.top - 10), dir = UP + rad(between(r, -45, 45)); return { h: { grinds: [grind(a, UP + rad(s * between(r, -20, 20)), b, dir, r() < 0.5 ? pick(r, [-1, 1]) * between(r, 7, 10) : 0)] }, at: a, bit: U.grind, exit: b, dir } }),
  slide: overLake((r, s, w) => { const a = v(50 + s * between(r, 14, 28), w.low + between(r, 6, 9)), b = v(50 + s * between(r, -8, 26), w.top - between(r, 6, 9)), dir = UP + rad(between(r, -45, 45)); return { h: { chutes: [{ ...slide(a, UP, b, dir, between(r, 13, 16)), soft: true }] }, at: v(a.x, a.y - 2), bit: U.chute, exit: b, dir } }),
  cannon: overLake((r, s, w) => { const c = v(50 + s * between(r, 14, 30), w.low + between(r, 13, 18)), to = v(50 + s * between(r, -14, 28), w.top - between(r, 12, 20)); return { h: { cannons: [cannon(c, to)] }, at: c, bit: U.cannon, exit: to, dir: Math.atan2(to.y - c.y, to.x - c.x) } }),
  pads: (r, s) => {
    const low = between(r, 112, 118), hop = between(r, 29, 38), c = v(50 + s * between(r, 10, 28), low + 11), dir = UP - rad(s * between(r, 0, 24)), pad = step(c, dir, hop - 6), wide = low - pad.y + between(r, 12, 15), y = low - wide / 2
    const plain: Idea['plain'] = (q, hit) => ({ bridges: [walled(hit?.x ?? 50 - s * between(q, 20, 34), y, wide, between(q, 11, 16), hit?.tilt ?? rad(between(q, -14, 14)))] })
    return { h: { zones: [lake(y, wide)], ramps: [{ c, w: 20, h: 12, angle: dir }], trampolines: [{ c: pad, r: between(r, 8.5, 10) }] }, at: c, bit: U.trampoline, exit: step(pad, dir, hop), dir, low: low - wide - 9, plain, gate: { y, s: -s } }
  },
  turner: overLake((r, s, w) => { const t = spin(r, 50 + s * between(r, 4, 16), w.y, w.wide, rad(between(r, 14, 24))); return { h: { turners: [{ ...t, period: between(r, 6.5, 8.5) }] }, at: v(t.c.x, w.low), bit: U.turner, exit: v(t.c.x, w.top - 6), dir: UP } }),
  trap: overLake((r, s, w, tee) => { const x = 50 + s * between(r, 12, 26); return { h: { traps: [{ ...bridge(x, w.y, w.wide, between(r, 18, 23)), period: between(r, 4, 5), phase: 0 }] }, at: v(x, w.y), bit: U.trap, exit: v(x, w.top - 4), dir: Math.atan2(w.y - tee.y, x - tee.x) } }),
  window: throughFence((_, y, x, half) => ({ panes: [{ a: v(x - half, y), b: v(x + half, y), r: 1.4 }] }), U.pane),
  /** Too big for the hole in the fence, until a mushroom shrinks it. */
  burrow: (r, s, tee) => {
    const y = between(r, 88, 104), x = 50 + s * between(r, 4, 28), k = between(r, 0.4, 0.72), c = v(tee.x + (x - tee.x) * k + between(r, -4, 4), tee.y + (y - tee.y) * k)
    return { h: { walls: fence(y, [{ x, half: TIGHT }]), mushrooms: [{ c, r: between(r, 6, 7.5) }] }, at: v(x, y), bit: U.mushroom, exit: v(x, y - 5), dir: Math.atan2(y - tee.y, x - tee.x), low: y - 12, plain: wall(y, x, TIGHT, s), gate: { y, s: -s } }
  },
  /** A ball sits in the gap, so the only way through is to knock it out of the way. */
  rack: (r, s, tee) => {
    const y = between(r, 88, 106), x = 50 + s * between(r, 4, 26), heavy = r() < 0.5, big = heavy ? 3.6 : between(r, 6, 7.5), half = big + between(r, 4.5, 7)
    return { h: { walls: fence(y, [{ x, half }]), balls: [{ c: v(x, y), r: big, weight: heavy ? 1 : 0.2 }] }, at: v(x, y), bit: U.knock, exit: v(x, y - 5), dir: Math.atan2(y - tee.y, x - tee.x), low: y - 12, plain: wall(y, x, half, s), gate: { y, s: -s } }
  },
  /** A gap to aim through, with a hoop turning behind it. */
  hoop: (r, s, tee) => {
    const y = between(r, 106, 116), x = 50 + s * between(r, 2, 20), half = between(r, 9, 13), big = between(r, 14, 17), dir = Math.atan2(y - tee.y, x - tee.x), c = step(step(v(x, y), dir, big + between(r, 10, 20)), dir + Math.PI / 2, pick(r, [-1, 1]) * between(r, 0.3, 0.75) * big)
    return { h: { walls: fence(y, [{ x, half }]), hoops: [{ c, r: big, gap: Math.PI / 2, period: pick(r, [-1, 1]) * between(r, 8, 10), phase: between(r, 0, Math.PI * 2), sticky: true }] }, at: v(x, y), bit: U.hoop, exit: v(c.x, c.y - big - 6), dir, low: y - 12, plain: wall(y, x, half, s), gate: { y, s: -s } }
  },
  /** A propeller turning just behind a gap. */
  propeller: (r, s, tee) => {
    const y = between(r, 98, 110), x = 50 + s * between(r, 4, 22), half = between(r, 9, 13), len = between(r, 11, 15), c = v(x + between(r, -7, 7), y - len - between(r, 10, 14))
    return { h: { walls: fence(y, [{ x, half }]), spinners: [{ c, arms: 2, len, r: 2, speed: between(r, 0.7, 1.2) * pick(r, [-1, 1]), phase: 0 }] }, at: v(x, y), bit: U.spinner, exit: v(c.x, c.y - len - 3), dir: Math.atan2(y - tee.y, x - tee.x), low: c.y - len - 3, plain: wall(y, x, half, s), gate: { y, s: -s } }
  },
  /** The straight way to the gap is blocked, but a bumper off to the side sends the ball through. */
  bumper: (r, s, tee) => {
    const y = between(r, 84, 98), x = 50 + s * between(r, 2, 26), half = between(r, 8, 12), gap = v(x, y), c = v(tee.x + pick(r, [-1, 1]) * between(r, 18, 40), between(r, y + 16, 136)), walls = [hood(r, (tee.x + x) / 2 + between(r, -3, 3), y + between(r, 14, 24))]
    return { h: { walls: [...fence(y, [{ x, half }]), ...walls], bumpers: [{ ...toward(tee, c, gap, between(r, 6, 9)), r: 2.8 }] }, at: c, bit: U.bumper, exit: v(x, y - 5), dir: Math.atan2(y - c.y, x - c.x), low: y - 12, plain: (q, hit) => ({ walls: [...wall(y, x, half, s)(q, hit).walls!, ...walls] }), gate: { y, s: -s } }
  },
  /** A gate that opens once the ball bounces off its button. */
  button: (r, s, tee) => {
    const y = between(r, 84, 98), x = 50 + s * between(r, 2, 26), half = between(r, 9, 12), gap = v(x, y), slide = x > 50 ? -1 : 1, c = v(tee.x + pick(r, [-1, 1]) * between(r, 18, 40), between(r, y + 32, 146)), t = toward(tee, c, v(gap.x - slide * half * 0.45, y), between(r, 6, 9))
    return { h: { walls: fence(y, [{ x, half }]), buttons: [{ c: t.a, to: t.b, r: 2.5 }], gates: [{ a: v(x - half, y), b: v(x + half, y), r: 2, move: v(slide * (half * 2 + 1), 0), button: 0 }] }, at: c, bit: U.button, exit: v(x, y - 5), dir: Math.atan2(y - c.y, x - c.x), low: y - 12, plain: wall(y, x, half, s), gate: { y, s: -s } }
  },
  /** Roll over a button on the grass and a bridge slides across to where the ball is going. */
  plate: overLake((r, s, w, tee) => {
    const x = 50 + s * between(r, 4, 22), away = pick(r, [-1, 1]) * between(r, 13, 19), k = between(r, 0.28, 0.45), c = v(tee.x + (x - tee.x) * k, tee.y + (w.low - tee.y) * k), dir = Math.atan2(w.y - tee.y, x - tee.x)
    return { h: { buttons: [{ c, r: 4.5 }], bridges: [{ ...bridge(x + away, w.y, w.wide, between(r, 16, 20)), move: v(-away, 0), button: 0 }] }, at: v(x + away * 0.35, w.y), bit: U.button, exit: v(x, w.top - 5), dir }
  }),
  door: throughFence((_, y, x, half) => ({ doors: [{ a: v(x - half, y), b: v(x + half, y), angle: UP }] }), U.door),
  mill: throughFence((r, y, x, half) => ({ mills: [{ c: v(x, y), half, deep: 24, len: between(r, 17, 20), arms: 4, speed: between(r, 0.55, 0.8) * pick(r, [-1, 1]), phase: 0 }] }), U.mill, 24),
}
/** What happens on the far side. Placed just past where the ball comes out. */
const FINISH: Record<string, (r: Rng, w: Way) => { h: Partial<Draft>; bit: number; cup?: Vec }> = {
  magnet: (r, w) => { const k = pick(r, [-1, 1]), c = step(step(w.exit, w.dir, between(r, 16, 28)), w.dir + (k * Math.PI) / 2, between(r, 12, 24)); return { h: { magnets: [{ c, r: between(r, 28, 36), push: between(r, 260, 420) }] }, bit: U.magnet } },
  hollow: (r, w) => { const c = step(step(w.exit, w.dir, between(r, 18, 34)), w.dir + Math.PI / 2, between(r, -16, 16)); return { h: { hills: [{ c, r: between(r, 19, 26), push: -between(r, 80, 160) }] }, bit: U.slope } },
  hill: (r, w) => { const c = step(step(w.exit, w.dir, between(r, 20, 34)), w.dir + Math.PI / 2, between(r, -14, 14)); return { h: { hills: [{ c, r: between(r, 15, 21), push: between(r, 120, 220) }] }, bit: U.slope } },
  wind: (r, w) => { const deep = between(r, 24, 36), y = Math.min(w.exit.y - 6, w.gate.y - 24) - deep / 2; return { h: { zones: [arrows(50, y, 90, deep, pick(r, [0, Math.PI]), between(r, 90, 165))] }, bit: U.slope } },
  mirror: (r, w) => { const cup = v(between(r, 26, 74), between(r, 32, 54)); return { h: { curbs: [echo(w.exit, cup, between(r, 9, 17), -between(r, 40, 90), between(r, 40, 90))] }, bit: U.mirror, cup } },
  curl: (r, w) => ({ h: { curbs: [carry(r, w.exit.x, pick(r, [-1, 1]), w.exit.y - 3)] }, bit: U.curb }),
  bumper: (r, w) => { const c = step(w.exit, w.dir, between(r, 22, 40)); return { h: { bumpers: [{ ...bar(c, between(r, 8, 12), rad(between(r, 12, 60) * pick(r, [-1, 1]))), r: 2.8 }] }, bit: U.bumper } },
  glide: (r, w) => { const deep = between(r, 26, 36), y = Math.min(w.exit.y - 6, w.gate.y - 24) - deep / 2; return { h: { zones: [ice(y, deep)], hills: [{ c: v(between(r, 28, 72), y + between(r, -10, 6)), r: between(r, 14, 19), push: between(r, 60, 120) }] }, bit: U.slope } },
  goalie: (r, w) => { const c = step(w.exit, w.dir, between(r, 18, 32)), l = between(r, 7, 10); return { h: { sliders: [{ a: v(c.x - l, c.y), b: v(c.x + l, c.y), r: 2.5, move: v(between(r, 9, 14), 0), period: between(r, 3.8, 5), phase: 0 }] }, bit: U.slider } },
  blades: (r, w) => { const c = step(w.exit, w.dir, between(r, 24, 34)); return { h: { spinners: [{ c, arms: 2, len: between(r, 11, 15), r: 2, speed: between(r, 0.8, 1.3) * pick(r, [-1, 1]), phase: 0 }] }, bit: U.spinner } },
  wrecker: (r, w) => ({ h: { wreckers: [wrecker(r, step(w.exit, w.dir, between(r, 14, 34)), w.dir)] }, bit: U.slider }),
  record: (r, w) => { const big = between(r, 14, 20), c = step(step(w.exit, w.dir, between(r, 20, 34)), w.dir + Math.PI / 2, between(r, -10, 10)); return { h: { discs: [{ c, r: big, spin: pick(r, [-1, 1]) * between(r, 7, 12) }] }, bit: U.disc } },
  bricks: (r, w) => { const c = step(w.exit, w.dir, between(r, 16, 40)); return { h: { panes: [{ ...bar(c, between(r, 7, 13), rad(between(r, -60, 60))), r: 2, brick: true }] }, bit: U.brick | U.gap } },
  /** Hit it off centre and the two part at about a right angle. Hit it dead on and yours nearly stops. */
  eight: (r, w) => ({ h: { balls: [{ c: step(step(w.exit, w.dir, between(r, 8, 26)), w.dir + Math.PI / 2, between(r, -5, 5)), r: 3.6, weight: 1 }] }, bit: U.knock }),
  beach: (r, w) => ({ h: { balls: [{ c: step(step(w.exit, w.dir, between(r, 12, 30)), w.dir + Math.PI / 2, between(r, -7, 7)), r: between(r, 6.5, 8), weight: 0.2 }] }, bit: U.knock }),
  /** A record with dishes riding on it. The ball has to curve through between them. */
  susan: (r, w) => { const big = between(r, 17, 21), c = step(step(w.exit, w.dir, between(r, 24, 34)), w.dir + Math.PI / 2, between(r, -9, 9)); return { h: { discs: [{ c, r: big, spin: pick(r, [-1, 1]) * between(r, 5, 6.5), dishes: { count: 3, at: big * 0.62, r: between(r, 4.2, 5) } }] }, bit: U.disc } },
  /** The gap has to come round to meet the ball. It loops round the inside and out again. */
  hoop: (r, w) => { const big = between(r, 13, 15), c = step(step(w.exit, w.dir, between(r, 27, 36)), w.dir + Math.PI / 2, pick(r, [-1, 1]) * between(r, 0.3, 0.75) * big); return { h: { hoops: [{ c, r: big, gap: Math.PI / 2, period: pick(r, [-1, 1]) * between(r, 8, 10), phase: between(r, 0, Math.PI * 2), sticky: true }] }, bit: U.hoop } },
  /** Nothing more. */
  none: () => ({ h: {}, bit: 0 }),
  prism: (r, w) => ({ h: { prisms: [{ c: step(w.exit, w.dir, between(r, 10, 26)), r: 6.5, spread: rad(between(r, 20, 40)) }] }, bit: U.prism }),
  ring: (r, w) => { const a = step(w.exit, w.dir, between(r, 18, 30)), b = v(between(r, 20, 80), between(r, 26, 66)); return { h: { portals: [{ a, b, r: between(r, 7, 8.5) }] }, bit: U.portal } },
}
/** Pairs that already have a hole, or don't make sense. */
const DONE = ['jump+magnet', 'jump+hollow', 'portal+wind', 'portal+ring', 'pipe+wind', 'rail+magnet', 'rail+wind', 'rail+glide', 'slide+mirror', 'pads+hill', 'trap+goalie', 'window+hill', 'window+mirror', 'door+curl', 'mill+hollow', 'bricks+bricks', 'window+bricks', 'door+record', 'door+bricks', 'door+wrecker', 'crane+wrecker', 'crane+goalie',
  // The same thing twice, or two that share a bit in USED.
  'hoop+hoop', 'hoop+curl', 'hoop+blades', 'hoop+goalie', 'hoop+wrecker', 'hoop+susan', 'crane+susan', 'carousel+susan', 'turner+susan', 'trap+susan', 'mill+susan', 'propeller+susan', 'crane+hoop', 'carousel+hoop', 'turner+hoop', 'trap+hoop', 'mill+hoop', 'propeller+hoop', 'rack+eight', 'rack+beach', 'rack+magnet', 'bumper+bumper', 'bumper+prism', 'propeller+blades', 'propeller+goalie', 'propeller+wrecker', 'button+goalie', 'plate+goalie']
export const PAIRS = Object.keys(ACROSS).flatMap((a) => Object.keys(FINISH).map((f) => `${a}+${f}`)).filter((k) => !DONE.includes(k) && (!k.endsWith('+none') || k === 'hoop+none'))

/** One way across and one finish. */
function mix(r: Rng, pair: string): Idea {
  const [a, f] = pair.split('+'), s = pick(r, [-1, 1]), tee = teeNear(r), w = ACROSS[a](r, s, tee), end = FINISH[f](r, w)
  const h: Draft = { ...blank, tee, cup: end.cup ?? v(0, 0), outline: room(r), ...w.h, ...end.h, zones: [...(w.h.zones ?? []), ...(end.h.zones ?? [])], ...(w.h.discs && end.h.discs && { discs: [...w.h.discs, ...end.h.discs] }), ...(w.h.portals && end.h.portals && { portals: [...w.h.portals, ...end.h.portals] }) }
  return { h, at: w.at, must: w.bit | end.bit, kind: w.bit & U.gap || w.bit, low: w.low, plain: w.plain, gate: w.gate, extra: f === 'none' ? undefined : end.h }
}
/** Takes the finishing pieces away again. */
function without(hole: Hole, extra: Partial<Draft>): Hole {
  return { ...hole, ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== 'zones').map(([k, gone]) => [k, ((hole as unknown as Record<string, unknown[]>)[k] ?? []).filter((x) => !(gone as unknown[]).includes(x))])), zones: hole.zones?.filter((z) => !extra.zones?.includes(z)) }
}
/** Does this shot touch a propeller's blades? Winning by being swatted isn't the plan. */
function swatted(hole: Hole, r: Route) {
  if (!hole.spinners.length && !hole.wreckers && !hole.discs?.some((o) => o.dishes)) return false
  let bounces = 0, hit = false
  shoot(newWorld(hole, T), hole.tee, r.best.angle, r.best.power, r.start + loopTime(hole), (b) => { if (b.bounces > bounces) { bounces = b.bounces; if (hole.spinners.some((o) => Math.hypot(b.x - o.c.x, b.y - o.c.y) < o.len + o.r + 4) || hole.discs?.some((o) => o.dishes && Math.hypot(b.x - o.c.x, b.y - o.c.y) < o.r) || hole.wreckers?.some((o) => { const p = wreckerAt(o, r.start + loopTime(hole) + b.age); return Math.hypot(b.x - p.x, b.y - p.y) < o.r + 5 })) hit = true } })
  return hit
}
type Kind = keyof typeof IDEAS
/** How many walls a shot comes off before it gets to the lake or fence. */
function banks(hole: Hole, r: Route, y: number) {
  let n = -1
  shoot(newWorld(hole, T), hole.tee, r.best.angle, r.best.power, r.start + loopTime(hole), (b) => { if (n < 0 && b.y < y + 12) n = b.bounces })
  return n
}
/** Would this shot go in without the finishing piece? A wrecking ball only has to be in the way for a good part of its swing. */
function needless(hole: Hole, extra: Partial<Draft>, r: { best: { angle: number; power: number }; start: number }) {
  if (extra.wreckers) return blocked(hole, r) < 3
  return shoot(newWorld(without(hole, extra), T), hole.tee, r.best.angle, r.best.power, r.start + loopTime(hole)).sunk
}
/** Out of twelve moments to play a shot, how many are ruined by whatever is moving. */
function blocked(hole: Hole, r: { best: { angle: number; power: number } }) {
  const w = newWorld(hole, T), loop = loopTime(hole)
  return Array.from({ length: 12 }, (_, k) => shoot(w, hole.tee, r.best.angle, r.best.power, (loop * k) / 12)).filter((x) => !x.sunk).length
}

/** How often a decent player sinks one particular shot. */
const chance = (hole: Hole, angle: number, power: number) => rateRoutes(hole, T, [{ cells: 9, angle: 0, power: 0, bounces: 0, best: { angle, power }, odds: 1 }], 1)[0]

/** Put the cup on the path of a shot at the interesting part, wherever a slightly wrong shot still goes in most. */
function place(r: Rng, idea: Idea): { hole: Hole; route: Route } | null {
  const { h, at, must } = idea, fixed = h.cup.x > 0, aim = Math.atan2(at.y - h.tee.y, at.x - h.tee.x), loop = loopTime({ name: '', ...h })
  let best: { hole: Hole; route: Route } | null = null
  const world = newWorld({ ...h, name: '', cup: v(-99, -99) }, T)
  for (let k = 0; k < (h.hoops ? 60 : fixed ? 10 : 14); k++) {
    const angle = aim + between(r, -0.07, 0.07), power = between(r, 0.4, 0.86)
    if (fixed) {
      const hole = { name: '', ...h }
      if (!shoot(newWorld(hole, T), h.tee, angle, power, loop * r()).sunk) continue
      const route = chance(hole, angle, power)
      if ((route.used & must) === must && (!best || route.chance > best.route.chance)) best = { hole, route }
      continue
    }
    const spots: Vec[] = [], slow = between(r, 45, 130), one = h.prisms ? pick(r, [0, 1, 2]) : 0
    shoot(world, h.tee, angle, power, loop * r(), (all) => { const b = one ? all.twins[one - 1] ?? all : all; if (!spots.length && !(one && !all.split) && (b.used & must) === must && b.air <= 0 && b.tube <= 0 && !b.ride && b.bounces <= 3 && b.y < idea.low && Math.hypot(b.vx, b.vy) < slow) spots.push(v(b.x, b.y)) })
    if (!spots.length || !tidy({ ...h, cup: spots[0] })) continue
    const hole = { ...h, name: '', cup: spots[0] }, route = chance(hole, angle, power)
    if (idea.extra && needless(hole, idea.extra, { best: { angle, power }, start: route.start })) continue
    if (hole.wreckers && blocked(hole, { best: { angle, power } }) < 3) continue
    if ((route.used & must) === must && !swatted(hole, route) && (!best || route.chance > best.route.chance)) best = { hole, route }
  }
  return best && best.route.chance >= (h.balls && !idea.gate ? 0.62 : 0.68) ? best : null
}

const share = (hole: Hole) => {
  const w = newWorld(hole, T), loop = loopTime(hole), phases = loop ? 3 : 1
  let wins = 0, shots = 0
  for (let f = 0; f < phases; f++) for (let a = 0; a < 180; a++) for (let p = 0.3; p <= 1; p += 0.05) { shots++; if (shoot(w, hole.tee, a * rad(2), p, (loop * f) / phases).sunk) wins++ }
  return (wins / shots) * 100
}
const onCourse = (h: Draft) => (h.bridges ?? []).every((b) => { const e = (Math.abs(Math.cos(b.angle)) * b.h + Math.abs(Math.sin(b.angle)) * b.w) / 2 + Math.abs(b.move?.x ?? 0); return b.c.x - e > 7 && b.c.x + e < 93 })

/** Room between the plain bridge, wherever it sails, and whatever else crosses the same lake. */
export function crowded(h: Draft) {
  type Span = [number, number]
  const box = (o: { c: Vec; w: number; h: number; angle: number; move?: Vec }): Span => { const e = (Math.abs(Math.cos(o.angle)) * o.h + Math.abs(Math.sin(o.angle)) * o.w) / 2 + Math.abs(o.move?.x ?? 0); return [o.c.x - e, o.c.x + e] }
  const wide = (points: Vec[], pad: number): Span => [Math.min(...points.map((p) => p.x)) - pad, Math.max(...points.map((p) => p.x)) + pad]
  const others = [...[...(h.traps ?? []), ...(h.seesaws ?? []), ...(h.zones ?? []).filter((z) => z.skip)].map(box), ...(h.turners ?? []).map((o): Span => { const e = Math.sin(o.swing ?? 1.5) * o.len + o.w / 2 + 2; return [o.c.x - e, o.c.x + e] }), ...(h.chutes ?? []).map((o) => wide(o.points, o.w / 2))]
  const spots = [...(h.portals ?? []).flatMap((o) => [{ c: o.a, r: o.r }, { c: o.b, r: o.r }]), ...(h.pipes ?? []).flatMap((o) => [{ c: o.from, r: 6 }, { c: o.to, r: 7 }]), ...(h.ramps ?? []).map((o) => ({ c: o.c, r: 10 })), ...(h.cannons ?? []).map((o) => ({ c: o.c, r: 8 })), ...(h.discs ?? [])]
  return (h.bridges ?? []).some((b) => {
    const [l, r] = box(b), reach = b.h / 2 + 1
    return others.some(([x, y]) => x < r + 2 && y > l - 2) || spots.some(({ c, r: big }) => [-1, 0, 1].some((k) => {
      const dx = c.x - b.c.x - (b.move?.x ?? 0) * k, dy = c.y - b.c.y, t = Math.max(-reach, Math.min(reach, dx * Math.cos(b.angle) + dy * Math.sin(b.angle)))
      return Math.hypot(dx - Math.cos(b.angle) * t, dy - Math.sin(b.angle) * t) < big + b.w / 2 + 1
    }))
  })
}

export interface Found { hole: Hole; special: number; plain: number; share: number; note: string }
/** Things that change where the ball is heading. */
const BENDS = U.pad | U.bumper | U.pipe | U.jump | U.slope | U.chute | U.magnet | U.cannon | U.grind | U.turner | U.trampoline | U.curb | U.mirror | U.slider | U.mill | U.trap | U.disc | U.seesaw
/** Hold a finished hole to the targets in docs/levels.md. */
/** Whether the interesting way is the only one: put ! after the pair. */
const ONLY = !!process.argv[2]?.endsWith('!')
function judge(hole: Hole, { kind, must, extra, gate }: Idea, fine: boolean): Omit<Found, 'hole'> | string {
  const loop = loopTime(hole)
  const map = fine ? analyze(hole, T, loop ? 5 : 1) : sketch(hole, T, loop ? 4 : 1, { angles: 360, powers: 25 })
  const routes = rateRoutes(hole, T, map.ways, 14)
  const w = newWorld(hole, T)
  const side = (r: Route) => { let x = 0; shoot(w, hole.tee, r.best.angle, r.best.power, r.start + loop, (b) => { if (!x && b.used & must) x = b.x }); return x > 50 }
  const special = kind ? routes.filter((r) => r.used & kind) : routes.filter((r) => r.used & must && !side(r)), others = routes.filter((r) => !special.includes(r) && (kind || r.used & must))
  const most = (list: Route[]) => Math.max(0, ...list.map((r) => r.chance)), easy = (list: Route[]) => most(list.filter((r) => r.bounces <= 2))
  const a = easy(special), b = easy(others)
  if (a < 0.76) return 'special'
  // Every piece it was built with has to be part of a shot people would pick.
  const whole = special.filter((r) => (r.used & must) === must && r.bounces <= 2 && !swatted(hole, r))
  if (kind && most(whole) < 0.74) return 'spare part'
  if (extra) {
    const star = whole.reduce((x, y) => (y.chance > x.chance ? y : x))
    if (needless(hole, extra, star) || (hole.wreckers && blocked(hole, star) < 3)) return 'spare part'
    // Nor should a simpler shot get in without the finishing piece.
    if (special.some((r) => r.bounces <= 1 && r.chance > 0.6 && needless(hole, extra, r))) return 'finish skipped'
  }
  if (ONLY && b > 0.5) return 'way round'
  if (!ONLY && b < 0.58) return 'plain'
  if (kind && (most(others) > 0.82 || most(others) > a + 0.03)) return 'plain easy'
  // A plain bridge or gap you just aim at is what everyone picks, so it has to need a bank first.
  if (kind && gate && others.some((r) => r.chance > 0.5 && r.bounces <= 2 && banks(hole, r, gate.y) === 0)) return 'aim at it'
  // Rings and glass don't bend the shot, so a straight line through them is still a straight shot.
  if (routes.some((r) => !r.bounces && r.chance > 0.6 && !(r.used & BENDS))) return 'straight'
  // Getting to the interesting part isn't enough: power has to matter too.
  for (const r of special.filter((x) => x.chance > 0.55).slice(0, 4)) {
    let on = 0, sunk = 0
    for (let p = 0.2; p <= 1; p += 0.04) { const shot = shoot(w, hole.tee, r.best.angle, p, r.start + loop); if ((shot.ball.used & must) === must) { on++; if (shot.sunk) sunk++ } }
    if (on > 4 && sunk > on * 0.45) return 'any power'
    if ([0.96, 1].every((p) => shoot(w, hole.tee, r.best.angle, p, r.start + loop).sunk)) return 'full power'
  }
  const all = share(hole)
  if (all < 0.35 || all > 2.8) return 'share'
  const top = [...special].sort((x, y) => y.chance - x.chance)[0], next = [...others].sort((x, y) => y.chance - x.chance)[0]
  return { special: a, plain: b, share: all, note: `special ${Math.round(a * 100)}/${top.bounces}b, plain ${Math.round(b * 100)}/${next?.bounces}b, share ${all.toFixed(1)}%` }
}

/** The hole without its interesting way. */
function bare(hole: Hole, kind: number): Hole {
  return {
    ...hole, portals: undefined, cannons: undefined, ramps: undefined, trampolines: undefined, pipes: undefined, grinds: undefined, chutes: undefined, seesaws: undefined, turners: undefined, traps: undefined, mushrooms: undefined, buttons: undefined, ...(kind === U.hoop && { hoops: undefined }), ...(kind === U.knock && { balls: undefined }),
    ...(kind === U.disc && { discs: undefined }), ...(kind === U.skip && { zones: hole.zones?.filter((z) => !z.skip) }),
    ...((kind === U.pane || kind === U.gap) && { panes: undefined, walls: [...hole.walls, ...(hole.panes ?? []).map((o) => ({ a: o.a, b: o.b, r: o.r }))] }),
  }
}
const rated = (hole: Hole, phases = 3, most = 8) => rateRoutes(hole, T, sketch(hole, T, loopTime(hole) ? phases : 1, { angles: 360, powers: 25 }).ways, most)
/** Is the plain way a fair choice on its own? Quicker than testing the whole hole. */
function plainWorks(hole: Hole, kind: number) {
  const list = rated(bare(hole, kind))
  return list.some((r) => r.bounces <= 2 && r.chance >= 0.58) && list[0].chance <= 0.86
}
/** Take the lake or fence away, and see where shots with a bounce or two would cross it. */
function crossings(hole: Hole, { kind, gate }: Idea): Hit[] {
  if (!gate) return []
  const open: Hole = { ...bare(hole, 0), panes: undefined, walls: [], mills: undefined, wreckers: undefined, doors: undefined, gates: undefined, bridges: undefined, traps: undefined, zones: hole.zones?.filter((z) => z.kind !== 'water') }, w = newWorld(open, T)
  if (!kind) return []
  return rated(open, 2, 16).filter((r) => r.bounces >= 1 && r.bounces <= 2 && r.chance >= 0.62).flatMap((r) => {
    let was: Vec = hole.tee, hit: Hit | null = null
    shoot(w, hole.tee, r.best.angle, r.best.power, r.start, (b) => {
      if (!hit && was.y > gate.y && b.y <= gate.y) hit = { x: b.x, tilt: Math.atan2(b.x - was.x, was.y - b.y), angle: r.best.angle, power: r.best.power }
      was = v(b.x, b.y)
    })
    const h = hit as Hit | null
    return h && Math.abs(h.tilt) < 0.75 && (h.x - 50) * gate.s >= (gate.s ? 5 : 0) ? [h] : []
  })
}

/** One-gimmick holes with no lake or fence: the obstacle itself is what's in the way. */
const FREE: Record<string, (r: Rng) => { h: Partial<Draft>; at: Vec; bit: number; moves?: boolean }> = {
  magnets: (r) => { const n = pick(r, [1, 2, 2]), s = pick(r, [-1, 1]), list = Array.from({ length: n }, (_, i) => ({ c: v(50 + s * (i ? -1 : 1) * between(r, 6, 26), i ? between(r, 40, 62) : between(r, 78, 104)), r: between(r, 28, 38), push: between(r, 260, 440) })); return { h: { magnets: list }, at: step(list[0].c, UP + (s * Math.PI) / 2, -between(r, 12, 22)), bit: U.magnet } },
  hollows: (r) => { const n = pick(r, [1, 2]), s = pick(r, [-1, 1]), list = Array.from({ length: n }, (_, i) => ({ c: v(50 + s * (i ? -1 : 1) * between(r, 4, 20), i ? between(r, 40, 58) : between(r, 82, 104)), r: between(r, 20, 30), push: -between(r, 90, 180) })); return { h: { hills: list }, at: v(list[0].c.x + between(r, -14, 14), list[0].c.y), bit: U.slope } },
  hills: (r) => { const n = pick(r, [2, 3]), s = pick(r, [-1, 1]), list = Array.from({ length: n }, (_, i) => ({ c: v(50 + s * (i % 2 ? -1 : 1) * between(r, 4, 24), 108 - i * between(r, 26, 32)), r: between(r, 15, 21), push: between(r, 130, 220) })); return { h: { hills: list }, at: v(list[0].c.x + between(r, -14, 14), list[0].c.y), bit: U.slope } },
  wind: (r) => { const deep = between(r, 34, 60), y = between(r, 70, 92), d = pick(r, [0, Math.PI]); return { h: { zones: [arrows(50, y, 90, deep, d, between(r, 90, 170))] }, at: v(between(r, 20, 80), y + deep / 2), bit: U.slope } },
  pinwheels: (r) => { const n = pick(r, [2, 3]), s = pick(r, [-1, 1]), k = pick(r, [-1, 1]), list = Array.from({ length: n }, (_, i) => ({ c: v(50 + s * (i % 2 ? -1 : 1) * between(r, 8, 22), 108 - i * between(r, 27, 33)), arms: pick(r, [2, 3]), len: between(r, 12, 17), r: 2, speed: k * (i % 2 ? -1 : 1) * between(r, 0.6, 1), phase: between(r, 0, 3) })); return { h: { spinners: list }, at: v(50 + between(r, -20, 20), 80), bit: 0, moves: true } },
  pendulums: (r) => { const s = pick(r, [-1, 1]), list = [wrecker(r, v(50 + s * between(r, 0, 14), between(r, 88, 102)), UP), wrecker(r, v(50 - s * between(r, 0, 14), between(r, 48, 62)), UP)]; return { h: { wreckers: list }, at: v(50 + between(r, -20, 20), 80), bit: 0, moves: true } },
  bumpers: (r) => { const n = pick(r, [3, 4]), list = Array.from({ length: n }, (_, i) => ({ ...bar(v(between(r, 20, 80), 114 - i * between(r, 20, 26)), between(r, 7, 11), rad(between(r, 15, 65) * pick(r, [-1, 1]))), r: 2.8 })); return { h: { bumpers: list }, at: v((list[0].a.x + list[0].b.x) / 2, (list[0].a.y + list[0].b.y) / 2), bit: U.bumper } },
  records: (r) => { const n = pick(r, [1, 2]), s = pick(r, [-1, 1]), k = pick(r, [-1, 1]), list = Array.from({ length: n }, (_, i) => ({ c: v(50 + s * (i ? -1 : 1) * between(r, 4, 20), i ? between(r, 44, 58) : between(r, 90, 102)), r: between(r, 18, 25), spin: k * (i ? -1 : 1) * between(r, 7, 12) })); return { h: { discs: list }, at: list[0].c, bit: U.disc } },
  prisms: (r) => { const c = v(between(r, 26, 74), between(r, 88, 116)); return { h: { prisms: [{ c, r: 7, spread: rad(between(r, 20, 42)) }] }, at: c, bit: U.prism } },
  curls: (r) => { const s = pick(r, [-1, 1]), y = between(r, 74, 96); return { h: { curbs: [carry(r, 50 + s * between(r, 4, 20), s, y)] }, at: v(50 + s * between(r, 4, 26), y), bit: U.curb } },
  pool: (r) => { const y = between(r, 84, 104), x = between(r, 32, 68), n = pick(r, [1, 3, 3]), gap = 9.5; return { h: { balls: (n === 1 ? [v(x, y)] : [v(x, y), v(x - gap, y - 12), v(x + gap, y - 12)]).map((c) => ({ c, r: 3.6, weight: 1 })) }, at: v(x + between(r, -3, 3), y), bit: U.knock } },
  beachballs: (r) => { const n = pick(r, [2, 3]), s = pick(r, [-1, 1]); const list = Array.from({ length: n }, (_, i) => ({ c: v(50 + s * (i % 2 ? -1 : 1) * between(r, 4, 24), 112 - i * between(r, 22, 30)), r: between(r, 6.5, 8), weight: 0.2 })); return { h: { balls: list }, at: list[0].c, bit: U.knock } },
}
export const SOLO = [...Object.keys(ACROSS), ...Object.keys(FREE)]
const LISTS = ['portals', 'pipes', 'grinds', 'cannons', 'ramps', 'chutes', 'trampolines', 'traps', 'seesaws', 'magnets', 'hills', 'spinners', 'wreckers', 'bumpers', 'discs', 'prisms', 'curbs', 'balls', 'hoops', 'mushrooms', 'panes', 'doors', 'mills'] as const
/** The same obstacle again on the other side, for one more way across. */
function twice(r: Rng, h: Partial<Draft>): Partial<Draft> {
  const dx = between(r, -9, 9), dy = between(r, -2.5, 2.5), at = (p: Vec) => v(100 - p.x + dx, p.y + dy), turn = (a: number) => Math.PI - a, out = { ...h }
  if (h.portals) out.portals = [...h.portals, ...h.portals.map((o) => ({ ...o, a: at(o.a), b: at(o.b) }))]
  if (h.pipes) out.pipes = [...h.pipes, ...h.pipes.map((o) => ({ ...o, from: at(o.from), to: at(o.to), angle: turn(o.angle) }))]
  if (h.grinds) out.grinds = [...h.grinds, ...h.grinds.map((o) => ({ ...o, points: o.points.map(at) }))]
  if (h.cannons) out.cannons = [...h.cannons, ...h.cannons.map((o) => ({ ...o, c: at(o.c), angle: turn(o.angle) }))]
  if (h.ramps) out.ramps = [...h.ramps, ...h.ramps.map((o) => ({ ...o, c: at(o.c), angle: turn(o.angle) }))]
  if (h.trampolines) out.trampolines = [...h.trampolines, ...h.trampolines.map((o) => ({ ...o, c: at(o.c) }))]
  if (h.seesaws) out.seesaws = [...h.seesaws, ...h.seesaws.map((o) => ({ ...o, c: v(at(o.c).x, o.c.y), angle: turn(o.angle) }))]
  return out
}
const LEVELS = [128, 116, 104, 92, 80, 68, 56]
/** Is one gimmick enough here? It needs two really different good shots, with power and timing that matter. */
function judgeSolo(hole: Hole, bit: number, free: boolean, moves: boolean, fine: boolean): Omit<Found, 'hole'> | string {
  const loop = loopTime(hole), w = newWorld(hole, T)
  // A quick look before all the slow work: does aiming at the flag do it?
  const flag = Math.atan2(hole.cup.y - hole.tee.y, hole.cup.x - hole.tee.x)
  for (const off of [-0.02, 0, 0.02]) for (let k = 0; k < (loop ? 4 : 1); k++) { let n = 0; for (let p = 0.24; p <= 1; p += 0.04) if (shoot(w, hole.tee, flag + off, p, (loop * k) / 4).sunk) n++; if (n > 1) return 'aim at the flag' }
  const routes = rateRoutes(hole, T, (fine ? analyze(hole, T, loop ? 5 : 1) : sketch(hole, T, loop ? 3 : 1, { angles: 360, powers: 25 })).ways, 14)
  const nice = routes.filter((r) => r.bounces <= 2 && r.chance >= (hole.balls ? 0.62 : fine ? 0.75 : 0.68))
  if (nice.length < 2) return 'few ways'
  // Two different shots that knock a ball are rare, so with balls one of the ways may leave them alone.
  const good = nice.filter((r) => (!bit || hole.balls || r.used & bit) && !swatted(hole, r))
  if (good.length < 2 || (bit && !good.some((r) => r.used & bit))) return 'gimmick not used'
  if (routes.some((r) => !r.bounces && r.chance > 0.5 && !(r.used & BENDS))) return 'straight'
  if (bit && routes.some((r) => !(r.used & bit) && r.bounces <= 2 && r.chance > (free ? (r.bounces ? 0.74 : 0.45) : 0.5))) return 'way round'
  // Where each shot first gets to a few heights on its way up. Coming back off the wall behind the tee along the same line isn't another way.
  const lane = (r: Route) => {
    const at: number[] = LEVELS.map(() => NaN); let off = 0
    shoot(w, hole.tee, r.best.angle, r.best.power, r.start + loop, (b) => {
      LEVELS.forEach((y, i) => { if (Number.isNaN(at[i]) && b.y < y) at[i] = b.x })
      if (b.y < hole.tee.y && b.y > hole.cup.y) off = Math.max(off, Math.abs(b.x - hole.tee.x - ((hole.cup.x - hole.tee.x) * (hole.tee.y - b.y)) / (hole.tee.y - hole.cup.y)))
    })
    return { at, off }
  }
  const lanes = new Map(routes.filter((r) => r.chance > 0.5).map((r) => [r, lane(r)]))
  // Just aiming at the flag is never the answer.
  if ([...lanes.values()].some((l) => l.off < 8)) return 'aim at the flag'
  const kinds: Route[] = []
  for (const r of good) if (kinds.every((q) => lanes.get(q)!.at.some((x, i) => Math.abs(x - lanes.get(r)!.at[i]) > 12))) kinds.push(r)
  if (kinds.length < 2 || (bit && !kinds.some((r) => r.used & bit))) return 'same shot'
  // Take each piece away: some good shot has to miss it.
  if (moves) { if (kinds.filter((r) => blocked(hole, r) >= 3).length < 2) return 'never in the way' }
  for (const key of LISTS) {
    const list = (hole as unknown as Record<string, unknown[]>)[key]
    if (!list?.length || key === 'doors' || key === 'mills') continue
    for (const one of list) { const less = newWorld({ ...hole, [key]: list.filter((x) => x !== one) }, T); if (moves ? false : good.every((r) => shoot(less, hole.tee, r.best.angle, r.best.power, r.start + loop).sunk)) return 'spare part' }
    if (moves) for (const one of list) { const alone = { ...hole, [key]: [one] } as Hole; if (kinds.every((r) => blocked(alone, r) < 2)) return 'spare part' }
  }
  let ease = 0
  for (const r of kinds.slice(0, 4)) {
    let sunk = 0
    for (let p = 0.2; p <= 1; p += 0.04) if (shoot(w, hole.tee, r.best.angle, p, r.start + loop).sunk) sunk++
    ease = Math.max(ease, sunk / 21)
    if ([0.96, 1].every((p) => shoot(w, hole.tee, r.best.angle, p, r.start + loop).sunk)) return 'full power'
  }
  if (ease > 0.42) return 'any power'
  let open = 9
  if (loop && !(hole.discs && !hole.discs.some((o) => o.dishes)) && !hole.seesaws) {
    const long = kinds.slice(0, 3).map((r) => { let run = 0, best = 0; for (let i = 0; i < 160; i++) { run = shoot(w, hole.tee, r.best.angle, r.best.power, (loop * i) / 80).sunk ? run + 1 : 0; best = Math.max(best, Math.min(run, 80)) } return (best / 80) * loop })
    open = Math.max(...long)
    if (long.filter((x) => x > 0.45).length < 2 || open < 0.6) return 'too quick'
  }
  const all = share(hole)
  if (all < 0.4 || all > 3.2) return 'share'
  return { special: kinds[0].chance, plain: kinds.length, share: all, note: `${kinds.length} ways: ${kinds.slice(0, 5).map((r) => `${Math.round(r.chance * 100)}/${r.bounces}b/${r.cells}`).join(' ')} ease ${Math.round(ease * 100)}% share ${all.toFixed(1)}${loop ? ` open ${open.toFixed(1)}s` : ''}` }
}
/** Search for one-gimmick holes: `npm run blend -- 'portal!' 60`. */
function solo(kind: string, until: number, start: number) {
  const found: Found[] = [], why: Record<string, number> = {}, miss = (k: string) => { why[k] = (why[k] ?? 0) + 1 }
  // With & and a ball after it, that ball waits somewhere past the obstacle: `hills&eight!`.
  const [first, ball] = kind.split('&')
  let drawn = 0
  for (let seed = start * 1_000_000; Date.now() < until && found.length < 8; seed++) {
    const r = rng(seed), s = pick(r, [-1, 1]), tee = teeNear(r), free = FREE[first]?.(r)
    if (free && ball) {
      const heavy = ball === 'eight', c = v(Math.max(14, Math.min(86, free.at.x + between(r, -26, 26))), Math.max(34, free.at.y - between(r, -12, 48)))
      free.h = { ...free.h, balls: [...(free.h.balls ?? []), { c, r: heavy ? 3.6 : between(r, 6.5, 8), weight: heavy ? 1 : 0.2 }] }
      free.bit = free.bit | U.knock
    }
    let h: Draft, idea: Idea
    if (free) {
      // Mostly behind a fence with one gap, so nobody can aim at the flag. Otherwise a wall or two stands around.
      const foot = Math.max(...[...(free.h.magnets ?? []).map((o) => o.c.y + 8), ...(free.h.hills ?? []).map((o) => o.c.y + o.r * 0.5), ...(free.h.spinners ?? []).map((o) => o.c.y + o.len), ...(free.h.discs ?? []).map((o) => o.c.y + o.r), ...(free.h.bumpers ?? []).map((o) => Math.max(o.a.y, o.b.y)), ...(free.h.prisms ?? []).map((o) => o.c.y + 7), ...(free.h.balls ?? []).map((o) => o.c.y + o.r), ...(free.h.zones ?? []).map((o) => o.c.y + o.h / 2), ...(free.h.curbs ?? []).flatMap((o) => o.points.map((q) => q.y)), ...(free.h.wreckers ?? []).map((o) => o.c.y + o.len)]) + between(r, 9, 13)
      const gate = r() < 0.7 && foot < 128 ? fence(foot, [{ x: Math.max(20, Math.min(80, free.at.x + between(r, -18, 18))), half: between(r, 9, 15) }]) : Array.from({ length: pick(r, [1, 2]) }, (_, i) => hood(r, between(r, 26, 74), between(r, 44, 74) + i * 26, between(r, 9, 17)))
      h = { ...blank, tee, cup: v(0, 0), outline: room(r), ...free.h, walls: gate }
      idea = { h, at: free.at, must: free.bit, kind: ball ? U.knock : free.bit, low: 66, plain: () => ({}) }
    } else {
      const w = ACROSS[kind](r, s, tee), both = r() < 0.5 ? twice(r, w.h) : w.h
      h = { ...blank, tee, cup: v(0, 0), outline: room(r), ...both }
      if (h.grinds) h = { ...h, grinds: h.grinds.map((o) => ({ ...o, mouth: 8 })) }
      idea = { h, at: w.at, must: w.bit, kind: w.bit & U.gap || w.bit, low: w.low, plain: w.plain, gate: w.gate }
    }
    drawn++
    const moves = !!free?.moves
    if (![v(50, 30), v(26, 44), v(74, 44)].some((cup) => tidy({ ...h, cup }))) { miss('untidy'); continue }
    const spot = place(r, idea)
    if (!spot) { miss('no shot'); continue }
    if (!onCourse(spot.hole) || crowded(spot.hole)) { miss('no room'); continue }
    let verdict = judgeSolo(spot.hole, idea.kind, !!free, moves, false)
    if (typeof verdict !== 'string') verdict = judgeSolo(spot.hole, idea.kind, !!free, moves, true)
    if (typeof verdict === 'string') { miss(verdict); continue }
    found.push({ hole: spot.hole, ...verdict })
  }
  found.sort((a, b) => b.plain + b.special - (a.plain + a.special))
  console.log(JSON.stringify({ kind, drawn, why, passed: found.length, best: found }))
}
if (process.argv[2] === 'solos') { console.log(SOLO.join('\n')); process.exit() }
if (process.argv[2]?.endsWith('!') && !process.argv[2].includes('+')) { solo(process.argv[2].slice(0, -1), Date.now() + +(process.argv[3] ?? 40) * 1000, +(process.argv[4] ?? 1)); process.exit() }

if (process.argv[2] === 'list') { console.log(PAIRS.join('\n')); process.exit() }
const [asked, seconds = '40', start = '1'] = process.argv.slice(2) as [string, string?, string?], kind = asked.replace('!', '')
const until = Date.now() + +seconds * 1000, found: Found[] = [], why: Record<string, number> = {}
const miss = (reason: string) => { why[reason] = (why[reason] ?? 0) + 1 }
let drawn = 0
for (let seed = +start * 1_000_000; Date.now() < until && found.length < 8; seed++) {
  const r = rng(seed), idea = kind.includes('+') ? mix(r, kind) : IDEAS[kind as Kind](r)
  drawn++
  const { h } = idea
  if (!tidy(h.cup.x ? h : { ...h, cup: v(50, 30) }) && (h.cup.x || !tidy({ ...h, cup: v(26, 44) }) && !tidy({ ...h, cup: v(74, 44) }))) { miss('untidy'); continue }
  const spot = place(r, idea)
  if (!spot) { miss('interesting way'); continue }
  const hits = ONLY ? [] : crossings(spot.hole, idea)
  if (!ONLY && idea.gate && !hits.length) { miss('no plain line'); continue }
  for (let k = 0; k < (ONLY ? 1 : hits.length ? Math.min(40, hits.length * 8) : 6) && Date.now() < until; k++) {
    const beside = ONLY ? {} : idea.plain(r, hits[k % hits.length])
    // A bridge that slides in stays, next to the plain one.
    const hole: Hole = { ...spot.hole, ...beside, ...(spot.hole.bridges && beside.bridges && { bridges: [...spot.hole.bridges, ...beside.bridges] }) }
    if (!onCourse(hole) || !tidy(hole) || crowded(hole)) { miss('no room'); continue }
    // With a known line across, one shot says whether the bridge or gap lets it through.
    const hit = hits[k % hits.length]
    const odds = hit ? chance(hole, hit.angle, hit.power).chance : 0
    if (ONLY ? false : hit ? odds < 0.58 || odds > 0.8 : idea.kind && !plainWorks(hole, idea.kind)) { miss('plain alone'); continue }
    let verdict = judge(hole, idea, false)
    if (typeof verdict !== 'string') verdict = judge(hole, idea, true)
    if (typeof verdict === 'string') { miss(verdict); if (verdict === 'special') break; continue }
    found.push({ hole, ...verdict })
    break
  }
}
found.sort((a, b) => b.special - Math.abs(b.plain - 0.68) - (a.special - Math.abs(a.plain - 0.68)))
console.log(JSON.stringify({ kind: asked, drawn, why, passed: found.length, best: found.slice(0, 5) }))
