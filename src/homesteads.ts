import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat } from 'three'
import { gardens, walks } from './gardens.ts'
import { grocery, lots, walledStore } from './lots.ts'
import { approaches, farms, farmPoint, hasLeanTo, isWorkshop, shedSide } from './farmLots.ts'
import { smooth } from './map.ts'

// Stack the two banks vertically at two texels per world unit. Skip the
// empty river and forest, keeping both dimensions below 2048. The village
// occupies the first 768 rows and the terraces begin at z = 336.
const width = 1216,
  height = 1824,
  scale = 2
const west = { x: 104, z: 550 },
  east = { x: 744, z: 336 - 768 / scale }
const split = 700
const origin = (p: typeof east) => `vec2(${p.x}.,${p.z}.)`
export const surveyUV = `(xz-(xz.x>${split}. ? ${origin(east)} : ${origin(west)}))/vec2(${width / scale}.,${height / scale}.)`
const data = new Uint8Array(width * height)
export const yardMap = new DataTexture(data, width, height, RedFormat)
yardMap.minFilter = LinearMipmapLinearFilter
yardMap.magFilter = LinearFilter
yardMap.generateMipmaps = true
yardMap.needsUpdate = true

// Brush in local coordinates. Rounded corners keep aprons around doorways
// from reading as rectangular foundations on the far side of the road.
function mark(x: number, z: number, yaw: number, w: number, d: number, feather: number, strength: number) {
  const { x: x0, z: z0 } = x > split ? east : west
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

// Keep both banks in the same R8 survey. A path is part of the ground
// material, so it follows steep terraces without an extra decal pass.
for (const lot of farms) {
  const { x, z, yaw, width: w, depth: d } = lot
  const work = isWorkshop(lot)
  mark(x, z, yaw, w / 2 + 0.58, d / 2 + 0.61, 1.56, 0.94)
  mark(...farmPoint(lot, 0, d / 2 + 1.76), yaw, w * 0.46, work ? 2.44 : 1.72, 2.38, 0.98)
  if (hasLeanTo(lot)) mark(...farmPoint(lot, shedSide(lot) * (w / 2 + 1.6), 0), yaw, 2.24, d * 0.36, 2.1, 0.94)
}
for (const { samples, radius } of approaches)
  for (const [x, z] of samples) mark(x, z, 0, radius * 0.36, radius * 0.36, radius * 1.49, 0.91)
