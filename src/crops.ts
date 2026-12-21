import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Each hill has three tillers. Store a straight chord and two levels of
// curvature so a plant can flatten into the next index before the swap.
export function seedlings() {
  const positions: number[] = [], colors: number[] = [], normals: number[] = [], uvs: number[] = []
  const bends: number[] = [], folds: number[] = []
  const fine: number[] = [], middle: number[] = [], coarse: number[] = []
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4, u = Math.sin(a), v = Math.cos(a)
    const tiller = (i % 3) * 2.094
    const x = .043 * Math.sin(tiller), z = .043 * Math.cos(tiller)
    const reach = .084 + .35 * Math.sin(i * 5.84) ** 2
    const h = 1.12 - 1.04 * reach + .107 * Math.cos(i * 3.78)
    const width = .015 + .006 * Math.sin(a * 2.17) ** 2
    const k = positions.length / 3
    const twist = .94 * Math.cos(a * 1.49)
    for (let section = 0; section <= 8; section++) {
      const t = section / 8
      // The outermost leaf bends down under its own weight. Interpolate
      // the half-way bend linearly for the three-triangle model.
      const bow = reach * t * (1 - t)
      const mid = reach * .5 * Math.min(t, 1 - t)
      const curl = .63 + 2.4 * reach
      const angle = a + t * twist
      const w = width * (1 - t)
      const edgeWidth = width * (1 - t ** 3)
      for (const side of t === 1 ? [0] : [-1, 1]) {
        const dx = side * (edgeWidth * Math.cos(angle) - w * v)
        const dz = side * (w * u - edgeWidth * Math.sin(angle))
        const f = 2 * Math.min(t, 1 - t)
        const mx = side * width * (.875 * Math.cos(a + .5 * twist) - .5 * v) * f
        const mz = side * width * (.5 * u - .875 * Math.sin(a + .5 * twist)) * f
        positions.push(x + u * reach * t + side * w * v, -.56 + h * t, z + v * reach * t - side * w * u)
        bends.push(mx - u * mid, curl * mid, mz - v * mid)
        folds.push(dx - mx - u * (bow - mid), curl * (bow - mid), dz - mz - v * (bow - mid))
        const slope = h + curl * reach * (1 - 2 * t)
        normals.push(Math.sin(angle) * slope + side * .36 * v, -2 * t * reach * Math.cos(t * twist),
          Math.cos(angle) * slope - side * .36 * u)
        const light = (.052 + 1.07 * t ** .84) * (1 + .14 * Math.cos(a))
        colors.push(light * (.81 + .33 * t), light, .76 * light)
        uvs.push((i % 4 + .5 + .415 * side) / 4, .024 + .95 * t)
      }
    }
    for (let j = k; j < k + 14; j += 2) fine.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
    fine.push(k + 14, k + 15, k + 16)
    middle.push(k, k + 1, k + 8, k + 8, k + 1, k + 9, k + 8, k + 9, k + 16)
    coarse.push(k, k + 1, k + 16)
  }
  const detailed = new T.BufferGeometry()
  detailed.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  detailed.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  detailed.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  detailed.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  detailed.setAttribute('bend', new T.Float32BufferAttribute(bends, 3))
  detailed.setAttribute('fold', new T.Float32BufferAttribute(folds, 3))
  detailed.setIndex(fine)
  function level(indices: number[]) {
    const g = new T.BufferGeometry()
    g.attributes = { ...detailed.attributes }
    g.setIndex(indices)
    return g
  }
  return { detailed, middle: level(middle), far: level(coarse) }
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
