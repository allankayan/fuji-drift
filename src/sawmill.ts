import * as T from 'three'
import { Grid, Props, V, color } from './geometry.ts'
import { castShade } from './light.ts'
import { margins, millAtlas, millNormal, tin } from './materials.ts'
import { frame, ground, millStacks, millApproach, nearby, roadProfile, smooth } from './map.ts'

// Local X follows the ridge, Z points out of the loading bay.
function workshop(props: Props, x: number, z: number, yaw: number, galvanized: boolean) {
  const half = galvanized ? 10.1 : 7.3
  const depth = 5,
    plate = 5.39,
    pitch = 0.54
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const base = ground(x, z)
  const point = (u: number, h: number, v: number) => new V(x + u * c + v * s, base + h, z - u * s + v * c)
  const roof = (v: number) => plate + (depth - Math.abs(v)) * pitch
  function member(
    u: number,
    h: number,
    v: number,
    w: number,
    height: number,
    d: number,
    light = 1,
    angle = 0,
    shape: 'timber' | 'lumber' | 'fitting' = 'timber'
  ) {
    const p = point(u, h, v)
    props.place(
      shape,
      p.x,
      p.y,
      p.z,
      w,
      height,
      d,
      color(0xfffdfb, light),
      new T.Quaternion().setFromEuler(new T.Euler(angle, yaw, 0, 'YXZ'))
    )
  }
  props.cover.terrain.clear(x, z, half + 1, depth + 1, yaw, true)
  props.planting.reserve(x, z, half + 1)
  castShade(x, z, half + 3, 0.92)
  props.contact(x, z, half * 1.4, 8, yaw)
  // Close the rear wall, then cut each end board to meet the pitched roof.
  member(0, plate / 2, -depth, 2 * half, plate, 0.18, 0.21)
  for (const end of [-1, 1]) {
    const u = half * end
    // Deep shade on the inside face of the gable.
    member(u - end * 0.12, plate * 0.5, 0, 0.05, plate, depth * 2, 0.37)
    for (let i = 0; i < 30; i++) {
      const v = ((i + 0.5) / 30 - 0.5) * depth * 2
      const h = roof(v) - 0.12
      member(
        u,
        h / 2 - 0.16,
        v,
        0.16 + 0.026 * Math.sin(i * 53),
        h + 0.32,
        depth / 15 - 0.009,
        2.21 + 0.31 * Math.sin(i * 19.68)
      )
    }
    for (const h of [0.3, plate - 0.23]) member(u + end * 0.08, h, 0, 0.24, 0.25, 10.3, 1.85)
    member(u + end * 0.09, plate * 0.5, 0, 0.23, plate, 0.28)
    member(u + end * 0.09, plate + 1.24, 0, 0.24, 2.95, 0.28)
  }
  // Ledger rails and the secondary frame remain visible between bundles.
  for (const side of [-1, 1]) {
    for (const h of [1.32, 3.64]) member(side * (half - 0.21), h, 0, 0.17, 0.16, depth * 2, 0.86)
    member(side * (half - 0.25), 2.64, -1.7, 0.25, 5.32, 0.26, 0.94)
  }
  const bays = galvanized ? 2 : 1
  for (let k = 0; k <= bays; k++) {
    const u = half * ((2 * k) / bays - 1)
    member(u, plate - 0.29, 0, 0.31, 0.32, 10.75)
    for (const side of [-1, 1]) {
      member(u, plate * 0.5 - 0.16, side * depth, 0.39, plate + 0.32, 0.42, 1.81)
      member(u, roof(2.7) - 0.2, side * 2.7, 0.28, 0.29, 6.65, 1, side * Math.atan(pitch))
      member(u, plate - 1.11, side * 4.26, 0.24, 0.24, 2.3, 0.85, -side * 0.83)
      // Diagonal knees and the pegs through their tenons.
      if (Math.abs(u + side * 2) < half) {
        props.beam(point(u, plate - 1.87, depth), point(u + side * 1.69, plate - 0.25, depth), 0.238, 0x806950)
        member(u + side * 1.47, plate - 0.47, depth + 0.13, 0.08, 0.08, 0.09, 0.19, 0, 'fitting')
      }
    }
  }
  for (const side of [-1, 1]) {
    member(0, plate - 0.26, side * depth, half * 2 + 0.71, 0.34, 0.3, 1.85)
    for (let i = 0; i < 4; i++) {
      const v = side * (0.15 + 1.67 * i)
      member(0, roof(v) - 0.24, v, half * 2 + 1.34, 0.16, 0.17, 0.76, side * Math.atan(pitch))
    }
    const rafters = Math.round((2 * half) / 1.26)
    for (let i = 0; i <= rafters; i++)
      member(
        (half + 0.54) * ((2 * i) / rafters - 1),
        roof(2.95) - 0.11,
        side * 2.95,
        0.139,
        0.18,
        6.93,
        1.06,
        side * Math.atan(pitch)
      )
  }
  // Overlapping corrugated sheets. The flutes continue to the cut edge
  // so their undersides and the narrow shadows under the lip read in profile.
  const metal = new T.MeshPhongMaterial({
    map: galvanized ? millAtlas : tin.map,
    normalMap: galvanized ? millNormal : tin.normalMap,
    normalScale: new T.Vector2(0.47, 0.47),
    vertexColors: true,
    side: T.DoubleSide,
    shininess: 18,
    specular: 0x454345
  })
  const panels = galvanized ? 10 : 8
  const sheet = new Grid(49)
  for (const side of [-1, 1]) {
    for (let i = 0; i < panels; i++) {
      // Washer heads along the overlap and the lower purlin.
      for (const edge of [2.91, 5.63]) {
        for (let fastener = 0; fastener < 3; fastener++) {
          const u = (half + 0.93) * ((2 * (i + fastener / 3)) / panels - 1)
          const p = point(u, roof(edge) + (edge < 3 ? 0.109 : 0.056), side * edge)
          props.place('peg', p.x, p.y, p.z, 0.062, 0.047, 0.062, 0x68594d)
        }
      }
      for (let j = 0; j < 2; j++) {
        sheet.startStrip()
        for (const row of [0, 1]) {
          const v = side * (j * 2.97 + row * 3.04)
          for (let k = 0; k <= 48; k++) {
            const t = side < 0 ? 1 - k / 48 : k / 48
            const u = (half + 0.93) * ((2 * (i + t)) / panels - 1)
            const ripple = 0.029 * Math.cos(t * 24 * Math.PI)
            const p = point(u, roof(v) + ripple + 0.065 - j * 0.048 + 0.018 * Math.sin(u * 1.88), v)
            const light = (1.34 + 0.18 * Math.cos(i * 12.16 + j * 4.1)) * (j && !row ? 0.74 : 1)
            sheet.add(
              p.x,
              p.y,
              p.z,
              color(galvanized ? 0xf9fcff : 0xfff3ed, light),
              galvanized ? 0.515 + 0.47 * t : 0.41 * t + i * 0.33,
              galvanized ? 0.52 + 0.45 * row : 0.86 * row + j * 0.53
            )
          }
        }
      }
    }
    for (const end of [-1, 1])
      member(end * (half + 0.83), roof(2.94) - 0.08, side * 2.94, 0.17, 0.24, 7.08, 1.18, side * Math.atan(pitch))
  }
  const skin = sheet.mesh(props.details, metal)
  skin.castShadow = true
  skin.layers.enable(1)
  // A shaded lining behind the rafters catches the ambient occlusion
  // under the deep overhang.
  for (const side of [-1, 1])
    member(0, roof(2.84) - 0.09, side * 2.84, half * 2 + 1.24, 0.058, 6.41, 0.31, side * Math.atan(pitch))
  const ridge = point(0, roof(0) + 0.07, 0)
  props.place(
    'pole',
    x,
    ridge.y,
    z,
    0.33,
    2 * half + 2,
    0.33,
    0x999390,
    new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), new V(c, 0, -s))
  )

  // Drying bundles rest on crossed spacers. Break up the ends of the
  // courses, leaving daylight between bundles and a dark aisle behind.
  for (let i = 0; i < 3; i++) {
    const u = (i - 1) * half * 0.64,
      w = half * 0.53
    const levels = i === 1 ? 3 : 5
    for (let j = 0; j < levels; j++) {
      const h = 0.65 * j,
        v = (i === 1 ? -0.56 : 1.94) + 0.51 * Math.sin(5 * i + 2)
      for (const t of [-1, 1]) member(u + t * w * 0.35, h + 0.08, v, 0.17, 0.16, 3.54, 0.8)
      member(
        u + 0.14 * Math.sin(j * 4),
        h + 0.393,
        v,
        w + 0.24 * Math.cos(i + j * 3),
        0.47,
        3.16,
        0.74 - 0.048 * j,
        0,
        'lumber'
      )
      member(u, h + 0.6, v + 1.62, w + 0.25 * Math.sin(i + j), 0.067, 0.14, 0.91, 0, 'lumber')
    }
  }
}

