// Offline only. See assets/world/horizon.md for the elevation source.
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const tile = readFileSync(process.argv[2])
if (
  createHash('sha256').update(tile).digest('hex') !== '2b05933c73a67f5aa9c1cf831943bbedc8d4340ec1227048a1c49deefe95a3b9'
)
  throw Error('Expected the N35E138 Skadi grid')
const dem = new Int16Array(gunzipSync(tile).swap16().buffer)
const mix = (a, b, t) => a + (b - a) * t
const clamp = (t) => Math.max(0, Math.min(1, t))
function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
function sample(x, z) {
  const i = Math.floor(z) * 3601 + Math.floor(x)
  return mix(mix(dem[i], dem[i + 1], x % 1), mix(dem[i + 3601], dem[i + 3602], x % 1), z % 1)
}
function hash(x, z) {
  let h = Math.imul(x, 1190494759) ^ Math.imul(z, 13337)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function noise(x, z, scale) {
  x = x / scale + 2048
  z = z / scale + 2048
  const i = x | 0,
    j = z | 0,
    u = smooth(0, 1, x - i),
    v = smooth(0, 1, z - j)
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v) - 0.5
}

// One arc-second near Fuji spans ~25 m east/west and 31 m north/south.
// Fit the volcanic massif at 40% scale. Open a basin around the existing
// course, using a second section of Misaka relief for the nearer spurs.
function elevation(x, z) {
  const dx = x - 600,
    dz = z - 850
  const u = 2618 + dx / 10.1,
    v = 1711 + dz / 12.3
  const raw = (sample(u, v) - 832) * 0.4
  const coast =
    Math.hypot(dx * 0.72, dz) - 2010 + noise(x, z, 960) * 525 + noise(x, z, 330) * 155 + noise(x, z, 87) * 42
  const apron = Math.max(-x - 810, x - 2150, -z - 845)
  const margin = mix(apron, coast, smooth(500, 1030, z))
  if (margin < -230) return -50
  const spur = sample(2648 + dx / 9.3, 1540 + (dz - 2700) / 10.5)
  const west = smooth(1250, 3420, -dx)
  const westSpur = sample(2295 + dx / 10.8, 1460 + dz / 11.2)
  const low = Math.max(
    22,
    (spur - 899) * (0.171 + 0.204 * smooth(900, 3150, Math.abs(dx))),
    west * (westSpur - 710) * 0.69
  )
  const belt = smooth(68, 515, margin) * (1 - smooth(495, 1620, margin))
  const flank = smooth(2950, 5900, Math.abs(dx)) * (1 - smooth(3500, 6800, dz))
  const far = Math.max(
    24,
    raw,
    flank * (sample(2280 + dx / 14, 1550 + dz / 13) - 660) * 0.78,
    west * (westSpur - 770) * 0.6
  )
  const forest = 1 - smooth(400, 540, far)
  const rolling = sample(2850 + dx / 7, 1510 + (dz - 2200) / 9)
  const front = smooth(58, 216, margin) * (1 - smooth(216, 526, margin)) * Math.max(0, rolling - 1050) * 0.135
  const base = far * smooth(-40, 1450, margin) + low * belt + front
  const relief = 18 * noise(x, z, 122) + 8 * noise(x, z, 54) + 4 * noise(x, z, 22)
  const slope = Math.max(0, margin) * 0.041
  const foot = mix(slope, base + relief, smooth(20, 250, margin))
  // Fade the northern and lateral apron into the existing map skirt.
  return Math.max(-50, Math.min(0, margin * 0.3) + foot + forest * smooth(50, 150, margin) * noise(x, z, 11) * 4.7)
}

const size = 2048,
  stride = size + 1,
  x0 = -7552,
  z0 = -6784
const heights = new Float32Array(stride * stride)
for (let z = 0; z <= size; z++)
  for (let x = 0; x <= size; x++) heights[z * stride + x] = elevation(x0 + 8 * x, z0 + 8 * z)

// Screen-space error measured from the nearest point of the driving area.
// Propagate each split up both sides of its hypotenuse before emitting
// either mesh. Adjacent triangles must agree even across culling tiles.
const error = new Float32Array(heights.length)
function measure(a, b, c) {
  const m = (a + b) / 2
  if (!Number.isInteger(m) || (m % stride) * 2 !== (a % stride) + (b % stride)) return 0
  const x = x0 + (m % stride) * 8,
    z = z0 + Math.floor(m / stride) * 8
  const distance = Math.max(900, Math.hypot(Math.max(0, 80 - x, x - 1330), Math.max(0, 125 - z, z - 920)))
  const deviation = Math.abs(heights[m] - (heights[a] + heights[b]) * 0.5)
  // Preserve the crater rim even where it is distant. The crown and
  // rock materials supply subpixel relief on otherwise planar slopes.
  const projected = (deviation / distance) * (heights[m] > 670 ? 4.5 : 1)
  const children = Math.max(measure(c, a, m), measure(b, c, m))
  const value = Math.fround(Math.max(projected, children))
  if (value > error[m]) {
    changed = true
    error[m] = value
  }
  return error[m]
}
const last = heights.length - 1
const halves = [
  [0, last, size],
  [last, 0, last - size]
]
// A child shared by the second half may force an extra split in the
// first. Iterate bottom-up until no shared edge changes.
let changed
do {
  changed = false
  for (const triangle of halves) measure(...triangle)
} while (changed)
const keys = new Map(),
  vertices = []
