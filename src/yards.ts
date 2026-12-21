import { sheetRoof } from './sheetRoof.ts'
import { market } from './market.ts'
import { polytunnels } from './polytunnels.ts'
import * as T from 'three'
import { elevation } from './buildings.ts'
import { boundaries, gardens, walks, onFootway, stands, lines, logPiles, orchardPile } from './gardens.ts'
import { Grid, Props, V, color } from './geometry.ts'
import { castShade } from './light.ts'
import { at, ground, nearby, type Point } from './map.ts'
import { enamel } from './utilities.ts'
import { stackStones } from './stonework.ts'
import { cartTrack, margins, soil, fieldstone } from './materials.ts'

// Coordinate-based variation avoids changing the seeded landscape when a
// gardener moves a pot or adds another course to a wall.
const variation = (x: number, z: number) => 0.5 + 0.5 * Math.sin(x * 23.76 + z * 17.45)
const cedar = 0x725441,
  iron = 0x47443f,
  cane = 0xb49765

function bush(props: Props, x: number, z: number, w: number, bloom: boolean) {
  const size = w * (0.74 + variation(x, z) * 0.39)
  const tint = bloom ? 0xd5bfb9 : 0xa2b4a1
  const y=props.cover.terrain.elevation(x,z)
  const detailed = nearby(x,z).d < 26
  const core = detailed ? size*.82 : size
  props.place(
    bloom ? 'azalea' : 'boxwood',
    x,
    y+core*.219,
    z,
    core,
    core * 0.64,
    core,
    tint,
    x + z
  )
  if(detailed) {
    const flowering=bloom || variation(z,-x)>.76
    props.place(flowering?'satsuki':'satsukiBuds',x,y,z,size*.95,
      size*(.46+.24*variation(x,-z)),size*.86,flowering?0xffefe9:0xb8c49b,x-z)
    props.contact(x,z,size*.6,size*.52,x-z,.77)
  }
  castShade(x, z, size * 0.72, 0.68)
}

// Taller trained azaleas on the stone wall by the kitchen garden.
// The woody core holds the crown above the coping. Smaller clusters
// lean over the uneven stones and leave gaps under the larger branches.
function hangingAzaleas(props: Props, x: number, z: number, top: number, phase: number) {
  const size=2.61+.42*Math.cos(4.32*phase)
  const base=props.cover.terrain.elevation(x,z)
  const height=base+top-.164+.08*Math.sin(phase)
  props.contact(x,z,size*.49,size*.42,0,.61)
  castShade(x,z,size*.71,.53)
  props.place('azalea',x,height,z,size*1.36,1.738,size*.94,0xeee2da,phase)
  for(const s of [-1,0,1]) {
    const d=s===0?1.826:1.632+.234*Math.cos(s+phase)
    const h=s===0?.34:-.14+.178*Math.sin(s*3.35+phase)
    props.place('satsuki',x+s*.783,height+h,z+(s===0?.193:.741),d,d*.806,d*.821,0xfffcf8,phase+2.29*s)
  }
}

