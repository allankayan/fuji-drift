import { ivy } from './creeper.ts'
import { blind, foundation, sash } from './frontage.ts'
import { downspout, gutter } from './rainware.ts'
import { stackStones } from './stonework.ts'
import { fieldstone } from './materials.ts'
import { onFootway } from './gardens.ts'
import { Quaternion, type Vector3 } from 'three'
import { aerial, condenser, cylinders } from './household.ts'
import { elevation, roof, roofSlope, storehouse, type Panel, type Wall } from './buildings.ts'
import { Props, V, pick } from './geometry.ts'
import { castShade } from './light.ts'
import { ground, nearby } from './map.ts'
import { lots, serviceSite, type Lot } from './lots.ts'

const beam = 0x695044,
  dark = 0x382e27,
  slate = 0x606369

function opening(wall: Wall, kind: Panel, x: number, z: number, w: number, base = 0.52, h = 3.28) {
  const y = base + h / 2
  wall(x, y, z + 0.056, w, h, 1, 0xffffff, 0, kind)
  for (const s of [-1, 1]) wall(x + (s * w) / 2, y, z + 0.12, 0.16, h + 0.2, 0.21, dark)
  wall(x, base, z + 0.14, w + 0.3, 0.12, 0.33, beam)
  wall(x, base + h, z + 0.13, w + 0.25, 0.16, 0.27, dark)
  sash(wall,kind,x,base,z,w,h)
  if (kind === 'nets') {
    for (const s of [-1, 1]) wall(x + s * w * 0.18, y, z + 0.16, 0.17, h, 0.26, beam)
  }
}

function hood(wall: Wall, x: number, z: number, w: number, h: number, span: number, tin = false) {
  wall(x, h, z + span / 2, w, 0.17, span * 1.065, tin ? 0xd5c8bb : 0xd1cdc3, 0.29, tin ? 'tin' : 'tile')
  wall(x, h - span * 0.15 - 0.075, z + span, w + 0.06, 0.17, 0.21, dark)
  for (const s of [-1, 1]) wall(x + s * (w / 2 - 0.15), h - 0.1, z + span / 2, 0.13, 0.21, span * 1.1, beam, 0.29)
}

function lattice(wall: Wall, x: number, z: number, w: number, y: number, h: number) {
  const bars = Math.ceil(w / 0.19)
  for (let i = 0; i <= bars; i++) wall(x - w / 2 + (i * w) / bars, y, z, 0.072, h, 0.105, i % 4 ? beam : dark)
  for (const t of [-0.46, 0, 0.46]) wall(x, y + h * t, z, w + 0.12, 0.087, 0.15, dark)
}

