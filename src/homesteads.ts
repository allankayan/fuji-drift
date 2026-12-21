import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat } from 'three'
import { gardens, walks } from './gardens.ts'
import { grocery, lots, walledStore } from './lots.ts'
import { smooth } from './map.ts'

// Two texels per world unit across the village plan. Record foot traffic
// on the paths, gardens and aprons around the houses.
// The same survey drives the geometry, so moving a house also moves its yard.
const width = 1024,
  height = 768,
  scale = 2,
  x0 = 104,
  z0 = 550
export const surveyUV = `(xz-vec2(${x0}.,${z0}.))/vec2(${width / scale}.,${height / scale}.)`
const data = new Uint8Array(width * height)
export const yardMap = new DataTexture(data, width, height, RedFormat)
yardMap.minFilter = LinearMipmapLinearFilter
yardMap.magFilter = LinearFilter
yardMap.generateMipmaps = true
yardMap.needsUpdate = true

// Brush in local coordinates. Rounded corners keep aprons around doorways
// from reading as rectangular foundations on the far side of the road.
function mark(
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
      const k = i + j * width
      data[k] = Math.max(data[k], Math.round(t * strength * 255))
    }
  }
}

for (const [kind, x, z, w, d, a] of [...lots, grocery, walledStore]) {
  const work = kind === 'workshop' || kind === 'shed'
  mark(x, z, a, w * 0.5 + 0.52, d * 0.5 + 0.57, 2.1, 0.85)
  const reach = d * 0.5 + (work ? 2.45 : 1.75)
  mark(x + Math.sin(a) * reach, z + Math.cos(a) * reach, a, w * 0.38, work ? 2.41 : 1.16, 2.46, 0.98)
}

for (const { samples } of walks) for (const p of samples) mark(p.x, p.z, 0, 0, 0, 2.06, 0.86)
for (const [x, z, a, rows, length] of gardens) {
  mark(x, z, a, length * 0.5, rows * 0.675, 1.67, 0.65)
}
