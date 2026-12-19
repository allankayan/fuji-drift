import * as T from 'three'
import { Grid, Props, V, color, pick } from './geometry.ts'
import { frame, ground, nearby, shore, type Point } from './map.ts'
import { lane } from './road.ts'

const wood = 0x734937,
  dark = 0x443938,
  red = 0xd83718,
  slate = 0x485363
const roofs = [slate, 0x646e77, 0x994e34, 0x414f59, 0x855045, 0x354457]

export function places(scene: T.Scene, props: Props) {
  function house(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    angle = 0,
    roof = pick(roofs),
    open = false
  ) {
    props.planting.reserve(x, z, Math.hypot(w, d) / 2 + 2)
    props.cover.terrain.clear(x, z, w / 2 + 0.5, d / 2 + 0.5, angle, true)
    const y = ground(x, z)
    function box(
      u: number,
      v: number,
      t: number,
      b: number,
      a: number,
      l: number,
      c: number,
      pitch = 0,
      finish: 'box' | 'timber' | 'glass' | 'tile' | 'tin' = 'box'
    ) {
      const rot = new T.Quaternion().setFromEuler(new T.Euler(pitch, angle, 0, 'YXZ'))
      props.place(
        finish,
        x + u * Math.cos(angle) + t * Math.sin(angle),
        y + v,
        z + t * Math.cos(angle) - u * Math.sin(angle),
        b,
        a,
        l,
        c,
        rot
      )
    }
    box(0, -2.16, 0, w + 1, 5, d + 1, 0x8e877b)
    if (!open) {
      box(0, h / 2, 0, w, h, d, pick([0xc3b9b6, 0xe6d7ce, 0xfffff8, 0xdebfac]), 0, 'timber')
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const u = (i - 2) * w * 0.18
          box(u, h * 0.53, side * d * 0.5, w * 0.16, h * 0.53, 0.13, 0xeef4ff, 0, 'glass')
          box(u, h * 0.53, side * (d * 0.5 + 0.08), 0.11, h * 0.56, 0.13, wood)
        }
        box(0, h * 0.22, side * d * 0.5, w, 0.24, 0.35, dark)
        box(side * w * 0.5, h * 0.56, 0, 0.24, h * 0.4, d * 0.54, dark)
        for (let i = -1; i <= 1; i++)
          box(
            side * (w * 0.5 + 0.15),
            h * 0.56,
            i * d * 0.163,
            0.12,
            h * 0.34,
            d * 0.14,
            0xc3dae9,
            0,
            'glass'
          )
        box(side * w * 0.5, h * 0.17, 0, 0.36, 0.25, d, dark)
        box(side * w * 0.5, h * 0.87, 0, 0.36, 0.25, d, dark)
        box(0, h * 0.79, side * d * 0.5, w, 0.27, 0.39, dark)
      }
    }
    for (const i of [-1, 1])
      for (const j of [-1, 1]) box(i * w * 0.49, h / 2, j * d * 0.49, 0.42, h, 0.42, dark)
    const span = d / 2 + 1.6
    const rust = [0x994e34, 0x855045, 0xa25032].includes(roof)
    // Close the gable up to the ridge and expose the rafter ends.
    if (!open)
      for (let j = 0; j < 8; j++)
        box(0, h + 0.155 + span * 0.04 * j, 0, w, span * 0.045, d * (1 - j / 8), 0xd9c4aa, 0, 'timber')
    for (let i = 0; i <= w; i += 1.35) box(i - w / 2, h - 0.31, 0, 0.2, 0.26, span * 2, wood)
    for (const side of [-1, 1]) {
      box(
        0,
        h + span * 0.16,
        (side * span) / 2,
        w + 2.6,
        0.47,
        span * 1.07,
        0xffffff,
        side * 0.34,
        rust ? 'tin' : 'tile'
      )
      box(0, h - 0.06, side * span, w + 2.7, 0.32, 0.4, dark)
    }
    box(0, h + span * 0.35, 0, w + 3, 0.52, 0.62, roof)
  }
  lane(
    scene,
    props,
    [
      [130, 614],
      [86, 596],
      [32, 582],
      [-100, 570]
    ],
    7,
    0x616667
  )
  lane(
    scene,
    props,
    [
      [262, 517],
      [308, 529],
      [355, 537],
      [417, 545],
      [450, 545]
    ],
    6
  )
  lane(
    scene,
    props,
    [
      [398, 749],
      [396, 792],
      [381, 840],
      [338, 855],
      [279, 858]
    ],
    6
  )
  lane(
    scene,
    props,
    [
      [443, 755],
      [426, 819],
      [449, 878],
      [462, 916]
    ],
    5
  )
  lane(
    scene,
    props,
    [
      [518, 763],
      [509, 823],
      [528, 917]
    ],
    4
  )
  lane(
    scene,
    props,
    [
      [330, 724],
      [355, 700],
      [407, 678],
      [464, 661],
      [525, 668],
      [562, 712]
    ],
    4
  )
  lane(
    scene,
    props,
    [
      [969, 231],
      [948, 306],
      [998, 411],
      [942, 505],
      [992, 648],
      [990, 723]
    ],
    3.5
  )
  lane(
    scene,
    props,
    [
      [989, 412],
      [884, 437],
      [831, 515],
      [906, 654],
      [876, 761]
    ],
    3
  )
  lane(
    scene,
    props,
    [
      [876, 157],
      [907, 135],
      [990, 139],
      [1030, 163]
    ],
    7
  )
  const village: Point[] = [
    [178, 746],
    [197, 778],
    [254, 731],
    [277, 804],
    [303, 789],
    [311, 671],
    [402, 647],
    [393, 824],
    [450, 851],
    [475, 738],
    [501, 697],
    [519, 859],
    [505, 786],
    [555, 822],
    [574, 792],
    [244, 682],
    [252, 753],
    [273, 685],
    [330, 648],
    [376, 681],
    [426, 655],
    [483, 674],
    [522, 690],
    [386, 704],
    [449, 714],
    [509, 729],
    [547, 737],
    [280, 769],
    [329, 753],
    [370, 764],
    [359, 791],
    [411, 775],
    [462, 791],
    [487, 809],
    [537, 806],
    [476, 836],
    [413, 859],
    [485, 870],
    [550, 869],
    [317, 694],
    [264, 846],
    [535, 835],
    [489, 897]
  ]
  village.forEach(([x, z], i) =>
    house(x, z, 17 + (i % 4) * 2, 12 + (i % 3) * 2, i % 3 ? 6 : 9, ((i % 7) - 3) * 0.14)
  )
  house(447, 896, 14, 20, 7, -0.29, slate)
  house(472, 897, 14, 20, 6, -0.29, slate)
  const shop = ground(340, 825)
  house(340, 825, 30, 17, 7, 0.64, slate)
  for (let i = -6; i <= 6; i++) {
    props.place(
      'box',
      346.57 + i * 1.604,
      ground(340, 825) + 5,
      833.82 - i * 1.194,
      2,
      0.22,
      6,
      i === -6 ? red : i % 2 ? 0x3287bd : 0xfff9e4,
      new T.Quaternion().setFromEuler(new T.Euler(0.29, 0.64, 0, 'YXZ'))
    )
    props.place(
      'box',
      348.24 + i * 1.604,
      ground(340, 825) + 3.8,
      836.07 - i * 1.194,
      2,
      0.76,
      0.15,
      i === -6 ? red : i % 2 ? 0x3287bd : 0xfff9e4,
      0.64
    )
  }
  props.place('glass', 345.24, shop + 2.1, 832, 4.2, 3.8, 0.47, 0xffffff, 0.64)
  props.place('box', 346, shop + 0.22, 833, 5.4, 0.42, 2, 0xa5a498, 0.64)
  house(564, 754, 9, 4, 3.8, 0, slate, true)
  props.place('box', 564, ground(564, 754) + 1, 754, 7, 0.55, 1, wood)

  props.place('timber', 564, ground(564, 754) + 1.85, 752, 9, 3.8, 0.22, 0xe9ded2)
  props.place('box', 567, ground(564, 754) + 2, 752.2, 1.2, 1.5, 0.04, 0xfff9cd)
  for (let i = 0; i < 7; i++)
    props.place('box', 567, ground(564, 754) + 2.5 - i * 0.17, 752.24, 0.94, 0.045, 0.02, i ? 0x536671 : red)
  // Small garden plots and boundary hedges around the village.
  for (const [x, z] of [
    [214, 651],
    [344, 681],
    [246, 805],
    [176, 773],
    [404, 628],
    [343, 582],
    [85, 712]
  ]) {
    for (let row = 0; row < 8; row++)
      for (let i = 0; i < 14; i++) {
        const u = x + i * 2 - 14,
          v = z + row * 3 - 12
        props.place('branch', u, ground(u, v) + 0.24, v, 2.6, 1.75, 2, pick([0xa3ce8b, 0xb9da87, 0xf2ea97]))
      }
    for (let i = -5; i <= 5; i++) {
      const u = x + i * 3
      props.place('branch', u, ground(u, z - 15) + 0.85, z - 15, 4.7, 3.8, 3, 0xa2c49c)
    }
  }
  for (const [x, z] of [
    [401, 897],
    [431, 885],
    [505, 803],
    [458, 712],
    [489, 728],
    [297, 828],
    [320, 855],
    [242, 745],
    [343, 844],
    [361, 828],
    [466, 904],
    [448, 901],
    [334, 851],
    [393, 773],
    [321, 730],
    [411, 555]
  ]) {
    for (let i = -2; i <= 2; i++) {
      const u = x + i * 2
      props.place('hydrangea', u, ground(u, z) + 0.65, z, 2.9, 2, 2.5, 0xffffff, i)
    }
  }
  for (const i of [-8, -6, -5, 8, 9, 10]) {
    const x = 347.6 + i * 0.802,
      z = 835.6 - i * 0.597
    props.place('pole', x, shop + 0.64, z, 1.18, 1.2, 1.18, i % 2 ? 0xb56039 : 0x344971)
    props.place(
      i === 9 ? 'sunflower' : i < 0 ? 'hydrangea' : 'wildflowers',
      x,
      shop + 1.79,
      z,
      2.1,
      2.2,
      2.1,
      0xffffff,
      i
    )
  }
  // A step-through bicycle beside the shop door.
  const bike = new T.Group()
  bike.position.set(351, shop + 0.69, 835)
  bike.rotation.y = 0.64
  const tire = new T.MeshBasicMaterial({ color: 0x1d2630 })
  const rim = new T.MeshLambertMaterial({ color: 0xd9dfe3 })
  const enamel = new T.MeshLambertMaterial({ color: 0x2974af })
  function tube(x: number, y: number, u: number, v: number, r: number, material: T.Material) {
    const part = new T.Mesh(new T.CylinderGeometry(r, r, Math.hypot(u - x, v - y), 6), material)
    part.position.set((x + u) / 2, (y + v) / 2, 0.05)
    part.rotation.z = Math.atan2(x - u, v - y)
    bike.add(part)
  }
  for (const x of [-1, 1]) {
    for (const [r, m] of [
      [0.62, tire],
      [0.55, rim]
    ] as const) {
      const wheel = new T.Mesh(new T.TorusGeometry(r, r === 0.62 ? 0.07 : 0.025, 6, 28), m)
      wheel.position.x = x
      bike.add(wheel)
    }
    for (let j = 0; j < 12; j++)
      tube(x, 0, x + 0.56 * Math.sin((j * Math.PI) / 6), 0.56 * Math.cos((j * Math.PI) / 6), 0.011, rim)
  }
  for (const [x, y, u, v] of [
    [-1, 0, -0.34, 0.73],
    [-1, 0, 0, -0.08],
    [0, -0.08, -0.42, 1],
    [0, -0.08, 0.65, 0.78],
    [1, 0, 0.53, 1.18]
  ])
    tube(x, y, u, v, 0.052, enamel)
  tube(-0.66, 1, -0.16, 1, 0.083, tire)
  tube(0.55, 1.18, 0.19, 1.24, 0.04, rim)
  scene.add(bike)
  // Piers follow the shoreline. The first one is in line with the alley camera.
  for (const x of [463, 347, 529]) {
    const z = shore(x) - 5,
      end = z + (x === 463 ? 70 : 52)
    for (let i = 0; i < 4; i++) props.place('timber', x, 0.13 + i * 0.22, z - 4 + i, 5, 0.3, 1.1, 0xf6e2d4)
    for (let i = z; i < end; i += 1.2)
      props.place('timber', x, 0.95, i, 5, 0.44, 1.15, pick([0xe5cec1, 0xfff1de, 0xf3e7d2]))
    for (let i = z; i <= end; i += 8)
      for (const side of [-1, 1]) props.place('pole', x + side * 2.35, 0.2, i, 0.58, 3.7, 0.58, wood)
    props.place('box', x + 4, 0.91, end, 13, 0.4, 4, wood)
    for (const side of [-1, 1]) {
      const t = z + 14 + (side + 1) * 5,
        u = x + side * 6.5
      const hull = new Grid(7)
      for (let j = 0; j <= 16; j++) {
        const f = j / 16,
          w = 1.84 * (1 - f ** 4 - 0.28 * (1 - f) ** 4)
        const y = 1.24 + 0.52 * f ** 4
        for (const [a, b, c] of [
          [-0.85, 0.08, 0xfffcf2],
          [-1, y - 0.21, 0x296898],
          [-1, y, 0xffffff],
          [0, y - 0.73, 0x537884],
          [1, y, 0xffffff],
          [1, y - 0.21, 0x296898],
          [0.85, 0.08, 0xfffcf2]
        ])
          hull.add(u + w * a, b, t - 5 + 10 * f, color(c))
      }
      hull.mesh(scene)
      // Close the flat stern at the mooring line.
      props.place('box', u, 0.52, t - 5, 2.48, 1.14, 0.12, 0xfffcf2)
      props.place('box', u, 1.13, t - 5, 2.66, 0.25, 0.17, 0x296898)
      props.place('box', u, 1.28, t - 5, 2.69, 0.06, 0.2, 0xffffff)
      props.beam(new V(x + side * 2.35, 1.28, z + 8), new V(u, 1.23, t - 5), 0.09, 0xccab86, true)
      for (const dz of [-2, 1.7]) props.place('box', u, 1.02, t + dz, 2.9, 0.18, 0.7, 0xecdfba)
    }
  }

  house(467, 157, 13, 9, 5, 0, slate, true)
  props.place('box', 467, 132.8, 157, 9, 0.48, 1.6, wood)
  for (let x = 428; x < 490; x += 4) {
    if (x > 457 && x < 469) continue
    const a = ground(x, 169),
      b = ground(x + 4, 169)
    props.place('box', x, a + 0.4, 169, 0.25, 1.65, 0.25, wood)
    props.beam(new V(x, a + 1, 169), new V(x + 4, b + 1, 169), 0.2, wood)
  }
  for (let i = 0; i < 20; i++) {
    const a = (Math.PI * i) / 20,
      b = (Math.PI * (i + 1)) / 20
    const l = new V(416, ground(417, 545) + 7.9 - 1.08 * Math.sin(a), 540 + i * 0.5)
    props.beam(
      l,
      new V(416, ground(417, 545) + 7.9 - 1.08 * Math.sin(b), 540 + (i + 1) * 0.5),
      0.18,
      0xedc98d,
      true
    )
    if (i % 3 === 2) props.place('box', 416, l.y - 0.52, l.z, 0.1, 1, 0.39, 0xfffcf4, 0.25)
  }
  house(446, 545, 15, 12, 7, -Math.PI / 2, slate)
  for (let i = 0; i < 13; i++) {
    const x = 399 + i
    const level = ground(x, 545)
    props.place('box', x, level - 0.25, 545, 1.05, 1.15, 8.5, 0x939390)
    props.place('box', x, level + 0.34, 545, 1.1, 0.07, 8.62, 0xc0bcab)
    for (const side of [-1, 1]) {
      props.place('boulder', x, level + 0.21, 545 + side * 4.8, 1.5, 1.4, 1.35, 0xc5d5ad)
      props.place('fern', x, level + 0.48, 545 + side * 5.2, 2, 1.8, 2, 0xffffff, x)
    }
  }
  const y = ground(417, 545)
  for (const side of [-1, 1]) {
    props.place('pole', 417, y + 5, 545 + side * 5, 1, 11, 1, red)
    props.place('pole', 417, y + 0.85, 545 + side * 5, 1.27, 2, 1.27, dark)
    props.place('box', 406, ground(406, 545) + 1, 545 + side * 5, 1.1, 2.4, 1.1, 0x8c897e)
    props.place('box', 406, ground(406, 545) + 2.4, 545 + side * 5, 1.8, 0.4, 1.8, slate)
  }
  props.place('box', 417, y + 8.1, 545, 0.74, 0.85, 15, red)
  props.place('box', 417, y + 10.3, 545, 1.2, 1.1, 17, red)
  props.place('box', 417, y + 11, 545, 1.5, 0.4, 18, dark)
  props.place('box', 417, y + 9.3, 545, 0.7, 2, 1.6, wood)
  for (const [x, z] of [
    [1299, 495],
    [1317, 501],
    [1004, 369],
    [1090, 481],
    [1270, 516],
    [1237, 520],
    [1021, 770],
    [786, 827],
    [985, 523],
    [925, 553],
    [1151, 660],
    [1155, 754],
    [1043, 782],
    [714, 749]
  ])
    house(x, z, 16, 10, 5, 0.22)
  for (const [x, z] of [
    [884, 131],
    [924, 141],
    [965, 154]
  ]) {
    for (const side of [-1, 1]) {
      props.place('stake', x + 2, ground(x, z) + 1.4, z + 3.3 + side * 4.2, 0.54, 4, 0.54, 0xf2e5c4)
      props.place('stake', x + 15, ground(x, z) + 1.4, z + 3.3 + side * 4.2, 0.54, 4, 0.54, 0xf2e5c4)
    }
  }
  for (const x of [909, 973]) {
    const z = x === 909 ? 112 : 122
    for (let i = 0; i < 9; i++)
      props.place('timber', x, ground(x, z) + 0.55 + i * 0.35, z, 17, 0.29, 5, 0xffebc8)
    props.place('box', x + 12, ground(x, z) + 1.2, z, 4, 2.4, 6, 0x227ab6)
  }
  house(912, 112, 36, 16, 8, -0.12, 0xa25032, true)
  house(972, 122, 34, 17, 8, -0.17, 0x557886, true)
  for (const [x, z] of [
    [886, 132],
    [924, 141],
    [965, 154]
  ])
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 6 - j; i++) {
        const p = new V(x, ground(x, z) + 0.64 + j * 1.08, z + i * 1.31 + j * 0.65)
        props.beam(p, p.clone().add(new V(17, 0, 0)), 1.28, wood, true)
        props.beam(p, p.clone().add(new V(-0.1, 0, 0)), 1.13, 0xe2aa62, true)
      }

  // Poles and gently sagging paired wires.
  for (const [x, z, run, side] of [
    [581, 768, 535, 1],
    [1284, 474, 95, -1],
    [1210, 487, 351, 1],
    [1110, 730, 387, 1]
  ]) {
    const start = nearby(x, z).s
    let prev: T.Vector3 | undefined
    for (let i = 0; i < run; i += 44) {
      const p = frame(start + i).offset(side * (side < 0 ? 17 : 11))
      props.planting.reserve(p.x, p.z, 2.5)
      p.y = ground(p.x, p.z) + 10
      props.place('pole', p.x, p.y - 5, p.z, 0.38, 11, 0.38, 0x53463b)
      props.place('box', p.x, p.y, p.z, 0.26, 0.23, 3, wood)
      if (prev)
        for (const offset of [-1.25, 1.25]) {
          let a = prev.clone().add(new V(0, 0, offset))
          for (let j = 1; j <= 8; j++) {
            const t = j / 8,
              b = prev
                .clone()
                .lerp(p, t)
                .add(new V(0, -5 * t * (1 - t), offset))
            props.beam(a, b, 0.055, 0x252731)
            a = b
          }
        }
      prev = p
    }
  }
}