// Local X follows the boundary. All stakes, shrubs and wall footings
// sample the grade independently, including on the uphill plots.
function boundary(props: Props, kind: (typeof boundaries)[number][0], a: Point, b: Point, index: number,
  before?: Point, after?: Point) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1]
  const length = Math.hypot(dx, dz),
    yaw = Math.atan2(-dz, dx)
  const point = (u: number, v = 0, out = 0) => {
    const x = a[0] + (u * dx - out * dz) / length
    const z = a[1] + (u * dz + out * dx) / length
    return new V(x, ground(x, z) + v, z)
  }
  const terrace = kind === 'terrace'
  const stone = terrace || kind === 'stone',
    bamboo = kind === 'bamboo'
  const n = Math.max(1, Math.round(length / (stone ? 4.1 : 2.45)))
  const span = length / n
  const height = stone ? 1.06 + (index % 3) * 0.12 : bamboo ? 1.08 : 1.55
  if (stone) {
    stackStones(props.details, fieldstone, {
      seed: Math.round(a[0]*171+a[1]*9), length, setting: a[1] < 700 ? 'orchard' : 'garden',
      freestanding: true, plants: props,
      section: u => {
        // Each run traces half a quadratic bend. Its derivative gives
        // both sides of the joint the same direction at the midpoint.
        const foot = point(u)
        const tangent = new V(dx / length, 0, dz / length)
        const start = u < length / 2
        const adjacent = start ? before : after
        const reach = 1.12
        const distance = start ? u : length - u
        if (adjacent && distance < reach) {
          const [x,z] = start ? a : b
          const turn = new V(adjacent[0]-x,0,adjacent[1]-z).normalize()
          turn.addScaledVector(tangent, start ? 1 : -1)
          const t = 1 - distance / reach
          foot.addScaledVector(turn, .25 * reach * t * t)
          tangent.addScaledVector(turn, (start ? -.5 : .5) * t).normalize()
          foot.y = ground(foot.x,foot.z)
        }
        foot.y -= .24
        const crown = foot.clone()
        crown.y += height + .34 + .051 * Math.sin(foot.x*3.1 + foot.z*2.7)
        return { foot, crown, outward: new V(-tangent.z,0,tangent.x) }
      }
    })
  }
  for (let j = 0; j < n; j++) {
    const start = j * span
    const p = point(start),
      q = point(start + span)
    const m = p.clone().lerp(q, 0.5)
    const slope = Math.atan2(q.y - p.y, span)
    const rotation = new T.Quaternion().setFromEuler(new T.Euler(0, yaw, slope, 'YXZ'))
    castShade(m.x, m.z, span * 0.86, 0.6)
    if (!stone && kind !== 'hedge') {
      for (const root of j ? [q] : [p, q]) {
        props.place('framing', root.x, root.y + height * 0.46, root.z, 0.15, height + 0.34, 0.15, 0x513f33, yaw)
        if (!bamboo) props.place('steelwork', root.x, root.y + height + 0.13, root.z, 0.2, 0.08, 0.2, iron, yaw)
      }
      if (bamboo) {
        for (const y of [0.34, 0.89]) props.beam(point(start, y), point(start + span, y), 0.091, cane, true)
        for (let i = 1; i < 5; i++) {
          const root = point(start + (i * span) / 5)
          props.place('pole', root.x, root.y + 0.51, root.z, 0.069, 1.15, 0.069, 0xa88e61)
          for (const y of [0.34, 0.89])
            props.place('pole', root.x, root.y + y, root.z, 0.109, 0.086, 0.109, 0x473b2b)
        }
      } else {
        props.place('timber', m.x, m.y + 0.83, m.z, p.distanceTo(q), 1.3, 0.096, 0xc0ad9c, rotation)
        for (const y of [0.25, 1.47])
          props.place('framing', m.x, m.y + y, m.z, p.distanceTo(q) + 0.02, 0.109, 0.181, cedar, rotation)
      }
    }
    if (terrace) {
      // A low bamboo lattice above the stonework supports the vines.
      // Wires and black cord ties are kept on the garden side.
      const rail = (u: number, h: number) => point(u, height + h, 0.06)
      for (const h of [0.31, 0.9]) props.beam(rail(start, h), rail(start + span, h), 0.078, cane, true)
      for (let k = 0; k < 4; k++) {
        const u = start + ((k + 0.04) * span) / 4
        const rise = 1.16 + 0.2 * variation(u, m.z)
        props.beam(rail(u, -0.19), rail(u, rise), k ? 0.057 : 0.118, cane, true)
        for (const h of [0.31, 0.9]) {
          const q = rail(u, h)
          props.place('peg', q.x, q.y, q.z, 0.152, 0.073, 0.152, 0x453422)
        }
        const foot = point(u, 0.15, -0.52)
        props.place(k % 2 ? 'fern' : 'wildflowers', foot.x, foot.y, foot.z, 1.24, 0.92, 1.18, 0xeddfdb, u)
        const leaves = point(u, height + 0.18, 0.02)
        props.place(
          k % 3 ? 'fern' : 'wildflowers',
          leaves.x,
          leaves.y,
          leaves.z,
          1.48,
          0.88,
          1.37,
          0xdddab1,
          u
        )
      }
      continue
    }
    const hedge = kind === 'hedge'
    if (hedge || stone || (index + j) % 3 === 1) {
      const steps = hedge ? 2 : 1
      // Plant on the side of the fence facing away from the rally road.
      const center = at(nearby(m.x, m.z).s)
      const side = (center.z - m.z) * dx - (center.x - m.x) * dz > 0 ? -1 : 1
      for (let i = 0; i < steps; i++) {
        const u = start + ((i + 0.5) * span) / steps
        const root = point(u, 0, hedge ? 0 : side * (stone ? 1.07 : 0.8))
        if (onFootway(root.x,root.z,1.56)) continue
        if(stone && a[0]===424 && a[1]===740 && j!==1)
          hangingAzaleas(props,root.x,root.z,height,j*1.93)
        else bush(props,root.x,root.z,hedge?2.69:stone?3.05:2.13,(index+j)%4===1)
      }
    }
    if (j % 2 === 0) {
      const tip = point(start + span * 0.35, 0, 0.53)
      if (!onFootway(tip.x, tip.z, 1.28))
        props.place('fern', tip.x, tip.y + 0.28, tip.z, 1.67, 1.24, 1.6, 0xcddb9a, j)
    }
  }
}

