import * as T from 'three'
import { Props, V } from './geometry.ts'
import { castShade } from './light.ts'
import { nearby, river, width } from './map.ts'
import { orchardRows, trainingSpan } from './gardens.ts'

const up = new V(0, 1, 0)
const bark = 0xbebbaa

// Use the crooked, tapering limbs of the established cherry trees.
function bough(props: Props, a: T.Vector3, b: T.Vector3, diameter: number) {
  const centre = a.clone().lerp(b, 0.5)
  const axis = b.clone().sub(a)
  props.place(
    'limb',
    centre.x,
    centre.y,
    centre.z,
    diameter,
    axis.length() + diameter * 0.21,
    diameter,
    bark,
    new T.Quaternion().setFromUnitVectors(up, axis.normalize())
  )
}

// The trees are trained low and wide. Each scaffold limb starts in the
// leaning fork, then divides into smaller sprays above a bamboo support.
function pear(props: Props, x: number, z: number, index: number) {
  const phi = x * 1.17 + z * 3.2
  const y = props.cover.terrain.elevation(x, z)
  const trunk = 1.65 + 0.33 * Math.sin(phi)
  const girth = 0.52 + 0.133 * Math.cos(phi * 3)
  const reach = 3.6 + 0.52 * Math.sin(phi * 2.4)
  const pivot = new V(x + 1.14 * girth * Math.cos(phi), y + trunk, z + 1.14 * girth * Math.sin(phi))
  props.place('fork', x, y, z, girth, trunk, girth, bark, -phi)
  castShade(x, z, 4.52, 0.42)
  castShade(x, z, 1.34, 0.83)
  props.contact(x, z, girth * 1.63, girth * 1.63)
  for (let i = 0; i < 5; i++) {
    const a = phi + i * 2.4
    const q = new T.Quaternion().setFromEuler(
      new T.Euler(0.38 * Math.sin(a), -a, 0.72 + 0.34 * Math.cos(4 * a), 'YZX')
    )
    props.place(i === 2 ? 'pearBloom' : 'pearLeaves', pivot.x, pivot.y, pivot.z, 2.1, 1.13, 2.1, 0xcacdaa, q)
  }
  for (let j = 0; j < 5; j++) {
    const a = phi + j * 1.257 + 0.23 * Math.sin(phi + 5.2 * j)
    const length = reach * (0.495 + 0.092 * Math.cos(a * 7))
    const elbow = pivot
      .clone()
      .add(new V(Math.cos(a) * length, 0.56 + 0.28 * Math.sin(a * 3), Math.sin(a) * length))
    const mid = pivot.clone().lerp(elbow, 0.53)
    const bend = 0.26 * Math.sin(phi + 5.7 * j)
    mid.x += Math.sin(a) * bend
    mid.z -= Math.cos(a) * bend
    mid.y += 0.21 * Math.sin(a * 5)
    bough(props, pivot, mid, girth * 0.66)
    bough(props, mid, elbow, girth * 0.44)
    const twig = mid.clone().add(new V(Math.cos(a + 1.23) * 0.69, 0.55, Math.sin(a + 1.23) * 0.69))
    bough(props, mid, twig, girth * 0.265)
    if (j === 0 || (index % 3 === 1 && j === 2)) {
      const px = elbow.x + 0.4 * Math.cos(a),
        pz = elbow.z + 0.4 * Math.sin(a)
      if (!props.planting.occupied(px, pz)) {
        const foot = new V(px, props.cover.terrain.elevation(px, pz) - 0.08, pz)
        props.beam(foot, foot.clone().lerp(elbow, 1.083), 0.086, 0xc4b17e, true)
        for (let k = 1; k <= 5; k++) {
          const joint = foot.clone().lerp(elbow, k / 5)
          const tie = k === 5
          props.place(
            'peg',
            joint.x,
            joint.y,
            joint.z,
            tie ? 0.18 : 0.101,
            tie ? 0.107 : 0.035,
            tie ? 0.18 : 0.101,
            tie ? 0x514539 : 0x967447
          )
        }
      }
    }
    for (let k = 0; k < 4; k++) {
      const angle = a + (k - 1.5) * 0.81
      const roll = 0.14 + 0.41 * Math.sin(phi + 4 * j + 2.7 * k)
      const q = new T.Quaternion().setFromEuler(new T.Euler(k % 2 ? -0.7 : 0.68, -angle, roll, 'YZX'))
      const size = reach * (0.57 + 0.13 * Math.cos(3.43 * k + j))
      const flowering = (index * 3 + j * 7 + k) % 8 < (index % 4 === 0 ? 2 : 5)
      const tint = flowering ? (index % 3 ? 0xf2eee6 : 0xffd9d3) : 0x9ca896
      const base = k === 3 ? twig : elbow
      props.place(
        flowering ? 'pearBloom' : 'pearLeaves',
        base.x,
        base.y,
        base.z,
        size,
        0.34 * size,
        size,
        tint,
        q
      )
    }
  }

  // The cut grass below the crown gives way to weeds between rows.
  for (let i = 0; i < 18; i++) {
    const a = phi + i * 2.39,
      r = 1.5 + 1.38 * Math.sin(i * 3.82) ** 2
    const u = x + r * Math.cos(a),
      v = z + r * Math.sin(a)
    if (props.planting.occupied(u, v)) continue
    const kind = i % 7 === 0 ? 'buttercup' : i % 5 === 1 ? 'blue' : 'grass'
    props.cover.add(u, v, kind, 0.46 + 0.35 * Math.cos(a * 3) ** 2)
  }
  return pivot
}

export function orchards(props: Props) {
  // Existing reserves include the houses, lanes, footways, beds and the
  // larger established trees. Leave headlands at either end of the rows.
  let previous: T.Vector3 | undefined
  const roots: [number, number][] = []
  for (const [x, z, i] of orchardRows()) {
    if (props.planting.occupied(x, z) || nearby(x, z).d < 17 || x > river(z) - width(z) - 8) continue
    const fork = pear(props, x, z, i)
    // Paired dark training wires end at the gaps for access to each plot.
    // Avoid spanning a missing tree or a headland with a long loose line.
    if (previous && trainingSpan(previous, fork, props.planting)) {
      const midpoint = previous.clone().lerp(fork, 0.5)
      midpoint.y -= 0.14
      for (const h of [0, 0.28]) {
        const wire = (p: T.Vector3) => p.clone().addScaledVector(up, h)
        props.beam(wire(previous), wire(midpoint), 0.025, 0x4c4940)
        props.beam(wire(midpoint), wire(fork), 0.025, 0x4c4940)
      }
    }
    previous = fork
    roots.push([x, z])
  }
  for (const [x, z] of roots) props.planting.reserve(x, z, 4.7)
}
