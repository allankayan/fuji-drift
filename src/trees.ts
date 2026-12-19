import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { cherryWood } from './materials.ts'
import { Props, V, color, pick, random } from './geometry.ts'
import { cherryRun, cherryStart, field, forest, type Tree } from './planting.ts'
import { frame, ground, inPaddy, length, nearby, river, shore, width } from './map.ts'

const up = new V(0, 1, 0)
function spray(
  props: Props,
  shape: 'sunLeaves' | 'shadeLeaves' | 'sakuraTip' | 'sakuraFan' | 'cedarBough' | 'cedarTip',
  base: T.Vector3,
  angle: number,
  size: number,
  tilt: number,
  droop = 0
) {
  // Clip the reach of low sprays on the downhill side of the road.
  const road = nearby(base.x, base.z)
  if (base.y - 0.48 * size < road.y + 3.8) size = Math.min(size, road.d - 6.85)
  if (size < 0.75) return
  const rotation = new T.Quaternion().setFromEuler(
    new T.Euler(tilt, -angle, 0.11 * Math.sin(angle * 5) - droop, 'YXZ')
  )
  // The cedar boughs occupy nearly square panels. Preserve their fuller
  // profile alongside the long, low maple and blossom sprays.
  const aspect = shape === 'cedarBough' || shape === 'cedarTip' ? 0.81 : 0.49
  props.place(shape, base.x, base.y, base.z, size, size * aspect, size, 0xffffff, rotation)
}

function limb(props: Props, a: T.Vector3, b: T.Vector3, diameter: number, tint: number) {
  const axis = b.clone().sub(a)
  const mid = a.clone().lerp(b, 0.5)
  props.place(
    'limb',
    mid.x,
    mid.y,
    mid.z,
    diameter,
    axis.length() + diameter * 0.26,
    diameter,
    tint,
    new T.Quaternion().setFromUnitVectors(up, axis.normalize())
  )
}

// Continuous tapered wood from the fork to each flowering tip.
function cherryLimb(path: T.Vector3[], radius: number) {
  const curve = new T.CatmullRomCurve3(path)
  const segments = 4 * (path.length - 1)
  const tube = new T.TubeGeometry(curve, segments, 1, 7)
  const { position, normal, uv } = tube.attributes
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    const p = curve.getPointAt(t)
    const r = radius * (0.045 + 0.955 * (1 - t) ** 1.25)
    for (let j = 0; j <= 7; j++) {
      const k = i * 8 + j
      position.setXYZ(k, p.x + r * normal.getX(k), p.y + r * normal.getY(k), p.z + r * normal.getZ(k))
      uv.setXY(k, j / 7, t * 2)
    }
  }
  return tube
}

