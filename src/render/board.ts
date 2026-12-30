import * as THREE from 'three'

import type { Point, Maze } from '../game/maze.ts'
import { BALL_RADIUS, FALL_DURATION, type Run } from '../game/physics.ts'
import { mechanisms } from './hazards.ts'
import { makeMarble, makeCup, makeStar, softDisc } from './pieces.ts'
import { woodwork, FRAME } from './wood.ts'

function dispose(root: THREE.Group) {
  const materials = new Set<THREE.Material>()
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    if (obj instanceof THREE.InstancedMesh) obj.dispose()
    obj.geometry.dispose()
    for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(m)
  })
  const maps = new Set<THREE.Texture>()
  for (const m of materials) {
    if ('map' in m && m.map instanceof THREE.Texture) maps.add(m.map)
    m.dispose()
  }
  for (const texture of maps) texture.dispose()
  root.clear()
}

export class Board {
  private renderer: THREE.WebGLRenderer
  private observer: ResizeObserver
  private scene = new THREE.Scene()
  private root = new THREE.Group()
  private camera = new THREE.PerspectiveCamera(17, 1, 0.1, 100)
  private marble!: ReturnType<typeof makeMarble>
  private shadow!: ReturnType<typeof softDisc>
  private contact!: ReturnType<typeof softDisc>
  private mechanisms!: ReturnType<typeof mechanisms>
  private stars: ReturnType<typeof makeStar>[] = []
  private last = { x: 0.5, y: 0.5 }
  private axis = new THREE.Vector3()

  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
    this.renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: true })
    const sun = new THREE.DirectionalLight(0xfff2df, 2.14)
    sun.position.set(-3, 4.5, 7)
    const rim = new THREE.DirectionalLight(0xffe5b7, 0.84)
    rim.position.set(5, 3, 2)
    const sky = new THREE.HemisphereLight(0xfff6ed, 0xffc9ad, 1.62)
    sky.position.set(0, 0, 5)
    this.scene.add(this.root, sky, sun, rim)
    const resize = () => {
      const size = Math.max(canvas.clientWidth, 1)
      const pixels = Math.min(1600, Math.ceil(size * Math.min(Math.max(1.5, devicePixelRatio), 3)))
      this.renderer.setSize(pixels, pixels, false)
      this.renderer.render(this.scene, this.camera)
    }
    this.observer = new ResizeObserver(resize)
    this.observer.observe(canvas)
    resize()
  }

  dispose() {
    this.observer.disconnect()
    dispose(this.root)
    this.renderer.dispose()
  }

  load(maze: Maze, grain: HTMLImageElement) {
    dispose(this.root)
    woodwork(this.root, maze, grain)
    this.mechanisms = mechanisms(this.root, maze)
    const h = maze.size / 2
    const side = maze.size + 2 * FRAME
    this.marble = makeMarble(this.root)
    this.shadow = softDisc(this.root, 0.92, 0x491706, 0.82)
    this.contact = softDisc(this.root, 0.65, 0x361004, 0.95)
    this.stars = maze.stars.map((p) => makeStar(this.root, p.x - h, h - p.y))
    makeCup(this.root, maze.goal.x - h, h - maze.goal.y, true)
    for (const p of maze.traps) makeCup(this.root, p.x - h, h - p.y, false)
    const d = (side * 0.537) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    this.camera.position.set(0, -Math.sin(0.297) * d - 0.1, Math.cos(0.297) * d)
    this.camera.lookAt(0, -0.1, 0)
    this.last = { ...maze.start }
  }

  draw(run: Run, tilt: Point, time: number) {
    const { ball, maze, fall } = run
    const t = fall ? fall.time / FALL_DURATION : 0
    this.root.rotation.set(tilt.y * 0.078, tilt.x * 0.078, 0, 'YXZ')
    const dx = ball.x - this.last.x,
      dy = ball.y - this.last.y
    const delta = Math.hypot(dx, dy)
    if (delta > 0) {
      this.axis.set(dy, dx, 0).normalize()
      this.marble.rotateOnWorldAxis(this.axis, delta / BALL_RADIUS)
      this.last.x = ball.x
      this.last.y = ball.y
    }
    const x = ball.x - maze.size / 2,
      y = maze.size / 2 - ball.y
    this.marble.position.set(x, y, BALL_RADIUS - 0.54 * t * t)
    this.marble.scale.setScalar(1 - t ** 3)
    this.marble.visible = t < 1
    this.shadow.position.set(x + 0.11, y - 0.121, 0.012)
    this.shadow.material.opacity = 0.64 * (1 - t)
    this.contact.position.set(x, y, 0.015)
    this.contact.material.opacity = 0.93 * (1 - t)
    this.mechanisms(run, time > 0)
    this.stars.forEach((updateStar, i) => updateStar(run.stars.has(i), time, i * 2.17 + time * 2.1))
    this.renderer.render(this.scene, this.camera)
  }
}
