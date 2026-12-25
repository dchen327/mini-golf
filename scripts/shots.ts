// npm run shots: save every hole's winning shots to src/sim/shots.json. Holes
// that haven't changed are kept, unless the physics or the analyser changed.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { analyze, rateRoutes } from '../src/sim/analyze.ts'
import { COURSE } from '../src/sim/course.ts'
import { DEFAULT_TUNING } from '../src/sim/physics.ts'
import { type Saved, type ShotFile, holeKey, pack } from '../src/sim/shots.ts'

const at = (path: string) => new URL(path, import.meta.url)
const one = process.argv[2]
if (one !== undefined) {
  const hole = COURSE[+one], { ways, ...map } = analyze(hole, DEFAULT_TUNING)
  console.log(JSON.stringify(pack(hole, { ...map, routes: rateRoutes(hole, DEFAULT_TUNING, ways).slice(0, 10) })))
} else {
  const rules = createHash('sha1').update(readFileSync(at('../src/sim/physics.ts'))).update(readFileSync(at('../src/sim/analyze.ts'))).digest('hex')
  const file = at('../src/sim/shots.json')
  const old: ShotFile | null = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null
  const holes: Record<string, Saved> = {}
  const todo: number[] = []
  COURSE.forEach((h, i) => {
    const saved = old?.rules === rules ? old.holes[h.name] : undefined
    if (saved?.key === holeKey(h)) holes[h.name] = saved
    else todo.push(i)
  })
  const fresh = todo.length
  const next = async () => {
    for (let i = todo.shift(); i !== undefined; i = todo.shift()) {
      const out = await new Promise<string>((ok, fail) => execFile(process.execPath, [...process.execArgv, import.meta.filename, String(i)], { maxBuffer: 1e8 }, (e, text) => (e ? fail(e) : ok(text))))
      holes[COURSE[i].name] = JSON.parse(out)
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, next))
  const short = (_: string, x: unknown) => (typeof x === 'number' ? Math.round(x * 1e5) / 1e5 : x)
  const lines = COURSE.map((h) => `${JSON.stringify(h.name)}:${JSON.stringify(holes[h.name], short)}`)
  const text = `{"rules":"${rules}","holes":{\n${lines.join(',\n')}\n}}\n`
  if (!old || text !== readFileSync(file, 'utf8')) writeFileSync(file, text)
  console.log(`Winning shots saved for ${COURSE.length} holes (${fresh} worked out now)`)
}
