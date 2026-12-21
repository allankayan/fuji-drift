import { channelInset, channelEdge, channelWidth } from './channels.ts'
import type { GrassMap } from './grass.ts'
import { at, bridges, length, frame, ground, lookout, millEdge, inPaddy, nearby, river, shore, shrine, shrinePoint, width } from './map.ts'

export function field(x: number, z: number) {
  const u = x + 0.35 * z + 13 * Math.sin(0.024 * z),
    v = z - 0.31 * x + 12 * Math.sin(0.026 * x)
  const i = Math.floor(u / 95),
    j = Math.floor(v / 66)
  const crop = (i * 13 + j * 23 + 100) % 7
  if (
    x > 736 + 22 * Math.sin(z * 0.03) &&
    x < 1370 + 35 * Math.cos(z * 0.047) &&
    z > 260 + 40 * Math.cos(x * 0.023) &&
    z < 736 + 23 * Math.sin(0.04 * x) &&
    u - i * 95 > 6 &&
    v - j * 66 > 6
  ) {
    if ((x > 984 && x < 1125 && z < 356) || (x > 965 && x < 1060 && z > 542 && z < 625) || crop === 0)
      return 0xffc526
    return [0, 0x68b79c, 0x9fc63c, 0x80ae2e, 0x629838, 0xb8ce41, 0x81b750][crop]
  }
}

// Forest limits follow the north-shore painting. Leave the eastern terraces,
// village gardens, lookout and logging apron open.
export function woodland(x: number, z: number) {
  if (x > 75 && x < 121 && z > 520 && z < 580) return true
  if (x > 75 && x < 754 && z > 557 + 39 * Math.cos(x * 0.033) && (x < 540 || z > 639)) return false
  if (z > 557 && Math.abs(x - river(z)) < 35) return false
  if (x >= 754 && z > 225 + 50 * Math.cos(x * 0.023) && x < 1360 + 40 * Math.sin(z * 0.023)) return false
  if (Math.hypot((x - 463) * 0.55, z - 148) < 33) return false
  if (millEdge(x, z) < 4) return false
  if (x > 338 && x < 398 && z > 275 && z < 327) return false
  return true
}

// Does daylight reach the lower branches from a clearing?
export function woodlandEdge(x: number, z: number) {
  return !woodland(x, z) || !woodland(x + 15, z) || !woodland(x - 15, z) ||
    !woodland(x, z + 15) || !woodland(x, z - 15)
}

export const cherryStart = nearby(975, 715).s
export const cherryRun = 230
type Species = 'cedar' | 'maple' | 'cherry'
type Site = { x: number; z: number; y: number }
export type Tree = Site & { h: number; species: Species; angle: number; detail: boolean }

// Index the actual lane samples, building footprints and poles as they are built.
// Also reserve space between roots so scattered trees cannot double up.
export class Planting {
  banks: Site[] = []
  private clearings = new Map<number, { x: number; z: number; radius: number }[]>()
  private key(x: number, z: number) {
    return Math.floor(x / 12) + 1024 * Math.floor(z / 12)
  }
  reserve(x: number, z: number, radius: number) {
    const site = { x, z, radius }
    for (let i = x - radius; i < x + radius + 12; i += 12)
      for (let j = z - radius; j < z + radius + 12; j += 12) {
        const key = this.key(i, j)
        if (!this.clearings.has(key)) this.clearings.set(key, [])
        this.clearings.get(key)!.push(site)
      }
  }
  occupied(x: number, z: number) {
    return this.clearings.get(this.key(x, z))?.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < p.radius ** 2)
  }
}

