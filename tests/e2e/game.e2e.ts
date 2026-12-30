import { test as base, expect } from 'e2e'

import type { PhoneFixtures } from './phone.ts'

const test = base.extend<PhoneFixtures>()

test('select a level and remember the sound preference on reload', async ({ app, screen }) => {
  await app.open('/')
  await screen.getByRole('button', 'Mute sound').tap()
  await screen.getByRole('button', 'Levels').tap()
  await screen.getByRole('button', 'Level 8').tap()
  await expect(screen.getByRole('heading', 'Level 8')).toBeVisible()
  await app.open('/')
  await expect(screen.getByRole('button', 'Turn on sound')).toBeVisible()
  await expect(screen.getByRole('heading', 'Level 8')).toBeVisible()
})

// Read the same storage and platform signals a player would see. No test hooks
// or ability to move the marble directly are exposed by the game.
async function setup(phone: PhoneFixtures['phone'], level: number, seed: number) {
  const stages = Array.from({ length: level }, () => ({ seed }))
  await phone.beforeLoad(`
      if (!localStorage.getItem('tiltwood-v1')) {
        localStorage.setItem('tiltwood-v1', JSON.stringify(${JSON.stringify({ level, stages })}))
      }
      window.pulses = []
      navigator.vibrate = pulse => { pulses.push(pulse); return true }
      DeviceOrientationEvent.requestPermission = async () => 'granted'
    `)
}

test('steer by tilt, fall down a trap, and retry the same layout', async ({
  app,
  screen,
  phone,
}) => {
  await setup(phone, 8, 3419374462)
  await phone.tilt(24, 0)
  await app.open('/')
  await screen.getByRole('button', 'Enable tilt').tap()
  await expect(screen.getByRole('button', 'Recenter')).toBeVisible()
  await phone.tilt(24, 28)
  await expect(screen.getByRole('heading', 'Into the trap!')).toBeVisible()
  expect(await phone.evaluate('pulses.at(-1)')).toEqual([26, 40, 54])
  await phone.tilt(24, 0)
  await screen.getByRole('button', 'Try again').tap()
  await expect(screen.getByRole('heading', 'Level 8')).toBeVisible()
  expect(await phone.evaluate('document.getElementById("timer").textContent')).toBe('00:00')
  expect(
    await phone.evaluate('JSON.parse(localStorage.getItem("tiltwood-v1")).stages[7].seed'),
  ).toBe(3419374462)
})

test('hit the walls, collect all stars, reach the flag and advance', async ({
  app,
  screen,
  phone,
}) => {
  await setup(phone, 1, 3064867387)
  await app.open('/')
  await expect(screen.getByRole('heading', 'Level 1')).toBeVisible()
  // This seed has a wall at each turn. Wait for each actual impact so the
  // sequence stays in sync with the game even on a slow graphics driver.
  for (const direction of ['Right', 'Down', 'Left', 'Down', 'Right', 'Up', 'Right', 'Down']) {
    const key = 'Arrow' + direction
    await phone.evaluate('pulses.length = 0')
    await phone.key(key, true)
    await expect.poll(() => phone.evaluate('pulses.some(p => p >= 15)')).toBe(true)
    await phone.key(key, false)
  }
  await phone.key('ArrowRight', true)
  await expect(screen.getByRole('heading', 'Level clear!')).toBeVisible()
  await phone.key('ArrowRight', false)
  await screen.getByRole('button', 'Next level').tap()
  await expect(screen.getByRole('heading', 'Level 2')).toBeVisible()
  await screen.getByRole('button', 'Levels').tap()
  await expect(screen.getByRole('button', /^Level 1, 3 stars, best time/)).toBeVisible()
})

test('use touch when tilt is denied, stop on release, then shuffle', async ({
  app,
  screen,
  phone,
}) => {
  await setup(phone, 1, 3064867387)
  await phone.beforeLoad("DeviceOrientationEvent.requestPermission = async () => 'denied'")
  await app.open('/')
  await screen.getByRole('button', 'Enable tilt').tap()
  await expect(screen.getByText(/Motion access was denied/)).toBeVisible()
  await phone.touch('touchStart', 145, 415)
  await phone.touch('touchMove', 230, 415)
  await expect.poll(() => phone.evaluate('pulses.length')).toBeGreaterThan(0)
  await phone.touch('touchEnd')
  await expect.poll(() => phone.evaluate('document.getElementById("stick").hidden')).toBe(true)
  await screen.getByRole('button', 'New maze').tap()
  await expect
    .poll(() => phone.evaluate('JSON.parse(localStorage.getItem("tiltwood-v1")).stages[0].seed'))
    .not.toBe(3064867387)
})

