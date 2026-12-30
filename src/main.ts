import './style.css'
import { LEVELS, SET_SIZE, TRAILS } from './game/levels.ts'
import { makeMaze } from './game/maze.ts'
import { Run, STEP } from './game/physics.ts'
import { loadProfile, newSeed, save } from './game/profile.ts'
import { clock, guidePanel, levelsPanel, settingsPanel, resultPanel, pausePanel } from './panels.ts'
import { Controls } from './platform/controls.ts'
import { Feedback } from './platform/feedback.ts'
import { Tilt } from './platform/tilt.ts'
import { Board } from './render/board.ts'
import { CanvasBoard } from './render/canvas.ts'

function element(id: string) {
  const found = document.getElementById(id)
  if (!found) throw new Error('Missing game element #' + id)
  return found
}
const canvas = element('board') as HTMLCanvasElement
const dialog = element('panel') as HTMLDialogElement
const timer = element('timer')
const stars = element('stars')
const toast = element('toast')
const tiltButton = element('tilt') as HTMLButtonElement
const profile = loadProfile()
const feedback = new Feedback()
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
let board = gl ? new Board(canvas, gl) : new CanvasBoard(canvas)
const grain = new Image()
grain.src = import.meta.env.BASE_URL + 'maple.webp'
const visual = { x: 0, y: 0 }
let run: Run
let lastTime = 0
let accumulator = 0
let elapsedVisual = 0
let lastDraw = 0
let toastTimeout = 0
let resultOpen = false

function announce(message: string) {
  window.clearTimeout(toastTimeout)
  toast.textContent = message
  toast.hidden = false
  toastTimeout = window.setTimeout(() => {
    toast.hidden = true
  }, 3500)
}

const tilt = new Tilt((message) => {
  const state = tilt.state
  const active = state === 'active'
  document.body.classList.toggle('tilting', state !== 'off')
  tiltButton.disabled = state === 'centering' || state === 'requesting'
  element('tilt-label').textContent = {
    off: 'Enable tilt',
    requesting: 'Allow motion',
    centering: 'Hold still…',
    active: 'Recenter',
  }[state]
  element('tip').textContent = active
    ? 'Tilt your phone to roll'
    : state === 'off'
      ? 'or drag anywhere to roll'
      : 'Hold your phone at a comfortable angle'
  element('tilt-off').hidden = !active
  if (message) announce(message)
})
tilt.sensitivity = profile.sensitivity
feedback.sound = profile.sound
feedback.vibration = profile.vibration
const controls = new Controls(
  element('stick'),
  () => !!run && !run.fall && !dialog.open,
  feedback.activate,
)

function updateSoundIcon() {
  const button = element('sound')
  button.setAttribute('aria-label', profile.sound ? 'Mute sound' : 'Turn on sound')
  button.querySelector('use')?.setAttribute('href', profile.sound ? '#i-sound' : '#i-silent')
}

function toggleSound(enabled: boolean) {
  profile.sound = enabled
  feedback.setSound(enabled)
  updateSoundIcon()
  save(profile)
}

function updateHud() {
  const text = clock(run.elapsed)
  if (timer.textContent !== text) timer.textContent = text
  const count = run.stars.size
  if (stars.dataset.count !== String(count)) {
    stars.dataset.count = String(count)
    stars.setAttribute('aria-label', `${count} of 3 stars`)
    for (let i = 0; i < 3; i++) stars.children[i].classList.toggle('lit', i < count)
  }
}

function pause() {
  controls.clear()
  tilt.resetFilter()
  feedback.roll(0)
  accumulator = 0
}

function close() {
  dialog.close()
  tilt.resetFilter()
  lastTime = performance.now()
}

let trail = 0
function showTrail(page: number, focus: string) {
  trail = (page + TRAILS.length) % TRAILS.length
  dialog.innerHTML = levelsPanel(profile, trail)
  dialog.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true })
}