// Split each main limb again out towards the tips. Keep the centre high
// and break up the denser flower masses with finer sprays on the fringe.
function sakura(props: Props, tree: Tree, stem: T.Vector3, diameter: number) {
  const { angle, h, y } = tree
  const tint = color(0xfff3fd, 0.98 + random() * 0.18)
  const wood: T.BufferGeometry[] = []
  for (let j = 0; j < 5; j++) {
    const a = angle + j * 2.4 + (random() - 0.5) * 0.42
    const dir = new V(Math.cos(a), 0, Math.sin(a))
    const across = new V(-dir.z, 0, dir.x)
    const base = stem.clone().addScaledVector(dir, diameter * 0.07)
    base.y -= diameter * 0.24
    const joint = base.clone().addScaledVector(dir, h * (0.08 + random() * 0.105))
    joint.y += h * (0.075 + 0.08 * random())
    const elbow = joint.clone().addScaledVector(dir, h * (0.12 + 0.085 * random()))
    elbow.addScaledVector(across, h * (0.16 * random() - 0.08))
    elbow.y += h * (0.1 * random() - 0.018)
    const radius = diameter * (0.16 + random() * 0.1)
    for (let k = 0; k < 3; k++) {
      spray(props, 'sakuraFan', joint, a + k * 1.24 - 0.7, h * (0.3 + 0.055 * k), k === 1 ? -0.78 : 0.36)
      spray(props, 'sakuraTip', joint, a + k * 1.8, h * 0.264, 0.86 * Math.sin(a + k), 0.44)
    }
    spray(props, 'sakuraTip', stem, a, h * 0.224, 0.25)
    spray(props, 'sakuraFan', joint, a + 0.34, h * 0.29, 0.83, 0.47)
    spray(props, 'sakuraTip', elbow, a + 1.26, h * 0.245, 0.1, 0.51)
    spray(props, 'sakuraTip', elbow, a - 1.26, h * 0.2, -0.26, 0.38)
    for (const side of [-1, 1]) {
      const tip = elbow.clone().addScaledVector(dir, h * (0.08 + 0.15 * random()))
      tip.addScaledVector(across, side * h * (0.06 + random() * 0.135))
      tip.y += h * (0.12 + 0.1 * random())
      const w = h * (0.24 + random() * 0.145)
      tip.y = Math.max(tip.y, y + 4.4 + w * 0.51)
      const kink = elbow
        .clone()
        .lerp(tip, 0.48)
        .addScaledVector(dir, h * 0.04)
        .addScaledVector(across, side * h * 0.024)
      wood.push(
        side < 0
          ? cherryLimb([base, joint, elbow, kink, tip], radius)
          : cherryLimb([elbow, kink, tip], radius * 0.44)
      )
      spray(props, 'sakuraFan', elbow, a + side * 0.8, h * 0.28, side * 0.95)
      spray(props, 'sakuraFan', kink, a + side * 1.52, h * 0.255, side * 0.51, 0.64)
      spray(props, 'sakuraTip', kink, a + side * 0.15, h * 0.215, -side * 0.62)
      const rotation = new T.Quaternion().setFromEuler(
        new T.Euler(0.6 * random() - 0.3, a, 0.65 * random() - 0.32, 'YXZ')
      )
      props.place('blossom', tip.x, tip.y, tip.z, w, w * 0.68, w, tint, rotation)
      const fringe = elbow.clone().lerp(tip, 0.34)
      spray(props, 'sakuraFan', fringe, a + side * 0.53, h * 0.36, -0.54 * side)
      spray(props, 'sakuraTip', fringe, a - side * 0.35, h * 0.18, 0.62 * side)
      spray(props, 'sakuraFan', tip, a + side * 0.34, h * 0.27, 0.33 * side)
    }
    const crown = joint.clone().addScaledVector(dir, h * 0.09)
    crown.y = y + h * (0.69 + random() * 0.16)
    const midway = joint
      .clone()
      .lerp(crown, 0.45)
      .addScaledVector(across, 0.055 * h)
    wood.push(cherryLimb([joint, midway, crown], radius * 0.54))
    spray(props, 'sakuraFan', midway, a - 1.6, h * 0.36, 0.48)
    props.place('flowers', crown.x, crown.y, crown.z, 0.51 * h, 0.35 * h, 0.51 * h, tint, a)
  }
  const mesh = new T.Mesh(mergeGeometries(wood), cherryWood)
  mesh.castShadow = mesh.receiveShadow = true
  props.details.add(mesh)
}

