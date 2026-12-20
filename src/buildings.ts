import { walledStore } from './lots.ts'
import * as T from 'three'
import { Props, pick, V } from './geometry.ts'
import { castShade } from './light.ts'
import { at, ground, inPaddy, nearby } from './map.ts'

const wood = 0x695243,
  dark = 0x372f29
const roofs = [0x485363, 0x646e77, 0x994e34, 0x414f59, 0x855045, 0x354457]
export type Panel = 'glass' | 'entry' | 'store' | 'curtain' | 'paper' | 'inn' | 'display' | 'nets' | 'shutters'
type Finish =
  | Panel
  | 'tileNoses'
  | 'tileBack'
  | 'tileFront'
  | 'ridgeCaps'
  | 'bargeCaps'
  | 'gableCrest'
  | 'ridgeEnd'
  | 'gutter'
  | 'powerMeter'
  | 'condenser'
  | 'casing'
  | 'plaster'
  | 'plasterGable'
  | 'hip'
  | 'hipEnd'
  | 'box'
  | 'timber'
  | 'slats'
  | 'tile'
  | 'tin'
  | 'gable'
  | 'produce'
  | 'fruit'
  | 'cabbageHead'
  | 'towel'
  | 'bulletin'
  | 'schedule'
  | 'log'
  | 'pole'

// A frame faces local +Z, with positive X on the viewer's right.
export function elevation(props: Props, x: number, y: number, z: number, angle: number) {
  const right = new V(Math.cos(angle), 0, -Math.sin(angle))
  const out = new V(Math.sin(angle), 0, Math.cos(angle))
  return function box(
    u: number,
    v: number,
    t: number,
    w: number,
    h: number,
    d: number,
    tint: number,
    pitch = 0,
    finish: Finish = 'box'
  ) {
    const rotation = new T.Quaternion().setFromEuler(new T.Euler(pitch, angle, 0, 'YXZ'))
    props.place(finish, x + u * right.x + t * out.x, y + v, z + u * right.z + t * out.z, w, h, d, tint, rotation)
  }
}
export type Wall = ReturnType<typeof elevation>

function windows(
  box: Wall,
  width: number,
  depth: number,
  top: number,
  base: number,
  door: boolean,
  variant: number
) {
  const height = Math.min(3.88, top - base - 0.42)
  const bottom = door ? base : base + Math.min(0.62, (top - base - height) * 0.46)
  const bays = Math.max(1, Math.round((width - 1) / 7.6))
  const span = (width - 1.06) / bays
  const entrance = variant % bays
  for (let i = 0; i < bays; i++) {
    const u = (i - (bays - 1) * 0.5) * span
    const front = door && i === entrance
    const y = bottom + height * 0.5
    box(u, y, depth + 0.05, span, height, 1, front ? 0xf9eee1 : 0xeee7db, 0, front ? 'entry' : 'glass')
    box(u, y, depth + 0.089, 0.125, height, 0.14, wood)
    if (front) {
      box(u - span * 0.25, bottom - 0.086, depth + 0.59, span * 0.52, 0.24, 1.31, 0xa69f91)
      box(u - span * 0.25, bottom - 0.18, depth + 1.26, span * 0.55, 0.21, 0.53, 0x867f70)
    } else {
      box(u, bottom + 0.305 * height, depth + 0.142, span, 0.094, 0.29, 0x826752)
      for (const post of [-0.25, 0.25])
        box(u + post * span, y + 0.146 * height, depth + 0.081, 0.064, height * 0.65, 0.084, 0x655346)
    }
    // Storm shutters stack in a deep timber pocket at one end.
    if (!front && i === 0 && variant % 3 === 0) {
      box(u - span * 0.407, y, depth + 0.17, span * 0.185, height, 0.24, 0xaca197, 0, 'timber')
      for (let j = 0; j <= 4; j++)
        box(u - span * 0.407, bottom + height * j * 0.25, depth + 0.306, span * 0.186, 0.069, 0.056, dark)
    }
  }
  for (let j = 0; j <= bays; j++)
    box((j - bays * 0.5) * span, bottom + height * 0.5, depth + 0.13, 0.19, height + 0.12, 0.23, dark)
  box(0, bottom + height, depth + 0.17, width - 0.66, 0.17, 0.34, dark)
  box(0, bottom - 0.045, depth + 0.16, width - 0.68, 0.105, 0.36, wood)
  if (door || top - base > 4.7) {
    // Separate tiled drip roof over the first storey, on short outriggers.
    const v = bottom + height + 0.2
    box(0, v, depth + 0.64, width + 0.31, 0.145, 1.48, 0xb7b0a7, 0.235, 'tile')
    box(0, v - 0.17, depth + 1.36, width + 0.4, 0.12, 0.19, dark)
    for (let i = 0; i <= bays; i++) box((i - bays * 0.5) * span, v - 0.26, depth + 0.54, 0.11, 0.14, 1.04, wood)
  }
}

