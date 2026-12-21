import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ambientCaster } from './ambientOcclusion.ts'
import { Grid, Props, V, color } from './geometry.ts'
import { bridgeClearance, bridges, frame } from './map.ts'
import { bridgeRail, bridgeReflection, bridgeStone } from './materials.ts'
import { cullByBox } from './visibility.ts'

const up = new V(0, 1, 0)
const curb = bridgeClearance + 0.34
const white = 0xfffef7,
  silver = 0xb5b7b6,
  iron = 0x746e64,
  rust = 0x8c4d2a

// Local X follows the road, Y stays vertical, Z points right. Dimensions
// are in survey units, including the texture coordinates around each tube.
class Assembly {
  parts: T.BufferGeometry[] = []

  part(g: T.BufferGeometry, tint: number, x: number, y: number, z: number) {
    const { position, uv } = g.attributes
    const colors: number[] = []
    const shade = color(tint)
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, (uv.getX(i) + x + z) / 2.14, (uv.getY(i) + y) / 2.14)
      colors.push(shade.r, shade.g, shade.b)
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    this.parts.push(g.translate(x, y, z))
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, tint: number, bevel = 0) {
    const g = bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new T.BoxGeometry(w, h, d).toNonIndexed()
    const { uv } = g.attributes
    const face = uv.count / 6
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) * (i < face * 2 ? d : w), uv.getY(i) * (i >= face * 2 && i < face * 4 ? d : h))
    this.part(g, tint, x, y, z)
  }

  round(
    x: number,
    y: number,
    z: number,
    axis: 'x' | 'y' | 'z',
    r: number,
    length: number,
    tint: number,
    sides = 16
  ) {
    const g = new T.CylinderGeometry(r, r, length, sides).toNonIndexed()
    const { uv } = g.attributes
    for (let i = 0; i < uv.count; i++) {
      const along = uv.getY(i) * length
      const around = uv.getX(i) * 2 * Math.PI * r
      if (i >= sides * 6) uv.setXY(i, uv.getX(i) * 2 * r, uv.getY(i) * 2 * r)
      else if (axis === 'y') uv.setXY(i, around, along)
      else uv.setXY(i, along, around)
    }
    if (axis === 'x') g.rotateZ(-Math.PI / 2)
    if (axis === 'z') g.rotateX(Math.PI / 2)
    this.part(g, tint, x, y, z)
  }

  // Model the larger pieces in the reflection probe too. Only the main
  // pass samples that probe, so never draw the PBR material into itself.
  install(props: Props, transforms: T.Matrix4[], detail = false) {
    const geometry = mergeGeometries(this.parts)
    const mesh = new T.InstancedMesh(geometry, bridgeRail, transforms.length)
    transforms.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.computeBoundingBox()
    const bounds = mesh.boundingBox!
    cullByBox(mesh, bounds)
    mesh.receiveShadow = true
    if (detail) {
      props.local.add({ mesh, bounds, reach: 62 })
      return
    }
    mesh.castShadow = true
    props.details.add(mesh)
    const copy = new T.InstancedMesh(geometry, bridgeReflection, transforms.length)
    copy.instanceMatrix = mesh.instanceMatrix
    copy.layers.set(1)
    cullByBox(copy, bounds)
    props.details.add(copy)
  }
}