function grow(props: Props, tree: Tree) {
  const { x, y, z, h, species, angle, detail } = tree
  const cedar = species === 'cedar',
    cherry = species === 'cherry'
  const diameter = h * (cedar ? (detail ? 0.064 : 0.054) : cherry ? 0.095 + 0.02 * random() : 0.068)
  const fork = h * (cedar ? 0.72 : cherry ? 0.275 + random() * 0.055 : 0.46)
  const bark = cherry ? 0xc4c0db : 0xc3cbdf
  props.place(
    cherry ? 'fork' : detail ? 'trunk' : 'distantTrunk',
    x,
    y,
    z,
    diameter,
    fork,
    diameter,
    bark,
    -angle
  )
  const stem = new V(x, y + fork, z)
  // Ferns and small maples beneath the canopy, leaving openings to the lake.
  if (detail && (cedar || cherry)) {
    const height = cherry ? 0.8 : 1.8
    for (let i = 0; i < 5; i++) {
      const a = angle + i * 2.4
      const u = x + diameter * Math.cos(a),
        v = z + diameter * Math.sin(a)
      if (nearby(u, v).d < 8.4) continue
      const base = ground(u, v)
      if (Math.abs(y - base) > 1.5) continue
      props.place('fern', u, base + 0.24, v, 2.8, height * 1.25, 2.6, 0xc0e899, a)
      if (i % 2 === 0) props.place('wildflowers', u, base + 0.33, v, 2.4, height, 2.6, 0xfffce0, a)
      if (!cherry) spray(props, 'sunLeaves', new V(u, base + 0.14, v), a, 3.5, 0.3)
    }
  }
  if (cherry) {
    stem.addScaledVector(new V(Math.cos(angle), 0, Math.sin(angle)), diameter * 1.14)
    return sakura(props, tree, stem, diameter)
  }
  if (detail && !cedar) {
    // The lower limbs extend beyond the crown over the field margins.
    for (let i = 0; i < 3; i++) {
      const a = angle + i * 2.4
      const base = new V(x, y + h * 0.32, z)
      spray(props, 'shadeLeaves', base, a, h * 0.43, 0.56)
      spray(props, 'sunLeaves', base, a + 0.17, h * 0.48, -0.77)
    }
  }
  const tint = color(pick([0xbbecdb, 0x98c9bc, 0xf3ffd9, 0xc6f4ff]), 0.88 + random() * 0.42)
  if (cedar) {
    const w = h * (0.37 + random() * 0.16)
    const crownHeight = h * (0.53 + 0.055 * Math.sin(angle))
    props.place('cedar', x, y + h - crownHeight / 2, z, w, crownHeight, w, tint, angle)
    if (!detail) return
    // The cedar boughs include the whole branch, from bark to sunlit tips.
    // Keep an open stretch of trunk between the undergrowth and the crown.
    for (let j = 0; j < 4; j++) {
      const a = angle + j * 2.4
      const base = new V(x, y + h * (0.245 + 0.072 * j + 0.06 * random()), z)
      const reach = w * (0.48 + 0.22 * random())
      spray(props, 'cedarBough', base, a, reach, 0.35 + 0.21 * Math.sin(a), 0.29)
      spray(props, 'cedarTip', base, a + 0.6, reach * 0.94, -0.68, 0.38)
      base.y += h * 0.04
      spray(props, 'cedarTip', base, a + 2.99, reach * 0.81, -0.35, 0.24)
    }
    return
  }
  const count = detail ? 5 : 3
  for (let j = 0; j < count; j++) {
    const a = angle + j * 2.4
    const top = j === count - 1
    const reach = top ? 0 : h * (0.21 + random() * 0.12)
    const tip = new V(
      stem.x + reach * Math.cos(a),
      y + h * (top ? 0.84 : 0.57 + random() * 0.2),
      stem.z + reach * Math.sin(a)
    )
    if (detail) limb(props, stem, tip, diameter * 0.54, bark)
    const w = h * (0.57 + random() * 0.21)
    props.place('maple', tip.x, tip.y, tip.z, w, w * 0.73, w, tint, a)
    if (detail) spray(props, 'sunLeaves', tip, a, w * 0.73, -0.45)
  }
}

const farm = nearby(1212, 491).s
const fieldStart = farm - 16
const fieldEnd = farm + 118

