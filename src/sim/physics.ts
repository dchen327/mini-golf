// Ball physics in course units (a course is 100 wide), so a hole plays the same
// on every screen. Fixed timestep and no randomness: same shot, same result.
// The one exception is pegs, which use the luck each shot is given.

export interface Vec { x: number; y: number }
/** A thick line. r is half its thickness. */
export interface Wall {
  a: Vec; b: Vec; r: number
  /** Normals at each end, on curves: makes a many-sided wall bounce like a true curve. */
  na?: Vec; nb?: Vec
  /** Balls that hit it at a slant slide along it instead of bouncing. */
  soft?: boolean
  mirror?: boolean
}
export interface Spinner { c: Vec; arms: number; len: number; r: number; speed: number; phase: number }
/** Runs along its angle: h long, w wide. Rails keep the ball on; without them it can roll off the side. */
export interface Bridge { c: Vec; w: number; h: number; angle: number; rails?: boolean
  /** Where it goes: once a button is pressed, or to and fro if it has a period. */
  move?: Vec; button?: number; period?: number; phase?: number
}
export interface Pad { c: Vec; w: number; h: number; angle: number }
/** Kicks the ball away fast. A round post when a and b match, else a flat bar. */
export interface Bumper { a: Vec; b: Vec; r: number }
/** Roll in at `from`, pop out at `to` heading along `angle`. One way. */
export interface Pipe { from: Vec; to: Vec; angle: number }
/** Launches a ball rolling up it over everything but the outer wall. */
export interface Ramp { c: Vec; w: number; h: number; angle: number }
/** A patch of ground. Slopes push along `angle`. */
export interface Zone { kind: 'sand' | 'ice' | 'water' | 'slope'; c: Vec; w: number; h: number; angle: number; push: number
  /** Shallows that a fast ball skips across like a stone, losing speed each time it touches. Can lie over deeper water. */
  skip?: boolean }
/** Round slope: a hill pushes outwards (push > 0), a dip pulls in (push < 0). */
export interface Hill { c: Vec; r: number; push: number }
/** A block sliding to and fro by `move` each side of where it starts. */
export interface Slider { a: Vec; b: Vec; r: number; move: Vec; period: number; phase: number }
/** A door that only opens to balls heading along `angle`. */
export interface Door { a: Vec; b: Vec; angle: number }
/** An ice slide with walls down both sides. Crosses water. */
export interface Chute { points: Vec[]; w: number
  /** Its sides are soft, so the ball rides them and leaves the way the slide points. */
  soft?: boolean
}
/** Set off by rolling over it, or by bouncing off it if it's a target running from `c` to `to`. Every shot starts with it off. */
export interface Button { c: Vec; r: number; to?: Vec }
/** A wall that slides by `move` once its button is pressed. */
export interface Gate { a: Vec; b: Vec; r: number; move: Vec; button: number }
/** A windmill with a tunnel through it. `c` is the middle of the doorway, which the sails sweep past. */
export interface Mill { c: Vec; half: number; deep: number; len: number; arms: number; speed: number; phase: number }
/** Bends passing shots toward its solid middle, more the closer they get. */
export interface Magnet { c: Vec; r: number; push: number }
/** Fires a ball that rolls in, over everything, to land about `reach` away: further the faster it came in. Swings `swing` either side of `angle` if it has a period. */
export interface Cannon { c: Vec; angle: number; reach: number; swing?: number; period?: number; phase?: number }
/** Catches a ball rolling into its first point and carries it to the last over everything, at the speed it came in. */
export interface Rail { points: Vec[]
  /** How far from its first point it catches a ball. With this set it takes balls from any side but behind, and a bit past the drawn ring, so a shot that looks good is good. Without it (older holes) it's `CATCH`, and only within about 50 degrees of the rail's way. */
  mouth?: number }
/** A walled bridge on a pivot, `len` from middle to end. Swings `swing` either side of `angle`, or else keeps turning, half a turn each `period`. */
export interface Turner { c: Vec; len: number; w: number; angle: number; period: number; swing?: number; phase?: number }
/** Planks over water that are only shut for part of each `period`. */
export interface Trap { c: Vec; w: number; h: number; angle: number; period: number; phase: number }
/** A soft curved wall. A ball that meets it at a slant hugs it to the end without losing speed; a square hit still bounces. */
export interface Curb { points: Vec[]
  /** Bounces instead, like a mirror: for ellipses, which send the ball from one focus to the other. */
  mirror?: boolean
}
/** Floats on water. Any ball that touches it hops on again. */
export interface Trampoline { c: Vec; r: number }
/** A pair of rings. A ball rolling into one comes out of the other, heading the same way at the same speed. */
export interface Portal { a: Vec; b: Vec; r: number }
/** Glass. A hard hit smashes through for the rest of the shot, a soft one bounces off. */
export interface Pane { a: Vec; b: Vec; r: number
  /** Bounces any ball once instead, then it's gone for the rest of the shot. */
  brick?: boolean }
/** A spinning floor, turning at `spin` radians a second. The ball keeps its speed and curves the same way it turns: more the longer it's on. Holds the ball up over water. */
/** `dishes`: a lazy Susan, with this many dishes of size `r` riding round `at` from the middle. */
export interface Disc { c: Vec; r: number; spin: number; dishes?: { count: number; at: number; r: number } }
/** A walled plank over water on a pivot in the middle. The end nearest the tee starts down, so it's uphill until the ball passes the middle and tips it. `angle` is the way across. */
export interface Seesaw { c: Vec; w: number; h: number; angle: number; push: number }
/** A heavy ball on a chain from a post at `c`, swinging `swing` either side of `angle`. Only the ball at the end hits anything. */
export interface Wrecker { c: Vec; len: number; r: number; angle: number; swing: number; period: number; phase: number }
/** Shrinks the ball for the rest of the shot, so it fits through tiny gaps. */
export interface Mushroom { c: Vec; r: number }
/** Splits the ball in three: straight on, and `spread` to each side. Any of them can go in. */
export interface Prism { c: Vec; r: number; spread: number }
/** Another ball, that rolls away when it's hit. `weight` is next to the player's ball: 1 for an 8 ball, much less for a beach ball. An 8 ball sinks in water and a beach ball floats. Both are put back for every shot. `n` is the number on a pool ball, 8 if left out. They all play the same. */
export interface Loose { c: Vec; r: number; weight: number; n?: number }
/** A round wall with a quarter cut out, turning slowly. A ball that slips in through the gap loops round the inside and comes out of the gap's other end. `phase` is where the middle of the gap starts, and `period` one full turn, negative for the other way. `sticky`: the inside grips any hit, so the ball always runs smoothly round it. Without it, steep hits bounce across. */
export interface Hoop { c: Vec; r: number; gap: number; period: number; phase: number; sticky?: boolean }
/** A Plinko peg. Knocks the ball off a bit to one side or the other, by luck: the only thing in the game that isn't the same every time. */
export interface Peg { c: Vec; r: number }
export interface Hole {
  name: string
  /** Keeps the uneven bounce off curved walls that this hole was tuned and rated with. New holes leave it out. */
  oldCurves?: boolean
  tee: Vec
  cup: Vec
  outline: Vec[]
  walls: Wall[]
  spinners: Spinner[]
  pads: Pad[]
  bumpers?: Bumper[]
  pipes?: Pipe[]
  ramps?: Ramp[]
  zones?: Zone[]
  /** Planks over water. */
  bridges?: Bridge[]
  hills?: Hill[]
  sliders?: Slider[]
  doors?: Door[]
  chutes?: Chute[]
  buttons?: Button[]
  gates?: Gate[]
  mills?: Mill[]
  magnets?: Magnet[]
  cannons?: Cannon[]
  grinds?: Rail[]
  turners?: Turner[]
  traps?: Trap[]
  trampolines?: Trampoline[]
  curbs?: Curb[]
  portals?: Portal[]
  panes?: Pane[]
  discs?: Disc[]
  seesaws?: Seesaw[]
  wreckers?: Wrecker[]
  mushrooms?: Mushroom[]
  prisms?: Prism[]
  balls?: Loose[]
  hoops?: Hoop[]
  pegs?: Peg[]
}

