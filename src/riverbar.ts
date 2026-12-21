import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat } from 'three'
import { river, smooth, water, width } from './map.ts'

// Shallow, staggered outcrops interrupt the reflection between bends.
// Each centre is measured across the current so it follows the channel.
// A negative cross-section is towards the houses on the west bank.
const outcrops = [
  [-0.52, 699, 3.8],
  [0.32, 713.5, 4.2],
  [-0.3, 717.6, 2.4],
  [-0.65, 728.6, 3.7],
  [-0.24, 731.3, 2.8],
  [0.54, 737, 3.2],
  [0.12, 741.3, 2.5],
  [0.79, 746.9, 3.7],
  [-0.52, 748.6, 3.4],
  [-0.3, 751.2, 1.36],
  [0.4, 755.4, 2.53],
  [0.65, 758.7, 2.1],
  [-0.6, 763, 1.42],
  [0.44, 791, 2.3],
  [-0.72, 796.4, 2.1],
  [-0.44, 798, 1.6],
  [0.75, 815.4, 2.3],
  [-.81, 756.8, 1.24],
  [-.79, 759.3, .92],
  [-.46, 757.4, .89],
  [.08, 752, 1.42],
  [.28, 749.8, .97],
  [.82, 760, 1.68],
  [-.33, 761, .93],
  [-.07, 742, 1.28],
  [-.84, 765, 1.22],
  [-.48, 170, 2.86],
  [.29, 175, 3.17],
  [-.11, 177, 1.38],
  [-.51, 181, 2.04],
  [.66, 185, 2.28],
  [.23, 188, 1.86],
  [-.19, 189, 1.27],
  [-.72, 192, 2.13],
  [-.4, 194, 1.34],
  [.37, 197, 2.56],
  [.15, 198, 1.48],
  [-.19, 202, 2.1],
  [-.58, 227, 2.41],
  [.28, 231, 2.74],
  [.55, 233, 1.84]
].map(([side, z, span]) => ({ x: river(z) + side * width(z), z, span }))

// Irregular gravel tongues at the lower crossing. Modify only submerged
// and very shallow cells. Keep the deck and outlying tile seams untouched.
export function riverBar(x: number, z: number, grade: number) {
  const blend = smooth(z, 645, 668) * (1 - smooth(z, 848, 869))
  if (!blend) return grade
  const across = x - river(z),
    side = Math.sign(across)
  const margin = Math.abs(across) - width(z)
  if (margin > 6) return grade
  // Support the exposed stones with shoals under the water. Keep a
  // navigable, uninterrupted channel between the groups of stones.
  for (const p of outcrops) {
    if (Math.abs(z - p.z) > p.span + 4) continue
    const r = Math.hypot(x - p.x, z - p.z)
    if (r > p.span + 4) continue
    grade += Math.max(0, water(z) - 0.31 - grade) * (1 - smooth(r, p.span, p.span + 4))
  }
  if (margin < -10) return grade
  const bar = 2.24 + 2.67 * Math.sin(z * 0.141 + side * 1.85) + 0.92 * Math.cos(z * 0.638 + side)
  const tongue = margin + bar + 0.54 * Math.sin(z * 1.391 + x * 0.67)
  const rise = 0.57 * smooth(tongue, -3, 1) + 0.46 * smooth(tongue, -0.29, 5) - 0.31
  const lip = water(z) + rise
  return grade + blend * (1 - smooth(margin, 3, 6)) * smooth(margin, -10, -6) * Math.max(0, lip - grade)
}

// The final water spline overshoots below the lake before levelling out.
// Keep the surface above the lake plane until both materials have joined.
export const streamLevel = (z: number) => Math.max(0, water(z)) + .04

// Carry an unbroken run of deeper water down the middle. Flood deposits
// alternate sides in the gorge and widen into bars below the village.
export function channelBed(x: number, z: number, grade: number) {
  const centre = river(z), half = width(z)
  const margin = Math.abs(x-centre)-half
  if (margin > 3 || z > 956) return grade
  const side = Math.sign(x-centre)
  const wave = Math.sin(z*.151+side*1.83) + .43*Math.sin(z*.47+x*.31)
  const tongue = margin + 1.53 + 2.67*wave
  const riffle = .41 + .22*Math.cos(.32*z+.11*x) + .13*Math.sin(.63*x-.42*z)
  const run = smooth(-margin,1,half) * (1.04 + .36*Math.sin(.143*z))
  const shelf = .34*smooth(tongue,-3,1) + .36*smooth(tongue,-.85,4)
  const level = water(z) - riffle - run + shelf
  let bed = Math.max(grade,level)
  if (z > 150 && z < 250) {
    for (const p of outcrops) {
      if (Math.abs(z-p.z) > p.span+3) continue
      const d = Math.hypot(x-p.x,z-p.z)
      bed += Math.max(0,water(z)-.31-bed)*(1-smooth(d,p.span,p.span+3))
    }
  }
  return grade + (bed-grade)*(1-smooth(margin,0,3))*(1-smooth(z,930,956))
}