function sunflowerFields(props: Props) {
  const distant = ['sunflowerFront', 'sunflowerRight', 'sunflowerLeft', 'sunflowerProfile'] as const
  function plantAt(x: number, z: number, h: number, yaw: number, detailed: boolean) {
    if (inPaddy(x, z) || props.planting.occupied(x, z)) return
    const y = ground(x, z) + h * 0.46
    const tint = color(0xfffceb, 0.81 + random() * 0.34)
    if (detailed) {
      const shape = random() < 0.63 ? 'sunflowerTall' : 'sunflowerTilted'
      const w = h * (0.9 + random() * 0.22)
      props.place(shape, x, y, z, w, h, w, tint, yaw)
    } else {
      const shape = distant[Math.floor(random() * distant.length)]
      props.place(shape, x, y, z, h * 0.55, h, h * 0.55, tint, yaw)
    }
  }

  // Follow the inside shoulder around Farm Bends.
  for (let s = fieldStart; s < fieldEnd; s += 0.97) {
    const i = s - farm
    const { offset, right } = frame(s + random() * 0.32)
    const facing = Math.atan2(right.x, right.z)
    for (let j = 0; j < 17; j++) {
      const { x, z } = offset(-7.65 - j - random() * 0.48)
      if (j > 3 && nearby(x, z).d < 11) continue
      const h = 2.12 + random() * 0.8 + 0.22 * Math.sin(i * 0.22)
      plantAt(x, z, h, facing - 0.74 + (random() - 0.5) * 1.7, j < 12)
    }
    for (const side of [-1, 1]) {
      if (random() < (side < 0 ? 0.22 : 0.55)) continue
      const { x, z } = offset(side * (6.97 + random() * 0.58))
      const h = 0.71 + 0.62 * random()
      props.place('daisies', x, ground(x, z) + h * 0.42, z, h * 2.55, h, h * 2.55, 0xffffff, i)
    }
  }

  // Each plant has its own ground contact, even on the steepest terraces.
  // Reserve the detailed meshes for the plots within reach of the road.
  for (let u = 716; u < 1406; u += 1.04)
    for (let v = 220; v < 760; v += 1.02) {
      const x = u + random() * 0.65
      const z = v + random() * 0.65
      if (field(x, z) !== 0xffc526) continue
      const road = nearby(x, z)
      if (road.d < 11) continue
      let yaw = random() * Math.PI * 2
      if (road.d < 40) {
        const { p, dir, right } = frame(road.s)
        const side = (x - p.x) * right.x + (z - p.z) * right.z
        if (side < 0 && road.d < 24 && road.s >= fieldStart && road.s < fieldEnd) continue
        yaw = Math.atan2(p.x - x - dir.x * 14, p.z - z - dir.z * 14) + (random() - 0.5) * 1.95
      }
      plantAt(x, z, 2.08 + random() * 0.83, yaw, road.d < 24)
    }
}

export function plant(props: Props) {
  for (const tree of forest(props.planting)) grow(props, tree)
  sunflowerFields(props)
  // Fill the shaded paths and shoreline gardens without closing the lanes.
  for (const [x, z, r] of [
    [322, 552, 22],
    [382, 525, 28],
    [411, 556, 19],
    [416, 535, 13],
    [464, 167, 11],
    [358, 828, 13],
    [320, 851, 17],
    [453, 902, 8],
    [470, 904, 7],
    [548, 791, 24],
    [280, 678, 19],
    [1041, 793, 22],
    [884, 812, 24],
    [708, 743, 20]
  ])
    for (let i = 0; i < 75; i++) {
      const u = x + (random() - 0.5) * r * 2,
        v = z + (random() - 0.5) * r
      if (nearby(u, v).d < 7 || (z > 890 && Math.abs(u - 460) < 5)) continue
      if (z < 600 && Math.abs(v - (540 + 0.13 * (u - 379))) < 4) continue
      props.place(
        pick(['fern', 'meadow', 'branch'] as const),
        u,
        ground(u, v) + 0.48,
        v,
        3,
        1 + random() * 2,
        3,
        0xe4f6b2,
        i
      )
    }
  for (let x = 306; x < 426; x += 1.25)
    for (const side of [-1, 1]) {
      const z = 530 + (x - 306) * 0.135 + side * (4.7 + random() * 3)
      props.place(
        pick(['fern', 'meadow', 'wildflowers'] as const),
        x,
        ground(x, z) + 0.42,
        z,
        2.8,
        1.8,
        2.8,
        0xf5ffd9,
        x
      )
      if (x % 10 === 6) props.place('boulder', x, ground(x, z), z, 3.2, 2.4, 3, 0xb5c990, x)
    }
  for (let s = 0; s < length; s += 0.55) {
    const { offset } = frame(s)
    for (const side of [-1, 1]) {
      const p = offset(side * (6.6 + random() ** 2 * 6))
      if (inPaddy(p.x, p.z) || Math.abs(p.x - river(p.z)) < width(p.z) + 24) continue
      const y = ground(p.x, p.z)
      const h = 0.46 + random() ** 2 * 1.18
      props.place(
        'meadow',
        p.x,
        y + h * 0.35,
        p.z,
        2.4,
        h,
        2.4,
        pick([0xfaffdf, 0xbede8a, 0xeafeca, 0x9eca84]),
        s
      )
      if (random() < 0.085) {
        const shrub = pick(['fern', 'branch', 'wildflowers'] as const)
        // The farm verges already have their own white daisies.
        if (s >= fieldStart && s < fieldEnd) continue
        props.place(shrub, p.x, y + 0.38, p.z, 2.4, 1.9, 2, 0xb8dc85, s)
      }
    }
  }
  // Continue the forest onto the coarse foothills that frame portrait maps.
  for (let i = 0; i < 4600; i++) {
    const x = i % 2 ? -235 - random() * 390 : 1685 + random() * 390
    const z = -200 + random() * 1030
    if (shore(x) - z < 12) continue
    const r = 17 + random() * 17
    props.place('branch', x, ground(x, z) + r * 0.35, z, r, r, r, 0xa2c8a9, i)
  }
}

