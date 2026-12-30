import assert from 'node:assert/strict'

import { afterEach, test, vi } from 'vite-plus/test'

import { LEVELS } from '../src/game/levels.ts'
import { loadProfile, save } from '../src/game/profile.ts'

afterEach(() => {
  vi.unstubAllGlobals()
})

test('records, layouts and preferences survive a reload together', () => {
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  })
  const profile = loadProfile()
  profile.level = 8
  profile.stages[7] = { seed: 0, best: 35.625, stars: 2 }
  profile.sound = false
  profile.vibration = false
  profile.sensitivity = 1.8
  save(profile)
  assert.deepEqual(loadProfile(), profile)
})

test('bad storage data is repaired without dropping valid stage results', () => {
  const saved = {
    level: LEVELS.length + 1,
    sensitivity: -5,
    stages: [
      { seed: 1, best: 7.5, stars: 3 },
      { seed: 2, best: -2, stars: 10 },
    ],
  }
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(saved) })
  const profile = loadProfile()
  assert.equal(profile.level, 1)
  assert.equal(profile.sensitivity, 1)
  assert.equal(profile.stages.length, LEVELS.length)
  assert.deepEqual(profile.stages[0], saved.stages[0])
  assert.deepEqual(profile.stages[1], { seed: 2, best: null, stars: 0 })
})

function unavailable() {
  throw new Error('storage unavailable')
}

test('a storage failure still lets the player load and save in memory', () => {
  vi.stubGlobal('localStorage', { getItem: unavailable, setItem: unavailable })
  const profile = loadProfile()
  assert.equal(profile.stages.length, LEVELS.length)
  assert.doesNotThrow(() => save(profile))
})

test('expand an existing twelve-level save without replacing any of its records', () => {
  const stages = Array.from({ length: 12 }, (_, i) => ({ seed: i, stars: i % 4, best: 38.3 + i }))
  const existing = { level: 12, sound: false, vibration: false, sensitivity: 1.3, stages }
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(existing) })
  const profile = loadProfile()
  assert.equal(profile.stages.length, 100)
  assert.deepEqual({ ...profile, stages: profile.stages.slice(0, 12) }, existing)
  for (const record of profile.stages.slice(12)) {
    assert.ok(Number.isInteger(record.seed))
    assert.equal(record.best, null)
    assert.equal(record.stars, 0)
  }
})
