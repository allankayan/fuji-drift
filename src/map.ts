import { farmGrade } from './farmLots.ts'
import { CatmullRomCurve3, MathUtils, Vector3 } from 'three'

// Keep the north-up painting's pixels as plan coordinates. +x east, +z south.
export const meters = 1250 / 1448
export const { clamp, lerp, smoothstep: smooth } = MathUtils
export type Point = [number, number]

// The lookout eye is on the apron, a few paces back from the rail.
export const lookout = { x: 455, z: 158, heading: 156, pitch: -0.113, level: 131.7, pavilion: [464.6, 163.67] as Point }

export function lookoutDistance(p: { x: number; z: number }) {
  return Math.hypot(p.x - lookout.x, p.z - lookout.z)
}

export function turnoutEdge(x: number, z: number) {
  return Math.max(Math.hypot((x - 460) * .55, z - 154) - 11, z - 163.9)
}

// Distance from the graded mill yard. The apron opens to the gravel
// shoulder between stacks, then tapers into the outside of the bend.
export function millEdge(x: number, z: number) {
  if (x < 850 || x > 946 || z < 104 || z > 175) return Infinity
  const front = 144 + .22 * (x - 865) + .0025 * (x - 865) ** 2
  return Math.max(864 - x, x - 926, front - 26 - z, z - front)
}

export function millRoad(x: number, z: number) {
  return 1 - smooth(Math.hypot((x - 881) * .64, z - 155), 28, 54)
}

// Each stack lies on a level pad with its long axis along local X.
export const millStacks = [
  { x: 869.68, z: 141.38, yaw: 1.456, length: 9, diameter: .766, rows: 5 },
  { x: 892.2, z: 148.55, yaw: -.44, length: 12, diameter: .69, rows: 4 },
  { x: 912, z: 157, yaw: -.35, length: 11, diameter: .73, rows: 4 }
]

// The grocery faces approaching cars on the east bank of the lower bridge.
export const shop = { x: 773, z: 766, level: 7.1, yaw: 1.04, approach: [806, 778] as Point, bike: [2.4, 9.1] as Point }
const shopSin = Math.sin(shop.yaw), shopCos = Math.cos(shop.yaw)
export function shopPoint(across: number, out: number): Point {
  return [shop.x + across * shopCos + out * shopSin, shop.z - across * shopSin + out * shopCos]
}

// A worn forecourt widens at the door and runs down to the road.
export function shopEdge(x: number, z: number) {
  if (Math.abs(x - shop.x) > 30 || Math.abs(z - shop.z) > 30) return Infinity
  const across = (x - shop.x) * shopCos - (z - shop.z) * shopSin
  const out = (x - shop.x) * shopSin + (z - shop.z) * shopCos
  const yard = Math.hypot(across * 0.63, out - 8) - 5.5
  const entrance = Math.hypot(across + 2.8, out - clamp(out, 9, 17)) - 4.3
  return Math.min(yard, entrance)
}

