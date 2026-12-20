import { orchards } from './orchard.ts'
import {treeShade} from './homesteads.ts'
import { yardTrees } from './gardens.ts'
import { castShade } from './light.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { cherryWood } from './materials.ts'
import { Props, V, color, pick, random } from './geometry.ts'
import { cherryRun, cherryStart, field, forest, meadows, type Tree } from './planting.ts'
import { frame, ground, millEdge, inPaddy, length, nearby, river, shopEdge, shore, shrine, shrinePoint, roadProfile, width } from './map.ts'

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
  const shrineCherry = Math.hypot(tree.x - shrine.x, tree.z - shrine.z) < 26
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
      const w = h * (0.24 + random() * 0.145) * (shrineCherry ? .72 : 1)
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
      if ((tree.x > 155 && tree.x < 605 && tree.z > 618) || shrineCherry) {
        // Reset each petal inside its own flower cluster. The shader
        // advances the fall so the instance buffer remains static.
        for(let i=0;i<8;i++){
          const phase=i*2.399+tip.x
          const x=tip.x+w*.36*Math.sin(phase)
          const z=tip.z+w*.32*Math.cos(phase)
          const low=props.cover.terrain.elevation(x,z)+.06
          const drop=tip.y-low
          if(drop<2)continue
          const size=.037+.032*Math.sin(phase*7)**2
          props.place('loosePetal',x,low+drop*.5,z,size,drop,size,i%3?0xffd5de:0xfff1dd)
        }
      }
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
    const spread = shrineCherry ? .32 : .51
    props.place('flowers', crown.x, crown.y, crown.z, spread * h, (shrineCherry ? .22 : .35) * h, spread * h, tint, a)
  }
  const mesh = new T.Mesh(mergeGeometries(wood), cherryWood)
  mesh.castShadow = mesh.receiveShadow = true
  props.details.add(mesh)
}

// Lateral spurs below the live cedar crown. The thin dead wood between
// the trunk and the last needles is visible in silhouette against the lake.
function spurs(props: Props, tree: Tree, diameter: number) {
  const { x, y, z, h, angle } = tree
  const road = nearby(x, z)
  for (let i = 0; i < 8; i++) {
    const a = angle + i * 2.39
    const base = new V(x, y + h * (0.14 + 0.034 * i + 0.024 * Math.cos(a)), z)
    if (base.y < road.y + 4 && road.d < 12) continue
    const span = h * (0.025 + 0.055 * Math.sin(a * 3.1) ** 2)
    const axis = new V(Math.cos(a), 0.25 * Math.sin(a * 7) - 0.14, Math.sin(a))
    const tip = base.clone().addScaledVector(axis, span)
    const mid = base.lerp(tip, 0.5)
    const radius = diameter * (0.055 + 0.056 * Math.cos(a * 4.12) ** 2)
    props.place(
      'snag',
      mid.x,
      mid.y,
      mid.z,
      radius,
      span * axis.length(),
      radius,
      0x948170,
      new T.Quaternion().setFromUnitVectors(up, axis.normalize())
    )
    if (i % 3 === 0 && span > 1.3) spray(props, 'cedarBough', mid, a, span * 1.17, 0.54 * Math.sin(a), 0.21)
  }
}

// The kerbs catch petals blown off the roadside cherries. Keep them in
// small irregular drifts, with just a few carried into the wheel tracks.
// This stream is independent of both tree growth and airborne petals.
function sakuraDrift(props: Props, x: number, z: number) {
  // Petals from the uphill cherry collect at the mouth of the path.
  if (Math.hypot(x - shrine.x, z - shrine.z) < 26) [x, z] = shrinePoint(0, 34)
  else if (x<180 || x>596 || z<665) return
  const road = nearby(x,z)
  if (road.d>24) return
  const {p,right} = frame(road.s)
  const side=Math.sign((x-p.x)*right.x+(z-p.z)*right.z)
  let seed=Math.floor(x*31627+z*5077)
  const next=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const tones=[0xffe6e9,0xfed2d3,0xfff2e7,0xe39fa8,0xc9907c]
  for(let i=0;i<32;i++){
    const along=road.s+(next()+next()-1)*21
    const width=next()**3*1.14
    for(let j=0;j<20;j++){
      const s=along+(next()-.5)*3.1
      const u=side*(5.72-.11*Math.sin(s*1.1)-next()**2*(.49+width)-(j===0?next()*3.4:0))
      const q=frame(s).offset(u)
      const size=.025+.048*next()
      props.place('fallenPetal',q.x,q.y+roadProfile(s,u)+.012+.006*next(),q.z,size,1,size*.72,
        tones[Math.floor(next()*tones.length)],next()*6.28)
    }
  }
}

