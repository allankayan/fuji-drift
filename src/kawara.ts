import {
  BufferGeometry,
  Float32BufferAttribute,
  Shape,
  ExtrudeGeometry,
  TorusGeometry,
  CylinderGeometry
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The photograph contains eight tile widths by seven courses. Run
// thirty-six tiles across a full pitch, aligned with the exposed eave ends.
export const tilesAcross = 36
export const rowsUp = 20

// Moulded end tiles at the eave. Each ten-sided nose has a flared lip,
// annular rim and recessed face. The distant level joins alternate points
// of the same rings, filling the rim with one flat disc.
export function eaveTiles(count = tilesAcross) {
  const pos: number[] = [],
    uv: number[] = [],
    near: number[] = [],
    far: number[] = []
  const profile = [
    [0.41, -0.5],
    [0.5, 0.413],
    [0.467, 0.5],
    [0.335, 0.5],
    [0.281, 0.421],
    [0.182, 0.439]
  ]
  const steps = 10
  for (let i = 0; i < count; i++) {
    const start = pos.length / 3
    const centre = (i + 0.33) / count - 0.5
    for (const [r, depth] of profile)
      for (let j = 0; j < steps; j++) {
        // Alternating radii make the impressed five-petal boss.
        const radius = r < 0.2 && j % 2 ? r * 0.5 : r
        const t = (2 * Math.PI * j) / steps
        const x = radius * Math.cos(t),
          y = radius * Math.sin(t)
        pos.push(centre + (0.64 * x) / count, y, depth)
        uv.push(((i * 0.413) % 1) + x * 0.32, ((i * 0.283) % 1) + y * 0.32 + depth * 0.47)
      }
    const tip = pos.length / 3
    pos.push(centre, 0, 0.49, centre, 0, -0.5)
    uv.push((i * 0.413) % 1, ((i * 0.283) % 1) + 0.42 * 0.47, (i * 0.413) % 1, ((i * 0.283) % 1) - 0.5 * 0.47)
    for (const step of [1, 2]) {
      const out = step === 1 ? near : far
      const rings = step === 1 ? profile.length : 2
      for (let j = 0; j < steps; j += step) {
        let a = start + j,
          b = start + ((j + step) % steps)
        out.push(tip + 1, b, a)
        for (let r = 1; r < rings; r++) {
          out.push(a, b, b + steps, a, b + steps, a + steps)
          a += steps
          b += steps
        }
        out.push(a, b, tip)
      }
    }
  }
  const full = new BufferGeometry()
  full.setAttribute('position', new Float32BufferAttribute(pos, 3))
  full.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  full.setIndex(near)
  full.computeVertexNormals()
  const distant = new BufferGeometry()
  distant.attributes = { ...full.attributes }
  distant.setIndex(far)
  return { full, distant }
}

// Vary the patch of undulating glaze across each ridge. The clay sample
// fills one square of the materials atlas, independent of the tile photo.
function glaze(geometry: BufferGeometry, i: number) {
  const { uv } = geometry.attributes
  const u = (i * 0.517) % 1,
    v = (i * 0.871) % 1
  for (let j = 0; j < uv.count; j++) uv.setXY(j, u + 0.845 * uv.getX(j), v + 0.738 * uv.getY(j))
  return geometry
}

// Baked clay finial above the end medallion. The two scrolls turn
// outwards at the foot of the arch, over the sloping barge tiles.
export function gableCrest() {
  const arch = new Shape()
  arch.moveTo(-0.461, 0.056)
  arch.lineTo(-0.344, 0.268)
  arch.bezierCurveTo(-0.278, 0.316, -0.292, 0.575, 0, 0.59)
  arch.bezierCurveTo(0.292, 0.575, 0.278, 0.316, 0.344, 0.268)
  arch.lineTo(0.461, 0.056)
  arch.quadraticCurveTo(0, 0.204, -0.461, 0.056)
  const body = new ExtrudeGeometry(arch, {
    depth: 0.195,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.02,
    bevelThickness: 0.018,
    curveSegments: 5
  })
  const pieces: BufferGeometry[] = [body]
  for (const [x, y, r] of [
    [-0.336, 0.137, 0.157],
    [0.336, 0.137, 0.157],
    [0, 0.323, 0.234]
  ]) {
    const roll = new CylinderGeometry(r * 0.92, r, 0.227, 14).rotateX(Math.PI / 2).translate(x, y, 0.111)
    const border = new TorusGeometry(0.817 * r, 0.023, 5, 14).translate(x, y, 0.224)
    const bead = new CylinderGeometry(r * 0.26, r * 0.4, 0.057, 10)
      .rotateX(Math.PI / 2)
      .translate(x, y, 0.241)
    pieces.push(roll.toNonIndexed(), border.toNonIndexed(), bead.toNonIndexed())
  }
  for (const [i, piece] of pieces.entries()) {
    const { position: p, uv } = piece.attributes
    for (let j = 0; j < p.count; j++) uv.setXY(j, p.getX(j) + 0.5, p.getY(j) * 1.25 + 0.08)
    glaze(piece, i)
  }
  return mergeGeometries(pieces)
}

// Short overlapping rounds along the ridge and the two raked ends.
export function rolledCaps(count: number, slope = false) {
  return mergeGeometries(
    Array.from({ length: count }, (_, i) => {
      const cap = new CylinderGeometry(0.55, 0.45, 1.04 / count, slope ? 8 : 12, 1, false)
      const t = (i + 0.5) / count - 0.5
      if (slope) cap.rotateX(Math.PI / 2).translate(0, 0, t)
      else cap.rotateZ(-Math.PI / 2).translate(t, 0, 0)
      return glaze(cap, i)
    })
  )
}

// A close-up skin for one roof pitch. The underlying, normal-mapped box
// still carries the roof into the reflections and distant views. The two
// slopes share UVs, measured from the eave up towards the ridge.
export function tileCourses(side: 1 | -1, across = tilesAcross, rows = rowsUp) {
  const profile = [
    [0, 0.021],
    [0.205, 0.044],
    [0.33, 0.073],
    [0.46, 0.041],
    [0.726, 0.009]
  ]
  const columns = profile.length * across + 1
  const position: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  function row(t: number, height: number) {
    for (let i = 0; i < columns; i++) {
      const [u, h] = profile[i % profile.length]
      const x = (Math.floor(i / profile.length) + u) / across - 0.5
      const y = 0.5 + (height + h) / 0.235
      const k = position.length / 3
      position.push(x, y, side * (0.5 - t))
      uv.push(x + 0.5, t)
      if (i === 0 || k < columns) continue
      const a = k - 1 - columns,
        b = a + 1,
        c = k - 1
      if (side > 0) indices.push(a, b, c, c, b, k)
      else indices.push(a, c, b, c, k, b)
    }
  }
  for (let j = 0; j < rows; j++) {
    row(j / rows, 0)
    row((j + 0.154) / rows, 0.026)
  }
  row(1, 0)
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// Use the same vertices as the rectangular slope. The large hip cap
// hides the cut edge, so only triangles within the roof are needed.
export function hipCourses(slope: BufferGeometry, top: number) {
  const pos = slope.attributes.position,
    src = slope.index!
  const indices: number[] = []
  const inside = (i: number) => Math.abs(pos.getX(i)) <= 0.5 * (1 - (0.5 - pos.getZ(i)) * (1 - top)) + 0.002
  for (let i = 0; i < src.count; i += 3) {
    const a = src.getX(i),
      b = src.getX(i + 1),
      c = src.getX(i + 2)
    if (inside(a) && inside(b) && inside(c)) indices.push(a, b, c)
  }
  const g = new BufferGeometry()
  g.attributes = { ...slope.attributes }
  g.setIndex(indices)
  return g
}