export interface Tuning {
  /** Speeds the whole game up without changing where shots go. */
  pace: number
  /** How far a full-power shot rolls. */
  range: number
  /** Speed lost in a head-on bounce, 0-1. */
  bounceLoss: number
  /** How long the ball must be over the cup to drop. Lower is more forgiving. */
  cupTime: number
  /** 0: slows evenly and stops crisply. 1: fast start, long tail. */
  glide: number
}
export const DEFAULT_TUNING: Tuning = { pace: 1, range: 330, bounceLoss: 0.24, cupTime: 0.085, glide: 0.45 }

export const DT = 1 / 240
export const BALL_R = 2.8
export const CUP_R = 5.2
const CUP_PULL = 500
const PAD_SPEED = 340
const MAX_SPEED = 600
/** Seconds of boost per shot, about ten passes, so a pad can't trap the ball. */
const PAD_LIMIT = 0.6
/** No shot can roll forever: grass drags harder after TIRED seconds, and the ball is parked at PARKED. */
const TIRED = 7
const PARKED = 10
export const USED = { pad: 1, curve: 2, spinner: 4, block: 8, bumper: 16, pipe: 32, jump: 64, slope: 128, ground: 256, slider: 512, door: 1024, bridge: 2048, chute: 4096, button: 8192, mill: 16384, magnet: 32768, ferry: 65536, sand: 131072, cannon: 262144, grind: 524288, turner: 1048576, trap: 2097152, trampoline: 4194304, curb: 8388608, mirror: 16777216, portal: 33554432, pane: 67108864, skip: 134217728, disc: 268435456, brick: 536870912, gap: 1073741824,
  // The last bit is the sign, so this one is negative. A wrecking ball counts as a slider: both are blocks to time your way past.
  seesaw: -2147483648,
  // Out of bits, so these share one with something they're never on the same hole as.
  prism: 16, mushroom: 1024, knock: 32768, hoop: 8388608 }
/** Half the thickness of a hoop's wall. */
export const RIM = 1.9
/** A shrunken ball. */
export const SMALL_R = 1.3
const KICK = 230
const MAX_KICKS = 10
/** Square-on speed that breaks glass, and the share of its speed the ball keeps. */
const SMASH = 175
const THROUGH = 0.8
/** A ball touching a skipping pond slower than this sinks. Each skip keeps SKIP_KEEP of its speed and lasts SKIP_AIR seconds. */
export const SKIP_SPEED = 130
const SKIP_KEEP = 0.85
const SKIP_AIR = 0.1
/** A solid ball rolling on a spinning floor turns at 2/7 of its rate, wherever it is and however fast it goes. */
const ROLL_TURN = 2 / 7
/** Seconds a seesaw takes to tip from one end to the other, and how much harder it pushes once it has. */
const TIP_TIME = 0.12
const TIP_KICK = 2
export const POST_R = 3
export const MOUTH = 5
/** Rolling this near the middle of a cannon loads it: anywhere up against its base. */
export const LOAD = 8.5
/** Going this far round a hoop counts as using it. */
const LOOPED = 3
const TUBE_TIME = 0.3
/** Seconds in the air after a ramp, so faster means further. */
export const AIR_TIME = 0.32
/** A cannon's fuse, and how long its shot is in the air. */
export const FUSE = 0.35
const FLIGHT = 0.7
const GRIP = { sand: 5, ice: 0.12, water: 1, slope: 1 }

function friction(t: Tuning) {
  return { decel: 100 * (1 - t.glide) * t.pace * t.pace, drag: 1.5 * t.glide * t.pace }
}

function rollDistance(v: number, a: number, k: number) {
  return k < 1e-6 ? (v * v) / (2 * a) : v / k - (a / (k * k)) * Math.log(1 + (k * v) / a)
}

/** Power is distance: half the pull rolls half as far. */
const speeds = new Map<string, number>()
export function launchSpeed(power: number, t: Tuning): number {
  const key = `${power},${t.range},${t.glide},${t.pace}`, known = speeds.get(key)
  if (known !== undefined) return known
  const { decel, drag } = friction(t)
  const want = power * t.range
  let lo = 0, hi = MAX_SPEED * t.pace
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (rollDistance(mid, decel, drag) < want) lo = mid
    else hi = mid
  }
  if (speeds.size > 5000) speeds.clear()
  speeds.set(key, lo)
  return lo
}

export interface Ball {
  x: number; y: number; vx: number; vy: number
  overCup: number
  boosted: number
  sunk: boolean
  bounces: number
  /** Seconds spent rolling this shot. */
  age: number
  /** Which kinds of thing this shot has used, from USED. */
  used: number
  /** Seconds left in the air, and in a pipe. */
  air: number
  tube: number
  /** Length of the current flight, and which cannon the ball is loaded in, counting from 1. */
  fly: number
  gun: number
  kicks: number
  /** Age at which each button was pressed. */
  pressed: number[]
  /** In the water: this shot is over. */
  lost: boolean
  /** Distance the ball can travel before any fixed wall could touch it. */
  clear: number
  /** Distance it can travel before anything but a fixed wall could matter, and steps until that's worth asking again. */
  free: number
  wait: number
  /** Drag from the sand or ice it's on while `free`. */
  grip: number
  /** Which grind rail it's on, counting from 1, and how far along. */
  ride: number
  along: number
  /** Still inside a portal it has just come out of. */
  warped: boolean
  /** Panes smashed this shot. */
  broken: boolean[]
  /** How each seesaw leans: -1 with the near end down, 1 with the far end down. */
  tilts: number[]
  /** Its radius: a mushroom shrinks it. */
  r: number
  /** After a prism: which of the three this is (0 is straight on), whether it has been split, and the other two. */
  id: number
  split: boolean
  twins: Ball[]
  /** Where the hole's other balls have got to. Empty until the shot starts. */
  loose: Mover[]
  /** How far round the inside of a hoop it has gone, and where it was a moment ago. */
  swept: number
  facing: number
  /** What its next peg will do, different for every shot, and how many it has hit. */
  luck: number
  plinks: number
}
export interface Mover { x: number; y: number; vx: number; vy: number; r: number; gone: boolean }
const NONE: number[] = []
const WHOLE: boolean[] = []
const ALONE: Ball[] = []
const STILL: Mover[] = []
export function newBall(p: Vec): Ball {
  return { x: p.x, y: p.y, vx: 0, vy: 0, overCup: 0, boosted: 0, sunk: false, bounces: 0, age: 0, used: 0, air: 0, tube: 0, fly: 0, gun: 0, kicks: 0, pressed: NONE, lost: false, clear: 0, free: 0, wait: 0, grip: 1, ride: 0, along: 0, warped: false, broken: WHOLE, tilts: NONE, r: BALL_R, id: 0, split: false, twins: ALONE, loose: STILL, swept: 0, facing: 0, luck: 0, plinks: 0 }
}
const rolling = (b: Ball) => !b.sunk && !b.lost && (b.vx !== 0 || b.vy !== 0)
/** Whether the shot is still going. A ball that stopped dead against another can still be knocked in, so it lasts until they have all but stopped too. */
export function moving(b: Ball) { return rolling(b) || (!b.sunk && !b.lost && b.loose.some((o) => !o.gone && o.vx * o.vx + o.vy * o.vy > 25)) }