// Four sloping planes meet at capped hips. On the farmhouse the roof
// changes pitch and ends in a short, white ventilated gable over the porch.
function hipRoof(
  props: Props,
  sides: Wall[],
  point: (x: number, y: number, z: number) => Vector3,
  w: number,
  d: number,
  h: number,
  farm: boolean
) {
  const a = w / 2 + 1.3,
    b = d / 2 + 1.3
  const topX = a * 0.46,
    topZ = farm ? b * 0.46 : 0
  const rise = (b - topZ) * (farm ? 0.38 : 0.44)
  sides.forEach((face, i) => {
    const half = i % 2 ? b : a
    const edge = i % 2 ? a : b
    const run = edge - (i % 2 ? topX : topZ)
    const triangular=i%2 && !farm
    const length=Math.hypot(run,rise)
    const pitch=Math.atan2(rise,run)
    face(0,h+rise/2,edge-run/2,half*2,.21,length,0xe7dcd1,pitch,triangular?'hipEnd':'hip')
    face(0,h+rise/2,edge-run/2,half*2,.21,length,0xe7dcd1,pitch,triangular?'endCourses':'hipCourses')
    face(0, h + 0.11, edge - 0.07, half * 2, 0.18, 0.44, 0x64686c, Math.atan2(rise, run), 'tileNoses')
    face(0, h + 0.19, edge - 1.3, (half - 1.3) * 2, 0.8, 0.17, dark)
    face(0, h - 0.1, edge, half * 2 + 0.11, 0.22, 0.22, dark)
    gutter(face,half*2+.32,h-.097,edge+.17,0x958072)
    const tails = Math.floor((half-1.42)/.64)
    for (let j=-tails;j<=tails;j++)
      face(j*.64,h+.043,edge-.64,.113,.156,1.37,j%3?beam:0x7a593f,Math.atan2(rise,run),'batten')

  })
  const head = h + rise
  for (const u of [-1, 1]) for (const v of [-1, 1]) {
    const base=point(u*a,h+.08,v*b)
    const peak=point(u*topX,head+.1,v*topZ)
    props.beam(base,peak,.38,slate,true)
    const mid=base.clone().lerp(peak,.5)
    const angle=new Quaternion().setFromUnitVectors(new V(1,0,0),base.clone().sub(peak).normalize())
    props.place('ridgeCaps',mid.x,mid.y+.131,mid.z,base.distanceTo(peak)+.18,.393,.393,0x838794,angle)
  }
  if (!farm) {
    sides[0](0, head + 0.14, 0, 2 * topX + 0.36, 0.31, 0.43, slate)
    sides[0](0,head+.328,0,2*topX+.571,.279,.417,0x898c92,0,'ridgeCaps')
    return
  }
  const cap = topX * 0.6
  for (const s of [-1, 1]) {
    const end = sides[s === 1 ? 0 : 2]
    end(0, head - 0.06, topZ, topX * 2, cap, 1, 0xfffcf0, 0, 'plasterGable')
    end(0, head, topZ, topX * 2, 0.2, 0.28, beam)
    end(0, head + 0.72, topZ + 0.04, 1.48, 1.16, 0.12, dark)
    for (let j = -3; j <= 3; j++) end(j * 0.21, head + 0.72, topZ + 0.13, 0.08, 1.17, 0.15, 0xc3b197)
    sides[1](
      0,
      head + cap / 2,
      (s * topX) / 2,
      2 * topZ + 1.15,
      0.24,
      Math.hypot(topX, cap) + 0.38,
      0xede8e4,
      s * Math.atan(0.6),
      'tile'
    )
    for (const v of [-1, 1])
      props.beam(point(0, head + cap, v * (topZ + 0.55)), point(s * topX, head, v * (topZ + 0.55)), 0.25, dark)
  }
  sides[0](0, head + cap + 0.16, 0, 0.43, 0.29, topZ * 2 + 1.55, slate)
}

// Each frontage returns the door offset for its threshold and approach.
type HouseFrame = {
  props: Props
  kind: Lot[0]
  front: Wall
  right: Wall
  left: Wall
  frame: (u: number, v: number) => Wall[]
  point: (u: number, y: number, v: number) => Vector3
  w: number
  d: number
  h: number
  edge: number
  face: number
  colour: number
  plaster: number
  facing: number
  annex: number
  offset: number
  shed: boolean
}

function veranda({ front, edge, face, w, h }: HouseFrame) {
  front(0, 0.63, edge - 0.81, w + 0.22, 0.24, 2.26, 0xe3ccad, 0, 'timber')
  for (let j = 0; j <= 4; j++) {
    const u = (w - 0.36) * (j / 4 - 0.5)
    front(u, h / 2, edge, 0.23, h, 0.23, beam)
    front(u, 0.1, edge, 0.56, 0.78, 0.55, 0x817d72, 0, 'footing')
    front(u, h - 0.33, edge, 0.25, 0.32, 0.86, dark)
  }
  front(0, h - 0.11, edge, w + 0.6, 0.29, 0.31, dark)
  // The veranda carries its own joists and exposed board ends.
  for (let j = 0; j < 8; j++)
    front(0, 0.743, edge + 0.25 - j * 0.27, w + 0.24, 0.067, 0.255, j % 3 ? 0x91694c : 0x79543e)
  for (let j = -7; j <= 7; j++) front((j * w) / 15, 0.47, edge - 0.63, 0.16, 0.19, 2.15, beam)
  for (const s of [-1, 0, 1])
    opening(front, s ? 'paper' : 'curtain', (s * (w - 0.9)) / 3, face, (w - 0.9) / 3, 0.77, 3.12)
  return 0
}

