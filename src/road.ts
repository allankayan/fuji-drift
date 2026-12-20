import { crossing } from './crossing.ts'
import { channelEdge, channelInset } from './channels.ts'
import * as T from 'three'
import { guardrail, roadMaterial, trackMaterial, cartTrack, masonry, terrain } from './materials.ts'
import { Grid, Props, V, color, pick, random } from './geometry.ts'
import {
  type Point,
  bridgeClearance,
  bridges,
  rails,
  frame,
  ground,
  length,
  nearby,
  millRoad,
  moisture,
  surface,
  at,
  smooth,
  vergeFade,
  roadProfile,
  shore
} from './map.ts'

export function lane(scene: T.Scene, props: Props, points: Point[], width: number, tint = 0xdbcdbd, street = false) {
  const curve = new T.CatmullRomCurve3(points.map(([x, z]) => new V(x, 0, z)))
  const margin: number[] = []
  const grid = new Grid(5),
    steps = Math.ceil(curve.getLength())
  for (let i = 0; i <= steps; i++) {
    const p = curve.getPointAt(i / steps),
      t = curve.getTangentAt(i / steps)
    props.planting.reserve(p.x, p.z, width / 2 + 2)
    props.cover.terrain.clear(p.x, p.z, 2.4, width / 2, Math.atan2(-t.z, t.x))
    for (let k = -2; k <= 2; k++) {
      const spread = Math.abs(k) === 2 ? 0.18 * Math.sin(i * 2.7 + k) + 0.26 * Math.sin(i * 0.39 - k) : 0
      const x = p.x - t.z * ((k * width) / 4 + spread),
        z = p.z + t.x * ((k * width) / 4 + spread)
      if (!street && Math.abs(k) === 2 && p.z > 785 && i % 4 !== 0)
        props.cover.add(x, z, i % 5 ? 'grass' : 'plume', 0.32 + 0.17 * Math.sin(i * 1.73))
      const shade = color(tint, 0.94 + random() * 0.08)
      if (!street) {
        grid.add(x, ground(x, z) + 0.13, z, shade, k / 4 + .5, i / 6)
        continue
      }
      const y = props.cover.terrain.elevation(x,z)
      const verge = Math.abs(k) === 2
      const raised = k === 0 ? .114 : verge ? .026 : .058
      // Ease into the beach and vary the exposed edge across the width of
      // the lane. The shader chips away the last few centimetres of gravel.
      const beach = smooth(shore(x) - z + .59*Math.sin(x*2.7), .32, 6)
      const lift = raised * beach - .026*(1-beach)
      grid.add(x, y + lift, z, shade, k * width / 4, i / 5)
      margin.push(width/2,beach)
      if (i <= 9 || i >= steps-3 || beach < .83) continue
      if (k === 0 && Math.sin(i*.27) + .43*Math.sin(i*2.7) > -.29) {
        // Small irregular patches, with the longer blades across the grade.
        for(let j=0;j<3;j++) {
          const across = .19*Math.sin(i * 5.65+2.2*j)
          const along = .23*Math.cos(i*13.39+j*2)
          const u = x - t.z*across + t.x*along, v = z + t.x*across + t.z*along
          const h = .149 + .084 * Math.sin(i*.71+j*5.1)**2
          props.cover.add(u,v,j?'sedge':'grass',h,props.cover.terrain.elevation(u,v)+lift-.012,
            Math.atan2(t.x,-t.z) + .77*Math.cos(3.1*i+j*4.4))
        }
      }
      if (verge) {
        const d = Math.sign(k)*(.29+.27*Math.cos(i*1.632+k))
        const size = .32+.17*Math.cos(i*3.54+k)
        // Set these in the soil. The paired fans follow both terrain slopes.
        props.cover.add(x-t.z*d,z+t.x*d,i%13 ? 'sedge':'daisy',size)
      }
    }
  }
  const mesh = grid.mesh(scene, street ? cartTrack : trackMaterial)
  if (street) mesh.geometry.setAttribute('margin', new T.Float32BufferAttribute(margin,2))
}

// Look across a whole turn-in, so the worn line cuts smoothly towards
// the apex instead of following every small change in local curvature.
function bendAt(s: number, right: T.Vector3) {
  const turn = at(s + 19)
    .add(at(s - 19))
    .sub(at(s).multiplyScalar(2))
  return Math.tanh(turn.dot(right) * 0.13)
}

