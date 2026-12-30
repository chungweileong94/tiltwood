import { LEVELS } from './levels.ts'

export interface Score {
  seed: number
  best: number | null
  stars: number
}

export interface Profile {
  level: number
  stages: Score[]
  sound: boolean
  vibration: boolean
  sensitivity: number
}

const KEY = 'tiltwood-v1'
export function newSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0]
}

export function loadProfile(): Profile {
  let saved: Partial<Profile> = {}
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
  } catch {
    /* Play in memory when storage is unavailable. */
  }
  const level = saved.level ?? 1
  return {
    level: Number.isInteger(level) && level >= 1 && level <= LEVELS.length ? level : 1,
    stages: LEVELS.map((_, i) => {
      const data = saved.stages?.[i]
      return {
        seed: data && Number.isInteger(data.seed) ? data.seed : newSeed(),
        best: data?.best && Number.isFinite(data.best) && data.best > 0 ? data.best : null,
        stars: data && [0, 1, 2, 3].includes(data.stars) ? data.stars : 0,
      }
    }),
    sound: saved.sound !== false,
    vibration: saved.vibration !== false,
    sensitivity:
      typeof saved.sensitivity === 'number' && saved.sensitivity >= 0.5 && saved.sensitivity <= 2
        ? saved.sensitivity
        : 1,
  }
}

export function save(profile: Profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile))
  } catch {
    /* Private mode or full storage must not block a game. */
  }
}