export function forest(plan: Planting) {
  // A separate repeatable stream keeps the map stable when unrelated props change.
  let seed = 34
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const trees: Tree[] = []
  const sin = Math.sin(shrine.yaw), cos = Math.cos(shrine.yaw)
  function add(x: number, z: number, h: number, species: Species, angle = random() * 2 * Math.PI, bankY?: number) {
    if (shore(x) - z < 8 || Math.abs(x - river(z)) < width(z) + 7 || inPaddy(x, z) || plan.occupied(x, z)) return
    // A trunk at the hairpin can hide a whole gatepost from the chase camera.
    const dx = x - shrine.x, dz = z - shrine.z
    const downhill = dx * sin + dz * cos
    if (downhill > -1 && downhill < 40 && Math.abs(dx * cos - dz * sin) < 10) return
    const road = nearby(x, z)
    if (road.d < 9 || (road.d > 14 && field(x, z))) return
    const y = bankY ?? ground(x, z, road)
    // On the downhill side, wide maple crowns can reach back across the road
    // at car height even with the roots well clear of the shoulder.
    if (species === 'maple' && road.d < 7 + 0.75 * h && y + 0.27 * h < road.y + 4) return
    const detail =
      road.d < 42 || (Math.abs(x - shrine.x) < 60 && Math.abs(z - shrine.z) < 45) || species === 'cherry'
    trees.push({ x, z, y, h, species, angle, detail })
    plan.reserve(x, z, species === 'cherry' ? 8 : Math.max(3, h * 0.15))
  }

  // The left shoulder of the current S-bends, with the forks leaning inland.
  for (const [s, setback, h] of [
    [0, 12, 14],
    [16, 11, 14],
    [33, 10.5, 16],
    [54, 9.6, 14],
    [74, 10.3, 14],
    [94, 10.7, 16],
    [117, 12, 13],
    [133, 16, 15],
    [156, 17, 15],
    [177, 14, 14],
    [198, 13, 15],
    [221, 16, 14]
  ]) {
    const { offset, right } = frame(cherryStart + s)
    const p = offset(-setback)
    add(p.x, p.z, h, 'cherry', Math.atan2(right.z, right.x) + 1.35 * (random() - 0.5))
  }
  for (const { x, y, z } of plan.banks) add(x, z, 22 + random() * 9, 'cedar', undefined, y)
  // Keep the gate clear on the climb to the lookout.
  add(...shrinePoint(18, -4), 18, 'cherry')
  for (const [across, downhill] of [
    [-16, 16],
    [-19, 9],
    [-15, 2],
    [-19, -10],
    [-12, -16],
    [-17, -29],
    [-11, -41],
    [0, -46],
    [12, -43],
    [18, -32],
    [16, -18],
    [24, -12],
    [27, -4]
  ])
    add(...shrinePoint(across, downhill), (downhill < -40 ? 62 : 29) + random() * 6, 'cedar')

  for (const [x, z] of [
    [1097, 705],
    [410, 781],
    [587, 719],
    [535, 627],
    [399, 602],
    [781, 764],
    [790, 813],
    [849, 802],
    [742, 831],
    [307, 600],
    [320, 874],
    [1102, 748],
    [1248, 736],
    [375, 758],
    [308, 690],
    [443, 737],
    [533, 792],
    [293, 731],
    [563, 780],
    [425, 560],
    [315, 846],
    [491, 875],
    [165, 739],
    [550, 847],
    [1076, 718],
    [317, 891],
    [198, 746],
    [548, 787],
    [572, 874],
    [553, 684],
    [1251, 732],
    [1291, 742],
    [1057, 723],
    [1038, 723],
    [562, 829],
    [1303, 728]
  ])
    add(x, z, 16 + random() * 6, 'cherry')
  for (const [x, z] of [
    [104, 729],
    [205, 764],
    [234, 828],
    [271, 819],
    [290, 745],
    [225, 674],
    [313, 618],
    [409, 600],
    [365, 640],
    [527, 641],
    [460, 628],
    [559, 671],
    [461, 684],
    [492, 790],
    [381, 810],
    [535, 892],
    [304, 841],
    [405, 808],
    [510, 853],
    [373, 868],
    [762, 752],
    [719, 858],
    [878, 829],
    [1076, 815],
    [1161, 756],
    [1179, 754],
    [1068, 675],
    [987, 567],
    [965, 496],
    [981, 390],
    [455, 510],
    [371, 521],
    [363, 559],
    [330, 547],
    [315, 516],
    [350, 554],
    [408, 516],
    [431, 565]
  ]) {
    for (let i = 0; i < 4; i++) add(x + random() * 11 - 5, z + random() * 10 - 5, 8 + random() * 8, 'maple')
  }

  for (const [x, z,h] of [
    [1286, 493, 9.8],
    // Keep the crown over the loft, clear of the torii on the descent.
    [1270.3, 502.1, 10.1],
    [1312, 470, 6.7],
    [1290, 518]
  ])
    add(x, z, h ?? 9, 'cherry')

  // Deciduous crowns frame the lake without
  // overlapping the summit. The roots stay outside the rail.
  add(1320.7,455.8,19.1,'maple',2.4)
  add(1315,465,13,'cedar',.22)
  add(1240,509,19,'cedar',1.9)

  // Outer trees behind the rail at the cedar hairpin.
  const bend = nearby(365, 330).s
  for (const [s, d, h] of [
    [-2, 19, 26],
    [12, 12, 31],
    [22, 14, 30],
    [30, 12, 30],
    [36, 17, 26],
    [44, 15, 26],
    [60, 16, 29],
    [66, 11, 33],
    [73, 15, 29],
    [79, 19, 31],
    [88, 18, 30]
  ]) {
    const p = frame(bend + s).offset(d)
    add(p.x, p.z, h, 'cedar')
  }

  // Frame the bridge abutments and the shaded side of the logging apron.
  for (const [x, z, h] of [
    [625, 201, 30],
    [630, 203, 26],
    [619, 197, 27],
    [625, 224, 31],
    [631, 230, 25],
    [728, 202, 32],
    [737, 195, 30],
    [725, 228, 27],
    [731, 236, 29],
    [867, 168, 13],
    [873, 168, 11],
    [878, 164.85, 10.2],
    [881, 174, 13],
    [863, 138, 25],
    [875, 131, 23],
    [872, 126, 28],
    [880, 119, 39],
    [888, 119, 35],
    [896, 122, 42],
    [903, 123, 32],
    [913, 126, 38],
    [920, 129, 36],
    [927, 132, 32],
    [931, 144, 43],
    [943, 150, 40],
    [952, 159, 38],
    [932, 154, 38],
    [452, 552, 35],
    [460, 548, 34],
    [468, 554, 33],
    [477, 549, 33]
  ])
    add(x, z, h, 'cedar', x + z)
  // Isolated shade trees over the sunflowers and lower bridge approach.
  for (const [x, z] of [
    [1217, 492],
    [734, 785]
  ]) {
    const { offset, right } = frame(nearby(x, z).s + 10)
    const p = offset(-10.6)
    add(p.x, p.z, 17, 'maple', Math.atan2(right.z, right.x))
  }

  // The field margins on the uphill side of Cherry Lane.
  for (let x = 795; x < 958; x += 4)
    for (let z = 635; z < 722; z += 5) {
      if (field(x, z) || nearby(x, z).d < 21 || random() < 0.38) continue
      add(x, z, 10 + random() * 11, random() < 0.46 ? 'maple' : 'cedar')
    }

  for (let i = 0; i < 32000; i++) {
    const x = random() * 1920 - 235,
      z = random() * 1150 - 230
    if (!woodland(x, z) || shore(x) - z < 19) continue
    if (Math.abs(x - shrine.x) < 48 && Math.abs(z - shrine.z) < 32) continue
    const { d, s } = nearby(x, z)
    if (d < 12 || (d < 20 && random() < 0.56)) continue
    const cedar = random() < (x < 755 ? 0.83 : 0.71)
    let h = (cedar ? 22 : 13) + random() * 14 + 3 * Math.sin(x * 0.1)
    // Keep the near (southern) edge of the switchbacks readable from above.
    if (d < 32 && z > at(s).z) h = Math.min(h, d * 1.16)
    // Follow the descending sightline below the lookout instead of cutting
    // a rectangular hole through the woods all the way down to the hairpin.
    if (x > 414 && x < 535 && z > 164 && z < 277) {
      h = Math.min(h, 134 - (z - 146) * 0.39 - ground(x, z))
      if (h < 6) continue
    }
    add(x, z, h, cedar ? 'cedar' : 'maple')
  }
  // Small deciduous groups on the riverbanks and between cultivated plots.
  for (let i = 0; i < 2000; i++) {
    const x = random() * 1450,
      z = random() * 820
    if (shore(x) - z < 12 || nearby(x, z).d < 15) continue
    if (
      Math.abs(Math.abs(x - river(z)) - width(z) - 16) < 11 ||
      (x > 741 && z > 270 && z < 730 && random() < 0.36)
    )
      add(x, z, 7 + random() * 9, 'maple')
  }
  // Tall trunks on the outside of the switchbacks. Keep the sightline
  // from the shrine approach to the torii and the lookout itself open.
  for (let i = 0; i < 2500; i++) {
    const x = 25 + random() * 400,
      z = 135 + random() * 360
    const { d } = nearby(x, z)
    if (d < 9.5 || d > 65 || !woodland(x, z)) continue
    if (Math.abs(x - shrine.x) < 38 && Math.abs(z - shrine.z) < 23) continue
    if (x > 375 && z < 260) continue
    add(x, z, 32 + random() * 17, 'cedar')
  }
  for (const [x, z] of [
    [189, 218],
    [202, 211],
    [157, 211],
    [171, 166],
    [154, 168],
    [133, 181],
    [445, 765],
    [479, 746],
    [505, 772]
  ])
    add(x, z, z > 600 ? 18 : 42, z > 600 ? 'maple' : 'cedar')
  // A spreading maple on the lakeside verge casts a broken shadow
  // over the approach to Cherry Lane.
  add(1006, 744, 19, 'maple')
  // A tall canopy behind the hall and young maples in the gaps
  // below the cedar crowns at the sides of the clearing.
  for (const [across, down, h] of [
    [-12, 24, 42], [-9, -32, 54], [4, -30, 59], [12, -32, 51],
    [-12, 9, 39], [-10, -5, 37], [11, -7, 33], [28, 8, 39],
    [-20, 1, 15], [-14, -5, 12], [-24, -14, 14], [-15, -23, 18],
    [13, -16, 15], [21, -24, 14], [28, -5, 14], [36, 6, 16], [27, 11, 11],
    [16, -14, 9], [9, -2, 8], [-25, 13, 11], [-31, 2, 14], [-32, -8, 17], [42, 2, 17]
  ]) add(...shrinePoint(across, down), h, h > 25 ? 'cedar' : 'maple')

  // A low band of regrowth below the downhill hairpin opens a window
  // to Fuji. Keep mature trees at the sides of the cutting.
  for (const tree of trees) {
    // Let the two piers and the lower river show between cedar stands.
    // The growing valley width leaves the hairpin and farms untouched.
    const south = tree.z - lookout.z
    if (south > 20 && south < 485 && tree.species !== 'cherry') {
      const edge = Math.abs(tree.x - lookout.x - 0.28 * south) - 0.42 * south
      const top = lookout.level + 1.3 - 0.231 * south + Math.max(0, edge) * 0.78 + 2.7 * Math.sin(tree.x)
      tree.h = Math.min(tree.h, Math.max(4, top - tree.y))
    }
    // The treetops drop below the distant ridge beyond the mill bend.
    const east = tree.x - 856
    if (east > 0 && east < 50 && tree.z > 165 && tree.z < 197) {
      tree.h = Math.min(tree.h, 0.68 * (tree.z - 154))
    }
    if (east > 28 && east < 350 && tree.z < 300) {
      const edge = Math.abs(tree.z - 154 - 0.306 * east) - 0.135 * east
      const top = 119 + 0.046 * east + 1.37 * Math.max(0, edge) + 2 * Math.sin(tree.x)
      tree.h = Math.min(tree.h, Math.max(4, top - tree.y))
    }
    const dz = tree.z - 230
    if (dz < 16 || dz > 235 || tree.species === 'cherry') continue
    const edge = Math.abs(tree.x - 173 - 0.07 * dz) - 0.23 * dz
    if (edge < 6) {
      const top = 106 - 0.15 * dz + 0.93 * edge + 3 * Math.sin(tree.x)
      tree.h = Math.min(tree.h, Math.max(4, top - tree.y))
    }
  }
  return trees
}