type Panel = 'settings' | 'levels' | 'pause' | 'result' | 'guide'
function open(view: Panel) {
  pause()
  dialog.dataset.view = view
  if (view === 'levels') {
    trail = Math.floor((profile.level - 1) / SET_SIZE)
    dialog.innerHTML = levelsPanel(profile, trail)
  }
  if (view === 'guide') dialog.innerHTML = guidePanel()
  if (view === 'settings')
    dialog.innerHTML = settingsPanel(profile, feedback.canVibrate, tilt.state === 'active')
  if (view === 'pause') dialog.innerHTML = pausePanel(profile.level)
  if (view === 'result' && run.fall)
    dialog.innerHTML = resultPanel(profile, run.fall, run.elapsed, run.stars.size)
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  dialog
    .querySelector<HTMLElement>('.primary, [aria-current=true], .close')
    ?.focus({ preventScroll: true })
}

const tips = new Map([
  [4, 'Blue spring rails kick you back. Approach slowly.'],
  [11, 'Cross purple clocks before the white ring runs out.'],
  [21, 'Ice is slippery. Slow down before the snowflakes.'],
])

function start(level: number, fresh = false) {
  pause()
  close()
  resultOpen = false
  const score = profile.stages[level - 1]
  if (fresh) score.seed = newSeed()
  if (run && profile.level === level && !fresh) {
    run = new Run(run.maze)
  } else {
    profile.level = level
    run = new Run(makeMaze(level, score.seed))
    board.load(run.maze, grain)
    save(profile)
  }
  const tip = tips.get(level)
  if (tip) {
    announce(tip)
    tips.delete(level)
  } else toast.hidden = true
  element('level').textContent = 'Level ' + level
  visual.x = visual.y = 0
  updateHud()
  board.draw(run, visual, reduced.matches ? 0 : elapsedVisual)
  lastTime = performance.now()
}

function finish() {
  resultOpen = true
  if (run.fall?.won) {
    const score = profile.stages[profile.level - 1]
    score.best = Math.min(score.best ?? Infinity, run.elapsed)
    score.stars = Math.max(score.stars, run.stars.size)
    save(profile)
  }
  open('result')
}

function dismiss() {
  if (resultOpen) open('result')
  else close()
}

function act(action: string) {
  if (action === 'sound') {
    toggleSound(!profile.sound)
    return
  }
  feedback.activate()
  feedback.click()
  switch (action) {
    case 'close':
      dismiss()
      break
    case 'restart':
      start(profile.level)
      break
    case 'shuffle':
      start(profile.level, true)
      break
    case 'next':
      start(profile.level + 1)
      break
    case 'guide':
      open('guide')
      break
    case 'prev-trail':
    case 'next-trail':
      showTrail(trail + (action === 'prev-trail' ? -1 : 1), `[data-action="${action}"]`)
      break
    case 'levels':
      open('levels')
      break
    case 'settings':
      open('settings')
      break
    case 'tilt':
      if (tilt.state === 'active') tilt.center()
      else void tilt.enable()
      break
    case 'tilt-off':
      tilt.stop()
      break
  }
}

document.addEventListener('click', (e) => {
  if (!run || (run.fall && !resultOpen)) return
  const button = (e.target as Element).closest('button')
  if (button?.dataset.level) {
    feedback.click()
    start(Number(button.dataset.level))
  } else if (button) {
    act(button.dataset.action || button.id)
  } else if (e.target === dialog) {
    const rect = dialog.getBoundingClientRect()
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    )
      dismiss()
  }
})

dialog.addEventListener('cancel', (e) => {
  e.preventDefault()
  dismiss()
})
dialog.addEventListener('change', (e) => {
  if (e.target instanceof HTMLSelectElement && e.target.id === 'trail') {
    feedback.click()
    showTrail(Number(e.target.value), '#trail')
  }
})
dialog.addEventListener('input', (e) => {
  if (!(e.target instanceof HTMLInputElement)) return
  const input = e.target
  switch (input.id) {
    case 'sound-setting':
      toggleSound(input.checked)
      break
    case 'vibration-setting':
      profile.vibration = feedback.vibration = input.checked
      if (input.checked) feedback.vibrate(18)
      break
    case 'tilt-setting':
      if (input.checked) {
        close()
        void tilt.enable()
      } else tilt.stop()
      break
    case 'sensitivity':
      profile.sensitivity = tilt.sensitivity = input.valueAsNumber
      element('sensitivity-value').textContent = input.valueAsNumber.toFixed(1) + '×'
      break
  }
  save(profile)
})

