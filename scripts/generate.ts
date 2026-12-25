// npm run generate: make new holes, keep the best, and add them to
// src/sim/pack.json as sets of five. Existing holes are never changed.
// `npm run generate` mixes gimmicks into the classic styles; `npm run generate
// new` makes the newer obstacles and `-- ramps` makes ramp holes.
import { execFile } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { angleAt, loopTime, powerAt, rateRoutes, sketch } from '../src/sim/analyze.ts'
import { COURSE, SET } from '../src/sim/course.ts'
import { HOLES } from '../src/sim/holes.ts'
import { type Hole, DEFAULT_TUNING, USED, newWorld, shoot } from '../src/sim/physics.ts'
import { type Style, make } from '../src/sim/recipes.ts'

/** Sets to add, and styles in playing order with seconds to search each. */
const PLANS: Record<string, { sets: number; combo: boolean; styles: [Style, number][] }> = {
  combo: { sets: 3, combo: true, styles: [['zigzag', 16], ['propeller', 36], ['slingshot', 30], ['pinball', 16], ['whisper', 36]] },
  new: {
    sets: 1, combo: false,
    styles: [['bumpers', 40], ['pipes', 12], ['sidewind', 10], ['mousetrap', 12], ['splash', 12], ['volcano', 10], ['shutters', 20], ['frostbite', 10], ['orbit', 10], ['funfair', 18]],
  },
  terrain: { sets: 1, combo: false, styles: [['landslide', 16], ['comet', 20], ['summit', 12]] },
  fields: {
    sets: 1, combo: false,
    styles: [['rapids', 8], ['crossing', 10], ['drawgate', 16], ['rocket', 8], ['moguls', 8], ['waterslide', 10], ['windtunnel', 16], ['icejump', 8], ['pass', 10], ['chute', 10], ['leapfrog', 16], ['hopscotch', 14]],
  },
  tour: {
    sets: 1, combo: false,
    styles: [['moat', 20], ['chimney', 12], ['guard', 20], ['kickback', 12], ['roundabout', 10], ['climb', 16], ['lakepipe', 12], ['detour', 10], ['carousel', 18], ['dunes', 12]],
  },
  rails: { sets: 1, combo: false, styles: [['switchyard', 45], ['railway', 40], ['viaduct', 40]] },
  gadgets: {
    sets: 1, combo: false,
    styles: [['toboggan', 50], ['luge', 50], ['lightswitch', 50], ['trigger', 50], ['drawbridge', 50], ['sandbar', 50], ['windmill', 55], ['compass', 50], ['ferry', 55], ['snowslide', 50]],
  },
  crossings: {
    sets: 1, combo: false,
    styles: [['signals', 55], ['slalom', 50], ['icebreaker', 50], ['gondola', 55], ['bobrun', 50], ['bunker', 50], ['glacier', 50], ['islandhop', 55], ['flipper', 50]],
  },
  rivers: {
    sets: 1, combo: false,
    styles: [['curling', 50], ['delta', 50], ['punchbowl', 50], ['crosswinds', 50], ['iceisland', 50], ['beachhead', 50], ['skijump', 50], ['skater', 55], ['foothill', 50], ['expressway', 50]],
  },
  islands: {
    sets: 1, combo: false,
    styles: [['cannonade', 25], ['broadside', 40], ['howitzer', 40], ['glissade', 40], ['doublejump', 50], ['duet', 30], ['patchwork', 25], ['sandbank', 25], ['harbor', 40], ['icebound', 40], ['craters', 25], ['trident', 25], ['sidehill', 25], ['serpentine', 40]],
  },
  prototypes: { sets: 1, combo: false, styles: [['drawspan', 45], ['turntable', 45], ['trapdoors', 45], ['coaster', 25], ['crossover', 25], ['trampolines', 25], ['wallride', 30]] },
  mixtape: { sets: 1, combo: false, styles: [['millpond', 100], ['ricochet', 100], ['pogo', 100], ['toll', 60], ['pipeline', 60], ['crossbreeze', 60], ['flyover', 60], ['toboggans', 60]] },
  echoes: { sets: 1, combo: false, styles: [['radar', 45], ['mirage', 25], ['megaphone', 25], ['amphitheatre', 25]] },
  ramps: { sets: 1, combo: false, styles: [['moat', 20], ['stunt', 40], ['leapfrog', 16], ['rocket', 14], ['hopscotch', 8]] },
}
/** What fair routes have to use in some styles. Holes with a jump or a lone pipe also need a way that skips it. */
const NEEDED: Partial<Record<Style, number>> = { switchyard: USED.bridge, railway: USED.bridge, viaduct: USED.bridge, chimney: USED.pipe | USED.slope, roundabout: USED.slope, climb: USED.slope, carousel: USED.ground, lakepipe: USED.jump | USED.pipe, detour: USED.bridge, kickback: USED.bumper, bumpers: USED.bumper, landslide: USED.jump | USED.slope, comet: USED.jump | USED.slope, summit: USED.jump | USED.slope, stunt: USED.jump | USED.bumper, rocket: USED.jump | USED.slope, waterslide: USED.pipe | USED.slope, crossing: USED.bridge, pass: USED.bridge, icejump: USED.jump, rapids: USED.slope, moguls: USED.slope, island: USED.jump }
/** Styles where jumping and staying on the ground both have to be fair choices. */
const CHOICE: Style[] = ['leapfrog', 'hopscotch', 'drawgate', 'moat', 'guard', 'dunes']
/** Styles where the new thing and a way that skips it both have to be fair choices. */
const EITHER: Partial<Record<Style, number>> = { toboggan: USED.chute, lightswitch: USED.button, trigger: USED.button, drawbridge: USED.button, sandbar: USED.sand, windmill: USED.mill, ferry: USED.ferry, snowslide: USED.jump,
  slalom: USED.chute, icebreaker: USED.button, gondola: USED.chute, bobrun: USED.chute, bunker: USED.jump, islandhop: USED.chute, flipper: USED.button,
  curling: USED.chute, delta: USED.jump, punchbowl: USED.jump, crosswinds: USED.chute, iceisland: USED.jump, skijump: USED.jump, foothill: USED.chute, expressway: USED.chute,
  cannonade: USED.cannon, broadside: USED.cannon, howitzer: USED.cannon, glissade: USED.chute, doublejump: USED.jump, patchwork: USED.jump, sandbank: USED.jump, harbor: USED.ferry, icebound: USED.jump, craters: USED.chute, trident: USED.jump, serpentine: USED.chute,
  coaster: USED.grind, drawspan: USED.turner, turntable: USED.turner, trampolines: USED.trampoline, wallride: USED.curb,
  pipeline: USED.pipe, millpond: USED.mill, ricochet: USED.cannon, crossbreeze: USED.grind, pogo: USED.trampoline, flyover: USED.jump, toll: USED.curb, toboggans: USED.chute }