function kitchenGarden(
  props: Props,
  [x, z, yaw, rows, length, crop]: (typeof gardens)[number],
  index: number
) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const point = (u: number, v: number, y = 0) => {
    const a = x + c * u + s * v,
      b = z - s * u + c * v
    return new V(a, props.cover.terrain.elevation(a, b) + y, b)
  }
  props.cover.terrain.clear(x, z, length / 2 + 0.32, rows * 0.675 + 0.42, yaw, true)
  props.planting.reserve(x, z, rows * 0.7)
  const earth = new Grid(rows * 4 + 1)
  for (let col = 0; col <= length; col++) {
    for (let i = 0; i <= rows * 4; i++) {
      const v = (i / 4 - rows / 2) * 1.35
      const p = point(col - length / 2, v)
      const hump = crop === 'tunnel' && i >= 4 && i <= 8 ? 0 : Math.sin((i * Math.PI) / 4) ** 2
      earth.add(
        p.x,
        p.y + 0.07 + 0.18 * hump,
        p.z,
        color(0xb19478, 0.74 + hump * 0.46),
        col / (1.35 * 7),
        i / 28
      )
    }
  }
  for (const zSide of [-1, 1]) {
    const edge = zSide * rows * 0.675
    for (let i = 0; i < length; i += 2)
      props.beam(
        point(i - length / 2, edge, 0.12),
        point(Math.min(i + 2, length) - length / 2, edge, 0.12),
        0.18,
        cedar
      )
  }
  for (let j = 0; j < rows; j++) {
    if (crop === 'fallow' || (crop === 'tunnel' && j === 1)) continue
    const v = (j - (rows - 1) / 2) * 1.35
    const trellis = !crop && j === 0 && index % 3 !== 2
    if (trellis) {
      const bays = Math.ceil(length / 2.1)
      for (let k = 0; k <= bays; k++) {
        const u = length * (k / bays - 0.5)
        for (const sign of [-1, 1])
          props.beam(point(u, v + sign * 0.52), point(u, v - sign * 0.1, 2.52), 0.064, cane, true)
        if (k) props.beam(point(u - length / bays, v, 2.15), point(u, v, 2.15), 0.089, 0xb39767, true)
        const knot = point(u, v, 2.14)
        props.place('peg', knot.x, knot.y, knot.z, 0.162, 0.11, 0.162, 0x423629)
        if (k)
          for (const lift of [0.57, 1.14, 1.78]) {
            props.beam(point(u - length / bays, v, lift), point(u, v, lift), 0.024, 0x97896a)
          }
        const vine = point(u, v, 0.98)
        props.place(
          'vine',
          vine.x,
          vine.y,
          vine.z,
          1.08,
          1.64 + 0.59 * variation(u, v),
          1.02,
          0xcacdaa,
          yaw + 0.39 * Math.sin(k)
        )
      }
      continue
    }
    const head = (index + j) % 3 === 1 || crop === 'tunnel'
    const count = Math.floor(length / (head ? 0.94 : 0.67))
    for (let k = 0; k < count; k++) {
      const p = point(length * ((k + 0.5) / count - 0.5), v + 0.057 * Math.cos(k * 6.92))
      const size = ((head ? 0.818 : 0.58) + 0.23 * variation(p.x, p.z)) * (crop === 'seedlings' ? 0.67 : 1)
      const height = size * (head ? 0.89 : 1.04)
      props.place(
        head ? 'cabbage' : 'onion',
        p.x,
        p.y + 0.218 + height * (head ? 0.249 : 0.46),
        p.z,
        size,
        height,
        size,
        head ? 0xd9e6d0 : 0xc9d98e,
        k * 2.38 + index
      )
      castShade(p.x, p.z, size * 0.85, 0.51)
    }
  }
  return earth
}

