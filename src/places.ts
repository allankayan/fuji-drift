import { onFootway } from './gardens.ts'
import { landing } from './landing.ts'
import { bicycle } from './bicycle.ts'
import { awning, forecourt } from './market.ts'
import { drainage } from './drainage.ts'
import { gardenGates, shelter, bulletin, postbox } from './street.ts'
import { yards } from './yards.ts'
import { lanes, grocery } from './lots.ts'
import { village } from './village.ts'
import { fittings, powerLines } from './utilities.ts'
import { builders, portico } from './buildings.ts'
import * as T from 'three'
import { Grid, Props, V, color, pick } from './geometry.ts'
import { ground, piers, shop, shopPathZ, shopPoint, shrine, shrinePoint } from './map.ts'
import { lane } from './road.ts'

const wood = 0x734937,
  dark = 0x443938,
  red = 0xd83718,
  slate = 0x485363

export function places(scene: T.Scene, props: Props) {
  const house = builders(props)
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
  for (const [points, width] of lanes) lane(scene, props, points, width, 0xf6f1e5, true)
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
  village(props)
  yards(props)
  const [, shopX, shopZ, shopWidth, shopDepth, shopAngle] = grocery
  const storefront = house(shopX, shopZ, shopWidth, shopDepth, 4.4, shopAngle, slate, false, 'shop')
  for (let x = piers[0].path[1][0]; x <= shop.x - 6; x += 3) props.planting.reserve(x, shopPathZ(x), 3)
  for (const d of [9, 13, 17]) props.planting.reserve(...shopPoint(3.6, d), 7.5)
  // A glazed grocery, with display cases on the left and sliding doors
  // on the right. Recess the panes behind the thick sill and door posts.
  storefront(-1, 1.82, 5.55, 9.12, 2.96, 1, 0xffffff, 0, 'store')
  storefront(-1, 3.37, 5.74, 9.46, 0.21, 0.38, wood)
  storefront(-3.28, 0.88, 5.7, 4.59, 0.102, 0.3, wood)
  storefront(-1, 0.245, 6.11, 9.5, 0.23, 1.09, 0x948f81)
  for (const u of [-5.59, -1, 3.59]) storefront(u, 1.82, 5.66, 0.19, 3.07, 0.27, dark)
  for (const u of [-4.43, -3.28, -2.14, 1.28]) storefront(u, 1.99, 5.61, 0.062, 2.53, 0.1, wood)
  // A small stock window and a planter occupy the last bay beside the canopy.
  storefront(5, 2.14, 5.56, 2.31, 2.32, 1, 0xf6ebdf, 0, 'display')
  for (const s of [-1, 1]) {
    storefront(5 + s * 1.16, 2.13, 5.66, 0.12, 2.43, 0.2, wood)
    storefront(5, 2.14 + s * 1.16, 5.71, 2.53, 0.13, 0.34, wood)
    storefront(5 + s * 0.41, 2.59, 5.64, 0.058, 1.36, 0.08, wood)
  }
  storefront(5, 1.89, 5.68, 2.38, 0.094, 0.22, wood)
  // The awning only shades the glazed shopfront, leaving a bay for the bike.
  awning(props)
  for (const u of [-5.72, 3.72]) {
    storefront(u, 3.35, 6.86, 0.08, 0.09, 3.1, dark, 0.32)
    storefront(u, 2.52, 6.91, 0.044, 0.056, 2.91, 0x514b43, -0.3)
  }
  for (let row = 0; row < 3; row++) {
    storefront(5.8, 0.24 + row * 0.48, 6.7, 1.16, 0.46, 1, dark)
    for (let i = 0; i < 3; i++)
      storefront(5.8, 0.085 + row * 0.48 + i * 0.16, 7.21, 1.16, 0.13, 0.08, 0xffe6c6, 0, 'timber')
  }
  // A dry stone edge follows the road past the neighbouring kitchen garden.
  for (let i = 0; i < 23; i++) {
    const x = 183 + 1.25 * i,
      z = 706 + 0.29 * (x - 183) + 0.45 * Math.sin(i * 0.4)
    const y = ground(x, z)
    props.place('boulder', x, y + 0.2, z, 1.65, 1.25 + 0.23 * Math.cos(i), 1.4, 0xc3bba4, i)
    if (i % 3 === 0) props.place('branch', x, y + 0.85, z + 1, 3.4, 2.4, 3, 0xa2c49c, i)
  }
  drainage(props)
  landing(props)
  gardenGates(props)
  postbox(props)
  shelter(props)
  bulletin(props, 340, 717, -0.95)
  bulletin(props, 449, 765, 3.55)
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
    [501, 803],
    [458, 712],
    [489, 728],
    [297, 828],
    [320, 861],
    [242, 745],
    [162, 716],
    [190, 711],
    [470, 901],
    [444, 900],
    [157, 718],
    [389, 773],
    [321, 730],
    shrinePoint(10, 4)
  ]) {
    for (let i = -2; i <= 2; i++) {
      const u = x + i * 2
      if (z>600 && onFootway(u,z,2.38)) continue
      props.place('hydrangea', u, ground(u, z) + 0.65, z, 2.9, 2, 2.5, 0xffffff, i)
    }
  }
  bicycle(props)
  forecourt(props)
  // Footpaths run to the western jetty and the paired eastern landings.
  for (const { path } of piers) lane(scene, props, path, 4)
  for (const { x, z, end, boats } of piers) {
    for (let i = 0; i < 4; i++) props.place('timber', x, 0.13 + i * 0.22, z - 4 + i, 5, 0.3, 1.1, 0xf6e2d4)
    const count = Math.ceil((end - z) / 0.58)
    const pitch = (end - z) / count
    for (let i = 0; i < count; i++)
      props.place(
        'timber',
        x,
        0.95,
        z + pitch * (i + 0.5),
        5,
        0.44,
        pitch - 0.05,
        pick([0xe5cec1, 0xfff1de, 0xf3e7d2])
      )
    for (let i = z; i <= end; i += 8)
      for (const side of [-1, 1]) {
        const u = x + side * 2.35
        // Hemp line sags between the piles, with a gap at the mooring.
        if (i + 8 <= end && !boats.some(boat => boat.side === side && Math.abs(boat.z - i - 4) < 8)) {
          let a = new V(u, 1.83, i)
          for (let k = 1; k <= 8; k++) {
            const b = new V(u, 1.83 - 0.39 * Math.sin((Math.PI * k) / 8), i + k)
            props.beam(a, b, 0.055, 0xb0936a, true)
            a = b
          }
        }
        props.place('stake', u, 0.2, i, 0.6, 3.7, 0.6, 0xd4cabe)
        for (const height of [1.32, 1.42, 1.52]) props.place('pole', u, height, i, 0.53, 0.093, 0.53, 0xab9a80)
        props.place('pole', u, 2.06, i, 0.42, 0.045, 0.42, 0x7d7a74)
      }
    for (let i = 0; i < 11; i++) props.place('timber', x - 1.9 + i * 1.18, 0.95, end + 2, 1.14, 0.44, 4, 0xe7d9ca)
    for (const dx of [-2.35, 3.9, 10.1]) props.place('pole', x + dx, 0.2, end + 3.9, 0.58, 4.2, 0.58, wood)
    for (const { side, x: u, z: t } of boats) {
      const hull = new Grid(7)
      for (const dx of [-1, 1]) {
        // Timber gunwales follow the flare of the hull.
        let prev
        for (let j = 0; j <= 16; j++) {
          const f = j / 16
          const v = new V(u + dx * 1.84 * (1 - f ** 4 - 0.28 * (1 - f) ** 4), 1.25 + 0.52 * f ** 4, t - 5 + 10 * f)
          if (prev) props.beam(prev, v, 0.108, 0x765741, true)
          prev = v
        }
      }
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
      for (const dx of [-1, 1]) {
        for (const dz of [-3.1, 0.4, 2.4]) {
          const f = (dz + 5) / 10
          const edge = 1.84 * (1 - f ** 4 - 0.28 * (1 - f) ** 4)
          props.place('pole', u + dx * (edge + 0.12), 0.76, t + dz, 0.29, 0.88, 0.29, 0xedece3)
          props.place('pole', u + dx * (edge + 0.12), 1.2, t + dz, 0.22, 0.11, 0.22, 0x304459)
        }
      }
      for (const dz of [-2, 1.7]) props.place('box', u, 1.02, t + dz, 2.9, 0.18, 0.7, 0xecdfba)
      // One covered fishing launch and one open skiff at each landing.
      if (side > 0) {
        props.place('box', u, 0.94, t - 5.5, 0.46, 1.8, 0.48, slate)
        props.place('box', u, 1.74, t - 5.5, 0.8, 0.86, 1.04, 0x233141)
        for (const dx of [-1.45, 1.45])
          for (const dz of [-2.4, 1.4]) props.place('pole', u + dx, 2.36, t + dz, 0.1, 2.44, 0.1, 0xe9eff0)
        props.place('box', u, 3.58, t - 0.5, 4.1, 0.14, 5.7, 0xfff1cc)
        props.place('box', u, 3.47, t - 0.5, 4.14, 0.13, 5.73, 0x296898)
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
  portico(house(...shrinePoint(0, -29), 15, 12, 7, yaw, slate, false, 'shrine'))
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
    for (const dy of [1.82, 2.04, 7.67, 8.59, 9.68]) props.place('pole', u, y + dy, v, 1.14, 0.11, 1.14, 0x472d23)
    props.place('pole', u, y + 0.19, v, 1.79, 0.61, 1.79, 0x716c5c)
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
    props.place('boulder', lx, base + 3.75, lz, 0.63, 0.71, 0.63, stone)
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
    for (let i = 0; i < 9; i++) props.place('timber', x, ground(x, z) + 0.55 + i * 0.35, z, 17, 0.29, 5, 0xffebc8)
    // Stacked lumber under the open trusses and a corrugated rear wall.
    const base = ground(x, z)
    for (let u = -13; u < 16; u += 4.5)
      props.place('timber', x + u, base + 3.46, z - 6 + u * 0.14, 4.52, 6.98, 0.2, 0xb39f92, -0.14)
    for (let u = -13; u <= 13; u += 6.5) {
      const p = new V(x + u, base, z + 6 + u * 0.14)
      props.place('box', p.x, base + 4, p.z, 0.3, 8, 0.31, 0x523d2e)
      for (const side of [-1, 1])
        props.beam(
          p.clone().add(new V(0, 5.66, 0)),
          p.clone().add(new V(side * 2, 7.88, side * 0.28)),
          0.22,
          0x654130
        )
    }
    for (let i = 0; i < 5; i++)
      props.place('box', x + 11, base + 0.24 + i * 0.52, z, 3.8, 0.489, 5.82, i % 2 ? 0x836048 : 0xa98562)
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
        const roll = new T.Quaternion().setFromEuler(new T.Euler(0, 0, -Math.PI / 2))
        const cut = 0.56 * Math.sin(341 * i + 67 * j + x)
        props.place('log', p.x + 8.5 + cut, p.y, p.z, 1.28, 17, 1.28, 0xffe6cf, roll)
      }

  powerLines(props)
  fittings(scene, props)
}
