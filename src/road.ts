import * as T from 'three'
import { trackMaterial, masonry, terrain } from './materials.ts'
import { Grid, Props, V, color, pick, random } from './geometry.ts'
import {
  type Point,
  bridges,
  rails,
  frame,
  ground,
  length,
  nearby,
  surface,
  pavementStart,
  pavementEnd
} from './map.ts'

export function lane(scene: T.Scene, props: Props, points: Point[], width: number, tint = 0xd5bc8e) {
  const curve = new T.CatmullRomCurve3(points.map(([x, z]) => new V(x, 0, z)))
  const grid = new Grid(5),
    steps = Math.ceil(curve.getLength())
  for (let i = 0; i <= steps; i++) {
    const p = curve.getPointAt(i / steps),
      t = curve.getTangentAt(i / steps)
    props.planting.reserve(p.x, p.z, width / 2 + 2)
    props.cover.terrain.clear(p.x, p.z, 2.4, width / 2, Math.atan2(-t.z, t.x))
    for (let k = -2; k <= 2; k++) {
      const x = p.x - (t.z * k * width) / 4,
        z = p.z + (t.x * k * width) / 4
      grid.add(x, ground(x, z) + 0.13, z, color(tint, 0.94 + random() * 0.08), k / 4 + 0.5, i / 6)
    }
  }
  grid.mesh(scene, trackMaterial)
}