// Local +Z runs down the shrine steps to the upper cedar hairpin.
export const shrine = { x: 156, z: 185, yaw: Math.atan2(2, 5), foot: 18, run: 10, rise: 3.25 }
const sin = Math.sin(shrine.yaw), cos = Math.cos(shrine.yaw)
export function shrinePoint(across: number, downhill: number): Point {
  return [shrine.x + across * cos + downhill * sin, shrine.z - across * sin + downhill * cos]
}
const [approachX, approachZ] = shrinePoint(0, 32)
// The footpaths are scenic viewpoints. Starting a drive from one puts
// the R34 at the lane entrance on the circuit. Eye heights are in metres.
type VillageView = { id: string; eye: number; pitch: number; turnoff?: Point }
export const views: [name: string, x: number, z: number, heading: number, village?: VillageView][] = [
  ['Village shop', 795, 780, 302],
  ['Shrine approach', approachX, approachZ, 360 - MathUtils.radToDeg(shrine.yaw)],
  ['Cedar hairpin', 365, 330, 57],
  ['Fuji lookout', lookout.x, lookout.z, lookout.heading],
  ['Upper bridge', 617, 211, 93],
  ['Timber yard', 856, 154, 80],
  ['Farm bends', 1212, 491, 263],
  ['Cherry lane', 955, 710, 250],
  ['Lower bridge', 734, 785, 276],
  ['Fishing pier', 459, 902, 176],
  // Counterclockwise approaches, paired with views 9, 7 and 3.
  ['Lower bridge eastbound', 564, 767, 96],
  ['Sunflower climb', 1125, 577, 337],
  ['Cedar descent', 370, 259, 126],
  ['Produce stand', 284, 711, 42, { id: 'farm-stand', eye: 1.68, pitch: -0.064 }],
  ['Orchard lane', 496.8, 660.25, 268, { id: 'orchard-lane', eye: 1.78, pitch: -0.075, turnoff: [330, 724] }],
  ['Under the pear trees', 465, 654, 353, { id: 'orchard', eye: 1.54, pitch: 0.045, turnoff: [330, 724] }],
  ['Lake lane', 515, 768, 180, { id: 'lake-lane', eye: 2, pitch: -0.081, turnoff: [518, 763] }],
  ['Fishing landing', 453.45, 888.37, 164, { id: 'landing', eye: 1.72, pitch: -0.06, turnoff: [443, 755] }],
  ['River steps', 633, 768.97, 322, { id: 'river-steps', eye: 1.77, pitch: -0.149 }],
  ['Inn footpath', 316.8, 749.35, 10, { id: 'inn-path', eye: 1.57, pitch: 0.028, turnoff: [323, 725] }],
  ['Village rooftops', 451.4, 701.75, 176, { id: 'rooftops', eye: 9.67, pitch: -0.081, turnoff: [443, 755] }],
  ['Village from above', 414, 947, 355, { id: 'village-overlook', eye: 144, pitch: -0.695, turnoff: [443, 755] }]
]

// Clockwise from the village turnoff. Heights above lake level are in map units.
const knots = [
  [450, 754, 6],
  [389, 745, 6.6],
  [308, 716, 8],
  [217, 703, 10],
  [148, 677, 13],
  [126, 637, 16],
  [138, 595, 20],
  [194, 562, 25],
  [244, 538, 29],
  [261, 509, 32],
  // Alternate arcs between the cedar hairpins.
  [246, 472, 36],
  [211, 452, 40],
  [163, 453, 44],
  [122, 436, 48],
  [99, 400, 52],
  [113, 368, 56],
  [152, 354, 60],
  [201, 367, 64],
  [285, 332, 72],
  [334, 339, 76],
  [387, 319, 81],
  [404, 292, 84],
  [384, 264, 87],
  [338, 254, 91],
  [299, 249, 94],
  [263, 264, 97],
  [231, 273, 100],
  [185, 264, 104],
  [172, 235, 107],
  [192, 204, 111],
  [238, 190, 115],
  [295, 194, 120],
  [355, 147, 125],
  [412, 148, 129],
  [472, 138, 132],
  [519, 145, 130],
  [584, 202, 119],
  [620, 212, 114],
  [672, 214, 109],
  [724, 215, 104],
  [756, 207, 102],
  [825, 160, 111],
  [877, 155, 116],
  [911, 173, 118],
  [946, 220, 116],
  [980, 230, 113],
  [1059, 200, 105],
  [1107, 210, 100],
  // Round the terraces and reverse the turn as the road passes the paddies.
  [1139, 249, 94],
  [1152, 307, 88],
  [1181, 347, 83],
  [1238, 363, 77],
  [1293, 389, 70],
  [1317, 429, 65],
  [1295, 469, 60],
  [1252, 496, 56],
  [1194, 490, 51],
  [1145, 501, 47],
  [1106, 531, 43],
  [1125, 577, 39],
  [1210, 605, 32],
  [1238, 656, 29],
  [1210, 696, 26],
  // Crest above the lake before descending through Cherry Lane.
  [1144, 701, 20],
  [1056, 750, 10.5],
  [950, 710, 19],
  [888, 756, 11],
  [811, 777, 8],
  [749, 786, 6],
  [699, 781, 6],
  [646, 776, 6],
  [580, 769, 6],
  [515, 762, 6]
]
export const route = new CatmullRomCurve3(
  knots.map(([x, z, y]) => new Vector3(x, y, z)),
  true
)
route.arcLengthDivisions = 6000
export const length = route.getLength()
export const wrap = (s: number) => MathUtils.euclideanModulo(s, length)

