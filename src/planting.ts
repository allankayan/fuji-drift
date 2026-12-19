import { at, frame, ground, inPaddy, nearby, river, shore, width } from './map.ts'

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
  if (x > 75 && x < 754 && z > 557 + 39 * Math.cos(x * 0.033) && (x < 540 || z > 639)) return false
  if (z > 557 && Math.abs(x - river(z)) < 35) return false
  if (x >= 754 && z > 225 + 50 * Math.cos(x * 0.023) && x < 1360 + 40 * Math.sin(z * 0.023)) return false
  if (Math.hypot((x - 463) * 0.55, z - 148) < 33) return false
  if (Math.hypot((x - 936) * 0.46, z - 128) < 49) return false
  if (x > 338 && x < 398 && z > 275 && z < 327) return false
  return true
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
  function add(
    x: number,
    z: number,
    h: number,
    species: Species,
    angle = random() * 2 * Math.PI,
    bankY?: number
  ) {
    if (shore(x) - z < 8 || Math.abs(x - river(z)) < width(z) + 7 || inPaddy(x, z) || plan.occupied(x, z))
      return
    const road = nearby(x, z)
    if (road.d < 9 || (road.d > 14 && field(x, z))) return
    const y = bankY ?? ground(x, z, road)
    // On the downhill side, wide maple crowns can reach back across the road
    // at car height even with the roots well clear of the shoulder.
    if (species === 'maple' && road.d < 7 + 0.75 * h && y + 0.27 * h < road.y + 4) return
    const detail = road.d < 42 || (x > 270 && x < 500 && z > 490 && z < 565) || species === 'cherry'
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
  // Frame the shrine gate, leaving the steps and the view through it clear.
  for (const [x, z] of [
    [377, 533],
    [383, 533],
    [395, 535],
    [413, 529],
    [429, 528],
    [385, 554],
    [388, 528],
    [391, 524],
    [401, 530],
    [428, 534],
    [454, 531],
    [462, 543],
    [464, 557],
    [454, 561],
    [439, 568],
    [431, 574]
  ])
    add(x, z, 29 + random() * 6, 'cedar')

  for (const [x, z] of [
    [289, 601],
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
    [1092, 767],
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
    [151, 734],
    [550, 847],
    [219, 586],
    [317, 891],
    [198, 746],
    [548, 787],
    [572, 874],
    [553, 684],
    [1251, 732],
    [1291, 742],
    [241, 589],
    [187, 601],
    [562, 829],
    [1303, 728]
  ])
    add(x, z, 16 + random() * 6, 'cherry')
  for (const [x, z] of [
    [142, 733],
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
    [715, 820],
    [878, 829],
    [1092, 807],
    [1161, 780],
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

  for (const [x, z] of [
    [1283, 500],
    [1266, 510],
    [1312, 488],
    [1290, 518]
  ])
    add(x, z, 9, 'cherry')

  // Outer trees behind the mirror and rail at the cedar hairpin.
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
    [871, 165, 27],
    [881, 171, 31],
    [895, 178, 28],
    [906, 187, 27],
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
    if (x > 257 && x < 475 && Math.abs(z - 539) < 20) continue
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
  return trees
}