export function roads(scene: T.Scene, props: Props) {
  // Thin colour bands form swept tracks, the crown and ragged gravel edges.
  const gravel = [
    0xbd9d6c, 0xdec493, 0xf1d6a5, 0xe5c693, 0xe1bf8c, 0xf5dbac, 0xefd2a1, 0xf5dbac, 0xe1bf8c, 0xe5c693,
    0xf1d6a5, 0xdec493, 0xbd9d6c
  ]
  const road = new Grid(gravel.length)
  const n = Math.ceil(length)
  for (let i = 0; i <= n; i++) {
    const s = (i * length) / n,
      { offset } = frame(s),
      type = surface(s)
    const asphalt = type === 'Asphalt'
    for (let k = -6; k <= 6; k++) {
      const p = offset(k * (Math.abs(k) === 6 && type === 'Gravel' ? 1 + random() * 0.12 : 1))
      const c = asphalt
        ? Math.abs(k) === 6
          ? 0x777976
          : 0x535961
        : type === 'Concrete'
          ? 0xcac7b7
          : gravel[k + 6]
      road.add(
        p.x,
        p.y,
        p.z,
        color(c, 0.96 + random() * 0.08),
        k / 5 + 0.5 + 0.055 * Math.sin(s * 0.072),
        s / 6
      )
    }
    if (type === 'Gravel')
      for (let j = 0; j < 3; j++) {
        const p = offset(pick([-1, 1]) * (4.4 + random() * 2))
        const r = random() * 0.18 + 0.03
        props.place('tuft', p.x, p.y, p.z, r, 0.43 * r, r, pick([0xc3a371, 0xecd6b6, 0xb19879]))
      }
  }
  const roadMesh = road.mesh(scene, trackMaterial)
  // Continue the tarmac stripes through the distance origin at the village.
  for (const lateral of [-5, 0, 5]) {
    const stripe = new Grid(2)
    for (let s = pavementStart; s < length + pavementEnd; s++) {
      const { offset } = frame(s)
      for (const side of [-1, 1]) {
        const p = offset(lateral + 0.1 * side)
        stripe.add(p.x, p.y + 0.04, p.z, color(lateral ? 0xfaf5e1 : 0xe9b768))
      }
    }
    stripe.mesh(scene)
  }
  for (const { s, half } of bridges) {
    const deck = new Grid(4)
    for (let i = -half; i <= half; i++) {
      const { offset } = frame(s + i)
      for (const side of [-1, 1]) {
        const p = offset(6 * side)
        if (i % 4 === 0) {
          props.place('box', p.x, p.y + 0.62, p.z, 0.23, 1.4, 0.23, 0xb5c0c3)
        }
        if (i < half)
          for (const dy of [0.56, 1.19]) {
            const q = frame(s + i + 1).offset(6 * side)
            props.beam(p.clone().add(new V(0, dy, 0)), q.add(new V(0, dy, 0)), 0.15, 0xe7eeed)
          }
        for (const y of side === 1 ? [-0.03, -1.7] : [-1.7, -0.03])
          deck.add(p.x, p.y + y, p.z, color(0x838682))
      }
      if (Math.abs(i) === half - 3) {
        const { p, dir } = frame(s + i)
        props.place('box', p.x, p.y - 7, p.z, 5, 13.8, 13, 0x99978c, Math.atan2(-dir.z, dir.x))
      }
    }
    deck.mesh(scene)
    for (const end of [-half, half]) {
      const { offset } = frame(s + end)
      for (const side of [-1, 1]) {
        const q = offset(6 * side)
        props.place('box', q.x, q.y + 0.55, q.z, 0.61, 1.6, 0.69, 0xb7b9b6)
        props.place('box', q.x, q.y + 1.36, q.z, 0.68, 0.09, 0.75, 0xe8e8da)
      }
    }
  }
  for (const { start, run, side, offset } of rails) {
    for (let i = 0; i <= run; i += 4) {
      const p = frame(start + i).offset(side * offset)
      props.place('box', p.x, p.y + 0.15, p.z, 0.17, 1.8, 0.17, 0x818b8b)
      if (i + 4 <= run) {
        const q = frame(start + i + 4).offset(side * offset)
        props.beam(p.clone().add(new V(0, 0.64, 0)), q.clone().add(new V(0, 0.64, 0)), 0.16, 0x858381)
        props.beam(p.add(new V(0, 0.84, 0)), q.add(new V(0, 0.84, 0)), 0.25, 0xe9eeec)
        if (i % 12 === 0) props.place('pole', p.x, p.y + 0.17, p.z, 0.19, 0.095, 0.19, 0xff9f28)
      }
    }
  }
  // The cut face leans back from the shoulder. Return its grassy cap
  // into the existing hillside without disturbing the road grade.
  for (const [x, z, side, run, height] of [
    [1317, 421, 1, 93, 4.7],
    [316, 342, -1, 142, 5.3],
    [136, 442, 1, 96, 3.8],
    [206, 267, 1, 75, 3.2],
    [740, 212, -1, 46, 3],
    [966, 228, -1, 68, 2.7]
  ]) {
    const start = nearby(x, z).s
    const face = new Grid(3),
      cap = new Grid(4)
    for (let i = 0; i <= run; i++) {
      const { offset, p } = frame(start + i)
      const rise = height * Math.min(1, i / 12, (run - i) / 12) * (0.93 + 0.07 * Math.cos(i * 0.28))
      const toe = 8.15 + 0.18 * Math.sin(i * 0.72)
      for (const t of [0, 0.5, 1]) {
        const q = offset(side * (toe + rise * t * 0.36))
        face.add(q.x, p.y - 0.55 + rise * t, q.z, color(t === 1 ? 0xb9cf8a : 0xffffff), i / 5, (rise * t) / 5)
      }
      let previous: T.Vector3 | undefined
      for (const t of [0, 0.25, 0.6, 1]) {
        const q = offset(side * (toe + rise * 0.36 + 8 * t))
        const natural = ground(q.x, q.z)
        const y = T.MathUtils.lerp(p.y + rise - 0.55, natural - 0.36, t)
        cap.add(q.x, y, q.z, color(0x86aa37))
        // The cap is above the height field, so root its grass on the
        // same cross-section as the mesh, all the way back to the hill.
        q.y = y
        if (previous) {
          const steps = Math.ceil(previous.distanceTo(q) / 0.54)
          for (let k = 0; k < steps; k++) {
            const root = previous.clone().lerp(q, (k + 0.5) / steps)
            props.cover.add(root.x, root.z, 'grass', 0.69 + 0.14 * Math.sin(i * 1.4 + k * 3.1), root.y)
          }
        }
        previous = q
        if (t === 0 && rise > 0.65) {
          props.cover.add(q.x, q.z, 'grass', 0.81 + 0.19 * Math.sin(i * 1.2), y)
          props.cover.add(q.x, q.z, i % 4 ? 'leaves' : 'daisy', 0.86, y)
        }
        // Let the understorey spill over the lip beneath the cedar trunks.
        if (t === 0 && x === 316 && rise > 1.5) {
          props.place('branch', q.x, y + 0.32, q.z, 3.8, 2 + Math.cos(i * 0.72), 3.7, 0xa0c09b, i)
          props.place('fern', q.x, y - 0.04, q.z, 3.1, 2.4, 3.4, 0xeaffb0, i * 0.73)
          if (i % 9 < 3) props.place('hydrangea', q.x, y + 0.57, q.z, 3.6, 2.8, 3, 0xffd5ec, i)
          if (i % 3 === 0) props.place('sunLeaves', q.x, y + 0.4, q.z, 4, 2, 4, 0xffffff, i)
        }
        if (t === 0.25 && rise > 1.5) {
          props.place('meadow', q.x, y + 0.36, q.z, 3, 1.9, 3, 0xeaffbb, i)
          if (i % 3 === 0) props.place('fern', q.x, y + 0.52, q.z, 4, 2.9, 4, 0xffffff, i)
          if (i % 5 === 0) props.place('wildflowers', q.x, y + 0.5, q.z, 2, 2, 2, 0xffffff, i)
          if (i % 8 === 0 && (x !== 316 || i % 24 === 0)) {
            props.planting.banks.push({ x: q.x, y, z: q.z })
          }
        }
      }
    }
    face.mesh(scene, masonry).castShadow = true
    cap.mesh(scene, terrain)
  }
  return roadMesh
}