/** Styles with one on the left and one on the right, which both have to be fair choices. */
const BOTH: Partial<Record<Style, number>> = { luge: USED.chute, signals: USED.button, glacier: USED.bridge, beachhead: USED.bridge, skater: USED.bridge, duet: USED.bridge, sidehill: USED.bridge, mirage: USED.mirror, megaphone: USED.mirror, amphitheatre: USED.mirror, radar: USED.mirror, crossover: USED.grind, trapdoors: USED.trap }
const [planName = 'combo', only] = process.argv.slice(2) as [string?, Style?]
const plan = PLANS[planName]
const KEEP = Math.max(3, plan.sets)
/** Coarser than the in-game map, to get through more layouts. */
const GRID = { angles: 360, powers: 25 }
const QUICK = { angles: 180, powers: 10 }
/** A route counts if a decent player who picks it sinks it at least this often. */
const FAIR = 0.55

interface Kept { hole: Hole; score: number; note: string }

/** Share of a coarse grid of shots that go in, to throw out hopeless layouts fast. 0 if balls often get stuck. */
function quickShare(hole: Hole) {
  const w = newWorld(hole, DEFAULT_TUNING), loop = loopTime(hole), phases = loop ? 3 : 1
  let wins = 0, shots = 0, slow = 0
  for (let p = 0; p < phases; p++)
    for (let i = 0; i < QUICK.angles; i++)
      for (let j = 1; j < QUICK.powers - 1; j++) {
        const r = shoot(w, hole.tee, angleAt(QUICK, i), powerAt(QUICK, j), (loop * p) / phases)
        if (r.time > 6.5) slow++
        shots++
        if (r.sunk) wins++
      }
  return slow > shots * 0.01 ? 0 : wins / shots
}

const count = (bits: number) => Object.values(USED).filter((b) => bits & b).length
const names = (bits: number) => Object.entries(USED).filter(([, b]) => bits & b).map(([n]) => n).join(' + ')

