import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Local X runs along the crossarm. The support origin is ten units above
// grade. The model and the spans share the same conductor seats.
const V = T.Vector3
export const phases = [new V(-1.32, 0.44, 0.19), new V(0, 0.93, 0), new V(1.32, 0.44, 0.19)]
export const secondary = [new V(0.51, -1.61, 0), new V(0.51, -1.91, 0)]
export const communications = [new V(-0.36, -3.13, 0), new V(-0.36, -3.27, 0)]
const concrete = 0,
  cedar = 1,
  zinc = 2,
  enamel = 3,
  porcelain = 4,
  rubber = 5
const steel = 0xfffefa,
  dark = 0xa39e94,
  paint = 0xe2ebef,
  rust = 0xb66940
const up = new V(0, 1, 0)

// Share each assembly across the route. Only the close
// versions need turned porcelain, fasteners, short leads and stand-offs.
export function poleModel(transformer: boolean, village: boolean, close: boolean) {
  const parts: T.BufferGeometry[] = []
  const sides = close ? 24 : 9
  function part(g: T.BufferGeometry, finish: number, tint: number, u = 1, v = 1) {
    const { position, uv } = g.attributes
    const c = new T.Color(tint)
    const rgb = new Float32Array(position.count * 3)
    const seed = parts.length * 0.173
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, seed + uv.getX(i) * u, seed + uv.getY(i) * v)
      c.toArray(rgb, 3 * i)
    }
    g.setAttribute('finish', new T.Uint8BufferAttribute(new Uint8Array(position.count).fill(finish), 1))
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    parts.push(g)
    return g
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint = steel,
    finish = zinc,
    yaw = 0
  ) {
    part(new T.BoxGeometry(w, h, d).rotateY(yaw).translate(x, y, z), finish, tint, Math.max(w, d), h)
  }
  function drum(x: number, y: number, z: number, r: number, h: number, tint = steel, finish = zinc, n = sides) {
    part(new T.CylinderGeometry(r, r, h, n).translate(x, y, z), finish, tint, 6.28 * r, h)
  }
  function rod(a: T.Vector3, b: T.Vector3, r: number, tint = steel, square = false) {
    const axis = b.clone().sub(a)
    const length = axis.length()
    const mid = a.clone().lerp(b, 0.5)
    const g = square ? new T.BoxGeometry(2 * r, length, 2 * r) : new T.CylinderGeometry(r, r, length, 6)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, axis.normalize()))
    part(g.translate(mid.x, mid.y, mid.z), zinc, tint, 5 * r, length)
  }
  function lead(radius: number, points: T.Vector3[]) {
    const path = new T.CatmullRomCurve3(points)
    part(
      new T.TubeGeometry(path, close ? points.length * 5 : points.length, radius, close ? 6 : 3),
      rubber,
      0x252528
    )
  }
  function insulator(seat: T.Vector3, scale = 1) {
    const { x, y, z } = seat
    if (!close) {
      drum(x, y - 0.17 * scale, z, 0.087 * scale, 0.428 * scale, 0xe3e0cf, porcelain, 6)
      return
    }
    // Hollow shadow line below each flaring rain skirt, then a smaller
    // rolled lip around the groove where the tie wire sits.
    // The third column is baked occlusion inside each recess. These
    // sub-centimetre lips are too small for the landscape shadow map.
    const profile = [
      [0, -0.32, 0.51],
      [0.052, -0.32, 0.67],
      [0.054, -0.276, 0.53]
    ]
    for (const h of [-0.26, -0.18, -0.1]) {
      profile.push(
        [0.101, h - 0.009, 0.87],
        [0.106, h, 1],
        [0.101, h + 0.012, 1],
        [0.057, h + 0.033, 0.69],
        [0.052, h + 0.046, 0.48]
      )
    }
    profile.push([0.069, -0.046, 0.93], [0.071, -0.034, 1], [0, -0.033, 0.47])
    const shape = profile.map(([r, h]) => new T.Vector2(r * scale, h * scale))
    const globe = part(new T.LatheGeometry(shape, 12).translate(x, y, z), porcelain, 0xece9da)
    const glaze = globe.attributes.color
    for (let i = 0; i < glaze.count; i++) {
      const shade = profile[i % profile.length][2]
      glaze.setXYZ(i, glaze.getX(i) * shade, glaze.getY(i) * shade, glaze.getZ(i) * shade)
    }
    drum(x, y - 0.34 * scale, z, 0.059 * scale, 0.071 * scale, dark, zinc, 8)
    // Sandwich the conductor between two jaws above the porcelain.
    drum(x, y - 0.021 * scale - 0.011, z, 0.074 * scale, 0.04 * scale, dark, zinc, 10)
    box(x, y + 0.022, z, 0.134 * scale, 0.019, 0.082 * scale, dark)
    for (const side of [-1, 1]) drum(x + side * 0.047 * scale, y + 0.005, z, 0.012 * scale, 0.084, steel, zinc, 6)
  }
  function radius(y: number) {
    return 0.144 - 0.0076 * y
  }
  const collars = [0.48, 0.01, -0.78, -1.48, -1.86, -4.65, -7.64]
  if (village) collars.push(-3.19)
  if (village && transformer) collars.push(-2.36, -2.84)
  const shaft = part(
    new T.CylinderGeometry(radius(0.55), radius(-10.65), 11.2, sides, close ? 112 : 8).translate(0, -5.05, 0),
    transformer ? concrete : cedar,
    0xffffff,
    2,
    transformer ? 8.3 : 5.2
  )
  const { position, color } = shaft.attributes
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    // Soil splash at grade and narrow contact shadows under the bands.
    const grime = T.MathUtils.smoothstep(y, -10.16, -8.92)
    let gap = Infinity
    for (const h of collars) gap = Math.min(gap, Math.abs(h - y))
    const occlusion = close ? 0.58 + 0.42 * T.MathUtils.smoothstep(gap, 0.014, 0.134) : 0.93
    // Rust leaches from the clamp ears onto the porous concrete.
    const side = Math.abs(position.getZ(i))
    const wash = transformer ? (1 - T.MathUtils.smoothstep(side, 0.006, 0.062)) * Math.exp(-5 * gap) : 0
    color.setXYZ(
      i,
      (0.44 + 0.56 * grime) * occlusion,
      (0.37 + 0.63 * grime) * occlusion * (1 - 0.37 * wash),
      (0.27 + 0.73 * grime) * occlusion * (1 - 0.62 * wash)
    )
  }
  for (const y of collars) {
    if (!close && y !== -0.78 && y !== -3.19) continue
    const r = radius(y) + 0.011
    drum(0, y, 0, r, 0.067, steel)
    if (!close) continue
    for (const s of [-1, 1]) {
      if (s < 0 && y === -7.64) continue
      box(s * (r + 0.032), y, 0, 0.104, 0.067, 0.028, dark)
      rod(new V(s * (r + 0.052), y, -0.041), new V(s * (r + 0.052), y, 0.042), 0.014, rust)
      rod(new V(s * (r + 0.052), y, -0.034), new V(s * (r + 0.052), y, -0.014), 0.024)
    }
  }
  // Faded roadside protection sleeve, retaining straps and asset plate.
  drum(0, -8.91, 0, 0.224, 1.02, 0x35312d, enamel)
  for (const y of [-9.24, -8.61]) drum(0, y, 0, 0.228, 0.128, 0xffbf3d, enamel)
  if (close) {
    for (const y of [-9.42, -8.4]) drum(0, y, 0, 0.23, 0.036, dark)
    box(-0.216, -7.64, 0, 0.034, 0.29, 0.145, 0x425468, enamel)
    for (const y of [-7.519, -7.76]) rod(new V(-0.232, y, 0), new V(-0.24, y, 0), 0.009)
    for (let i = 0; i < 4; i++)
      box(-0.235, -7.57 - i * 0.043, 0, 0.005, 0.014, i === 1 ? 0.066 : 0.1, 0xe1dfca, porcelain)
    for (let i = 0; i < 9; i++) {
      const y = -6.99 + i * 0.406,
        s = i % 2 ? 1 : -1
      rod(new V(0, y, s * 0.15), new V(0, y, s * 0.365), 0.018, dark)
      rod(new V(0, y, s * 0.35), new V(0, y, s * 0.372), 0.033)
    }
  }
  // Galvanised channel with flanges and diagonal angle braces.
  box(0, 0, 0.19, 3.12, 0.14, 0.088, dark)
  if (close) for (const y of [-0.068, 0.068]) box(0, y, 0.19, 3.14, 0.017, 0.155)
  for (const s of [-1, 1]) {
    rod(new V(0.09 * s, -0.78, 0.115), new V(1.09 * s, -0.015, 0.255), 0.025, steel, true)
    if (close)
      for (const x of [0.13, 0.52, 1.09, 1.32]) {
        rod(new V(x * s, 0, 0.123), new V(x * s, 0, 0.279), 0.026, x === 0.52 ? rust : steel)
      }
  }
  if (close) drum(0, 0.55, 0, 0.137, 0.042, steel)
  phases.forEach((seat) => insulator(seat))
  for (const seat of secondary) {
    box(0.315, seat.y - 0.18, 0, 0.48, 0.052, 0.09, dark)
    insulator(seat, 0.5)
  }
  box(0.307, -1.83, 0, 0.047, 0.61, 0.09)
  if (village) {
    box(-0.25, -3.19, 0, 0.287, 0.07, 0.092, dark)
    box(-0.36, -3.2, 0, 0.074, 0.21, 0.128, 0x56514b)
    if (close) for (const seat of communications) drum(seat.x, seat.y, 0, 0.066, 0.059, dark, zinc, 8)
  }
  if (close) {
    // Run the earth down the pole on a row of stand-offs.
    rod(new V(-0.167, 0.49, -0.072), new V(-0.218, -9.98, -0.119), 0.014, dark)
    for (const y of collars) box(-radius(y), y, -0.08, 0.125, 0.032, 0.048)
  }
  if (transformer) {
    const x = -0.785,
      z = -0.204
    // Two projecting rails leave light between the can and the pole.
    for (const s of [-1, 1]) {
      const rail = z + s * 0.227
      box(-0.623, -1.482, rail, 1.174, 0.105, 0.065)
      rod(new V(-0.094, -1.864, -0.07), new V(-0.805, -1.498, rail), 0.031, dark, true)
    }
    box(-0.28, -0.777, -0.093, 0.393, 0.117, 0.127)
    box(-0.163, -1.48, z, 0.104, 0.109, 0.57, dark)
    drum(x, -0.97, z, 0.348, 0.918, paint, enamel)
    drum(x, -1.399, z, 0.363, 0.069, dark)
    drum(x, -0.514, z, 0.385, 0.056, steel)
    drum(x, -0.473, z, 0.349, 0.039, paint, enamel)
    if (close) {
      for (let i = 0; i < 20; i++) {
        const a = (i * Math.PI) / 10,
          dx = Math.cos(a),
          dz = Math.sin(a)
        if (dx < 0.52 && Math.abs(dz) > 0.26)
          box(x + 0.37 * dx, -0.965, z + 0.37 * dz, 0.106, 0.689, 0.022, paint, enamel, -a)
        if (!(i % 2)) drum(x + 0.367 * dx, -0.51, z + 0.367 * dz, 0.018, 0.095, dark, zinc, 6)
      }
      drum(x, -1.452, z, 0.047, 0.083, dark, zinc, 8)
      box(x - 0.352, -0.971, z, 0.018, 0.16, 0.154, 0x5b5c5b, enamel)
    }
    for (const s of [-1, 1]) {
      const terminal = new V(x + s * 0.146, -0.194, z)
      insulator(terminal, 0.72)
      const phase = phases[s < 0 ? 0 : 1]
      // Crimp the jumper onto a short saddle beside the porcelain.
      if (close) {
        rod(new V(phase.x, phase.y, phase.z - 0.224), new V(phase.x, phase.y, phase.z - 0.074), 0.027, dark)
        box(phase.x, phase.y - 0.022, phase.z - 0.143, 0.068, 0.063, 0.071)
        drum(phase.x, phase.y + 0.026, phase.z - 0.143, 0.017, 0.024, rust, zinc, 6)
      }
      lead(0.014, [
        terminal,
        new V(terminal.x, -0.039, -0.357),
        new V(x + 0.35 * s, 0.075, -0.603),
        new V(phase.x - 0.12, phase.y - 0.177, -0.48),
        new V(phase.x, phase.y, phase.z - 0.143),
        phase
      ])
      if (close) {
        const spool = secondary[s < 0 ? 0 : 1]
        const y = spool.y
        const outlet = new V(x + 0.175, -0.824 + s * 0.096, z - 0.279)
        rod(outlet, outlet.clone().add(new V(0, 0, -0.103)), 0.049, dark)
        lead(0.017, [
          outlet,
          new V(-0.51, -0.89 + s * 0.096, -0.698),
          new V(-0.188, y - 0.16, -0.545),
          new V(0.341, y - 0.274, -0.449),
          new V(0.507, y - 0.169, -0.391),
          new V(0.52, y, -0.224),
          spool
        ])
      }
    }
  }
  if (village && transformer) {
    // Distribution cabinet, rain cap, hinged door and service loop.
    for (const y of [-2.36, -2.84]) box(0.234, y, 0, 0.246, 0.064, 0.125, dark)
    box(0.484, -2.6, 0, 0.391, 0.582, 0.431, paint, enamel)
    box(0.484, -2.303, 0, 0.438, 0.046, 0.483, steel)
    if (close) {
      box(0.484, -2.603, 0.221, 0.371, 0.546, 0.034, dark)
      box(0.484, -2.603, 0.242, 0.356, 0.531, 0.017, paint, enamel)
      box(0.602, -2.626, 0.263, 0.026, 0.109, 0.031, dark)
      for (let j = 0; j < 4; j++) box(0.474, -2.429 - j * 0.036, 0.256, 0.23, 0.012, 0.015, dark)
      for (const s of [-1, 1]) {
        const a = 0.484 + s * 0.105
        drum(a, -2.91, 0, 0.038, 0.075, dark, zinc, 8)
        lead(0.013, [
          new V(a, -2.917, 0),
          new V(a, -3.11, 0.056),
          new V(0.235, -3.441, 0.292),
          new V(-0.22, -3.367, 0.297),
          new V(-0.36, -3.2, 0.085),
          communications[s < 0 ? 0 : 1]
        ])
      }
      rod(new V(0.503, -2.463, -0.21), new V(0.503, -2.463, -0.266), 0.033, dark)
      lead(0.017, [
        secondary[1],
        new V(0.728, -2.067, -0.205),
        new V(0.596, -2.414, -0.374),
        new V(0.503, -2.463, -0.21)
      ])
    }
  }
  const g = mergeGeometries(parts)
  g.computeBoundingBox()
  return g
}
