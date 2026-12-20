import { buildLookout } from './lookout.ts'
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
import { sawmill } from './sawmill.ts'
import { buildShrine } from './shrine.ts'
import { builders } from './buildings.ts'
import * as T from 'three'
import { Grid, Props, V, color, pick } from './geometry.ts'
import { cherryPier, ground, piers, shop, shopPoint, shrinePoint } from './map.ts'
import { lane } from './road.ts'

const wood = 0x734937,
  dark = 0x443938,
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
  lane(scene, props, [shrinePoint(0, 42), shrinePoint(0, 0), shrinePoint(0, -24)], 5, 0xbda891)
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
  village(props)
  yards(props)
  const [, shopX, shopZ, shopWidth, shopDepth, shopAngle] = grocery
  const storefront = house(shopX, shopZ, shopWidth, shopDepth, 4.4, shopAngle, slate, false, 'shop')
  for (const d of [9, 13, 17]) props.planting.reserve(...shopPoint(-2.8, d), 7.5)
  props.planting.reserve(...shopPoint(shop.bike[0], 16), 6)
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
    [321, 730]
  ]) {
    for (let i = -2; i <= 2; i++) {
      const u = x + i * 2
      if (z>600 && onFootway(u,z,2.38)) continue
      props.place('hydrangea', u, ground(u, z) + 0.65, z, 2.9, 2, 2.5, 0xffffff, i)
    }
  }
  bicycle(props)
  forecourt(props)
  lane(scene, props, cherryPier.path, 4)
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

  buildLookout(props)
  buildShrine(props)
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
    [1021, 794]
  ])
    house(x, z, 16, 10, 5, 0.22)
  sawmill(props)

  powerLines(props)
  fittings(scene, props)
}
