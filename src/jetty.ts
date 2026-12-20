import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { V, color, pick } from './geometry.ts'
import { piers } from './map.ts'
import { bed, cypress, gelcoat, grain, hemp, piles, roadReflection } from './materials.ts'

// A separate layer for the planar lake reflection. Do not feed the water
// or the environment cube back into themselves during the auxiliary draws.
export const reflectionLayer = 4
export const halfWidth = 1.94

function boards() {
  const mat = new T.MeshPhongMaterial({
    map: cypress,
    normalMap: grain,
    shininess: 31,
    specular: 0x786f62
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.weather = { value: bed }
    shader.uniforms.lakeSky = roadReflection
    shader.vertexShader =
      'varying vec3 plank; varying vec2 offsetUV;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      plank=(instanceMatrix*vec4(position,1.)).xyz;
      offsetUV=fract(instanceMatrix[3].xz*vec2(.871,.557));
      `
      )
    shader.fragmentShader =
      'varying vec3 plank; varying vec2 offsetUV; uniform sampler2D weather; uniform samplerCube lakeSky;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec2 st = vMapUv*vec2(1.87,.142)+offsetUV;
        vec3 timber = texture2D(map,st).rgb;
        float splash=texture2D(weather,plank.xz*vec2(.36,.19)).r;
        float wet=smoothstep(.35,.68,splash+.19*(.15-timber.r));
        float gap = smoothstep(.0,.062,min(vMapUv.y,1.-vMapUv.y));
        diffuseColor.rgb *= timber * (1.29-.62*wet)*(.16+.84*gap);
      `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec4 relief=texture2D(normalMap,st);
        vec2 slope=(relief.xy*2.-1.)*(1.-2.*mod(floor(st),2.));
        normal=normalize(tbn*vec3(slope*(1.17-.62*wet),1.));
        specularStrength *= (.33+.69*wet)*(1.-.56*relief.b);
      `
        )
        .replace(
          '#include <opaque_fragment>',
          `
        float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
        vec3 ray=transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition),normal),viewMatrix);
        vec3 reflection=textureCube(lakeSky,ray,2.).rgb;
        outgoingLight=mix(outgoingLight,reflection,.48*wet*(.12+.72*fresnel)*gap);
        #include <opaque_fragment>
      `
        )
  }
  return mat
}

const timber = boards()
const boardsGeometry = new RoundedBoxGeometry(2 * halfWidth, 0.194, 0.285, 1, 0.014)
const bolt = new T.CylinderGeometry(0.02, 0.022, 0.011, 7)
const stem = new T.CylinderGeometry(0.5, 0.53, 1, 16)
const pile = new T.CylinderGeometry(0.5, 0.533, 1, 19)
const wrap = new T.TorusGeometry(0.221, 0.031, 7, 24)
const length = new T.CylinderGeometry(0.5, 0.5, 1, 9)
const block = new T.BoxGeometry()
const hoop = new T.TorusGeometry(0.4, 0.1, 8, 26)
const tire = new T.TorusGeometry(0.379, 0.129, 11, 28)
const ball = new T.SphereGeometry(0.5, 16, 12)
const weathered = new T.MeshPhongMaterial({
  map: gelcoat,
  color: new T.Color(1.11, 1.14, 1.19),
  shininess: 19,
  specular: 0x393735
})
const floatPaint = new T.MeshPhongMaterial({ map: gelcoat, shininess: 27, specular: 0x544e41 })
floatPaint.onBeforeCompile = (shader) => {
  shader.uniforms.scars = { value: piles }
  shader.fragmentShader =
    'uniform sampler2D scars;\n' +
    shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
    #include <map_fragment>
    float chip=texture2D(scars,vMapUv*vec2(.73,.448)).g;
    diffuseColor.rgb *= (.81+.61*chip)*(1.-.86*smoothstep(.193,.275,chip));
  `
    )
}
const driftwood = new T.MeshPhongMaterial({
  map: piles,
  bumpMap: piles,
  bumpScale: 0.37,
  shininess: 16,
  specular: 0x382f24
})
const cord = new T.MeshLambertMaterial({ map: hemp, color: new T.Color(4.5, 5.2, 6.1) })
const ropeUV = length.attributes.uv
for (let i = 0; i < ropeUV.count; i++) {
  ropeUV.setXY(i, ropeUV.getY(i), 0.151 + ropeUV.getX(i) * 0.061)
}
for (const g of [hoop, wrap]) {
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.1, 0.151 + uv.getY(i) * 0.061)
}
const pileUV = pile.attributes.uv
for (let i = 0; i < pileUV.count; i++) pileUV.setY(i, pileUV.getY(i) * 3.1)

type Batch = { transforms: T.Matrix4[]; colors: T.Color[]; material: T.Material }

