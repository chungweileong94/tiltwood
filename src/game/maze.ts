import { placeHazards, type Spring, type Trapdoor } from './hazards.ts'
import { LEVELS } from './levels.ts'

// All board coordinates are in cells, measured right and down from the top left.
export interface Point {
  x: number
  y: number
}
export interface Wall {
  x1: number
  y1: number
  x2: number
  y2: number
}
export interface Maze {
  size: number
  links: number[][]
  walls: Wall[]
  start: Point
  goal: Point
  stars: Point[]
  traps: Point[]
  springs: Spring[]
  doors: Trapdoor[]
  ice: Point[]
}

export const WALL_WIDTH = 0.165
export function randomSource(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let n = Math.imul(state ^ (state >>> 15), state | 1)
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61)
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
}

export function center(cell: number, size: number): Point {
  return { x: (cell % size) + 0.5, y: Math.floor(cell / size) + 0.5 }
}

function carve(size: number, random: () => number) {
  const links: number[][] = Array.from({ length: size * size }, () => [])
  const active = [0]
  const visited = new Set(active)
  while (active.length) {
    // Occasionally branch from earlier on the trail to avoid long, unbroken corridors.
    const index = random() < 0.76 ? active.length - 1 : Math.floor(random() * active.length)
    const cell = active[index]
    const options = []
    if (cell % size > 0) options.push(cell - 1)
    if (cell % size < size - 1) options.push(cell + 1)
    if (cell >= size) options.push(cell - size)
    if (cell < links.length - size) options.push(cell + size)
    const available = options.filter((next) => !visited.has(next))
    if (!available.length) {
      active.splice(index, 1)
      continue
    }
    const next = available[Math.floor(random() * available.length)]
    links[cell].push(next)
    links[next].push(cell)
    visited.add(next)
    active.push(next)
  }
  return links
}

function solution(links: number[][]) {
  const parent = new Int16Array(links.length).fill(-1)
  const queue = [0]
  for (const cell of queue) {
    for (const next of links[cell]) {
      if (next === 0 || parent[next] !== -1) continue
      parent[next] = cell
      queue.push(next)
    }
  }
  const path = []
  for (let i = links.length - 1; i !== -1; i = parent[i]) path.unshift(i)
  return path
}

// Merge adjacent unit walls. Both physics and the 3D model use these exact segments.
function buildWalls(links: number[][], size: number) {
  const walls: Wall[] = []
  for (let line = 0; line <= size; line++) {
    for (const vertical of [false, true]) {
      let start = 0
      for (let i = 0; i <= size; i++) {
        const current = vertical ? i * size + line : line * size + i
        if (
          i < size &&
          (line === 0 || line === size || !links[current].includes(current - (vertical ? 1 : size)))
        )
          continue
        if (i > start)
          walls.push(
            vertical
              ? { x1: line, y1: start, x2: line, y2: i }
              : { x1: start, y1: line, x2: i, y2: line },
          )
        start = i + 1
      }
    }
  }
  return walls
}

export function makeMaze(level: number, seed: number): Maze {
  const spec = LEVELS[level - 1]
  const { size, holes, target } = spec
  const random = randomSource(seed)
  const end = size * size - 1
  const coords = Array.from({ length: size * size }, (_, i) => center(i, size))
  const distance = (a: number, b: number) =>
    Math.hypot(coords[a].x - coords[b].x, coords[a].y - coords[b].y)
  const nearest = (cell: number, cells: number[]) =>
    Math.min(...cells.map((c) => distance(c, cell)))
  let bestScore = Infinity
  let links: number[][] = []
  let route: number[] = []
  let candidates: number[] = []
  // Pick a tree with a useful amount of turning and space for safe side branches.
  for (let attempt = 0; attempt < 32; attempt++) {
    const tree = carve(size, random)
    const path = solution(tree)
    // Take the first cell of distinct side branches before the finish. This
    // leaves a safe solution and keeps every hole reachable without crossing another.
    const branches = path
      .slice(1, -1)
      .flatMap((cell) =>
        tree[cell].filter((next) => !path.includes(next) && nearest(next, [0, end]) >= 2),
      )
    const turns = path.filter(
      (v, i) => i > 0 && i < path.length - 1 && v - path[i - 1] !== path[i + 1] - v,
    ).length
    const score =
      Math.abs(path.length - target) +
      (tree[0].length + tree[end].length - 2) * 2 +
      Math.max(0, size - turns) * 2 +
      Math.max(0, holes - branches.length) * 1000 +
      random()
    if (score < bestScore) {
      bestScore = score
      route = path
      links = tree
      candidates = branches
    }
  }

  const traps: number[] = []
  while (traps.length < holes && candidates.length) {
    const scores = candidates.map((i) => Math.min(4, nearest(i, traps)) + random() * 1.25)
    traps.push(candidates.splice(scores.indexOf(Math.max(...scores)), 1)[0])
  }

  // Stars are optional. Never hide one behind a trap or beyond the finish cup.
  const reachable = new Set([0])
  for (const cell of reachable) {
    for (const next of links[cell]) {
      if (!traps.includes(next) && next !== end) reachable.add(next)
    }
  }
  const stars: number[] = []
  for (let slot = 1; slot <= 3; slot++) {
    const onRoute = level === 1 || slot !== 2
    const pool = (onRoute ? route : [...reachable]).filter(
      (i) => i !== 0 && i !== end && !stars.includes(i),
    )
    const scores = pool.map((i) => {
      const separation = nearest(i, [0, end, ...traps, ...stars])
      const offset = onRoute ? Math.abs(route.indexOf(i) / route.length - slot / 4) : 0
      return separation - offset * size + random() * 0.7
    })
    stars.push(pool[scores.indexOf(Math.max(...scores))])
  }
  const hazards = placeHazards(spec, route, links, coords, stars, random)
  return {
    ...hazards,
    size,
    links,
    walls: buildWalls(links, size),
    start: coords[0],
    goal: coords[end],
    traps: traps.map((i) => coords[i]),
    stars: stars.map((i) => coords[i]),
  }
}