// Place each round between the pair below. A slight taper, staggered cuts
// and small diameter differences break the otherwise regular honeycomb.
function stack(props: Props, x: number, z: number, yaw: number, length: number, size: number, rows: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const base = props.cover.terrain.elevation(x, z)
  const point = (u: number, v: number) => new V(x + u * c + v * s, base, z - u * s + v * c)
  const half = size * 3.5
  if (rows === 5) {
    // Three shorter offcuts lie between the end stakes and the apron.
    for (let i = 0; i < 3; i++) {
      const p = point(-length / 2 + 1.94, half + (i === 0 ? 0.72 : i === 1 ? 1.34 : 1.03))
      const q = new T.Quaternion().setFromEuler(new T.Euler(i * 3.1, yaw, -Math.PI / 2, 'YXZ'))
      const y = props.cover.terrain.elevation(p.x, p.z)
      props.place('sawlog', p.x, y + (i === 2 ? 0.84 : 0.29), p.z, 0.63, 4.2 + 0.25 * i, 0.64, 0xf6e6db, q)
    }
    for (const v of [-2.48, 2.41, 4.31]) {
      const p = point(-length * 0.5 - 0.33, v)
      props.place(
        'timber',
        p.x,
        base + (v > 4 ? 0.56 : 0.91),
        p.z,
        0.29,
        v > 4 ? 1.56 : 2.48,
        0.24,
        color(0xfffcf3, 2.2),
        new T.Quaternion().setFromEuler(new T.Euler(0.097, yaw, 0.127, 'YXZ'))
      )
    }
  }
  props.contact(x, z, length * 0.8, half * 1.52, yaw)
  props.cover.terrain.clear(x, z, length / 2, half, yaw)
  props.planting.reserve(x, z, half + 1)
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < 7 - j; i++) {
      const r = i * 43 + j * 107 + x
      const dia = size * (1.013 + 0.059 * Math.sin(r))
      const p = point(0.22 * Math.cos(21 * r), size * (i - 3 + j * 0.5))
      const roll = new T.Quaternion().setFromEuler(new T.Euler(r, yaw, -Math.PI / 2 + 0.006 * Math.sin(r), 'YXZ'))
      const light = 0.83 + j * 0.092 + 0.24 * Math.cos(11 * r)
      props.place(
        'sawlog',
        p.x,
        p.y + size * (0.465 + j * 0.851 + 0.022 * Math.sin(r)),
        p.z,
        dia,
        length + 0.33 * Math.cos(r),
        dia,
        color(0xfff8e9, light),
        roll
      )
    }
  }
  for (const side of [-1, 1]) {
    for (const t of [-0.42, -0.21, 0.12, 0.4]) {
      const p = point(length * t, side * (half + 0.08))
      const h = size * (rows - 0.97 + 0.46 * Math.sin(p.x * 13))
      const lean = new T.Quaternion().setFromEuler(new T.Euler(side * 0.055, yaw, 0.118 * Math.sin(p.x), 'YXZ'))
      props.place('timber', p.x, base + h * 0.5 - 0.23, p.z, 0.32, h + 0.46, 0.27, color(0xfff6e5, 2.3), lean)
      props.contact(p.x, p.z, 0.55, 0.55)
    }
  }
}