// Set a post box beside the gate.
function letterbox(props: Props, x: number, z: number, angle: number, red: boolean) {
  const put = elevation(props, x, props.cover.terrain.elevation(x,z), z, angle)
  const paint = red ? 0xb43524 : 0x455b57
  props.contact(x,z,.49,.5,angle)
  put(0,.034,0,.33,.41,.327,0x92877a,0,'footing')
  put(0,.64,0,.16,1.27,.15,cedar,0,'framing')
  put(0,.977,0,.454,.102,.247,iron,0,'steelwork')
  put(0,1.28,0,.63,.53,.35,paint,0,'casing')
  put(0,1.57,0,.73,.067,.49,paint,.14,'casing')
  put(0,1.249,.178,.564,.379,.021,0x32271f,0,'fitting')
  put(0,1.239,.193,.551,.35,.023,paint,0,'casing')
  put(0,1.417,.209,.49,.065,.016,0x241e1b,0,'fitting')
  put(0,1.463,.236,.53,.028,.091,paint,.41,'casing')
  put(0,1.241,.209,.309,.139,.029,0x846950,0,'steelwork')
  put(0,1.241,.226,.27,.112,.012,0xe6dbbb,0,'fitting')
  for(const s of [-1,1]) {
    put(-.272,1.22+.1*s,.204,.039,.096,.039,0x8a6e53,0,'peg')
    put(s*.112,1.241,.235,.013,.012,.013,0x614f42,Math.PI/2,'peg')
  }
  put(.203,1.14,.215,.056,.031,.056,0xb6a990,Math.PI/2,'peg')
  put(.203,1.14,.232,.009,.022,.006,0x38251f,0,'fitting')
}

