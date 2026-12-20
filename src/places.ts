import * as T from 'three'
import { Grid, Props, V, color, pick } from './geometry.ts'
import { frame, ground, nearby, piers, shop, shopPathZ, shopPoint, shrine, shrinePoint, type Point } from './map.ts'
import { lane } from './road.ts'

const wood = 0x734937,
  dark = 0x443938,
  red = 0xd83718,
  slate = 0x485363
const roofs = [slate, 0x646e77, 0x994e34, 0x414f59, 0x855045, 0x354457]

export function places(scene: T.Scene, props: Props) {
  function buildingFrame(x: number, y: number, z: number, angle: number) {
    return function box(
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
  }
  function house(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    angle = 0,
    roof = pick(roofs),
    open = false,
    frontGable = false
  ) {
    props.planting.reserve(x, z, Math.hypot(w, d) / 2 + 2)
    props.cover.terrain.clear(x, z, w / 2 + 0.5, d / 2 + 0.5, angle, true)
    const y = ground(x, z)
    const box = buildingFrame(x, y, z, angle)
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
    // The shop's ridge runs back from the street, leaving the gable above the awning.
    const roofBox = frontGable ? buildingFrame(x, y, z, angle + Math.PI / 2) : box
    if (frontGable) [w, d] = [d, w]
    const span = d / 2 + 1.6
    const rust = [0x994e34, 0x855045, 0xa25032].includes(roof)
    // Close the gable up to the ridge and expose the rafter ends.
    if (!open)
      for (let j = 0; j < 8; j++)
        roofBox(0, h + 0.155 + span * 0.04 * j, 0, w, span * 0.045, d * (1 - j / 8), 0xd9c4aa, 0, 'timber')
    for (let i = 0; i <= w; i += 1.35) roofBox(i - w / 2, h - 0.31, 0, 0.2, 0.26, span * 2, wood)
    for (const side of [-1, 1]) {
      roofBox(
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
      roofBox(0, h - 0.06, side * span, w + 2.7, 0.32, 0.4, dark)
    }
    roofBox(0, h + span * 0.35, 0, w + 3, 0.52, 0.62, roof)
    return box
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
    7
  )
  lane(scene, props, [shrinePoint(0, 36), shrinePoint(0, 0), shrinePoint(0, -24)], 5, 0xbda891)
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
    [340, 825],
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
  // A low cottage continues the row of village roofs up to the shop garden.
  house(206, 723, 15, 11, 5, -0.23, 0x855045)
  const storefront = house(shop.x, shop.z, 14, 11, 4.4, shop.yaw, slate, false, true)
  for (let x = piers[0].path[1][0]; x <= shop.x - 6; x += 3) props.planting.reserve(x, shopPathZ(x), 3)
  for (const d of [9, 13, 17]) props.planting.reserve(...shopPoint(3.6, d), 7.5)
  // Vertical cedar boards beneath the ridge.
  for (let i = -10; i <= 10; i++) {
    const height = 2.57 - Math.abs(i) * 0.22
    storefront(i * 0.63, 4.4 + height / 2, 5.56, 0.61, height, 0.13, i % 3 ? 0xe7d2bb : 0xcbb7a7, 0, 'timber')
  }
  // The awning only shades the glazed shopfront, leaving a bay for the bike.
  for (let i = -6; i <= 6; i++) {
    const stripe = i === 6 ? 0xb94f41 : i % 2 ? 0x6593ae : 0xf3e7cd
    const u = i * 0.72 - 1
    storefront(u, 3.46, 6.86, 0.72, 0.09, 3.1, stripe, 0.32)
    for (let j = -2; j <= 2; j++) {
      const drop = 0.34 - 0.02 * j * j
      storefront(u + j * 0.144, 2.99 - drop / 2, 8.31, 0.145, drop, 0.08, stripe)
    }
  }
  storefront(-1, 1.55, 5.64, 3.4, 2.6, 0.25, 0xffffff, 0, 'glass')
  storefront(-1, 0.17, 6.1, 4.2, 0.34, 1.1, 0xa5a498)
  for (const u of [-2.7, -1, 0.7]) storefront(u, 1.55, 5.8, 0.1, 2.6, 0.12, wood)
  for (const u of [-5.62, 3.62]) storefront(u, 3.35, 6.86, 0.08, 0.09, 3.1, dark, 0.32)
  for (let row = 0; row < 3; row++) {
    storefront(5.8, 0.24 + row * 0.48, 6.7, 1.16, 0.46, 1, dark)
    for (let i = 0; i < 3; i++)
      storefront(5.8, 0.085 + row * 0.48 + i * 0.16, 7.21, 1.16, 0.13, 0.08, 0xffe6c6, 0, 'timber')
  }
  // A dry stone edge follows the road past the neighbouring kitchen garden.
  for (let i = 0; i < 23; i++) {
    const x = 183 + 1.25 * i, z = 706 + 0.29 * (x - 183) + 0.45 * Math.sin(i * 0.4)
    const y = ground(x, z)
    props.place('boulder', x, y + 0.2, z, 1.65, 1.25 + 0.23 * Math.cos(i), 1.4, 0xc3bba4, i)
    if (i % 3 === 0) props.place('branch', x, y + 0.85, z + 1, 3.4, 2.4, 3, 0xa2c49c, i)
  }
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
    [162, 716],
    [190, 711],
    [466, 904],
    [448, 901],
    [157, 718],
    [393, 773],
    [321, 730],
    shrinePoint(10, 4)
  ]) {
    for (let i = -2; i <= 2; i++) {
      const u = x + i * 2
      props.place('hydrangea', u, ground(u, z) + 0.65, z, 2.9, 2, 2.5, 0xffffff, i)
    }
  }
  for (const i of [-6, -5, -4, 0.9, 4.7]) {
    const [x, z] = shopPoint(i, 7.4 + 0.37 * Math.sin(i))
    const base = ground(x, z)
    props.place('pole', x, base + 0.36, z, 0.75, 0.74, 0.75, i % 2 ? 0xb56039 : 0x344971)
    props.place(
      i === 4.7 ? 'sunflower' : i < 0 ? 'hydrangea' : 'wildflowers',
      x,
      base + 1.12,
      z,
      1.25,
      1.5,
      1.25,
      0xffffff,
      i
    )
  }
  // A step-through bicycle beside the shop door.
  const bike = new T.Group()
  const [bikeX, bikeZ] = shopPoint(...shop.bike)
  bike.scale.setScalar(0.7)
  bike.position.set(bikeX, ground(bikeX, bikeZ) + 0.69 * bike.scale.y, bikeZ)
  bike.rotation.y = shop.yaw
  const tire = new T.MeshBasicMaterial({ color: 0x1d2630 })
  const rim = new T.MeshLambertMaterial({ color: 0xd9dfe3 })
  const enamel = new T.MeshLambertMaterial({ color: 0x338eda })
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
  for (const y of [0.75, 0.94, 1.13]) tube(0.75, y, 1.47, y, 0.025, rim)
  for (let i = 0; i < 5; i++) tube(0.8 + i * 0.15, 0.75, 0.75 + i * 0.18, 1.13, 0.02, rim)
  scene.add(bike)
  // Footpaths run to the western jetty and the paired eastern landings.
  for (const { path } of piers) lane(scene, props, path, 4)
  for (const { x, z, end, boats } of piers) {
    for (let i = 0; i < 4; i++) props.place('timber', x, 0.13 + i * 0.22, z - 4 + i, 5, 0.3, 1.1, 0xf6e2d4)
    const count = Math.ceil((end - z) / 1.2)
    const pitch = (end - z) / count
    for (let i = 0; i < count; i++)
      props.place('timber', x, 0.95, z + pitch * (i + 0.5), 5, 0.44, pitch - 0.05, pick([0xe5cec1, 0xfff1de, 0xf3e7d2]))
    for (let i = z; i <= end; i += 8)
      for (const side of [-1, 1]) props.place('pole', x + side * 2.35, 0.2, i, 0.58, 3.7, 0.58, wood)
    for (let i = 0; i < 11; i++)
      props.place('timber', x - 1.9 + i * 1.18, 0.95, end + 2, 1.14, 0.44, 4, 0xe7d9ca)
    for (const dx of [-2.35, 3.9, 10.1])
      props.place('pole', x + dx, 0.2, end + 3.9, 0.58, 4.2, 0.58, wood)
    for (const { side, x: u, z: t } of boats) {
      const hull = new Grid(7)
      for (let j = 0; j <= 16; j++) {
        const f = j / 16,
          w = 1.84 * (1 - f ** 4 - 0.28 * (1 - f) ** 4)
        const y = 1.24 + 0.52 * f ** 4
        for (const [a, b, c] of [
          [-0.85, -0.15, 0xfffcf2],
          [-1, y - 0.21, 0x296898],
          [-1, y, 0xffffff],
          [0, y - 0.73, 0x537884],
          [1, y, 0xffffff],
          [1, y - 0.21, 0x296898],
          [0.85, -0.15, 0xfffcf2]
        ])
          hull.add(u + w * a, b, t - 5 + 10 * f, color(c))
      }
      hull.mesh(scene)
      // Close the flat stern at the mooring line.
      props.place('box', u, 0.52, t - 5, 2.48, 1.14, 0.12, 0xfffcf2)
      props.place('box', u, 1.13, t - 5, 2.66, 0.25, 0.17, 0x296898)
      props.place('box', u, 1.28, t - 5, 2.69, 0.06, 0.2, 0xffffff)
      const post = z + Math.floor((t - z - 6) / 8) * 8
      props.beam(new V(x + side * 2.35, 1.28, post), new V(u, 1.23, t - 5), 0.09, 0xccab86, true)
      for (const dz of [-2, 1.7]) props.place('box', u, 1.02, t + dz, 2.9, 0.18, 0.7, 0xecdfba)
      // One covered fishing launch and one open skiff at each landing.
      if (side > 0) {
        props.place('box', u, 0.94, t - 5.5, 0.46, 1.8, 0.48, slate)
        props.place('box', u, 1.74, t - 5.5, 0.8, 0.86, 1.04, 0x233141)
        for (const dx of [-1.45, 1.45])
          for (const dz of [-2.4, 1.4])
            props.place('pole', u + dx, 2.36, t + dz, 0.1, 2.44, 0.1, 0xe9eff0)
        props.place('box', u, 3.58, t - 0.5, 3.65, 0.39, 4.8, 0xfff1cc)
        props.place('box', u, 3.33, t - 0.5, 3.68, 0.13, 4.82, 0x296898)
      }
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

  // Build the gate, stair and hall on one axis facing the upper hairpin.
  const { x, z, yaw } = shrine
  const y = ground(x, z)
  house(...shrinePoint(0, -29), 15, 12, 7, yaw, slate)
  function ropePoint(i: number) {
    const [u, v] = shrinePoint(i * 0.5 - 5, 1)
    return new V(u, y + 7.9 - 1.08 * Math.sin((Math.PI * i) / 20), v)
  }
  for (let i = 0; i < 20; i++) {
    const p = ropePoint(i)
    props.beam(p, ropePoint(i + 1), 0.18, 0xedc98d, true)
    if (i === 5 || i === 10 || i === 15) {
      // Fold each paper streamer in the plane of the gate.
      for (let j = 0; j < 5; j++) {
        const tilt = j % 2 ? -0.88 : 0.6
        const fold = new T.Quaternion().setFromEuler(new T.Euler(0, yaw, tilt, 'YXZ'))
        const [u, v] = shrinePoint(i * 0.5 - 5 + j * 0.04, 1 + j * 0.027)
        props.place('box', u, p.y - 0.16 - j * 0.32, v, 0.34, 0.61, 0.026, 0xfffcf4, fold)
      }
    }
  }
  props.cover.terrain.clear(...shrinePoint(0, 12), 4.4, 6.6, yaw)
  for (let i = 0; i < 13; i++) {
    const [u, v] = shrinePoint(0, 18 - i)
    const level = ground(u, v)
    props.place('box', u, level - 0.25, v, 8.5, 1.15, 1.05, 0x686859, yaw)
    props.place('box', u, level + 0.34, v, 8.62, 0.07, 1.1, color(0xa6a292, 0.92 + 0.08 * Math.cos(i * 4)), yaw)
    for (const side of [-1, 1]) {
      const [bx, bz] = shrinePoint(side * 4.8, 18 - i)
      props.place('boulder', bx, level + 0.21, bz, 1.5, 1.4, 1.35, 0xc5d5ad)
      props.place('fern', bx, level + 0.48, bz, 2, 1.8, 2, 0xffffff, i)
    }
  }
  for (const side of [-1, 1]) {
    const [u, v] = shrinePoint(side * 5, 0)
    props.place('pole', u, y + 5, v, 1, 11, 1, red)
    props.place('pole', u, y + 0.85, v, 1.27, 2, 1.27, dark)
    // Stone lanterns at the top landing, with open windows beneath the caps.
    const [lx, lz] = shrinePoint(side * 6, 7)
    const base = ground(lx, lz)
    const stone = 0xaaa99b
    props.place('box', lx, base + 0.14, lz, 1.9, 0.9, 1.9, 0x777768, yaw)
    props.place('pole', lx, base + 1.1, lz, 0.86, 1.2, 0.86, stone)
    props.place('box', lx, base + 1.76, lz, 1.75, 0.32, 1.75, stone, yaw)
    for (const a of [-0.56, 0.56])
      for (const d of [-0.56, 0.56]) {
        const [px, pz] = shrinePoint(side * 6 + a, 7 + d)
        props.place('box', px, base + 2.35, pz, 0.24, 0.94, 0.24, stone, yaw)
      }
    for (let j = 0; j < 4; j++) {
      const span = 2.4 - j * 0.46
      props.place('box', lx, base + 2.9 + j * 0.17, lz, span, 0.18, span, 0x8c8d7e, yaw)
    }
    props.place('tuft', lx, base + 3.75, lz, 0.63, 0.71, 0.63, stone)
  }
  props.place('box', x, y + 8.1, z, 15, 0.85, 0.74, red, yaw)
  // The lintel flares upward at the ends, with a dark cap over the painted wood.
  for (let i = -4; i <= 4; i++) {
    const [u, v] = shrinePoint(i * 2, 0)
    const pitch = new T.Quaternion().setFromEuler(new T.Euler(0, yaw, i * 0.039, 'YXZ'))
    const rise = 0.039 * i * i
    props.place('box', u, y + 10.3 + rise, v, 2.08, 1.1, 1.2, red, pitch)
    props.place('box', u, y + 11 + rise, v, 2.09, 0.4, 1.5, 0x352f2d, pitch)
  }
  props.place('box', x, y + 9.3, z, 1.6, 2, 0.7, wood, yaw)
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
