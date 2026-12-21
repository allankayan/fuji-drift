import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { chevron, signFinish } from './chevrons.ts'
import { Grid, Props, V, color } from './geometry.ts'
import { guardrail, railFittings, railReflection } from './materials.ts'
import { chevronPosts, frame, rails } from './map.ts'
import { cullByBox, splitRibbon } from './visibility.ts'

// Inward offset from the stake, height above its centre and cavity shade.
// Roll both hems back under the sheet. Unwrap by developed length so
// the zinc grain keeps its scale around the shoulders of each corrugation.
const lower = [
  [0.101, -0.192, 0.43],
  [0.083, -0.193, 0.54],
  [0.077, -0.198, 0.61],
  [0.077, -0.204, 0.66],
  [0.083, -0.208, 0.77],
  [0.106, -0.208, 0.86],
  [0.117, -0.205, 0.93],
  [0.178, -0.167, 0.98],
  [0.188, -0.157, 1],
  [0.191, -0.147, 1],
  [0.191, -0.116, 1],
  [0.188, -0.106, 0.98],
  [0.181, -0.098, 0.91],
  [0.121, -0.046, 0.76],
  [0.111, -0.033, 0.67],
  [0.108, -0.023, 0.63]
]
const folds = [
  ...lower,
  ...lower
    .slice()
    .reverse()
    .map(([z, y, ao]) => [z, -y, ao])
]
let length = 0
const profile = folds.map(([z, y, ao], i) => {
  if (i) length += Math.hypot(z - folds[i - 1][0], y - folds[i - 1][1])
  return { z, y, ao, distance: length }
})

function turned(rings: number[][], segments = 16, capRadius = 0) {
  const part = new T.LatheGeometry(
    rings.map(([r, y]) => new T.Vector2(r, y)),
    segments
  )
  const { position, uv } = part.attributes
  const colors = []
  for (let i = 0; i < position.count; i++) {
    const [radius, y, tint, shade = 1] = rings[i % rings.length]
    colors.push(...color(tint, shade).toArray())
    // Mirror two half wraps to keep the coating continuous at the seam.
    // Carry the film over the crimp and across the top of the cap.
    const arc = Math.abs(uv.getX(i) - 0.5) * 2 * Math.PI * radius
    const cap = Math.max(0, capRadius - radius)
    uv.setXY(i, 0.09 + 0.54 * arc, 0.55 + (y + cap) * 1.53 + 0.16 * position.getZ(i))
  }
  part.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return part
}

const paint = 0xfffefa,
  oxide = 0x84472b,
  zinc = 0xc9c6bb,
  rubber = 0x393631
// The buried section allows for the falling ground on the outside of bends.
const stake = turned(
  [
    [0.081, -1.7, oxide, 0.33],
    [0.081, -0.76, 0xb29876, 0.51],
    [0.081, -0.54, paint, 0.76],
    [0.081, -0.36, paint, 0.96],
    [0.081, -0.23, paint, 0.68],
    [0.081, 0.13, paint, 0.48],
    [0.081, 0.136, oxide],
    [0.087, 0.139, zinc],
    [0.089, 0.143, paint],
    [0.089, 0.159, paint],
    [0.086, 0.164, paint],
    [0.078, 0.167, paint],
    [0, 0.17, paint]
  ],
  20,
  0.081
)

function splice() {
  const parts: T.BufferGeometry[] = []
  // Double row of carriage bolts with a rusted washer and a shallow crown.
  const bolt = turned(
    [
      [0.029, -0.006, oxide, 0.45],
      [0.029, 0.001, oxide],
      [0.026, 0.003, 0x775240],
      [0.023, 0.003, 0x463c33],
      [0.022, 0.006, 0x89857a],
      [0.019, 0.011, zinc],
      [0.012, 0.014, zinc],
      [0, 0.015, zinc]
    ],
    12
  ).rotateX(Math.PI / 2)
  const nut = turned(
    [
      [0.022, -0.005, oxide],
      [0.022, 0.004, 0x67503c],
      [0.018, 0.005, zinc],
      [0.018, 0.019, zinc],
      [0.015, 0.021, zinc],
      [0.01, 0.021, oxide],
      [0.01, 0.027, 0x866c59],
      [0, 0.027, zinc]
    ],
    6
  ).rotateX(-Math.PI / 2)
  for (const x of [-0.074, 0.074]) {
    for (const y of [-0.132, 0, 0.132]) {
      const z = y ? 0.191 : 0.108
      parts.push(bolt.clone().translate(x, y, z), nut.clone().translate(x, y, z - 0.004))
    }
  }
  // Saddle against the back of the central valley and a through-bolt in the post.
  const block = new T.BoxGeometry(0.196, 0.054, 0.05).translate(0, 0, 0.079)
  const colors = []
  for (let i = 0; i < block.attributes.position.count; i++) colors.push(...color(0x67594b).toArray())
  block.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  parts.push(block, nut.clone().translate(0, 0, -0.08))
  const assembly = mergeGeometries(parts)
  const { position, uv } = assembly.attributes
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) * 1.6, position.getY(i) * 1.74)
  return assembly
}