// One small backward-facing camera serves all the convex traffic mirrors.
// Only update it on the approach to a bend.
export function mirrors(scene: T.Scene, props: Props) {
  const target = new T.WebGLRenderTarget(128, 128)
  const eye = new T.PerspectiveCamera(100, 1, 0.6, 11000)
  const glass = new T.MeshBasicMaterial({ map: target.texture, side: T.DoubleSide })
  const disc = new T.SphereGeometry(0.65, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2)
  disc.scale(1, 0.27, 1)
  disc.rotateX(Math.PI / 2)
  const { position, uv } = disc.attributes
  for (let i = 0; i < position.count; i++) {
    // Radial compression near the rim, with a horizontal reversal.
    const scale = 0.74 - position.getZ(i) * 0.97
    uv.setXY(i, 0.5 - position.getX(i) * scale, 0.5 + position.getY(i) * scale)
  }
  const mirrors: { housing: T.Mesh; aim: T.Vector3 }[] = []
  for (const [x, z, side] of [
    [102, 388, -1],
    [389, 317, 1],
    [176, 226, -1],
    [124, 623, -1],
    [1310, 453, -1],
    [1106, 531, 1]
  ]) {
    const s = nearby(x, z).s
    const p = frame(s).offset(side * (x === 1310 ? 8.65 : 7.6))
    props.place('pole', p.x, p.y + 1.6, p.z, 0.15, 4, 0.15, 0xff6824)
    p.y += 3.4
    const aim = frame(s - 14).p
    aim.y += 1
    const housing = new T.Mesh(
      new T.CylinderGeometry(0.73, 0.73, 0.19, 32).rotateX(Math.PI / 2),
      new T.MeshLambertMaterial({ color: 0xff6b1c })
    )
    housing.position.copy(p)
    housing.lookAt(aim)
    const mirror = new T.Mesh(disc, glass)
    mirror.position.z = 0.1
    housing.add(mirror)
    scene.add(housing)
    mirrors.push({ housing, aim })
  }
  const forward = new V(),
    toMirror = new V()
  return (renderer: T.WebGLRenderer, camera: T.Camera) => {
    camera.getWorldDirection(forward)
    for (const { housing, aim } of mirrors) {
      toMirror.subVectors(housing.position, camera.position)
      if (toMirror.lengthSq() > 65 ** 2 || toMirror.dot(forward) < 0) continue
      eye.position.copy(housing.position)
      eye.lookAt(aim)
      glass.visible = false
      housing.visible = false
      renderer.setRenderTarget(target)
      renderer.render(scene, eye)
      renderer.setRenderTarget(null)
      glass.visible = true
      housing.visible = true
      break
    }
  }
}