// The tarpaulin rests on the split logs, overhangs the posts and folds
// down at the front. Pin two of the folds back with lengths of cord.
function firewoodCover(props: Props, x: number, z: number, angle: number) {
  const cover = new Grid(9)
  const point = (u: number, y: number, v: number) =>
    new V(
      x + u * Math.cos(angle) + v * Math.sin(angle),
      ground(x, z) + y,
      z + v * Math.cos(angle) - u * Math.sin(angle)
    )
  for (let i = 0; i <= 36; i++) {
    const t = i / 36,
      u = 4.26 * (t - 0.5)
    const fold = 0.038 * Math.sin(i * 1.72) + 0.052 * Math.cos(i * 0.83)
    for (let k = 0; k <= 8; k++) {
      const v = -0.79 + Math.min(k, 5) * 0.317
      const drop = Math.max(0, k - 5) / 3
      const y =
        2.166 - v * 0.152 + fold * 0.67 - drop * (0.44 + 0.14 * Math.cos(t * 9) + 0.13 * Math.sin(t * 7))
      const q = point(u, y, v + (fold + 0.061) * drop)
      const tint = color(0xbde2ff, (1.06 + 0.19 * Math.sin(i * 0.89) + fold) * (1 - 0.23 * drop))
      cover.add(q.x, q.y, q.z, tint, 0.509 + 0.482 * t, 0.991 - 0.06 * k)
    }
  }
  cover.mesh(
    props.details,
    new T.MeshLambertMaterial({ map: margins, vertexColors: true, side: T.DoubleSide })
  ).castShadow = true
  for (const u of [-1.78, 1.78]) {
    props.beam(point(u, 1.97, 0.87), point(u, 0.4, 0.59), 0.028, 0xddc691, true)
    const q = point(u, 2.24, -0.29)
    props.place('boulder', q.x, q.y, q.z, 0.59, 0.32, 0.49, 0xa9a798, u)
  }
}

function firewood(props: Props, x: number, z: number, angle: number, covered: boolean) {
  const put = elevation(props, x, ground(x, z), z, angle)
  props.contact(x, z, 3.35, 1.34, angle)
  put(0, 0.12, 0, 3.83, 0.34, 1.25, cedar)
  for (const sign of [-1, 1])
    for (const out of [-0.46, 0.46]) put(sign * 1.8, 0.99, out, 0.135, 2.11, 0.15, cedar)
  for (let j = 0; j < 6; j++)
    for (let i = 0; i < 13 - (j % 2); i++) {
      const r = variation(i, j)
      put(
        (i - 6 + (j % 2) * 0.5) * 0.262,
        0.41 + j * 0.237,
        r * 0.11,
        0.224 + r * 0.059,
        0.95 + r * 0.17,
        0.255,
        r < 0.31 ? 0xc1aa96 : r < 0.68 ? 0xeed7b9 : 0xf9e6d8,
        Math.PI / 2 + 0.044 * (r - 0.5),
        'log'
      )
    }
  if (covered) {
    props.cover.terrain.clear(x, z, 2.18, 0.97, angle, true)
    firewoodCover(props, x, z, angle)
  } else {
    put(0, 2.02, 0, 4.14, 0.089, 1.64, 0xd4bbb1, 0.16, 'tin')
    put(0, 1.83, 0.76, 4.16, 0.15, 0.12, iron)
  }
}

