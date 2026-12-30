import type { Point } from '../game/maze.ts'
import { limit } from '../game/physics.ts'

const keymap = new Map(
  Object.entries({
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowDown: 'down',
    ArrowUp: 'up',
    KeyA: 'left',
    KeyD: 'right',
    KeyS: 'down',
    KeyW: 'up',
  }),
)

export class Controls {
  private keys = new Set<string>()
  private anchor?: Point & { id: number }
  private direction = { x: 0, y: 0 }
  private handle: HTMLElement

  constructor(handle: HTMLElement, enabled: () => boolean, activate: () => void) {
    this.handle = handle
    window.addEventListener('keydown', (e) => {
      if (!keymap.has(e.code) || e.ctrlKey || e.altKey || e.metaKey || !enabled()) return
      e.preventDefault()
      if (e.repeat) return
      activate()
      this.keys.add(e.code)
    })
    window.addEventListener('keyup', (e) => this.keys.delete(e.code))
    window.addEventListener('blur', () => this.clear())
    document.body.addEventListener('pointerdown', (e) => {
      if (
        !enabled() ||
        e.button !== 0 ||
        this.anchor ||
        (e.target as Element).closest('button, dialog, a, input')
      )
        return
      activate()
      this.anchor = { x: e.clientX, y: e.clientY, id: e.pointerId }
      document.body.setPointerCapture(e.pointerId)
    })
    document.body.addEventListener('pointermove', this.move)
    document.body.addEventListener('lostpointercapture', (e) => {
      if (this.anchor?.id === e.pointerId) this.release()
    })
  }

  private move = (e: PointerEvent) => {
    const anchor = this.anchor
    if (!anchor || anchor.id !== e.pointerId) return
    const dx = e.clientX - anchor.x,
      dy = e.clientY - anchor.y
    const length = Math.hypot(dx, dy)
    const radius = 44
    if (length > radius) {
      anchor.x = e.clientX - (dx / length) * radius
      anchor.y = e.clientY - (dy / length) * radius
    }
    if (length < 3) {
      this.direction = { x: 0, y: 0 }
    } else {
      this.direction = limit(dx / radius, dy / radius)
      this.handle.hidden = false
    }
    this.handle.style.transform = `translate3d(${anchor.x}px,${anchor.y}px,0)`
    const thumb = this.handle.firstElementChild as HTMLElement
    thumb.style.transform = `translate3d(${e.clientX - anchor.x}px,${e.clientY - anchor.y}px,0)`
  }

  private release() {
    this.anchor = undefined
    this.direction = { x: 0, y: 0 }
    this.handle.hidden = true
  }

  clear() {
    this.keys.clear()
    this.release()
  }

  sample(tilt: Point) {
    if (this.keys.size) {
      let x = 0,
        y = 0
      for (const key of this.keys) {
        const d = keymap.get(key)
        x += Number(d === 'right') - Number(d === 'left')
        y += Number(d === 'down') - Number(d === 'up')
      }
      return limit(x, y)
    }
    return this.anchor ? this.direction : tilt
  }
}
