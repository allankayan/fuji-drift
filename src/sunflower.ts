import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// One instanced mesh per plant type. The atlas holds a flower on the left
// and a leaf on the right. Sample the midrib for the stem and green calyx.
export function sunflower(tilt: number, phase: number) {
  const stalk = new T.CylinderGeometry(0.009, 0.015, 0.88, 5, 5, true).translate(0, -0.1, 0)
  const bend = (y: number) => 0.063 * ((y + 0.54) / 0.88) ** 5
  const stem = stalk.attributes.position
  for (let i = 0; i < stem.count; i++) stem.setZ(i, stem.getZ(i) + bend(stem.getY(i)))
  const calyx = new T.SphereGeometry(0.087, 8, 4)
    .scale(1, 1, 0.53)
    .translate(0, 0, -0.019)
    .rotateX(-tilt)
    .translate(0, 0.34, 0.106)
  for (const part of [stalk, calyx]) {
    const uv = part.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.59 + uv.getX(i) * 0.14, 0.22 + uv.getY(i) * 0.36)
  }

  // Dome the seed disc and turn the petal tips back up around the rim.
  const bloom = new T.PlaneGeometry(0.35, 0.35, 6, 6)
  const { position, uv } = bloom.attributes
  for (let i = 0; i < position.count; i++) {
    const r = Math.hypot(position.getX(i), position.getY(i))
    const depth = 0.045 * Math.max(0, 1 - (r / 0.093) ** 2) + Math.max(0, r - 0.11) * 0.44
    position.setZ(i, depth)
    uv.setX(i, uv.getX(i) * 0.5)
  }
  bloom.rotateZ(phase).rotateX(-tilt).translate(0, 0.34, 0.106)

  const parts: T.BufferGeometry[] = [stalk, calyx, bloom]
  for (let j = 0; j < 11; j++) {
    const leaf = new T.PlaneGeometry(1, 1, 2, 3)
    const { position, uv } = leaf.attributes
    const y = -0.4 + j * 0.063
    const reach = 0.34 - 0.008 * j + 0.032 * Math.sin(j * 3.5 + phase)
    const lift = 0.44 + 0.027 * j + 0.22 * Math.cos(j * 1.7 + phase)
    for (let i = 0; i < position.count; i++) {
      const t = uv.getY(i)
      const across = uv.getX(i) - 0.5
      // Fold the blade along its midrib and let the tip droop.
      const rise = t * (lift - 1.07 * t) - 0.39 * Math.abs(across)
      position.setXYZ(i, across * reach * 0.9, rise * reach, (t - 0.05) * reach)
      uv.setX(i, 0.5 + uv.getX(i) * 0.5)
    }
    parts.push(leaf.rotateY(j * 2.4 + phase).translate(0, y, bend(y)))
  }
  const plant = mergeGeometries(parts)
  plant.computeVertexNormals()
  return plant
}
