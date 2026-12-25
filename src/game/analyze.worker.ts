import { analyze, rateRoutes } from '../sim/analyze.ts'
import type { Hole, Tuning } from '../sim/physics.ts'
import type { RatedMap } from '../sim/shots.ts'

self.onmessage = (e: MessageEvent<{ hole: Hole; tuning: Tuning }>) => {
  const { hole, tuning } = e.data
  const { ways, ...map } = analyze(hole, tuning)
  const rated: RatedMap = { ...map, routes: rateRoutes(hole, tuning, ways) }
  self.postMessage(rated)
}
