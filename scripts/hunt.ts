// npm run hunt -- <part> <parts> <seconds> <seed>: search this share of the
// grid of ideas in blends.ts on every core, and save what's good in found/.
// pool-scatter.1, pool-scatter.2... search the same pool table layout from different starts.
import { execFile, execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'

const [part = '0', parts = '1', seconds = '60', seed = '1', only] = process.argv.slice(2)
const blends = new URL('./blends.ts', import.meta.url).pathname, node = (args: string[]) => [...process.execArgv, blends, ...args]
const pairs = (only ? only.split(',') : execFileSync(process.execPath, node(['list']), { encoding: 'utf8' }).trim().split('\n')).filter((_, i) => i % +parts === +part)
mkdirSync('found', { recursive: true })
let good = 0
const next = async () => {
  for (let pair = pairs.shift(); pair; pair = pairs.shift()) {
    const text = await new Promise<string>((ok) => execFile(process.execPath, pair!.startsWith('pool-') ? [...process.execArgv, new URL('./pool.ts', import.meta.url).pathname, pair!.slice(5).split('.')[0], seconds, `${+seed + 50 * +(pair!.split('.')[1] ?? 0)}`] : node([pair!, seconds, seed]), { maxBuffer: 1e8 }, (e, out) => ok(e ? '' : out)))
    if (!text) { console.log(pair, 'FAILED'); continue }
    const r = JSON.parse(text) as { passed: number; drawn: number; why: Record<string, number>; best: { note: string }[] }
    if (r.passed) { good++; writeFileSync(`found/${pair}-${seed}.json`, text) }
    console.log(pair, r.drawn, 'drawn', r.passed, 'good', r.best[0]?.note ?? JSON.stringify(r.why))
  }
}
await Promise.all(Array.from({ length: Math.max(2, availableParallelism()) }, next))
console.log(good, 'ideas have a good hole')