function reflector() {
  const parts: T.BufferGeometry[] = [
    turned([
      [0.041, 0.165, oxide],
      [0.041, 0.177, zinc],
      [0.03, 0.183, paint],
      [0.025, 0.19, paint],
      [0.025, 0.315, paint],
      [0.031, 0.32, zinc],
      [0.031, 0.345, rubber]
    ]),
    turned(
      [
        [0.084, -0.033, rubber],
        [0.093, -0.025, rubber],
        [0.094, -0.004, rubber],
        [0.092, 0, 0x151514],
        [0.094, 0.004, rubber],
        [0.093, 0.025, rubber],
        [0.084, 0.033, rubber]
      ],
      32
    )
      .rotateZ(Math.PI / 2)
      .translate(0, 0.41, 0)
  ]
  for (const side of [-1, 1]) {
    const rim = turned(
      [
        [0.093, 0.025, rubber],
        [0.091, 0.033, rubber],
        [0.087, 0.035, zinc],
        [0.083, 0.036, zinc],
        [0.079, 0.035, rubber],
        [0.077, 0.032, rubber]
      ],
      32
    )
    const lens = turned(
      [
        [0.078, 0.031, 0xff950b],
        [0.076, 0.036, 0xff9207],
        [0.07, 0.037, 0xff9609],
        [0, 0.04, 0xff8a04]
      ],
      32
    )
    const { uv, position } = lens.attributes
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + position.getX(i) / 0.156, 0.5 + position.getZ(i) / 0.156)
    for (const part of [rim, lens]) parts.push(part.rotateZ((side * Math.PI) / 2).translate(0, 0.41, 0))
  }
  return mergeGeometries(parts)
}
const bolts = splice(),
  marker = reflector()
// Set the sign pole behind the splice and turn the arrow tip towards the road.
const signMount = new T.Matrix4().makeRotationY(-Math.PI / 2).setPosition(0, 0, -0.54)

export { marker as roadReflector }

function instances(geometry: T.BufferGeometry, matrices: T.Matrix4[], material: T.Material) {
  const mesh = new T.InstancedMesh(geometry, material, matrices.length)
  matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
  mesh.computeBoundingBox()
  cullByBox(mesh, mesh.boundingBox!)
  mesh.receiveShadow = true
  return mesh
}

