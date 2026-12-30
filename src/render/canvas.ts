import { doorState } from '../game/hazards.ts'
import { WALL_WIDTH, type Maze, type Point } from '../game/maze.ts'
import { BALL_RADIUS, FALL_DURATION, type Run } from '../game/physics.ts'
import { context2D, floorMap, doorLid, springBadge, springFlex } from './texture.ts'

// Some mobile web views disable WebGL. Keep the same board coordinates,
// controls and physics, and only repaint the moving pieces on a baked deck.
type Paint = CanvasRenderingContext2D
const padding = 0.44

function disc(c: Paint, x: number, y: number, r: number, color: string | CanvasGradient) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = color
  c.fill()
}

function cup(c: Paint, { x, y }: Point, goal: boolean) {
  const r = goal ? 0.31 : 0.277
  disc(c, x, y, r + 0.066, goal ? '#095141' : '#801d1b')
  disc(c, x, y, r + 0.04, goal ? '#59ffae' : '#ff4126')
  if (!goal) {
    c.strokeStyle = '#ffcfab'
    c.lineWidth = 0.035
    c.setLineDash([0.07, (Math.PI * (r + 0.02)) / 4 - 0.07])
    c.beginPath()
    c.arc(x, y, r + 0.02, 0, Math.PI * 2)
    c.stroke()
    c.setLineDash([])
  }
  disc(c, x, y, r - 0.012, '#180e12')
  if (goal) {
    c.fillStyle = '#985110'
    c.fillRect(x - 0.234, y - 0.45, 0.04, 0.31)
    disc(c, x - 0.215, y - 0.46, 0.044, '#fff18b')
    for (let u = 0; u < 5; u++)
      for (let v = 0; v < 3; v++) {
        c.fillStyle = (u + v) % 2 ? '#fff7da' : '#151219'
        c.fillRect(x - 0.2 + u * 0.09, y - 0.51 + v * 0.083, 0.093, 0.086)
      }
  }
}

function rounded(c: Paint, x: number, y: number, width: number, height: number, r: number) {
  if (c.roundRect) c.roundRect(x, y, width, height, r)
  else c.rect(x, y, width, height)
}

function deck(maze: Maze, grain: HTMLImageElement, pixels: number) {
  const base = document.createElement('canvas')
  base.width = base.height = pixels
  const c = context2D(base)
  const { size } = maze
  const unit = pixels / (size + 2 * padding)
  c.scale(unit, unit)
  c.translate(padding, padding)
  for (const [offset, color] of [
    [0.13, '#522409'],
    [0.09, '#a6531b'],
    [0.05, '#f7b465'],
    [0, '#ce7428'],
  ] as const) {
    c.fillStyle = color
    c.beginPath()
    rounded(c, -0.29, -0.29 + offset, size + 0.58, size + 0.58, 0.25)
    c.fill()
  }
  c.strokeStyle = '#ffe496'
  c.lineWidth = 0.025
  c.stroke()
  c.drawImage(floorMap(maze, grain), 0, 0, size, size)
  for (const [z, color] of [
    [0, '#713011'],
    [-0.038, '#a4511d'],
    [-0.08, '#8c3e13'],
    [-0.101, '#ffbf64'],
    [-0.087, '#e88a38'],
  ] as const) {
    c.save()
    c.translate(0, z)
    c.fillStyle = color
    c.beginPath()
    for (const { x1, y1, x2, y2 } of maze.walls) {
      rounded(
        c,
        x1 - WALL_WIDTH / 2,
        y1 - WALL_WIDTH / 2,
        x2 - x1 + WALL_WIDTH,
        y2 - y1 + WALL_WIDTH,
        0.035,
      )
    }
    c.fill()
    c.restore()
  }
  for (const x of [-0.127, size + 0.127])
    for (const y of [-0.13, size + 0.106]) {
      disc(c, x, y, 0.104, '#702803')
      disc(c, x, y, 0.085, '#ffd683')
      c.fillStyle = '#701c04'
      c.fillRect(x - 0.065, y - 0.012, 0.13, 0.024)
    }
  cup(c, maze.goal, true)
  for (const trap of maze.traps) cup(c, trap, false)
  return base
}

