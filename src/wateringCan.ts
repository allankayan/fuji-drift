import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// One instanced draw for the drawn zinc shell, rolled edges, bail,
// pouring handle and removable brass sprinkler.
export function wateringCan() {
  const shells: T.BufferGeometry[] = []
  const tin = 0xb6c1be,
    rim = 0x9ca5a0,
    bronze = 0xbb8950
  const axis = new T.Vector3(0, 1, 0)
  const tip = new T.Vector3(-0.801, 0.644, 0)
  const root = new T.Vector3(-0.197, 0.126, 0)
  const spout = tip.clone().sub(root)
  const turn = new T.Quaternion().setFromUnitVectors(axis, spout.clone().normalize())
  const length = spout.length()
  function sheet(g: T.BufferGeometry, paint: number, u = 1, v = 1) {
    const { position: p, uv } = g.attributes
    const c = new T.Color(paint),
      rgb: number[] = []
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i)
      const weather = 0.57 + 0.43 * T.MathUtils.smoothstep(h, 0.02, 0.319)
      uv.setXY(i, uv.getX(i) * u + 0.27, uv.getY(i) * v + 0.116)
      rgb.push(c.r * weather, c.g * weather, c.b * weather)
    }
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    shells.push(g)
  }
  function spin(profile: number[][], n = 32) {
    const g = new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      n
    )
    // Keep an even texel density through the narrow beads of the pressing.
    const { uv } = g.attributes
    let along = 0
    for (let k = 0; k < profile.length; k++) {
      const [r, h] = profile[k]
      if (k) along += Math.hypot(r - profile[k - 1][0], h - profile[k - 1][1])
      for (let j = 0; j <= n; j++) uv.setY(j * profile.length + k, along)
    }
    return g
  }
  sheet(
    spin([
      [0.199, -0.026],
      [0.257, -0.014],
      [0.267, 0.013],
      [0.264, 0.041],
      [0.252, 0.056],
      [0.249, 0.121],
      [0.255, 0.129],
      [0.255, 0.143],
      [0.249, 0.151],
      [0.243, 0.391],
      [0.249, 0.398],
      [0.249, 0.411],
      [0.243, 0.419],
      [0.24, 0.499],
      [0.247, 0.504],
      [0.247, 0.522],
      [0.234, 0.531],
      [0.222, 0.538],
      [0.192, 0.574],
      [0.151, 0.589],
      [0.14, 0.595],
      [0.139, 0.613],
      [0.145, 0.618],
      [0.143, 0.632],
      [0.127, 0.635],
      [0.125, 0.615],
      [0.127, 0.541]
    ]),
    tin,
    2
  )
  sheet(new T.CircleGeometry(0.128, 32).rotateX(-Math.PI / 2).translate(0, 0.542, 0), 0x212624)
  const pour = (g: T.BufferGeometry) => g.applyQuaternion(turn).translate(root.x, root.y, 0)
  sheet(
    pour(
      spin(
        [
          [0.072, 0],
          [0.062, 0.129],
          [0.031, length - 0.157],
          [0.031, length - 0.066]
        ],
        14
      )
    ),
    tin,
    0.58
  )
  sheet(
    pour(
      spin(
        [
          [0.037, length - 0.164],
          [0.039, length - 0.131],
          [0.072, length - 0.071],
          [0.094, length - 0.021],
          [0.098, length - 0.019],
          [0.098, length - 0.005],
          [0.091, length],
          [0.073, length + 0.001]
        ],
        22
      )
    ),
    bronze,
    0.655
  )
  const face = (g: T.BufferGeometry) => pour(g.rotateX(-Math.PI / 2).translate(0, length, 0))
  sheet(face(new T.CircleGeometry(0.089, 24)), 0xb4935c, 0.251, 0.251)
  for (const [count, radius] of [
    [1, 0],
    [8, 0.025],
    [13, 0.049],
    [19, 0.072]
  ]) {
    for (let i = 0; i < count; i++) {
      const a = (i * 2 * Math.PI) / count
      const hole = new T.CircleGeometry(0.0045, 6).translate(
        Math.cos(a) * radius,
        Math.sin(a) * radius,
        0.0018
      )
      sheet(face(hole), 0x18180f, 0.04, 0.04)
    }
  }
  function hoop(points: number[][], painted: number, radius: number, segments = 14) {
    const path = new T.CatmullRomCurve3(points.map(([x, y, z = 0]) => new T.Vector3(x, y, z)))
    sheet(new T.TubeGeometry(path, segments, radius, 7), painted, path.getLength(), 0.11)
  }
  hoop(
    [
      [0.224, 0.412],
      [0.318, 0.471],
      [0.399, 0.462],
      [0.427, 0.37],
      [0.401, 0.268],
      [0.259, 0.114],
      [0.235, 0.108]
    ],
    rim,
    0.023
  )
  hoop(
    [
      [-0.23, 0.467],
      [-0.572, 0.44]
    ],
    rim,
    0.012,
    3
  )
  hoop(
    [
      [-0.231, 0.467],
      [-0.252, 0.479],
      [-0.262, 0.613],
      [-0.195, 0.745],
      [-0.097, 0.795],
      [0.097, 0.795],
      [0.195, 0.745],
      [0.262, 0.613],
      [0.252, 0.479],
      [0.231, 0.467]
    ],
    tin,
    0.015,
    24
  )
  hoop(
    [
      [-0.133, 0.781],
      [0, 0.801],
      [0.133, 0.781]
    ],
    bronze,
    0.028,
    8
  )
  for (const side of [-1, 1]) {
    sheet(
      new T.CylinderGeometry(0.037, 0.038, 0.023, 12).rotateZ(Math.PI / 2).translate(side * 0.248, 0.466, 0),
      bronze,
      0.21,
      0.08
    )
  }
  return mergeGeometries(shells)
}
