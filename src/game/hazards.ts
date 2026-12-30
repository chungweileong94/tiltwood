import type { LEVELS } from './levels.ts'
import type { Point } from './maze.ts'

export interface Spring extends Point {
  vertical: boolean
}

export interface Trapdoor extends Point {
  period: number
  offset: number
}

// Physics, the wooden board and the fallback renderer all read the same clock.
// A closed lid is solid until its ivory countdown expires.
export function doorState(door: Trapdoor, time: number) {
  const phase = (time / door.period + door.offset) % 1
  const closed = 0.6
  const open = phase >= closed
  const remaining = open ? (1 - phase) / (1 - closed) : (closed - phase) / closed
  return { open, remaining, warning: !open && (closed - phase) * door.period < 0.55 }
}

function choose<T>(pool: T[], score: (value: T) => number) {
  let best = -Infinity
  let index = 0
  pool.forEach((value, i) => {
    const points = score(value)
    if (points > best) {
      index = i
      best = points
    }
  })
  return pool.splice(index, 1)[0]
}

function spacing(p: Point, others: Point[]) {
  let nearest = 3
  for (const q of others) nearest = Math.min(nearest, Math.hypot(p.x - q.x, p.y - q.y))
  return nearest
}

type Level = (typeof LEVELS)[number]

export function placeHazards(
  spec: Level,
  route: number[],
  links: number[][],
  points: Point[],
  stars: number[],
  random: () => number,
) {
  const path = route.map((id) => points[id])
  const straight = (i: number) => route[i] - route[i - 1] === route[i + 1] - route[i]
  const doors: Trapdoor[] = []
  const ice: Point[] = []
  const springs: Spring[] = []
  const clear = new Set<number>()
  const slots: number[] = []
  for (let i = 2; i < path.length - 2; i++) {
    if (!stars.includes(route[i])) slots.push(i)
  }

  // Stagger the shutters along the solution. Keep a dry waiting cell at
  // each end so even the last trail can be crossed one shutter at a time.
  for (let j = 0; j < spec.doors; j++) {
    const center = ((j + 1) * (path.length - 1)) / (spec.doors + 1)
    const choices = slots.filter((i) => !clear.has(i))
    const index = choose(
      choices,
      (i) =>
        Number(straight(i)) * 3 + spacing(path[i], doors) - Math.abs(i - center) * 0.8 + random(),
    )
    if (index === undefined) break
    for (let d = -1; d <= 1; d++) clear.add(index + d)
    doors.push({ ...path[index], period: spec.period, offset: random() })
  }

  // A spring faces an approaching marble at a turn. Mark one cell-wide
  // segment, never a whole merged wall or an opening into another corridor.
  const faces: (Spring & { weight: number })[] = []
  for (let i = 1; i < path.length - 1; i++) {
    const p = path[i]
    const approach = route[i] - route[i - 1]
    for (const dir of [1, -1, spec.size, -spec.size]) {
      const vertical = Math.abs(dir) === 1
      const x = p.x + (vertical ? Math.sign(dir) / 2 : 0)
      const y = p.y + (vertical ? 0 : Math.sign(dir) / 2)
      if (links[route[i]].includes(route[i] + dir)) continue
      if (faces.some((other) => other.x === x && other.y === y)) continue
      const headOn = dir === approach
      const longRun = i > 1 && approach === route[i - 1] - route[i - 2]
      const weight = (headOn ? 5 + Number(longRun) : 0) - Number(clear.has(i)) * 2
      faces.push({ x, y, vertical, weight })
    }
  }
  while (springs.length < spec.springs && faces.length) {
    const { x, y, vertical } = choose(faces, (p) => p.weight + spacing(p, springs) * 1.6 + random())
    springs.push({ x, y, vertical })
  }

  const dry = slots.filter((i) => !clear.has(i))
  while (ice.length < spec.ice && dry.length) {
    const index = choose(
      dry,
      (i) => Number(straight(i)) + Number(!straight(i + 1)) * 2 + spacing(path[i], ice) + random(),
    )
    ice.push(path[index])
    const start = dry.indexOf(index - 1)
    if (ice.length < spec.ice && start !== -1 && straight(index - 1)) {
      ice.push(path[dry.splice(start, 1)[0]])
    }
  }
  return { doors, springs, ice }
}