export function sawmill(props: Props) {
  workshop(props, 887.2, 133.65, -0.13, false)
  workshop(props, 910.6, 141.3, -0.31, true)
  for (const { x, z, yaw, length, diameter, rows } of millStacks) stack(props, x, z, yaw, length, diameter, rows)
  tarpaulin(props, 895.35, 141.2)
  shavings(props, 882.7, 141.73)
  marginsOfYard(props)
}

// Tension over the four corners pulls creases out to the free hem.
// Use a high exponent at the top to wrap a rectangular stack of boards.
function tarpaulin(props: Props, x: number, z: number) {
  const base = ground(x, z)
  const grid = new Grid(97)
  for (let j = 0; j <= 22; j++) {
    const top = Math.min(1, j / 6),
      fall = Math.max(0, (j - 6) / 16)
    for (let i = 0; i <= 96; i++) {
      const t = (i * Math.PI) / 48
      const a = Math.cos(t),
        b = Math.sin(t)
      const radius = top / Math.pow(a ** 8 + b ** 8, 1 / 8)
      const fold = 0.084 * Math.sin(19 * t + 2 * fall) + 0.04 * Math.sin(31 * t - fall) + 0.06 * Math.sin(7 * t + fall)
      const skirt = fall * (0.37 + 0.54 * b * b + 0.23 * Math.sin(t * 5)) + fold * (0.48 + fall)
      const u = radius * a * (2.1 + skirt),
        v = radius * b * (1.34 + skirt)
      const hem = 0.48 * smooth(-a, 0.22, 1) + 0.14 * Math.sin(4 * t) + 0.06 * Math.cos(23 * t)
      const h = 2.92 - 0.23 * top ** 3 + 0.42 * fold * top + (hem - 2.61) * fall
      grid.add(
        x + u - 0.32 * v,
        base + h,
        z + v + 0.32 * u,
        color(0xcbe2ff, 1.91 + fold * 2 - 0.25 * fall),
        0.75 + 0.034 * u + 0.105 * fall * a,
        0.75 + 0.055 * v + 0.117 * fall * b
      )
    }
  }
  grid.mesh(
    props.details,
    new T.MeshPhongMaterial({
      map: margins,
      vertexColors: true,
      side: T.DoubleSide,
      shininess: 32,
      specular: 0x626778
    })
  ).castShadow = true
  for (let i = 0; i < 5; i++) props.place('lumber', x, base + 0.28 + 0.51 * i, z, 3.98, 0.49, 2.4, 0xc0ad9c, -0.31)
  for (const d of [-0.35, 0.15])
    props.place(
      'timber',
      x - 2.17 + d,
      base + 1.04,
      z + 1.19,
      0.18,
      2.56 + d,
      0.14,
      color(0xffebce, 2.4),
      new T.Quaternion().setFromEuler(new T.Euler(-0.27, -0.23, -0.37))
    )
  props.contact(x, z, 3.51, 2.83, -0.31)
}