// Install the deck in double bays with pairs of galvanised nails, edge
// joists, spliced hemp lines and old road tyres against the piles.
export function jetties(scene: T.Scene) {
  for (const { x, z, end, boats } of piers) {
    const batches = new Map<T.BufferGeometry, Batch>()
    const transform = new T.Object3D()
    function add(
      g: T.BufferGeometry,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      tint: number | T.Color,
      rotation: number | T.Quaternion = 0
    ) {
      const material =
        g === boardsGeometry
          ? timber
          : g === pile
            ? driftwood
            : g === ball
              ? floatPaint
              : g === length || g === wrap || g === hoop
                ? cord
                : weathered
      if (!batches.has(g)) batches.set(g, { transforms: [], colors: [], material })
      const b = batches.get(g)!
      transform.position.set(x, y, z)
      transform.scale.set(w, h, d)
      if (typeof rotation === 'number') transform.rotation.set(0, rotation, 0)
      else transform.quaternion.copy(rotation)
      transform.updateMatrix()
      b.transforms.push(transform.matrix.clone())
      b.colors.push(typeof tint === 'number' ? color(tint) : tint)
    }
    function rod(a: T.Vector3, b: T.Vector3, thickness: number, tint: number) {
      const mid = a.clone().lerp(b, 0.5),
        v = b.clone().sub(a)
      add(
        thickness < 0.07 ? length : stem,
        mid.x,
        mid.y,
        mid.z,
        thickness,
        v.length(),
        thickness,
        tint,
        new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), v.normalize())
      )
    }
    const turn = (a: number, b: number, c: number) => new T.Quaternion().setFromEuler(new T.Euler(a, b, c))
    for (let i = 0; i < 5; i++) {
      const y = 0.32 + 0.179 * i
      add(boardsGeometry, x, y, z - 4.1 + 0.92 * i, 1.05, 1.42, 3.22, 0xe4cdb0)
      add(block, x, y - 0.227, z - 4.1 + 0.92 * i, 3.65, 0.459, 0.759, 0x41332b)
    }
    const count = Math.ceil((end - z) / 0.58)
    const pitch = (end - z) / (count * 2)
    for (let i = 0; i < count; i++) {
      const shade = pick([0xe5cec1, 0xfff1de, 0xf3e7d2])
      for (let j = 0; j < 2; j++) {
        const s = i * 2 + j
        const u = x + 0.024 * Math.cos(21 * s)
        const y = 1.07 + 0.006 * Math.sin(74 * s)
        const v = z + pitch * (s + 0.5)
        add(
          boardsGeometry,
          u,
          y,
          v,
          1 + 0.009 * Math.sin(s * 5),
          1,
          (pitch - 0.012) / 0.285,
          color(shade, 1 + 0.17 * Math.sin(32 * s)),
          0.0016 * Math.cos(4 * s)
        )
        for (const side of [-1, 1])
          for (const d of [-0.069, 0.069]) add(bolt, x + side * 1.52, y + 0.1, v + d, 1, 1, 1, 0x423e38)
      }
    }
    for (let j = 0; j < 29; j++) {
      add(boardsGeometry, x + 3.82, 1.06, end + (j + 0.5) * 0.136, 3, 1, 0.45, 0xf7ecdc)
    }
    for (const side of [-1, 1]) {
      const a = x + side * 1.74
      add(block, x + side * 1.52, 0.826, (z + end) * 0.5, 0.19, 0.32, end - z, 0x402e23)
      for (let i = 0; z + 8 * i < end; i++) {
        const v = z + 8 * i
        const h = 1.98 + 0.15 * Math.cos(i * 44 + x + side)
        add(pile, a, h - 2.27, v, 0.41, 4.54, 0.41, 0xe4cfae, i * 1.849 + z)
        add(pile, a, h + 0.007, v, 0.401, 0.043, 0.401, 0xf5ebcc)
        for (let j = 0; j < 4; j++)
          add(wrap, a, 1.332 + j * 0.055, v, 1, 1, 1, 0xbca07b, turn(1.57, 0.013 * Math.sin(i + j), i))
        if (i % 2 === 1) {
          const y = 0.83 + 0.096 * Math.cos(i)
          const b = a + side * 0.37
          add(tire, b, y, v, 0.84, 0.84, 1.18, 0x222121, turn(0, Math.PI * 0.5, 0.204 * side))
          for (const d of [-0.15, 0.15])
            rod(new V(b, y + 0.319, v + d), new V(a, 1.453, v + d), 0.037, 0xb7a382)
        }
        if (v + 8 <= end && !boats.some((o) => o.side === side && Math.abs(o.z - v - 4) < 9.2)) {
          let last = new V(a, 1.69, v)
          for (let k = 1; k <= 12; k++) {
            const b = new V(a, 1.69 - 0.397 * Math.sin((Math.PI * k) / 12), v + (k * 8) / 12)
            rod(last, b, 0.052, 0xb29872)
            last = b
          }
        }
        const u = a - side * 0.092
        add(block, u, 1.213, v + 2.42, 0.206, 0.079, 0.47, 0x534940)
        for (const d of [-0.108, 0.108]) add(stem, u, 1.289, v + 2.42 + d, 0.088, 0.192, 0.088, 0x514b44)
        rod(new V(u, 1.374, v + 2.12), new V(u, 1.374, v + 2.72), 0.077, 0x443b34)
        if (Math.cos(i * 1.74 + side * 2.39 + z) > 0.79 || (i === 5 && side === 1)) {
          const c = a - side * 0.45
          add(ball, c, 1.469, v + 0.845, 0.617, 0.594, 0.61, i % 3 ? 0xdf772b : 0xb14b1c)
          add(stem, c, 1.711, v + 0.845, 0.14, 0.158, 0.14, 0x29251e)
          for (let j = 0; j < 5; j++)
            add(
              hoop,
              c + 0.057 * Math.cos(7 * j),
              1.207 + j * 0.046,
              v + 1.67,
              0.91,
              0.69,
              0.247,
              0xc1aa88,
              turn(1.568, j * 0.007, j * 0.053)
            )
        }
      }
    }
    for (const d of [-1.76, 3.9, 9.3]) add(pile, x + d, 0.07, end + 3.79, 0.511, 4.16, 0.511, 0xefdfca)
    for (const [g, b] of batches) {
      const mesh = new T.InstancedMesh(g, b.material, b.transforms.length)
      b.transforms.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, b.colors[i])
      })
      mesh.layers.enable(reflectionLayer)
      mesh.receiveShadow = true
      mesh.castShadow = g !== bolt
      scene.add(mesh)
    }
  }
}
