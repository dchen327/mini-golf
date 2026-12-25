// npm run analyze: print how many ways into each hole, and how forgiving they are.
import { analyze } from '../src/sim/analyze.ts'
import { DEFAULT_TUNING } from '../src/sim/physics.ts'
import { COURSE } from '../src/sim/course.ts'

const deg = (r: number) => Math.round((r * 180) / Math.PI)
// Pass hole numbers to check only those, so several can run side by side.
const only = process.argv.slice(2).map(Number)
for (const [i, hole] of COURSE.entries()) {
  if (only.length && !only.includes(i + 1)) continue
  const t = performance.now()
  const m = analyze(hole, DEFAULT_TUNING)
  const share = m.wins.reduce((a, b) => a + b, 0) / m.wins.length / m.phases
  console.log(`\n${hole.name}: ${(share * 100).toFixed(2)}% of shots ace, ${m.ways.length} ways (${Math.round(performance.now() - t)}ms)`)
  for (const w of m.ways.slice(0, 7))
    console.log(`  ${w.bounces} bounces  ${w.angle}° x ${w.power}%  cells ${w.cells}  best ${deg(w.best.angle)}° @ ${w.best.power}`)
}
