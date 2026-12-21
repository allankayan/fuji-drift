// Offline ridge extraction and cylindrical atlas bake, run from the project root.
import { execFileSync } from 'node:child_process'
const width = 2172,
  height = 724
const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi))
function smooth(x) {
  const t = clamp(x, 0, 1)
  return t * t * (3 - 2 * t)
}

// Follow the strongest continuous edge inside a loose guide at quarter
// scale. The snow rim changes contrast sign so use unsigned RGB distance.
function trace(rgb, guide, name) {
  const path = new Int16Array(width * height)
  let score = new Float32Array(height)
  for (let x = 0; x < width; x++) {
    const next = new Float32Array(height).fill(-Infinity)
    const p = (x / width) * (guide.length - 1)
    const h = 4 * (guide[Math.floor(p)] * (1 - (p % 1)) + guide[Math.ceil(p)] * (p % 1))
    for (let y = Math.round(h) - 32; y <= h + 32; y++) {
      let edge = 0
      for (let c = 0; c < 3; c++) {
        const i = (y * width + x) * 3 + c
        edge += Math.abs(rgb[i - width * 3] - rgb[i]) + 0.55 * Math.abs(rgb[i - width * 6] - rgb[i + width * 3])
      }
      for (let j = y - 3; j <= y + 3; j++) {
        const cost = score[j] - 14 * Math.abs(y - j)
        if (cost > next[y]) {
          next[y] = cost
          path[x * height + y] = j
        }
      }
      const above = (y - 3) * width * 3 + x * 3
      const snow = name === 'summit' && h < 310
      const sky = rgb[above + 2] - rgb[above]
      next[y] += Math.min(180, edge) - 0.1 * (y - h) ** 2
      if (snow) {
        next[y] -= Math.max(0, 88 - sky) * 3 + (y - h) * 1.5
        for (let d = 0; d < 12; d++) {
          const a = above - d * width * 3
          next[y] -= Math.abs(rgb[a + 1] - 174) * 1.3 + Math.abs(rgb[a + 2] - 230) * 0.8
        }
      }
      if (name === 'foothills') next[y] -= Math.max(0, 176 - rgb[above]) * 6 + Math.abs(y - h) * 1.5
      if (name === 'aokigahara') next[y] -= Math.abs(y - h) * 4
      if (name === 'kaido') next[y] -= clamp(y - h, -12, 32) * 4
    }
    score = next
  }
  let y = score.indexOf(Math.max(...score))
  const line = new Int16Array(width)
  for (let x = width - 1; x >= 0; x--) {
    line[x] = y
    y = path[x * height + y]
  }
  // Reduce one-pixel steps on soft, distant ridges.
  const radius = name === 'foothills' ? 14 : name === 'summit' ? 2 : 1
  return Float32Array.from(line, (_, x) => {
    let sum = 0
    for (let i = -radius; i <= radius; i++) sum += line[clamp(x + i, 0, width - 1)]
    return sum / (2 * radius + 1)
  })
}

function range(name, base, scale, bias, guide) {
  const rgb = execFileSync(
    'magick',
    ['assets/world/' + name + '.webp', '-unsharp', '0x1.35+0.52+0.016', '-depth', '8', 'rgb:-'],
    { maxBuffer: 6e6 }
  )
  const line = trace(rgb, guide, name)
  return { rgb, base, scale, line, bias }
}
const summit = range(
  'summit',
  691,
  1,
  [0, 0, 0],
  [
    121, 117, 115, 109, 104, 100, 95, 88, 81, 75, 68, 59, 49, 40, 40, 48, 60, 70, 77, 83, 91, 97, 102, 106, 111, 118,
    121
  ]
)
const pass = range(
  'yamanami',
  694,
  0.97,
  [-5, 1, 7],
  [82, 80, 78, 79, 80, 75, 80, 86, 89, 95, 100, 106, 110, 105, 100, 96, 90, 88, 85, 81, 84, 89, 93, 97, 103]
)
const north = range(
  'misaka',
  689,
  0.97,
  [16, 3, 2],
  [
    99, 98, 95, 92, 96, 94, 91, 93, 95, 98, 103, 110, 112, 112, 113, 110, 110, 113, 118, 120, 123, 119, 119, 116, 114,
    118
  ]
)
const hills = range(
  'foothills',
  696,
  1,
  [1, 3, 9],
  [
    114, 115, 115, 118, 117, 116, 117, 119, 119, 119, 118, 117, 121, 114, 113, 118, 119, 118, 118, 119, 118, 115, 114,
    116, 117
  ]
)
const east = range(
  'kaido',
  723,
  1.08,
  [4, 0, -7],
  [
    128, 131, 130, 128, 132, 131, 130, 129, 130, 128, 126, 126, 124, 121, 118, 116, 111, 115, 119, 121, 121, 120, 119,
    118, 118
  ]
)
const bank = range(
  'aokigahara',
  710,
  1.08,
  [12, 7, 9],
  [
    165, 161, 167, 163, 159, 161, 157, 157, 159, 157, 157, 161, 159, 153, 151, 151, 153, 154, 144, 142, 141, 135, 132,
    131, 132
  ]
)

// Matching water levels and ridge heights at the joins allows a single
// opaque silhouette. Keep the angular scale fixed across the central peak.
const ranges = [summit, pass, north, bank, hills, east]
const lengths = [1800, 2112, 2070, 2070, 2070, 2070]
const joins = [224, 249, 318, 117, 212, 214]
const cols = 4064,
  rows = 544,
  pad = 16
