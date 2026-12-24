import { analyze } from '../sim/analyze.ts'
import type { Hole, Tuning } from '../sim/physics.ts'

self.onmessage = (e: MessageEvent<{ hole: Hole; tuning: Tuning }>) => {
  self.postMessage(analyze(e.data.hole, e.data.tuning))
}