/** A turned rectangle with its trig worked out once. */
type Ready<T> = T & { cos: number; sin: number }
const ready = <T extends { angle: number }>(list: T[] = []): Ready<T>[] => list.map((o) => ({ ...o, cos: Math.cos(o.angle), sin: Math.sin(o.angle) }))

export interface World { hole: Hole; pads: Ready<Pad>[]; zones: Ready<Zone>[]; ramps: Ready<Ramp>[]; seesaws: Ready<Seesaw>[]; bridges: Ready<Bridge>[]; traps: Ready<Trap>[]; fixed: Wall[]; tuning: Tuning; decel: number; drag: number }
export function newWorld(hole: Hole, tuning: Tuning): World {
  return { hole, pads: ready(hole.pads), zones: ready(hole.zones), ramps: ready(hole.ramps), seesaws: ready(hole.seesaws), bridges: ready(hole.bridges), traps: ready(hole.traps), fixed: [...loopWalls(hole.outline), ...hole.walls, ...(hole.bridges ?? []).flatMap(rails), ...(hole.seesaws ?? []).flatMap((o) => rails({ ...o, rails: true })), ...(hole.wreckers ?? []).map((o) => ({ a: o.c, b: o.c, r: POST_R })),
    ...(hole.chutes ?? []).flatMap(chuteWalls), ...(hole.mills ?? []).flatMap(millWalls), ...(hole.magnets ?? []).map((m) => ({ a: m.c, b: m.c, r: MAGNET_R })), ...(hole.curbs ?? []).flatMap(curbWalls)], tuning, ...friction(tuning) }
}

/** How long a trapdoor stays shut, as a share of its period. */
export const SHUT = 0.56
/** How far through its cycle a trapdoor is, 0-1. Shut until SHUT. */
export function trapTime(o: Trap, time: number) {
  const k = time / o.period + o.phase
  return k - Math.floor(k)
}

export function turnerAngle(o: Turner, time: number) {
  return o.angle + (o.swing ? o.swing * Math.sin((time / o.period) * Math.PI * 2 + (o.phase ?? 0)) : (time / o.period) * Math.PI)
}
/** How fast it's turning, in radians a second. */
function turnerSpeed(o: Turner, time: number) {
  const f = (Math.PI * 2) / o.period
  return o.swing ? o.swing * f * Math.cos(time * f + (o.phase ?? 0)) : Math.PI / o.period
}
function onTurner(b: Ball, o: Turner, time: number) {
  const a = turnerAngle(o, time), c = Math.cos(a), s = Math.sin(a), dx = b.x - o.c.x, dy = b.y - o.c.y
  return Math.abs(dx * c + dy * s) < o.len && Math.abs(dy * c - dx * s) < o.w / 2
}

export function wreckerAngle(o: Wrecker, time: number) {
  return o.angle + o.swing * Math.sin((time / o.period) * Math.PI * 2 + o.phase)
}
export function wreckerAt(o: Wrecker, time: number): Vec {
  const a = wreckerAngle(o, time)
  return { x: o.c.x + Math.cos(a) * o.len, y: o.c.y + Math.sin(a) * o.len }
}

/** How far from a rail's mouth a ball is caught, if it's heading within about 50 degrees of the rail's way. */
export const CATCH = 6
/** Where a point `gone` along a rail is, and which way the rail runs there. */
function onRail({ points }: Rail, gone: number) {
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1], q = points[i], l = Math.hypot(q.x - p.x, q.y - p.y)
    if (gone <= l || i === points.length - 1) {
      const x = (q.x - p.x) / l, y = (q.y - p.y) / l, d = Math.min(gone, l)
      return { x: p.x + x * d, y: p.y + y * d, ux: x, uy: y, end: gone >= l }
    }
    gone -= l
  }
  return null
}

/** The shortest and longest a cannon can fire, as a share of its reach. */
export const CANNON_RANGE = [0.65, 1.35]
/** How far a cannon fires a ball that rolled in at this speed. */
export function cannonReach(o: Cannon, speed: number, pace = 1) {
  const [near, far] = CANNON_RANGE
  return o.reach * (near + (far - near) * Math.max(0, Math.min(1, (speed / pace - 30) / 210)))
}
export function cannonAngle(o: Cannon, time: number) {
  return o.angle + (o.period ? (o.swing ?? 0) * Math.sin((time / o.period) * Math.PI * 2 + (o.phase ?? 0)) : 0)
}

export const RAIL = 1.3
/** The two side walls of a bridge, just outside its planks. */
export function rails(o: Bridge): Wall[] {
  if (!o.rails) return []
  const x = Math.cos(o.angle), y = Math.sin(o.angle), l = o.h / 2
  return [-1, 1].map((side) => {
    const d = side * (o.w / 2 + RAIL), cx = o.c.x - y * d, cy = o.c.y + x * d
    return { a: { x: cx - x * l, y: cy - y * l }, b: { x: cx + x * l, y: cy + y * l }, r: RAIL }
  })
}

/** Both sides of a chute. Normals are shared between pieces, so it bounces like a true curve. */
export function chuteWalls({ points, w, soft }: Chute): Wall[] {
  const last = points.length - 1
  const normal = points.map((_, i) => {
    const p = points[Math.max(0, i - 1)], q = points[Math.min(last, i + 1)], l = Math.hypot(q.x - p.x, q.y - p.y)
    return { x: (p.y - q.y) / l, y: (q.x - p.x) / l }
  })
  return [-1, 1].flatMap((side) => {
    const d = side * (w / 2 + RAIL), at = points.map((p, i) => ({ x: p.x + normal[i].x * d, y: p.y + normal[i].y * d }))
    return at.slice(1).map((b, i) => ({ a: at[i], b, r: RAIL, na: normal[i], nb: normal[i + 1], ...(soft && { soft }) }))
  })
}

/** The body of a windmill each side of its tunnel. */
export const MILL_SIDE = 12
export function millWalls({ c, half, deep }: Mill): Wall[] {
  return [-1, 1].flatMap((k) => {
    const near = c.x + k * (half + 1.5), far = c.x + k * (half + MILL_SIDE), low = c.y - 1.5, top = c.y - deep + 1.5
    const box = [{ x: near, y: low }, { x: far, y: low }, { x: far, y: top }, { x: near, y: top }]
    return box.map((a, i) => ({ a, b: box[(i + 1) % 4], r: 1.5 }))
  })
}
/** Sails count as in the doorway while they are this close to straight down. */
const SAIL_LOW = 0.62
export function sailAngle(m: Mill, time: number, arm: number) { return m.phase + m.speed * time + (arm * Math.PI * 2) / m.arms }

const around = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** Radians a disc turns each second. Its looks and its dishes go by this. */
export const discTurn = (o: Disc) => o.spin * 0.16
export function dishAt(o: Disc, k: number, time: number): Vec {
  const a = time * discTurn(o) + (k / o.dishes!.count) * Math.PI * 2
  return { x: o.c.x + Math.cos(a) * o.dishes!.at, y: o.c.y + Math.sin(a) * o.dishes!.at }
}
export const hoopAngle = (o: Hoop, time: number) => o.phase + (time / o.period) * Math.PI * 2

