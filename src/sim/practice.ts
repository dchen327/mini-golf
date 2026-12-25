// The tutorial's two holes. They aren't in the course, so they have no number, rating or saved time.
import type { Hole } from './physics.ts'

const room = [{ x: 5, y: 5 }, { x: 95, y: 5 }, { x: 95, y: 165 }, { x: 5, y: 165 }]
const blank = { outline: room, walls: [], spinners: [], pads: [] }

/** `shot` is the most forgiving way in, which the moving finger shows. */
export const PRACTICE: { hole: Hole; shot: { angle: number; power: number }; text: string }[] = [
  { hole: { ...blank, name: 'Practice 1', tee: { x: 50, y: 112 }, cup: { x: 50, y: 46 } }, shot: { angle: -Math.PI / 2, power: 0.62 }, text: 'Drag down, then let go to shoot' },
  { hole: { ...blank, name: 'Practice 2', tee: { x: 50, y: 120 }, cup: { x: 40, y: 24 }, walls: [{ a: { x: 30, y: 72 }, b: { x: 95, y: 72 }, r: 2.5 }] }, shot: { angle: -2.19, power: 0.52 }, text: 'Now bounce it off the side wall' },
]