// Sample the actual terrain triangles so footpaths stay just below the
// last stepping stones. Merge the separate ribbons for a single draw.
function paths(props: Props) {
  const margins: number[] = []
  const ribbons = walks.map(({ curve, samples, orchard }) => {
    const count = samples.length - 1
    const strip = new Grid(5)
    for (let i = 0; i <= count; i++) {
      const p = samples[i]
      const dir = curve.getTangentAt(i / count)
      const half = (orchard ? 0.78 : 1.04) + 0.13 * Math.sin(i * 0.73) + 0.17 * Math.cos(i * 0.27)
      props.cover.terrain.clear(p.x, p.z, 1.52, half + 0.43, Math.atan2(-dir.z, dir.x))
      if (i % 2 === 0) props.planting.reserve(p.x, p.z, 1.9)
      if (orchard && i > 2) {
        for (const side of [-1, 1]) {
          const flower = (i + side) % 6 === 1
          const d = (half + (flower ? 0.58 : 0.04)) * side
          const a = p.x - dir.z * d,
            b = p.z + dir.x * d
          props.cover.add(
            a,
            b,
            flower ? 'buttercup' : (i + side) % 3 === 0 ? 'blue' : 'grass',
            0.23 + 0.31 * variation(a, b)
          )
        }
        for (let j = 0; j < 18 * variation(i, 7); j++) {
          const d = half * (2 * variation(i, j) - 1)
          const along = 0.94 * variation(j, i) - 0.47
          const a = p.x - dir.z * d + dir.x * along,
            b = p.z + dir.x * d + dir.z * along
          const size = 0.028 + 0.033 * variation(a, b)
          props.place(
            'fallenPetal',
            a,
            props.cover.terrain.elevation(a, b) + 0.047,
            b,
            size,
            1,
            size * 0.73,
            j % 3 ? 0xfff9e3 : 0xf0cdac,
            i * j
          )
        }
      }
      for (let j = -2; j <= 2; j++) {
        const edge = Math.abs(j) === 2
        const d = ((half + (edge ? 0.23 * (variation(i, j) - 0.5) : 0)) * j) / 2
        const x = p.x - dir.z * d,
          z = p.z + dir.x * d
        strip.add(
          x,
          props.cover.terrain.elevation(x, z) + 0.033,
          z,
          color(0xe4d8c8, 1 - 0.048 * j * j),
          d,
          i / 5
        )
        margins.push(half, 1)
        if (!edge || i < 2 || i >= count - 1 || nearby(x, z).d < 8.05) continue
        if (variation(x, z) > 0.25)
          props.cover.add(x, z, i % 8 ? 'sedge' : 'daisy', 0.18 + 0.32 * variation(z, x))
        for (let k = 0; k < 3; k++) {
          const across = d * (0.37 + 0.67 * variation(x + k, d))
          const along = 0.86 * (variation(d * i, k) - 0.5)
          const u = p.x - dir.z * across + dir.x * along,
            v = p.z + dir.x * across + dir.z * along
          const size = 0.04 + 0.143 * variation(u, v) ** 3
          props.place(
            'pebble',
            u,
            props.cover.terrain.elevation(u, v) + 0.025,
            v,
            size * 1.35,
            size * 0.67,
            size,
            0xefdfcd,
            u
          )
        }
      }
    }
    return strip
  })
  const mesh = join(ribbons).mesh(props.details, cartTrack)
  mesh.geometry.setAttribute('margin', new T.Float32BufferAttribute(margins, 2))
}

function join(ribbons: Grid[]) {
  const joined = new Grid(1)
  for (const strip of ribbons) {
    const base = joined.positions.length / 3
    joined.positions.push(...strip.positions)
    joined.colors.push(...strip.colors)
    joined.uvs.push(...strip.uvs)
    joined.indices.push(...strip.indices.map(i => i + base))
  }
  return joined
}

function laundry(props: Props, x: number, z: number, yaw: number, index: number) {
  const put = elevation(props, x, ground(x, z), z, yaw)
  const pole = 0xb0afa1
  for (const sign of [-1, 1]) {
    const u = sign * 2.85
    const base = ground(x + u * Math.cos(yaw), z - u * Math.sin(yaw)) - ground(x, z)
    put(u, base + 0.09, 0, 0.49, 0.32, 0.82, 0x948f83)
    put(u, (2.57 + base) / 2, 0, 0.077, 2.57 - base, 0.077, iron, 0, 'pole')
    put(u, 2.37, 0, 0.073, 0.72, 0.073, pole, Math.PI / 2, 'pole')
  }
  props.beam(
    new V(x - 3.18 * Math.cos(yaw), ground(x, z) + 2.45, z + 3.18 * Math.sin(yaw)),
    new V(x + 3.18 * Math.cos(yaw), ground(x, z) + 2.45, z - 3.18 * Math.sin(yaw)),
    0.074,
    pole,
    true
  )
  const cloth = [0xfff7df, 0x9dbed2, 0xf2eee6, 0xc0caca, 0x4b6588]
  for (let i = 0; i < 5; i++) {
    if (i === (index * 3) % 6) continue
    const u = (i - 2) * 1.09
    const h = 0.91 + 0.7 * variation(i, index)
    put(u, 2.457 - h / 2, 0, 0.89, h, 1, cloth[(i + index) % cloth.length], 0, 'towel')
    for (const s of [-1, 1]) put(u + 0.39 * s, 2.456, 0, 0.045, 0.17, 0.074, 0x687283)
  }
}

