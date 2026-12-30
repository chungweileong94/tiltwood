import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

import { doorState } from '../game/hazards.ts'
import type { Maze } from '../game/maze.ts'
import type { Run } from '../game/physics.ts'
import { doorLid, springBadge, springFlex } from './texture.ts'
import { mesh } from './wood.ts'

function enamel(canvas: HTMLCanvasElement) {
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshBasicMaterial({ map })
}

function springRails(root: THREE.Group, maze: Maze) {
  if (!maze.springs.length) return []
  const body = new RoundedBoxGeometry(0.85, 0.215, 0.333, 2, 0.042)
  const edging = new THREE.MeshPhongMaterial({ color: 0x084acf, specular: 0x78d9ff, shininess: 35 })
  const face = new THREE.PlaneGeometry(0.792, 0.169)
  const coil = enamel(springBadge())
  return maze.springs.map((rail) => {
    const group = new THREE.Group()
    group.position.set(rail.x - maze.size / 2, maze.size / 2 - rail.y, 0)
    if (rail.vertical) group.rotation.z = Math.PI / 2
    root.add(group)
    mesh(group, body, edging, 0, 0, 0.17)
    mesh(group, face, coil, 0, 0, 0.338)
    return { rail, group }
  })
}

const segments = 64
function trapdoors(root: THREE.Group, maze: Maze) {
  if (!maze.doors.length) return []
  const well = new THREE.CircleGeometry(0.28, 40)
  const bottom = new THREE.MeshBasicMaterial({ color: 0x160728 })
  const rim = new THREE.TorusGeometry(0.307, 0.061, 8, 40)
  const violet = new THREE.MeshPhongMaterial({ color: 0x811bec, shininess: 30, specular: 0xeca4ff })
  const face = new THREE.CircleGeometry(0.256, 40)
  const clock = enamel(doorLid())
  return maze.doors.map((door) => {
    const x = door.x - maze.size / 2,
      y = maze.size / 2 - door.y
    mesh(root, well, bottom, x, y, -0.045)
    mesh(root, rim, violet, x, y, 0.005)
    const lid = mesh(root, face, clock, x, y, 0.013)
    const ring = mesh(
      root,
      new THREE.RingGeometry(0.282, 0.342, segments, 1, Math.PI / 2),
      new THREE.MeshBasicMaterial(),
      x,
      y,
      0.069,
    )
    return { door, lid, ring }
  })
}

export function mechanisms(root: THREE.Group, maze: Maze) {
  const rails = springRails(root, maze)
  const doors = trapdoors(root, maze)
  return (run: Run, animate: boolean) => {
    for (const { rail, group } of rails) {
      group.scale.y = animate ? springFlex(rail, run) : 1
    }
    for (const { door, lid, ring } of doors) {
      const { open, remaining, warning } = doorState(door, run.time)
      lid.visible = !open
      ring.material.color.setHex(open ? 0xff70ff : warning ? 0xffbd32 : 0xfff8ea)
      ring.geometry.setDrawRange(0, Math.ceil(remaining * segments) * 6)
    }
  }
}