function upperStorey({ kind, front, face, w }: HouseFrame) {
  let door = 0
  const inn = kind === 'inn'
  const center = inn ? 5 : 3.7
  const bay = (w - 0.86 - center) / 2
  opening(front, inn ? 'inn' : 'entry', 0, face, center, 0.46, 3.21)
  for (const s of [-1, 1]) {
    opening(front, inn && s < 0 ? 'display' : 'glass', (s * (bay + center)) / 2, face, bay)
    front(s * (w / 2 - 1.5), 6.1, face + 0.09, 0.18, 4, 0.17, beam)
  }
  hood(front, 0, face, w + 1.23, 4.09, 1.72)
  if (inn) {
    const span = w - 2.2
    for (const s of [-1, 1]) opening(front, 'curtain', (s * span) / 4, face, span / 2, 4.47, 2.98)
    front(0, 4.43, face + 0.57, span + 0.41, 0.19, 1.23, beam)
    for (let j = 0; j <= 48; j++)
      front((j / 48 - 0.5) * span, 5.13, face + 1.12, j % 8 ? 0.054 : 0.12, 1.17, 0.085, dark)
    for (const y of [4.67, 5.5, 5.74]) front(0, y, face + 1.12, span + 0.26, 0.09, 0.12, beam)
    for (const s of [-1, 1]) front((s * span) / 2, 5.74, face + 0.6, 0.12, 0.09, 1.14, beam)
  } else {
    opening(front, 'glass', 0, face, 5.04, 5.05, 2.46)
    lattice(front, 0, face + 0.43, 5.15, 6.28, 2.64)
    hood(front, 0, face, 5.87, 7.72, 0.87)
    for (const s of [-1, 1]) front(s * 2.56, 6.28, face + 0.22, 0.18, 2.64, 0.5, beam)
    door = -center / 4
  }
  return door
}

function courtyard({ frame, facing, w, edge, plaster, colour, front, face }: HouseFrame) {
  const wing = w * 0.38,
    u = (facing * (w - wing)) / 2
  const [end, r, rear, l] = frame(u, edge + 0.6)
  end(0, -1.76, 0, wing + 0.22, 4.32, 5.61, 0x83786c, 0, 'footing')
  end(0, 2.39, 0, wing, 4.28, 5.34, plaster, 0, 'plaster')
  end(0, 0.85, 0, wing + 0.08, 0.86, 5.42, colour, 0, 'timber')
  for (const s of [-1, 1]) end((s * wing) / 2, 2.42, 2.67, 0.22, 4.36, 0.22, beam)
  roof(r, [end, rear], 5.34, wing, 4.51, 0x485363, false, 1, plaster)
  opening(end, 'glass', 0, 2.67, wing - 1.66, 1.25, 2.37)
  lattice(end, 0, 3, wing - 1.66, 2.44, 2.45)
  hood(end, 0, 2.67, wing - 1.12, 3.87, 0.83)
  opening(facing > 0 ? r : l, 'shutters', 0, wing / 2, 3.49, 1.24, 2.28)
  const free = w - wing - 0.65
  opening(front, 'entry', (-facing * wing) / 2 + (facing * free) / 4, face, free / 2)
  opening(front, 'curtain', (-facing * wing) / 2 - (facing * free) / 4, face, free / 2)
  const door = (-facing * wing) / 2 + (facing * free) / 4 - free / 8
  hood(front, door, face, 3.63, 4.01, 1.86)
  return door
}