const span = cols * 3
if (lengths.reduce((a,b) => a+b) !== span) throw Error('Ridges must cover one full turn')
const atlas = Buffer.alloc((cols + 2 * pad) * (rows + 2 * pad) * 3 * 4)
function sample(r, x, y, c) {
  const v = clamp(r.base - y, r.line[x] + 1, Math.min(height - 2, r.base))
  const k = (Math.floor(v) * width + x) * 3 + c
  return r.rgb[k] * (1 - (v % 1)) + r.rgb[k + 3 * width] * (v % 1)
}
function column(i, local) {
  const r = ranges[i],
    length = lengths[i]
  const start = r === bank ? 384 : r === summit ? 162 : 190
  const end = width - (r === summit ? 162 : 190)
  const x = clamp(Math.round(start + (local * (end - start)) / length), 0, width - 1)
  const left = joins[i] - (r.base - r.line[start]) * r.scale
  const right = joins[(i + 1) % ranges.length] - (r.base - r.line[end]) * r.scale
  const top =
    (r.base - r.line[x]) * r.scale + left * smooth(1 - local / 475) + right * smooth(1 - (length - local) / 475)
  return { r, x, top, local, length }
}
function color({ r, x, top, local, length }, y, c) {
  const h = ((r.base - r.line[x]) * y) / top
  let value = sample(r, x, h, c)
  // Kaido is an inland view. Occlude its valley floor with the lake bank.
  if (r === east) {
    const cover = 1 - smooth((h - 8) / 18)
    // Bring Kaido's saturated blue ridges into the same air as Fuji.
    value = value * [0.88, 0.8, 0.76][c] + [29, 16, 19][c]
    value += (sample(north, width - 1 - x, h, c) - value) * cover
    value += [2, 6, 30][c] * smooth((local - length + 510) / 600)
  }
  // Bring the different atmospheric casts together before relighting.
  return clamp(value + r.bias[c], 0, 255)
}
function paint(x, output) {
  let i = 0
  while (x >= lengths[i]) x -= lengths[i++]
  const a = column(i, x)
  const left = x < lengths[i] / 2
  const j = (i + (left ? ranges.length - 1 : 1)) % ranges.length
  const dist = left ? x : lengths[i] - x
  const b = column(j, left ? lengths[j] + x : x - lengths[i])
  const t = 0.5 * smooth(1 - dist / 100)
  const top = a.top + (b.top - a.top) * t
  if (!(top > 0 && top < rows - 1)) throw Error('Ridge outside the atlas strip')
  const join = left ? i : j
  for (let y = -pad; y < top + 0.5; y++) {
    const k = output - y * (cols + pad * 2) * 4
    const alpha = clamp(top - y + 0.5, 0, 1)
    const v = Math.max(0, y) / top
    let blend = 0
    if (dist < 200) {
      // A wooded spur in the foreground can occlude the neighbouring
      // valley. Keep its silhouette sharp and grade only the high haze.
      const flank = join === 1 || join === 2 ? -1 : 1
      const offset = (left ? 1 : -1) * flank * dist
      const upper = smooth((v - 0.76) / 0.2)
      const crest =
        105 -
        0.6 * offset +
        22 * smooth(-offset / 160) +
        10 * Math.sin(offset * 0.027) +
        4 * Math.sin(offset * 0.074) +
        1.4 * Math.sin(offset * 0.32) +
        1.2 * Math.sin(offset * 1.6)
      const obscured = smooth(0.5 + (crest - 210 * v) / 3.5)
      const foreground = (left ? 1 : -1) * flank > 0 ? obscured : 1 - obscured
      blend = foreground + (t - foreground) * upper
    }
    for (let c = 0; c < 3; c++) {
      const av = color(a, v * a.top, c)
      const value = blend > 0 ? av + (color(b, v * b.top, c) - av) * blend : av
      // Store linear premultiplied colour through the sRGB transfer curve
      // so mipmaps and bilinear filtering preserve coverage at the crest.
      atlas[k + c] = Math.round(value * Math.pow(alpha, 1 / 2.2))
    }
    atlas[k + 3] = Math.round(alpha * 255)
  }
}
for (let tile = 0; tile < 3; tile++) {
  for (let x = -pad; x < cols + pad; x++) {
    const start = ((tile + 1) * (rows + pad * 2) - pad - 1) * (cols + pad * 2)
    paint((tile * cols + x + span) % span, (start + x + pad) * 4)
  }
}
// Lossy WebP fills transparent pixels in blocks, corrupting premultiplied edges.
execFileSync(
  'magick',
  [
    '-size',
    '4096x1728',
    '-depth',
    '8',
    'rgba:-',
    '-quality',
    '100',
    '-define',
    'webp:lossless=true',
    '-define',
    'webp:exact=true',
    'assets/world/ranges.webp'
  ],
  { input: atlas }
)

// Check the decoded file itself. Transparent RGB is part of the shader contract.
const check = execFileSync('magick', ['assets/world/ranges.webp', '-depth', '8', 'rgba:-'], {
  maxBuffer: atlas.length + 1024
})
if (!atlas.equals(check)) throw Error('Ridge bake must preserve every RGBA channel, including transparent pixels')