function parapet(props: Props, upper: boolean) {
  const { s, half } = bridges[upper ? 0 : 1]
  const bays = upper ? 28 : 32
  const bay = (2 * half - (upper ? 0.88 : 1.94)) / bays
  const rails = new Assembly(),
    post = new Assembly(),
    fittings = new Assembly()
  const terminal = new Assembly()
  const paint = upper ? white : silver
  const levels = upper ? [0.72, 1.33] : [0.59, 0.96, 1.35]

  post.box(0, 0.289, 0, 0.395, 0.093, 0.395, iron, 0.012)
  post.box(0, 0.347, 0, 0.291, 0.038, 0.291, 0x897562, 0.009)
  post.box(0, 0.893, 0, 0.19, 1.09, 0.175, paint, 0.017)
  post.box(0, 1.437, 0, 0.208, 0.046, 0.193, 0x989488, 0.008)
  post.box(0, 1.465, 0, 0.199, 0.026, 0.188, paint, 0.009)

  for (const sign of [-1, 1]) {
    // Web stiffeners and four washer, hex nut and stud stacks.
    const wedge = new T.Shape()
    wedge.moveTo(0.085, 0.335)
    wedge.lineTo(0.18, 0.335)
    wedge.lineTo(0.085, 0.55)
    wedge.closePath()
    const gusset = new T.ExtrudeGeometry(wedge, { depth: 0.025, bevelEnabled: false })
    if (sign < 0) gusset.rotateY(Math.PI)
    fittings.part(gusset, 0xc3b9a5, 0, 0, -sign * 0.0125)
    for (const d of [-1, 1]) {
      const x = 0.143 * sign,
        z = 0.143 * d
      fittings.round(x, 0.34, z, 'y', 0.044, 0.012, rust, 12)
      fittings.round(x, 0.363, z, 'y', 0.031, 0.036, iron, 6)
      fittings.round(x, 0.388, z, 'y', 0.017, 0.015, 0x94684c, 8)
    }
  }

  for (const y of levels) {
    const top = y > 1.3
    if (upper) {
      const h = top ? 0.186 : 0.153
      rails.box(0, y, -0.149, bay + 0.018, h, 0.119, white, 0.014)
      post.box(0, y, -0.149, 0.27, h + 0.028, 0.149, 0xd4cbbc, 0.01)
      terminal.box(0.141, y, -0.149, 0.083, h + 0.067, 0.199, 0x514b42, 0.014)
      terminal.round(0.194, y, -0.149, 'x', 0.074, 0.042, iron)
      terminal.round(0.226, y, -0.149, 'x', 0.048, 0.032, 0xaba79e, 6)
    } else {
      const r = top ? 0.09 : 0.055
      rails.round(0, y, -0.149, 'x', r, bay + 0.012, silver, 20)
      post.round(0, y, -0.149, 'x', r + 0.019, 0.283, 0x8c8a83)
      // Continue through the final saddle into a flanged wall socket.
      terminal.round(0.26, y, -0.149, 'x', r, 0.31, silver)
      terminal.round(0.382, y, -0.149, 'x', r + 0.043, 0.055, iron)
      for (const sign of [-1, 1]) fittings.round(0.134 * sign, y, -0.149, 'x', r + 0.024, 0.017, 0x756050)
    }
    const face = upper ? -0.224 : top ? -0.258 : -0.223
    fittings.round(0, y, face, 'z', 0.047, 0.015, rust, 12)
    fittings.round(0, y, face - 0.018, 'z', 0.032, 0.029, 0xb5ae9f, 6)
    fittings.round(0, y, 0.098, 'z', 0.044, 0.022, iron, 12)
  }

  const posts: T.Matrix4[] = [],
    spans: T.Matrix4[] = [],
    ends: T.Matrix4[] = []
  for (const side of [-1, 1]) {
    let last: T.Vector3 | undefined
    for (let i = 0; i <= bays; i++) {
      const f = frame(s + side * (i - bays / 2) * bay)
      const p = f.offset(side * (curb + 0.065))
      const outside = f.right.multiplyScalar(side)
      const along = up.clone().cross(outside)
      posts.push(new T.Matrix4().makeBasis(along, up, outside).setPosition(p))
      if (!i || i === bays) {
        const end = posts[posts.length - 1].clone()
        if (!i)
          end
            .multiply(new T.Matrix4().makeTranslation(0, 0, -0.298))
            .multiply(new T.Matrix4().makeRotationY(Math.PI))
        ends.push(end)
      }
      if (last) {
        const slope = p.clone().sub(last).divideScalar(bay)
        const right = slope.clone().cross(up).normalize()
        spans.push(new T.Matrix4().makeBasis(slope, up, right).setPosition(last.clone().lerp(p, 0.5)))
      }
      last = p
    }
  }
  rails.install(props, spans)
  post.install(props, posts)
  fittings.install(props, posts, true)
  terminal.install(props, ends)
}