// An unmanned produce stand with open crates, a coin box and a painted sign.
function farmStand(props: Props, x: number, z: number, yaw: number) {
  const y = ground(x, z)
  const put = elevation(props, x, y, z, yaw, undefined, 'framing')
  props.planting.reserve(x, z, 3.3)
  props.cover.terrain.clear(x, z, 2.42, 1.74, yaw)
  props.contact(x,z,3.01,1.51,yaw,.92)
  // The posts meet separate plinths on the sloping verge. A common
  // level shelf keeps the fruit baskets off the damp ground.
  for (const s of [-1, 1]) {
    for (const v of [-.62,.62]) {
      const u=1.84*s
      const a=x+Math.cos(yaw)*u+Math.sin(yaw)*v
      const b=z-Math.sin(yaw)*u+Math.cos(yaw)*v
      const base=props.cover.terrain.elevation(a,b)-y
      const top=.218
      put(u,(top+base-.27)*.5,v,.31,top-base+.27,.31,0x928678,0,'footing')
      put(u,1.564,v,.143,2.77-.34*v,.138,0x92725a)
      put(u,.256,v,.166,.126,.159,iron,0,'steelwork')
      props.contact(a,b,.41,.42,yaw)
    }
    put(1.84*s,2.45,0,.11,.12,1.66,cedar,.74)
    put(.94*s,2.632,.69,.072,.384,.055,iron,0,'steelwork')
    put(1.59*s,2.54,.574,.089,.784,.078,0x937156,0,'framing',-s*.73)
    put(0,.076,s*.473,3.759,.092,.153,0x543a2b)
    put(0,.834,s*.604,3.815,.123,.143,0x654733)
    for (const h of [.829,2.782]) put(1.84*s,h,.698,.05,.031,.05,iron,Math.PI/2,'peg')
  }
  sheetRoof(put,0,-1.2,3.257,4.52,2.4,.17,x)
  for(let k=-8;k<=8;k++) {
    put(.206*k,1.608,-.65,.199,1.272,.057,k%3?0x765741:0x826652)
    put(.206*k,2.161,-.618,.021,.015,.021,iron,Math.PI/2,'peg')
  }
  put(0,2.161,-.718,3.74,.092,.107,cedar)
  for(let j=0;j<7;j++) put(0,.94,(j-3)*.233,4.02,.089,.226,j%2?0x977559:0x876349)
  for (let j = 0; j < 3; j++) {
    const u = (j - 1) * 1.06 - 0.13
    for (const s of [-1, 1]) {
      for (const h of [1.052,1.186]) {
        put(u, h, s * .54, 1, .116, .045, 0xb18a5f)
        put(u+s*.48, h, 0, .041, .116, 1.046, 0xbb966c)
        put(u+s*.421,h,.568,.026,.014,.026,iron,Math.PI/2,'peg')
      }
      for(const t of [-1,1]) put(u+s*.421,1.119,t*.474,.085,.282,.088,0xb99872)
      put(u+s*.292,1.275,.6,.028,.042,.076,0x57534d,.072,'steelwork')
    }
    put(u, 1.04, 0, 0.93, 0.12, 1, 0x543a26)
    if (j === 1) {
      for (let k = 0; k < 4; k++) {
        const a = u + (k % 2 ? -0.246 : 0.246)
        const b = k < 2 ? -0.23 : 0.23
        const r = 0.461 + 0.046 * variation(a, b)
        put(a, 1.32, b, r, r * 0.984, r, 0xc0c996, 0.62 + 0.53 * k, 'cabbageHead')
      }
      continue
    }
    for (let i = 0; i < 18; i++) {
      const upper = i >= 12
      const a = u + (upper ? (i % 2) - 0.5 : (i % 3) - 1) * 0.27,
        b = (upper ? Math.floor((i - 12) / 2) - 1 : Math.floor(i / 3) - 1.5) * 0.245
      const r = variation(a, b)
      const size = 0.25 + r * 0.035
      put(
        a + 0.021 * Math.cos(i * 44 + j),
        1.214 + (upper ? 0.167 : 0) + r * 0.027,
        b + 0.017 * Math.sin(i * 2.9),
        size,
        size * (j === 0 ? 0.85 : 0.964),
        size,
        j === 0 ? (r > 0.37 ? 0xd03319 : 0xe24520) : r > 0.37 ? 0xff9918 : 0xffae26,
        (r - 0.52) * 0.64,
        'fruit'
      )
    }
  }
  put(1.58, 1.315, 0.24, 0.34, 0.659, 0.33, 0xac4029, 0, 'casing')
  put(1.58, 1.628, 0.24, 0.374, 0.065, 0.37, 0x803022, 0, 'casing')
  for (const s of [-1, 1]) put(1.58 + s * 0.135, 1.57, 0.412, 0.021, 0.022, 0.03, iron)
  put(1.58,1.49,.41,.22,.035,.024,0x261d18,0,'fitting')
  put(1.58,1.531,.444,.253,.023,.103,0x8c3323,.31,'steelwork')
  put(1.58,1.084,.417,.047,.021,.026,iron,Math.PI/2,'peg')
  put(1.58,1.093,.439,.081,.083,.045,0x937342,0,'steelwork')
  put(1.58,1.087,.463,.017,.007,.017,0x251d1a,Math.PI/2,'peg')
  put(0, 2.213, 0.69, 2.74, 0.66, 0.14, cedar)
  for(const s of [-1,1]) for(const t of [-1,1])
    put(s*1.237,2.213+t*.235,.775,.043,.039,.043,0x97816c,Math.PI/2,'peg')
  enamel(
    props.details,
    '朝採り野菜',
    x + Math.sin(yaw) * 0.77,
    y + 2.213,
    z + Math.cos(yaw) * 0.77,
    yaw,
    2.61,
    0.59
  )
  castShade(x, z, 3.24, 0.85)
}

