// verify.ts: the last look before new levels go out. Compares with the last commit, and stops the job if anything is off.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { COURSE, FRESH } from '../../src/sim/course.ts'
import { loopTime } from '../../src/sim/analyze.ts'
import { DEFAULT_TUNING as T, newWorld, shoot } from '../../src/sim/physics.ts'
import { type ShotFile, unpack } from '../../src/sim/shots.ts'

const old = JSON.parse(execFileSync('git', ['show', 'HEAD:src/sim/shots.json'], { encoding: 'utf8', maxBuffer: 1e9 })) as ShotFile
const now = JSON.parse(readFileSync(new URL('../../src/sim/shots.json', import.meta.url), 'utf8')) as ShotFile
const names = COURSE.map((h) => h.name), fresh = names.filter((n) => !old.holes[n]), wrong: string[] = []
const server = new RegExp(readFileSync(new URL('../../api/ratings.ts', import.meta.url), 'utf8').match(/=> \/(.*?)\/\.test\(name\)/)![1])
if (new Set(names).size !== names.length) wrong.push('two levels share a name')
if (new Set(FRESH).size !== FRESH.length) wrong.push('a level is in New twice')
for (const n of names) if (!server.test(n)) wrong.push(`${n}: the server refuses this name`)
for (const n of Object.keys(old.holes)) if (JSON.stringify(old.holes[n]) !== JSON.stringify(now.holes[n])) wrong.push(`${n}: an old level changed`)
for (const n of fresh) {
  const h = COURSE.find((x) => x.name === n)!, { routes } = unpack(now.holes[n]), w = newWorld(h, T), [r] = routes
  if (!r || r.chance < 0.65) wrong.push(`${n}: no fair winning shot`)
  else if (!shoot(w, h.tee, r.best.angle, r.best.power, r.start + loopTime(h)).sunk) wrong.push(`${n}: its saved shot misses`)
}
console.log(names.length, 'levels,', fresh.length, 'new,', FRESH.length, 'in New.', wrong.length ? `\n${wrong.join('\n')}` : 'All fine.')
if (wrong.length) process.exit(1)
