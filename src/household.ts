import type { Vector3 } from 'three'
import { elevation } from './buildings.ts'
import { Props, V } from './geometry.ts'
import { ground } from './map.ts'
import { castShade } from './light.ts'

const galvanized = 0xb7b9b1,
  iron = 0x645d51,
  copper = 0x987044

// A small directional aerial on a tripod. Leave the wires, cleats and
// individual elements in the same near-field batches as the house trim.
export function aerial(
  props: Props,
  base: Vector3,
  bearing: number,
  along: number,
  span: number,
  slope: number
) {
  const horizontal = new V(Math.cos(bearing), 0, Math.sin(bearing))
  const side = new V(-horizontal.z, 0, horizontal.x)
  const head = base.clone()
  head.y += 2.72
  props.beam(base, head, 0.076, iron, true)
  const fixture = head.clone()
  fixture.y -= 0.91
  for (const s of [-1, 1]) {
    const foot = base.clone().add(new V(Math.cos(along), 0, -Math.sin(along)).multiplyScalar(s * 1.14))
    props.beam(foot, fixture, 0.037, galvanized, true)
    props.place('peg', foot.x, foot.y, foot.z, 0.18, 0.16, 0.18, iron)
  }
  props.beam(
    head.clone().addScaledVector(horizontal, -0.93),
    head.clone().addScaledVector(horizontal, 1.43),
    0.055,
    iron
  )
  for (let i = 0; i < 10; i++) {
    const p = head.clone().addScaledVector(horizontal, -0.81 + 0.23 * i)
    const w = i === 0 ? 0.81 : 0.59 - 0.023 * i
    props.beam(
      p.clone().addScaledVector(side, -w),
      p.clone().addScaledVector(side, w),
      0.035,
      galvanized,
      true
    )
  }
  props.place('fitting', head.x, head.y - 0.04, head.z, 0.21, 0.17, 0.19, iron)
  const bend = fixture.clone().addScaledVector(side, 0.13)
  props.beam(head, bend, 0.029, 0x373532)
  props.beam(bend, base, 0.03, 0x373532)
  // Two fine guy wires run from the mast collar to fixings on the eaves.
  const across = new V(Math.sin(along), 0, Math.cos(along))
  for (const s of [-1, 1]) {
    const hook = base.clone().addScaledVector(across, s * (span - 0.13))
    hook.y -= slope * (span - 0.13) + 0.52
    props.beam(hook, fixture, 0.015, 0x746e64, true)
  }
}

