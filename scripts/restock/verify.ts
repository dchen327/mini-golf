// verify.ts: the last look before new levels go out. Compares with the last commit. A few new levels without a
// fair winning shot are taken out again, and anything else that's off stops the job.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { COURSE, FRESH } from '../../src/sim/course.ts'
import { loopTime } from '../../src/sim/analyze.ts'
import { DEFAULT_TUNING as T, newWorld, shoot } from '../../src/sim/physics.ts'
import { type ShotFile, unpack } from '../../src/sim/shots.ts'

/** More bad levels than this means something bigger is wrong. */
const MOST_BAD = 10
const old = JSON.parse(execFileSync('git', ['show', 'HEAD:src/sim/shots.json'], { encoding: 'utf8', maxBuffer: 1e9 })) as ShotFile
const now = JSON.parse(readFileSync(new URL('../../src/sim/shots.json', import.meta.url), 'utf8')) as ShotFile
const names = COURSE.map((h) => h.name), fresh = names.filter((n) => !old.holes[n]), wrong: string[] = [], bad: string[] = []
const server = new RegExp(readFileSync(new URL('../../api/ratings.ts', import.meta.url), 'utf8').match(/=> \/(.*?)\/\.test\(name\)/)![1])
if (new Set(names).size !== names.length) wrong.push('two levels share a name')
if (new Set(FRESH).size !== FRESH.length) wrong.push('a level is in New twice')
for (const n of names) if (!server.test(n)) wrong.push(`${n}: the server refuses this name`)
for (const n of Object.keys(old.holes)) if (JSON.stringify(old.holes[n]) !== JSON.stringify(now.holes[n])) wrong.push(`${n}: an old level changed`)
for (const n of fresh) {
  const h = COURSE.find((x) => x.name === n)!, { routes } = unpack(now.holes[n]), w = newWorld(h, T), [r] = routes
  if (!r || r.chance < 0.65) bad.push(`${n}: no fair winning shot`)
  else if (!shoot(w, h.tee, r.best.angle, r.best.power, r.start + loopTime(h)).sunk) bad.push(`${n}: its saved shot misses`)
}
if (bad.length > MOST_BAD) wrong.push(...bad)
else if (bad.length && !wrong.length) {
  const out = new Set(bad.map((b) => b.split(':')[0])), at = (file: string) => new URL(`../../src/sim/${file}`, import.meta.url)
  const read = (file: string) => readFileSync(at(file), 'utf8')
  const pack = (JSON.parse(read('pack.json')) as { name: string }[]).filter((h) => !out.has(h.name))
  writeFileSync(at('pack.json'), `[${pack.map((h) => `\n${JSON.stringify(h)}`).join(',')}]\n`)
  writeFileSync(at('fresh.json'), JSON.stringify((JSON.parse(read('fresh.json')) as string[]).filter((n) => !out.has(n)), null, 2) + '\n')
  const holes = Object.entries(now.holes).filter(([n]) => !out.has(n)).map(([n, s]) => `${JSON.stringify(n)}:${JSON.stringify(s)}`)
  writeFileSync(at('shots.json'), `{"rules":"${now.rules}","holes":{\n${holes.join(',\n')}\n}}\n`)
  console.log(`Taken out again:\n${bad.join('\n')}`)
}
console.log(names.length, 'levels,', fresh.length, 'new,', FRESH.length, 'in New.', wrong.length ? `\n${wrong.join('\n')}` : 'All fine.')
if (wrong.length) process.exit(1)