// The river bends sharply upstream from the bridge. Measure the stair
// direction perpendicular to the actual edge and land below the waterline.
export const westBank = (z: number) => river(z) - width(z)
export const coping = (z: number) => 5.89 + 0.083 * Math.sin(z * 0.39) - 1.91 * smooth(z, 761.5, 767)

function stairFlight(z: number) {
  const x = westBank(z) - 1.39
  const dx = (westBank(z + 1) - westBank(z - 1)) * 0.5
  const yaw = Math.atan2(1, -dx)
  const point = (u: number, v: number) => ({
    x: x + u * Math.cos(yaw) + v * Math.sin(yaw),
    z: z - u * Math.sin(yaw) + v * Math.cos(yaw)
  })
  const run = 5.64
  const bottom = point(0, run)
  const end = water(bottom.z) - 0.39
  const rise = coping(z) - end
  const count = Math.ceil(rise / 0.226)
  const occupied = (a: number, b: number, extra = 0) => {
    const u = (a - x) * Math.cos(yaw) - (b - z) * Math.sin(yaw)
    const v = (a - x) * Math.sin(yaw) + (b - z) * Math.cos(yaw)
    return Math.abs(u) < 1.07 + extra && v > -1 - extra && v < run + extra
  }
  return { point, yaw, run, count, top: coping(z), end, rise, occupied }
}

export const riverStairs = stairFlight(754.5)

// Seed the rocks locally, without changing placements in the rest of the world.
export function* waterStones() {
  let state = 417
  function next() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  for (const p of outcrops) {
    for (let i = 0; i < Math.floor(p.span * 7); i++) {
      const a = i * 2.399 + next() * 0.33
      const d = i === 0 ? 0 : Math.sqrt(next()) * p.span
      const x = p.x + Math.sin(a) * d,
        z = p.z + Math.cos(a) * d * 0.83
      const r = i === 0 ? 0.85 * p.span : 0.27 + next() ** 2 * 0.42 * p.span
      if (Math.abs(x - river(z)) > width(z) - r || riverStairs.occupied(x, z, r)) continue
      yield { x, z, r, yaw: next() * Math.PI, height: 0.56 + next() * 0.46, shade: 0.64 + 0.61 * next() }
    }
  }
}

// Bake a single-channel mask of disturbed water at startup. The downstream
// lobe follows the river tangent. Only the small eddies animate per pixel.
// Unroll the channel into a narrow strip to avoid allocating a valley-sized
// wake mask. X is now signed distance from the centre at this particular z.
const left = -32, top = -240, span = 64, length = 1200
export const wakeBounds = [left, top, span, length]
export function riverWakes() {
  const scale = 3, columns = span*scale, rows = length*scale
  const mask = new Uint8Array(columns * rows)
  const texture = new DataTexture(mask, columns, rows, RedFormat)
  texture.generateMipmaps = true
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.needsUpdate = true
  function add(x: number, z: number, r: number) {
    const dx = (river(z + 1) - river(z - 1)) * 0.5
    const c = 1 / Math.hypot(dx, 1),
      s = dx * c
    const v = (z - top) * scale - 0.5
    const limit = 3.45 * r * scale
    for (let j = Math.max(1, Math.ceil(v - limit)); j <= Math.min(rows - 2, v + limit); j++) {
      const u = (x - river(top + (j+.5)/scale) - left)*scale - .5
      for (let i = Math.max(1, Math.ceil(u - limit)); i <= Math.min(columns - 2, u + limit); i++) {
        const across = ((i - u) * c - (j - v) * s) / (r * scale)
        const along = ((i - u) * s + (j - v) * c) / (r * scale)
        const edge = Math.hypot(across, along)
        const front = 1 - smooth(edge, 0.71, 1.24)
        const trail =
          (1 - smooth(Math.abs(across), 0.31, 1.22)) *
          smooth(along, -0.6, 0.33) *
          (1 - smooth(along, 0.25, 3.45))
        const offset = j * columns + i
        mask[offset] = Math.max(mask[offset], Math.round(255 * Math.max(front, trail * 0.86)))
      }
    }
  }
  return { texture, add }
}

// On a bar, the coarse head grades into a downstream tail of smaller
// shingle. Scatter in patches, leaving windows of exposed fines between.
export function* gravelFans() {
  let state = 7581
  const next = () => (state = (Math.imul(state,1664525)+1013904223)>>>0) / 4294967296
  for (const [start, end, count] of [[0,900,450],[129,285,320],[696,837,325],[747,767,84],[864,941,210]]) {
    for (let i=0; i<count; i++) {
      const centre = start+(end-start)*next()
      const side = next() < .5 ? 1 : -1
      const offset = 8*next()-3.7
      const extent = 1.5+3*next()
      const size = .38+.89*next()**2
      for (let j=0; j<12; j++) {
        const along = next()
        const z = centre+along*extent
        const margin = offset + (next()-next())*(1.3+along*1.8)
        const x = river(z)+side*(width(z)+margin)
        const r = size*(.14+.79*next()**2)*(1-.61*along)
        if (riverStairs.occupied(x,z,r+.21)) continue
        yield {x,z,r,margin,yaw:next()*Math.PI,shade:.57+.82*next(),plant:next()}
      }
    }
  }
}
