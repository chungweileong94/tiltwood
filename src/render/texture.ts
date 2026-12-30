import type { Spring } from '../game/hazards.ts'
import { WALL_WIDTH, type Maze } from '../game/maze.ts'
import type { Run } from '../game/physics.ts'
export function context2D(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas drawing is unavailable')
  return context
}

export function floorMap(maze: Maze, grain: HTMLImageElement) {
  const tile = document.createElement('canvas')
  const px = (tile.width = tile.height = 1024)
  const unit = px / maze.size
  const c = context2D(tile)
  c.fillStyle = '#ead1a1'
  c.fillRect(0, 0, px, px)
  if (grain.naturalWidth) c.drawImage(grain, 0, 0, px, px)
  c.fillStyle = '#ffcd83'
  c.globalCompositeOperation = 'multiply'
  c.fillRect(0, 0, px, px)
  c.globalCompositeOperation = 'source-over'
  c.save()
  c.scale(unit, unit)
  for (const patch of maze.ice) iceTile(c, patch.x, patch.y)
  c.restore()
  c.beginPath()
  for (const w of maze.walls) {
    c.rect(
      (w.x1 - WALL_WIDTH / 2) * unit,
      (w.y1 - WALL_WIDTH / 2) * unit,
      (w.x2 - w.x1 + WALL_WIDTH) * unit,
      (w.y2 - w.y1 + WALL_WIDTH) * unit,
    )
  }
  c.fillStyle = '#592410'
  // Bake soft contact occlusion and the sun shadow once, even on low-power phones.
  for (const [x, y, blur, alpha] of [
    [0, 0, 0.23, 0.52],
    [0.07, 0.12, 0.095, 0.42],
    [0, 0.01, 0.05, 0.57],
  ]) {
    c.shadowBlur = blur * unit
    c.shadowColor = `rgba(72, 23, 7, ${alpha})`
    c.shadowOffsetX = unit * x
    c.shadowOffsetY = unit * y
    c.fill()
  }
  return tile
}

// The same enamel and metal details are used for both graphics paths.
export function springBadge() {
  const canvas = document.createElement('canvas')
  canvas.width = 320
  canvas.height = 80
  const c = context2D(canvas)
  const blue = c.createLinearGradient(0, 0, 0, 80)
  blue.addColorStop(0, '#93f9ff')
  blue.addColorStop(0.21, '#0a94ff')
  blue.addColorStop(0.8, '#0951e4')
  blue.addColorStop(1, '#042c94')
  c.fillStyle = blue
  c.fillRect(0, 0, 320, 80)
  c.strokeStyle = '#f7ffff'
  c.lineWidth = 13
  c.lineJoin = 'round'
  c.beginPath()
  c.moveTo(37, 40)
  c.lineTo(65, 40)
  for (let i = 0; i < 7; i++) c.lineTo(80 + i * 26, i % 2 ? 61 : 19)
  c.lineTo(253, 40)
  c.lineTo(283, 40)
  c.stroke()
  for (const x of [16, 284]) {
    c.fillStyle = '#06298b'
    c.fillRect(x, 0, 20, 80)
    c.fillStyle = '#9deeff'
    c.fillRect(x + 4, 0, 8, 80)
  }
  return canvas
}

export function doorLid() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const c = context2D(canvas)
  const metal = c.createLinearGradient(30, 0, 85, 128)
  metal.addColorStop(0, '#e8c8ff')
  metal.addColorStop(0.48, '#a358f1')
  metal.addColorStop(0.52, '#8c40dc')
  metal.addColorStop(1, '#5023ac')
  c.fillStyle = metal
  c.fillRect(0, 0, 128, 128)
  c.strokeStyle = '#fff'
  c.lineWidth = 12
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(64, 26)
  c.lineTo(64, 64)
  c.lineTo(90, 80)
  c.stroke()
  return canvas
}

function iceTile(c: CanvasRenderingContext2D, x: number, y: number) {
  c.save()
  c.translate(x, y)
  c.beginPath()
  if (c.roundRect) c.roundRect(-0.43, -0.43, 0.86, 0.86, 0.13)
  else c.rect(-0.43, -0.43, 0.86, 0.86)
  const ice = c.createLinearGradient(-0.35, -0.4, 0.3, 0.38)
  ice.addColorStop(0, '#e4ffff')
  ice.addColorStop(0.32, '#83deff')
  ice.addColorStop(0.34, '#b1f2ff')
  ice.addColorStop(0.52, '#a1eeff')
  ice.addColorStop(0.54, '#68d4ff')
  ice.addColorStop(1, '#72d3ed')
  c.fillStyle = ice
  c.fill()
  c.strokeStyle = '#f5ffff'
  c.lineWidth = 0.034
  c.stroke()
  c.beginPath()
  for (let i = 0; i < 6; i++) {
    c.rotate(Math.PI / 3)
    c.moveTo(0, 0)
    c.lineTo(0, -0.252)
    c.moveTo(-0.077, -0.209)
    c.lineTo(0, -0.135)
    c.lineTo(0.077, -0.209)
  }
  c.strokeStyle = '#0575a3'
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.lineWidth = 0.047
  c.stroke()
  c.restore()
}

export function springFlex(rail: Spring, run: Run) {
  if (run.rebound?.rail !== rail) return 1
  const t = (run.time - run.rebound.time) / 0.32
  if (t >= 1) return 1
  return 1 + Math.sin(t * Math.PI * 3) * 0.58 * (1 - t) ** 2
}