/** Is it fair, and does it need its gimmicks? Null means reject. */
function judge(hole: Hole, style: Style): Omit<Kept, 'hole'> | null {
  // Timed cannons are slow to test, so make sure of the way round them first.
  if (hole.cannons?.some((o) => o.period)) {
    const still = { ...hole, cannons: [] }
    const round = rateRoutes(still, DEFAULT_TUNING, sketch(still, DEFAULT_TUNING, 1, GRID).ways, 6)
    if (!round.length || round[0].chance < 0.6 || round.some((x) => !x.bounces && x.chance > 0.85)) return null
  }
  const quick = quickShare(hole)
  if (quick < 0.002 || quick > (planName === 'mixtape' ? 0.035 : 0.07)) return null
  const m = sketch(hole, DEFAULT_TUNING, loopTime(hole) ? 5 : 1, GRID)
  const fair = rateRoutes(hole, DEFAULT_TUNING, m.ways, hole.ramps || hole.pipes ? 14 : 8).filter((r) => r.chance >= FAIR)
  if (!fair.length || (hole.spinners.some((s) => s.arms > 2) && fair[0].chance < 0.7)) return null
  // No reliable route may skip everything, and every kind of gimmick must matter.
  // A jump, or a lone pipe, is never the only way through.
  const shortcut = USED.jump | (hole.pipes?.length === 1 ? USED.pipe : 0), choice = CHOICE.includes(style) || !!hole.ramps || hole.pipes?.length === 1
  if (choice) {
    if (new Set(fair.map((r) => !(r.used & shortcut))).size < 2) return null
    // An easy straight shot either way would make the other pointless.
    if (fair.some((r) => !r.bounces && r.chance > 0.9)) return null
  } else if (fair.some((r) => !r.used)) return null
  // Every pipe has to be a real option, even with the others closed.
  const pipes = hole.pipes ?? []
  if (pipes.length > 1 && !pipes.every((p) => {
    const only = { ...hole, pipes: [p] }
    return rateRoutes(only, DEFAULT_TUNING, sketch(only, DEFAULT_TUNING, 1, GRID).ways, 4).some((r) => r.chance >= FAIR)
  })) return null
  const either = EITHER[style]
  if (either) {
    const best = (list: typeof fair) => Math.max(0, ...list.map((r) => r.chance))
    const using = fair.filter((r) => r.used & either)
    // The plain way can't be the easy one, or nobody tries the other.
    if (planName === 'mixtape' && (best(using) < 0.75 || best(fair.filter((r) => !(r.used & either))) > Math.min(0.82, best(using)))) return null
    if (best(using) < 0.65 || best(fair.filter((r) => !(r.used & either))) < 0.6) return null
  }
  // Both have to have a shot you'd really try, not one that needs a string of bounces.
  if (planName === 'prototypes' || planName === 'mixtape' || hole.cannons) {
    const kind = either ?? BOTH[style] ?? 0, plain = fair.filter((r) => r.bounces <= 2 && r.chance >= 0.65)
    if (!plain.some((r) => r.used & kind) || (either && !plain.some((r) => !(r.used & kind)))) return null
    // Nor may one way in make up nearly all the shots that win.
    const area = (using: boolean) => fair.filter((r) => !!(r.used & kind) === using).reduce((sum, r) => sum + r.cells, 0)
    if (either && area(false) < 0.3 * area(true)) return null
  }
  if (style in EITHER || style in BOTH || style === 'compass') if (fair.some((r) => !r.bounces && r.chance > 0.85 && !(r.used & (either ?? 0)))) return null
  // What the button moves has to be what lets the ball in.
  if (hole.buttons) {
    const still = <T extends { move?: { x: number; y: number }; button?: number }>(o: T) => (o.button === undefined ? o : { ...o, move: { x: 0, y: 0 } })
    const dead = newWorld({ ...hole, gates: hole.gates?.map(still), bridges: hole.bridges?.map(still) }, DEFAULT_TUNING)
    if (!fair.some((r) => r.used & USED.button && r.chance > 0.65 && !shoot(dead, hole.tee, r.best.angle, r.best.power).sunk)) return null
  }
  // Getting into a cannon or on to a rail isn't enough: how hard you hit it has to matter too.
  for (const kind of [USED.cannon, USED.grind, USED.curb]) {
    const w = newWorld(hole, DEFAULT_TUNING), into = fair.filter((r) => r.used & kind)
    if (into.some((r) => {
      let on = 0, sunk = 0
      for (let p = 0.2; p <= 1; p += 0.04) {
        const shot = shoot(w, hole.tee, r.best.angle, p, r.start)
        if (shot.ball.used & kind) { on++; if (shot.sunk) sunk++ }
      }
      return sunk > on * 0.4
    })) return null
  }
  const both = BOTH[style]
  if (both) {
    const side = (r: (typeof fair)[0]) => { let x = 0; shoot(newWorld(hole, DEFAULT_TUNING), hole.tee, r.best.angle, r.best.power, 0, (b) => { if (!x && b.used & both) x = b.x }); return x && Math.sign(x - 50) }
    const sides = new Set(fair.filter((r) => r.chance > 0.58).map(side))
    if (!sides.has(-1) || !sides.has(1)) return null
  }
  // The magnet's pull has to be worth using.
  if (style === 'compass') {
    const dead = newWorld({ ...hole, magnets: hole.magnets?.map((m) => ({ ...m, push: 0 })) }, DEFAULT_TUNING)
    if (shoot(dead, hole.tee, fair[0].best.angle, fair[0].best.power).sunk || fair[0].chance < 0.65 || fair.length < 2) return null
  }
  const needed = NEEDED[style] ?? 0, always = needed
  if (choice ? !fair.some((r) => (r.used & needed) === needed) : (fair[0].used & needed) !== needed || fair.some((r) => (r.used & always) !== always)) return null
  const seen = fair.reduce((bits, r) => bits | r.used, 0)
  const has: [keyof typeof USED, unknown[] | undefined][] = [['pad', hole.pads], ['spinner', hole.spinners], ['bumper', hole.bumpers], ['pipe', hole.pipes], ['bridge', hole.bridges], ['jump', hole.ramps], ['chute', hole.chutes], ['button', hole.buttons], ['mill', hole.mills], ['magnet', hole.magnets], ['cannon', hole.cannons], ['grind', hole.grinds], ['turner', hole.turners], ['trap', hole.traps], ['curb', hole.curbs?.filter((o) => !o.mirror)], ['mirror', hole.curbs?.filter((o) => o.mirror)], ['trampoline', hole.trampolines], ['slider', hole.sliders], ['door', hole.doors],
    ['slope', [...(hole.hills ?? []), ...(hole.zones ?? []).filter((z) => z.kind === 'slope')]], ['ground', hole.zones?.filter((z) => z.kind === 'sand' || z.kind === 'ice')]]
  if (has.some(([kind, list]) => list?.length && !(seen & USED[kind]))) return null
  // In mixed holes, at least one route has to chain two gimmicks in a single shot.
  const chain = fair.reduce((a, b) => (count(b.used) > count(a.used) ? b : a))
  if (plan.combo && count(chain.used) < 2) return null
  const safe = fair[0], fast = fair.reduce((a, b) => (b.seconds < a.seconds ? b : a))
  const gamble = safe.seconds - fast.seconds > 0.25 && safe.chance - fast.chance > 0.1
  // Shots nobody can miss are dull.
  const score = count(chain.used) + Math.min(fair.length, 4) * 0.3 + chain.chance + (gamble ? 0.4 : 0) - (safe.chance > 0.96 ? 0.6 : 0)
  return { score, note: `${fair.length} fair routes, safest ${Math.round(safe.chance * 100)}%; best chain ${names(chain.used)} ${Math.round(chain.chance * 100)}%${gamble ? '; faster riskier route' : ''}` }
}

