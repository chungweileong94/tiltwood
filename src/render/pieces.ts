import * as THREE from 'three'

import { BALL_RADIUS } from '../game/physics.ts'
import { context2D } from './texture.ts'
import { mesh } from './wood.ts'

export function makeMarble(root: THREE.Group) {
  // Studio reflections in view space, with a faint swirl in the rotating glass.
  const glass = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vLocal;
      varying vec3 vView;
      void main() {
        vec4 pos = modelViewMatrix * vec4(position, 1.);
        vNormal = normalMatrix * normal;
        vLocal = normal;
        vView = -pos.xyz;
        gl_Position = projectionMatrix * pos;
      }`,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vLocal;
      varying vec3 vView;
      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vView);
        vec3 R = reflect(-V, N);
        float rim = 1. - max(0., dot(N, V));
        float light = max(0., dot(N, normalize(vec3(-.45, .68, .68))));
        vec3 col = mix(vec3(.115,.001,.009), vec3(1.14,.016,.007), smoothstep(-.11,.79,light));
        col += vec3(.25,.006,.005) * smoothstep(-.28, .48, N.y);
        float stripe = vLocal.y + .31 * sin(4. * vLocal.x + vLocal.z * 1.7);
        col += vec3(.18, .012,.001) * exp(-36. * stripe * stripe);
        col += pow(max(0., -N.y), 2.) * vec3(.49,.044,.006);
        col += vec3(.99, .39, .11) * pow(rim, 3.6);
        col += vec3(.52,.33,.44) * pow(max(0.,R.y),13.);
        col += vec3(.44,.20,.17) * pow(max(0.,dot(R,normalize(vec3(.9,.65,-.3)))),18.);
        float highlight = max(0., dot(R,normalize(vec3(-.58,.67,.48))));
        col += vec3(2.8,2.5,2.3) * pow(highlight,34.);
        col += vec3(1.1,.93,.8) * pow(max(0.,dot(R,normalize(vec3(.12,.8,.6)))),145.);
        // The polished rim catches the cool sky and the warm wooden deck.
        float crescent = exp(-110. * pow(abs(R.y + .84), 2.));
        col += vec3(.32,.045,.001) * crescent * smoothstep(.22, .8, rim);
        col += vec3(.39,.26,.34) * smoothstep(.68, .84, R.y) * smoothstep(.15,.6,rim);
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  })
  return mesh(root, new THREE.SphereGeometry(BALL_RADIUS, 48, 32), glass)
}

export function softDisc(
  root: THREE.Group,
  width: number,
  color: number,
  opacity: number,
  ring = false,
) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const c = context2D(canvas)
  const gradient = c.createRadialGradient(48, 48, 0, 48, 48, 48)
  if (ring) {
    gradient.addColorStop(0.5, 'rgba(255,255,255,0)')
    gradient.addColorStop(0.62, '#fff')
    gradient.addColorStop(0.8, 'rgba(255,255,255,.16)')
  } else {
    gradient.addColorStop(0, '#fff')
    gradient.addColorStop(0.36, 'rgba(255,255,255,.75)')
    gradient.addColorStop(0.72, 'rgba(255,255,255,.18)')
  }
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = gradient
  c.fillRect(0, 0, 96, 96)
  return mesh(
    root,
    new THREE.PlaneGeometry(width, width),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
      color,
      opacity,
    }),
  )
}

export function makeStar(root: THREE.Group, x: number, y: number) {
  const outline = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5
    const r = i % 2 ? 0.105 : 0.208
    if (i === 0) outline.moveTo(0, r)
    else outline.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  outline.closePath()
  const gold = new THREE.MeshPhongMaterial({ color: 0xffc62d, specular: 0xffd759, shininess: 40 })
  const edge = new THREE.MeshPhongMaterial({ color: 0xe77001, specular: 0xffd749, shininess: 25 })
  const star = mesh(
    root,
    new THREE.ExtrudeGeometry(outline, {
      depth: 0.062,
      bevelSegments: 3,
      bevelThickness: 0.034,
      bevelSize: 0.03,
      bevelOffset: 0,
    }),
    [gold, edge],
    x,
    y,
    0.175,
  )
  // A shallow point gives each gold facet its own highlight while it rocks.
  const points = outline.getPoints().slice(0, 10)
  const facets = []
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length]
    facets.push(a.x, a.y, 0.097, b.x, b.y, 0.097, 0, 0, 0.146)
  }
  const face = new THREE.BufferGeometry()
  face.setAttribute('position', new THREE.Float32BufferAttribute(facets, 3))
  face.computeVertexNormals()
  mesh(star, face, gold)
  const shadow = softDisc(root, 0.51, 0x7a3101, 0.58)
  shadow.position.set(x + 0.036, y - 0.045, 0.008)
  const glow = softDisc(root, 0.82, 0xffc40b, 0.32)
  glow.material.blending = THREE.AdditiveBlending
  glow.position.set(x, y, 0.05)
  const sparks = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.045),
    new THREE.MeshBasicMaterial({ color: 0xfff58f }),
    9,
  )
  sparks.position.set(x, y, 0)
  sparks.frustumCulled = false
  root.add(sparks)
  const transform = new THREE.Matrix4()
  let collectedAt: number | undefined
  return (collected: boolean, time: number, phase: number) => {
    if (!collected) collectedAt = undefined
    else collectedAt ??= time
    star.visible = shadow.visible = glow.visible = !collected
    star.position.z = 0.174 + Math.sin(phase) * 0.037
    star.rotation.set(0.025, Math.sin(phase) * 0.23, Math.cos(phase) * 0.096)

    const age = (time - (collectedAt ?? 0)) / 0.42
    sparks.visible = collected && time > 0 && age >= 0 && age < 1
    if (!sparks.visible) return
    for (let j = 0; j < sparks.count; j++) {
      const a = (j * 2 * Math.PI) / sparks.count
      const r = 0.1 + (0.48 + 0.11 * (j % 3)) * age
      const size = 1.5 * (1 - age)
      transform.makeScale(size, size, size)
      transform.setPosition(r * Math.cos(a), r * Math.sin(a), 0.26 + 1.2 * age - 1.4 * age * age)
      sparks.setMatrixAt(j, transform)
    }
    sparks.instanceMatrix.needsUpdate = true
  }
}

export function makeCup(root: THREE.Group, x: number, y: number, goal: boolean) {
  const r = goal ? 0.31 : 0.277
  const dark = new THREE.MeshBasicMaterial({ color: 0x120b10 })
  const metal = new THREE.MeshPhongMaterial({ color: goal ? 0x16684a : 0x6f1911, shininess: 24 })
  const light = new THREE.MeshBasicMaterial({ color: goal ? 0x5dffac : 0xff4939 })
  mesh(root, new THREE.CircleGeometry(r + 0.005, 48), dark, x, y, -0.095)
  const tube = new THREE.CylinderGeometry(r, r, 0.1, 48, 1, true)
  tube.rotateX(Math.PI / 2)
  mesh(
    root,
    tube,
    new THREE.MeshBasicMaterial({ color: goal ? 0x0a4231 : 0x481018, side: THREE.BackSide }),
    x,
    y,
    -0.048,
  )
  mesh(root, new THREE.TorusGeometry(r + 0.01, 0.052, 12, 48), metal, x, y, -0.003)
  mesh(root, new THREE.TorusGeometry(r + 0.019, 0.027, 10, 48), light, x, y, 0.028)
  const halo = softDisc(root, goal ? 1.08 : 0.96, goal ? 0x5dffac : 0xff3f20, 0.32, true)
  halo.material.blending = THREE.AdditiveBlending
  halo.position.set(x, y, 0.005)
  if (!goal) {
    const dash = new THREE.MeshBasicMaterial({ color: 0xffd3b1 })
    const marks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.069, 0.035, 0.012), dash, 8)
    const transform = new THREE.Matrix4()
    for (let i = 0; i < marks.count; i++) {
      const a = (i * Math.PI) / 4
      transform.makeRotationZ(a + Math.PI / 2)
      transform.setPosition(x + Math.cos(a) * (r + 0.023), y + Math.sin(a) * (r + 0.023), 0.055)
      marks.setMatrixAt(i, transform)
    }
    root.add(marks)
    return
  }

  const pole = new THREE.MeshPhongMaterial({ color: 0xffbc50, specular: 0xfff3ba, shininess: 36 })
  const px = x - 0.237,
    py = y + 0.232
  const staff = mesh(root, new THREE.CylinderGeometry(0.021, 0.026, 0.67, 12), pole, px, py, 0.34)
  staff.rotation.x = Math.PI / 2
  mesh(root, new THREE.SphereGeometry(0.046, 16, 12), pole, px, py, 0.7)
  const fabric = document.createElement('canvas')
  fabric.width = 160
  fabric.height = 96
  const c = context2D(fabric)
  for (let u = 0; u < 5; u++)
    for (let v = 0; v < 3; v++) {
      c.fillStyle = (u + v) % 2 ? '#fffced' : '#14202b'
      c.fillRect(u * 32, v * 32, 32, 32)
    }
  const pattern = new THREE.CanvasTexture(fabric)
  pattern.colorSpace = THREE.SRGBColorSpace
  const cloth = new THREE.PlaneGeometry(0.446, 0.28, 24, 1)
  const vertices = cloth.getAttribute('position')
  for (let i = 0; i < vertices.count; i++) {
    const u = vertices.getX(i) + 0.223
    vertices.setXYZ(i, u, vertices.getY(i) + 0.023 * Math.sin(14 * u), 0.047 * Math.sin(15 * u))
  }
  cloth.computeVertexNormals()
  const flag = mesh(
    root,
    cloth,
    new THREE.MeshLambertMaterial({ map: pattern, side: THREE.DoubleSide }),
    px + 0.01,
    py,
    0.5,
  )
  flag.rotation.x = 0.8
}
