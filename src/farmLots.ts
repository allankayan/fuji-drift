import { MathUtils } from 'three'

// Local X follows the ridge. Positive Z faces the yard. Levels are the
// finished ground at the doorstep, in the same units as the road survey.
type Kind = 'loft' | 'barn' | 'cottage' | 'granary' | 'boathouse'
function site(
  kind: Kind,
  x: number,
  z: number,
  level: number,
  yaw: number,
  width: number,
  depth: number,
  eave: number,
  tile: boolean,
  variant: number
) {
  return { kind, x, z, level, yaw, width, depth, eave, tile, variant, sin: Math.sin(yaw), cos: Math.cos(yaw) }
}
export type Farm = ReturnType<typeof site>

// prettier-ignore
export const farms = [
  // The outside of the downhill bends. The two yards flank the little shrine.
  site('loft',     1303, 490, 56.9, -2.35, 13.2, 9.6, 7.76, false, 1),
  site('granary',  1322, 482, 52.3, -2.22, 10.6, 8.6, 6.35, true,  2),
  site('loft',     1270, 516, 53.1, -2.78, 13.6, 9.7, 7.1,  true,  3),
  site('barn',     1237, 520, 50.2,  3.04, 14.8, 8.2, 5.28, false, 4),
  // The south edge of the paddy needs room for its stone bank and sluice.
  site('barn',     1090, 487, 48.5,  0.427, 14.4, 8.5, 4.65, false, 5),
  site('granary',  1004, 369, 74.4,  0.32, 11.6, 8.9, 5.76, false, 6),
  site('cottage',   985, 523, 50.1,  0.39, 13.4, 8.4, 4.36, false, 7),
  site('barn',      925, 553, 33.6, -0.21, 11.8, 7.6, 4.15, false, 8),
  site('barn',     1151, 660, 22.9,  0.22, 15.8, 9.3, 4.96, false, 9),
  // Cherry Lane, the two buildings above the landing, and the shop garden.
  site('cottage',  1155, 754,  7.3, -2.67, 14.1, 9.8, 4.57, true, 10),
  site('loft',     1021, 770,  8.1,  2.82, 14.9, 9.1, 6.78, false,11),
  site('boathouse',1021, 794,  1.6,  0.13, 12.6, 9.7, 4.24, false,12),
  site('cottage',   786, 827,  4.6, -2.89, 15.8, 9.1, 4.65, true, 13)
]

export function farmPoint(lot: Farm, u: number, v: number): [number, number] {
  return [lot.x + lot.cos * u + lot.sin * v, lot.z - lot.sin * u + lot.cos * v]
}

// Cut into the uphill side and return the fill to the natural bank behind
// the house. Crossfade the toes of neighbouring slopes without a step at
// their bisector. A fully graded apron always wins over a nearby slope.
export function farmGrade(x: number, z: number, height: number, distance: number) {
  if (x < 762 || x > 1346 || z < 345 || z > 851 || distance <= 10) return height
  let blend = 0,
    level = height
  for (const lot of farms) {
    const dx = x - lot.x,
      dz = z - lot.z
    if (Math.abs(dx) > 24 || Math.abs(dz) > 24) continue
    const u = dx * lot.cos - dz * lot.sin
    const v = dx * lot.sin + dz * lot.cos
    const extension = hasLeanTo(lot) && u * shedSide(lot) > 0 ? shedRun(lot) - 1 : 0
    const edge = Math.hypot(
      Math.max(0, Math.abs(u) - lot.width / 2 - extension),
      Math.max(0, Math.abs(v) - lot.depth / 2 - (v > 0 ? 2 : 0))
    )
    if (edge >= 10) continue
    const cut = 1 - MathUtils.smoothstep(edge, 1.75, 10)
    // Each cut takes precedence over the ungraded fraction of the other.
    const influence = cut * (1 - blend)
    const total = influence + blend * (1 - cut)
    if (total) level = MathUtils.lerp(level, lot.level, influence / total)
    blend += influence
  }
  if (!blend) return height
  return MathUtils.lerp(height, level, blend * MathUtils.smoothstep(distance, 10, 13))
}

export function isWorkshop(lot: Farm) {
  return lot.kind === 'barn' || lot.kind === 'boathouse'
}

export function hasLeanTo(lot: Farm) {
  return isWorkshop(lot) || lot.variant === 1 || lot.variant === 11
}

export function shedSide(lot: Farm) {
  return lot.variant === 4 || lot.variant === 8 || lot.variant === 11 ? -1 : 1
}

export function shedRun(lot: Farm) {
  return lot.variant === 4 ? 2.45 : 3.47
}

export function doorOffset(lot: Farm) {
  if (isWorkshop(lot)) return -shedSide(lot) * lot.width * 0.18
  if (lot.kind === 'granary') return 0
  const side = lot.variant === 3 || lot.variant === 10 ? 1 : -1
  return side * lot.width * (lot.kind === 'loft' ? 0.337 : 0.141)
}

// Worn ground branches from the step towards existing field tracks, a
// neighbouring garden or the verge. The same samples open up the grass.
type Point = [number, number]
// prettier-ignore
const paths: Point[][] = [
  [[1298,481],[1296,479]],
  [[1315,476],[1312,477],[1304,481],[1302,482]],
  [[1264,509],[1261,506],[1259,503]],
  [[1236,511],[1241,508],[1245,505]],
  [[1090,497],[1096,500],[1106,506],[1118,505]],
  [[1005,377],[997,376],[983,379]],
  [[985,531],[980,534],[954,536]],
  [[925,561],[916,564],[866,579]],
  [[1151,671],[1154,678],[1155,688],[1154,692]],
  [[1147,746],[1134,738],[1122,725],[1125,719]],
  [[1026,763],[1022,759],[1011,757],[998,756]],
  [[1019,802],[1010,803],[991,802]],
  [[788,817],[790,810],[790,800],[785,791]]
]
export const approaches = farms.map(lot => {
  const samples: Point[] = []
  let [x, z] = farmPoint(lot, doorOffset(lot), lot.depth / 2 + 1.5)
  for (const [u, v] of paths[lot.variant - 1]) {
    const n = Math.ceil(Math.hypot(u - x, v - z))
    for (let i = 0; i < n; i++) samples.push([x + ((u - x) * i) / n, z + ((v - z) * i) / n])
    x = u
    z = v
  }
  return { samples, radius: isWorkshop(lot) ? 1.49 : 0.89 }
})
