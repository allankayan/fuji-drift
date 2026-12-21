import * as T from 'three'
import { ambientCaster } from './ambientOcclusion.ts'
import type { Props } from './geometry.ts'
import { cullByBox, distantIndex } from './visibility.ts'

type Point = T.Vector2
type Section = { foot: T.Vector3; crown: T.Vector3; outward: T.Vector3 }
// Dimensions are in map units. Vary the size, dressing and exposure of
// the stone together. The same wall can pass from a sunny gap into shade.
// prettier-ignore
const settings = {
  cedar:   { width: 1.08, course: .84, round: .87, stagger: .58, moss: .75, lichen: .88, damp: .54, tint: 0xe9ebe0 },
  grove:   { width: .91, course: .72, round: .74, stagger: .74, moss: .58, lichen: .77, damp: .39, tint: 0xe9e5d7 },
  meadow:  { width: 1.16, course: .66, round: .61, stagger: .43, moss: .26, lichen: .62, damp: .12, tint: 0xfff0d7 },
  paddy:   { width: .96, course: .72, round: .62, stagger: .32, moss: .43, lichen: .85, damp: .18, tint: 0xfff5df },
  river:   { width: .84, course: .76, round: .91, stagger: .58, moss: .59, lichen: .35, damp: .63, tint: 0xd0d5d9 },
  orchard: { width: .73, course: .57, round: .95, stagger: .51, moss: .42, lichen: .91, damp: .23, tint: 0xece9df },
  garden:  { width: .72, course: .48, round: .82, stagger: .35, moss: .21, lichen: .44, damp: .10, tint: 0xffeed9 }
}
type Setting = keyof typeof settings
type Wall = {
  length: number
  section: (u: number) => Section
  seed: number
  setting: Setting
  freestanding?: boolean
  plants?: Props
}

// A root sits on the shoulder of an actual stone. Use one field for
// colonies, and another for sparse seedlings in the gaps between them.
function plantJoint(
  props: Props,
  setting: Setting,
  root: T.Vector3,
  outward: T.Vector3,
  above: number,
  moisture: number,
  phase: number
) {
  const lip = above < 0.8
  const patch =
    Math.sin(root.x * 0.94 + root.z * 1.35 + root.y * 1.76) +
    0.57 * Math.cos(root.z * 0.61 - root.x * 0.49 + root.y)
  const chance = 0.5 + 0.5 * Math.sin(phase * 14.37)
  const size = 0.64 + 0.36 * Math.cos(phase * 7.3)
  const { x, y, z } = root
  // Thin colonies spread sideways through the sheltered groove.
  // Some lobes trail down the rock below the joint.
  if (moisture + 0.24 * patch + 0.32 * chance > 0.94) {
    const r = (0.18 + 0.28 * size) * (setting === 'cedar' ? 1.32 : 1)
    props.place('wallMoss', x, y - 0.024, z, r, r * 0.42, r * 0.86, 0xd3df95, phase)
    if (patch > 0.75)
      props.place('wallMoss', x, y - 0.21 * r, z, r * 0.73, r * 0.56, r * 0.67, 0xb6c87e, phase + 0.8)
  }
  if (setting === 'cedar' || setting === 'grove' || setting === 'river') {
    if (patch + 0.91 * chance + moisture < 1.52 && chance < 0.96) return
    const h = (lip ? 0.94 : 0.76) * size + 0.16
    if (chance > 0.43) {
      // Fronds on the face reach outward for light. Tip the crown away
      // from the course above, leaving the roots between the stones.
      const tilt = new T.Vector3(outward.z, 0, -outward.x).normalize()
      const rotation = new T.Quaternion().setFromAxisAngle(tilt, lip ? 0.21 : 0.68)
      rotation.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), phase))
      props.place('swordFern', x, y - 0.025, z, h * 1.14, h, h, 0xd8f2af, rotation)
    } else props.place('woodFern', x, y + h * 0.26, z, h * 1.2, h, h, 0xd2dfa9, phase)
    if (patch > 1.18 && chance < 0.69)
      props.place('fleabane', x + 0.07, y + 0.127, z, 0.44, 0.38, 0.38, 0xe7ebfa, phase)
    return
  }
  if (!lip && (patch + chance < 1.91 || setting === 'garden')) return
  if (setting === 'paddy' || setting === 'meadow') {
    if (patch + chance < 0.23) return
    const h = 0.14 + 0.31 * size
    props.place(chance > 0.86 ? 'buttercup' : 'foxtail', x, y + 0.32 * h, z, 1.3 * h, h, h, 0xeef3c4, phase)
    if (lip && patch > 0.57) props.cover.add(x, z, 'sedge', h * 1.23, y - 0.08)
  } else {
    if (patch + chance < (setting === 'orchard' ? 0.31 : 1.04)) return
    const h = 0.21 + 0.28 * size
    if (chance < 0.48) props.place('swordFern', x, y - 0.06, z, h * 1.28, h, h, 0xb5c990, phase)
    else props.place(chance > 0.86 ? 'buttercup' : 'fleabane', x, y + 0.24 * h, z, h * 1.26, h, h, 0xf5eddc, phase)
    if (patch > 0.7 && lip)
      props.place('foxtail', x + 0.08, y + 0.22 * h, z, h * 1.44, h * 0.82, h, 0xdbe3a6, phase + 1.4)
  }
}