export function roads(scene: T.Scene, props: Props) {
  const sections = [0, 1.65, 2.85, 3.95, 4.95, 5.85, 6]
  const last = sections.length - 1
  const road = new Grid(2 * last + 1)
  const wear: number[] = []
  const water: number[] = []
  const n = Math.ceil(length)
  for (let i = 0; i <= n; i++) {
    const s = (i * length) / n,
      { p, dir, right, offset } = frame(s),
      type = surface(s)
    const dirt = type === 'Gravel'
    const bend = bendAt(s, right)
    const line = 1.65 * bend + 0.34 * Math.sin(s * 0.069) + 0.17 * Math.cos(s * 0.143)
    const apron = vergeFade(s)
    // The cedar descent has darker earth. Open farms get paler, dustier stretches.
    const forest = smooth(p.y, 26, 68) * (1 - smooth(p.x, 1010, 1200))
    const dust = 0.5 + 0.28 * Math.sin(s * 0.043) + 0.22 * Math.cos(s * 0.114)
    const grade = dirt ? color(0xe2e1e5).lerp(color(0xbdb9b6), forest * (1 - 0.4 * dust)) : color(0xffffff)
    grade.lerp(color(0xfffaf9), millRoad(p.x, p.z))
    const intensity = 0.22 + 0.57 * Math.abs(bend) + 0.21 * (1 - dust)
    for (let k = -last; k <= last; k++) {
      const side = Math.sign(k)
      const edge = Math.abs(k)
      // Sink just the last row under the terrain to close the ragged margin.
      let width = sections[edge]
      if (edge === last) {
        const variation = dirt ? 0.36 * random() : 0.26
        width += apron * (0.53 + 0.19 * Math.sin(s * 0.38 + side * 2) + variation)
        if (type === 'Asphalt') width += (channelEdge + .035 - width) * channelInset(s, side)
      }
      const x = side * width
      const q = offset(x)
      const y = roadProfile(s, x) - (edge === last ? 0.025 * apron : 0)
      const shade = grade.clone().multiplyScalar(0.95 + 0.1 * random())
      road.add(q.x, q.y + y, q.z, shade, x, s)
      water.push(moisture(q.x, q.z))
      wear.push(line, intensity, type === 'Asphalt' ? 1 : 0, type === 'Concrete' ? 1 : 0)
    }
    // Clumps pushed to the lips of the wet grooves break the silhouette
    // of the bed at ground level. Keep their distribution world-stable.
    const soft = smooth(moisture(p.x, p.z), 0.33, 0.81)
    if (dirt && soft > 0.04) {
      for (let j = 0; j < 7; j++) {
        const a = i * 47.37 + j * 4.27
        if (Math.cos(a * 18.54) + 0.68 * Math.sin(i * 0.65) < -0.05) continue
        const across = line + (j % 2 ? -1 : 1) * (1.09 + 0.62 * Math.cos(a) + 0.49 * Math.sin(a * 1.52))
        const q = offset(across)
        const r = soft * (0.037 + 0.083 * Math.sin(a * 7.31) ** 4)
        q.addScaledVector(right, 0.12 * Math.sin(a * 0.27))
        q.addScaledVector(dir, 0.47 * Math.cos(a * 1.77))
        props.place(
          'tuft',
          q.x,
          q.y + roadProfile(s, across),
          q.z,
          r,
          r * 0.52,
          r * 1.24,
          j % 3 === 0 ? 0x70503a : 0x4f382d,
          a
        )
      }
    }
    if (dirt)
      for (let j = 0; j < 3; j++) {
        const side = pick([-1, 1])
        const x = side * (j ? 4.25 + 1.55 * Math.sqrt(random()) : 5.4 * random())
        const q = offset(x)
        const r = random() ** 2 * (j ? 0.147 : 0.081) + 0.032
        const y = q.y + roadProfile(s, x)
        props.place('tuft', q.x, y, q.z, r, 0.58 * r, r * 1.25, pick([0x8d7e71, 0xaca59d, 0x524c46]), s * j)
      }
  }
  const roadMesh = road.mesh(scene, roadMaterial)
  roadMesh.geometry.setAttribute('water', new T.Float32BufferAttribute(water, 1))
  roadMesh.geometry.setAttribute('wear', new T.Float32BufferAttribute(wear, 4))
  for (const { s, half } of bridges) {
    const deck = new Grid(4)
    const curbWidth = 0.68
    const railing = bridgeClearance + curbWidth / 2
    const upper = s === bridges[0].s
    const steel = upper ? 0x879b93 : 0xd5cfb8
    if (!upper) crossing(props, railing)
    for (let i = -half; i <= half; i++) {
      const { offset, dir } = frame(s + i)
      const yaw = Math.atan2(-dir.z, dir.x)
      for (const side of [-1, 1]) {
        const p = offset(railing * side)
        if ((i + half) % 4 === 0) {
          props.place('box', p.x, p.y + 0.74, p.z, 0.148, 1.12, 0.18, steel, yaw)
          props.place('box', p.x, p.y + 0.294, p.z, 0.34, 0.09, 0.38, 0x645e52, yaw)
          props.place('box', p.x, p.y + 1.233, p.z, 0.215, 0.124, 0.244, 0x56574d, yaw)
          for (const d of [-1, 1])
            props.place(
              'pole',
              p.x + 0.121 * d * dir.x,
              p.y + 0.35,
              p.z + 0.121 * d * dir.z,
              0.056,
              0.067,
              0.056,
              0x6a462d
            )
        }
        if (i < half) {
          const next = frame(s + i + 1).offset(side * railing)
          props.place(
            'box',
            (p.x + next.x) * 0.5,
            p.y + 0.054,
            (p.z + next.z) * 0.5,
            p.distanceTo(next) + 0.019,
            0.389,
            curbWidth,
            i % 9 ? 0x908e82 : 0x77736a,
            yaw
          )
          if (upper) for (const dy of [0.59, 0.94, 1.31]) {
            props.beam(
              p.clone().add(new V(0, dy, 0)),
              next.clone().add(new V(0, dy, 0)),
              dy === 1.31 ? 0.145 : 0.084,
              steel,
              true
            )
          }
          if (upper) {
            const mid = p.clone().lerp(next, 0.5)
            props.place('box', mid.x, mid.y + 0.73, mid.z, 0.069, 1.04, 0.075, steel, yaw)
          }
        }
        for (const y of side === 1 ? [-0.03, -1.7] : [-1.7, -0.03])
          deck.add(p.x, p.y + y, p.z, color(y < -0.1 ? 0x565652 : 0x9b9686))
      }
      if (Math.abs(i) === half - 3) {
        const { p } = frame(s + i)
        props.place('box', p.x, p.y - 7.5, p.z, 5, 13.8, 13, 0x99978c, yaw)
      }
    }
    deck.mesh(scene)
    for (const end of [-half, half]) {
      const { offset, dir, p } = frame(s + end)
      const yaw = Math.atan2(-dir.z, dir.x)
      // Rubber expansion joint between two narrow steel nosings.
      for (const j of [-1, 0, 1]) {
        const q = p.clone().addScaledVector(dir, 0.11 * j)
        props.place('box', q.x, q.y + 0.005, q.z, 0.107, 0.022, 2 * bridgeClearance, j === 0 ? 0x252420 : 0x696159, yaw)
      }
      if (!upper) continue
      for (const side of [-1, 1]) {
        const q = offset((bridgeClearance + 0.455) * side)
        props.place('box', q.x, q.y + 0.61, q.z, 1.08, 1.73, 0.79, 0x908e86, yaw)
        props.place('box', q.x, q.y + 1.477, q.z, 1.22, 0.124, 0.91, 0x666860, yaw)
        props.place('box', q.x, q.y + 0.22, q.z, 1.27, 0.39, 0.91, 0x6c6d63, yaw)
        const face = q.clone().addScaledVector(dir, 0.548 * Math.sign(end))
        props.place('box', face.x, face.y + 0.89, face.z, 0.045, 0.71, 0.43, 0x454239, yaw)
        for (const dy of [0.68, 0.92, 1.16])
          props.place(
            'box',
            face.x,
            face.y + dy,
            face.z,
            0.057,
            0.12,
            0.32,
            dy === 0.92 ? 0xededcf : 0xe69635,
            yaw
          )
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
        const bolt = section.offset(side * (offset - 0.14))
        props.place(
          'pole',
          bolt.x,
          p.y + 0.75,
          bolt.z,
          0.091,
          0.113,
          0.091,
          0x67533f,
          new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), section.right)
        )
        if (i % 12 === 0) {
          const axis = new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), section.dir)
          props.place('pole', p.x, p.y + 1, p.z, 0.067, 0.39, 0.067, 0x94897b)
          props.place('pole', p.x, p.y + 1.17, p.z, 0.212, 0.08, 0.212, 0x3c3931, axis)
          props.place('pole', p.x, p.y + 1.17, p.z, 0.16, 0.09, 0.16, 0xffaf39, axis)
        }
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
  // At this distance a whole car is less than a pixel wide in the mirror.
  const eye = new T.PerspectiveCamera(100, 1, 0.6, 160)
  // Share the paint reflection's skyline and add the road and car. At
  // 128px we can omit grass, flower beds, small branches and other mirrors.
  eye.layers.set(1)
  eye.layers.enable(2)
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
  const mirrors: { housing: T.Mesh; facing: T.Vector3; range: number }[] = []
  function mount(p: T.Vector3, facing: T.Vector3, range = 100) {
    const housing = new T.Mesh(
      new T.CylinderGeometry(0.73, 0.73, 0.19, 32).rotateX(Math.PI / 2),
      new T.MeshLambertMaterial({ color: 0xff6b1c })
    )
    housing.position.copy(p)
    housing.lookAt(p.clone().add(facing))
    const mirror = new T.Mesh(disc, glass)
    mirror.position.z = 0.1
    housing.add(mirror)
    scene.add(housing)
    mirrors.push({ housing, facing, range })
  }
  for (const [x, z, side] of [
    [102, 388, -1],
    [389, 317, 1],
    [182, 214, -1],
    [138, 595, -1],
    [1310, 453, -1],
    [1106, 531, 1]
  ]) {
    const s = nearby(x, z).s
    const p = frame(s).offset(side * (x === 1310 ? 8.65 : 7.6))
    props.place('pole', p.x, p.y + 1.6, p.z, 0.15, 4, 0.15, 0xff6824)
    p.y += 3.4
    // Bisect the two approaches so the mirror serves either direction.
    const toRoad = (delta: number) =>
      frame(s + delta)
        .p.add(new V(0, 1.35, 0))
        .sub(p)
        .normalize()
    const facing = toRoad(-14).add(toRoad(14)).normalize()
    mount(p, facing)
  }
  // The short lake lane meets the main road at an angle. Aim across the
  // junction, and refresh its small reflection only from the near approach.
  const x = 402.1, z = 758.7
  const y = props.cover.terrain.elevation(x, z)
  props.place('pole', x, y + 1.77, z, 0.125, 3.84, 0.125, 0xd86b2d)
  props.place('pole', x, y + 0.13, z, 0.42, 0.49, 0.42, 0x908679)
  for (const h of [0.72, 0.94, 2.92])
    props.place('pole', x, y + h, z, 0.142, 0.108, 0.142, 0xf5edce)
  mount(new V(x, y + 3.51, z), new V(-0.49, -0.16, -0.86).normalize(), 44)
  const ray = new V()
  const frustum = new T.Frustum()
  const projection = new T.Matrix4()
  const bounds = new T.Sphere(new V(), 0.75)
  const last = new V(Infinity, 0, 0)
  let updated = -Infinity
  return (renderer: T.WebGLRenderer, camera: T.Camera) => {
    // Include the first view of the shrine bend, but don't render mirrors off screen.
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    )
    let nearest = 100 ** 2
    let active
    for (const mirror of mirrors) {
      bounds.center.copy(mirror.housing.position)
      const d = bounds.center.distanceToSquared(camera.position)
      if (ray.subVectors(camera.position, bounds.center).dot(mirror.facing) <= 0) continue
      if (d >= nearest || d > mirror.range ** 2 || !frustum.intersectsSphere(bounds)) continue
      nearest = d
      active = mirror
    }
    if (active) {
      const { housing, facing } = active
      // A tiny reflected image does not need a full second scene pass
      // every frame. Refresh immediately on a seek or a new bend.
      const now = performance.now()
      const travel = last.distanceToSquared(camera.position)
      if (eye.position.equals(housing.position) && (travel < 0.06 || (travel < 36 && now - updated < 75))) return
      last.copy(camera.position)
      updated = now
      eye.position.copy(housing.position)
      eye.lookAt(ray.subVectors(eye.position, camera.position).reflect(facing).add(eye.position))
      const pending = renderer.shadowMap.needsUpdate
      renderer.shadowMap.needsUpdate = false
      renderer.setRenderTarget(target)
      renderer.render(scene, eye)
      renderer.setRenderTarget(null)
      renderer.shadowMap.needsUpdate = pending
    }
  }
}