export function railings(scene: T.Scene, props: Props) {
  for (const section of rails) {
    const { start, run, side, offset } = section
    const sheet = new Grid(profile.length)
    const hardware: number[] = []
    const posts: T.Matrix4[] = [],
      joints: T.Matrix4[] = [],
      mounts: T.Matrix4[] = []
    const centre = (s: number) => 0.75 + 0.012 * Math.sin(s * 0.68) + 0.019 * Math.sin(s * 0.18)
    // Space the supports over the whole run, avoiding a short final bay.
    const count = Math.round(run / 4)
    const signs = chevronPosts(section, count)
    const span = run / count
    // Reset the UV origin only behind an overlap. Keep the final fraction
    // of each sheet at the same texel density as its full length.
    let phase = start % 2,
      repeat = 0.47
    for (let i = 0; i <= count; i++) {
      const s = (i * run) / count
      const f = frame(start + s)
      const inward = f.right.clone().multiplyScalar(-side)
      const along = new V(inward.z, 0, -inward.x)
      const base = f.offset(side * offset)
      base.y += centre(s)
      const yaw = Math.atan2(inward.x, inward.z)
      const upright = new T.Matrix4().makeRotationY(yaw).setPosition(base)
      posts.push(new T.Matrix4().makeRotationY(yaw + Math.sin(s * 72) * 2).setPosition(base))
      if (i % 3 === 0) mounts.push(signs.has(i) ? upright.clone().multiply(signMount) : upright)
      props.contact(base.x, base.z, 0.32, 0.32, 0, 0.72)
      // The posts stay vertical while the splice follows the road grade.
      const tangent = frame(start + s + 0.15)
        .offset(side * offset)
        .sub(frame(start + s - 0.15).offset(side * offset))
      const grade = tangent.y / tangent.dot(along)
      const joint = upright.clone()
      joint.elements[1] = grade
      joints.push(joint)

      function row(p: T.Vector3, normal: T.Vector3, x: number, step = 0, shade = 1, flatten = 0) {
        const u = phase + x * repeat
        const jointDistance = Math.min(Math.abs(x), Math.abs(span - x))
        for (const { z, y, ao, distance } of profile) {
          const depth = T.MathUtils.lerp(z, 0.156, flatten) + step
          const v = 0.045 + (0.91 * distance) / length + 0.043 * Math.sin(5.17 * u + 7.3 * y)
          hardware.push(jointDistance, y)
          sheet.add(
            p.x + normal.x * depth,
            p.y + y,
            p.z + normal.z * depth,
            color(0xfafcff, shade * T.MathUtils.lerp(ao, 0.98, flatten)),
            u,
            v
          )
        }
      }

      // Each end runs past the last fasteners and curls behind the post.
      // Press the ribs flat around the bend and roll the free edge inward.
      function terminal(sign: number) {
        const axis = along.clone().multiplyScalar(-side * sign)
        for (let j = 0; j <= 22; j++) {
          const k = sign === 1 ? j : 22 - j
          const angle = (Math.min(20, k) * Math.PI) / 20
          const normal = inward.clone().multiplyScalar(Math.cos(angle)).addScaledVector(axis, Math.sin(angle))
          const p = base.clone().addScaledVector(axis, k > 20 ? 0.085 : 0.23)
          p.y += 0.23 * grade * (-side * sign)
          row(
            p,
            normal,
            sign * (0.23 + 0.025 * k),
            k === 22 ? -0.009 : 0,
            k === 22 ? 0.58 : 1,
            0.89 * T.MathUtils.smoothstep(k, 0, 7)
          )
        }
      }
      if (!i) terminal(-1)
      // Register the splice seam and bolt seats in the same local plane.
      function seat(x: number, step = 0, shade = 1) {
        const p = base.clone().addScaledVector(along, -side * x)
        p.y -= side * x * grade
        row(p, inward, x, step, shade)
      }
      seat(-0.14)
      seat(0)
      seat(0.136)
      if (i === count) {
        terminal(1)
        break
      }
      seat(0.14, -0.007, 0.5)
      sheet.startStrip()
      phase = Math.sin(i * 17.53 + start) * 3
      repeat = 0.43 + 0.092 * Math.sin(i * 1.78 + start)
      seat(0.14, -0.007, 0.49)
      seat(0.167, -0.007)
      // Retain the full profile and splice detail, with sub-metre
      // sampling along the continuous steel between posts.
      for (let j = 1; j < 5; j++) {
        const t = (span * j) / 5
        const part = frame(start + s + t)
        const p = part.offset(side * offset)
        p.y += centre(s + t)
        const dent = (0.014 * Math.sin(s * 13) - 0.006) * Math.sin((t * Math.PI) / span) ** 2
        row(p, part.right.multiplyScalar(-side), t, dent)
      }
      phase += span * repeat
    }
    const rail = sheet.mesh(scene, guardrail)
    rail.geometry.setAttribute('joint', new T.Float32BufferAttribute(hardware, 2))
    rail.castShadow = true
    for (const part of splitRibbon(rail, sheet.columns, 128)) {
      const copy = new T.Mesh(part.geometry, railReflection)
      copy.layers.set(1)
      cullByBox(copy, part.geometry.boundingBox!)
      scene.add(copy)
    }
    for (let k = 0; k < posts.length; k += 12) {
      const batch = posts.slice(k, k + 12)
      const supports = instances(stake, batch, guardrail)
      supports.castShadow = true
      scene.add(supports)
      const markers: T.Matrix4[] = [],
        boards: T.Matrix4[] = []
      for (let i = k; i < k + batch.length; i += 3) {
        const group = signs.has(i) ? boards : markers
        group.push(mounts[i / 3])
      }
      if (markers.length) {
        const reflectors = instances(marker, markers, railFittings)
        reflectors.castShadow = true
        scene.add(reflectors)
      }
      if (boards.length) {
        const panels = instances(chevron, boards, signFinish)
        panels.castShadow = true
        panels.layers.enable(1)
        scene.add(panels)
      }
      const reflectedPosts = instances(stake, batch, railReflection)
      reflectedPosts.layers.set(1)
      scene.add(reflectedPosts)
      const mesh = instances(bolts, joints.slice(k, k + 12), railFittings)
      props.local.add({ mesh, bounds: mesh.boundingBox!, reach: 55 })
    }
  }
}
