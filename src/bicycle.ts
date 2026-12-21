import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Props } from './geometry.ts'
import { shop, shopPoint } from './map.ts'

const V = T.Vector3
const tyre = 0x24211f,
  rubber = 0x352c26,
  chrome = 0xc6c6bf,
  alloy = 0x95948b,
  blue = 0x2380b1,
  leather = 0x78422a,
  enamel = 0xdfdbc6,
  red = 0x98180c,
  brass = 0xb48c58,
  iron = 0x53504b

// Metal fraction, roughness and rubber mask. Normalised bytes keep the
// very thin spokes and the painted frame in the same indexed draw.
const coats: Record<number, number[]> = {
  [tyre]: [0, 194, 255],
  [rubber]: [0, 181, 0],
  [chrome]: [224, 48, 0],
  [blue]: [87, 68, 0],
  [leather]: [0, 122, 0],
  [enamel]: [16, 96, 0],
  [red]: [86, 44, 0],
  [alloy]: [168, 93, 0],
  [iron]: [157, 151, 0],
  [brass]: [177, 84, 0]
}

// Axle space. Keep the silhouette in the first part of the index and
// draw the fasteners and running gear only within a few shop lengths.
export function bicycleModel() {
  const frame: T.BufferGeometry[] = [],
    detail: T.BufferGeometry[] = []
  const up = new V(0, 1, 0)
  function add(g: T.BufferGeometry, tint: number, fine = false) {
    const color = new T.Color(tint)
    const { position: p } = g.attributes
    const rgb = new Uint8Array(3 * p.count),
      finish = new Uint8Array(3 * p.count)
    for (let i = 0; i < p.count; i++) {
      const light = 255 * (0.72 + 0.28 * T.MathUtils.smoothstep(p.getY(i), -0.68, -0.08))
      rgb[3 * i] = Math.round(color.r * light)
      rgb[3 * i + 1] = Math.round(color.g * light)
      rgb[3 * i + 2] = Math.round(color.b * light)
      finish.set(coats[tint], 3 * i)
    }
    g.setAttribute('color', new T.BufferAttribute(rgb, 3, true))
    g.setAttribute('coat', new T.BufferAttribute(finish, 3, true))
    const batch = fine ? detail : frame
    batch.push(g)
  }
  function rod(a: T.Vector3, b: T.Vector3, r: number, tint = chrome, fine = false) {
    const axis = b.clone().sub(a),
      mid = a.clone().lerp(b, 0.5)
    add(
      new T.CylinderGeometry(r, r, axis.length(), r > 0.026 ? 10 : 5)
        .applyQuaternion(new T.Quaternion().setFromUnitVectors(up, axis.normalize()))
        .translate(mid.x, mid.y, mid.z),
      tint,
      fine
    )
  }
  function tube(points: number[][], r: number, tint: number, fine = false, segments = 14) {
    const path = new T.CatmullRomCurve3(points.map(([x, y, z = 0]) => new V(x, y, z)))
    add(new T.TubeGeometry(path, segments, r, r > 0.017 ? 8 : 5), tint, fine)
  }
  function lump(x: number, y: number, z: number, r: number, h: number, w: number, tint: number, fine = true) {
    add(new T.SphereGeometry(1, 12, 6).scale(r, h, w).translate(x, y, z), tint, fine)
  }
  function ring(x: number, y: number, z: number, r: number, wire: number, tint: number, fine = true) {
    add(new T.TorusGeometry(r, wire, 5, r > 0.45 ? 48 : 20).translate(x, y, z), tint, fine)
  }

  for (const x of [-1, 1]) {
    add(new T.TorusGeometry(0.637, 0.051, 10, 52).translate(x, 0, 0), tyre)
    ring(x, 0, 0, 0.574, 0.022, alloy, false)
    const rear = x < 0
    add(
      new T.TorusGeometry(0.737, 0.031, 7, 30, rear ? 2.54 : 1.75)
        .scale(1, 1, 2.24)
        .rotateZ(rear ? 0.442 : 1.17)
        .translate(x, 0, 0),
      enamel
    )
    rod(new V(x, 0, -0.102), new V(x, 0, 0.102), 0.052)
    for (const s of [-1, 1]) {
      const z = s * 0.061
      ring(x, 0, z, 0.052, 0.014, alloy)
      ring(x, 0, s * 0.044, 0.616, 0.0063, enamel)
      ring(x, 0, s * 0.013, 0.561, 0.0072, chrome)
      // Hub caps, axle nuts and the wire fender stays.
      rod(new V(x, 0, z), new V(x, 0, s * 0.118), 0.041, iron, true)
      rod(new V(x, 0, s * 0.102), new V(x, 0, s * 0.141), 0.032, chrome, true)
      const brace = rear ? 2.68 : 1.235
      rod(
        new V(x, 0, s * 0.077),
        new V(x + 0.733 * Math.cos(brace), 0.733 * Math.sin(brace), s * 0.049),
        0.008,
        alloy,
        true
      )
    }
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16,
        b = a + (i % 4 < 2 ? 0.83 : -0.83)
      rod(
        new V(x + 0.051 * Math.sin(b), 0.051 * Math.cos(b), i % 2 ? 0.057 : -0.057),
        new V(x + 0.567 * Math.sin(a), 0.567 * Math.cos(a), 0),
        0.0044,
        i % 2 ? chrome : alloy
      )
    }
    rod(new V(x - 0.109, 0.561, 0), new V(x - 0.098, 0.492, 0), 0.009, rubber, true)
  }
  const crank = new V(-0.032, -0.095, 0),
    seat = new V(-0.34, 0.87, 0),
    head = new V(0.655, 0.81, 0)
  for (const s of [-1, 1]) {
    const rear = new V(-1, 0, s * 0.088)
    rod(rear, seat, 0.024, blue)
    rod(rear, crank, 0.031, blue)
    tube(
      [
        [1, 0, s * 0.089],
        [0.92, 0.109, s * 0.087],
        [0.724, 0.642, s * 0.082],
        [head.x, head.y, 0]
      ],
      0.032,
      blue
    )
    rod(rear, new V(-1.28, 0.88, s * 0.15), 0.015)
    rod(new V(-1.49, 0.88, s * 0.15), new V(-0.35, 0.88, s * 0.15), 0.017)
    rod(new V(1, 0, s * 0.089), new V(1.16, 0.85, s * 0.21), 0.012, alloy)
    // Swept bars with ferrules, grip grooves and brake levers.
    tube(
      [
        [0.556, 1.22, 0],
        [0.533, 1.243, s * 0.183],
        [0.494, 1.303, s * 0.36],
        [0.421, 1.33, s * 0.434]
      ],
      0.022,
      chrome
    )
    const grip = new V(0.459, 1.33, s * 0.421)
    rod(grip, new V(0.21, 1.31, s * 0.46), 0.034, leather)
    for (let i = 0; i < 9; i++) {
      const x = 0.44 - 0.027 * i
      const a = new V(x, 1.329 - 0.0022 * i, s * (0.424 + 0.0042 * i))
      rod(a, a.clone().add(new V(-0.008, 0, 0)), 0.036, i % 8 ? rubber : chrome, true)
    }
    rod(grip, new V(0.46, 1.28, 0.348 * s), 0.026, alloy, true)
    tube(
      [
        [0.46, 1.28, 0.348 * s],
        [0.424, 1.266, 0.329 * s],
        [0.278, 1.263, 0.338 * s]
      ],
      0.01,
      chrome,
      true
    )
    tube(
      [
        [0.46, 1.28, 0.348 * s],
        [0.602, 1.282, 0.308 * s],
        [0.714, 1.09, 0.261 * s],
        [0.637, 0.917, 0.186 * s],
        [0.692, 0.8, 0.084 * s]
      ],
      0.006,
      rubber,
      true
    )
    // Front calliper arms straddle the rim below the mudguard.
    tube(
      [
        [0.709, 0.748, 0],
        [0.738, 0.686, s * 0.116],
        [0.78, 0.541, s * 0.087]
      ],
      0.014,
      alloy,
      true,
      7
    )
    rod(new V(0.78, 0.541, s * 0.093), new V(0.78, 0.541, s * 0.027), 0.022, rubber, true)
    // Polished crank with a pressed, rubber-inlaid pedal.
    const pedal = new V(0.085 * s, -0.09 - 0.255 * s, 0.19 * s)
    rod(new V(-0.04, -0.09, 0.19 * s), pedal, 0.024)
    add(new T.BoxGeometry(0.172, 0.054, 0.25).translate(pedal.x, pedal.y, 0.258 * s), iron)
    for (const u of [-1, 1])
      add(
        new T.BoxGeometry(0.053, 0.074, 0.228).translate(pedal.x + u * 0.068, pedal.y, 0.258 * s),
        rubber,
        true
      )
    rod(new V(-0.571, 0.919, s * 0.097), new V(-0.304, 0.969, s * 0.074), 0.012, chrome, true)
    // Rear saddle springs.
    const spiral = new T.CatmullRomCurve3(
      Array.from(
        { length: 25 },
        (_, j) =>
          new V(
            -0.546 + 0.029 * Math.sin(j * 0.83),
            0.926 + 0.0036 * j,
            s * 0.094 + 0.029 * Math.cos(j * 0.83)
          )
      )
    )
    add(new T.TubeGeometry(spiral, 26, 0.0064, 5), chrome, true)
  }
  for (let i = 0; i < 6; i++)
    rod(new V(-1.46 + i * 0.18, 0.88, -0.15), new V(-1.46 + i * 0.18, 0.88, 0.15), 0.012)
  for (const s of [-1, 1])
    rod(new V(-1.457, 0.854, s * 0.139), new V(-0.868, 0.779, s * 0.11), 0.01, alloy, true)
  lump(-1.493, 0.862, 0, 0.033, 0.054, 0.108, rubber)
  lump(-1.512, 0.862, 0, 0.026, 0.043, 0.095, red)
  rod(crank, seat, 0.046, blue)
  rod(new V(-0.31, 0.803, 0), new V(-0.389, 1.048, 0), 0.032)
  rod(new V(-0.317, 0.826, 0), new V(-0.331, 0.87, 0), 0.053, alloy, true)
  // The saddle narrows noticeably at the nose.
  const saddle = new T.SphereGeometry(1, 22, 10)
  const { position: p, normal } = saddle.attributes
  const n = new V()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      width = 0.181 - 0.111 * x
    // Transform the original sphere normals by the inverse transpose
    // of the taper. This keeps both poles and the seam smooth.
    n.set((x - (0.052 * x * y) / 0.069 + (0.111 * z * z) / width) / 0.252, y / 0.069, z / width).normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
    p.setXYZ(i, -0.4 + 0.252 * x, 1.054 + 0.069 * y + 0.026 * x * x, z * width)
  }
  add(saddle, leather)
  for (const s of [-1, 1])
    for (const x of [-0.54, -0.434])
      lump(x, 1.064, (x < -0.5 ? 0.201 : 0.193) * s, 0.011, 0.011, 0.012, brass)
  rod(new V(0.73, 0.61, 0), new V(0.55, 1.24, 0), 0.036)
  rod(new V(0.73, 0.61, 0), head, 0.064, blue)
  rod(new V(0.666, 0.793, 0), new V(0.632, 0.894, 0), 0.056, chrome, true)
  lump(0.482, 1.299, 0.234, 0.064, 0.043, 0.063, chrome)
  for (const dy of [0, 0.17])
    tube(
      [
        [-0.069 - 0.049 * dy, 0.035 + dy, 0],
        [0.18, 0.086 + dy, 0],
        [0.392, 0.24 + dy, 0],
        [0.69, 0.616 + dy, 0]
      ],
      0.036,
      blue
    )
  tube(
    [
      [-1, 0.044, -0.068],
      [-0.723, 0.054, -0.082],
      [-0.22, 0.014, -0.079],
      [-0.12, 0.132, -0.068],
      [-0.026, 0.218, -0.044],
      [0.18, 0.295, -0.031],
      [0.39, 0.454, -0.038],
      [0.607, 0.753, -0.046],
      [0.692, 0.8, -0.084]
    ],
    0.0057,
    rubber,
    true,
    27
  )
  tube(
    [
      [0.692, 0.8, 0.084],
      [0.75, 0.827, 0.095],
      [0.775, 0.731, 0.117],
      [0.73, 0.688, 0.113]
    ],
    0.0062,
    rubber,
    true,
    8
  )
  // Pressed chain case, bright rim and a centre bolt.
  ring(crank.x, crank.y, 0.127, 0.162, 0.022, alloy, false)
  rod(new V(-1, 0, 0.123), new V(-0.028, -0.078, 0.123), 0.084, blue)
  rod(new V(crank.x, crank.y, 0.1), new V(crank.x, crank.y, 0.144), 0.151, blue, true)
  ring(crank.x, crank.y, 0.144, 0.111, 0.008, alloy)
  rod(new V(crank.x, crank.y, -0.224), new V(crank.x, crank.y, 0.224), 0.038, chrome, true)
  for (let i = 0; i < 7; i++) {
    const a = (2 * Math.PI * i) / 7
    lump(crank.x + 0.078 * Math.sin(a), crank.y + 0.078 * Math.cos(a), 0.145, 0.019, 0.019, 0.006, iron)
  }

  // Woven basket on a separate pair of stays. Each strip continues
  // under the basket and comes back up on the other side.
  const point = (u: number, v: number, t: number) =>
    new V(1.15 + u * (0.29 + 0.09 * t), 0.84 + t * 0.55, v * (0.215 + 0.084 * t))
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 10; i++) {
      const t = i / 10,
        r = i === 10 ? 0.014 : i === 0 ? 0.011 : 0.0043
      rod(point(-1, s, t), point(1, s, t), r, alloy, !!(i % 2))
      rod(point(s, -1, t), point(s, 1, t), r, alloy, !!(i % 2))
    }
    for (let i = 0; i < 14; i++) {
      const t = i / 7 - 1
      rod(point(t, s, 0), point(t, s, 1), 0.0053, alloy, !!(i % 2))
      rod(point(s, t, 0), point(s, t, 1), 0.0053, alloy, !!(i % 2))
      if (s > 0) rod(point(t, -1, 0), point(t, 1, 0), 0.005, alloy, true)
    }
    rod(new V(0.609, 1.073, s * 0.04), point(-1, s * 0.311, 0.5), 0.016, chrome, true)
  }
  // Dynamo lamp beneath the basket and a rubber shoe on the stand.
  rod(new V(1.148, 0.848, 0), new V(1.403, 0.707, 0), 0.013, iron, true)
  lump(1.379, 0.698, 0, 0.099, 0.068, 0.071, chrome)
  lump(1.451, 0.698, 0, 0.032, 0.054, 0.057, enamel)
  rod(new V(-0.61, 0.01, 0.082), new V(-0.74, -0.65, 0.42), 0.019, iron)
  lump(-0.74, -0.637, 0.418, 0.061, 0.018, 0.037, rubber)
  const distantCount = frame.reduce((n, g) => n + g.index!.count, 0)
  const model = mergeGeometries([...frame, ...detail])
  return { model, distantCount }
}

export function bicycle(props: Props, finish: T.Material) {
  const { model, distantCount } = bicycleModel()
  const bike = new T.Mesh(model, finish)
  const [x, z] = shopPoint(...shop.bike)
  bike.scale.setScalar(0.79)
  bike.position.set(x, props.cover.terrain.elevation(x, z) + 0.69 * bike.scale.y, z)
  bike.rotation.set(0.086, shop.yaw + 0.086, 0, 'YXZ')
  bike.castShadow = bike.receiveShadow = true
  const bounds = new T.Box3().setFromObject(bike)
  props.local.add({
    mesh: bike,
    bounds,
    reach: 240,
    detail: (_, range) => model.setDrawRange(0, range < 29 ? Infinity : distantCount)
  })
}