function grow(props: Props, tree: Tree) {
  const { x, y, z, h, species, angle, detail } = tree
  const cedar = species === 'cedar',
    cherry = species === 'cherry'
  treeShade(x,z,h,cedar)
  castShade(x, z, h * 0.63, 0.46)
  castShade(x, z, h * 0.145, 0.84)
  const diameter = h * (cedar ? (detail ? 0.044 : 0.046) : cherry ? 0.095 + 0.02 * random() : 0.068)
  const fork = h * (cedar ? 0.72 : cherry ? 0.275 + random() * 0.055 : 0.46)
  const bark = cherry ? 0xdfd5c6 : 0xe7e2da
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
      props.place('fern', u, base + 0.24, v, 2.8, height * 1.25, 2.6, 0xe0f3aa, a)
      if (i % 2 === 0) props.place('wildflowers', u, base + 0.33, v, 2.4, height, 2.6, 0xfffce0, a)
      if (!cherry) spray(props, 'sunLeaves', new V(u, base + 0.14, v), a, 3.5, 0.3)
    }
  }
  if (cherry) {
    sakuraDrift(props,x,z)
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
  const tint = color(pick([0xe0eadc, 0xc4ced3, 0xfffce5, 0xe9f1ff]), 0.88 + random() * 0.42)
  if (cedar) {
    const w = h * (0.33 + random() * 0.23)
    const crownHeight = h * (0.59 + 0.14 * Math.sin(angle))
    props.place('cedar', x, y + h - crownHeight / 2, z, w, crownHeight, w, tint, angle)
    if (!detail) return
    spurs(props, tree, diameter)
    // Low leafy shoots at the edge of the opening catch the sun below
    // the cedar crowns. Keep the vehicle corridor free of their tips.
    if (x > 855 && x < 930 && z < 166 && millEdge(x, z) < 10) {
      for (let i = 0; i < 7; i++) {
        const a = i * 2.39 + angle
        const base = new V(x, y + 3.4 + 0.84 * i, z)
        spray(props, i % 3 ? 'sunLeaves' : 'shadeLeaves', base, a, 3.8 + 0.87 * Math.sin(i * 7), 0.39 * Math.cos(a))
      }
    }
    // The cedar boughs include the whole branch, from bark to sunlit tips.
    // Keep an open stretch of trunk between the undergrowth and the crown.
    for (let j = 0; j < 4; j++) {
      const a = angle + j * 2.4
      const base = new V(x, y + h * (0.33 + 0.064 * j + 0.082 * random()), z)
      const reach = w * (0.48 + 0.22 * random())
      spray(props, 'cedarBough', base, a, reach, 0.35 + 0.21 * Math.sin(a), 0.29)
      spray(props, 'cedarTip', base, a + 0.6, reach * 0.72, -0.68, 0.38)
      base.y += h * 0.04
      spray(props, 'cedarTip', base, a + 2.99, reach * 0.63, -0.35, 0.24)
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
  meadows(props.planting, (x, z, kind, height) => props.cover.add(x, z, kind, height))
  for (const tree of forest(props.planting)) grow(props, tree)
  sunflowerFields(props)
  // Fill the shaded paths and shoreline gardens without closing the lanes.
  for (const [x, z, r] of [
    [145, 169, 14],
    [133, 190, 16],
    [476, 168, 9],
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
      if (z < 600 && props.planting.occupied(u, v)) continue
      const shrub = pick(['fern', 'meadow', 'branch'] as const)
      const height = 1 + random() * 2
      if (z >= 600 && x < 605 && props.planting.occupied(u, v)) continue
      props.place(shrub, u, ground(u, v) + 0.48, v, 3, height, 3, 0xe4f6b2, i)
    }
  for (let d = -18; d < 25; d += 1.25)
    for (const side of [-1, 1]) {
      const [x, z] = shrinePoint(side * (6.7 + random() * 3), d)
      if (props.planting.occupied(x, z) || nearby(x, z).d < 8) continue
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
      if ((d + 18) % 10 === 0) props.place('boulder', x, ground(x, z), z, 3.2, 2.4, 3, 0xb5c990, x)
    }
  // Larger plants sit behind the low flowering fringe.
  for (let s = 0; s < length; s += 1.8) {
    if (s >= fieldStart && s < fieldEnd) continue
    const { offset } = frame(s)
    for (const side of [-1, 1]) {
      if (random() > 0.32) continue
      const { x, z } = offset(side * (8.5 + random() * 5))
      if (inPaddy(x, z) || Math.abs(x - river(z)) < width(z) + 24) continue
      if (x < 205 && z < 225 && props.planting.occupied(x, z)) continue
      const shrub = pick(['fern', 'branch', 'wildflowers'] as const)
      if (millEdge(x, z) < 1 || shopEdge(x, z) < 6 || (x < 605 && z > 600 && props.planting.occupied(x, z))) continue
      props.place(shrub, x, ground(x, z) + 0.38, z, 2.4, 1.9, 2, 0xb8dc85, s)
    }
  }
  // Colonies of ferns follow the damp cuts. Boulders interrupt the
  // steep grassy faces and provide a dark, irregular edge below the fronds.
  for (let i = 0; i < 6500; i++) {
    const x = 68 + random() * 355,
      z = 135 + random() * 375
    const road = nearby(x, z)
    if (road.d < 8 || road.d > 32 || props.planting.occupied(x, z)) continue
    const y = ground(x, z, road)
    if (y - road.y < 1.2) continue
    const r = 0.55 + random() ** 2 * 2.15
    if (i % 3 === 0) props.place('boulder', x, y - 0.35, z, r * 1.85, r * 1.34, r * 1.53, 0xabaa86, i)
    else props.place('fern', x, y + 0.28, z, r * 1.72, r * 1.15, r * 1.75, 0xd1e4af, i)
  }
  // A ragged mix of pioneers and scrub at the little sawmill and
  // above the flooded terraces, between the fields and the woods.
  for (const [cx, cz, w, d] of [
    [946, 85, 96, 23],
    [1003, 438, 5, 45],
    [1043, 391, 40, 6],
    [856, 645, 86, 7]
  ]) {
    for (let i = 0; i < 170; i++) {
      const x = cx + w * (2 * random() - 1),
        z = cz + d * (2 * random() - 1)
      if (nearby(x, z).d < 16 || props.planting.occupied(x, z) || inPaddy(x, z)) continue
      const y = ground(x, z),
        h = (i % 7 === 0 ? 8 : 2) + 4 * random()
      props.place('branch', x, y + 0.32 * h, z, h * 1.35, h, h * 1.35, 0x939674, i)
      castShade(x, z, h * 0.75, 0.6)
    }
  }
  // Light through a roadside maple falls across the start line.
  grow(props, { x: 459, z: 765, y: ground(459, 765), h: 13.6, angle: 1.75, detail: true, species: 'maple' })
  // Continue the forest onto the coarse foothills that frame portrait maps.
  for (let i = 0; i < 4600; i++) {
    const x = i % 2 ? -235 - random() * 390 : 1685 + random() * 390
    const z = -200 + random() * 1030
    if (shore(x) - z < 12) continue
    const r = 17 + random() * 17
    props.place('branch', x, ground(x, z) + r * 0.35, z, r, r, r, 0xa2c8a9, i)
  }
  // Overhanging boughs break up the straight run between the gates.
  // Place after the forest to preserve its random sequence.
  for (const [x, z, h] of [[230, 714, 16], [286, 697, 14], [361, 749, 16], [501, 771, 18]]) {
    if (props.planting.occupied(x, z)) continue
    grow(props, { x, z, y: ground(x, z), h, angle: -1.32, detail: true, species: 'cherry' })
    props.planting.reserve(x, z, 6)
  }
  // Grow the yard trees after the forest so the roadside planting elsewhere
  // keeps its seed. Reserve a gap at the lanes, poles and existing trunks.
  for (const [x, z, h] of yardTrees) {
    if (props.planting.occupied(x, z)) continue
    const y = ground(x, z)
    const road = nearby(x, z)
    if (road.d < 7 + 0.75 * h && y + 0.27 * h < road.y + 4) continue
    grow(props, { x, z, y, h, angle: x * 1.83, detail: road.d < 52, species: 'maple' })
    props.planting.reserve(x, z, 3.5)
  }
  orchards(props)
  // Low spring canopy frames the boat landing between the two workshops.
  const x = 461.3, z = 890.7
  if (!props.planting.occupied(x,z))
    grow(props, {x,z,y:ground(x,z),h:13.9,angle:2.91,detail:true,species:'cherry'})

  // Keep the middle of the lookout open, with low maple branches
  // reaching in from either end of the rail and cedars down the slope.
  for (const [u, v, h, angle] of [
    [452.58, 167.6, 15.8, 2.95],
    [467.45, 167.7, 16.9, 2.6],
    [449.4, 169.1, 11.6, 2.4],
    [474, 159.5, 13, -0.1]
  ]) {
    const y = props.cover.terrain.elevation(u, v)
    grow(props, { x: u, y, z: v, h, angle, detail: true, species: 'maple' })
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4 + angle
      const base = new V(u, y + 5.3 + 0.28 * i, v)
      spray(props, i % 2 ? 'sunLeaves' : 'shadeLeaves', base, a, 3.9 + 0.56 * Math.sin(i), 0.39 * Math.cos(a))
    }
  }
  for (const [x, z, h] of [[472, 178, 11], [475, 184, 15], [481, 188, 19], [485, 191, 22], [447, 179, 10], [448, 185, 13]]) {
    grow(props, { x, z, y: ground(x, z), h, angle: x, detail: true, species: 'cedar' })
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
    const s = cherryStart + random() * cherryRun
    const x = -5.8 + random() ** 3 * 4.3
    petal.position.copy(frame(s).offset(x))
    petal.position.y += roadProfile(s, x) + 0.028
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
    fallen.visible = mesh.visible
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