function plasterStore({ front, face }: HouseFrame) {
  front(0, 2.16, face + 0.13, 5.25, 3.69, 0.22, dark)
  front(0, 2.12, face + 0.25, 4.81, 3.46, 0.095, 0x948074, 0, 'timber')
  front(0, 2.12, face + 0.34, 0.09, 3.46, 0.08, dark)
  for (const s of [-1, 1]) front(s * 0.26, 2, face + 0.45, 0.11, 0.39, 0.12, 0x96836a, 0, 'pole')
  hood(front, 0, face, 5.86, 4.16, 1.03)
  front(0, 5.25, face + 0.12, 2.33, 1.37, 0.11, dark)
  lattice(front, 0, face + 0.25, 2.46, 5.25, 1.46)
  hood(front, 0, face, 3.18, 6.15, 0.77)
  return 0
}

function workBay({
  props,
  front,
  right,
  left,
  facing,
  offset,
  point,
  annex,
  w,
  d,
  edge,
  shed,
  colour
}: HouseFrame) {
  let door = 0
  const outer = (facing * (w + annex)) / 2
  const wing = facing > 0 ? right : left
  const span = annex + 0.77
  wing(
    0,
    4.05,
    w / 2 + annex / 2,
    d + 0.72,
    0.16,
    span * 1.024,
    shed ? 0xd3c2b9 : 0xbcb9b1,
    0.21,
    shed ? 'tin' : 'tile'
  )
  wing(0, 3.28, w / 2 + annex + 0.32, d + 0.83, 0.22, 0.21, dark)
  for (const s of [-1, 1]) {
    props.beam(
      point(offset + facing * (w / 2 - 0.3), 3.89 + span * 0.105, s * edge),
      point(offset + facing * (w / 2 + annex + 0.3), 3.89 - span * 0.105, s * edge),
      0.22,
      beam
    )
  }
  if (shed) {
    opening(front, 'nets', 0, edge, w - 1.78, 0.44, 3.59)
    front(outer, -0.79, 0, annex, 2.02, d, 0x80776a, 0, 'footing')
    for (const t of [-edge, 0, edge]) {
      const post = offset + outer + facing * (annex / 2 - 0.16)
      props.beam(point(post, 2.4, t), point(post - facing * 1.1, 3.52, t), 0.16, beam)
      if (t !== 0) props.beam(point(post, 2.43, t), point(post, 3.31, t * 0.78), 0.15, beam)
      front(outer + facing * (annex / 2 - 0.16), 1.79, t, 0.24, 3.44, 0.26, beam)
      const high = t < 0 ? 2.07 : t === 0 ? 1.36 : 0.79
      const stack = outer + facing * (t > 0 ? 0.62 : -0.33)
      front(stack, 0.21 + high / 2, t * 0.53, annex * 0.52, high, 1.74, 0xddb48c, 0, 'timber')
      for (const h of [0.06, 0.47, 0.94]) front(stack, 0.21 + h * high, t * 0.53, annex * 0.55, 0.11, 1.79, beam)
      for (const s of [-1, 1])
        front(stack + s * annex * 0.21, 0.21 + high / 2, t * 0.53, 0.12, high + 0.03, 1.81, dark)
    }
  } else {
    front(outer, 0.66, -0.45, annex, 5.06, d - 1.3, colour, 0, 'timber')
    // A sloping infill closes the wedge above the recessed annex.
    for (let j = 0; j < 12; j++) {
      const rise = 0.73 + (0.5 - (j + 0.5) / 12) * annex * 0.21
      front(
        outer + facing * annex * ((j + 0.5) / 12 - 0.5),
        3.18 + rise / 2,
        -0.45,
        annex / 12,
        rise,
        d - 1.3,
        colour,
        0,
        'timber'
      )
    }
    for (const s of [-1, 1]) front(outer + s * (annex / 2 - 0.1), 1.77, edge, 0.17, 3.54, 0.18, beam)
    opening(front, 'entry', outer, edge - 1.1, annex - 0.34, 0.42, 2.97)
    opening(wing, 'shutters', 0, w / 2 + annex, 5.27, 0.86, 2.33)
    for (const s of [-1, 1])
      opening(front, s === facing ? 'display' : 'glass', (s * (w - 0.84)) / 4, edge, (w - 0.84) / 2, 0.62, 3.43)
    // A detached pair of wooden screens leans against the workshop.
    const lean = -0.15
    for (let j = 0; j < 2; j++) {
      const u = facing * (w / 2 - 0.96 - j * 1.33)
      for (let i = -4; i <= 4; i++)
        front(u + 0.136 * i, 1.78, edge + 0.61, 0.069, 2.83, 0.089, i % 2 ? 0x9d8166 : 0x866b50, lean)
      for (const h of [0.43, 1.4, 2.19, 3.13])
        front(u, h, edge + 0.66 - (h - 1.78) * 0.15, 1.23, 0.1, 0.14, 0xb09272)
    }
    front(facing * (w / 2 - 1.6), 0.21, edge + 0.71, 3.13, 0.41, 0.78, 0x817969, 0, 'footing')
    door = outer - annex / 4
  }
  return door
}