// The closed centripetal spline never moves. Retain the cubic for each
// knot interval in double precision. Keep Three's parameterization and
// evaluation order so the 120 Hz physics and recorded laps agree exactly.
const spans = route.points.map((p, i, points) => {
  const n = points.length
  const a = points[(i + n - 1) % n], q = points[(i + 1) % n], b = points[(i + 2) % n]
  const before = a.distanceToSquared(p) ** .25
  const dt = p.distanceToSquared(q) ** .25
  const after = q.distanceToSquared(b) ** .25
  function cubic(axis: 'x' | 'y' | 'z') {
    const start = p[axis], end = q[axis], delta = (end - start) / dt
    const m = ((start - a[axis]) / before - (end - a[axis]) / (before + dt) + delta) * dt
    const k = (delta - (b[axis] - start) / (dt + after) + (b[axis] - end) / after) * dt
    return [start, m, -3 * start + 3 * end - 2 * m - k, 2 * start - 2 * end + m + k]
  }
  return { x: cubic('x'), y: cubic('y'), z: cubic('z') }
})

// Start at the arc sample just before each whole unit of distance.
// Interpolate within the original arc table, including across the seam.
const arcs = route.getLengths()
const firstArc = new Uint16Array(Math.ceil(length))
for (let s = 0, i = 0; s < firstArc.length; s++) {
  while (arcs[i + 1] <= s) i++
  firstArc[s] = i
}
export function at(s: number) {
  const distance = (wrap(s) / length) * length
  if (distance === length) return route.points[0].clone()
  let i = firstArc[Math.floor(distance)]
  while (arcs[i + 1] <= distance) i++
  const f = (distance - arcs[i]) / (arcs[i + 1] - arcs[i])
  const p = spans.length * ((i + f) / (arcs.length - 1))
  const j = Math.floor(p)
  const span = spans[j % spans.length]
  const t = p - j, t2 = t * t, t3 = t2 * t
  const value = (c: number[]) => c[0] + c[1] * t + c[2] * t2 + c[3] * t3
  return new Vector3(value(span.x), value(span.y), value(span.z))
}
export function frame(s: number) {
  const p = at(s),
    dir = at(s + 0.5)
      .sub(at(s - 0.5))
      .normalize()
  const right = new Vector3(-dir.z, 0, dir.x).normalize()
  return { p, dir, right, offset: (d: number) => p.clone().addScaledVector(right, d) }
}

// Index short road segments once for terrain grading, planting and picking.
const cell = 48
const cells = new Map<number, number[]>()
const count = Math.ceil(length / 4)
const samples = route.getSpacedPoints(count)
const key = (i: number, j: number) => i + j * 1024
for (let n = 0; n < count; n++) {
  const p = samples[n],
    i = Math.floor(p.x / cell),
    j = Math.floor(p.z / cell)
  for (let u = i - 1; u <= i + 1; u++)
    for (let v = j - 1; v <= j + 1; v++) {
      const k = key(u, v)
      if (!cells.has(k)) cells.set(k, [])
      cells.get(k)!.push(n)
    }
}
// Narrow the original 48-unit bins. Distance to a segment changes by at
// most the displacement of the query, so a lead of one tile diagonal at
// its centre cannot be overturned anywhere inside. Preserve ties in order.
const tile = cell / 8
const segments = samples.slice(0, count).map((a, n) => {
  const b = samples[n + 1], dx = b.x - a.x, dz = b.z - a.z
  return { a, b, dx, dz, square: dx * dx + dz * dz, n }
})
const candidates = new Map<number, typeof segments>()
for (const [id, indices] of cells) {
  const z = Math.round(id / 1024), x = id - 1024 * z
  const group = indices.map(n => segments[n])
  for (let j = z * 8; j < z * 8 + 8; j++)
    for (let i = x * 8; i < x * 8 + 8; i++) {
      const px = (i + .5) * tile, pz = (j + .5) * tile
      const distances = group.map(({ a, dx, dz, square }) => {
        const t = clamp(((px - a.x) * dx + (pz - a.z) * dz) / square, 0, 1)
        return Math.hypot(a.x + t * dx - px, a.z + t * dz - pz)
      })
      const limit = Math.min(...distances) + Math.SQRT2 * tile + 1e-8
      candidates.set(key(i, j), group.filter((_, n) => distances[n] <= limit))
    }
}
cells.clear()
export function nearby(x: number, z: number) {
  let best = Infinity,
    s = 0,
    y = 0
  const group = candidates.get(key(Math.floor(x / tile), Math.floor(z / tile)))
  if (group)
    for (const { a, b, dx, dz, square, n } of group) {
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / square, 0, 1)
      const d = (a.x + t * dx - x) ** 2 + (a.z + t * dz - z) ** 2
      if (d < best) {
        best = d
        s = ((n + t) * length) / count
        y = lerp(a.y, b.y, t)
      }
    }
  return { d: Math.sqrt(best), s, y }
}
export const millApproach = nearby(views[5][1], views[5][2]).s