function shavings(props: Props, x: number, z: number) {
  const grid = new Grid(57)
  for (let j = 0; j <= 44; j++) {
    for (let i = 0; i <= 56; i++) {
      const u = (i - 28) * 0.14,
        v = (j - 22) * 0.14
      const r = Math.hypot(u * 0.84, v)
      const rough =
        0.086 * Math.sin(u * 4 + v) * Math.cos(3 * v) + 0.059 * Math.cos(52 * i + 35 * j) + 0.045 * Math.sin(i * j * 3)
      const h = 1.92 - r * 0.69 + rough + 0.09 * Math.sin(2 * u - v)
      grid.add(
        x + u,
        props.cover.terrain.elevation(x + u, z + v) + h,
        z + v,
        color(0xffefd7, 1.01 + 0.44 * smooth(h, 0, 0.8) + rough),
        0.515 + (0.47 * Math.abs((i % 14) - 7)) / 7,
        0.017 + (0.466 * Math.abs((j % 12) - 6)) / 6
      )
    }
  }
  grid.mesh(
    props.details,
    new T.MeshLambertMaterial({
      map: millAtlas,
      normalMap: millNormal,
      normalScale: new T.Vector2(0.47, 0.47),
      vertexColors: true
    })
  ).castShadow = true
  props.contact(x, z, 4.6, 3.5, 0, 0.49)
}