export type Cover = 'grass' | 'sedge' | 'plume' | 'leaves' | 'daisy' | 'buttercup' | 'puff' | 'blue'

// These banks face long, open sightlines across the fields and river.
// Keep each one in its own batch so only the visible slopes need drawing.
type Bank = { left: number; right: number; top: number; bottom: number; step: number; reach: number; scale?: number }
export const banks = {
  farm:     { left: 1216, right: 1292, top: 513, bottom: 541, step: .26, reach: 225 },
  orchard:  { left: 192,  right: 277,  top: 546, bottom: 604, step: .30, reach: 225 },
  cedars:   { left: 336,  right: 389,  top: 222, bottom: 260, step: .42, reach: 151 },
  upstream: { left: 678,  right: 724,  top: 102, bottom: 181, step: .39, reach: 225 },
  ridge:    { left: 927,  right: 1028, top: 229, bottom: 261, step: .45, reach: 540, scale: 1.22 },
  forest:   { left: 1371, right: 1458, top: 289, bottom: 389, step: .43, reach: 225, scale: 1.45 },
  granary:  { left: 980,  right: 1090, top: 353, bottom: 404, step: .32, reach: 380 },
  pasture:  { left: 820,  right: 942,  top: 311, bottom: 470, step: .46, reach: 540, scale: 1.6 },
  cottage:  { left: 916,  right: 1014, top: 470, bottom: 550, step: .35, reach: 380 },
  bridge:   { left: 644,  right: 704,  top: 729, bottom: 775, step: .29, reach: 151, scale: .68 }
}