export function yards(props: Props) {
  paths(props)
  market(props, stands)
  for (const [x, z, yaw] of stands) farmStand(props, x, z, yaw)
  lines.forEach(([x, z, yaw], i) => laundry(props, x, z, yaw, i))
  boundaries.forEach(([kind, ...points], i) => {
    for (let j = 1; j < points.length; j++) boundary(props, kind, points[j - 1], points[j], i, points[j - 2], points[j + 1])
  })
  const beds = gardens.map((g, i) => kitchenGarden(props, g, i))
  const planted = beds.flatMap((bed, i) => {
    const type = gardens[i][5]
    return Array(bed.positions.length / 3).fill(type === 'fallow' ? 0 : type === 'seedlings' ? 0.64 : 1)
  })
  const rows = join(beds).mesh(props.details, soil)
  rows.geometry.setAttribute('planted', new T.Float32BufferAttribute(planted, 1))
  polytunnels(props)
  for (const [x, z, yaw] of [
    [237.7, 696.6, -0.13],
    [258.7, 719.4, 3.04],
    [274, 700, -0.1],
    [332.5, 738.2, 2.8],
    [379.6, 730.6, -0.35],
    [418.8, 761.5, 3],
    [447.7, 744.8, -0.14],
    [467.8, 766.2, 2.96],
    [504, 749, -0.1],
    [546, 754.5, -0.1],
    [574, 780.4, 3.05],
    [436.5, 796, -1.34]
  ])
    letterbox(props, x, z, yaw, x % 3 !== 0)
  for (const pile of logPiles) firewood(props, ...pile, pile === orchardPile)
}