export const MAGNET_R = 4
const SLIDE_TIME = 0.3
/** How far a button's parts have moved, 0-1. */
export function pressedShift(b: Ball, button: number) {
  const at = b.pressed[button]
  return at === undefined ? 0 : Math.min(1, (b.age - at) / SLIDE_TIME)
}
export function bridgeShift(o: Bridge, b: Ball, time: number) {
  return o.button !== undefined ? pressedShift(b, o.button) : o.period ? Math.sin((time / o.period) * Math.PI * 2 + (o.phase ?? 0)) : 0
}
function onBridge(b: Ball, o: Ready<Bridge>, time: number) {
  if (!o.move) return within(b, o)
  const k = bridgeShift(o, b, time)
  return within(b, o, o.c.x + o.move.x * k, o.c.y + o.move.y * k)
}
function onChute(b: Ball, { points, w }: Chute) {
  for (let i = 1; i < points.length; i++)
    if (gap(b, points[i - 1].x, points[i - 1].y, points[i].x, points[i].y, 0) + b.r < w / 2) return true
  return false
}
function press(b: Ball, i: number) {
  if (b.pressed[i] !== undefined) return
  b.pressed = [...b.pressed]
  b.pressed[i] = b.age
  b.used |= USED.button
}

function loopWalls(loop: Vec[]): Wall[] {
  const count = loop.length
  const normals = loop.map((a, i) => {
    const b = loop[(i + 1) % count]
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    return { x: (b.y - a.y) / l, y: (a.x - b.x) / l }
  })
  // Neighbouring sides that turn less than ~12 degrees are parts of one curve.
  const blend = (p: Vec, q: Vec) => {
    if (p.x * q.x + p.y * q.y < 0.978) return null
    const l = Math.hypot(p.x + q.x, p.y + q.y)
    return { x: (p.x + q.x) / l, y: (p.y + q.y) / l }
  }
  return loop.map((a, i) => {
    const own = normals[i]
    const na = blend(normals[(i + count - 1) % count], own), nb = blend(own, normals[(i + 1) % count])
    const wall: Wall = { a, b: loop[(i + 1) % count], r: 0 }
    return na || nb ? { ...wall, na: na ?? own, nb: nb ?? own } : wall
  })
}

/** On curves, swap the flat side's normal for the curve's. */
function smoothNormal(w: Wall) {
  if (!w.na || !w.nb || (w.r && (along === 0 || along === 1))) return
  const x = w.na.x + (w.nb.x - w.na.x) * along, y = w.na.y + (w.nb.y - w.na.y) * along
  const l = Math.hypot(x, y) * (x * n.x + y * n.y < 0 ? -1 : 1)
  n.x = x / l
  n.y = y / l
}

export function spinnerAngle(s: Spinner, time: number, arm = 0) {
  return s.phase + s.speed * time + (arm * Math.PI * 2) / s.arms
}

export function sliderShift(s: Slider, time: number) {
  return Math.sin((time / s.period) * Math.PI * 2 + s.phase)
}

/** Is the ball's centre in this turned rectangle? w is across `angle`, h along it. */
function within(b: Ball, z: Ready<{ c: Vec; w: number; h: number }>, x = z.c.x, y = z.c.y) {
  const c = z.cos, s = z.sin, dx = b.x - x, dy = b.y - y
  return Math.abs(dx * c + dy * s) < z.h / 2 && Math.abs(dy * c - dx * s) < z.w / 2
}

/** Signed gap between ball and wall; leaves the contact normal in `n`. */
const n = { x: 0, y: 0 }
let along = 0
function gap(b: { x: number; y: number; r: number }, ax: number, ay: number, bx: number, by: number, r: number) {
  const ex = bx - ax, ey = by - ay
  const l2 = ex * ex + ey * ey
  let t = l2 === 0 ? 0 : ((b.x - ax) * ex + (b.y - ay) * ey) / l2
  t = t < 0 ? 0 : t > 1 ? 1 : t
  along = t
  const dx = b.x - ax - ex * t, dy = b.y - ay - ey * t
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d > 1e-9) { n.x = dx / d; n.y = dy / d } else { n.x = 0; n.y = -1 }
  return d - r - b.r
}

/**
 * Push the ball out and bounce it. The angle out always equals the angle in, so
 * you can picture a bank shot; only speed is lost, and grazing hits lose little.
 * Returns impact speed.
 */
function bounce(b: Ball, g: number, loss: number, wx: number, wy: number) {
  const rx = b.vx - wx, ry = b.vy - wy
  const into = -(rx * n.x + ry * n.y)
  // Mirror the overshoot rather than just undoing it, so bank angles are exact.
  const out = into > 0 ? 2 * g : g
  b.x -= n.x * out
  b.y -= n.y * out
  if (into <= 0) return 0
  const keep = 1 - loss * (into / Math.sqrt(rx * rx + ry * ry))
  b.vx = (rx + 2 * into * n.x) * keep + wx
  b.vy = (ry + 2 * into * n.y) * keep + wy
  b.bounces++
  return into
}

export type OnHit = (impact: number, x: number, y: number) => void

export const CURB_R = 2.4
/** Hits up to about 50 degrees off the wall's line slide along it. */
const HUG = 0.77
export function curbWalls({ points, mirror }: Curb): Wall[] {
  const last = points.length - 1
  const normal = points.map((_, i) => {
    const p = points[Math.max(0, i - 1)], q = points[Math.min(last, i + 1)], l = Math.hypot(q.x - p.x, q.y - p.y)
    return { x: (p.y - q.y) / l, y: (q.x - p.x) / l }
  })
  return points.slice(1).map((b, i) => ({ a: points[i], b, r: CURB_R, na: normal[i], nb: normal[i + 1], ...(mirror ? { mirror } : { soft: true }) }))
}
/** Turn the ball to run along a soft wall at the speed it came in. False if it hit too squarely: `most` is how squarely it can. */
function hug(b: Ball, g: number, onHit?: OnHit, most = HUG) {
  const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy), into = -(b.vx * n.x + b.vy * n.y)
  if (into > most * speed) return false
  b.x -= n.x * g
  b.y -= n.y * g
  if (into <= 0) return true
  b.vx += into * n.x
  b.vy += into * n.y
  const f = speed / Math.sqrt(b.vx * b.vx + b.vy * b.vy)
  b.vx *= f
  b.vy *= f
  b.used |= USED.curb
  if (into > 12) onHit?.(into * 0.4, b.x - n.x * BALL_R, b.y - n.y * BALL_R)
  return true
}

/** Bounce off fixed walls, and work out how far the nearest one is. A flying ball only meets the outer wall, which comes first in the list. */
function walls(w: World, b: Ball, flying: boolean, steep: boolean, onHit?: OnHit) {
  let nearest = Infinity
  const count = flying ? w.hole.outline.length : w.fixed.length
  for (let i = 0; i < count; i++) {
    const wall = w.fixed[i]
    let g = gap(b, wall.a.x, wall.a.y, wall.b.x, wall.b.y, wall.r)
    if (g < 0) {
      // On a curve, a fast ball can be into the end of one piece and the middle of the next at once. Only the nearer one counts, or it bounces off a corner that isn't there.
      if (!w.hole.oldCurves && wall.r && wall.na && (along === 0 || along === 1)) {
        const end = along, q = w.fixed[end ? i + 1 : i - 1]
        if (q?.na && (end ? q.a === wall.b : q.b === wall.a)) {
          if (gap(b, q.a.x, q.a.y, q.b.x, q.b.y, q.r) < g) continue
          g = gap(b, wall.a.x, wall.a.y, wall.b.x, wall.b.y, wall.r)
        }
      }
      smoothNormal(wall)
      nearest = 0
      if (wall.soft && hug(b, g, onHit)) continue
      const hit = bounce(b, g, w.tuning.bounceLoss, 0, 0)
      if (hit) b.used |= wall.mirror ? USED.mirror : wall.na ? USED.curve : wall.r ? USED.block : 0
      if (hit) onHit?.(hit, b.x - n.x * BALL_R, b.y - n.y * BALL_R)
    } else if (g < nearest) nearest = g
  }
  b.clear = nearest
  if (!nearest) b.free = 0
  // Come to rest against a wall at the bottom of a slope. Not among pegs, where the wind has to get every ball through.
  if (steep && !w.hole.pegs && nearest === 0 && b.vx * b.vx + b.vy * b.vy < 100) b.vx = b.vy = 0
}

