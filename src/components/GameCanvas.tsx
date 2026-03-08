import { useRef, useEffect } from 'react'
import type { Ball } from '../physics/engine'
import { createBall, simulate, isBallMoving } from '../physics/engine'
import { sub, normalize, scale as scaleVec } from '../physics/vec2'

const GOLF_GREEN = '#2d8a4e'
const BALL_COLOR = '#ffffff'
const SHOOT_SPEED = 5

export function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ballRef = useRef<Ball>(createBall(0, 0))
  const animRef = useRef<number>(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    function resize() {
      canvas!.width = window.innerWidth
      canvas!.height = window.innerHeight
      ballRef.current.pos.x = canvas!.width / 2
      ballRef.current.pos.y = canvas!.height * 0.7
    }

    function draw() {
      const { width, height } = canvas!
      const ball = ballRef.current

      ctx!.fillStyle = GOLF_GREEN
      ctx!.fillRect(0, 0, width, height)

      ctx!.beginPath()
      ctx!.arc(ball.pos.x, ball.pos.y, ball.radius, 0, Math.PI * 2)
      ctx!.fillStyle = BALL_COLOR
      ctx!.fill()

      if (isBallMoving(ball)) {
        ctx!.beginPath()
        ctx!.arc(ball.pos.x, ball.pos.y, ball.radius + 1, 0, Math.PI * 2)
        ctx!.strokeStyle = 'rgba(0,0,0,0.2)'
        ctx!.lineWidth = 2
        ctx!.stroke()
      }
    }

    function loop() {
      simulate(ballRef.current)
      draw()
      animRef.current = requestAnimationFrame(loop)
    }

    function onClick(e: PointerEvent) {
      const ball = ballRef.current
      if (isBallMoving(ball)) return

      const target = { x: e.clientX, y: e.clientY }
      const dir = normalize(sub(target, ball.pos))
      ball.vel = scaleVec(dir, SHOOT_SPEED)
    }

    resize()
    window.addEventListener('resize', resize)
    canvas.addEventListener('pointerdown', onClick)
    animRef.current = requestAnimationFrame(loop)

    return () => {
      window.removeEventListener('resize', resize)
      canvas.removeEventListener('pointerdown', onClick)
      cancelAnimationFrame(animRef.current)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      style={{ display: 'block', width: '100%', height: '100%' }}
    />
  )
}
