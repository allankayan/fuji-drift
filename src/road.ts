import * as T from 'three'
import { guardrail, roadMaterial, trackMaterial, masonry, terrain } from './materials.ts'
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
  at,
  smooth,
  vergeFade,
  roadProfile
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

// Look across a whole turn-in, so the worn line cuts smoothly towards
// the apex instead of following every small change in local curvature.
function bendAt(s: number, right: T.Vector3) {
  const turn = at(s + 19).add(at(s - 19)).sub(at(s).multiplyScalar(2))
  return Math.tanh(turn.dot(right) * 0.13)
}

export function roads(scene: T.Scene, props: Props) {
  const sections = [0, 1.65, 2.85, 3.95, 4.95, 5.85, 6]
  const last = sections.length - 1
  const road = new Grid(2 * last + 1)
  const wear: number[] = []
  const n = Math.ceil(length)
  for (let i = 0; i <= n; i++) {
    const s = (i * length) / n,
      { p, right, offset } = frame(s),
      type = surface(s)
    const dirt = type === 'Gravel'
    const bend = bendAt(s, right)
    const line = 1.65 * bend + 0.34 * Math.sin(s * 0.069) + 0.17 * Math.cos(s * 0.143)
    const apron = vergeFade(s)
    // The cedar descent has darker earth. Open farms get paler, dustier stretches.
    const forest = smooth(p.y, 26, 68) * (1 - smooth(p.x, 1010, 1200))
    const dust = 0.5 + 0.28 * Math.sin(s * 0.043) + 0.22 * Math.cos(s * 0.114)
    const grade = dirt ? color(0xe2e1e5).lerp(color(0xa6a4a8), forest * (1 - 0.4 * dust)) : color(0xffffff)
    const intensity = 0.22 + 0.57 * Math.abs(bend) + 0.21 * (1 - dust)
    for (let k = -last; k <= last; k++) {
      const side = Math.sign(k)
      const edge = Math.abs(k)
      // Sink just the last row under the terrain to close the ragged margin.
      let width = sections[edge]
      if (edge === last) {
        const variation = dirt ? 0.36 * random() : 0.26
        width += apron * (0.53 + 0.19 * Math.sin(s * 0.38 + side * 2) + variation)
      }
      const x = side * width
      const q = offset(x)
      const y = roadProfile(s, x) - (edge === last ? 0.025 * apron : 0)
      const shade = grade.clone().multiplyScalar(0.95 + 0.1 * random())
      road.add(q.x, q.y + y, q.z, shade, x, s)
      wear.push(line, intensity, type === 'Asphalt' ? 1 : 0, type === 'Concrete' ? 1 : 0)
    }
    if (dirt)
      for (let j = 0; j < 3; j++) {
        const side = pick([-1, 1])
        const x = side * (j ? 4.25 + 1.55 * Math.sqrt(random()) : 5.4 * random())
        const q = offset(x)
        const r = random() ** 2 * (j ? 0.115 : 0.062) + 0.035
        const y = q.y + roadProfile(s, x)
        props.place('tuft', q.x, y, q.z, r, 0.58 * r, r * 1.25, pick([0xb29478, 0xf6dfc3, 0x847878]), s * j)
      }
  }
  const roadMesh = road.mesh(scene, roadMaterial)
  roadMesh.geometry.setAttribute('wear', new T.Float32BufferAttribute(wear, 4))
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
        // Clear the downhill edge of the sloping deck with the full pier cap.
        props.place('box', p.x, p.y - 7.5, p.z, 5, 13.8, 13, 0x99978c, Math.atan2(-dir.z, dir.x))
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
  // Fold a continuous steel sheet around the bends, with a different
  // painted strip for each degree of weathering (bottom row first).
  const folds = [0.09, 0.17, 0.19, 0.13, 0.105, 0.13, 0.19, 0.17, 0.09]
  for (const { start, run, side, offset } of rails) {
    const sheet = new Grid(folds.length)
    const row = frame(start).p.y < 60 ? 1 : offset > 8 ? 0 : side > 0 ? 2 : 3
    for (let i = 0; i <= run; i++) {
      const section = frame(start + i)
      const p = section.offset(side * offset)
      if (i % 4 === 0) {
        props.place('box', p.x, p.y + 0.09, p.z, 0.15, 1.7, 0.15, 0x92938d)
        if (i % 12 === 0) props.place('pole', p.x, p.y + 0.98, p.z, 0.16, 0.09, 0.16, 0xff9f28)
      }
      for (let k = 0; k < folds.length; k++) {
        const t = k / (folds.length - 1)
        const q = section.offset(side * (offset - folds[k]))
        sheet.add(q.x, q.y + 0.54 + 0.42 * t, q.z, color(0xfffaf0), i / 6, (row + 0.025 + 0.95 * t) / 4)
      }
    }
    sheet.mesh(scene, guardrail).castShadow = true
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
    [138, 595, -1],
    [1310, 453, -1],
    [1106, 531, 1]
  ]) {
    const s = nearby(x, z).s
    const p = frame(s).offset(side * (x === 1310 ? 8.65 : 7.6))
    props.place('pole', p.x, p.y + 1.6, p.z, 0.15, 4, 0.15, 0xff6824)
    p.y += 3.4
    const aim = frame(s + 14).p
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
  const frustum = new T.Frustum()
  const projection = new T.Matrix4()
  const bounds = new T.Sphere(new V(), 0.75)
  return (renderer: T.WebGLRenderer, camera: T.Camera) => {
    // Include the first view of the shrine bend, but don't render mirrors off screen.
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    let nearest = 100 ** 2
    let active
    for (const mirror of mirrors) {
      bounds.center.copy(mirror.housing.position)
      const d = bounds.center.distanceToSquared(camera.position)
      if (d >= nearest || !frustum.intersectsSphere(bounds)) continue
      nearest = d
      active = mirror
    }
    if (active) {
      const { housing, aim } = active
      eye.position.copy(housing.position)
      eye.lookAt(aim)
      glass.visible = false
      housing.visible = false
      renderer.setRenderTarget(target)
      renderer.render(scene, eye)
      renderer.setRenderTarget(null)
      glass.visible = true
      housing.visible = true
    }
  }
}