function cottage({ w, front, right, left, facing, edge, h, colour }: HouseFrame) {
  const bay = (w - 1.16) / 2
  for (const s of [-1, 1])
    opening(front, s === facing ? 'display' : 'glass', (s * bay) / 2, edge, bay, 0.61, h - 1.25)
  // A small enclosed kitchen projects under the metal drip roof.
  const end = facing > 0 ? right : left
  end(0, 1.09, w / 2 + 0.91, 6.37, 4.58, 1.89, colour, 0, 'timber')
  opening(end, 'glass', 0, w / 2 + 1.86, 5.74, 0.92, 2.18)
  hood(end, 0, w / 2, 6.99, 3.64, 2.46, true)
  downspout(front,-(w/2-.34),h-.102,edge+1.654,edge+.27,0x935e47)
  return 0
}

const fronts = {
  farm: veranda,
  inn: upperStorey,
  town: upperStorey,
  court: courtyard,
  kura: plasterStore,
  shed: workBay,
  workshop: workBay,
  cottage
}

function build(props: Props, lot: Lot, variant: number, services: Vector3[]) {
  const [kind, x, z, width, depth, angle, mirrored = variant % 2 === 1] = lot
  const farm = kind === 'farm',
    court = kind === 'court',
    tall = kind === 'town' || kind === 'inn'
  const kura = kind === 'kura',
    shed = kind === 'shed',
    workshop = kind === 'workshop'
  const frontGable = kura || kind === 'town'
  const colour = pick([0xe3d3c4, 0xb9a59a, 0xfffbf4, 0xe5dfdd])
  const trim = pick([0xc3b4a1, 0x91857e, 0x8e7667, 0xae9584])
  const plaster = kura ? 0xfffcfa : court ? 0xe6c598 : 0xf3ebdb
  const facing = mirrored ? -1 : 1
  const annex = workshop || shed ? width * 0.33 : 0
  const w = width - annex,
    d = depth - (court ? 3.3 : 0)
  const h = tall ? 8.15 : kura ? 6.35 : farm ? 5.12 : 4.65 + 0.16 * (variant % 4)
  // Bring the threshold towards the garden grade on hillside plots.
  const pad = ground(x, z)
  const street = ground(x + (Math.sin(angle) * d) / 2, z + (Math.cos(angle) * d) / 2)
  const floor = Math.max(pad - 0.62, street - 0.16, Math.min(pad, street + 0.15))
  const cos = Math.cos(angle),
    sin = Math.sin(angle)
  function point(u: number, y: number, v: number) {
    return new V(x + cos * u + sin * v, floor + y, z - sin * u + cos * v)
  }
  function frame(u: number, v: number) {
    const p = point(u, 0, v)
    return Array.from({ length: 4 }, (_, i) => elevation(props, p.x, p.y, p.z, angle + (i * Math.PI) / 2, undefined, 'framing'))
  }
  castShade(x, z, Math.hypot(width, depth) * 0.85, 0.88)
  props.planting.reserve(x, z, Math.hypot(width, depth) / 2 + 2)
  props.cover.terrain.clear(x, z, width / 2 + 0.55, depth / 2 + 0.65, angle, true)
  const approach = point(0,0,d*.5+1.66)
  props.cover.terrain.clear(approach.x,approach.z,width*.39,workshop?2.45:1.75,angle,true)
  const offset = (-facing * annex) / 2
  const sides = frame(offset, 0)
  const [front, right, back, left] = sides
  const edge = d / 2
  const face = farm ? edge - 1.84 : edge
  const core = (face - edge) / 2
  front(0, -1.77, core, w + 0.26, 4.36, edge + face + 0.26, 0x877e72, 0, 'footing')
  const belt = kura ? 3.12 : farm ? 3.89 : court ? 1.17 : 0
  front(
    0,
    h / 2 + 0.16 + belt / 2,
    core,
    w,
    h + 0.23 - belt,
    edge + face,
    kura || court || farm ? plaster : colour,
    0,
    kura || court || farm ? 'plaster' : 'timber'
  )
  if (kura || court || farm) {
    front(0, belt / 2 + 0.17, core, w + 0.06, belt - 0.34, edge + face + 0.06, kura ? 0x786f6a : trim, 0, 'timber')
    front(0, belt, core, w + 0.14, 0.14, edge + face + 0.14, dark)
  }
  if (kind === 'town') front(0, 6.18, edge, w, 4.01, 0.08, plaster, 0, 'plaster')
  for (const s of [-1, 1]) {
    for (const t of [-edge, face]) front(s * (w / 2 - 0.04), h / 2, t, 0.24, h, 0.25, dark)
    front(0, s < 0 ? 0.43 : h - 0.12, core, w + 0.18, 0.2, edge + face + 0.19, dark)
  }
  if (farm || court) hipRoof(props, sides, point, w, d, h, farm)
  else {
    const finish = annex ? 0x994e34 : 0x485363
    if (frontGable) roof(right, [front, back], d, w, h, finish, false, variant, plaster, kura)
    else roof(front, [left, right], w, d, h, finish, false, variant)
    if (!kura && !shed && (variant%3===1 || kind==='inn' || kind==='town')) {
      const along = frontGable ? angle + Math.PI/2 : angle
      const span=(frontGable ? w : d)*.5+1.48
      const peak = h + span*roofSlope(variant)
      const level=peak+(annex?.28:.65)
      const location=frontGable ? point(offset,level,-d*.219) : point(offset+w*.177,level,0)
      aerial(props,location,.41+.16*Math.cos(variant*5),along,span,roofSlope(variant))
    }
  }

  const service=serviceSite(lot,variant)
  // Smaller openings on the service walls leave long runs of cedar intact.
  for (const [i, side] of [left, right, back].entries()) {
    if ((annex || kind === 'cottage') && i === (facing === 1 ? 1 : 0)) continue
    const span = i === 2 ? w : edge + face
    const t = i === 2 ? edge : w / 2
    const u = i === 2 ? 0 : (i ? -core : core) + ((variant % 3) - 1) * 0.11 * span
    if (kura) {
      side(u, 4.57, t + 0.1, 2.21, 1.52, 0.12, 0x302a25)
      lattice(side, u, t + 0.24, 2.18, 4.57, 1.55)
      hood(side, u, t, 2.86, 5.55, 0.75)
    } else {
      const bay = Math.min(5.8, span * 0.53)
      const center=service && i===(facing>0?0:1)
        ? facing*Math.min(facing*u,service.windowLimit-bay/2) : u
      if (i === 2 && kind === 'cottage') {
        side(-bay / 4, 0.02, t + 0.58, 3.19, 0.72, 1.22, 0x918579, 0, 'footing')
      }
      opening(
        side,
        i === 2 ? 'entry' : (variant + i) % 3 ? 'glass' : 'shutters',
        center,
        t,
        bay,
        i === 2 ? 0.48 : 1.38,
        i === 2 ? 3.26 : 2.02
      )
      hood(side, center, t, bay + 0.52, 3.69, 0.93, !!annex || kind === 'cottage')
      if (tall) opening(side, i === 2 ? 'shutters' : 'curtain', -u, t, bay, 5.07, 2.24)
    }
  }
  const door = fronts[kind]({
    props,
    kind,
    front,
    right,
    left,
    frame,
    point,
    w,
    d,
    h,
    edge,
    face,
    colour,
    plaster,
    facing,
    annex,
    offset,
    shed
  })

  // Fit screens to the hand rails and to the outer columns, leaving
  // the entrance clear. Recess the shutter behind the exposed eave.
  if (nearby(x,z).d < 43) {
    // Keep the side with the service boxes accessible. The service
    // corner of the courtyards is inset behind the projecting wing.
    if ([1,4,5,6,8,10,11,14].includes(variant)) {
      const side = annex||court ? -facing : variant%2?1:-1
      const height = tall ? 3.895 : h-.53
      ivy(front,side*(w*.5-.246),edge+.289,.197,height,-side*(1.71+variant%3*.46))
    }
    if (!farm && !court && !shed) foundation(front,w,face)
    if (farm) {
      blind(front,-w*.338,h-.468,edge+.241,w*.204,2.06)
      blind(front,w*.336,h-.468,edge+.241,w*.203,1.31)
    } else if (kind==='inn') {
      blind(front,w*.303,7.764,face+.579,w*.204,1.95)
      blind(front,w*.086,7.764,face+.579,w*.21,1.34)
    } else if (kind==='cottage' && !mirrored) {
      blind(front,-w*.36,h-.38,edge+.738,w*.215,1.81)
    } else if (workshop && !mirrored) {
      blind(front,door+annex*.49,3.54,edge-.16,annex*.411,1.57)
    }
  }

  // The downpipe and meter share the sheltered service corner.
  if (!shed && !kura) {
    const end = facing > 0 ? left : right
    const u = -facing * (edge - 1.32)
    const t = w / 2
    end(u, 1.91, t + 0.15, 0.49, 0.74, 0.29, 0x968e7d, 0, 'casing')
    end(u, 1.98, t + 0.307, 0.466, 0.515, 1, 0xf3ece6, 0, 'powerMeter')
    end(u, h / 2, t + 0.11, 0.048, h, 0.048, 0xb9ae97, 0, 'pole')
    if (variant < 15) {
      // Strap the service mast to the eave above the meter, just
      // beyond the tiles. The power line hangs from the upper eye.
      const base = point(offset-facing*(t+.11),h-.29,edge-1.32)
      const arm = point(offset-facing*(t+1.57),h-.29,edge-1.32)
      const eye = arm.clone().add(new V(0,1.48,0))
      props.beam(base,arm,.066,0x64615a,true)
      props.beam(arm,eye,.08,0x6a6860,true)
      props.beam(base.clone().add(new V(0,-.68,0)),arm,.052,0x4a4741)
      for (const dh of [-.19,-.085,.06]) {
        props.place('peg',eye.x,eye.y+dh,eye.z,.146,.069,.146,dh<0?0xc2bbb1:0x56514b)
      }
      services.push(eye)
    }
    if (service) {
      const wall=new V(service.x,floor,service.z)
      if(service.tanks) cylinders(props,wall,service.yaw,-facing)
      else if(service.level-floor<.19) condenser(props,wall,service.yaw)
    }
    if (farm || court) {
      for (const s of [-1, 1]) {
        const k = s * (w / 2 - 0.2)
        if (!court || s!==facing) downspout(front,k,h-.097,edge+1.47,edge+.265,0x986e58)
      }
    }
  }

  const entrance = edge + (workshop ? -1.1 : 0)
  if (kind !== 'cottage') {
    const p = point(offset + door, 0, entrance + 1.44)
    const threshold = farm ? 0.74 : 0.43
    const drop = Math.max(0.18, threshold + floor - ground(p.x, p.z))
    const steps = Math.ceil(drop / 0.26)
    for (let j = 0; j < steps; j++) {
      const height = drop * (1 - j / steps) + 0.28
      front(
        door,
        threshold - drop - 0.28 + height / 2,
        entrance + 0.25 + 0.49 * j,
        3.13 + 0.11 * j,
        height,
        0.5,
        j % 2 ? 0x847b71 : 0x968e80, 0, 'footing'
      )
    }
  }
  if (nearby(x, z).d > 42) return
  for (let j = 0; j < 5; j++) {
    const u = (j < 3 ? -1 : 1) * (w / 2 - 0.71 - (j % 3) * 0.91)
    if (workshop && u * facing > 0) continue
    const t = edge + 0.77 + (j % 2) * 0.42 + (court && u * facing > 0 ? 3.27 : 0)
    const p = point(offset + u, 0, t)
    if (onFootway(p.x,p.z,1.3)) continue
    const y = props.cover.terrain.elevation(p.x,p.z)
    const size = 0.54 + 0.16 * Math.sin(variant + j * 2.54)
    const tint = [0x874934, 0x3e5164, 0x69554b][(j + variant) % 3]
    props.place('flowerpot', p.x, y + size / 2, p.z, size, size, size, tint)
    props.contact(p.x,p.z,size,size)
    props.place(
      j % 3 ? 'ajisai' : 'swordFern',
      p.x,
      y + size * (j%3 ? 1.667 : .9),
      p.z,
      size * (j%3 ? 2.45 : 1.27),
      size * (j%3 ? 2.1 : 1.51),
      size * (j%3 ? 2.45 : 1.27),
      0xfff9f1,
      j
    )
  }
  // Short stretches of fieldstone retain the garden without closing the gate.
  const runs: {start: number; end: number}[] = []
  const gardenEdge = (u: number) => point(u, 0, edge + (court ? 5.6 : 3.14) + .15*Math.sin((u+width/2)/1.1-.5))
  for (let j = 0; j < width / 1.1; j++) {
    const u = 0.55 + j * 1.1 - width / 2
    if (Math.abs(u - door - offset) < 2.14 || (workshop && u * facing > 0)) continue
    const p = gardenEdge(u)
    if (nearby(p.x, p.z).d < 8.4 || onFootway(p.x,p.z)) continue
    const last = runs.at(-1)
    if (last && last.end === j) last.end++
    else runs.push({ start: j, end: j+1 })
    if ((j + variant) % 3 === 0) {
      const size = 1.05 + 0.23 * Math.cos(variant + j * 3.73)
      props.place('branch', p.x - sin, ground(p.x,p.z) + 0.65, p.z - cos, 2.91, size * 1.63, 2.41, 0x9cb47d, j)
    }
  }
  for (const {start,end} of runs) {
    stackStones(props.details, fieldstone, {
      seed: 351*variant+start, length: (end-start)*1.1, setting: 'garden', freestanding: true, plants: props,
      section: distance => {
        const foot = gardenEdge(start*1.1-width/2+distance)
        foot.y = ground(foot.x,foot.z)-.23
        const crown = foot.clone()
        crown.y += .98 + .08*Math.cos(variant+distance*2.35)
        return { foot, crown, outward: new V(sin,0,cos) }
      }
    })
  }
  if (kind === 'cottage' || nearby(x, z).d > 34) return
  for (let j = 0; j < 4; j++) {
    const t = entrance + (farm ? 2.15 : 1.52) + j * 0.86
    const p = point(offset + door, 0, t)
    if (nearby(p.x, p.z).d < 7.32) break
    props.cover.terrain.clear(p.x, p.z, 1.63, 1.18, angle)
    front(door, ground(p.x, p.z) - floor - 0.07, t, 2.14, 0.22, 0.84, j % 3 ? 0x958c7c : 0x7e7669, 0, 'footing')
  }
}

export function village(props: Props) {
  const feeds: Vector3[]=[]
  lots.forEach((lot, i) => build(props, lot, i, feeds))
  storehouse(props)
  return feeds
}
