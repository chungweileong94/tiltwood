import * as THREE from 'three'

import { WALL_WIDTH, type Maze, type Point } from '../game/maze.ts'
import { floorMap } from './texture.ts'

export const FRAME = 0.29
const RAIL_HEIGHT = 0.275

export function mesh<G extends THREE.BufferGeometry, M extends THREE.Material | THREE.Material[]>(
  root: THREE.Object3D,
  geometry: G,
  material: M,
  x = 0,
  y = 0,
  z = 0,
) {
  const part = new THREE.Mesh(geometry, material)
  part.position.set(x, y, z)
  root.add(part)
  return part
}

const bevel = (depth: number, width: number) => ({
  depth,
  bevelEnabled: true,
  bevelThickness: width,
  bevelSize: width,
  bevelSegments: 3,
  curveSegments: 5,
})

function rectangle(side: number, r: number) {
  const h = side / 2
  const path = new THREE.Shape()
  path.moveTo(-h + r, -h)
  path.lineTo(h - r, -h)
  path.absarc(h - r, -h + r, r, -Math.PI / 2, 0, false)
  path.lineTo(h, h - r)
  path.absarc(h - r, h - r, r, 0, Math.PI / 2, false)
  path.lineTo(-h + r, h)
  path.absarc(-h + r, h - r, r, Math.PI / 2, Math.PI, false)
  path.lineTo(-h, -h + r)
  path.absarc(-h + r, -h + r, r, Math.PI, 1.5 * Math.PI, false)
  return path
}

// Trace the perimeter of the connected corridors. A spanning tree has a single
// perimeter, so the frame and every branch can be cut from one bevelled solid.
function cutout({ size, links }: Maze, inset: number) {
  const width = size * 2 - 1
  const stride = width + 1
  const next = new Uint16Array(stride * stride)
  function edge(a: number, b: number) {
    next[a] = b
  }
  const open = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= width) return false
    const cell = Math.floor(y / 2) * size + Math.floor(x / 2)
    if (x % 2) return y % 2 === 0 && links[cell].includes(cell + 1)
    return y % 2 === 0 || links[cell].includes(cell + size)
  }
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      if (!open(x, y)) continue
      const a = x + y * stride
      if (!open(x, y - 1)) edge(a, a + 1)
      if (!open(x + 1, y)) edge(a + 1, a + stride + 1)
      if (!open(x, y + 1)) edge(a + stride + 1, a + stride)
      if (!open(x - 1, y)) edge(a + stride, a)
    }
  }
  const axis = (i: number) => Math.ceil(i / 2) - size / 2 + (i % 2 ? -inset : inset)
  const corners: THREE.Vector2[] = []
  // Follow directed edges in winding order, omitting all collinear vertices.
  let v = 0
  do {
    const b = next[v]
    if (next[b] - b !== b - v)
      corners.push(new THREE.Vector2(axis(b % stride), -axis(Math.floor(b / stride))))
    v = b
  } while (v !== 0)

  const hole = new THREE.Path()
  corners.forEach((corner, i) => {
    const prev = corners[(i + corners.length - 1) % corners.length]
    const after = corners[(i + 1) % corners.length]
    const a = corner.clone().lerp(prev, 0.048 / corner.distanceTo(prev))
    const b = corner.clone().lerp(after, 0.048 / corner.distanceTo(after))
    if (!i) hole.moveTo(a.x, a.y)
    else hole.lineTo(a.x, a.y)
    hole.quadraticCurveTo(corner.x, corner.y, b.x, b.y)
  })
  hole.closePath()
  return hole
}

export function woodwork(root: THREE.Group, maze: Maze, grain: HTMLImageElement) {
  const n = maze.size
  const side = n + FRAME * 2
  const timber = new THREE.Texture(grain)
  timber.colorSpace = THREE.SRGBColorSpace
  timber.needsUpdate = !!grain.naturalWidth
  timber.wrapS = timber.wrapT = THREE.MirroredRepeatWrapping
  timber.repeat.setScalar(1 / side)
  timber.offset.set(0.5, 0.5)

  const wood = (color: number, shine = 0x211507) =>
    new THREE.MeshPhongMaterial({
      color,
      map: grain.naturalWidth ? timber : null,
      specular: shine,
      shininess: 28,
    })
  const walnut = wood(0x9a421c)
  const honey = wood(0xffae51)
  const brass = new THREE.MeshPhongMaterial({ color: 0xe79232, shininess: 38, specular: 0xffeb9c })
  const bronze = new THREE.MeshPhongMaterial({ color: 0x532009 })
  const lower = new THREE.ExtrudeGeometry(rectangle(side - 0.045, 0.24), bevel(0.185, 0.044))
  mesh(root, lower, walnut, 0, 0, -0.365)
  const lip = new THREE.ExtrudeGeometry(rectangle(side + 0.005, 0.24), bevel(0.042, 0.012))
  mesh(root, lip, brass, 0, 0, -0.175)

  const frame = rectangle(side - 0.044, 0.23)
  frame.holes.push(cutout(maze, WALL_WIDTH / 2 - 0.022))
  mesh(
    root,
    new THREE.ExtrudeGeometry(frame, bevel(RAIL_HEIGHT + 0.105, 0.022)),
    [honey, wood(0xc27031)],
    0,
    0,
    -0.105,
  )
  const deck = new THREE.Shape()
  const h = n / 2
  deck.moveTo(-h, -h)
  deck.lineTo(h, -h)
  deck.lineTo(h, h)
  deck.lineTo(-h, h)
  deck.closePath()
  const addHole = (point: Point, r: number) => {
    const hole = new THREE.Path()
    hole.absarc(point.x - h, h - point.y, r, 0, Math.PI * 2, true)
    deck.holes.push(hole)
  }
  addHole(maze.goal, 0.31)
  for (const trap of maze.traps) addHole(trap, 0.277)
  for (const door of maze.doors) addHole(door, 0.272)
  const floor = new THREE.CanvasTexture(floorMap(maze, grain))
  floor.colorSpace = THREE.SRGBColorSpace
  floor.repeat.setScalar(1 / n)
  floor.offset.set(0.5, 0.5)
  mesh(root, new THREE.ShapeGeometry(deck, 32), new THREE.MeshLambertMaterial({ map: floor }))

  // Two inlaid pinstripes around the rim and a brass slotted screw in each corner.
  for (const [padding, material] of [
    [0.075, walnut],
    [0.108, brass],
  ] as const) {
    const trim = rectangle(side - 2 * padding, 0.24 - padding)
    trim.holes.push(rectangle(side - 2 * padding - 0.033, 0.24 - padding - 0.0165))
    mesh(root, new THREE.ShapeGeometry(trim, 12), material, 0, 0, RAIL_HEIGHT + 0.024)
  }
  const corner = n / 2 + 0.088
  for (const x of [-corner, corner])
    for (const y of [-corner, corner]) {
      mesh(root, new THREE.CircleGeometry(0.112, 28), bronze, x, y, RAIL_HEIGHT + 0.026)
      const cap = mesh(
        root,
        new THREE.SphereGeometry(0.095, 24, 16),
        brass,
        x,
        y,
        RAIL_HEIGHT + 0.025,
      )
      cap.scale.z = 0.39
      const slot = mesh(
        root,
        new THREE.BoxGeometry(0.125, 0.022, 0.008),
        bronze,
        x,
        y,
        RAIL_HEIGHT + 0.061,
      )
      slot.rotation.z = (x * y > 0 ? 0.8 : -0.48) + Math.sign(y) * 0.23
    }
}
