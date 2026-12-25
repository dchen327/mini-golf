import { type Hole, type Vec, BALL_R } from './physics.ts'

const v = (x: number, y: number): Vec => ({ x, y })
const UP = -Math.PI / 2

/**
 * Part of an ellipse wall, set back by the ball's radius so the ball's centre
 * bounces on the true ellipse: leave one focus, arrive at the other.
 * Angles in degrees, 0 = right, 90 = down.
 */
export function ellipse(c: Vec, rx: number, ry: number, from: number, to: number, steps = 64): Vec[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180
    const nx = Math.cos(a) / rx, ny = Math.sin(a) / ry
    const l = Math.hypot(nx, ny)
    return v(c.x + rx * Math.cos(a) + (nx / l) * BALL_R, c.y + ry * Math.sin(a) + (ny / l) * BALL_R)
  })
}

export const HOLES: Hole[] = [
  {
    // Tee and cup are the two foci of the curved left wall.
    name: 'The Whisper',
    tee: v(50, 148.7),
    cup: v(50, 21.3),
    outline: [...ellipse(v(50, 85), 43, 77, 90, 270), v(78, 5), v(95, 22), v(95, 148), v(78, 165)],
    walls: [
      { a: v(36, 85), b: v(64, 85), r: 3 },
      { a: v(50, 71), b: v(50, 99), r: 3 },
    ],
    spinners: [],
    pads: [],
  },
  {
    name: 'Zigzag',
    tee: v(70, 152),
    cup: v(30, 24),
    outline: [v(28, 5), v(72, 5), v(95, 28), v(95, 42), v(44, 68), v(95, 94), v(95, 165), v(5, 165), v(5, 138), v(56, 112), v(5, 86), v(5, 28)],
    walls: [],
    spinners: [],
    pads: [],
  },
  {
    name: 'Windmill',
    tee: v(65, 150),
    cup: v(65, 24),
    outline: [v(20, 5), v(80, 5), v(95, 20), v(95, 55), v(76, 72), v(76, 98), v(95, 115), v(95, 165), v(5, 165), v(5, 115), v(24, 98), v(24, 72), v(5, 55), v(5, 20)],
    walls: [],
    spinners: [{ c: v(50, 85), arms: 3, len: 21, r: 2, speed: -1.2, phase: 0 }],
    pads: [],
  },
  {
    // Through the slot, or over the top off the curved back wall.
    name: 'Two Ways',
    tee: v(50, 152),
    cup: v(50, 34),
    outline: [...ellipse(v(50, 93), 61, 85, 224, 316), v(92.4, 165), v(7.6, 165)],
    walls: [
      { a: v(28, 62), b: v(43, 54), r: 2.5 },
      { a: v(57, 54), b: v(72, 62), r: 2.5 },
    ],
    spinners: [],
    pads: [],
  },
  {
    name: 'Slingshot',
    tee: v(83, 150),
    cup: v(17, 97),
    outline: [...ellipse(v(50, 50), 42.2, 42.2, 180, 360), v(95, 165), v(71, 165), ...ellipse(v(50, 50), 18.2, 18.2, 360, 180, 32), v(29, 122), v(5, 122)],
    walls: [],
    spinners: [],
    pads: [{ c: v(83, 105), w: 16, h: 22, angle: UP }],
  },
]