export function plantBank(
  bank: Bank,
  soil: GrassMap,
  add: (x: number, y: number, z: number, height: number, dx: number, dy: number, dz: number, kind: Cover) => void
) {
  const { left, right, top, bottom, step, scale = 1 } = bank
  let seed = 1237
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = left; i < right; i += step)
    for (let j = top; j < bottom; j += step) {
      const x = i + random() * step, z = j + random() * step
      if (!soil.canPlant(x, z, .8)) continue
      const dx = soil.elevation(x + .25, z) - soil.elevation(x - .25, z)
      const dz = soil.elevation(x, z + .25) - soil.elevation(x, z - .25)
      const grade = Math.hypot(dx, dz) * 2
      // The steepest fill has over twice the surface area per ground cell.
      // Keep every tuft there and break up the edges on the shallower toes.
      const edge = Math.min(x - left, right - x, z - top, bottom - z)
      if (random() > Math.min(1, edge / 3) * Math.min(1, (grade - .22) * .65)) continue
      if (inPaddy(x, z) || field(x, z) === 0xffc526 || Math.abs(x - river(z)) < width(z) + 7) continue
      const patch = Math.sin(.47 * x + .21 * z) + .62 * Math.cos(.77 * z - .37 * x)
      const shaded = woodland(x, z)
      const h = (.59 + .93 * random() + .12 * patch) * scale * (shaded ? .87 : 1)
      const angle = Math.atan2(dx, -dz) + (random() - .5) * 1.32 / Math.max(1, grade)
      const w = .72 + .81 * random()
      const u = Math.cos(angle) * w, v = Math.sin(angle) * w
      const rise = soil.elevation(x + u / 2, z + v / 2) - soil.elevation(x - u / 2, z - v / 2)
      const r = random()
      let kind: Cover
      if (shaded) kind = r < .48 ? 'leaves' : r < .7 ? 'sedge' : 'grass'
      else if (r < .16 && patch > .58) kind = 'daisy'
      else if (r < .09 && patch < -.62) kind = 'buttercup'
      else if (r < .28 + .14 * patch) kind = 'leaves'
      else kind = r < .41 ? 'plume' : r < .7 ? 'sedge' : 'grass'
      add(x, soil.elevation(x, z), z, h, u, rise, v, kind)
    }
}