// Shared by the inside edge of each curb and the car contact model.
export const bridgeClearance = 5.85
export const bridges = [
  { s: nearby(673, 214).s, half: 42 },
  { s: nearby(646, 776).s, half: 50 }
]
export const pavementEnd = 230 / meters,
  pavementStart = nearby(722, 783).s
export function surface(s: number) {
  s = wrap(s)
  if (Math.abs(s - bridges[0].s) < bridges[0].half) return 'Concrete'
  return s < pavementEnd || s > pavementStart ? 'Asphalt' : 'Gravel'
}

// Moisture left in the wheel tracks after rain. More water remains in
// shaded cuts than on the exposed slopes above the lake.
export function moisture(x: number, z: number) {
  const shade = (1 - smooth(x, 362, 488)) * smooth(z, 139, 253) * (1 - smooth(z, 452, 585))
  const stream = 1 - smooth(Math.abs(x - river(z)) - width(z), 25, 115)
  const north = (1 - millRoad(x, z)) * (1 - smooth(z, 170, 265)) * smooth(x, 475, 585) * (1 - smooth(Math.abs(x - 865), 238, 317))
  const cherry = 1 - smooth(Math.hypot((x - 857) * 0.6, z - 766), 26, 79)
  const seep = Math.sin(0.042 * x + 0.083 * z) * Math.cos(0.065 * x - 0.021 * z)
  return clamp(
    0.13 + Math.max(0.69 * shade, 0.65 * stream, 0.27 * north, 0.19 * cherry) + (0.085 + 0.21 * shade) * seep,
    0.04,
    1
  )
}

// The route is the survey grade. Cut a shallow bed into the gravel and
// feather it into the verge at -0.16, without a ridge at the road edge.
export function gravelFade(s: number) {
  const bridge = Math.abs(s - bridges[0].s) - bridges[0].half
  return smooth(Math.min(s - pavementEnd, pavementStart - s, bridge), 0, 12)
}

// Store distance to the gravel centreline in ground vertex alpha. Leave
// enough room for interpolation across the 2.5-unit terrain triangles.
export const vergeRange = 14
export function vergeDistance(road: ReturnType<typeof nearby>) {
  if (road.d >= vergeRange) return 1
  return lerp(1, road.d / vergeRange, gravelFade(road.s))
}

// Bridge decks end flush with the rail posts. Elsewhere carry the gravel
// margin past the pavement so the outer tires can roll onto the grass.
export function vergeFade(s: number) {
  const [upper, lower] = bridges
  return smooth(Math.min(Math.abs(s - upper.s) - upper.half, Math.abs(s - lower.s) - lower.half), 0, 5)
}

export function roadProfile(s: number, x: number) {
  const d = Math.abs(x)
  const verge = vergeFade(s)
  if (!verge) return 0
  const dirt = gravelFade(s)
  const bed = dirt * lerp(-0.25, -0.12, smooth(d, 1.65, 5.85))
  return lerp(bed, -0.16, smooth(d, 4.95 + 0.9 * dirt, 7) * verge)
}

