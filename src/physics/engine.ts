import type { Vec2 } from './vec2'
import { vec2, add, scale, lenSq } from './vec2'

const FRICTION = 0.985
const STOP_THRESHOLD_SQ = 0.01

export interface Ball {
  pos: Vec2
  vel: Vec2
  radius: number
}

export function createBall(x: number, y: number, radius: number = 8): Ball {
  return { pos: vec2(x, y), vel: vec2(0, 0), radius }
}

export function isBallMoving(ball: Ball): boolean {
  return lenSq(ball.vel) > STOP_THRESHOLD_SQ
}

export function stepBall(ball: Ball): void {
  if (!isBallMoving(ball)) {
    ball.vel.x = 0
    ball.vel.y = 0
    return
  }

  ball.pos = add(ball.pos, ball.vel)
  ball.vel = scale(ball.vel, FRICTION)
}

/**
 * Fixed-timestep simulation: runs `stepBall` N times per frame
 * to decouple physics rate from display refresh rate.
 * At 120Hz sim with 60fps display, that's 2 steps per frame.
 */
const SIM_HZ = 120
const FRAME_HZ = 60
const STEPS_PER_FRAME = SIM_HZ / FRAME_HZ

export function simulate(ball: Ball): void {
  for (let i = 0; i < STEPS_PER_FRAME; i++) {
    stepBall(ball)
  }
}