test('reopen the installed game offline with the saved maze', async ({ app, screen, phone }) => {
  await app.open('/')
  await screen.getByRole('button', 'Levels').tap()
  await screen.getByRole('button', 'Next trail').tap()
  await screen.getByRole('button', 'Level 12').tap()
  await expect.poll(() => phone.evaluate('!!navigator.serviceWorker.controller')).toBe(true)
  const stage = 'JSON.parse(localStorage.getItem("tiltwood-v1")).stages[11].seed'
  const seed = await phone.evaluate(stage)
  await phone.offline()
  await app.open('/?offline')
  await expect(screen.getByRole('heading', 'Level 12')).toBeVisible()
  expect(await phone.evaluate('navigator.onLine')).toBe(false)
  expect(await phone.evaluate(stage)).toBe(seed)
  await screen.getByRole('button', 'Settings').tap()
  await expect(screen.getByRole('button', 'Back to game')).toBeVisible()
})

test('a lost WebGL context pauses the run and preserves the playable board', async ({
  app,
  screen,
  phone,
}) => {
  await setup(phone, 8, 3419374462)
  await app.open('/')
  await expect(screen.getByRole('heading', 'Level 8')).toBeVisible()
  await phone.key('ArrowLeft', true)
  await expect.poll(() => phone.evaluate('pulses.length')).toBeGreaterThan(0)
  await phone.key('ArrowLeft', false)
  await phone.evaluate(
    "document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()",
  )
  await expect(screen.getByRole('heading', 'Paused')).toBeVisible()
  expect(await phone.evaluate("!!document.querySelector('canvas').getContext('2d')")).toBe(true)
  await screen.getByRole('button', 'Resume').tap()
  await phone.key('ArrowRight', true)
  await expect(screen.getByRole('heading', 'Into the trap!')).toBeVisible()
  await phone.key('ArrowRight', false)
})

test('wall impacts respect the separate sound and vibration switches', async ({
  app,
  screen,
  phone,
}) => {
  await setup(phone, 1, 3064867387)
  // Observe the real audio graph while letting the original oscillators play.
  await phone.beforeLoad(`
    window.tones = 0
    const create = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function() {
      window.soundContext = this
      tones++
      return create.call(this)
    }
  `)
  await app.open('/')
  await expect(screen.getByRole('heading', 'Level 1')).toBeVisible()
  await phone.key('ArrowLeft', true)
  await expect.poll(() => phone.evaluate('pulses.length')).toBeGreaterThan(0)
  await phone.key('ArrowLeft', false)
  await expect.poll(() => phone.evaluate('window.soundContext?.state')).toBe('running')
  const first = await phone.evaluate('tones')
  expect(first).toBeGreaterThan(0)

  await screen.getByRole('button', 'Mute sound').tap()
  await screen.getByRole('button', 'Restart').tap()
  await phone.evaluate('pulses.length = 0')
  await phone.key('ArrowLeft', true)
  await expect.poll(() => phone.evaluate('pulses.length')).toBeGreaterThan(0)
  await phone.key('ArrowLeft', false)
  expect(await phone.evaluate('tones')).toBe(first)

  await screen.getByRole('button', 'Turn on sound').tap()
  await screen.getByRole('button', 'Settings').tap()
  await screen.getByRole('switch', 'Vibration').tap()
  await screen.getByRole('button', 'Back to game').tap()
  await screen.getByRole('button', 'Restart').tap()
  await phone.evaluate('pulses.length = tones = 0')
  await phone.key('ArrowLeft', true)
  await expect.poll(() => phone.evaluate('tones')).toBeGreaterThan(0)
  await phone.key('ArrowLeft', false)
  expect(await phone.evaluate('pulses.length')).toBe(0)
})

test('render the final level with all of its hazards', async ({ app, screen, phone }) => {
  await setup(phone, 100, 4551)
  await app.open('/')
  await expect(screen.getByRole('heading', 'Level 100')).toBeVisible()
  await phone.evaluate('document.fonts.ready.then(()=>true)')
  await app.screenshot('summit')
})

async function settle(phone: PhoneFixtures['phone']) {
  await phone.evaluate(
    `Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))).then(()=>true)`,
  )
}

test('jump to the final trail and keep progress from the twelve-level game', async ({
  app,
  screen,
  phone,
}) => {
  await phone.beforeLoad(`
    const stages = Array.from({length:12},(_,i)=>({seed:i,stars:i===0?3:0,best:i===0?12.75:null}))
    if(!localStorage.getItem('tiltwood-v1')) localStorage.setItem('tiltwood-v1',JSON.stringify({level:1, stages}))
  `)
  await app.open('/')
  await screen.getByRole('button', 'Levels').tap()
  await expect(screen.getByRole('button', /^Level 1, 3 stars/)).toBeVisible()
  await settle(phone)
  await app.screenshot('pine-hollow')
  await screen.getByRole('button', 'Previous trail').tap()
  await expect(screen.getByRole('button', 'Level 100')).toBeVisible()
  await app.screenshot('trail-picker')
  await screen.getByRole('button', 'Level 100').tap()
  await expect(screen.getByRole('heading', 'Level 100')).toBeVisible()
  await app.open('/')
  await expect(screen.getByRole('heading', 'Level 100')).toBeVisible()
  await screen.getByRole('button', 'Settings').tap()
  await screen.getByRole('button', 'How to play').tap()
  await expect(screen.getByRole('heading', 'How to play')).toBeVisible()
  await settle(phone)
  await app.screenshot('field-guide')
  await screen.getByRole('button', 'Back to settings').tap()
  await screen.getByRole('button', 'Back to game').tap()
  await screen.getByRole('button', 'Levels').tap()
  await screen.getByRole('button', 'Next trail').tap()
  await expect(screen.getByRole('button', /^Level 1, 3 stars/)).toBeVisible()
})