function profile(points: Point[]) {
  return (x: number) => {
    let i = 0
    while (i < points.length - 2 && points[i + 1][0] < x) i++
    const a = points[Math.max(0, i - 1)],
      b = points[i],
      c = points[i + 1],
      d = points[Math.min(points.length - 1, i + 2)]
    const w = c[0] - b[0],
      t = clamp((x - b[0]) / w, 0, 1)
    return (
      lerp(b[1], c[1], t * t * (3 - 2 * t)) +
      w * t * (1 - t) * (((1 - t) * (c[1] - a[1])) / (c[0] - a[0]) - (t * (d[1] - b[1])) / (d[0] - b[0]))
    )
  }
}
export const shore = profile([
  [-600, 830],
  [0, 776],
  [83, 794],
  [171, 863],
  [279, 878],
  [410, 912],
  [550, 916],
  [646, 945],
  [794, 907],
  [977, 825],
  [1130, 838],
  [1233, 788],
  [1448, 804],
  [2350, 800]
])
// The approach, planks, moorings and their shadows share one shoreline anchor.
function pier(x: number, run: number, approach: Point[]) {
  const z = shore(x) - 5
  const end = z + run
  const path: Point[] = [...approach, [x, z - 1]]
  const boats = [-1, 1].map(side => ({ side, x: x + side * 4.53, z: end - 26 + side * 5 }))
  return { x, z, end, path, boats }
}
// The village cart tracks lead straight onto the two western piers.
export const villagePiers = [
  pier(459.4, 63, [[443, 755], [426, 819], [449, 878]]),
  pier(527, 88, [[518, 763], [509, 823]])
]
export const cherryPier = pier(990, 68, [[1007, 733], [993, 769]])
export const piers = [...villagePiers, cherryPier]
export const river = profile([
  [-600, 718],
  [-100, 815],
  [0, 790],
  [108, 678],
  [160, 693],
  [213, 673],
  [327, 714],
  [441, 600],
  [534, 702],
  [593, 667],
  [660, 569],
  [712, 593],
  [776, 646],
  [838, 637],
  [960, 674]
])
export const water = profile([
  [-600, 202],
  [-70, 148],
  [120, 109],
  [215, 87],
  [360, 62],
  [540, 28],
  [680, 9],
  [780, 1.3],
  [916, 0],
  [960, 0]
])
export const width = (z: number) => 14 + 3 * Math.sin(z * 0.054) + 5 * smooth(z, 540, 770)
const west = profile([
  [-600, 245],
  [0, 161],
  [142, 126],
  [235, 97],
  [350, 68],
  [450, 41],
  [530, 25],
  [641, 14],
  [754, 6],
  [920, 0]
])
const east = profile([
  [-600, 209],
  [0, 151],
  [150, 115],
  [284, 88],
  [429, 61],
  [545, 39],
  [643, 24],
  [732, 13],
  [896, 0]
])
// Eastern rice terraces [center X, center Z, water level, half width, half depth].
export const paddies = [
  [1128, 448, 49, 17, 12],
  [1128, 475, 46, 17, 10],
  [1166, 456, 50, 16, 11],
  [1166, 475, 49.5, 16, 4],
  [1200, 438, 60, 14, 14],
  [1200, 466, 53, 14, 9],
  [1034, 420, 53, 28, 17],
  [1034, 462, 48, 28, 18],
  [1089, 414, 56, 17, 18],
  [1089, 456, 53, 17, 19]
]
export function inPaddy(x: number, z: number) {
  return paddies.some(([cx, cz, , w, d]) => Math.abs(x - cx) < w + 2 && Math.abs(z - cz) < d + 2)
}
export function ground(x: number, z: number, road = nearby(x, z)) {
  const bank = Math.abs(x - river(z)) - width(z),
    coast = shore(x) - z
  const hill = smooth(coast, 80, 335)
  const rough = Math.sin(x * 0.042 + z * 0.019) * Math.cos(z * 0.047) + 0.4 * Math.cos(x * 0.083 - z * 0.06)
  let h = lerp(west(z), east(z), smooth(x, 510, 820))
  h += hill * (Math.cos(x * 0.024 - z * 0.012) * 6 + rough * 3.2 + Math.sin(z * 0.011 + x * 0.028) * 4)
  h += smooth(-x, -115, 400) * hill * 95 + smooth(x, 1320, 1830) * hill * 83
  h = lerp(0.047 * coast, h, smooth(coast, 25, 132))
  // Grade the turnout and the two clearings.
  h = lerp(h, lookout.level, 1 - smooth(Math.hypot(x - 463, z - 149), 27, 64))
  if (Math.abs(x - shrine.x) < 60 && Math.abs(z - shrine.z) < 55) {
    const across = (x - shrine.x) * cos - (z - shrine.z) * sin
    const downhill = (x - shrine.x) * sin + (z - shrine.z) * cos
    // Level the courtyard, then descend the stone steps to the hairpin.
    const edge = Math.hypot(across, downhill - clamp(downhill, -31, 16))
    const grade = 111.5 + shrine.rise * clamp((shrine.foot - downhill) / shrine.run, 0, 1)
    h = lerp(h, grade, 1 - smooth(edge, 11, 24))
  }
  // Fall away sharply just beyond the lookout rim, leaving a clear line to the lake.
  h -= smooth(z, 163, 204) * (1 - smooth(z, 204, 372)) * (1 - smooth(Math.abs(x - 470), 49, 105)) * 16
  // Leave clearance under the worn middle even on the coarser terrain grid.
  const bed = 0.29 * gravelFade(road.s) * (1 - smooth(road.d, 3.8, 6.7))
  h = lerp(h, road.y - 0.16 - bed, 1 - smooth(road.d, 8, Math.min(31, 21 + z * 0.013)))
  // Level the grocery forecourt, then blend it into the shoulder.
  if (Math.abs(x - shop.x) < 20 && Math.abs(z - shop.z) < 20) {
    const radius = Math.hypot(x - shop.x, z - shop.z)
    h = lerp(h, shop.level, (1 - smooth(radius, 10, 19)) * smooth(road.d, 8, 12))
  }
  // The western pair of paddies cuts into a high spur. Grade the
  // approach before flattening each bed so it has a planted bank.
  if (x > 946 && x < 1114 && z > 340 && z < 526) {
    const apron = Math.max(Math.abs(x - 1034) - 30, Math.abs(z - 441) - 41)
    const slope = 54 - 0.112 * (z - 420) + 0.36 * Math.max(0, apron)
    h = lerp(h, Math.min(h, slope), (1 - smooth(apron, 16, 44)) * smooth(road.d, 12, 35))
  }
  h = farmGrade(x, z, h, road.d)
  if (x > 998 && x < 1220 && z > 386 && z < 496)
    for (const [cx, cz, level, w, d] of paddies) {
      const edge = Math.max(Math.abs(x - cx) - w, Math.abs(z - cz) - d)
      h = lerp(h, level - 0.38, (1 - smooth(edge, 0, 4)) * smooth(road.d, 8, 11))
    }
  // Level the log loading apron beside the rising road.
  const yard = millEdge(x, z)
  if (yard < 11) {
    const ramp = smooth(z - .32 * (x - 885), 139, 143) * smooth(x, 878, 885) * (1 - smooth(x, 899, 905))
    const grade = lerp(115.08, 116.9, smooth(x, 876, 880)) - .74 * ramp
    h = lerp(h, grade, (1 - smooth(yard, 2, 11)) * smooth(road.d, 7, 8.5))
  }
  const canyon = 1 - smooth(z, 500, 745)
  const cut = water(z) + Math.min(0.5, bank * 0.52)
  return lerp(cut, h, Math.max(smooth(bank, -1, 16 + canyon * 13), smooth(z, 946, 968)))
}