// Petals collect along the edge of the gravel, thinning towards the wheel tracks.
// Keep them separate from the falling petals so only moving instances need updates.
export function petals(scene: T.Scene) {
  const outline = new T.Shape()
  outline.moveTo(-1, 0)
  outline.bezierCurveTo(0.1, 1.45, 1.4, 0.76, 0.78, 0)
  outline.bezierCurveTo(1.4, -0.76, 0.1, -1.45, -1, 0)
  const mesh = new T.InstancedMesh(
    new T.ShapeGeometry(outline, 5),
    new T.MeshBasicMaterial({ color: 0xffd9e3, side: T.DoubleSide }),
    460
  )
  const center = frame(cherryStart + cherryRun / 2).p
  const drops = Array.from({ length: mesh.count }, () => {
    const p = frame(cherryStart + random() * cherryRun).offset(-4 - random() * 13)
    return { p, phase: random() * 10, rate: 0.54 + random() * 0.59 }
  })
  const petal = new T.Object3D()
  const fallen = new T.InstancedMesh(mesh.geometry, mesh.material, 4200)
  for (let i = 0; i < fallen.count; i++) {
    const { offset } = frame(cherryStart + random() * cherryRun)
    petal.position.copy(offset(-6 + random() ** 3 * 4.5))
    petal.position.y += 0.028
    const size = 0.024 + random() * 0.046
    petal.scale.set(size, size * 0.7, 1)
    petal.rotation.set(-Math.PI / 2, 0, random() * Math.PI)
    petal.updateMatrix()
    fallen.setMatrixAt(i, petal.matrix)
    fallen.setColorAt(i, color(pick([0xffadd3, 0xffe6f4, 0xffffff])))
  }
  scene.add(fallen)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.boundingSphere = new T.Sphere(center, 150)
  scene.add(mesh)
  return (time: number, eye: T.Vector3) => {
    mesh.visible = eye.distanceToSquared(center) < 400 ** 2
    if (!mesh.visible) return
    drops.forEach(({ p, phase, rate }, i) => {
      const fall = (phase + time * rate) % 10
      const t = time * 2.7 + phase
      petal.position.set(p.x + Math.sin(t), p.y + 9.4 - fall, p.z - fall * 0.86 + 0.48 * Math.cos(t))
      // Avoid covering the driver's view when a petal drifts past the lens.
      const size = 0.039 * T.MathUtils.smoothstep(petal.position.distanceTo(eye), 0.4, 3.5)
      petal.scale.set(size, size * 0.77, 1)
      petal.rotation.set(t, t * rate, phase)
      petal.updateMatrix()
      mesh.setMatrixAt(i, petal.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
}