// Local +Z points away from the service wall. The two plinths land on
// the slope independently of the floor datum and the window ledge.
export function condenser(props: Props, wall: Vector3, angle: number) {
  const x = wall.x + 0.54 * Math.sin(angle),
    z = wall.z + 0.54 * Math.cos(angle)
  const base = ground(x, z)
  const fit = elevation(props, wall.x, base, wall.z, angle)
  const paint = 0xe6e1d1
  props.cover.terrain.clear(x, z, 1.06, 0.62, angle, true)
  castShade(x, z, 1.31, 0.84)
  props.contact(x, z, 1.21, 0.86, angle)
  for (const s of [-1, 1]) {
    fit(s * 0.456, 0.035, 0.54, 0.238, 0.38, 0.84, 0x8c877f, 0, 'footing')
    fit(s * 0.456, 0.245, 0.54, 0.191, 0.076, 0.77, iron, 0, 'steelwork')
    for (const z of [0.288, 0.796]) fit(0.456 * s, 0.287, z, 0.063, 0.029, 0.063, 0x644933, 0, 'peg')
  }
  fit(0, 0.718, 0.54, 1.34, 0.885, 0.591, paint, 0, 'casing')
  fit(-0.198, 0.718, 0.841, 0.884, 0.861, 1, 0xfefefa, 0, 'condenser')
  fit(-0.259, 0.758, 0.847, 0.988, 1.016, 1, 0xf5f2ee, 0, 'fanGuard')
  fit(0, 1.163, 0.54, 1.372, 0.038, 0.626, 0xdbd6c8, 0, 'casing')
  for (const s of [-1, 1]) {
    fit(-0.199 + s * 0.413, 0.717, 0.853, 0.018, 0.865, 0.022, 0xd0c8b7, 0, 'casing')
    for (const t of [-1, 1])
      fit(-0.198 + s * 0.402, 0.718 + t * 0.402, 0.862, 0.028, 0.02, 0.028, iron, Math.PI / 2, 'peg')
  }
  fit(0.461, 0.791, 0.837, 0.355, 0.71, 0.041, 0xcac9be, 0, 'steelwork')
  fit(0.461, 0.79, 0.862, 0.312, 0.652, 0.023, paint, 0, 'casing')
  for (const h of [0.617, 0.726, 0.835, 0.944]) fit(0.461, h, 0.886, 0.232, 0.023, 0.042, 0x9d998e)
  for (const s of [-1, 1]) {
    fit(s * 0.673, 0.71, 0.546, 0.021, 0.684, 0.419, 0x423e35)
    for (let i = 0; i < 8; i++)
      fit(s * 0.681, 0.385 + i * 0.092, 0.544, 0.051, 0.035, 0.454, paint, 0, 'casing')
  }
  // Two lengths of insulation sleeve rise to a flashing at the wall.
  for (const s of [-1, 1]) {
    const u = 0.753 + 0.051 * s
    fit(u, 1.373, 0.105, 0.061, 1.83, 0.061, galvanized, 0, 'pole')
    fit(u, 0.473, 0.331, 0.074, 0.467, 0.074, galvanized, Math.PI / 2, 'pole')
    for (const y of [0.65, 1.68]) fit(u, y, 0.111, 0.094, 0.084, 0.093, iron, 0, 'pole')
  }
  fit(0.758, 2.24, 0.088, 0.334, 0.32, 0.222, 0x8b7f69, 0, 'steelwork')
  fit(0.758, 2.378, 0.169, 0.38, 0.084, 0.173, 0x99938c, 0.21, 'steelwork')
  for (const s of [-1, 1])
    fit(0.758 + s * 0.112, 2.256, 0.203, 0.032, 0.029, 0.032, 0x81694e, Math.PI / 2, 'peg')
  const px = x - 0.98 * Math.cos(angle),
    pz = z + 0.98 * Math.sin(angle)
  const size = 0.92 + 0.29 * Math.sin(wall.x * 7.36)
  props.place(
    'swordFern',
    px,
    props.cover.terrain.elevation(px, pz),
    pz,
    size * 0.87,
    size * 1.18,
    size * 0.89,
    0xd7e9be,
    wall.z
  )
  props.contact(px, pz, size * 0.77, size * 0.77, angle, 0.56)
}