window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !run || run.fall || dialog.open) return
  if (e.key === 'Escape' || e.code === 'KeyP') {
    e.preventDefault()
    open('pause')
  } else if (e.code === 'KeyR') act('restart')
  else if (e.code === 'KeyM') act('sound')
})
// Mobile browsers may reclaim a background tab's GPU context. A fresh canvas
// can continue the current run without throwing away its time or stars.
canvas.addEventListener(
  'webglcontextlost',
  () => {
    if (!(board instanceof Board)) return
    board.dispose()
    const replacement = canvas.cloneNode(false) as HTMLCanvasElement
    canvas.replaceWith(replacement)
    board = new CanvasBoard(replacement)
    if (!run) return
    if (run.elapsed && !run.fall && !dialog.open) open('pause')
    board.load(run.maze, grain)
    board.draw(run, visual, reduced.matches ? 0 : elapsedVisual)
  },
  { once: true },
)

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pause()
    if (run?.elapsed && !run.fall && !dialog.open) open('pause')
  } else {
    lastTime = performance.now()
    if (tilt.state === 'active') tilt.center(true)
  }
})

function frame(now: number) {
  requestAnimationFrame(frame)
  const elapsed = Math.max((now - lastTime) / 1000, 0)
  const dt = Math.min(elapsed, 0.08)
  lastTime = now
  if (dialog.open || document.hidden || !dt) return
  const input = controls.sample(tilt.sample(dt))
  const wasMoving = run.velocity.x || run.velocity.y
  // Cap catch-up physics after a long frame, but keep the stopwatch honest.
  if (run.elapsed && !run.fall) run.elapsed += elapsed - dt
  accumulator += dt
  const before = run.stars.size
  const falling = !!run.fall
  const rebound = run.rebound
  let impulse = 0
  while (accumulator >= STEP && !run.finished) {
    impulse = Math.max(impulse, run.step(input))
    accumulator -= STEP
  }
  if (run.rebound && run.rebound !== rebound) feedback.spring(run.rebound.force)
  else if (impulse) feedback.impact(impulse)
  if (run.stars.size > before) feedback.collect(run.stars.size)
  if (!falling && run.fall) feedback.drop(run.fall.won)
  feedback.roll(Math.hypot(run.velocity.x, run.velocity.y))
  const motion = !reduced.matches && !run.fall
  const dx = (motion ? input.x : 0) - visual.x
  const dy = (motion ? input.y : 0) - visual.y
  visual.x += dx * (1 - Math.exp(-14 * dt))
  visual.y += dy * (1 - Math.exp(-14 * dt))
  elapsedVisual += dt
  const moving =
    wasMoving || run.velocity.x || run.velocity.y || run.fall || Math.abs(dx) + Math.abs(dy) > 0.001
  // Don't render a full 3D scene at 120 Hz just to idle the stars.
  const animate = !reduced.matches || run.maze.doors.length > 0
  if (moving || (animate && now - lastDraw >= 1000 / 24)) {
    board.draw(run, visual, reduced.matches ? 0 : elapsedVisual)
    lastDraw = now
  }
  updateHud()
  if (run.finished) finish()
}

updateSoundIcon()
void grain
  .decode()
  .catch(() => {})
  .then(() => {
    const requested = Number(new URL(location.href).searchParams.get('level'))
    const valid = Number.isInteger(requested) && requested >= 1 && requested <= LEVELS.length
    start(valid ? requested : profile.level)
    if (valid) history.replaceState(null, '', new URL('./', location.href))
    document.body.inert = false
    requestAnimationFrame(frame)
  })

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js').catch(() => {
    // Storage or offline caching may be disabled. The current game still runs.
  })
}