// Regrowth follows the trees rather than the road. Keep whole colonies
// out of cultivated land, with clear ground here and there under the cedars.
export function understory(
  trees: Tree[],
  soil: GrassMap,
  add: (x: number, y: number, z: number, height: number, yaw: number, fern: boolean) => void
) {
  let seed: number
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  // The western orchard starts farther south, below a grassy hollow.
  // Keep the natural fringe of the forest above the first row of pears.
  const orchard = (u: number, v: number) => u > 136 && u < 625 && v > (u < 229 ? 633 : 603)
  for (const tree of trees) {
    const { x, z } = tree
    if (tree.species === 'cherry' || orchard(x, z)) continue
    // At an open edge daylight reaches the lower branches. Smaller
    // pioneers spread into the grass in the gaps between mature trees.
    // A seed per parent keeps neighbouring stands independent.
    seed = Math.imul(Math.floor(x * 257), 73856093) ^ Math.imul(Math.floor(z * 257), 19349663)
    // The long slope beyond the sunflower bend is visible across the
    // whole field. Carry the leafy fringe back between the first cedars.
    const fringe = x > 1300 && x < 1460 && z > 290 && z < 452
    const edge = fringe || woodlandEdge(x, z)
    const wet = .53 + .24 * Math.sin(.104 * x + .052 * z) + .21 * Math.cos(.083 * z - .069 * x)
    if (next() > wet + (edge ? .73 : .29)) continue
    const count = (fringe ? 18 : edge ? 6 : 2) + Math.floor(4 * wet + 2 * next())
    const size = Math.min(tree.h * .31, (edge ? 1.2 : .69) + .87 * wet + 1.13 * next())
    const angle = 6.28 * next()
    for (let i = 0; i < count; i++) {
      const a = angle + (next() - .5) * (fringe ? 6.28 : 2.67)
      const d = 1.4 + next() * (edge ? 10.6 : 6.9)
      const u = x + d * Math.cos(a), v = z + d * Math.sin(a)
      const fern = fringe ? i % 2 === 1 : i % 3 === 1
      const h = size * (.41 + next() ** 2 * 1.63) * (fern ? .48 : 1)
      if (orchard(u, v) || !soil.canPlant(u, v, 1.08 * h) || field(u, v) || inPaddy(u, v) || millEdge(u, v) < 3) continue
      if (Math.abs(u - river(v)) < width(v) + 7 || shore(u) - v < 11) continue
      if (Math.hypot(u - shrine.x, v - shrine.z) < 42 || Math.hypot(u - lookout.x, v - lookout.z) < 26) continue
      const y = soil.elevation(u, v)
      if (y <= .2 || y + 1.72 * h > tree.y + tree.h) continue
      add(u, y, v, h, a, fern)
    }
  }
}