export function cylinders(props: Props, wall: Vector3, angle: number, side: number) {
  const x = wall.x + 0.46 * Math.sin(angle),
    z = wall.z + 0.46 * Math.cos(angle)
  const y = ground(x, z)
  const fit = elevation(props, wall.x, y, wall.z, angle)
  props.cover.terrain.clear(x, z, 1.34, 0.66, angle, true)
  castShade(x, z, 1.46, 0.86)
  props.contact(x, z, 1.28, 0.86, angle)
  fit(0, -0.08, 0.46, 1.32, 0.42, 0.804, 0x918679, 0, 'footing')
  fit(0, 0, 0, 1, 1, 1, 0x453c32, 0, 'pressureHoses')
  for (const s of [-1, 1]) {
    fit(s * 0.529, 0.963, 0.37, 0.036, 0.038, 0.66, 0x51483e)
    fit(s * 0.529, 0.963, 0.062, 0.1, 0.152, 0.04, iron)
    const u = s * 0.27
    fit(u, 0.159, 0.44, 0.432, 0.091, 0.432, 0x878475, 0, 'drainPipe')
    fit(u, 0.134, 0.44, 0.465, 0.038, 0.465, 0x635846, 0, 'drainPipe')
    const root = wall
      .clone()
      .add(
        new V(Math.cos(angle) * u + 0.44 * Math.sin(angle), 0, 0.44 * Math.cos(angle) - u * Math.sin(angle))
      )
    props.place(
      'cylinder',
      root.x,
      y + 0.168,
      root.z,
      0.477,
      1.383,
      0.477,
      s > 0 ? 0xb9b8af : 0xccc9bf,
      angle
    )
    // The valve is sheltered by a bent guard with open sides.
    fit(u, 1.552, 0.44, 0.187, 0.072, 0.187, 0x8e8477, 0, 'drainPipe')
    fit(u, 1.632, 0.44, 0.102, 0.127, 0.102, copper, 0, 'peg')
    fit(u, 1.707, 0.44, 0.163, 0.044, 0.163, iron, 0, 'drainPipe')
    fit(u, 1.729, 0.44, 0.058, 0.033, 0.058, 0xae8656, 0, 'peg')
    fit(u + s * 0.079, 1.646, 0.441, 0.067, 0.117, 0.067, 0xab8b51, 0, 'peg', Math.PI / 2)
    for (const t of [-1, 1]) {
      fit(u + t * 0.157, 1.606, 0.345, 0.051, 0.23, 0.118, 0xadada5, 0, 'casing')
      fit(u + t * 0.157, 1.724, 0.394, 0.052, 0.033, 0.218, 0xb7b2a6, 0, 'casing')
    }
    fit(u, 1.725, 0.489, 0.343, 0.035, 0.038, 0xa9a397, 0, 'casing')
    fit(u, 1.613, 0.293, 0.311, 0.237, 0.02, 0xaeada3, 0, 'casing')
    fit(u, 2.081, 0.132, 0.069, 0.086, 0.069, copper, 0, 'peg', Math.PI / 2)
    fit(u * 0.599, 2.081, 0.129, 0.054, 0.152, 0.054, iron, 0, 'peg', Math.PI / 2)
    fit(s * 0.529, 0.963, 0.716, 0.056, 0.073, 0.035, 0x9a8d75, 0, 'steelwork')
    fit(s * 0.529, 0.963, 0.741, 0.026, 0.025, 0.026, copper, Math.PI / 2, 'peg')
  }
  fit(0, 0.963, 0.69, 1.067, 0.038, 0.039, 0x51483e, 0, 'steelwork')
  fit(0, 2.115, 0.086, 0.286, 0.245, 0.15, 0x867865, 0, 'steelwork')
  fit(0, 2.099, 0.19, 0.199, 0.095, 0.199, 0x837868, Math.PI / 2, 'drainPipe')
  fit(0, 2.099, 0.238, 0.149, 0.021, 0.149, 0xfffcf8, Math.PI / 2, 'drainPipe')
  fit(0, 2.109, 0.25, 0.081, 0.011, 0.012, 0x392d24, 0, 'fitting', 0.63)
  fit(0, 2.298, 0.083, 0.052, 0.233, 0.052, 0x886553, 0, 'drainPipe')
  fit(0, 2.408, 0.044, 0.071, 0.138, 0.071, copper, Math.PI / 2, 'peg')
  // Garden tap, hose and wall hook.
  const tap = 1.09 * side
  const height = Math.min(1.27, wall.y + 1.19 - y)
  fit(tap, height, 0.138, 0.074, 0.304, 0.074, copper, Math.PI / 2, 'pole')
  fit(tap, height + 0.065, 0.194, 0.182, 0.047, 0.049, iron)
  fit(tap, height - 0.146, 0.197, 0.143, 0.11, 0.39, iron)
  for (let i = 0; i < 4; i++) {
    const size = 0.77 + 0.046 * Math.cos(i * 2.7)
    props.place(
      'hose',
      wall.x + tap * Math.cos(angle) + (0.09 + 0.057 * i) * Math.sin(angle),
      y + height - 0.554 + 0.038 * Math.cos(i * 3),
      wall.z - tap * Math.sin(angle) + (0.09 + 0.057 * i) * Math.cos(angle),
      size,
      0.89,
      1,
      0x3e675b,
      angle
    )
  }

  // The hose ends in a brass nozzle, alongside a glazed pot.
  fit(tap + 0.23 * side, height - 0.634, 0.355, 0.072, 0.46, 0.072, 0x396250, 0.17, 'pole')
  fit(tap + 0.23 * side, height - 0.88, 0.311, 0.086, 0.146, 0.086, copper, 0.17, 'pole')
  const u = 1.98 * side
  const px = x + u * Math.cos(angle),
    pz = z - u * Math.sin(angle)
  const py = props.cover.terrain.elevation(px, pz)
  props.place('flowerpot', px, py + 0.343, pz, 0.655, 0.706, 0.655, side < 0 ? 0x75311e : 0x604536)
  props.contact(px, pz, 0.71, 0.67)
  const purple = Math.cos(x) > 0.23
  props.place(
    purple ? 'ajisai' : 'swordFern',
    px,
    py + (purple ? 1.088 : 0.61),
    pz,
    purple ? 1.42 : 0.93,
    purple ? 1.33 : 1.021,
    purple ? 1.42 : 0.93,
    purple ? 0xfffcf8 : 0xdeebb1,
    z
  )
}
