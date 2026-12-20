import * as T from 'three'
import { groundGLSL, type GrassMap } from './grass.ts'
import { leafShadows } from './light.ts'

// Put each fork on a bowed surface around the base of the bush. A few
// new shoots poke above the clipped crown, and the woody centre is shaded.
export function gardenAzalea(flowering: boolean) {
  const positions: number[] = [],
    indices: number[] = [],
    color: number[] = [],
    uv: number[] = []
  const count = flowering ? 52 : 38
  for (let i = 0; i < count; i++) {
    const theta = i * 2.39996323
    const ring = (i + 0.5) / count
    const spread = Math.sqrt(ring)
    const tilt = 0.54 * (1 - spread) + 0.13 * Math.cos(i * 1.41)
    const reach = spread * (0.457 + 0.058 * Math.sin(i * 3.1))
    const height = 0.104 + 0.51 * Math.sqrt(1 - ring) + 0.113 * Math.cos(i * 1.683)
    const size = 0.32 + 0.161 * Math.cos(i * 7.38) ** 2
    const slot =
      flowering && i % 4 !== 0 && Math.sin(i * 3.74) > 0.18 ? (i % 7 === 0 ? 2 : 0) : i % 2 === 0 ? 1 : 3
    for (let j = 0; j <= 2; j++) {
      const t = j / 2
      for (let k = -1; k <= 1; k++) {
        const u = 0.456 * k * size
        const forward = reach * (0.32 + 0.68 * t) - size * (0.15 * k * k + 0.29 * t * tilt)
        const a = theta + 0.31 * (t - 0.5) * Math.cos(i)
        const y = height * (0.45 + 0.55 * t) + size * (t - 0.49) + tilt * u - 0.053 * k * k * t
        positions.push(Math.cos(a) * forward - Math.sin(a) * u, y, Math.sin(a) * forward + Math.cos(a) * u)
        uv.push(((slot % 2) + 0.5 + 0.486 * k) * 0.5, (1 - Math.floor(slot * 0.5) + 0.011 + 0.978 * t) * 0.5)
        const shade = (0.19 + 0.64 * t) * (0.81 + 0.22 * Math.sin(3.21 * i) + 0.11 * height)
        color.push(shade * 0.865, shade, shade * 0.82)
        if (j > 0 && k > -1) {
          const n = positions.length / 3 - 1
          indices.push(n - 4, n - 3, n, n - 4, n, n - 1)
        }
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

// Each blade has a raised midrib, a folded pair of pinnae and a curved
// stem. The outer, older leaves hang down over the lip of the stone cuts.
export function fernCrown() {
  const pos: number[] = [],
    uv: number[] = [],
    faces: number[] = [],
    colors: number[] = []
  for (let leaf = 0; leaf < 11; leaf++) {
    const sector = [0, 3, 1, 3, 2, 0, 3, 0, 1, 0, 3][leaf]
    const angle = leaf * 2.399
    const radius = 0.49 + 0.058 * leaf
    const length = 0.75 + 0.21 * Math.cos(leaf * 3.93)
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      const a = angle + 0.21 * t * Math.cos(leaf * 1.72)
      const reach = (0.026 + radius * (0.29 * t + 0.76 * t * t)) * length
      const lift = (1.74 * t - (0.844 + 0.115 * leaf) * t * t) * length
      const skew = 0.037 * Math.sin(t * 4.6 + leaf) * t
      const width = (0.128 + 0.069 * Math.sin(leaf * 3.6) ** 2) * length
      const ao = 0.32 + 0.72 * Math.sin(t * 1.87)
      for (const s of [-1, 0, 1]) {
        const spread = width * s
        const rise = lift + skew * s - 0.076 * Math.abs(s) * Math.sin(t * 2.62)
        pos.push(reach * Math.cos(a) - spread * Math.sin(a), rise, reach * Math.sin(a) + spread * Math.cos(a))
        uv.push(
          ((sector % 2) + 0.5 + 0.437 * s) * 0.5,
          (1 - Math.floor(sector * 0.5) + 0.01 + 0.98 * t) * 0.5
        )
        colors.push(0.83 * ao, ao, 0.84 * ao)
        if (i > 0 && s !== -1) {
          const n = pos.length / 3 - 1
          faces.push(n - 4, n - 3, n, n - 4, n, n - 1)
        }
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setIndex(faces)
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

export function waxyLeaves(map: T.Texture, time: { value: number }) {
  const mat = new T.MeshPhongMaterial({
    map,
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.362,
    alphaToCoverage: true,
    specular: 0x777e70,
    shininess: 27
  })
  mat.onBeforeCompile = (shader) => {
    leafShadows(shader)
    shader.uniforms.seconds = time
    shader.vertexShader =
      'uniform float seconds;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float t=fract(uv.y*2.);
        vec3 root=instanceMatrix[3].xyz;
        float gust=sin(dot(root.xz,vec2(.34,.22))-1.85*seconds+position.x*2.6);
        transformed.xyz+=t*t*vec3(.039,.023,.023)*gust;
      `
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `
        #include <normal_fragment_begin>
        normal=normalize(normal+mat3(viewMatrix)*vec3(0.,.39,0.));
        diffuseColor.rgb *= vec3(.91,.934,.979);
      `
    )
  }
  return mat
}

// The first ring joins the trunk. As the root spreads, follow the same
// terrain triangle as the grass. Apply the bend to the sun pass too.
export function rootBark(source: T.MeshPhongMaterial, soil: GrassMap) {
  const bark = source.clone()
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
  const prepare = source.onBeforeCompile.bind(source)
  function bend(shader: T.WebGLProgramParametersWithUniforms, lit: boolean) {
    shader.uniforms.groundGrid = { value: soil.grid }
    shader.uniforms.gridOrigin = { value: soil.origin }
    shader.vertexShader = groundGLSL + shader.vertexShader.replace(
      '#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 foot = (instanceMatrix * vec4(position,1.)).xyz;
      vec2 grid = (foot.xz-gridOrigin.xy)/gridOrigin.z;
      vec2 slope;
      float surface = groundAt(clamp(grid,vec2(0.),vec2(textureSize(groundGrid,0))-1.001),slope).x;
      float bend = smoothstep(.12,.55,uv.y);
      float scaleY = length(instanceMatrix[1].xyz);
      transformed.y += bend*clamp((surface-instanceMatrix[3].y)/scaleY,-2.,.78);
      ${lit ? `
        vec3 n = vNormal*mat3(viewMatrix);
        n.xz -= n.y*bend*slope;
        vNormal = mat3(viewMatrix)*normalize(n);
      ` : ''}
    `)
  }
  bark.onBeforeCompile = (shader, renderer) => {
    prepare(shader, renderer)
    bend(shader, true)
  }
  depth.onBeforeCompile = shader => bend(shader, false)
  return { bark, depth }
}

// Two woody shoulders blend into a low winding ridge and a buried tip.
export function buttress() {
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = []
  const sides = 6
  const path = [
    [0.276, 1.08, 0.146],
    [0.425, 0.48, 0.227],
    [0.64, 0.192, 0.211],
    [0.918, 0.063, 0.152],
    [1.32, 0.015, 0.081],
    [1.61, -0.216, 0.018]
  ]
  for (let i = 0; i < 6; i++) {
    const theta = i * 2.39996
    const l = 0.818 + 0.416 * Math.sin(i * 12.23) ** 2
    path.forEach(([reach, height, size], j) => {
      const angle = theta + 0.222 * Math.sin(reach * 3.61 + i)
      for (let m = 0; m <= sides; m++) {
        const t = (m * 2 * Math.PI) / sides
        const forward = reach * l + size * Math.sin(t) * (j < 2 ? 1 : 0.27)
        const side = size * Math.cos(t)
        position.push(
          Math.cos(angle) * forward - side * Math.sin(angle),
          height + size * Math.sin(t) * (j < 2 ? 0.53 : 1),
          Math.sin(angle) * forward + side * Math.cos(angle)
        )
        uv.push(m / sides, j * 0.18)
        if (j > 0 && m > 0) {
          const n = position.length / 3 - 1
          index.push(n - sides - 2, n - 1, n, n - sides - 2, n, n - sides - 1)
        }
      }
    })
  }
  const g = new T.BufferGeometry()
  g.setIndex(index)
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}