/**
 * Two-part search: make sure the interesting way is good on its own, then try
 * different plain bridges beside it, each tested alone. Far quicker than
 * hoping one random layout gets both right. The plain bridge comes last.
 */
function* withBridges(hole: Hole, style: Style, seed: number) {
  const kind = EITHER[style] ?? 0, rest = hole.bridges?.slice(0, -1) ?? [], plain = hole.bridges?.at(-1)
  if (!plain) { yield hole; return }
  const rate = (h: Hole) => rateRoutes(h, DEFAULT_TUNING, sketch(h, DEFAULT_TUNING, loopTime(h) ? 4 : 1, GRID).ways, 8)
  if (!rate({ ...hole, bridges: rest }).some((x) => x.used & kind && x.bounces <= 2 && x.chance >= 0.75)) return
  const over = hole.zones!.find((z) => z.kind === 'water' && Math.abs(z.c.y - plain.c.y) < 1)!.h, spread = (k: number, n: number) => ((seed * 0.618 + k * n) % 1) * 2 - 1
  let found = 0
  for (let k = 1; k <= 14 && found < 2; k++) {
    const x = plain.c.x + 9 * spread(k, 0.7549), w = 12.5 + 3 * spread(k, 0.5698), tilt = plain.move ? 0 : 0.45 * spread(k, 0.4382), side = Math.sign(plain.c.x - 50)
    const h = (over + 6) / Math.cos(tilt) + w * Math.abs(Math.tan(tilt)), reach = (Math.abs(Math.sin(tilt)) * h + Math.cos(tilt) * w) / 2 + (plain.move?.x ?? 0)
    if (x - reach < 8 || x + reach > 92 || side * (x - 50) < reach + 2) continue
    const b = { ...plain, c: { x, y: plain.c.y }, w, h, angle: -Math.PI / 2 + tilt }
    const alone = rate({ ...hole, bridges: [b], cannons: undefined, grinds: undefined, pipes: undefined, ramps: undefined, trampolines: undefined, chutes: undefined })
    if (!alone.length || alone[0].chance > 0.8 || !alone.some((x) => x.bounces <= 2 && x.chance >= 0.62)) continue
    found++
    yield { ...hole, bridges: [...rest, b] }
  }
}

