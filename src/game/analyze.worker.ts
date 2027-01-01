import { analyze, rateRoutes } from '../sim/analyze.ts'
import { luckMap } from '../sim/luck.ts'
import type { Hole, Tuning } from '../sim/physics.ts'
import type { RatedMap } from '../sim/shots.ts'

self.onmessage = (e: MessageEvent<{ hole: Hole; tuning: Tuning }>) => {
  const { hole, tuning } = e.data
  if (hole.pegs) { self.postMessage(luckMap(hole, tuning)); return }
  const { ways, ...map } = analyze(hole, tuning)
  const rated: RatedMap = { ...map, routes: rateRoutes(hole, tuning, ways) }
  self.postMessage(rated)
}