// The stone faces follow the old 8-unit boundary along the uphill cuts.
export const retainingWalls = [
  [1317, 421, 1, 93, 4.7],
  [316, 342, -1, 142, 5.3],
  [136, 442, 1, 96, 3.8],
  [206, 267, 1, 75, 3.2],
  [740, 212, -1, 46, 3],
  [966, 228, -1, 68, 2.7]
].map(([x, z, side, run, height]) => ({ x, start: nearby(x, z).s, side, run, height }))

// Outer rails on the hillside drop-offs, with a break for the lookout.
export const rails = [
  [114, 430, 119, -1],
  [273, 347, 171, 1],
  [224, 273, 80, -1], // Last post before the shrine footpath.
  [204, 198, 180, 1],
  [514, 144, 82, 1],
  [912, 174, 45, -1],
  [935, 208, 76, 1],
  [1050, 202, 99, 1],
  [1148, 296, 96, 1],
  [1316, 422, 95, -1, 8.2]
].map(([x, z, run, side, offset = 7]) => ({ start: nearby(x, z).s, run, side, offset }))

// Look across the bend, smoothing out short kinks in the spline. A change
// of roughly 30 degrees over 28 m qualifies only on the outside shoulder.
export function chevronPosts({ start, run, side }: (typeof rails)[number], bays: number) {
  const signs = new Set<number>()
  let consecutive = 0
  for (let i = 0; i <= bays; i += 3) {
    const s = start + (i * run) / bays
    const turn = frame(s - 16).right.dot(frame(s + 16).dir)
    consecutive = -side * turn >= 0.49 ? consecutive + 1 : 0
    // Keep an isolated marker or pair as round delineators.
    if (consecutive >= 3) signs.add(i - 6).add(i - 3).add(i)
  }
  return signs
}
