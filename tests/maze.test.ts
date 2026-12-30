import assert from 'node:assert/strict'

import { test } from 'vite-plus/test'

import { doorState } from '../src/game/hazards.ts'
import { LEVELS, SET_SIZE, TRAILS } from '../src/game/levels.ts'
import { center, makeMaze, type Maze, type Point } from '../src/game/maze.ts'
import { distance, limit, MAX_SPEED, Run, STEP } from '../src/game/physics.ts'

function cellOf({ x, y }: Point, size: number) {
  return Math.floor(y) * size + Math.floor(x)
}

function routes(maze: Maze) {
  const { links, size, traps } = maze
  const blocked = new Set(traps.map((trap) => cellOf(trap, size)))
  const paths = new Map<number, number[]>([[0, [0]]])
  for (const [id, path] of paths) {
    if (id === links.length - 1 || blocked.has(id)) continue
    for (const next of links[id]) {
      if (!paths.has(next)) paths.set(next, [...path, next])
    }
  }
  return paths
}

test('the same seed replays the exact same board, and new seeds change it', () => {
  for (let level = 1; level <= LEVELS.length; level++) {
    assert.deepEqual(makeMaze(level, 777), makeMaze(level, 777))
    assert.notDeepEqual(makeMaze(level, 777).links, makeMaze(level, 888).links)
  }
})

const packs = TRAILS.map((trail, index) => ({ start: index * SET_SIZE + 1, name: trail.name }))

test.each(packs)('$name has reachable stars, hazards and a safe solution', ({ start: first }) => {
  for (let level = first; level < first + SET_SIZE; level++) {
    for (let seed = 0; seed < 100; seed++) {
      const maze = makeMaze(level, seed)
      const { size, stars, traps, start, goal, links } = maze
      const paths = routes(maze)
      const { springs, doors, ice } = maze
      const important = [start, goal, ...stars, ...traps, ...doors, ...ice]
      const unique = new Set(important.map((point) => cellOf(point, size)))
      assert.equal(unique.size, important.length)
      assert.equal(stars.length, 3)
      const spec = LEVELS[level - 1]
      assert.equal(traps.length, spec.holes)
      assert.equal(springs.length, spec.springs)
      assert.equal(doors.length, spec.doors)
      assert.equal(ice.length, spec.ice)
      const route = paths.get(size * size - 1)
      assert.ok(route)
      const icy = new Set(ice.map((tile) => cellOf(tile, size)))
      const timed = new Set(doors.map((door) => cellOf(door, size)))
      for (const id of timed) {
        const index = route.indexOf(id)
        assert.ok(index >= 2 && index < route.length - 2)
        for (const neighbor of [route[index - 1], route[index + 1]]) {
          assert.ok(!timed.has(neighbor) && !icy.has(neighbor))
        }
      }
      for (const id of icy) assert.ok(route.includes(id))
      for (const rail of springs) {
        assert.ok(
          maze.walls.some(
            (w) =>
              rail.vertical === (w.x1 === w.x2) &&
              rail.x >= w.x1 &&
              rail.x <= w.x2 &&
              rail.y >= w.y1 &&
              rail.y <= w.y2,
          ),
        )
      }
      assert.equal(links.flat().length, 2 * (size ** 2 - 1))
      for (const target of [goal, ...stars, ...traps]) {
        assert.ok(paths.has(cellOf(target, size)), `level ${level} seed ${seed}`)
      }
    }
  }
})

test('the physical walls match the maze graph in all four directions', () => {
  for (let level = 1; level <= LEVELS.length; level++) {
    for (let seed = 0; seed < 8; seed++) {
      const { walls, links, size } = makeMaze(level, seed)
      for (const [id, neighbors] of links.entries()) {
        const p = center(id, size)
        for (const [dx, dy] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ]) {
          const x = p.x + dx / 2,
            y = p.y + dy / 2
          const closed = walls.some((w) => x >= w.x1 && x <= w.x2 && y >= w.y1 && y <= w.y2)
          assert.equal(closed, !neighbors.includes(id + dx + dy * size))
        }
      }
    }
  }
})

// Steer using only acceleration, damping and collision response. Never place
// the marble at a waypoint. Pass through every cell on the planned route.
function follow(maze: Maze, path: number[]) {
  const run = new Run(maze)
  for (const id of path.slice(1)) {
    const target = center(id, maze.size)
    const door = maze.doors.find((p) => cellOf(p, maze.size) === id)
    if (door) {
      // Wait at the dry approach until the lid has just closed.
      for (let step = 0; step < (door.period + 0.1) / STEP; step++) {
        const phase = doorState(door, run.time)
        if (!phase.open && phase.remaining > 0.9) break
        run.step({ x: 0, y: 0 })
      }
    }
    for (let step = 0; step < 3 / STEP; step++) {
      const { ball, velocity } = run
      const dir = limit(
        (target.x - ball.x) * 3 - velocity.x * 0.4,
        (target.y - ball.y) * 3 - velocity.y * 0.4,
      )
      run.step(dir)
      assert.ok(Math.hypot(velocity.x, velocity.y) <= MAX_SPEED + 0.00001)
      if (run.fall || distance(ball, target) < 0.06) break
    }
    if (run.fall) break
    assert.ok(distance(run.ball, target) < 0.06)
  }
  for (let i = 0; i < 90; i++) run.step({ x: 0, y: 0 })
  return run
}

// Follow each side branch to an optional star, then rejoin the main route at
// the fork. The return trip can require braking on ice or waiting for a lid.
function withStars(maze: Maze, paths: Map<number, number[]>, finish: number[]) {
  const route = [...finish]
  for (const star of maze.stars) {
    const id = cellOf(star, maze.size)
    if (route.includes(id)) continue
    const path = paths.get(id)
    assert.ok(path)
    let fork = path.length - 1
    const back = []
    while (!route.includes(path[fork])) {
      fork--
      back.push(path[fork])
    }
    route.splice(route.indexOf(path[fork]) + 1, 0, ...path.slice(fork + 1), ...back)
  }
  return route
}

test.each(packs)('play through $name and reach every red pit', ({ start }) => {
  for (let level = start; level < start + SET_SIZE; level++) {
    for (let seed = 0; seed < 4; seed++) {
      const maze = makeMaze(level, seed)
      const paths = routes(maze)
      const finish = paths.get(maze.links.length - 1)
      assert.ok(finish)
      const win = follow(maze, withStars(maze, paths, finish))
      assert.ok(win.finished)
      assert.ok(win.fall?.won, 'level ' + level + ' seed ' + seed + ' ' + JSON.stringify(win.fall))
      assert.deepEqual(win.ball, maze.goal)
      assert.equal(win.stars.size, 3)
      for (const trap of maze.traps) {
        const path = paths.get(cellOf(trap, maze.size))
        assert.ok(path)
        const loss = follow(maze, path)
        assert.ok(loss.finished)
        assert.equal(loss.fall?.won, false)
        assert.deepEqual(loss.ball, trap)
        const retry = new Run(loss.maze)
        assert.deepEqual(retry.ball, maze.start)
        assert.equal(retry.elapsed, 0)
        assert.equal(retry.fall, undefined)
        assert.equal(retry.stars.size, 0)
      }
    }
  }
})