function marginsOfYard(props: Props) {
  let seed = 937
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const terrain = props.cover.terrain
  for (const [x, z] of [
    [864, 146.9],
    [866, 147],
    [872, 146],
    [882, 147],
    [888, 151],
    [894, 153],
    [902, 156],
    [905, 157],
    [920, 160]
  ]) {
    for (let i = 0; i < 10; i++) {
      const a = x + rand() * 2.2 - 1.1,
        b = z + rand() * 1.5 - 0.75
      if (nearby(a, b).d < 6.32) continue
      const h = 0.49 + 0.43 * rand()
      props.place(
        i % 3 ? 'meadow' : 'daisies',
        a,
        terrain.elevation(a, b) + h * 0.41,
        b,
        1.53 * h,
        h,
        1.6 * h,
        0xfffed8,
        i
      )
    }
  }
  for (const [x, z] of [
    [864.7, 147],
    [866, 146.8],
    [874.4, 145.5],
    [893, 151.6],
    [900, 155],
    [921, 157],
    [922, 159]
  ]) {
    for (let i = 0; i < 7; i++) {
      const u = x + 0.71 * Math.sin(71 * i),
        v = z + 0.61 * Math.cos(21 * i)
      const h = (x > 917 ? 2.45 : 0.89) + 0.14 * Math.sin(i)
      props.place(
        i % 2 ? 'wildflowers' : 'daisies',
        u,
        terrain.elevation(u, v) + h * 0.41,
        v,
        h * 1.52,
        h,
        h * 1.52,
        0xfffee4,
        i
      )
    }
  }
  for (const [x, z, r] of [
    [863.4, 146.55, 1.74],
    [863, 146, 1.5],
    [870, 162, 2],
    [873, 163, 1.73],
    [875, 164, 2.2],
    [878, 164.5, 1.82],
    [881, 165, 1.55],
    [884, 166, 2.3]
  ]) {
    props.place('riverStone', x, terrain.elevation(x, z) - 0.16, z, r * 1.28, r * 1.47, r, 0xfff6b8, x)
    for (let i = 0; i < 9; i++) {
      const a = x + rand() * 3 - 1.5,
        b = z + rand() * 2.2 - 1.1
      props.place(i % 3 ? 'fern' : 'daisies', a, terrain.elevation(a, b) + 0.36, b, 1.56, 1.23, 1.44, 0xf6ffd5, i)
    }
  }
  // A low mossy rock face on the inside shoulder follows the road grade.
  for (let i = 0; i < 76; i++) {
    const section = frame(millApproach + 10 + i * 0.34)
    const { x, z } = section.offset(8.13 + rand() * 0.87)
    const h = (0.93 + rand() ** 2 * 1.42) * (0.55 + 0.45 * Math.sin(i * 0.051))
    const y = terrain.elevation(x, z)
    props.place('riverStone', x, y + 0.32, z, 1.84, h * 1.5, 1.56, 0xe8ecbf, i)
    props.place(i % 5 ? 'fern' : 'daisies', x, y + 0.42 * h + 0.47, z, 1.72, 0.92, 1.34, 0xe4f6b2, i)
    const foot = section.offset(6.96 + rand() * 0.47)
    props.cover.add(foot.x, foot.z, i % 5 ? 'leaves' : 'daisy', 0.48 + 0.38 * rand())
  }
  // Loose gravel thrown clear of the wheel paths and collected at the edges.
  for (let i = 0; i < 1600; i++) {
    const s = millApproach - 2 + rand() * 53
    const d = (rand() < 0.52 ? 6.46 - rand() ** 2 * 2.7 : rand() * 5.8) * (rand() < 0.56 ? -1 : 1)
    const p = frame(s).offset(d)
    const r = (0.024 + 0.098 * rand() ** 3) * (0.63 + 0.46 * smooth(Math.abs(d), 3.5, 5))
    props.place(
      'tuft',
      p.x,
      p.y + roadProfile(s, d) + 0.003,
      p.z,
      r,
      0.7 * r,
      1.32 * r,
      [0x62584f, 0x9b8f89, 0xe9ded2, 0xfdf6da][i % 4],
      i
    )
  }
  for (let i = 0; i < 1750; i++) {
    const x = 861 + rand() * 55,
      z = 140 + rand() * 23
    if (nearby(x, z).d < 6.4) continue
    const size = 0.04 + rand() ** 3 * 0.17
    props.place(
      'tuft',
      x,
      terrain.elevation(x, z),
      z,
      size,
      0.66 * size,
      size * 1.41,
      i % 3 === 0 ? 0x736355 : 0xb1a293,
      i
    )
  }
  for (const [x, z, r] of [
    [864, 146, 3.6],
    [870, 146, 3],
    [883, 145, 1.7],
    [900, 153, 3.6],
    [910, 160, 2.7],
    [921, 157, 6]
  ]) {
    for (let i = 0; i < 160; i++) {
      const u = x + r * (rand() * 2 - 1),
        v = z + r * (rand() * 2 - 1)
      if (nearby(u, v).d < 6.15) continue
      props.cover.add(u, v, i % 13 === 0 ? 'daisy' : i % 4 ? 'grass' : 'leaves', 0.17 + rand() * 0.46)
    }
  }
}