// Run before forest reserves the tree roots. The grass can grow right up
// to the trunks, while side roads and buildings keep their clearances.
export function meadows(plan: Planting, add: (x: number, z: number, kind: Cover, height: number) => void) {
  let seed = 576
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296

  function scatter(x: number, z: number, scale: number) {
    // Broad drifts of the same species with smaller gaps between them.
    const patch = Math.sin(x * 0.37 - z * 0.41) + 0.7 * Math.sin(z * 0.82 + x * 0.59)
    const lush = scale * (0.86 + 0.15 * patch + 0.36 * random())
    const shade = woodland(x, z)
    const r = random()
    const kind = r < 0.54 ? 'grass' : r < (shade ? 0.84 : 0.63) ? 'leaves' : 'sedge'
    add(x, z, kind, lush * (kind === 'grass' ? 0.5 : 0.64))
    if (patch < -0.02 || random() > 0.43) return
    const drift = Math.sin(0.14 * x + 0.23 * z) + 0.46 * Math.sin(0.53 * x - 0.29 * z)
    const bloom =
      drift < -0.78
        ? 'plume'
        : drift < 0.48
          ? 'daisy'
          : drift < 0.87
            ? shade
              ? 'blue'
              : 'buttercup'
            : 'puff'
    add(x, z, bloom, lush * (bloom === 'plume' ? 1.03 : bloom === 'puff' ? 0.48 : 0.62))
  }

  for (let s = 0; s < length; s += 0.55) {
    if (bridges.some(b => Math.abs(s - b.s) < b.half)) continue
    const { offset, dir } = frame(s)
    for (const side of [-1, 1]) {
      // Short ragged fringe, a continuous sward, then taller open patches.
      for (let row = 0; row < 13; row++) {
        const d = row < 5 ? 6.25 + (row + random()) * 0.495 : 8.72 + (row - 5 + random()) ** 1.63 * 0.83
        const { x, z } = offset(side * d).addScaledVector(dir, (random() - 0.5) * 0.8)
        if (plan.occupied(x, z) || inPaddy(x, z) || shore(x) - z < 8 || Math.abs(x - river(z)) < width(z) + 7)
          continue
        if (d > 12 && (nearby(x, z).d < 11 || (d > 15 && field(x, z) === 0xffc526))) continue
        if (millEdge(x, z) < 1.3 || Math.hypot(x - 463, z - 149) < 25) continue
        if (d < 7.12) {
          const size = 0.15 + random() * 0.31
          if (d < channelEdge + channelWidth + .18 && channelInset(s, side)) continue
          add(x, z, 'grass', size)
        } else scatter(x, z, row === 1 ? 0.89 : row < 5 ? 1.13 : 1.53)
      }
    }
  }

  // Fill the open slopes between the cherry trunks and the rice terraces.
  // Scatter in world space so the grass doesn't trace the road contour.
  for (const [left, right, top, bottom] of [
    [795, 990, 650, 735],
    [1085, 1235, 399, 493],
    [699, 800, 733, 818]
  ])
    for (let i = left; i < right; i += 0.81)
      for (let j = top; j < bottom; j += 0.82) {
        const x = i + random(),
          z = j + random()
        const d = nearby(x, z).d
        if (d < 11 || d > 47 || inPaddy(x, z) || plan.occupied(x, z) || field(x, z) === 0xffc526) continue
        if (Math.abs(x - river(z)) < width(z) + 7) continue
        scatter(x, z, 1.08 + 0.25 * Math.sin(0.53 * x + 0.25 * z))
      }

  // Low leafy hedges soften the high step between the terraces.
  for (let x = 1109; x < 1185; x += 0.52)
    for (let z = 425; z < 443; z += 0.71) {
      const u = x + random() * 0.52,
        v = z + random() * 0.71
      if (inPaddy(u, v) || plan.occupied(u, v)) continue
      add(u, v, random() < 0.72 ? 'leaves' : 'grass', 0.88 + 0.77 * random())
    }

  // Tufts beneath the lookout fence and along both sides of the shrine path.
  for (let x = 426; x < 495; x += 0.41)
    for (let j = 0; j < 12; j++) {
      if (x > 444 && x < 469) continue
      scatter(x, 165.2 + j * 0.51 + random() + 0.68 * Math.sin(x * 1.1), 1.14)
    }
  for (let d = -16; d < 26; d += 0.38)
    for (const sign of [-1, 1])
      for (let j = 0; j < 5; j++) {
        const [x, z] = shrinePoint(sign * (5.6 + j * 0.52 + random() * 0.45), d)
        if (!plan.occupied(x, z) && nearby(x, z).d >= 9) scatter(x, z, 0.87 + j * 0.14)
      }
}