function search(style: Style) {
  const kept: Kept[] = []
  const until = Date.now() + Object.fromEntries(plan.styles)[style] * 1000
  let tried = 0
  // Carry on from seeds not used by earlier runs.
  for (let seed = COURSE.length * 10_000; Date.now() < until; seed++) {
    const hole = make(style, seed, plan.combo)
    if (!hole) continue
    tried++
    for (const h of planName === 'mixtape' ? withBridges(hole, style, seed) : [hole]) {
      const verdict = judge(h, style)
      if (verdict) kept.push({ hole: h, ...verdict })
    }
  }
  kept.sort((a, b) => b.score - a.score)
  const best: Kept[] = []
  // One of each kind of layout first, then fill up with the next best.
  const kind = ({ hole: h }: Kept) => [h.spinners.map((s) => s.arms), h.pads.length, h.walls.length].join('|')
  for (const varied of [true, false])
    for (const k of kept)
      if (best.length < KEEP && !best.includes(k) && !(varied && best.some((b) => kind(b) === kind(k)))) best.push(k)
  return { tried, passed: kept.length, best }
}

if (only) console.log(JSON.stringify(search(only)))
else {
  // Longest first, so the work packs evenly.
  const styles = [...plan.styles].sort((a, b) => b[1] - a[1]).map(([style]) => style)
  const found = {} as Record<Style, Kept[]>
  const next = async () => {
    for (let style = styles.shift(); style; style = styles.shift()) {
      const out = await new Promise<string>((ok, fail) => execFile(process.execPath, [...process.execArgv, import.meta.filename, planName, style!], { maxBuffer: 1e8 }, (e, text) => (e ? fail(e) : ok(text))))
      const r = JSON.parse(out) as ReturnType<typeof search>
      found[style] = r.best
      console.log(`${style}: kept ${r.best.length} of ${r.passed} good from ${r.tried} tried`)
      for (const b of r.best) console.log(`   ${b.score.toFixed(2)} ${b.note}`)
    }
  }
  await Promise.all(Array.from({ length: Math.min(10, availableParallelism()) }, next))
  const pack: Hole[] = COURSE.slice(HOLES.length)
  const taken = new Set(COURSE.map((h) => h.name))
  const before = pack.length
  for (let s = 0; s < plan.sets; s++) {
    const set = plan.styles.map(([style]) => found[style][s])
    if (!set.every(Boolean)) { console.log('A style found nothing good enough, so this set was skipped.'); continue }
    for (const { hole } of set) {
      let name = hole.name
      for (let i = 2; taken.has(name); i++) name = `${hole.name} ${i}`
      taken.add(name)
      pack.push({ ...hole, name })
    }
  }
  // The game shows these on their own, so nobody has to hunt for them.
  if (pack.length > before) writeFileSync(new URL('../src/sim/fresh.json', import.meta.url), JSON.stringify(pack.slice(before).map((h) => h.name), null, 2) + '\n')
  const short = (_: string, x: unknown) => (typeof x === 'number' ? Math.round(x * 1e4) / 1e4 : x)
  writeFileSync(new URL('../src/sim/pack.json', import.meta.url), JSON.stringify(pack, short).replaceAll('{"name"', '\n{"name"') + '\n')
  console.log(`Added ${(pack.length - before) / SET} sets. Now run npm run shots.`)
}
