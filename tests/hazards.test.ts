import assert from 'node:assert/strict'

import { test } from 'vite-plus/test'

import { doorState } from '../src/game/hazards.ts'
import { LEVELS } from '../src/game/levels.ts'
import { makeMaze } from '../src/game/maze.ts'
import { BALL_RADIUS, MAX_SPEED, Run, STEP } from '../src/game/physics.ts'

const idle = { x: 0, y: 0 }
const right = { x: 1, y: 0 }
const spring = { x: 2, y: 0.5, vertical: true }
const door = { x: 1.5, y: 0.5, period: 4, offset: 0 }

// The first corridor on this board ends in a wall one cell to the right.
// Use a single hazard at a time to isolate its effect on the marble.
function hallway() {
  return makeMaze(1, 3064867387)
}

test('introduce traps one at a time and keep the toughest combination for the final level', () => {
  assert.equal(LEVELS.length, 100)
  assert.equal(LEVELS.findIndex((l) => l.holes > 0) + 1, 3)
  assert.equal(LEVELS.findIndex((l) => l.springs > 0) + 1, 4)
  assert.equal(LEVELS.findIndex((l) => l.doors > 0) + 1, 11)
  assert.equal(LEVELS.findIndex((l) => l.ice > 0) + 1, 21)
  for (const key of ['size', 'holes', 'springs', 'doors', 'ice'] as const) {
    assert.equal(LEVELS[99][key], Math.max(...LEVELS.map((level) => level[key])))
  }
  assert.equal(LEVELS[99].period, Math.min(...LEVELS.filter((l) => l.doors).map((l) => l.period)))
})

test('only a hard impact on the marked part of a wall releases its spring', () => {
  const maze = hallway()
  const fast = new Run({ ...maze, springs: [spring] })
  const slow = new Run(fast.maze)
  const wood = new Run(maze)
  const adjacent = new Run({ ...maze, springs: [{ ...spring, y: 1.5 }] })
  for (const run of [fast, wood, adjacent]) {
    for (let i = 0; i < 1 / STEP; i++) if (run.step(right) > 0) break
  }
  assert.ok(fast.rebound)
  assert.equal(fast.rebound.rail, spring)
  assert.ok(fast.velocity.x < wood.velocity.x * 3 && wood.velocity.x < 0)
  assert.ok(Math.abs(fast.velocity.x) <= MAX_SPEED)
  assert.equal(adjacent.rebound, undefined)
  assert.deepEqual(adjacent.velocity, wood.velocity)
  for (let i = 0; i < 5 / STEP; i++) slow.step({ x: 0.16, y: 0 })
  assert.equal(slow.rebound, undefined)
  assert.ok(slow.ball.x > 1.6 && slow.ball.x <= spring.x - BALL_RADIUS)
})

test('a horizontal rail reflects downwards motion without reversing the slide along it', () => {
  const maze = hallway()
  const run = new Run({ ...maze, springs: [{ vertical: false, x: 0.5, y: 1 }] })
  for (let i = 0; i < 1 / STEP && !run.rebound; i++) run.step({ x: 0.18, y: 0.96 })
  assert.ok(run.rebound && run.velocity.x > 0 && run.velocity.y < 0)
  assert.ok(Math.hypot(run.velocity.x, run.velocity.y) <= MAX_SPEED + 1e-8)
})

test('ice keeps more momentum and makes it harder to brake', () => {
  const maze = hallway()
  for (const input of [idle, { x: -1, y: 0 }]) {
    const dry = new Run(maze)
    const ice = new Run({ ...maze, ice: [maze.start] })
    for (const run of [dry, ice]) {
      run.elapsed = STEP
      run.velocity.x = 2
      for (let i = 0; i < 12; i++) run.step(input)
    }
    assert.ok(ice.velocity.x > dry.velocity.x + 0.7)
    assert.ok(ice.ball.x > dry.ball.x)
    if (input === idle) assert.ok(ice.velocity.x > 1.85)
    else assert.ok(dry.velocity.x < 0 && ice.velocity.x > 0)
  }
})

test('the clock warns, opens and closes again with a fresh ring', () => {
  assert.deepEqual(doorState(door, 0), { open: false, remaining: 1, warning: false })
  assert.equal(doorState(door, 1.8).warning, false)
  assert.equal(doorState(door, 2).warning, true)
  assert.deepEqual(doorState(door, 2.4), { open: true, remaining: 1, warning: false })
  assert.ok(doorState(door, 3.9).remaining < 0.1)
  assert.deepEqual(doorState(door, 4), doorState(door, 0))
  assert.deepEqual(doorState({ ...door, offset: 0.5 }, 0), doorState(door, 2))
})

test('waiting on a closed lid causes a loss when it opens, even with no input', () => {
  const run = new Run({ ...hallway(), doors: [door] })
  for (let i = 0; i < 1 / STEP; i++) run.step(right)
  const beforeOpening = run.fall
  assert.equal(beforeOpening, undefined)
  assert.ok(Math.abs(run.ball.x - door.x) < 0.2)
  for (let i = 0; i < 2 / STEP; i++) run.step(idle)
  assert.equal(run.finished, true)
  assert.ok(run.fall?.timed && !run.fall.won)
  assert.ok(Math.abs(run.elapsed - 2.4) <= STEP)
  assert.equal(run.ball.x, door.x)
  const retry = new Run(run.maze)
  assert.equal(retry.time, 0)
  assert.equal(retry.fall, undefined)
  assert.deepEqual(retry.ball, run.maze.start)
})

test('waiting at the start cycles the lids without starting the stopwatch', () => {
  const run = new Run({ ...hallway(), doors: [door] })
  for (let i = 0; i < 2.5 / STEP; i++) run.step(idle)
  assert.equal(run.elapsed, 0)
  assert.equal(doorState(door, run.time).open, true)
  for (let i = 0; i < 1 / STEP; i++) run.step(right)
  assert.ok(run.fall?.timed && !run.fall.won)
  assert.ok(run.elapsed < 0.5)
})