export const roofSlope = (variant: number) => 0.285 + 0.032 * (variant % 4)

export function roof(
  box: Wall,
  end: Wall[],
  w: number,
  d: number,
  h: number,
  colour: number,
  open: boolean,
  variant: number,
  plaster?: number,
  roundVent = false
) {
  const rust = [0x994e34, 0x855045, 0xa25032].includes(colour)
  const slope = roofSlope(variant)
  const span = d * 0.5 + 1.48
  const peak = h + span * slope
  const pitch = Math.atan(slope)
  const length = Math.hypot(span, span * slope)
  const paint = rust ? [0xceaf9f, 0xe5d5c6, 0xbfc6bf][variant % 3] : [0xe0dcd2, 0xa4a8a6, 0xe9e1d3][variant % 3]
  for (const g of end) {
    if (!open) {
      const spring = 1.48 * slope
      g(
        0,
        h + spring,
        w * 0.5,
        d,
        peak - h - spring,
        1,
        plaster ?? 0xd7c3b0,
        0,
        plaster ? 'plasterGable' : 'gable'
      )
      // The short rectangular strip closes the gap under the outer rafters.
      g(
        0,
        h + spring / 2,
        w * 0.5 - 0.05,
        d,
        spring + 0.04,
        0.12,
        plaster ?? 0xd7c3b0,
        0,
        plaster ? 'plaster' : 'timber'
      )
      if (roundVent) {
        const y = h + span * slope * 0.46
        g(0, y, w / 2 + 0.11, 1.03, 0.24, 1.03, 0xae9d85, Math.PI / 2, 'pole')
        g(0, y, w / 2 + 0.24, 0.79, 0.04, 0.79, dark, Math.PI / 2, 'pole')
        for (let j = -2; j <= 2; j++) g(j * 0.14, y, w / 2 + 0.29, 0.06, 0.78 - j * j * 0.047, 0.09, 0xdacdb9)
      } else {
        const rise = slope * span
        g(0, h + rise * 0.48, w / 2 + 0.09, 0.21, rise * 0.97, 0.22, wood)
        for (const side of [-1, 1]) {
          const post = (span - d * 0.24) * slope
          g(side * d * 0.24, h + post / 2, w / 2 + 0.086, 0.18, post, 0.21, dark)
        }
        // Exposed beams on the plaster fronts and louvres on the timber ends.
        if (!plaster) {
          const vent = variant % 2 ? 1.72 : 2.64
          g(0, h + rise * 0.44, w / 2 + 0.03, vent, 0.64, 0.09, 0x201c1a)
          for (let i = -1; i <= 1; i++)
            g(0, h + rise * 0.44 + i * 0.19, w / 2 + 0.13, vent + 0.08, 0.063, 0.16, wood, 0.22)
        }
      }
    }
    g(0, h - 0.06, w * 0.5 + 0.13, d + 0.53, 0.2, 0.24, wood)
    if (!rust) {
      // Rolled ceramic ridge cap with a smaller end medallion.
      g(0, peak + 0.24, w * 0.5 + 1.47, 0.5, 0.27, 0.5, 0x4d5053, Math.PI / 2, 'pole')
      g(0, peak + 0.24, w * 0.5 + 1.62, 0.42, 0.07, 0.42, 0x848582, Math.PI / 2, 'pole')
      g(0, peak + 0.24, w * 0.5 + 1.661, 0.43, 0.43, 1, 0xf1eded, 0, 'ridgeEnd')
      if (!open) g(0,peak+.319,w*.5+1.24,1,1,1,0xdedddb,0,'gableCrest')
    }
  }
  for (const s of [-1, 1]) {
    box(
      0,
      (peak + h) * 0.5,
      s * span * 0.5,
      w + 2.43,
      0.235,
      length + 0.04,
      paint,
      s * pitch,
      rust ? 'tin' : 'tile'
    )
    box(0, h - 0.087, s * span, w + 2.57, 0.18, 0.27, dark)
    if(!rust && !open)
      box(0,(peak+h)*.5,s*span*.5,w+2.43,.235,length+.04,paint,s*pitch,s>0?'tileFront':'tileBack')
    const lip=s*(span+.174)
    const metal=rust?0x907365:0x9b9792
    box(0,h-.149,lip,w+2.5,.165,.194,metal,0,'gutter')
    for(let i=1;i<=5;i++)
      box((i/6-.5)*(w+2.5),h-.15,lip,.058,.203,.229,0x6d655e,0,'gutter')
    if (!open) box(0, h + 0.19, (s * d) / 2, w + 0.08, 0.57, 0.16, dark)
    if (!rust && !open)
      box(0, h + 0.112, s * (span - 0.07), w + 2.38, 0.184, 0.44, 0x686b6b, s * pitch, 'tileNoses')
    if (!rust)
      for (const a of [-1, 1])
        box(
          a * (w * 0.5 + 1.2),
          (peak + h) * 0.5 + 0.13,
          s * span * 0.5,
          0.24,
          length + 0.26,
          0.24,
          0x626568,
          Math.PI / 2 + s * pitch,
          'pole'
        )
    // Sloping bargeboards, double ridge cover and exposed rafter tails.
    if(!rust && !open)
      for (const a of [-1,1])
        box(a*(w*.5+1.21),(peak+h)*.5+.173,s*span*.5,.34,.323,length+.286,0xc0c1c9,s*pitch,'bargeCaps')
    for (const a of [-1, 1])
      box(
        a * (w * 0.5 + 1.21),
        (peak + h) * 0.5 - 0.064,
        s * span * 0.5,
        0.135,
        0.36,
        length + 0.24,
        rust?wood:0xd9cfb8,
        s * pitch,
        rust?'box':'timber'
      )
    for (let i = 0; i <= w + 2; i += 1.02)
      box(i - w * 0.5 - 1, h + 0.042, s * (span - 0.76), 0.113, 0.163, 1.57, wood, s * pitch)
    const u = s * (w * 0.5 - 0.3)
    // Downpipe with a collector at the eave and a pair of cranked elbows.
    const pipe=s*(d*.5+.26)
    box(u,h*.5-.24,pipe,.146,h-.47,.146,metal,0,'pole')
    box(u,h-.53,(pipe+lip)/2,.15,1.55,.15,metal,Math.PI/2-s*.305,'pole')
    box(u,h-.28,lip,.22,.35,.23,metal)
    box(u,h-.72,pipe,.187,.31,.187,0x64594e,0,'pole')
    for (let y = 0.63; y < h; y += 2.25) box(u, y, s * (d * 0.5 + 0.26), 0.172, 0.093, 0.173, dark, 0, 'pole')
  }
  box(0, peak + 0.04, 0, w + 2.57, 0.237, 0.59, dark)
  box(0, peak + 0.22, 0, w + 2.93, 0.19, 0.4, rust ? 0x684a39 : 0x535454)
  if(!rust) {
    if(!open) {
      box(0,peak+.353,0,w+2.64,.204,.405,0x646363)
      box(0,peak+.447,0,w+2.67,.08,.473,0x817c76)
    }
    box(0,peak+(open?.31:.563),0,w+(open?2.96:2.68),.316,.477,0xc0c3cc,0,'ridgeCaps')
  }
}