function vertex(i) {
  if (keys.has(i)) return keys.get(i)
  const id = keys.size
  keys.set(i, id)
  vertices.push(x0 + (i % stride) * 8, Math.round(heights[i] * 8), z0 + Math.floor(i / stride) * 8)
  return id
}
function mesh(limit) {
  const sectors = Array.from({ length: 16 }, () => [])
  function emit(a, b, c) {
    const m = (a + b) / 2
    if (Number.isInteger(m) && (m % stride) * 2 === (a % stride) + (b % stride) && error[m] > limit) {
      emit(c, a, m)
      emit(b, c, m)
      return
    }
    if (Math.max(heights[a], heights[b], heights[c]) < 0) return
    const x = ((a % stride) + (b % stride) + (c % stride)) / 3
    const z = (Math.floor(a / stride) + Math.floor(b / stride) + Math.floor(c / stride)) / 3
    sectors[Math.floor(z / 512) * 4 + Math.floor(x / 512)].push(vertex(a), vertex(b), vertex(c))
  }
  for (const triangle of halves) emit(...triangle)
  return sectors
}
const main = mesh(0.00225),
  mirror = mesh(0.009)
const groups = [...main, ...mirror]
const header = new Uint32Array([keys.size, ...groups.map((g) => g.length)])
if (keys.size > 65535) throw Error('Mountain mesh exceeds the 16-bit index budget')
console.log('Vertices', keys.size, 'triangles', main.flat().length / 3, 'reflection', mirror.flat().length / 3)
writeFileSync(
  'assets/world/massif.bin',
  Buffer.concat([
    Buffer.from(header.buffer),
    Buffer.from(new Int16Array(vertices).buffer),
    Buffer.from(new Uint16Array(groups.flat()).buffer)
  ])
)

// Fixed sun, same direction as daylight.ts. Sweep west to east with a
// slight southward offset towards the source. Store direct irradiance,
// openness and snow retention separately from atmospheric light.
function pack(name, width, data) {
  execFileSync(
    'magick',
    ['-size', width + 'x' + width, '-depth', '8', 'rgb:-', '-quality', '94', 'assets/world/' + name + '.webp'],
    { input: data }
  )
}
const light = Buffer.alloc(size * size * 3)
const skyline = new Float32Array(heights.length)
for (let x = 0; x < size; x++)
  for (let z = 0; z < size; z++) {
    const i = z * stride + x,
      h = heights[i]
    const shadow = x ? mix(skyline[i - 1], skyline[i - 1 + stride], 80 / 1500) - 8 * 0.26 : -80
    skyline[i] = Math.max(h, shadow)
    const dx = (heights[i + 1] - heights[x ? i - 1 : i]) / 16
    const dz = (heights[i + stride] - heights[z ? i - stride : i]) / 16
    const up = 1 / Math.sqrt(1 + dx * dx + dz * dz)
    const sun = Math.max(0, (dx + 0.26 - 0.0533 * dz) * up) * smooth(-11, 1, h - shadow)
    let cavity = 0
    for (const d of [3, 9, 23]) {
      if (x < d || x + d >= size || z < d || z + d >= size) continue
      cavity +=
        ((heights[i + d] + heights[i - d] + heights[i + d * stride] + heights[i - d * stride]) * 0.25 - h) / (8 * d)
    }
    const k = (z * size + x) * 3
    light[k] = Math.round(255 * clamp(sun))
    light[k + 1] = Math.round(255 * clamp(0.65 - 0.58 * cavity))
    light[k + 2] = Math.round(255 * clamp(0.53 + 1.6 * cavity + (up - 0.88) * 2.1 - 0.44 * dx))
  }
pack('mountain-light', size, light)

// Periodic microrelief for individual crowns and fractured rock. Baking
// these slopes avoids a procedural noise loop in every terrain fragment.
const n = 512,
  surface = Buffer.alloc(n * n * 3)
const crown = new Float32Array(n * n)
const id = (x, z) => ((z + n) % n) * n + ((x + n) % n)
for (let i = 0; i < 18000; i++) {
  const x = hash(i, 161) * n,
    z = hash(i, 222) * n,
    radius = 1.6 + hash(i, 71) * 3
  const peak = radius * (0.68 + 0.56 * hash(i, 29))
  for (let b = Math.floor(z - radius); b <= z + radius; b++)
    for (let a = Math.floor(x - radius); a <= x + radius; a++) {
      const d = ((a - x) ** 2 + (b - z) ** 2) / radius ** 2
      const k = id(a, b)
      crown[k] = Math.max(crown[k], peak * Math.sqrt(Math.max(0, 1 - d)))
    }
}
function fbm(x, z) {
  let a = 0
  for (let f = 1; f <= 128; f *= 2) {
    const scale = 64 / f
    a +=
      mix(
        mix(noise(x, z, scale), noise(x - n, z, scale), x / n),
        mix(noise(x, z - n, scale), noise(x - n, z - n, scale), x / n),
        z / n
      ) /
      f ** 0.48
  }
  return a
}
for (let z = 0; z < n; z++)
  for (let x = 0; x < n; x++) {
    const i = id(x, z)
    const dx = (crown[id(x + 1, z)] - crown[id(x - 1, z)]) * 0.5
    const dz = (crown[id(x, z + 1)] - crown[id(x, z - 1)]) * 0.5
    const beam = Math.max(0, (0.31 + dx) / Math.sqrt(1 + dx * dx + dz * dz))
    surface[i * 3] = 255 * clamp(0.05 + 0.094 * crown[i] + 0.67 * beam)
    surface[i * 3 + 1] = 255 * clamp(0.5 + 0.65 * fbm(x, z))
    surface[i * 3 + 2] = 255 * clamp(0.5 + 0.58 * fbm(z, n - x) + 0.32 * (hash(x, z) - 0.5))
  }
pack('mountain-detail', n, surface)
