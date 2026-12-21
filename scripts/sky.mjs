// Bake the upper hemisphere of Kloofendal 48d (Pure Sky) into a local
// sRGB texture. See assets/world/horizon.md for source and invocation.
import { execFileSync } from 'node:child_process'

const width = 16384,
  height = width / 4
const pixels = execFileSync(
  'magick',
  [
    process.argv[2],
    '-crop',
    width + 'x' + height + '+0+0',
    '+repage',
    '-define',
    'quantum:format=floating-point',
    '-endian',
    'LSB',
    '-depth',
    '32',
    'rgb:-'
  ],
  { maxBuffer: 820_000_000 }
)
const hdr = new Float32Array(pixels.buffer, pixels.byteOffset, pixels.byteLength / 4)
if (hdr.length !== width * height * 3) throw Error('Expected the 16k HDR panorama')
const rgb = Buffer.alloc(hdr.length)
function encode(c) {
  return Math.round(255 * Math.pow(Math.max(0, Math.min(1, c)), 1 / 2.2))
}
for (let y = 0; y < height; y++) {
  const alt = ((height - y) * 2 * Math.PI) / width
  for (let x = 0; x < width; x++) {
    // Remove the source's solar hot spot with a broad local exposure
    // adjustment and a soft shoulder. The game supplies its own HDR disc.
    const delta = (x / width - 0.595) * 2 * Math.PI
    const cosine = Math.cos(alt) * Math.cos(0.835) * Math.cos(delta) + Math.sin(alt) * Math.sin(0.835)
    const exposure = 1.23 / (1 + 1.9 * Math.exp(8 * (cosine - 1)))
    const k = (y * width + x) * 3
    const r = hdr[k] * exposure,
      g = hdr[k + 1] * exposure,
      b = hdr[k + 2] * exposure
    const blue = Math.max(0, b - r)
    const scale = 1 / (1 + Math.pow(Math.max(r, g, b), 3)) ** (1 / 3)
    const bright = Math.max(0, Math.min(1, (r - 1.6) * 0.5))
    // Suppress the small, blown-out opening in the overhead cloud.
    const diffuse = 0.93 * Math.exp(-236 * (1 - cosine))
    rgb[k] = encode(((r - 0.16 * blue) * scale * (1 - bright) + 0.96 * bright) * (1 - diffuse) + 0.44 * diffuse)
    rgb[k + 1] = encode(((g + 0.135 * blue) * scale * (1 - bright) + 0.98 * bright) * (1 - diffuse) + 0.55 * diffuse)
    rgb[k + 2] = encode(((b + 0.23 * blue) * scale * (1 - bright) + bright) * (1 - diffuse) + 0.74 * diffuse)
  }
}
// Most views use the first 18 degrees. Match horizontal density there
// and progressively thin the rows towards the zenith.
const cols = 4080,
  rows = 1344,
  pad = 8
const atlas = Buffer.alloc((cols + pad * 2) * (rows + pad * 2) * 3 * 3)
for (let tile = 0; tile < 3; tile++) {
  for (let y = -pad; y < rows + pad; y++) {
    const t = Math.max(0, Math.min(1, (y + 0.5) / rows))
    const elevation = t <= 0.45 ? t / 2.25 : 0.2 + ((t - 0.45) * 0.55) / (1.2375 - 1.5625 * (t - 0.45))
    const v = Math.max(0, Math.min(height - 1, height * (1 - elevation) - 0.5))
    const row = (tile + 1) * (rows + 2 * pad) - pad - y - 1
    for (let x = -pad; x < cols + pad; x++) {
      const u = ((((x + tile * cols + 3 * cols) % (3 * cols)) + 0.5) * width) / (3 * cols) - 0.5
      const i = (Math.floor(v) * width + Math.floor(u)) * 3
      const j = v >= height - 1 ? i : i + 3 * width
      const dx = u % 1,
        dy = v % 1
      for (let c = 0; c < 3; c++) {
        const a = i + c,
          b = j + c,
          next = Math.floor(u) === width - 1 ? 3 - 3 * width : 3
        atlas[(row * (cols + pad * 2) + x + pad) * 3 + c] = Math.round(
          (rgb[a] * (1 - dx) + rgb[a + next] * dx) * (1 - dy) + (rgb[b] * (1 - dx) + rgb[b + next] * dx) * dy
        )
      }
    }
  }
}
execFileSync(
  'magick',
  [
    '-size',
    '4096x4080',
    '-depth',
    '8',
    'rgb:-',
    '-unsharp',
    '0x1.6+0.65+0.008',
    '-quality',
    '97',
    'assets/world/day-sky.webp'
  ],
  { input: atlas }
)