/** Further than the ball can move in one step. */
const STRIDE = 3

/** At least how far the ball is from everything on the course but fixed walls, wherever the moving parts are. Zero or less means look properly. */
function room(w: World, b: Ball) {
  const h = w.hole
  let far = Math.hypot(b.x - h.cup.x, b.y - h.cup.y) - CUP_R
  const seen = (d: number) => { if (d < far) far = d }
  const rect = (z: Ready<{ c: Vec; w: number; h: number }>) => {
    const dx = b.x - z.c.x, dy = b.y - z.c.y
    seen(Math.max(Math.abs(dx * z.cos + dy * z.sin) - z.h / 2, Math.abs(dy * z.cos - dx * z.sin) - z.w / 2))
  }
  const disc = (c: Vec, r: number) => seen(Math.hypot(b.x - c.x, b.y - c.y) - r)
  const bar = (o: { a: Vec; b: Vec; r: number }, extra = 0) => seen(gap(b, o.a.x, o.a.y, o.b.x, o.b.y, o.r) - extra)
  w.pads.forEach(rect)
  // Sand and ice are the same all over, so only their edges matter.
  b.grip = 1
  for (const z of w.zones) {
    const dx = b.x - z.c.x, dy = b.y - z.c.y, d = Math.max(Math.abs(dx * z.cos + dy * z.sin) - z.h / 2, Math.abs(dy * z.cos - dx * z.sin) - z.w / 2)
    if (d < 0 && (z.kind === 'sand' || z.kind === 'ice')) { b.grip *= GRIP[z.kind]; seen(-d) } else seen(d)
  }
  w.ramps.forEach(rect)
  w.seesaws.forEach(rect)
  h.wreckers?.forEach((o) => disc(o.c, o.len + o.r + BALL_R))
  h.chutes?.forEach(({ points, w: wide }) => { for (let i = 1; i < points.length; i++) bar({ a: points[i - 1], b: points[i], r: wide / 2 }) })
  h.hills?.forEach((o) => disc(o.c, o.r))
  h.magnets?.forEach((o) => disc(o.c, o.r))
  h.cannons?.forEach((o) => disc(o.c, LOAD))
  h.grinds?.forEach((o) => disc(o.points[0], o.mouth ?? CATCH))
  h.trampolines?.forEach((o) => disc(o.c, o.r))
  h.discs?.forEach((o) => disc(o.c, o.r))
  h.turners?.forEach((o) => disc(o.c, Math.hypot(o.len, o.w / 2 + RAIL) + RAIL + BALL_R))
  h.pipes?.forEach((o) => disc(o.from, MOUTH))
  h.portals?.forEach((o) => { disc(o.a, o.r); disc(o.b, o.r) })
  h.panes?.forEach((o) => bar(o))
  h.mushrooms?.forEach((o) => disc(o.c, o.r))
  h.prisms?.forEach((o) => disc(o.c, o.r))
  h.balls?.forEach((o) => disc(o.c, o.r))
  h.hoops?.forEach((o) => disc(o.c, o.r + RIM))
  h.pegs?.forEach((o) => disc(o.c, o.r + BALL_R))
  h.buttons?.forEach((o) => bar({ a: o.c, b: o.to ?? o.c, r: o.r }))
  h.gates?.forEach((o) => bar(o, Math.hypot(o.move.x, o.move.y)))
  h.mills?.forEach((m) => seen(Math.max(Math.abs(b.x - m.c.x) - m.half - 8, b.y - m.c.y - 10, m.c.y - m.deep - b.y)))
  h.bumpers?.forEach((o) => bar(o))
  h.doors?.forEach((o) => bar({ a: o.a, b: o.b, r: 0.8 }))
  h.sliders?.forEach((o) => bar(o, Math.hypot(o.move.x, o.move.y) + BALL_R * 2))
  h.spinners.forEach((o) => disc(o.c, o.len + o.r + BALL_R))
  return far - STRIDE
}

/** One tick over open ground, where only friction and fixed walls matter. Has to match what step() would do there exactly. */
function roll(w: World, b: Ball, onHit?: OnHit) {
  b.overCup = 0
  const now = Math.sqrt(b.vx * b.vx + b.vy * b.vy)
  if (!(now > 0)) return
  b.age += DT
  if (b.age > PARKED) { b.vx = 0; b.vy = 0; return }
  const tired = b.age > TIRED ? 1 + (b.age - TIRED) * 4 : 1
  const next = now - (w.decel + w.drag * now) * b.grip * tired * DT
  if (next <= 0) { b.vx = 0; b.vy = 0 }
  else {
    const f = Math.min(Math.max(next, 0.01), MAX_SPEED) / now
    b.vx *= f
    b.vy *= f
  }
  b.x += b.vx * DT
  b.y += b.vy * DT
  const gone = Math.sqrt(b.vx * b.vx + b.vy * b.vy) * DT
  b.clear -= gone
  b.free -= gone
  if (b.clear <= 0) walls(w, b, false, false, onHit)
}

/** Advance one tick. `time` is seconds since the hole started. After a prism the other two balls move as well, and the shot lasts as long as any of them. */
export function step(w: World, b: Ball, time: number, onHit?: OnHit) {
  move(w, b, time, onHit)
  if (w.hole.balls && !b.sunk && !b.lost) knock(w, b, w.hole.balls, onHit)
  if (!b.twins.length) return
  for (const t of b.twins) move(w, t, time, onHit)
  const next = b.sunk ? null : b.twins.find((t) => t.sunk) ?? (rolling(b) ? null : b.twins.find(rolling))
  // Carry on as the one that went in, or that's still rolling.
  if (next) Object.assign(b, next, { twins: b.twins.filter((t) => t !== next) })
}

/** How much of their closing speed two balls keep when they hit. */
const CLICK = 0.93
/** Move the hole's other balls, and let everything that touches knock together like on a pool table. */
function knock(w: World, b: Ball, list: Loose[], onHit?: OnHit) {
  if (!b.loose.length) b.loose = list.map((o) => ({ x: o.c.x, y: o.c.y, vx: 0, vy: 0, r: o.r, gone: false }))
  b.loose.forEach((o, i) => {
    if (o.gone) return
    const speed = Math.sqrt(o.vx * o.vx + o.vy * o.vy), light = list[i].weight < 0.5
    if (speed > 0) {
      const f = Math.max(0, speed - (w.decel + w.drag * speed) * (light ? 1.8 : 1) * DT) / speed
      o.vx *= f
      o.vy *= f
      o.x += o.vx * DT
      o.y += o.vy * DT
      for (const k of w.fixed) {
        const g = gap(o, k.a.x, k.a.y, k.b.x, k.b.y, k.r)
        if (g >= 0) continue
        o.x -= n.x * g
        o.y -= n.y * g
        const into = -(o.vx * n.x + o.vy * n.y)
        if (into > 0) { o.vx += 1.75 * into * n.x; o.vy += 1.75 * into * n.y }
      }
      if (!light && w.zones.some((z) => z.kind === 'water' && Math.abs((o.x - z.c.x) * z.cos + (o.y - z.c.y) * z.sin) < z.h / 2 && Math.abs((o.y - z.c.y) * z.cos - (o.x - z.c.x) * z.sin) < z.w / 2) && !w.bridges.some((q) => !q.move && Math.abs((o.x - q.c.x) * q.cos + (o.y - q.c.y) * q.sin) < q.h / 2 && Math.abs((o.y - q.c.y) * q.cos - (o.x - q.c.x) * q.sin) < q.w / 2)) o.gone = true
    }
    if (b.air <= 0 && b.tube <= 0 && !b.ride && collide(b, o, 1, list[i].weight, onHit)) {
      b.used |= USED.knock
      b.bounces++
      b.clear = b.free = b.wait = 0
    }
    for (let j = 0; j < i; j++) if (!b.loose[j].gone) collide(b.loose[j], o, list[j].weight, list[i].weight, onHit)
  })
}
type Rolling = { x: number; y: number; vx: number; vy: number; r: number }
function collide(p: Rolling, q: Rolling, mp: number, mq: number, onHit?: OnHit) {
  const dx = q.x - p.x, dy = q.y - p.y, d = Math.sqrt(dx * dx + dy * dy), over = p.r + q.r - d
  if (over <= 0 || d < 1e-6) return false
  const x = dx / d, y = dy / d, into = (p.vx - q.vx) * x + (p.vy - q.vy) * y, all = mp + mq
  p.x -= (x * over * mq) / all
  p.y -= (y * over * mq) / all
  q.x += (x * over * mp) / all
  q.y += (y * over * mp) / all
  if (into <= 0) return false
  const hit = ((1 + CLICK) * into) / all
  p.vx -= hit * mq * x
  p.vy -= hit * mq * y
  q.vx += hit * mp * x
  q.vy += hit * mp * y
  onHit?.(into * 0.3, p.x + x * p.r, p.y + y * p.r)
  return true
}

