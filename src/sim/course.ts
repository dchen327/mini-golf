// Every hole in the game, in sets of five: the handmade ones, then generated.
import type { Hole } from './physics.ts'
import { HOLES } from './holes.ts'
import fresh from './fresh.json' with { type: 'json' }
import pack from './pack.json' with { type: 'json' }

export const SET = 5
export const COURSE: Hole[] = [...HOLES, ...(pack as Hole[])]
/** The latest batch, as positions in COURSE. `npm run generate` replaces the list. */
export const FRESH = fresh.map((name) => COURSE.findIndex((h) => h.name === name)).filter((i) => i >= 0)