export function builders(props: Props) {
  return function house(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    angle = 0,
    colour = pick(roofs),
    open = false,
    special?: 'shop'
  ) {
    castShade(x, z, Math.hypot(w, d) * 0.9, 0.87)
    props.planting.reserve(x, z, Math.hypot(w, d) / 2 + 2)
    props.cover.terrain.clear(x, z, w / 2 + 0.5, d / 2 + 0.5, angle, true)
    const y = ground(x, z)
    const sides = Array.from({ length: 4 }, (_, i) => elevation(props, x, y, z, angle + i * Math.PI * 0.5))
    const [front, right, back, left] = sides
    const variant = Math.abs(Math.round(x * 13 + z * 7)) % 17
    const road = nearby(x, z)
    const facing = at(road.s)
    front(0, -2.16, 0, w + 0.54, 5, d + 0.54, 0x817d73)
    if (!open) {
      const wall = pick([0xc3b9b6, 0xe6d7ce, 0xfffff8, 0xdebfac])
      const barn = x>965 && z<557
      front(0, h * 0.5, 0, w, h, d, wall, 0, barn?'slats':'timber')
      if (barn) for (const b of [front, back]) {
        // Cleats across the weatherboard siding and exposed nail battens.
        for(let i=1;i<12;i++){
          const u = w*(i/12-.5)
          b(u,.5*h,d*.5+.047,.058,h-.36,.066,i%3 ? 0x574537 : 0x362920)
        }
        b(0,.71,d*.5+.064,w,.136,.105,0x64513d)
      }
      for (let i = 0; i < 4; i++) {
        const along = i % 2 === 0,
          width = along ? w : d,
          depth = (along ? d : w) * 0.5
        const box = sides[i]
        box(0, 0.39, depth, width, 0.2, 0.3, dark)
        box(0, h - 0.31, depth, width, 0.24, 0.31, dark)
        if (special === 'shop' && i === 0) continue
        const levels = h > 7.5 ? 2 : 1
        const door = along && (i === 0) === Math.sin(angle) * (facing.x - x) + Math.cos(angle) * (facing.z - z) > 0
        if (door && road.d < 33) {
          const bays = Math.max(1, Math.round((width - 1) / 7.6))
          const u = ((((variant + i) % bays) - (bays - 1) * 0.5 - 0.25) * (width - 1.06)) / bays
          const a = angle + i * Math.PI * 0.5
          function point(u: number, v: number) {
            const px = x + Math.cos(a) * u + Math.sin(a) * v,
              pz = z + Math.cos(a) * v - Math.sin(a) * u
            return new V(px, ground(px, pz), pz)
          }
          // Worn stone flags link the doorstep to the nearest lane.
          for (let j = 0; j < 20; j++) {
            const t = depth + 1.93 + j * 0.84
            const p = point(u, t)
            const d = nearby(p.x, p.z).d
            if (d < 7.22 || d > road.d || t > depth + 11) break
            props.cover.terrain.clear(p.x, p.z, 1.21, 0.51, a)
            box(u, p.y - y - 0.055, t, 2.1, 0.19, 0.818, j % 3 === 0 ? 0x90897e : 0xa09d92)
          }
          for (let j = 0; j < 4; j++) {
            const k = u + (u > 0 ? -1 : 1) * (2.41 + j * 0.87)
            const p = point(k, depth + 0.81)
            if (nearby(p.x, p.z).d < 7.3) continue
            const h = 0.29 + 0.18 * Math.cos(2.15 * j + variant) ** 2
            box(k, p.y - y + h * 0.5, depth + 0.81, 0.54, h, 0.54, j % 2 ? 0x93492b : 0x585956, 0, 'pole')
            box(k, p.y - y + h, depth + 0.81, 0.63, 0.1, 0.63, j % 2 ? 0xa35f40 : 0x686867, 0, 'pole')
            props.place(j === 1 ? 'hydrangea' : 'fern', p.x, p.y + h + 0.34, p.z, 1.03, 1.11, 1.04, 0xecddb7, j)
          }
        }
        // The buildings on the open pasture have tall footings downhill.
        // Let scrub colonise their corners, keeping steps and tracks open.
        if (x > 775 && !special) {
          const a = angle + i * Math.PI * .5
          for (let k = 0; k < width; k++) {
            const u = k - width * .5 + .31 * Math.sin(k * 13 + z)
            if (door && Math.abs(u) < .38 * width) continue
            const patch = Math.cos(u * .81 + a * 4 + x) + .47 * Math.sin(k * 1.53 + z)
            if (patch < -.68) continue
            const v = depth + 1.71 + .54 * Math.sin(k * 3.82 + x)
            const px = x + Math.cos(a) * u + Math.sin(a) * v
            const pz = z + Math.cos(a) * v - Math.sin(a) * u
            const soil = props.cover.terrain
            if (!soil.canPlant(px, pz, .54) || inPaddy(px, pz)) continue
            const py = soil.elevation(px, pz)
            const size = .94 + .53 * patch + Math.min(.95, Math.max(0, y - py) * .32)
            const plant = patch > .16 ? 'scrub' : k % 3 ? 'woodFern' : 'fleabane'
            props.place(plant, px, py + size * .33, pz, size * 1.56, size, size * 1.13, 0xcace97, px)
            castShade(px, pz, size * 1.22, .61)
          }
        }
        if (along || road.d < 60) {
          const span = along ? width : Math.min(width * 0.71, 8.3)
          windows(box, span, depth, h / levels, 0.42, door, variant + i)
          if (levels === 2) windows(box, span, depth, h, h * 0.5 + 0.09, false, variant + 1)
        }
      }
    }
    for (const a of [-1, 1])
      for (const b of [-1, 1]) front(a * (w * 0.5 - 0.06), h * 0.5, b * (d * 0.5 - 0.06), 0.28, h, 0.28, dark)
    if (special === 'shop') roof(right, [front, back], d, w, h, colour, open, variant)
    else roof(front, [right, left], w, d, h, colour, open, variant)
    return front
  }
}