function move(w: World, b: Ball, time: number, onHit?: OnHit) {
  if (b.sunk || b.lost) return
  if (b.tube > 0) {
    b.tube -= DT
    b.age += DT
    if (b.tube <= 0 && b.gun) {
      const o = w.hole.cannons![b.gun - 1], a = cannonAngle(o, time), far = cannonReach(o, Math.hypot(b.vx, b.vy), w.tuning.pace)
      b.vx = (Math.cos(a) * far * w.tuning.pace) / FLIGHT
      b.vy = (Math.sin(a) * far * w.tuning.pace) / FLIGHT
      b.air = b.fly = FLIGHT / w.tuning.pace
      b.gun = b.clear = 0
    }
    return
  }
  if (b.ride) {
    const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy), at = onRail(w.hole.grinds![b.ride - 1], (b.along += v * DT))!
    b.age += DT
    b.x = at.x
    b.y = at.y
    b.vx = at.ux * v
    b.vy = at.uy * v
    if (at.end) b.ride = b.clear = b.free = 0
    return
  }
  if (b.free > 0) { roll(w, b, onHit); return }
  const flying = b.air > 0
  if (flying && (b.air -= DT) <= 0) b.clear = 0
  const { hole, tuning, decel, drag } = w

  const cx = hole.cup.x - b.x, cy = hole.cup.y - b.y
  const cd = Math.sqrt(cx * cx + cy * cy)
  if (!flying && cd < CUP_R) {
    // Over the cup: fall in if slow enough, otherwise curl around the lip.
    b.overCup += DT * tuning.pace
    if (b.overCup >= tuning.cupTime) { b.sunk = true; return }
    const pull = (CUP_PULL * tuning.pace * tuning.pace * DT) / Math.max(cd, 0.5)
    b.vx += cx * pull
    b.vy += cy * pull
  } else b.overCup = 0

  const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy)
  if (speed > 0) {
    b.age += DT
    if (b.age > PARKED) { b.vx = 0; b.vy = 0; return }
    if (!flying && b.boosted < PAD_LIMIT) for (const p of w.pads) {
      if (within(b, p)) {
        const c = p.cos, s = p.sin
        // Any touch, even a corner, sends the ball along the arrows at the same speed.
        b.used |= USED.pad
        b.boosted += DT * tuning.pace
        const f = 1 - Math.exp(-120 * tuning.pace * DT)
        b.vx += (c * PAD_SPEED * tuning.pace - b.vx) * f
        b.vy += (s * PAD_SPEED * tuning.pace - b.vy) * f
      }
    }
    let grip = 1, px = 0, py = 0
    if (!flying) {
      if (b.r > SMALL_R && hole.mushrooms?.some((o) => Math.hypot(b.x - o.c.x, b.y - o.c.y) < o.r)) { b.r = SMALL_R; b.clear = 0; b.used |= USED.mushroom }
      const prism = !b.split && hole.prisms?.find((o) => Math.hypot(b.x - o.c.x, b.y - o.c.y) < o.r)
      if (prism) {
        b.split = true
        b.used |= USED.prism
        b.twins = [-1, 1].map((k, i) => {
          const c = Math.cos(k * prism.spread), s = Math.sin(k * prism.spread)
          return { ...b, vx: b.vx * c - b.vy * s, vy: b.vx * s + b.vy * c, id: i + 1, twins: ALONE, luck: b.luck + (i + 1) * 0x3779b9 }
        })
      }
      const sliding = hole.chutes?.some((o) => onChute(b, o))
      if (sliding) { grip = GRIP.ice; b.used |= USED.chute }
      const hop = hole.trampolines?.some((o) => Math.hypot(b.x - o.c.x, b.y - o.c.y) < o.r)
      if (hop) { b.air = b.fly = AIR_TIME / tuning.pace; b.used |= USED.trampoline }
      let onSaw = false
      for (const [i, o] of w.seesaws.entries()) {
        if (!within(b, o)) continue
        onSaw = true
        const past = (b.x - o.c.x) * o.cos + (b.y - o.c.y) * o.sin > 0, was = b.tilts[i] ?? -1
        const tilt = Math.max(-1, Math.min(1, was + ((past ? 2 : -2) * tuning.pace * DT) / TIP_TIME))
        if (tilt !== was) { b.tilts = [...b.tilts]; b.tilts[i] = tilt }
        const f = tilt * o.push * (tilt > 0 ? TIP_KICK : 1)
        px += o.cos * f
        py += o.sin * f
        b.used |= USED.seesaw
      }
      const onDisc = hole.discs?.find((o) => Math.hypot(b.x - o.c.x, b.y - o.c.y) < o.r)
      if (onDisc) {
        const a = onDisc.spin * ROLL_TURN * tuning.pace * DT, c = Math.cos(a), s = Math.sin(a), vx = b.vx
        b.vx = vx * c - b.vy * s
        b.vy = vx * s + b.vy * c
        b.used |= USED.disc
      }
      for (const z of w.zones) {
        if (hop && z.kind === 'water') continue
        if (sliding || !within(b, z)) continue
        const over = z.kind === 'water' && w.bridges.find((o) => onBridge(b, o, time))
        if (over) { b.used |= over.period ? USED.bridge | USED.ferry : USED.bridge; continue }
        if (z.kind === 'water' && w.traps.some((o) => trapTime(o, time) < SHUT && within(b, o))) { b.used |= USED.trap; continue }
        if (z.kind === 'water' && hole.turners?.some((o) => onTurner(b, o, time))) { b.used |= USED.turner; continue }
        if (z.kind === 'water' && (onDisc || onSaw)) continue
        // Shallows can lie across deeper water, and only count once.
        if (z.kind === 'water' && b.air > 0) continue
        if (z.kind === 'water' && speed >= SKIP_SPEED * tuning.pace && (z.skip || w.zones.some((q) => q.skip && within(b, q)))) {
          b.vx *= SKIP_KEEP
          b.vy *= SKIP_KEEP
          b.air = b.fly = SKIP_AIR / tuning.pace
          b.used |= USED.skip
          continue
        }
        if (z.kind === 'water') { b.lost = true; b.vx = b.vy = 0; return }
        grip *= GRIP[z.kind]
        b.used |= z.kind === 'slope' ? USED.slope : z.kind === 'sand' ? USED.ground | USED.sand : USED.ground
        px += z.cos * z.push
        py += z.sin * z.push
      }
      for (const h of hole.hills ?? []) {
        const dx = b.x - h.c.x, dy = b.y - h.c.y, d = Math.sqrt(dx * dx + dy * dy)
        if (d >= h.r || d < 0.01) continue
        // Flat in the middle, so a ball can settle there.
        const f = (h.push * Math.min(1, d / 8)) / d
        px += dx * f
        py += dy * f
        b.used |= USED.slope
      }
      for (const m of hole.magnets ?? []) {
        const dx = b.x - m.c.x, dy = b.y - m.c.y, d = Math.sqrt(dx * dx + dy * dy)
        if (d >= m.r) continue
        const f = (m.push * (1 - d / m.r)) / d
        px -= dx * f
        py -= dy * f
        b.used |= USED.magnet
      }
      for (const r of w.ramps)
        if (within(b, r) && b.vx * r.cos + b.vy * r.sin > Math.max(0.6 * speed, 60 * tuning.pace)) {
          b.air = b.fly = AIR_TIME / tuning.pace
          b.used |= USED.jump
        }
      for (const [i, { points: [p, q], mouth }] of hole.grinds?.entries() ?? [])
        if (Math.hypot(b.x - p.x, b.y - p.y) < (mouth ? mouth + 1.5 : CATCH) && speed > 40 * tuning.pace && b.vx * (q.x - p.x) + b.vy * (q.y - p.y) > (mouth ? -0.17 : 0.64) * speed * Math.hypot(q.x - p.x, q.y - p.y)) {
          b.ride = i + 1
          b.along = 0
          b.used |= USED.grind
          return
        }
      for (const [i, o] of hole.cannons?.entries() ?? [])
        if (Math.hypot(b.x - o.c.x, b.y - o.c.y) < LOAD) {
          b.x = o.c.x
          b.y = o.c.y
          b.gun = i + 1
          b.tube = FUSE / tuning.pace
          b.used |= USED.cannon
          return
        }
      for (const p of hole.pipes ?? [])
        if (Math.hypot(b.x - p.from.x, b.y - p.from.y) < MOUTH) {
          const out = Math.max(speed, 90 * tuning.pace)
          b.x = p.to.x
          b.y = p.to.y
          b.vx = Math.cos(p.angle) * out
          b.vy = Math.sin(p.angle) * out
          b.tube = TUBE_TIME / tuning.pace
          b.clear = 0
          b.used |= USED.pipe
          return
        }
    }
    if (!flying && hole.portals) {
      let inside = false
      for (const o of hole.portals) {
        const from = Math.hypot(b.x - o.a.x, b.y - o.a.y) < o.r ? o.a : Math.hypot(b.x - o.b.x, b.y - o.b.y) < o.r ? o.b : null
        if (!from) continue
        inside = true
        if (b.warped) break
        // Shifted over without turning, so the shot carries on as if nothing happened.
        const to = from === o.a ? o.b : o.a
        b.x += to.x - from.x
        b.y += to.y - from.y
        b.clear = 0
        b.used |= USED.portal
        break
      }
      b.warped = inside
    }
    const push = Math.hypot(px, py)
    if (push) {
      b.vx += px * tuning.pace * tuning.pace * DT
      b.vy += py * tuning.pace * tuning.pace * DT
    }
    const now = Math.sqrt(b.vx * b.vx + b.vy * b.vy)
    const tired = b.age > TIRED ? 1 + (b.age - TIRED) * 4 : 1
    const next = now - (flying ? 0 : (decel + drag * now) * grip * tired * DT)
    // On a steep slope a ball that slows to nothing rolls back down.
    const steep = push * tuning.pace * tuning.pace > decel * grip
    if (next <= 0 && cd >= CUP_R && !steep) { b.vx = 0; b.vy = 0 }
    else if (now > 0) {
      const f = Math.min(Math.max(next, 0.01), MAX_SPEED) / now
      b.vx *= f
      b.vy *= f
    }
    b.x += b.vx * DT
    b.y += b.vy * DT
    b.clear -= Math.sqrt(b.vx * b.vx + b.vy * b.vy) * DT

    if (b.clear <= 0) walls(w, b, flying, steep, onHit)
  }

  if (flying) {
    // Only the outer wall was looked at in the air. Once down, look at them all, or the ball sinks into one unnoticed.
    if (b.air <= 0) b.clear = 0
    return
  }
  if (b.wait-- <= 0) {
    b.free = room(w, b)
    if (b.free <= 0) b.wait = 5
  }
  if (b.free > 0) return
  const strike = (g: number, wx: number, wy: number, loss = tuning.bounceLoss) => {
    const x = b.x, y = b.y
    const hit = bounce(b, g, loss, wx, wy)
    b.clear = 0
    if (hit) onHit?.(hit, b.x - n.x * BALL_R, b.y - n.y * BALL_R)
    // Nothing can squeeze the ball through a wall.
    for (const k of w.fixed)
      if (crosses(x, y, b.x, b.y, k) || gap(b, k.a.x, k.a.y, k.b.x, k.b.y, k.r) < -0.7 * BALL_R) { b.x = x; b.y = y; break }
    return hit
  }
  const kick = () => {
    if (b.kicks++ >= MAX_KICKS) return
    const f = Math.max(1, (KICK * tuning.pace) / Math.hypot(b.vx, b.vy))
    b.vx *= f
    b.vy *= f
  }
  hole.buttons?.forEach((o, i) => {
    const to = o.to ?? o.c, g = gap(b, o.c.x, o.c.y, to.x, to.y, o.r)
    if (!o.to) { if (g + b.r < 0) press(b, i) }
    else if (g < 0 && strike(g, 0, 0, 0)) { press(b, i); kick() }
  })
  for (const o of hole.gates ?? []) {
    const k = pressedShift(b, o.button), v = k > 0 && k < 1 ? 1 / SLIDE_TIME : 0
    const g = gap(b, o.a.x + o.move.x * k, o.a.y + o.move.y * k, o.b.x + o.move.x * k, o.b.y + o.move.y * k, o.r)
    if (g < 0) strike(g, o.move.x * v, o.move.y * v)
  }
  if (b.age <= PARKED) for (const m of hole.mills ?? []) {
    if (Math.abs(b.x - m.c.x) > m.half + 8 || b.y > m.c.y + 10 || b.y < m.c.y - m.deep) continue
    b.used |= USED.mill
    for (let i = 0; i < m.arms; i++) {
      const a = sailAngle(m, time, i)
      if (Math.cos(a) < SAIL_LOW) continue
      const x = m.c.x + m.len * Math.sin(a), y = m.c.y + 2, g = gap(b, x - 2, y, x + 2, y, 1.5)
      if (g < 0) strike(g, m.len * m.speed * Math.cos(a), 0)
    }
  }
  hole.panes?.forEach((o, i) => {
    if (b.broken[i] && !o.brick) return
    const g = gap(b, o.a.x, o.a.y, o.b.x, o.b.y, o.r)
    if (g >= 0) return
    if (b.broken[i]) { b.used |= USED.gap; return }
    if (o.brick) {
      if (!strike(g, 0, 0)) return
      b.broken = [...b.broken]
      b.broken[i] = true
      b.used |= USED.brick
      return
    }
    if (-(b.vx * n.x + b.vy * n.y) < SMASH * tuning.pace) { strike(g, 0, 0); return }
    b.broken = [...b.broken]
    b.broken[i] = true
    b.used |= USED.pane
    b.vx *= THROUGH
    b.vy *= THROUGH
  })
  for (const o of hole.hoops ?? []) {
    const dx = b.x - o.c.x, dy = b.y - o.c.y, d = Math.hypot(dx, dy), at = Math.atan2(dy, dx)
    if (d >= o.r) b.swept = 0
    else {
      if (b.swept) b.swept += around(at - b.facing)
      b.swept ||= 1e-9
      b.facing = at
      if (Math.abs(b.swept) > LOOPED) b.used |= USED.hoop
    }
    if (Math.abs(d - o.r) > RIM + b.r) continue
    const mid = hoopAngle(o, time), off = around(at - mid)
    if (Math.abs(off) < o.gap / 2) {
      // In the gap: only its two rounded ends are in the way.
      const end = mid + (Math.sign(off) || 1) * (o.gap / 2), x = o.c.x + Math.cos(end) * o.r, y = o.c.y + Math.sin(end) * o.r, g = gap(b, x, y, x, y, RIM)
      if (g < 0) strike(g, 0, 0)
      continue
    }
    const way = d < o.r ? -1 : 1, g = (d - o.r) * way - RIM - b.r, before = b.used
    if (g >= 0) continue
    n.x = (dx / d) * way
    n.y = (dy / d) * way
    if (way > 0 || !hug(b, g, onHit, o.sticky ? 0.995 : HUG)) strike(g, 0, 0)
    else { b.used = before; b.clear = 0 }
  }
  for (const p of hole.pegs ?? []) {
    const g = gap(b, p.c.x, p.c.y, p.c.x, p.c.y, p.r)
    if (g >= 0) continue
    const nx = n.x, ny = n.y
    if (!bounce(b, g, PEG_LOSS, 0, 0)) continue
    b.clear = 0
    b.plinks++
    // Turned by luck, and always off to one side, or the wind would pin it there.
    const a = (chance(b) * 2 - 1) * PEG_TURN, c = Math.cos(a), s = Math.sin(a), vx = b.vx * c - b.vy * s, vy = b.vx * s + b.vy * c
    const out = Math.max(PEG_OUT, vx * nx + vy * ny), side = vy * nx - vx * ny, aside = Math.max(PEG_SIDE, Math.abs(side)) * (side < 0 ? -1 : 1)
    b.vx = out * nx - aside * ny
    b.vy = out * ny + aside * nx
  }
  for (const p of hole.bumpers ?? []) {
    const g = gap(b, p.a.x, p.a.y, p.b.x, p.b.y, p.r)
    if (g >= 0 || !strike(g, 0, 0, 0)) continue
    b.used |= USED.bumper
    kick()
  }
  for (const d of hole.doors ?? []) {
    const g = gap(b, d.a.x, d.a.y, d.b.x, d.b.y, 0.8)
    if (g >= 0) continue
    b.used |= USED.door
    if (b.vx * Math.cos(d.angle) + b.vy * Math.sin(d.angle) <= 0) strike(g, 0, 0)
  }
  if (b.age <= PARKED) for (const s of hole.sliders ?? []) {
    const k = sliderShift(s, time), speed = Math.cos((time / s.period) * Math.PI * 2 + s.phase) * ((Math.PI * 2) / s.period)
    const g = gap(b, s.a.x + s.move.x * k, s.a.y + s.move.y * k, s.b.x + s.move.x * k, s.b.y + s.move.y * k, s.r)
    if (g < BALL_R * 2) b.used |= USED.slider
    if (g < 0) strike(g, s.move.x * speed, s.move.y * speed)
  }
  if (b.age <= PARKED) for (const o of hole.discs ?? []) for (let k = 0; k < (o.dishes?.count ?? 0); k++) {
    const at = dishAt(o, k, time), g = gap(b, at.x, at.y, at.x, at.y, o.dishes!.r), turn = discTurn(o)
    if (g < 0) strike(g, -turn * (at.y - o.c.y), turn * (at.x - o.c.x))
  }
  if (b.age <= PARKED) for (const o of hole.wreckers ?? []) {
    const dx = b.x - o.c.x, dy = b.y - o.c.y, off = Math.atan2(dy, dx) - o.angle, lean = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))
    if (lean < o.swing + 0.2 && Math.abs(Math.hypot(dx, dy) - o.len) < o.r + BALL_R) b.used |= USED.slider
    const at = wreckerAt(o, time), g = gap(b, at.x, at.y, at.x, at.y, o.r)
    if (g >= 0) continue
    const turn = o.swing * ((Math.PI * 2) / o.period) * Math.cos((time / o.period) * Math.PI * 2 + o.phase)
    strike(g, -turn * (at.y - o.c.y), turn * (at.x - o.c.x))
  }
  if (b.age <= PARKED) for (const o of hole.turners ?? []) {
    const a = turnerAngle(o, time), x = Math.cos(a), y = Math.sin(a), turn = turnerSpeed(o, time)
    for (const side of [-1, 1]) {
      const d = side * (o.w / 2 + RAIL), cx = o.c.x - y * d, cy = o.c.y + x * d
      const g = gap(b, cx - x * o.len, cy - y * o.len, cx + x * o.len, cy + y * o.len, RAIL)
      if (g >= 0) continue
      b.used |= USED.turner
      strike(g, -turn * (b.y - o.c.y), turn * (b.x - o.c.x))
    }
  }
  // A parked ball is left alone, so a propeller can't keep it moving for good.
  if (b.age <= PARKED) for (const s of hole.spinners) {
    const reach = s.len + s.r + BALL_R
    const dx = b.x - s.c.x, dy = b.y - s.c.y
    if (dx * dx + dy * dy > reach * reach) continue
    b.used |= USED.spinner
    for (let i = 0; i < s.arms; i++) {
      const a = spinnerAngle(s, time, i)
      const g = gap(b, s.c.x, s.c.y, s.c.x + Math.cos(a) * s.len, s.c.y + Math.sin(a) * s.len, s.r)
      if (g >= 0) continue
      strike(g, -s.speed * (b.y - s.c.y), s.speed * (b.x - s.c.x))
    }
  }
}

