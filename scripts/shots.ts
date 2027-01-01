// npm run shots: save every hole's winning shots to src/sim/shots.json. Holes
// that haven't changed are kept. After a physics change, each hole is replayed
// at the edges of its winning patches and at spots all over; only holes where
// something came out different are worked out again. `-- all` redoes every hole.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { analyze, angleAt, loopTime, powerAt, rateRoutes } from '../src/sim/analyze.ts'
import { COURSE } from '../src/sim/course.ts'
import { luckMap } from '../src/sim/luck.ts'
import { type Hole, DEFAULT_TUNING, newWorld, shoot } from '../src/sim/physics.ts'
import { type Saved, type ShotFile, holeKey, pack, unpack } from '../src/sim/shots.ts'

const at = (path: string) => new URL(path, import.meta.url)
const file = at('../src/sim/shots.json')
const load = (): ShotFile | null => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null)

/** Does the hole still play as saved? Tries both sides of every winning patch's edge, and every 29th shot. */
function same(hole: Hole, saved: Saved) {
  if (hole.pegs) return JSON.stringify(pack(hole, luckMap(hole, DEFAULT_TUNING))) === JSON.stringify(saved)
  const { angles, powers, phases, wins, routes } = unpack(saved), w = newWorld(hole, DEFAULT_TUNING), loop = loopTime(hole), grid = { angles, powers }
  for (let c = 0; c < wins.length; c++) {
    const edge = [1, -1, powers, -powers].some((d) => (wins[(c + d + wins.length) % wins.length] ?? 0) !== wins[c])
    if (!edge && c % 29) continue
    let n = 0
    for (let p = 0; p < phases; p++) if (shoot(w, hole.tee, angleAt(grid, Math.floor(c / powers)), powerAt(grid, c % powers), (loop * p) / phases).sunk) n++
    if (n !== wins[c]) return false
  }
  return routes.every((r) => {
    const shot = shoot(w, hole.tee, r.best.angle, r.best.power, r.start + loop)
    return shot.ball.used === r.used && Math.abs(shot.time - r.seconds) < 0.05
  })
}

const run = (...args: string[]) => new Promise<string>((ok, fail) => execFile(process.execPath, [...process.execArgv, import.meta.filename, ...args], { maxBuffer: 1e8 }, (e, text) => (e ? fail(e) : ok(text))))
const [job, which] = process.argv.slice(2)
if (job === 'one') {
  const hole = COURSE[+which], work = () => { const { ways, ...map } = analyze(hole, DEFAULT_TUNING); return { ...map, routes: rateRoutes(hole, DEFAULT_TUNING, ways) } }
  console.log(JSON.stringify(pack(hole, hole.pegs ? luckMap(hole, DEFAULT_TUNING) : work())))
} else if (job === 'check') {
  const old = load()!
  console.log(JSON.stringify(which.split(',').map(Number).filter((i) => same(COURSE[i], old.holes[COURSE[i].name]))))
} else {
  const hash = (path: string) => createHash('sha1').update(readFileSync(at(path))).digest('hex')
  const physics = hash('../src/sim/physics.ts'), analyser = hash('../src/sim/analyze.ts'), rules = `${physics}-${analyser}`
  const old = load(), [was, how] = (old?.rules ?? '').split('-'), cores = Math.min(10, availableParallelism())
  // The analyser decides how shots are grouped, so replaying can't vouch for a change to it.
  const kept = job === 'all' || !old || how !== analyser ? [] : COURSE.flatMap((h, i) => (old.holes[h.name]?.key === holeKey(h) ? [i] : []))
  const good = new Set(was === physics || !kept.length ? kept : (await Promise.all(Array.from({ length: cores }, (_, k) => {
    const mine = kept.filter((_, i) => i % cores === k)
    return mine.length ? run('check', mine.join()) : '[]'
  }))).flatMap((text) => JSON.parse(text) as number[]))
  const holes: Record<string, Saved> = {}, todo: number[] = []
  COURSE.forEach((h, i) => { if (good.has(i)) holes[h.name] = old!.holes[h.name]; else todo.push(i) })
  const fresh = todo.length
  const next = async () => {
    for (let i = todo.shift(); i !== undefined; i = todo.shift()) holes[COURSE[i].name] = JSON.parse(await run('one', String(i)))
  }
  await Promise.all(Array.from({ length: cores }, next))
  const short = (_: string, x: unknown) => (typeof x === 'number' ? Math.round(x * 1e5) / 1e5 : x)
  const lines = COURSE.map((h) => `${JSON.stringify(h.name)}:${JSON.stringify(holes[h.name], short)}`)
  const text = `{"rules":"${rules}","holes":{\n${lines.join(',\n')}\n}}\n`
  if (!old || text !== readFileSync(file, 'utf8')) writeFileSync(file, text)
  console.log(`Winning shots saved for ${COURSE.length} holes (${fresh} worked out now)`)
}
