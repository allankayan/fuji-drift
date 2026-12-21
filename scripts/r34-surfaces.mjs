// Deterministic linear material maps for the R34, generated offline.
// Run with node scripts/r34-surfaces.mjs (ImageMagick with WebP support).
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const tau = 2 * Math.PI
const clamp = x => Math.max(0, Math.min(1, x))
let seed = 0x34
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}

function save(name, size, pixel) {
  const data = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const values = pixel(x, y)
    for (let c = 0; c < 4; c++) data[(x + y * size) * 4 + c] = Math.round(255 * clamp(values[c]))
  }
  writeFileSync('assets/r34/' + name + '.webp', execFileSync('magick', [
    '-size', size + 'x' + size, '-depth', '8', 'rgba:-', '-define', 'webp:lossless=true', 'webp:-'
  ], { input: data, maxBuffer: data.length }))
}

// A 144 mm tile. Periodic bicubic noise at three wavelengths models
// the slight flow of the varnish independently from the metal flakes.
const n = 512
function noise(cells) {
  const values = Float32Array.from({ length: cells * cells }, () => random() - .5)
  function cubic(a, b, c, d, t) {
    return b + .5 * t * (c - a + t * (2*a - 5*b + 4*c - d + t * (3*(b-c) + d-a)))
  }
  return (x, y) => {
    x *= cells / n
    y *= cells / n
    const ix = Math.floor(x), iy = Math.floor(y)
    const at = (u, v) => values[(ix+u+cells)%cells + cells*((iy+v+cells)%cells)]
    const row = v => cubic(at(-1,v), at(0,v), at(1,v), at(2,v), x-ix)
    return cubic(row(-1), row(0), row(1), row(2), y-iy)
  }
}
const flow = noise(9), coat = noise(48), grain = noise(131)
const height = (x,y) => 4*flow(x,y) + 1.1*coat(x,y) + .32*grain(x,y)
save('lacquer', n, (x,y) => {
  const dx = 2.1 * (height(x-1,y) - height(x+1,y))
  const dy = 2.1 * (height(x,y+1) - height(x,y-1))
  const inv = .5 / Math.hypot(dx, dy, 1)
  return [.5 + inv*dx, .5 + inv*dy, .5 + inv, .5 + .31*coat(x,y) + .28*grain(x,y)]
})
// R is a flake glint mask, G/B are glTF perceptual roughness and metalness.
// Alpha gives each platelet a different orientation under moving light.
save('metallic', n, (x,y) => {
  const particle = random() ** 3
  const mix = .4*grain(x,y) + .27*coat(x,y)
  return [particle, .344 + .057*mix - .045*particle, .68 + .065*mix + .2*particle, .02 + .98*random()]
})

// Tooling beneath the curved tail lens. The clear face is smooth.
// RG store the directions of the internal reflector facets, B stores
// transmission, A stores the return from the moulded catadioptric cells.
save('prisms', 768, (x,y) => {
  const u = (x-383.5)/376, v = (y-383.5)/376
  const r = Math.hypot(u,v)
  const a = Math.atan2(v,u)/tau
  const centre = r < .48
  const band = Math.floor(r * 34)
  const pitch = centre ? 37 : 124
  const phase = a*pitch + .5*(band%2)
  const saw = v => v - Math.floor(v) - .5
  const across = centre ? saw(34*u) : saw(phase)
  const along = centre ? saw(34*v) : saw(34*r)
  const tool = Math.cos(tau*r*116)
  const bevel = Math.max(Math.abs(across),Math.abs(along))
  const edge = clamp((bevel-.412)*13)
  const facet = Math.cos(tau*(.32*Math.floor(phase)+.43*band))
  const dx = centre ? across : (along*u-across*v)/r
  const dy = centre ? along : (along*v+across*u)/r
  const border = Math.min(Math.abs(r-.48), Math.abs(r-.925), Math.abs(r-.984))
  const intensity = (.78-.39*edge+.08*facet+.075*tool) * (.32+.68*clamp(115*border))
  const spark = Math.max(0, 1-3.1*Math.abs(along-.16*facet)-1.6*Math.abs(across))
  return [.5+.65*dx, .5+.65*dy, intensity, .06+.92*spark]
})

// Plain satin carbon, a 2/2 twill under clear resin. The yarn axes turn
// through 90 degrees where a tow crosses under the next pair of strands.
function relief(name, height, strength) {
  save(name, n, (x,y) => {
    const dx = (height(x-1,y) - height(x+1,y)) * strength
    const dy = (height(x,y+1) - height(x,y-1)) * strength
    const inv = .5 / Math.hypot(dx, dy, 1)
    return [.5 + inv*dx, .5 + inv*dy, .5 + inv, .06+.91*height(x,y)]
  })
}
const wrap = f => f - Math.floor(f)
relief('twill', (x,y) => {
  const u = (x+y)/16, v = (x-y)/16
  const over = (Math.floor(u)+Math.floor(v)) & 3
  const [a,b] = over < 2 ? [u,v] : [v,u]
  const tow = Math.sin(Math.PI*wrap(a))**.45
  const fiber = Math.sin(tau*(4*a+b/32))
  return .11 + tow*(.51+.16*Math.cos(Math.PI*(wrap(b)+(over&1)-1))+.075*fiber)
}, .95)

// Eight repeated pitches per tile, eight tiles around the tyre. The main
// circumferential grooves are geometry. The sipes meet them at the shoulders.
relief('tread', (x,y) => {
  const u = Math.abs(x/n-.5)*.216
  const t = 8*y/n
  const phase = u > .064 ? t - 7*u : t + 14*u + .37
  const shoulder = clamp((u-.065)*460)
  const sipe = Math.abs(wrap(phase)-.5)
  const channel = clamp((sipe-.015-.055*shoulder)*31)
  const notch = clamp(Math.abs(wrap(t+u*5)-.5)*55)
  const block = u < .015 || (u > .027 && u < .038) ? .98 : channel
  return .09 + .76*block*(u > .092 ? notch : 1) + .09*grain(x,y)
}, 2.4)
