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
  [0.75, 815.4, 2.3]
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
const size = 512,
  span = 192,
  left = 540,
  top = 666
export const wakeBounds = [left, top, span]
export function riverWakes() {
  const mask = new Uint8Array(size * size)
  const texture = new DataTexture(mask, size, size, RedFormat)
  texture.generateMipmaps = true
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.needsUpdate = true
  const scale = size / span
  function add(x: number, z: number, r: number) {
    const dx = (river(z + 1) - river(z - 1)) * 0.5
    const c = 1 / Math.hypot(dx, 1),
      s = dx * c
    const u = (x - left) * scale - 0.5,
      v = (z - top) * scale - 0.5
    const limit = 3.45 * r * scale
    for (let j = Math.max(1, Math.ceil(v - limit)); j <= Math.min(size - 2, v + limit); j++) {
      for (let i = Math.max(1, Math.ceil(u - limit)); i <= Math.min(size - 2, u + limit); i++) {
        const across = ((i - u) * c - (j - v) * s) / (r * scale)
        const along = ((i - u) * s + (j - v) * c) / (r * scale)
        const edge = Math.hypot(across, along)
        const front = 1 - smooth(edge, 0.71, 1.24)
        const trail =
          (1 - smooth(Math.abs(across), 0.31, 1.22)) *
          smooth(along, -0.6, 0.33) *
          (1 - smooth(along, 0.25, 3.45))
        const offset = j * size + i
        mask[offset] = Math.max(mask[offset], Math.round(255 * Math.max(front, trail * 0.86)))
      }
    }
  }
  return { texture, add }
}