/** How much speed a peg takes, and the most it can turn a ball. */
const PEG_LOSS = 0.5
const PEG_TURN = 0.7
/** A ball leaves a peg at least this fast, straight out and sideways. */
const PEG_OUT = 12
const PEG_SIDE = 34
/** The next random number, 0-1, from the luck this ball was given. */
function chance(b: Ball) {
  b.luck = (b.luck + 0x6d2b79f5) | 0
  let t = Math.imul(b.luck ^ (b.luck >>> 15), 1 | b.luck)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** Whether a move from one point to another passes through a wall's middle line. */
function crosses(x0: number, y0: number, x1: number, y1: number, { a, b }: Wall) {
  const side = (px: number, py: number, qx: number, qy: number, x: number, y: number) => (qx - px) * (y - py) - (qy - py) * (x - px) > 0
  return side(a.x, a.y, b.x, b.y, x0, y0) !== side(a.x, a.y, b.x, b.y, x1, y1) && side(x0, y0, x1, y1, a.x, a.y) !== side(x0, y0, x1, y1, b.x, b.y)
}

export interface ShotResult { sunk: boolean; bounces: number; time: number; ball: Ball }
export function shoot(w: World, from: Vec, angle: number, power: number, startTime = 0, onStep?: (b: Ball) => void, luck = 0): ShotResult {
  const b = newBall(from)
  b.luck = luck * 7919
  const v = launchSpeed(power, w.tuning)
  b.vx = Math.cos(angle) * v
  b.vy = Math.sin(angle) * v
  let t = 0
  for (let i = 0; i < 240 * 12 && moving(b); i++) {
    step(w, b, startTime + t)
    t += DT
    onStep?.(b)
  }
  return { sunk: b.sunk, bounces: b.bounces, time: t, ball: b }
}