// The midpoints of adjacent edges are joined by quadratic arcs. Longer
// corners get another sample, short slivers merge into the next arc.
function wornOutline(poly: Point[], round: number) {
  const rim: Point[] = []
  for (let k = 0; k < poly.length; k++) {
    const a = poly[(k + poly.length - 1) % poly.length],
      b = poly[k],
      c = poly[(k + 1) % poly.length]
    const len = a.distanceTo(b) + b.distanceTo(c)
    const steps = len > 1.55 ? 3 : len > 0.55 ? 2 : 1
    for (let j = 0; j < steps; j++) {
      const t = j / steps
      const left = 0.5 * (1 - t) * (1 - t) * (1 - (1 - round) * 2 * t)
      const right = 0.5 * t * t * (1 - (1 - round) * 2 * (1 - t))
      const q = b
        .clone()
        .multiplyScalar(1 - left - right)
        .addScaledVector(a, left)
        .addScaledVector(c, right)
      if (!rim.length || q.distanceToSquared(rim[rim.length - 1]) > 0.0025) rim.push(q)
    }
  }
  return rim
}

// Clip against the perpendicular bisectors between neighbouring stones.
// The two sides of each joint start from the same edge, even on a bend.
function clip(polygon: Point[], nx: number, ny: number, d: number) {
  const ring: Point[] = []
  let a = polygon[polygon.length - 1]
  for (const b of polygon) {
    const da = a.x * nx + a.y * ny - d,
      db = b.x * nx + b.y * ny - d
    if (da > 0 !== db > 0) ring.push(a.clone().lerp(b, da / (da - db)))
    if (db <= 0) ring.push(b)
    a = b
  }
  return ring
}