// Cross section measured from the road centre. Keep sharp creases at the
// chamfers, reveal, drip groove, projecting fascia and recessed box girder.
function structure(props: Props, upper: boolean) {
  const { s, half } = bridges[upper ? 0 : 1]
  const depth = upper ? 2.67 : 1.94
  const stone = new Grid(2)
  const drain = new Assembly()
  drain.box(0, 0.001, 0, 0.762, 0.012, 0.393, 0x211e19)
  for (const edge of [-1, 1]) drain.box(0, 0.013, 0.176 * edge, 0.762, 0.017, 0.039, 0x805a42)
  for (let slot = -6; slot <= 6; slot++) drain.box(slot * 0.06, 0.014, 0, 0.026, 0.016, 0.325, 0x978575)
  const drains: T.Matrix4[] = []
  const section = [
    [bridgeClearance, -0.055, 0.32],
    [bridgeClearance, 0.047, 0.51],
    [bridgeClearance, 0.238, 0.91],
    [bridgeClearance + 0.036, 0.272, 1.27],
    [6.49, 0.272, 1.14],
    [6.53, 0.237, 0.95],
    [6.53, -0.115, 0.72],
    [6.51, -0.14, 0.39],
    [6.56, -0.161, 0.94],
    [6.56, -0.45, 0.84],
    [6.49, -0.493, 0.49],
    [6.42, -0.493, 0.35],
    [6.395, -0.465, 0.21],
    [6.37, -0.493, 0.29],
    [5.91, -0.493, 0.28],
    [5.69, -0.74, 0.47],
    [5.69, -depth + 0.19, 0.98],
    [5.51, -depth, 0.61],
    [0, -depth, 0.27]
  ]
  for (const side of [-1, 1]) {
    const point = (t: number, x: number, y: number) =>
      frame(s + t)
        .offset(side * x)
        .addScaledVector(up, y)
    for (let k = 1; k < section.length; k++) {
      const [x0, y0] = section[k - 1],
        [x1, y1] = section[k]
      const top = Math.abs(x1 - x0) > Math.abs(y1 - y0)
      const block = k < 8 ? 2 : 4
      for (let i = -half; i < half; i += block) {
        const shift = 0.67 * Math.sin(i * 9.41 + side)
        stone.startStrip()
        for (const t of [0, 0.013, 0.04, block / 2, block - 0.04, block - 0.013, block]) {
          const seam = !t || t === block
          const border = Math.min(t, block - t) < 0.018
          for (const j of [k - 1, k]) {
            const [x, y, ao] = section[j]
            const chip =
              seam && j < 7 && Math.abs(i + t) < half ? 0.011 + 0.007 * Math.sin((i + t) * 5.31 + j) : 0
            const q = point(i + t, x + chip * Math.sign(curb - x), y - chip)
            const tint = upper && j < 8 ? 0xeeeece : 0xfffcf6
            const shade = ao * (seam ? 0.29 : border ? 0.71 : 1) * (1 + 0.115 * Math.sin(i * 2.7 + side))
            stone.add(
              q.x,
              q.y,
              q.z,
              color(tint, shade),
              (t + i) / 3.83 + shift,
              (top ? x : y) / 3.83 + 0.85 + shift * 0.2
            )
          }
        }
      }
    }
    // Close the curb returns at the road joints.
    for (const end of [-1, 1]) {
      stone.startStrip()
      for (const [h, inset, shade] of [
        [-0.19, 0, 0.37],
        [0.237, 0, 0.78],
        [0.272, 0.037, 1.06]
      ]) {
        for (const x of [bridgeClearance + inset, 6.53 - inset]) {
          const p = point(end * half, x, h)
          stone.add(p.x, p.y, p.z, color(0xece9d3, shade), x / 3.83, 0.17 + h / 3.83)
        }
      }
    }
    // Scuppers just inside the gutter, with short outlets below the slab.
    for (let i = -half + 6; i < half; i += 12) {
      const f = frame(s + i)
      const p = f.offset(side * (bridgeClearance - 0.204))
      const q = point(i, 6.1, -0.815)
      props.place('pipe', q.x, q.y, q.z, 0.185, 0.695, 0.185, 0x806950)
      props.place('pipe', q.x, q.y - 0.289, q.z, 0.222, 0.08, 0.222, 0x49453b)
      const normal = f.right.clone().cross(f.dir)
      drains.push(new T.Matrix4().makeBasis(f.dir, normal, f.right).setPosition(p))
    }
  }
  drain.install(props, drains, true)
  const deck = stone.mesh(props.details, bridgeStone)
  deck.castShadow = true
  deck.layers.enable(1)
  ambientCaster(deck)
  for (const end of [-1, 1]) {
    const { p, dir, right } = frame(s + end * (upper ? 34 : 23))
    const yaw = Math.atan2(-dir.z, dir.x)
    const base = p.y - depth
    // Separate bearing pads on a projecting seat. Embed the abutments
    // in the actual banks, leaving the stream clear under the span.
    props.place('stainedStone', p.x, base - 5.06, p.z, 3.54, 8.6, 13.55, 0xd3ccba, yaw)
    props.place('stainedStone', p.x, base - 0.59, p.z, 4.08, 0.54, 13.96, 0xf4f1e2, yaw)
    for (const d of [-4.7, -1.57, 1.57, 4.7]) {
      const q = p.clone().addScaledVector(right, d)
      props.place('box', q.x, base - 0.15, q.z, 1.31, 0.375, 1.64, 0x393832, yaw)
      props.place('stainedStone', q.x, base - 0.284, q.z, 1.68, 0.145, 1.92, 0xb7b4ae, yaw)
    }
  }
}

export function bridge(props: Props, upper: boolean) {
  structure(props, upper)
  parapet(props, upper)
}