function star(c: Paint, { x, y }: Point, phase: number) {
  c.save()
  c.translate(x, y - 0.04 + 0.03 * Math.sin(phase))
  c.rotate(0.1 * Math.cos(phase))
  c.beginPath()
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5
    const r = i % 2 ? 0.132 : 0.24
    c.lineTo(Math.sin(angle) * r, -Math.cos(angle) * r)
  }
  c.closePath()
  c.strokeStyle = '#cd6004'
  c.lineWidth = 0.038
  c.stroke()
  const gold = c.createLinearGradient(0, -0.23, 0, 0.23)
  gold.addColorStop(0, '#fffdb6')
  gold.addColorStop(0.55, '#ffdf1c')
  gold.addColorStop(1, '#f2850c')
  c.fillStyle = gold
  c.fill()
  c.restore()
}

function drawMechanisms(
  c: Paint,
  run: Run,
  coil: HTMLCanvasElement,
  lid: HTMLCanvasElement,
  animated: boolean,
) {
  for (const rail of run.maze.springs) {
    c.save()
    c.translate(rail.x, rail.y - 0.1)
    if (rail.vertical) c.rotate(Math.PI / 2)
    if (animated) c.scale(1, springFlex(rail, run))
    c.fillStyle = '#043887'
    c.beginPath()
    rounded(c, -0.425, -0.11, 0.85, 0.22, 0.045)
    c.fill()
    c.drawImage(coil, -0.4, -0.0875, 0.8, 0.175)
    c.restore()
  }
  for (const door of run.maze.doors) {
    const { open, warning, remaining } = doorState(door, run.time)
    const { x, y } = door
    disc(c, x, y, 0.364, '#48116f')
    disc(c, x, y, 0.344, '#9938eb')
    c.beginPath()
    c.arc(x, y, 0.31, -Math.PI / 2, -Math.PI / 2 - remaining * 2 * Math.PI, true)
    c.strokeStyle = open ? '#ff70ff' : warning ? '#ffbd32' : '#fff8ea'
    c.lineWidth = 0.055
    c.stroke()
    disc(c, x, y, 0.263, '#170824')
    if (!open) {
      c.save()
      c.clip()
      c.drawImage(lid, x - 0.263, y - 0.263, 0.526, 0.526)
      c.restore()
    }
  }
}

export class CanvasBoard {
  private coil = springBadge()
  private lid = doorLid()
  private c: Paint
  private base!: HTMLCanvasElement
  constructor(canvas: HTMLCanvasElement) {
    canvas.width = canvas.height = 1024
    this.c = context2D(canvas)
  }

  load(maze: Maze, grain: HTMLImageElement) {
    this.base = deck(maze, grain, this.c.canvas.width)
  }

  draw(run: Run, tilt: Point, time: number) {
    const { ball, stars, maze, fall } = run
    const c = this.c
    const px = c.canvas.width
    const unit = px / (maze.size + padding * 2)
    c.canvas.style.transform = `translateY(-50%) scale(.955) perspective(1800px) rotateX(${12 - tilt.y * 4}deg) rotateY(${tilt.x * 4}deg)`
    c.clearRect(0, 0, px, px)
    c.drawImage(this.base, 0, 0)
    c.save()
    c.scale(unit, unit)
    c.translate(padding, padding)
    drawMechanisms(c, run, this.coil, this.lid, time > 0)
    maze.stars.forEach((point, i) => {
      if (!stars.has(i)) star(c, point, time * 2.1 + i * 2.17)
    })
    const t = fall ? fall.time / FALL_DURATION : 0
    if (t < 1) {
      const r = BALL_RADIUS * (1 - t ** 3)
      c.translate(ball.x, ball.y - 0.06 * (1 - t))
      disc(c, 0.045, 0.084, r, '#4b170655')
      const glass = c.createRadialGradient(-r * 0.35, -r * 0.52, 0, 0, 0, r)
      glass.addColorStop(0, '#fffaff')
      glass.addColorStop(0.22, '#ff4e36')
      glass.addColorStop(0.55, '#e81208')
      glass.addColorStop(0.92, '#870c06')
      glass.addColorStop(1, '#ff864e')
      disc(c, 0, 0, r, glass)
      disc(c, -r * 0.31, -r * 0.46, r * 0.14, '#fff7db')
    }
    c.restore()
  }
}