export function stackStones(parent: T.Object3D, material: T.Material, wall: Wall) {
  const { length, setting, freestanding } = wall
  const style = settings[setting]
  const { width, course } = style
  const tint = new T.Color(style.tint)
  let seed = wall.seed | 0
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  // Sample the grade just once. The stones are laid in a flat elevation
  // drawing, then bent onto the bank after cutting and dressing the edges.
  const steps = Math.ceil(3 * length)
  const sections = Array.from({ length: steps + 1 }, (_, i) => wall.section((i * length) / steps))
  const heights = sections.map(s => (s.crown.y - s.foot.y) / course)
  // Fit whole courses under a garden or paddy lip. Clipping a partial
  // row here used to leave thin, pointed slabs across the top.
  const level = freestanding || setting === 'paddy'
  const maxHeight = Math.max(...heights)
  const cols = Math.max(1, Math.round(length / width))
  const rows = level ? Math.max(1, Math.round(maxHeight)) : Math.ceil(maxHeight)
  const span = length / cols
  // Split occasional cells into a large stone and a smaller packing
  // stone. A weighted bisector lets their neighbours bear on both.
  const sites = Array.from({ length: cols }, (_, i) =>
    Array.from({ length: rows }, (_, j) => {
      const x = i + 0.5 + style.stagger * (random() - 0.5) + (j % 2 ? 0.14 : -0.14)
      const y = j + 0.5 + style.stagger * (random() - 0.5)
      const pair = (!level || j < rows - 1) && random() < 0.22
      const site = (x: number, y: number, weight: number) => ({ x, y, power: x * x + y * y - weight })
      if (!pair) return [site(x, y, 0.23 * random())]
      const dx = 0.22 * (random() - 0.5),
        dy = 0.18 + 0.08 * random()
      return [site(x - dx, y - dy, 0.19), site(x + dx, y + dy, 0.012)]
    })
  )
  const height = (x: number) => {
    if (level) return rows
    const u = T.MathUtils.clamp(x / cols, 0, 1) * steps,
      k = Math.min(steps - 1, Math.floor(u))
    return T.MathUtils.lerp(heights[k], heights[k + 1], u - k)
  }

  const positions: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    weather: number[] = [],
    indices: number[] = [],
    distant: number[] = []
  function flush() {
    if (!indices.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('stoneCoord', new T.Uint16BufferAttribute(uv, 3, true))
    g.setAttribute('weather', new T.Uint8BufferAttribute(weather, 4, true))
    g.setAttribute('color', new T.Uint8BufferAttribute(colors, 3, true))
    g.setIndex(indices)
    g.computeVertexNormals()
    const normals = g.getAttribute('normal').array
    g.setAttribute(
      'normal',
      new T.Int8BufferAttribute(
        Int8Array.from(normals, x => Math.round(x * 127)),
        3,
        true
      )
    )
    g.computeBoundingBox()
    const mesh = new T.Mesh(g, material)
    // A narrower scenic lens resolves the bevels from farther out.
    distantIndex(mesh, distant, camera => 31 * camera.projectionMatrix.elements[5])
    mesh.castShadow = mesh.receiveShadow = true
    mesh.layers.enable(1)
    ambientCaster(mesh)
    cullByBox(mesh, g.boundingBox!)
    parent.add(mesh)
    positions.length = colors.length = weather.length = uv.length = indices.length = distant.length = 0
  }

  function stone(poly: Point[]) {
    const round = style.round * (0.65 + 0.35 * random())
    const rim = wornOutline(poly, round)
    const n = rim.length
    if (n < 3) return
    const centre = rim.reduce((sum, p) => sum.add(p), new T.Vector2()).multiplyScalar(1 / n)
    const depth = freestanding ? 0.254 + 0.137 * random() : 0.17 + 0.223 * random()
    const shoulder = 0.068 * Math.cos(centre.x * 13.9 + centre.y * 21)
    const above = height(centre.x) - centre.y
    const cluster = Math.sin(centre.x * 0.67 + wall.seed) + 0.61 * Math.sin(centre.y * 1.29 + centre.x * 1.55)
    const moisture = T.MathUtils.clamp(style.moss + 0.14 * cluster + 0.12 * (random() - 0.5), 0, 1)
    const wet = random() < moisture
    const waterline = setting === 'river' ? 1 - T.MathUtils.smoothstep(centre.y, 0.9, 2.4) : 0
    const lichen = style.lichen * (0.62 + 0.38 * random())
    const damp = style.damp + 0.32 * waterline
    const bounds = new T.Box3()
    const base = positions.length / 3
    const value = (0.62 + 0.38 * random()) * (1 - 0.38 * waterline),
      warmth = 0.24 * (random() - 0.4)
    const tilt = 0.19 * (random() - 0.5),
      rake = 0.16 * (random() - 0.5)
    function vertex(dx: number, dy: number, r: number, z: number, ao: number) {
      const x = centre.x + r * dx,
        y = centre.y + r * dy
      const t = T.MathUtils.clamp(x / cols, 0, 1) * steps,
        k = Math.min(steps - 1, Math.floor(t))
      const a = sections[k],
        b = sections[k + 1]
      const foot = a.foot.clone().lerp(b.foot, t - k)
      const crown = a.crown.clone().lerp(b.crown, t - k)
      const outward = a.outward.clone().lerp(b.outward, t - k)
      const h = Math.max(0.02, crown.y - foot.y)
      const p = foot.lerp(crown, level ? y / rows : (y * course) / h).addScaledVector(outward, z)
      bounds.expandByPoint(p)
      positions.push(p.x, p.y, p.z)
      const light = value * ao * (0.49 + 0.51 * T.MathUtils.smoothstep(y, 0, 1.56))
      const channel = (gain: number) => Math.round(Math.min(1, light * gain) * 255)
      colors.push(channel(tint.r * (1 + warmth)), channel(tint.g), channel(tint.b * (1 - warmth)))
      const lip = 1 - T.MathUtils.smoothstep(height(x) - y, 0, 0.74)
      const overhang = setting === 'paddy' ? 0.43 : setting === 'orchard' ? 0.24 : 0.14
      weather.push(Math.min(255, 255 * (moisture + overhang * lip)), 255 * lichen, 255 * damp, 255 * ao)
      return { p, outward }
    }
    // Round the shoulder into the face. Keep the low-frequency
    // undulation through every ring, so it reads as one worn stone.
    const warp = rim.map(() => random() - 0.5)
    const edge = rim.map((p, k) => {
      const dx = p.x - centre.x,
        dy = p.y - centre.y
      const open = p.y > height(p.x) - 0.16 || (freestanding && (p.x < 0.1 || p.x > cols - 0.1))
      const wear = 0.072 * warp[k] + 0.036 * (warp[(k + 1) % n] + warp[(k + n - 1) % n])
      vertex(dx, dy, 1.088 + wear, freestanding ? 0 : -0.065, open ? 0.96 : 0.09)
      return { dx, dy, open, wear }
    })
    // Offset to the upper corner so stems emerge between stones.
    const score = (k: number) => edge[k].dy + 0.52 * edge[k].dx
    const joint = edge.reduce((index, _, k) => (score(k) > score(index) ? k : index), 0)
    for (const sign of freestanding ? [1, -1] : [1]) {
      let previous = base
      for (const [ring, [radius, rise, ao]] of [
        [1.036 - 0.035 * round, 0.5, 0.49],
        [0.957 - 0.094 * round + shoulder, 0.878, 0.89],
        [0.61 - 0.058 * round, 0.989, 1]
      ].entries()) {
        const first = positions.length / 3
        edge.forEach(({ dx, dy, open, wear }, k) => {
          const bevel = radius + wear + 0.019 * (random() - 0.5)
          const profile = (depth + tilt * dx + rake * dy) * rise + 0.46 * wear + 0.028 * (random() - 0.5)
          const { p, outward } = vertex(dx, dy, bevel, sign * profile, open ? Math.max(0.96, ao) : ao)
          if (sign === 1 && ring === (freestanding ? 0 : 1) && k === joint && wall.plants)
            plantJoint(wall.plants, setting, p, outward, above, moisture, centre.x * 71 + centre.y * 39 + wall.seed)
          const next = (k + 1) % n
          const a = previous + k,
            b = previous + next,
            d = first + k,
            e = first + next
          if (sign > 0) indices.push(a, b, e, a, e, d)
          else indices.push(a, e, b, a, d, e)
        })
        previous = first
      }
      const tip = positions.length / 3
      vertex(0, 0, 0, sign * (depth + 0.028 * random()), 1)
      // Preserve the entire bedding perimeter so the two faces still
      // meet. Across each pair of edges, jump to the middle bevel and
      // then the centre. This drops five of every seven triangles.
      const ridge = tip - 2 * n
      const step = n < 5 ? 1 : 2
      for (let k = 0; k < n; k += step) {
        const next = k + step < n ? k + step : 0
        const a = base + k, b = base + next, c = ridge + k, d = ridge + next
        const mid = step === 2 && k + 1 < n ? a + 1 : a
        if (sign > 0) {
          if (a !== mid) distant.push(a, mid, c)
          distant.push(mid, b, d, mid, d, c, c, d, tip)
        } else {
          if (a !== mid) distant.push(a, c, mid)
          distant.push(mid, d, b, mid, c, d, d, c, tip)
        }
      }
      for (let k = 0; k < n; k++) {
        const a = previous + k,
          b = previous + ((k + 1) % n)
        if (sign > 0) indices.push(a, b, tip)
        else indices.push(b, a, tip)
      }
    }

    // Fit a cube of material around this stone. Each projection stays
    // inside one atlas square and keeps the same scale on all three axes.
    const size = bounds.getSize(new T.Vector3())
    const scale = Math.min(0.51 + 0.19 * random(), 0.94 / Math.max(size.x, size.y, size.z))
    const offset = (min: number, length: number) => 0.03 + random() * (0.94 - length * scale) - min * scale
    const u = offset(bounds.min.x, size.x) + (wet ? 0 : 1)
    const v = offset(bounds.min.y, size.y),
      w = offset(bounds.min.z, size.z)
    for (let k = base * 3; k < positions.length; k += 3)
      uv.push(
        Math.round(32767 * (positions[k] * scale + u)),
        Math.round(65535 * (positions[k + 1] * scale + v)),
        Math.round(65535 * (positions[k + 2] * scale + w))
      )
  }

  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      for (const a of sites[i][j]) {
        const slope = height(i + 1) - height(i)
        let poly = [new T.Vector2(0, 0), new T.Vector2(cols, 0), new T.Vector2(cols, rows), new T.Vector2(0, rows)]
        poly = clip(poly, -slope, 1, height(i) - slope * i)
        for (let x = Math.max(0, i - 2); x <= Math.min(cols - 1, i + 2); x++) {
          for (let y = Math.max(0, j - 2); y <= Math.min(rows - 1, j + 2); y++) {
            for (const b of sites[x][y])
              if (a !== b && poly.length) poly = clip(poly, b.x - a.x, b.y - a.y, (b.power - a.power) * 0.5)
          }
        }
        if (poly.length >= 3 && Math.abs(T.ShapeUtils.area(poly)) > 0.075) stone(poly)
      }
    }
    if ((i + 1) % Math.ceil(21 / span) === 0 || positions.length / 3 > 48000) flush()
  }
  flush()
}
