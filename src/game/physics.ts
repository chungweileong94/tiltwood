import { doorState, type Spring } from './hazards.ts'
import { WALL_WIDTH, type Maze, type Point } from './maze.ts'

export const BALL_RADIUS = 0.285
export const STEP = 1 / 120
export const MAX_SPEED = 4.6
export const FALL_DURATION = 0.48
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export function limit(x: number, y: number): Point {
  const length = Math.max(1, Math.hypot(x, y))
  return { x: x / length, y: y / length }
}

export interface Fall {
  from: Point
  into: Point
  time: number
  won: boolean
  timed: boolean
}

export class Run {
  readonly maze: Maze
  readonly ball: Point
  readonly velocity = { x: 0, y: 0 }
  readonly stars = new Set<number>()
  elapsed = 0
  // Simulation time never jumps forward on a slow frame or when resuming.
  time = 0
  rebound?: { rail: Spring; time: number; force: number }
  fall?: Fall

  constructor(maze: Maze) {
    this.maze = maze
    this.ball = { ...maze.start }
  }

  get finished() {
    return !!this.fall && this.fall.time >= FALL_DURATION
  }

  // Fixed steps keep the ball's maximum travel per step well below a wall's width.
  // Return just the hardest normal impulse, including when two walls meet.
  step(input: Point) {
    const ball = this.ball
    const v = this.velocity
    if (this.fall) {
      const f = this.fall
      f.time = Math.min(f.time + STEP, FALL_DURATION)
      const t = 1 - (1 - f.time / FALL_DURATION) ** 4
      ball.x = f.from.x + (f.into.x - f.from.x) * t
      ball.y = f.from.y + (f.into.y - f.from.y) * t
      return 0
    }
    this.time += STEP
    if (!this.elapsed && !input.x && !input.y) return 0
    this.elapsed += STEP
    const icy = this.maze.ice.some(
      (p) => Math.abs(p.x - ball.x) < 0.44 && Math.abs(p.y - ball.y) < 0.44,
    )
    const acceleration = icy ? 10.5 : 19.5
    v.x += input.x * acceleration * STEP
    v.y += input.y * acceleration * STEP
    const speed = Math.hypot(v.x, v.y)
    const drag = icy ? 0.36 : !input.x && !input.y ? 5.5 : 3.6
    const remaining = clamp((speed - (icy ? 0.14 : 0.8) * STEP) / (1 + drag * STEP), 0, MAX_SPEED)
    const damping = speed ? remaining / speed : 0
    v.x *= damping
    v.y *= damping
    ball.x += v.x * STEP
    ball.y += v.y * STEP

    let impact = 0
    const half = WALL_WIDTH / 2
    for (const wall of this.maze.walls) {
      const dx = ball.x - clamp(ball.x, wall.x1 - half, wall.x2 + half)
      const dy = ball.y - clamp(ball.y, wall.y1 - half, wall.y2 + half)
      const d2 = dx * dx + dy * dy
      if (d2 >= BALL_RADIUS * BALL_RADIUS || d2 === 0) continue
      const d = Math.sqrt(d2)
      const nx = dx / d,
        ny = dy / d
      ball.x += nx * (BALL_RADIUS - d)
      ball.y += ny * (BALL_RADIUS - d)
      const inward = -(v.x * nx + v.y * ny)
      if (inward <= 0) continue
      // Let a careful player brush a rail. A direct, faster hit releases
      // its spring along the contact normal, preserving tangential movement.
      const rail =
        inward > 0.95 &&
        this.maze.springs.find((s) =>
          s.vertical
            ? wall.x1 === wall.x2 && s.x === wall.x1 && Math.abs(s.y - ball.y) <= 0.42
            : wall.y1 === wall.y2 && s.y === wall.y1 && Math.abs(s.x - ball.x) <= 0.42,
        )
      let exit = inward > 0.85 ? inward * 0.28 : 0
      if (rail && (!this.rebound || this.time - this.rebound.time > 0.18)) {
        exit = Math.min(MAX_SPEED, 3.4 + inward * 0.66)
        this.rebound = { rail, time: this.time, force: inward / MAX_SPEED }
      }
      v.x += nx * (inward + exit)
      v.y += ny * (inward + exit)
      if (rail) {
        const cap = Math.max(1, Math.hypot(v.x, v.y) / MAX_SPEED)
        v.x /= cap
        v.y /= cap
      }
      if (inward > 0.65) impact = Math.max(impact, inward / MAX_SPEED)
    }
    this.maze.stars.forEach((star, i) => {
      if (!this.stars.has(i) && distance(ball, star) < 0.41) this.stars.add(i)
    })
    const trap = this.maze.traps.find((p) => distance(ball, p) < 0.245)
    const door = this.maze.doors.find(
      (p) => distance(ball, p) < 0.265 && doorState(p, this.time).open,
    )
    if (trap || door || distance(ball, this.maze.goal) < 0.31) {
      this.fall = {
        from: { ...ball },
        into: trap ?? door ?? this.maze.goal,
        won: !trap && !door,
        timed: !!door,
        time: 0,
      }
      v.x = v.y = 0
    }
    return impact
  }
}