// A small plastered storehouse set behind the garden wall beyond the workshop.
// The street elevation has barred vents and a skirt of charred boards.
export function storehouse(props: Props) {
  const [, x, z, width, depth, angle] = walledStore
  const y = ground(x, z)
  castShade(x, z, 11, 0.88)
  props.cover.terrain.clear(x, z, 7.5, 4.9, angle, true)
  props.planting.reserve(x, z, 8.5)
  const [back, right, street, left] = Array.from({ length: 4 }, (_, i) =>
    elevation(props, x, y, z, angle + i * Math.PI * 0.5)
  )
  back(0, -1.02, 0, 13.43, 2.96, 8.91, 0x72685b)
  back(0, 2.77, 0, width, 5.24, depth, 0xe9dcc7, 0, 'plaster')
  back(0, 1.49, 0, 13.29, 2.15, 8.83, 0x958882, 0, 'timber')
  back(0, 2.51, 0, 13.45, 0.17, 9.12, dark)
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) back(s * 6.46, 2.9, t * 4.29, 0.34, 5.18, 0.34, wood)
    street(3.43 * s, 3.8, 4.34, 2.47, 1.63, 0.18, 0x574938)
    street(3.43 * s, 3.8, 4.46, 2.13, 1.32, 0.08, 0x25231f)
    for (let j = -4; j <= 4; j++) street(3.43 * s + j * 0.22, 3.8, 4.56, 0.082, 1.39, 0.14, wood)
    street(3.43 * s, 4.72, 4.71, 2.86, 0.13, 1.04, 0xd4cab9, 0.24, 'tile')
  }
  left(0, 2.21, 6.69, 7.64, 3.6, 1, 0xebe4da, 0, 'entry')
  left(0, 4.22, 7.12, 8.8, 0.26, 2, 0xd3c6b8, 0.21, 'tile')
  left(-1.9, 0.26, 7.28, 4.11, 0.41, 1.29, 0x837965)
  for (const u of [-3.88, 0, 3.88]) left(u, 2.13, 6.73, 0.14, 3.81, 0.16, dark)
  for (const u of [-3.56, -0.39]) left(u, 2.04, 7.5, 0.15, 3.92, 0.17, wood)
  left(-1.95, 3.63, 7.51, 3.47, 0.18, 0.26, dark)
  roof(back, [left, right], width, depth, 5.38, 0x485363, false, 3, 0xe9dcc7)
  for (let j = -6; j <= 7; j++) {
    const u = j * 1.38
    street(u, 0.43, 6.29, 1.36, 1.19, 0.51, j % 2 ? 0x807d6d : 0x79796e)
    street(u, 1.08, 6.29, 1.375, 0.15, 0.65, 0x454239)
    if (j % 4 === 0) street(u, 0.63, 6.29, 0.61, 1.57, 0.64, 0x6a685e)
    const px = x - u * Math.cos(angle) - 5.46 * Math.sin(angle),
      pz = z + u * Math.sin(angle) - 5.46 * Math.cos(angle)
    props.place('branch', px, y + 1.09 + 0.23 * Math.cos(j * 2.7), pz, 2.19, 1.97, 1.9, 0x96a96a, j)
    if (j % 3 === 0) props.place('hydrangea', px, y + 0.66, pz - 1.6, 1.77, 1.57, 1.5, 0xf6e6db, j)
  }
}
