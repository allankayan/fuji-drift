import { cableMaterial, Conductors } from './conductors.ts'
import { poleModel, phases, secondary, communications } from './pole.ts'
import { distributionPole, poleReflection } from './materials.ts'
import { cullByBox } from './visibility.ts'
import * as T from 'three'
import { Props } from './geometry.ts'
import { frame, nearby, ground, shopPoint, shop } from './map.ts'
import { castShade } from './light.ts'

// Painted porcelain signs, mounted on timber backboards. Generate only at
// load so the type stays legible when the camera moves close to the shops.
export function enamel(
  scene: T.Object3D,
  text: string,
  x: number,
  y: number,
  z: number,
  angle: number,
  w: number,
  h: number,
  round = false
) {
  const canvas = document.createElement('canvas')
  canvas.width = round ? 256 : 1024
  canvas.height = 256
  const c = canvas.getContext('2d')!
  c.fillStyle = round ? '#9b4127' : '#243638'
  c.fillRect(0, 0, canvas.width, 256)
  c.strokeStyle = '#e1d2b1'
  c.lineWidth = 7
  if (round) {
    c.beginPath()
    c.arc(128, 128, 116, 0, Math.PI * 2)
    c.stroke()
  } else c.strokeRect(12, 12, 1000, 232)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = c.strokeStyle
  c.font = 'bold ' + (round ? 53 : 158) + 'px "Hiragino Mincho ProN",serif'
  c.fillText(text, canvas.width / 2, 135)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const face = new T.Mesh(
    round ? new T.CircleGeometry(w * 0.5, 32) : new T.PlaneGeometry(w, h),
    new T.MeshLambertMaterial({ map })
  )
  face.position.set(x, y, z)
  face.rotation.y = angle
  face.receiveShadow = true
  scene.add(face)
}

export function fittings(scene: T.Scene, props: Props) {
  const [x, z] = shopPoint(0, 5.91)
  const y = ground(shop.x, shop.z) + 5.24
  props.place('box', x, y, z, 5.47, 1.36, 0.18, 0x503822, shop.yaw)
  const [a, b] = shopPoint(0, 6.01)
  enamel(scene, '山 麓 商 店', a, y, b, shop.yaw, 5.29, 1.22)
}

export function powerLines(scene: T.Scene, props: Props, feeds: T.Vector3[]) {
  const models = [false, true].map((village) =>
    [false, true].map((can) => [poleModel(can, village, true), poleModel(can, village, false)])
  )
  const taps: T.Vector3[][] = []
  const sag = [0.87, 0.81, 0.89, 1.03, 1.12, 1.24, 1.28]
  const diameter = [0.023, 0.023, 0.023, 0.025, 0.028, 0.016, 0.039]
  const cables = cableMaterial()
  function hang(lines: Conductors) {
    const mesh = new T.Mesh(lines.geometry(), cables)
    mesh.layers.enable(1)
    mesh.castShadow = true
    cullByBox(mesh, mesh.geometry.boundingBox!.expandByScalar(0.24))
    scene.add(mesh)
  }
  for (const [x, z, run, side] of [
    [581, 768, 535, 1],
    [1284, 474, 95, -1],
    [1210, 487, 351, 1],
    [1110, 730, 387, 1]
  ]) {
    const start = nearby(x, z).s
    // Only the village carries the low communications bundle. Keep the
    // extra clearance on the two long spans over the farm bends.
    const village = x === 581
    const seats = village ? [...phases, ...secondary, ...communications] : [...phases, ...secondary]
    let ends: T.Vector3[] = []
    let wires = new Conductors()
    for (let i = 0; i < run; i += 44) {
      const cross = frame(start + i)
      // Set the last pole back from the grocery sign and bicycle.
      const p = cross.offset(side < 0 ? (i === 0 ? -11.5 : -13) : 11)
      if (side < 0 && i === 44) p.addScaledVector(cross.dir, 8)
      if (Math.hypot(p.x - shop.x, p.z - shop.z) < 20) p.addScaledVector(cross.right, 13)
      props.planting.reserve(p.x, p.z, 2.5)
      castShade(p.x, p.z, 1.5, 0.71)
      props.contact(p.x, p.z, 0.59, 0.59)
      p.y = ground(p.x, p.z) + 10
      const concrete = village
        ? [44, 132, 176, 308, 396, 528].includes(i)
        : i % 132 === 0 || (x === 1210 && i === 44)
      const [fine, coarse] = models[Number(village)][Number(concrete)]
      const support = new T.LOD()
      support.position.copy(p)
      support.rotation.y = Math.atan2(-cross.right.z, cross.right.x)
      support.updateMatrix()
      const bounds = new T.Box3()
      for (const geometry of [fine, coarse]) {
        const mesh = new T.Mesh(geometry, distributionPole)
        mesh.castShadow = mesh.receiveShadow = true
        mesh.visible = geometry === fine
        bounds.union(geometry.boundingBox!.clone().applyMatrix4(support.matrix))
        cullByBox(mesh, bounds)
        support.addLevel(mesh, geometry === fine ? 0 : 68, 0.1)
      }
      const reflection = new T.Mesh(coarse, poleReflection)
      reflection.position.copy(p)
      reflection.rotation.copy(support.rotation)
      reflection.layers.set(1)
      cullByBox(reflection, bounds)
      scene.add(support, reflection)

      const anchors = seats.map((seat) => seat.clone().applyMatrix4(support.matrix))
      if (village) taps.push(anchors.slice(phases.length, phases.length + secondary.length))
      if (ends.length) {
        const tension = T.MathUtils.clamp((ends[1].distanceTo(anchors[1]) / 44) ** 2, 0.58, 1.56)
        anchors.forEach((point, j) => {
          wires.span(ends[j], point, sag[j] * tension, diameter[j])
        })
        if (i % 132 === 0 || i + 44 >= run) {
          hang(wires)
          wires = new Conductors()
        }
      }
      ends = anchors
    }
  }
  // The two service drops attach to separate spools on the same rack.
  const drops = new Conductors()
  for (const eye of feeds) {
    const tap = taps.reduce((best, p) => (p[0].distanceToSquared(eye) < best[0].distanceToSquared(eye) ? p : best))
    const sag = Math.min(0.824, 0.0253 * tap[0].distanceTo(eye))
    drops.span(tap[0], eye, sag, 0.025)
    drops.span(tap[1], eye.clone().add(new T.Vector3(0, -0.152, 0)), sag * 1.14, 0.017)
  }
  if (feeds.length) hang(drops)
}
