import { roof, roofSlope, type Wall } from './buildings.ts'
import type { Farm } from './farmLots.ts'
import { sheetRoof } from './sheetRoof.ts'
export { sheetRoof }

const fascia = 0xb18a6c,
  soot = 0x7b6050

function drain(wall: Wall, width: number, z: number, h: number, side: number) {
  // Keep the drop on the corner post, clear of the sliding leaves.
  const spout = side * (width / 2 + 0.042)
  const zinc = 0xd1c9bd,
    lip = z + 1.344
  wall(0, h - 0.054, lip, 0.275, width + 1.94, 0.231, zinc, 0, 'trough', Math.PI / 2)
  for (const s of [-1, 1])
    wall(0, h - 0.056, lip + s * 0.115, 0.036, width + 1.96, 0.036, zinc, 0, 'downpipe', Math.PI / 2)
  wall(spout, h - 0.21, lip, 0.255, 0.35, 0.26, 0x7f6d5f)
  for (let i = 0; i <= 8; i++) {
    wall((width + 1.6) * (i / 8 - 0.5), h - 0.052, lip, 0.306, 0.057, 0.25, 0x736658, 0, 'trough', Math.PI / 2)
  }
  wall(spout, h - 0.58, z + 0.85, 0.131, 1.18, 0.131, zinc, 1.11, 'downpipe')
  wall(spout, h * 0.5 - 0.3, z + 0.321, 0.127, h - 1.08, 0.127, zinc, 0, 'downpipe')
  wall(spout, 0.19, z + 0.47, 0.133, 0.45, 0.133, 0xab9f90, -1.01, 'downpipe')
  for (let y = 0.62; y < h - 0.6; y += 1.84) {
    wall(spout, y, z + 0.321, 0.161, 0.077, 0.161, 0x544b44, 0, 'peg')
    wall(spout, y, z + 0.205, 0.047, 0.05, 0.22, 0x544b44, 0, 'fitting')
  }
}

export function farmRoof(lot: Farm, walls: Wall[]) {
  const [front, right, back, left] = walls
  const { width: w, depth: d, eave: h, variant, kind } = lot
  const slope = lot.tile ? roofSlope(variant) : 0.366 + 0.039 * (variant % 4)
  const run = d / 2 + (lot.tile ? 1.48 : 1.22)
  const peak = h + run * slope
  const plaster = kind === 'loft' || kind === 'cottage' || kind === 'granary'
  if (lot.tile) {
    roof(front, [right, left], w, d, h, 0x485363, false, variant, plaster ? 0xe7dacf : undefined)
  } else {
    for (const [index, wall] of [front, back].entries()) {
      sheetRoof(wall, 0, 0, peak, w + 2.04, run, slope, variant + index * 2)
      // Fit the wall plate under the soffit even at the shallowest pitch.
      const rise = 1.22 * slope - 0.12
      wall(0, h + rise / 2 - 0.02, d / 2 - 0.075, w, rise + 0.04, 0.15, soot, 0, 'board')
      wall(0, peak + 0.116, 0.185, w + 2.17, 0.071, 0.48, 0x86584a, Math.atan(slope))
      drain(wall, w, d / 2, h, index ? -1 : 1)
    }
    for (const wall of [right, left]) {
      const rise = slope * 1.22,
        z = w / 2
      const tint = plaster ? 0xe1d2bd : 0xb89c82
      wall(0, h + rise / 2, z - 0.07, d, rise + 0.016, 0.14, tint, 0, plaster ? 'plaster' : 'board')
      const gableHeight = (slope * d) / 2
      // The cedar shader measures the bevel from the centre of its piece.
      wall(
        0,
        h + rise + (plaster ? 0 : gableHeight / 2),
        z,
        d,
        gableHeight,
        1,
        tint,
        0,
        plaster ? 'plasterGable' : 'boardEnd'
      )
      wall(0, h - 0.021, z + 0.09, d + 0.68, 0.236, 0.227, soot, 0, 'board')
      for (let j = -2; j <= 2; j++) {
        const u = j * d * 0.179
        const height = peak - h - slope * Math.abs(u) - 0.117
        wall(u, h + height * 0.5, z + 0.053, j === 0 ? 0.194 : 0.135, height, 0.137, soot, 0, 'board')
        wall(u, h + height - 0.152, z + 0.47, 0.156, 0.159, 1.08, fascia, 0, 'board')
      }
    }
  }
  // Cross ventilation through the loft. Splayed blades sit forward of
  // the vent throat and leave slivers of darkness between the courses.
  for (const wall of [right, left]) {
    const y = h + (peak - h) * 0.471,
      z = w / 2
    const width = kind === 'barn' ? 2.43 : 1.55
    wall(0, y, z + 0.19, width, 0.854, 0.158, 0x231e19)
    for (const side of [-1, 1]) {
      wall(side * width * 0.5, y, z + 0.269, 0.108, 0.976, 0.14, fascia, 0, 'board')
      wall(0, y + side * 0.434, z + 0.29, width + 0.235, 0.136, 0.235, soot, 0, 'board')
    }
    for (let i = -2; i <= 2; i++) wall(0, y + i * 0.156, z + 0.325, width, 0.054, 0.183, 0xad8b69, 0.42, 'joinery')
  }
  return { slope, peak }
}
