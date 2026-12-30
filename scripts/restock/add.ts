// add.ts <how many> <folder of measured levels>: pick an even spread, name them, and put them in New.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { COURSE } from '../../src/sim/course.ts'
import type { Hole } from '../../src/sim/physics.ts'
import type { Kept } from './measure.ts'

const [count, folder] = [+process.argv[2], process.argv[3]], LEAST = 20
const PLAIN = ['name', 'tee', 'cup', 'outline', 'walls', 'zones']
type Loose = Record<string, unknown>
const lists = (h: Hole) => Object.entries(h as unknown as Loose).filter((e): e is [string, Loose[]] => !PLAIN.includes(e[0]) && Array.isArray(e[1]) && e[1].length > 0)
function parts(h: Hole) {
  const set = new Set(lists(h).map(([k]) => k))
  if (h.panes?.some((p) => p.brick)) set.add('bricks')
  if (set.delete('balls')) for (const b of h.balls!) set.add(b.weight < 0.5 ? 'beach' : 'eight')
  for (const z of h.zones ?? []) if (z.skip) set.add('skip'); else if (z.kind !== 'water') set.add(z.kind)
  return [...set].sort()
}
const spots = (h: Hole) => lists(h).flatMap(([k, all]) => all.map((o) => [k, (o.c ?? o.at ?? o.from ?? o.a ?? o.p) as { x: number; y: number } | undefined] as const))
/** Nearly the same level: the same pieces, in about the same places. */
function twins(a: Hole, b: Hole) {
  if (parts(a).join() !== parts(b).join() || Math.abs(a.cup.x - b.cup.x) + Math.abs(a.cup.y - b.cup.y) > 24) return false
  const other = spots(b)
  return spots(a).every(([k, p]) => !p || other.some(([j, q]) => j === k && q && Math.abs(p.x - q.x) + Math.abs(p.y - q.y) < 24))
}

// Pick: good shots first, but every obstacle about as often as the others, and no mix of obstacles twice while there are others.
const pool = (readdirSync(folder, { recursive: true }) as string[]).filter((f) => f.endsWith('.json')).sort().flatMap((f) => JSON.parse(readFileSync(`${folder}/${f}`, 'utf8')) as Kept[])
  .filter((c) => !COURSE.some((h) => twins(c.hole, h)))
  .map((c) => ({ ...c, parts: parts(c.hole), good: c.chance + 0.25 * c.second - Math.abs(c.ease - 0.24) * 0.8 - Math.max(0, c.wait - 1.5) * 0.2 - Math.max(0, 0.9 - c.share) * 0.5 }))
console.log(pool.length, 'levels to pick from')
const picked: typeof pool = [], used = new Map<string, number>(), n = (k: string) => used.get(k) ?? 0
while (picked.length < count && pool.length) {
  const score = (c: (typeof pool)[0]) => c.good - 3 * n(c.parts.join('+')) - (0.385 * c.parts.reduce((s, k) => s + n(k), 0)) / Math.max(1, c.parts.length) - 0.1 * Math.max(0, ...c.parts.map(n))
  let at = 0
  for (let i = 1, top = score(pool[0]); i < pool.length; i++) { const s = score(pool[i]); if (s > top) { top = s; at = i } }
  const [c] = pool.splice(at, 1), mix = c.parts.join('+')
  if (n(mix) >= 2 || picked.some((p) => twins(p.hole, c.hole))) continue
  picked.push(c)
  for (const k of new Set([...c.parts, mix])) used.set(k, n(k) + 1)
}
if (picked.length < LEAST) { console.error(`Only ${picked.length} good levels, so nothing is added.`); process.exit(1) }

