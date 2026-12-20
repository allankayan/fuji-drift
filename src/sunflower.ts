import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// One instanced mesh per plant type. The atlas holds a flower on the left
// and a leaf on the right. Sample the midrib for the stem and green calyx.
export function sunflower(tilt: number, phase: number) {
  const stalk = new T.CylinderGeometry(0.0065, 0.011, 0.88, 6, 9, true).translate(0, -0.1, 0)
  const bend = (y: number) => 0.078 * ((y + 0.54) / 0.88) ** 5
  const stem = stalk.attributes.position
  for (let i = 0; i < stem.count; i++) stem.setZ(i, stem.getZ(i) + bend(stem.getY(i)))
  const calyx = new T.SphereGeometry(0.049, 10, 5)
    .scale(1, 1, 0.53)
    .translate(0, 0, -0.019)
    .rotateX(-tilt)
    .translate(0, 0.34, 0.106)
  for (const part of [stalk, calyx]) {
    const uv = part.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.59 + uv.getX(i) * 0.14, 0.22 + uv.getY(i) * 0.36)
  }

  // Dome the seed disc and turn the petal tips back up around the rim.
  const bloom = new T.PlaneGeometry(0.204, 0.204, 8, 8)
  const { position, uv } = bloom.attributes
  for (let i = 0; i < position.count; i++) {
    const r = Math.hypot(position.getX(i), position.getY(i))
    const tip = Math.max(0, r-.054)
    const angle = Math.atan2(position.getY(i),position.getX(i))
    const depth = .019*Math.max(0,1-(r/.056)**2) + tip*(.23+.32*Math.sin(angle*14+phase))
    position.setZ(i, depth)
    uv.setX(i, uv.getX(i) * 0.5)
  }
  bloom.rotateZ(phase).rotateX(-tilt).translate(0, 0.34, 0.106)

  const parts: T.BufferGeometry[] = [stalk, calyx, bloom]
  for (let j = 0; j < 11; j++) {
    const leaf = new T.PlaneGeometry(1, 1, 2, 3)
    const { position, uv } = leaf.attributes
    const y = -0.4 + j * 0.063
    const reach = 0.275 - 0.009 * j + 0.039 * Math.sin(j * 3.5 + phase)
    const lift = 0.44 + 0.027 * j + 0.22 * Math.cos(j * 1.7 + phase)
    for (let i = 0; i < position.count; i++) {
      const t = uv.getY(i)
      const across = uv.getX(i) - 0.5
      // Fold the blade along its midrib and let the tip droop.
      const rise = t * (lift - .94 * t) - .39 * Math.abs(across) + .11*across*Math.sin(t*8.+j)
      position.setXYZ(i, across * reach * 0.9, rise * reach, (t - 0.05) * reach)
      uv.setX(i, 0.5 + uv.getX(i) * 0.5)
    }
    parts.push(leaf.rotateY(j * 2.4 + phase).translate(0, y, bend(y)))
  }
  const detailed = mergeGeometries(parts)
  detailed.computeVertexNormals()

  // Skip intermediate rows once the stalk is about one pixel wide.
  // Reuse the original vertices so texture coordinates, normals and the
  // curled rim of the flower survive the change to the middle distance.
  const indices: number[] = []
  let base = 0
  function grid(part: T.BufferGeometry, rows: number[], columns: number[]) {
    const stride = columns[columns.length - 1] + 1
    for (let j = 1; j < rows.length; j++) {
      const top = base + stride * rows[j - 1], bottom = base + stride * rows[j]
      for (let i = 1; i < columns.length; i++) {
        const l = columns[i - 1], r = columns[i]
        // All the vertices on each pole of the calyx coincide.
        if (part !== calyx || j > 1) indices.push(top + l, bottom + l, top + r)
        if (part !== calyx || j < rows.length - 1) indices.push(bottom + l, bottom + r, top + r)
      }
    }
    base += part.attributes.position.count
  }
  grid(stalk, [0, 1, 3, 6, 9], [0, 2, 4, 6])
  grid(calyx, [0, 2, 3, 5], [0, 2, 4, 6, 8, 10])
  grid(bloom, [0, 2, 4, 6, 8], [0, 2, 4, 6, 8])
  for (const leaf of parts.slice(3)) grid(leaf, [0, 1, 3], [0, 1, 2])
  const far = new T.BufferGeometry()
  far.attributes = { ...detailed.attributes }
  far.setIndex(indices)
  return { detailed, far }
}
