import type { Point } from '../game/maze.ts'
import { clamp } from '../game/physics.ts'

type Gravity = Point & { z: number }
type OrientationAPI = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>
}
export type TiltState = 'off' | 'requesting' | 'centering' | 'active'
const DEG = Math.PI / 180

// Express gravity in screen coordinates. Projecting the vector rather than
// subtracting Euler angles avoids jumps as a device rotates through 90 degrees.
export function gravity(beta: number, gamma: number, angle: number): Gravity {
  const x = Math.sin(gamma * DEG) * Math.cos(beta * DEG)
  const y = Math.sin(beta * DEG)
  const c = Math.cos(angle * DEG),
    s = Math.sin(angle * DEG)
  return { x: x * c + y * s, y: y * c - x * s, z: Math.cos(beta * DEG) * Math.cos(gamma * DEG) }
}

export function steering(neutral: Gravity, current: Gravity, sensitivity: number): Point {
  // Rotate the neutral gravity vector onto the positive Z axis, then take XY.
  const along =
    current.z + (current.x * neutral.x + current.y * neutral.y) / Math.max(0.001, 1 + neutral.z)
  const x = current.x - neutral.x * along
  const y = current.y - neutral.y * along
  const length = Math.hypot(x, y)
  const deadZone = 0.032
  if (length < deadZone) return { x: 0, y: 0 }
  const power = clamp(((length - deadZone) * sensitivity) / 0.3, 0, 1)
  return { x: (x / length) * power, y: (y / length) * power }
}

export class Tilt {
  state: TiltState = 'off'
  sensitivity = 1
  private notify: (message?: string) => void
  private neutral?: Gravity
  private current?: Gravity
  private smooth: Point = { x: 0, y: 0 }
  private timeout = 0
  private settle = 0
  private attempt = 0
  private angle = 0

  constructor(notify: (message?: string) => void) {
    this.notify = notify
    if (screen.orientation) screen.orientation.addEventListener('change', this.reorient)
    else window.addEventListener('orientationchange', this.reorient)
  }

  async enable() {
    const api = window.DeviceOrientationEvent as OrientationAPI | undefined
    if (!window.isSecureContext) {
      this.notify('Tilt needs an HTTPS connection. You can still drag to roll.')
      return
    }
    if (!api) {
      this.notify('Tilt isn’t available in this browser. Drag to roll instead.')
      return
    }
    this.stop()
    const id = this.attempt
    this.state = 'requesting'
    this.notify()
    try {
      // Safari requires this call directly inside a user-initiated click.
      const allowed = !api.requestPermission || (await api.requestPermission()) === 'granted'
      if (this.attempt !== id) return
      if (!allowed) {
        this.stop('Motion access was denied. Allow motion in your browser or drag to roll.')
        return
      }
      window.addEventListener('deviceorientation', this.read)
      this.center()
    } catch {
      if (this.attempt === id)
        this.stop('Couldn’t access motion. Check browser permissions or drag to roll.')
    }
  }

  stop(message?: string) {
    this.attempt++
    window.clearTimeout(this.timeout)
    window.clearTimeout(this.settle)
    window.removeEventListener('deviceorientation', this.read)
    this.neutral = this.current = undefined
    this.smooth = { x: 0, y: 0 }
    this.state = 'off'
    this.notify(message)
  }

  resetFilter() {
    this.smooth = { x: 0, y: 0 }
  }

  private reorient = () => {
    if (this.state === 'active' || this.state === 'centering') this.center(true)
  }

  private read = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (beta === null || gamma === null || !Number.isFinite(beta) || !Number.isFinite(gamma)) return
    const angle = screen.orientation?.angle ?? window.orientation ?? 0
    if (this.angle !== angle && this.state === 'active') this.center(true)
    this.angle = angle
    this.current = gravity(beta, gamma, angle)
    if (this.state === 'centering' && !this.settle) this.finishCenter()
  }

  center(waitForSample = false) {
    if (this.state === 'off') return
    this.state = 'centering'
    this.neutral = undefined
    if (waitForSample) this.current = undefined
    this.smooth = { x: 0, y: 0 }
    this.notify()
    window.clearTimeout(this.timeout)
    window.clearTimeout(this.settle)
    this.settle = 0
    this.timeout = window.setTimeout(
      () => this.stop('No motion data received. Drag to roll or try another browser.'),
      3000,
    )
    if (this.current) this.finishCenter()
  }

  private finishCenter() {
    this.settle = window.setTimeout(() => {
      this.settle = 0
      if (!this.current) return
      window.clearTimeout(this.timeout)
      this.neutral = this.current
      this.state = 'active'
      this.notify()
    }, 280)
  }

  sample(dt: number): Point {
    if (!this.neutral || !this.current) return { x: 0, y: 0 }
    const target = steering(this.neutral, this.current, this.sensitivity)
    const k = 1 - Math.exp(-dt * 23)
    this.smooth.x += (target.x - this.smooth.x) * k
    this.smooth.y += (target.y - this.smooth.y) * k
    if (!target.x && Math.abs(this.smooth.x) < 0.005) this.smooth.x = 0
    if (!target.y && Math.abs(this.smooth.y) < 0.005) this.smooth.y = 0
    return this.smooth
  }
}
