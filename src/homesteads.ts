import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGFormat } from 'three'
import { boundaries, gardens, walks } from './gardens.ts'
import { grocery, lots, walledStore } from './lots.ts'
import { smooth } from './map.ts'

// Two texels per world unit across the village plan. Red records
// foot traffic, green records the distant shadow of the roofs and canopy.
// The same survey drives the geometry, so moving a house also moves its yard.
const width = 1024,
  height = 768,
  scale = 2,
  x0 = 104,
  z0 = 550
export const surveyUV = `(xz-vec2(${x0}.,${z0}.))/vec2(${width / scale}.,${height / scale}.)`
const data = new Uint8Array(width * height * 2)
export const yardMap = new DataTexture(data, width, height, RGFormat)
yardMap.minFilter = LinearMipmapLinearFilter
yardMap.magFilter = LinearFilter
yardMap.generateMipmaps = true
yardMap.needsUpdate = true

// Brush in local coordinates. Rounded corners keep aprons around doorways
// from reading as rectangular foundations on the far side of the road.
function mark(
  channel: number,
  x: number,
  z: number,
  yaw: number,
  w: number,
  d: number,
  feather: number,
  strength: number
) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const r = Math.sqrt(w * w + d * d) + feather
  const left = Math.max(1, Math.floor((x - x0 - r) * scale)),
    right = Math.min(width - 2, Math.ceil((x - x0 + r) * scale))
  const top = Math.max(1, Math.floor((z - z0 - r) * scale)),
    bottom = Math.min(height - 2, Math.ceil((z - z0 + r) * scale))
  for (let j = top; j <= bottom; j++) {
    const dz = z0 + (j + 0.5) / scale - z
    for (let i = left; i <= right; i++) {
      const dx = x0 + (i + 0.5) / scale - x
      const a = Math.max(0, Math.abs(c * dx - s * dz) - w)
      const b = Math.max(0, Math.abs(s * dx + c * dz) - d)
      const t = 1 - smooth(Math.sqrt(a * a + b * b), 0, feather)
      const k = (i + j * width) * 2 + channel
      data[k] = Math.max(data[k], Math.round(t * strength * 255))
    }
  }
}

for (const [kind, x, z, w, d, a] of [...lots, grocery, walledStore]) {
  const work = kind === 'workshop' || kind === 'shed'
  const h = kind === 'town' || kind === 'inn' ? 8.55 : kind === 'kura' ? 6.62 : 5.31
  // Sweep from the footprint to the shadow of the eaves along the sun vector.
  for (let i = 0; i < 5; i++) {
    const y = h * i * 0.25
    mark(1, x - (y * 850) / 825, z - (y * 970) / 825, a, w * 0.5 + i * 0.25, d * 0.5 + i * 0.25, 0.86, 1)
  }
  mark(0, x, z, a, w * 0.5 + 0.52, d * 0.5 + 0.57, 2.1, 0.85)
  const reach = d * 0.5 + (work ? 2.45 : 1.75)
  mark(0, x + Math.sin(a) * reach, z + Math.cos(a) * reach, a, w * 0.38, work ? 2.41 : 1.16, 2.46, 0.98)
}

for (const { samples } of walks) for (const p of samples) mark(0, p.x, p.z, 0, 0, 0, 2.06, 0.86)
for (const [x, z, a, rows, length, crop] of gardens) {
  mark(0, x, z, a, length * 0.5, rows * 0.675, 1.67, 0.65)
  if (crop === 'tunnel') mark(1, x - 2.7, z - 3, a, length / 2, 2.1, 1.3, 0.77)
}
for (const [kind, ...points] of boundaries) {
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i],
      [u, v] = points[i - 1]
    const length = Math.hypot(u - x, v - z)
    mark(
      1,
      (x + u) * 0.5 - 0.57,
      (z + v) * 0.5 - 0.62,
      Math.atan2(z - v, u - x),
      length * 0.5,
      0.34,
      0.82,
      kind === 'bamboo' ? 0.32 : 0.75
    )
  }
}

// The existing sun map resolves individual branches locally. Outside it
// the crown breaks up the lawn with several overlapping patches of shade.
export function treeShade(x: number, z: number, h: number, cedar = false) {
  if (x < 140 || x > 620 || z < 575 || z > 928) return
  const extent = cedar ? 0.21 : 0.398
  for (let i = 0; i < 4; i++) {
    const a = 2.4 * i + x
    const y = h * (0.55 + 0.099 * i)
    mark(
      1,
      x - (y * 850) / 825 + h * 0.114 * Math.sin(a),
      z - (y * 970) / 825 + h * 0.135 * Math.cos(a),
      a,
      0,
      0,
      h * extent,
      0.63 + 0.15 * Math.sin(z + i)
    )
  }
}
