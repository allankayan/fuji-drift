import { downspout, gutter } from './rainware.ts'
import { sheetRoof } from './sheetRoof.ts'
import { walledStore } from './lots.ts'
import * as T from 'three'
import { Props, V } from './geometry.ts'
import { castShade } from './light.ts'
import { ground } from './map.ts'

const wood = 0x695243,
  dark = 0x372f29
export type Panel = 'glass' | 'entry' | 'store' | 'curtain' | 'paper' | 'inn' | 'display' | 'nets' | 'shutters'
type Finish =
  | Panel
  | 'tileNoses'
  | 'gateTiles'
  | 'gateFront'
  | 'gateBack'
  | 'hipCourses'
  | 'endCourses'
  | 'tileBack'
  | 'tileFront'
  | 'ridgeCaps'
  | 'bargeCaps'
  | 'gableCrest'
  | 'ridgeEnd'
  | 'gutter'
  | 'downpipe'
  | 'firewood'
  | 'washer'
  | 'trough'
  | 'powerMeter'
  | 'condenser'
  | 'fanGuard'
  | 'pressureHoses'
  | 'casing'
  | 'lamp'
  | 'plaster'
  | 'plasterGable'
  | 'hip'
  | 'hipEnd'
  | 'drape'
  | 'blind'
  | 'ivy'
  | 'framing'
  | 'batten'
  | 'footing'
  | 'steelwork'
  | 'drainPipe'
  | 'box'
  | 'board'
  | 'boardEnd'
  | 'joinery'
  | 'floor'
  | 'tools'
  | 'totan'
  | 'peg'
  | 'fitting'
  | 'hose'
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
export function elevation(
  props: Props,
  x: number,
  y: number,
  z: number,
  angle: number,
  anchor?: { x: number; z: number },
  stock: Finish = 'box'
) {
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
    finish: Finish = stock,
    roll = 0
  ) {
    const rotation = new T.Quaternion().setFromEuler(new T.Euler(pitch, angle, roll, 'YXZ'))
    props.place(finish, x + u * right.x + t * out.x, y + v, z + u * right.z + t * out.z, w, h, d, tint, rotation, anchor)
  }
}
export type Wall = ReturnType<typeof elevation>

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
  const paint = [0xe0dcd2, 0xa4a8a6, 0xe9e1d3][variant % 3]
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
      if (!open) g(0,peak+.319,w*.5+1.24,1,1,1,0xa2a19f,0,'gableCrest')
    }
  }
  for (const s of [-1, 1]) {
    if (rust) {
      // Lay both rows downhill so laps shed rain towards the gutter.
      const rear: Wall = (x,y,z,a,b,c,tint,tilt=0,finish) => box(-x,y,-z,a,b,c,tint,-tilt,finish)
      sheetRoof(s>0 ? box : rear, 0, 0, peak+.096, w+2.43, span, slope, variant+(s>0?2:0))
    } else {
      box(0,(peak+h)/2,s*span/2,w+2.43,.235,length+.04,paint,s*pitch,'tile')
    }
    box(0, h - 0.087, s * span, w + 2.57, 0.18, 0.27, dark)
    if(!rust && !open)
      box(0,(peak+h)*.5,s*span*.5,w+2.43,.235,length+.04,paint,s*pitch,s>0?'tileFront':'tileBack')
    const lip=s*(span+.174)
    const metal=rust?0x907365:0x9b9792
    gutter(box,w+2.5,h-.102,lip,metal)
    if (!open) box(0, h + 0.19, (s * d) / 2, w + 0.08, 0.57, 0.16, dark)
    if (!rust && !open)
      box(0, h + 0.112, s * (span - 0.07), w + 2.38, 0.184, 0.44, 0x78797a, s>0 ? pitch : Math.PI-pitch, 'tileNoses')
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
        box(a*(w*.5+1.21),(peak+h)*.5+.173,s*span*.5,.34,.323,length+.286,0x8e9198,s*pitch,'bargeCaps')
    if (!rust) for (const a of [-1, 1])
      box(
        a * (w * 0.5 + 1.21),
        (peak + h) * 0.5 - 0.064,
        s * span * 0.5,
        0.135,
        0.36,
        length + 0.24,
        0xb6a994,
        s * pitch,
        'framing'
      )
    if (!rust) {
      const tails = Math.ceil((w+1.98)/.646)
      for (let i=0;i<=tails;i++) {
        const u=(i/tails-.5)*(w+1.98)
        box(u,h+.024,s*(span-.79),.12,.191,1.58,i%3?wood:0x805f49,s*pitch,'batten')
      }
    }
    downspout(box,s*(w*.5-.3),h-.102,lip,s*(d*.5+.26),metal)
  }
  box(0, peak + 0.04, 0, w + 2.57, 0.237, 0.59, dark)
  box(0, peak + 0.22, 0, w + 2.93, 0.19, 0.4, rust ? 0x684a39 : 0x535454)
  if(!rust) {
    if(!open) {
      box(0,peak+.353,0,w+2.64,.204,.405,0x646363)
      box(0,peak+.447,0,w+2.67,.08,.473,0x817c76)
    }
    box(0,peak+(open?.31:.563),0,w+(open?2.96:2.68),.316,.477,0x868993,0,'ridgeCaps')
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
    elevation(props, x, y, z, angle + i * Math.PI * 0.5, undefined, 'framing')
  )
  back(0, -1.02, 0, 13.43, 2.96, 8.91, 0x72685b, 0, 'footing')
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
  left(-1.9, 0.26, 7.28, 4.11, 0.41, 1.29, 0x837965, 0, 'footing')
  for (const u of [-3.88, 0, 3.88]) left(u, 2.13, 6.73, 0.14, 3.81, 0.16, dark)
  for (const u of [-3.56, -0.39]) left(u, 2.04, 7.5, 0.15, 3.92, 0.17, wood)
  left(-1.95, 3.63, 7.51, 3.47, 0.18, 0.26, dark)
  roof(back, [left, right], width, depth, 5.38, 0x485363, false, 3, 0xe9dcc7)
  for (let j = -6; j <= 7; j++) {
    const u = j * 1.38
    street(u, 0.43, 6.29, 1.36, 1.19, 0.51, j % 2 ? 0x807d6d : 0x79796e, 0, 'footing')
    street(u, 1.08, 6.29, 1.375, 0.15, 0.65, 0x454239, 0, 'footing')
    if (j % 4 === 0) street(u, 0.63, 6.29, 0.61, 1.57, 0.64, 0x6a685e, 0, 'footing')
    const px = x - u * Math.cos(angle) - 5.46 * Math.sin(angle),
      pz = z + u * Math.sin(angle) - 5.46 * Math.cos(angle)
    props.place('branch', px, y + 1.09 + 0.23 * Math.cos(j * 2.7), pz, 2.19, 1.97, 1.9, 0x96a96a, j)
    if (j % 3 === 0) props.place('ajisai', px, y + 0.66, pz - 1.6, 1.77, 1.57, 1.5, 0xf6e6db, j)
  }
}