test('a hard spring hit gives a double vibration and does not end the level', async ({
  app,
  screen,
  phone,
}) => {
  await setup(phone, 4, 23)
  await app.open('/')
  await expect(screen.getByRole('heading', 'Level 4')).toBeVisible()
  await app.screenshot('spring-board')
  await phone.key('ArrowRight', true)
  await expect
    .poll(() => phone.evaluate('pulses.some(v=>Array.isArray(v) && v[1]===24)'))
    .toBe(true)
  await phone.key('ArrowRight', false)
  await expect(screen.getByRole('heading', 'Level 4')).toBeVisible()
})

test('fit the level picker and help on small phones in both orientations', async ({
  app,
  screen,
  phone,
}) => {
  await phone.beforeLoad(`
    const stages = Array.from({length:100},(_,i)=>({seed:i,stars:3,best:129.25}))
    localStorage.setItem('tiltwood-v1',JSON.stringify({level:100, stages}))
  `)
  await app.open('/')
  await expect(screen.getByRole('heading', 'Level 100')).toBeVisible()
  const fits = `(() => {
    const panel = document.querySelector("dialog")
    return panel.clientWidth >= panel.scrollWidth-1 && panel.scrollHeight <= panel.clientHeight+1 &&
        document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight+1
  })()`
  for (const [w, h] of [
    [320, 480],
    [568, 320],
    [390, 844],
  ]) {
    await phone.resize(w, h)
    await screen.getByRole('button', 'Levels').tap()
    await settle(phone)
    await app.screenshot('cleared-' + w)
    expect.soft(await phone.evaluate(fits)).toBe(true)
    await screen.getByRole('button', 'Close').tap()
    await screen.getByRole('button', 'Settings').tap()
    await settle(phone)
    expect.soft(await phone.evaluate(fits)).toBe(true)
    await screen.getByRole('button', 'How to play').tap()
    await settle(phone)
    await app.screenshot('guide-' + w)
    expect.soft(await phone.evaluate(fits)).toBe(true)
    await screen.getByRole('button', 'Close').tap()
  }
})

test('open a challenge link, keep its level offline and ignore out-of-range levels', async ({
  app,
  screen,
  phone,
}) => {
  await setup(phone, 2, 240)
  await app.open('/play?level=40')
  await expect(screen.getByRole('heading', 'Level 40')).toBeVisible()
  expect(await phone.evaluate('location.search')).toBe('')
  await expect.poll(() => phone.evaluate('!!navigator.serviceWorker.controller')).toBe(true)
  await app.screenshot('ricochet')
  await app.open('/?level=101')
  await expect(screen.getByRole('heading', 'Level 40')).toBeVisible()
  await phone.offline()
  await app.open('/play?level=100')
  await expect(screen.getByRole('heading', 'Level 100')).toBeVisible()
  await app.open('/')
  await expect(screen.getByRole('heading', 'Level 100')).toBeVisible()
  expect(await phone.evaluate('navigator.onLine')).toBe(false)
})

test('a timed trapdoor opens under the marble and allows retry', async ({ app, screen, phone }) => {
  await setup(phone, 99, 2)
  await app.open('/')
  await expect(screen.getByRole('heading', 'Level 99')).toBeVisible()
  // Slide over two ice tiles into a spring, then roll diagonally into the
  // corner just below a trapdoor. Hold up there until its lid opens.
  await phone.key('ArrowRight', true)
  await expect
    .poll(() => phone.evaluate('pulses.some(v=>Array.isArray(v) && v[1]===24)'))
    .toBe(true)
  await phone.key('ArrowDown', true)
  await expect
    .poll(() => phone.evaluate("document.getElementById('timer').textContent >= '00:04'"))
    .toBe(true)
  await phone.key('ArrowDown', false)
  await phone.key('ArrowRight', false)
  await phone.key('ArrowUp', true)
  await expect(screen.getByRole('heading', 'Trapdoor!')).toBeVisible()
  await phone.key('ArrowUp', false)
  expect(await phone.evaluate('pulses.at(-1)')).toEqual([26, 40, 54])
  await settle(phone)
  await app.screenshot('trapdoor')
  await screen.getByRole('button', 'Try again').tap()
  await expect(screen.getByRole('heading', 'Level 99')).toBeVisible()
  expect(await phone.evaluate("document.getElementById('timer').textContent")).toBe('00:00')
  expect(
    await phone.evaluate("JSON.parse(localStorage.getItem('tiltwood-v1')).stages[98].seed"),
  ).toBe(2)
})