// Names: a mood, a word for the finish, and a word for the way across.
const MOOD = 'Wild Brave Quiet Lucky Sly Dizzy Sleepy Grand Cheeky Golden Swift Tipsy Crooked Bouncy Hidden Sneaky Tiny Merry Jolly Mellow Clever Curious Gentle Breezy'.split(' ')
const FINISH: Record<string, string> = {
  magnet: 'Iron Compass Copper Steel Lodestone Orbit', hollow: 'Valley Canyon Pebble Meadow Dimple Basin', hill: 'Summit Mountain Ridge Mound Boulder Highland', wind: 'Kite Feather Breeze Gale Sail Dandelion',
  record: 'Vinyl Disco Record Waltz Spinning Jazz', prism: 'Rainbow Crystal Prism Mirror Glitter Sunbeam', curl: 'Seashell Crescent Velcro Ribbon Moon Snail', ring: 'Portal Cosmic Vortex Echo Twilight Galaxy', bricks: 'Brick Chimney Cobble Terracotta Castle Mortar',
  glide: 'Frost Snow Icicle Polar Winter Penguin', wrecker: 'Pendulum Clock Anchor Swinging Bell Lantern', goalie: 'Keeper Hockey Shuttle Sliding Guard Trolley', hoop: 'Lasso Halo Hoop Donut Bagel Bracelet', propeller: 'Windmill Rotor Whirling Blade Dragonfly Fan',
  bumper: 'Pinball Rubber Trampoline Ping Jelly Marshmallow', eight: 'Billiard Marble Cue Eightball Snooker Bowling', beach: 'Beach Sandcastle Parasol Lagoon Coconut Island',
}
const ACROSS: Record<string, string> = {
  seesaw: 'Seesaw Balance Playground Teeter Scale Raft', crane: 'Crossing Shipyard Tower Crane Harbor Workshop', skip: 'Pond Shallows Stream Ripple Creek Puddle', carousel: 'Carousel Merry-Go-Round Turntable Ballroom Parade Spinner', bricks: 'Kiln Rampart Hearth Fortress Courtyard Wall',
  jump: 'Leap Jump Launch Hop Skyway Daredevil', portal: 'Gateway Doorway Passage Mirage Shortcut Teleport', pipe: 'Pipeline Tunnel Drain Plumber Sewer Faucet', rail: 'Railway Express Coaster Monorail Tram Junction', slide: 'Slide Chute Toboggan Flume Slalom Bobsled',
  cannon: 'Cannon Rocket Blast Salute Voyage Fireworks', pads: 'Bounce Springboard Lifeboat Buoy Cushion Splash', turner: 'Swingbridge Turnstile Revolver Drawbridge Pivot Crossroads', trap: 'Trapdoor Cellar Hatch Pitfall Gangplank Dungeon', window: 'Greenhouse Window Showcase Gallery Aquarium Conservatory',
  burrow: 'Burrow Mushroom Thicket Keyhole Den Hideout', rack: 'Break Arcade Doorstop Cork Parlor Lounge', hoop: 'Orbit Roundabout Circuit Racetrack Arena Dial', propeller: 'Airfield Propeller Hangar Runway Garden Farm', bumper: 'Arcade Flipper Boardwalk Funhouse Jukebox Ricochet',
  button: 'Gate Switch Vault Checkpoint Lockbox Doorbell', plate: 'Drawbridge Dock Pier Ferry Wharf Crosswalk', door: 'Door Turnstile Exit Entrance Porch Hallway', mill: 'Mill Bakery Granary Barn Farmhouse Waterwheel',
}
const SPARE = { finish: 'Sunny Cloudy Velvet Honey Pepper Maple', across: 'Corner Garden Lane Avenue Village Harbor' }
const taken = new Set(COURSE.map((h) => h.name)), seen = new Map<string, number>(), times = (k: string) => seen.get(k) ?? 0
function name(kind: string) {
  const [a, f] = kind.replace('!', '').split(/[+&]/), first = (FINISH[f ?? ''] ?? SPARE.finish).split(' '), second = (ACROSS[a] ?? SPARE.across).split(' ')
  const every = first.flatMap((x) => second.flatMap((y) => (x === y ? [] : MOOD.map((m) => ({ text: `${m} ${x} ${y}`, words: [m, x, y, `${x} ${y}`] }))))).filter((o) => !taken.has(o.text) && ![...taken].some((t) => t.endsWith(` ${o.words[3]}`)))
  if (!every.length) throw new Error(`No name left for ${kind}`)
  // The words used least so far, and any of those.
  const cost = (o: (typeof every)[0]) => o.words.reduce((s, w) => s + times(w) ** 2, 0), least = Math.min(...every.map(cost)), ties = every.filter((o) => cost(o) === least), got = ties[Math.floor(Math.random() * ties.length)]
  for (const w of got.words) seen.set(w, times(w) + 1)
  taken.add(got.text)
  return got.text
}
const tidy = (x: unknown): unknown => (typeof x === 'number' ? Math.round(x * 1e4) / 1e4 : Array.isArray(x) ? x.map(tidy) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null && v !== undefined).map(([k, v]) => [k, tidy(v)])) : x)
const news = picked.map((c) => ({ ...(tidy(c.hole) as Hole), name: name(c.kind) }))

const at = (file: string) => new URL(`../../src/sim/${file}`, import.meta.url), read = (file: string) => JSON.parse(readFileSync(at(file), 'utf8'))
const pack = [...(read('pack.json') as Hole[]), ...news]
writeFileSync(at('pack.json'), `[${pack.map((h) => `\n${JSON.stringify({ ...{ name: h.name }, ...h })}`).join(',')}]\n`)
writeFileSync(at('fresh.json'), JSON.stringify([...(read('fresh.json') as string[]), ...news.map((h) => h.name)], null, 2) + '\n')
console.log(picked.length, 'added:', picked.map((c, i) => `${news[i].name} (${c.kind})`).join(', '))
console.log('Obstacles:', [...used].filter(([k]) => !k.includes('+')).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '))
