import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Young rice grows in separate fans. Each blade has a dark submerged
// root, arched green middle and a narrow, more translucent tip. The far
// index skips the middle pair, keeping the very same roots and tips.
export function seedlings() {
  const positions: number[] = [], colors: number[] = [], normals: number[] = [], bends: number[] = []
  const fine: number[] = [], coarse: number[] = []
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, u = Math.sin(a), v = Math.cos(a)
    const reach = .127 + .31 * Math.sin(i * 7.9) ** 2
    const h = 1.05 - .69 * reach + .148 * Math.cos(4.7 * i)
    const width = .023 + .009 * Math.sin(a * 2.17) ** 2
    const k = positions.length / 3
    for (const [t, edge] of [[0, -1], [0, 1], [.57, -.72], [.57, .72], [1, 0]]) {
      const r = .038 + reach * t
      const across = width * edge
      positions.push(u * r + v * across, -.57 + t * h, v * r - u * across)
      // Separate the curvature from the chord so it can fade away
      // before switching to a single triangle in the distance.
      const curve = reach * t * (t - 1)
      bends.push(u * curve, -.53 * curve, v * curve)
      normals.push(u, t * reach * 2, v)
      const light = (.096 + .98 * t) * (1 + .14 * edge + .19 * Math.cos(a))
      colors.push(light * (.61 + .51 * t), light, .51 * light)
    }
    fine.push(k, k + 1, k + 2, k + 2, k + 1, k + 3, k + 2, k + 3, k + 4)
    coarse.push(k, k + 1, k + 4)
  }
  const detailed = new T.BufferGeometry(), far = new T.BufferGeometry()
  detailed.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  detailed.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  detailed.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  detailed.setAttribute('bend', new T.Float32BufferAttribute(bends, 3))
  far.attributes = { ...detailed.attributes }
  detailed.setIndex(fine)
  far.setIndex(coarse)
  return { detailed, far }
}

// Map a patch of hatake.webp to a plant, leaving a gutter around each
// cutout. The cabbage rosette cups up around the heart in the top view.
function leaves(x: number, y: number, width: number, height: number, cols: number, rows: number) {
  const g = new T.PlaneGeometry(1, 1, cols, rows)
  const { uv } = g.attributes
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (x + uv.getX(i) * width) / 1254, 1 - (y + (1 - uv.getY(i)) * height) / 1254)
  }
  return g
}

export function cabbage() {
  const head = leaves(5, 2, 595, 587, 5, 5)
  const p = head.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getY(i)
    p.setXYZ(i, x, 0.32 - 0.56 * T.MathUtils.smoothstep(Math.hypot(x, z), 0.11, 0.55), -z)
  }
  head.computeVertexNormals()
  const leavesBelow = leaves(630, 118, 620, 366, 3, 1).scale(1, 0.58, 1)
  return mergeGeometries([
    head,
    leavesBelow.clone().rotateX(0.118),
    leavesBelow.rotateX(-0.117).rotateY(1.63)
  ])
}

export function greenOnions() {
  const blades = leaves(24, 594, 572, 648, 2, 1)
  return mergeGeometries([blades.clone().rotateX(0.17), blades.rotateX(-0.11).rotateY(1.54)])
}

export function vine() {
  const stem = leaves(649, 570, 564, 678, 3, 4)
  const p = stem.attributes.position
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i)
    p.setXYZ(i, p.getX(i) + 0.094 * Math.cos(h * 8.6), h, 0.21 * Math.sin(h * 7.23) + 0.14 * p.getX(i))
  }
  stem.computeVertexNormals()
  return mergeGeometries([stem.clone(), stem.rotateY(1.37).scale(1, 0.84, 0.83).translate(0, -0.071, 0)])
}

// Project the inner leaves onto a trimmed head in the produce crate.
// Polar coordinates keep the leaf veins continuous over the top.
export function harvested() {
  const head = new T.SphereGeometry(0.5, 12, 9)
  const { uv, position: p } = head.attributes
  for (let i = 0; i < uv.count; i++) {
    const a = uv.getX(i) * Math.PI * 2
    const radius = 0.106 * (1 - uv.getY(i)) ** 0.81
    uv.setXY(i, 0.247 + radius * Math.cos(a), 0.774 + radius * Math.sin(a))
    const y = p.getY(i)
    p.setY(i, Math.max(-0.436, y * 0.963 + 0.027 * Math.sin(4 * a) * (1 - 4 * y * y)))
  }
  head.computeVertexNormals()
  return head
}

// A depressed stem socket and lobes break the outline of each tomato.
// Draw the sepals with the skin to avoid separate pegs on every fruit.
export function fruit() {
  const shape = new T.SphereGeometry(0.5, 16, 10)
  const { uv, position: p } = shape.attributes
  const colors = []
  for (let i = 0; i < uv.count; i++) {
    const t = uv.getY(i)
    const lobes = Math.sin(uv.getX(i) * 10 * Math.PI)
    const r = 1 + 0.052 * lobes * t
    const base = T.MathUtils.smoothstep(t, 0.12, 0.55)
    p.setXYZ(i, p.getX(i) * r, p.getY(i) - 0.103 * T.MathUtils.smoothstep(t, 0.81, 1), p.getZ(i) * r)
    const light = (0.51 + 0.48 * base) * (1 - 0.32 * T.MathUtils.smoothstep(t, 0.83, 1))
    colors.push(light, light, light)
  }
  shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  shape.computeVertexNormals()
  return shape
}

export function fruitSkin(map: T.Texture) {
  const skin = new T.MeshPhongMaterial({ map, vertexColors: true, specular: 0x34362e, shininess: 23 })
  skin.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float y=vMapUv.y;
      float star=pow(.5+.5*cos(vMapUv.x*31.416),3.);
      float green=smoothstep(.954,.967,y+.095*star);
      diffuseColor.rgb=mix(diffuseColor.rgb*vec3(2.07,2.14,2.29),vec3(.062,.103,.015),green);
    `
    )
  }
  return skin
}
