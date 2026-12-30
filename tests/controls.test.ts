import assert from 'node:assert/strict'

import { test } from 'vite-plus/test'

import { makeMaze, WALL_WIDTH } from '../src/game/maze.ts'
import { BALL_RADIUS, limit, Run, STEP } from '../src/game/physics.ts'
import { impactPulse } from '../src/platform/feedback.ts'
import { gravity, steering } from '../src/platform/tilt.ts'

const still = { x: 0, y: 0 }
test('a new game waits for input and holding against a wall gives one clear impact', () => {
  const run = new Run(makeMaze(1, 6565))
  for (let i = 0; i < 2 / STEP; i++) run.step(still)
  assert.equal(run.elapsed, 0)
  const hits: number[] = []
  for (let t = 0; t < 5 / STEP; t++) {
    const hit = run.step({ x: -1, y: 0 })
    if (hit) hits.push(hit)
  }
  assert.equal(hits.length, 1)
  assert.ok(Math.abs(run.ball.x - BALL_RADIUS - WALL_WIDTH / 2) < 1e-6)
  assert.equal(run.velocity.x, 0)
  assert.ok(impactPulse(hits[0]) < impactPulse(1))
  assert.equal(impactPulse(10), impactPulse(1))
})

test('releasing the direction lets the marble coast to a stop', () => {
  const game = new Run(makeMaze(1, 8))
  const direction = game.maze.links[0].includes(1) ? { x: 1, y: 0 } : { x: 0, y: 1 }
  for (let i = 0; i < 12; i++) game.step(direction)
  const atRelease = game.ball.x + game.ball.y
  for (let i = 0; i < 120; i++) game.step(still)
  assert.ok(game.ball.x + game.ball.y > atRelease)
  assert.equal(Math.hypot(game.velocity.x, game.velocity.y), 0)
  assert.ok(Math.hypot(...Object.values(limit(10, 20))) <= 1)
})

test('tilt centers at a comfortable pose, damps tiny movements and respects sensitivity', () => {
  for (const angle of [0, 90, 180, 270, -90]) {
    const rest = gravity(38, -3, angle)
    assert.deepEqual(steering(rest, rest, 1), still)
    assert.deepEqual(steering(rest, gravity(38.2, -2.5, angle), 1.5), still)
  }
  const rest = gravity(30, 0, 0)
  const now = gravity(35, 0, 0)
  assert.ok(steering(rest, now, 0.5).y < steering(rest, now, 1.5).y)
  assert.ok(steering(rest, gravity(10, 0, 0), 1).y < 0)
  assert.ok(steering(rest, gravity(30, -10, 0), 1).x < 0)
  assert.ok(steering(rest, gravity(30, 10, 0), 1).x > 0)
})

test('device orientation follows the displayed axes in portrait and landscape', () => {
  const level = gravity(0, 0, 0)
  for (const [angle, dx, dy] of [
    [0, 1, 0],
    [90, 0, -1],
    [180, -1, 0],
    [270, 0, 1],
    [-90, 0, 1],
  ]) {
    const right = steering(level, gravity(0, 30, angle), 1)
    assert.ok(Math.abs(right.x - dx) < 1e-6)
    assert.ok(Math.abs(right.y - dy) < 1e-6)
    const down = steering(level, gravity(30, 0, angle), 1)
    assert.ok(Math.abs(down.x + dy) < 1e-6)
    assert.ok(Math.abs(down.y - dx) < 1e-6)
  }
})
