import * as T from 'three'
import { leafShadows } from './light.ts'

// Silhouettes against the road need actual stems and seed heads. Thin
// triangular blades share a single instanced draw with small field daisies.
export function vergeFlowers(time: { value: number }) {
  const pos: number[] = [],
    colors: number[] = []
  const green = new T.Color(0x687225),
    base = new T.Color(0x32391a)
  const straw = new T.Color(0xddbb77),
    centre = new T.Color(0xfaa51e)
  const white = new T.Color(0xfff8e6)
  function point(x: number, y: number, z: number, c: T.Color) {
    pos.push(x, y, z)
    colors.push(c.r, c.g, c.b)
  }
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4,
      u = Math.cos(a),
      v = Math.sin(a)
    const r = 0.13 + 0.33 * Math.sin(i * 3.23) ** 2
    const x = r * u,
      z = r * v,
      h = 0.46 + 0.44 * Math.cos(i * 13.24) ** 2
    const tx = x + 0.19 * u,
      tz = z + 0.19 * v
    point(x - 0.014 * v, -0.15, z + 0.014 * u, base)
    point(x + 0.014 * v, -0.15, z - 0.014 * u, base)
    point(tx, h, tz, i % 3 ? green : straw)
    if (i > 7) continue
    // Face each disc outwards and slightly up.
    for (let j = 0; j < 6; j++) {
      point(tx, h, tz, centre)
      for (const k of [j, j + 1]) {
        const s = 0.047 * Math.sin((k * Math.PI) / 3),
          c = 0.048 * Math.cos((k * Math.PI) / 3)
        point(tx + s * v - c * u * 0.59, h + c * 0.81, tz - s * u - c * v * 0.59, white)
      }
    }
  }
  const flower = new T.BufferGeometry()
  flower.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  flower.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const normals = new Float32Array(pos.length)
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1
  flower.setAttribute('normal', new T.BufferAttribute(normals, 3))
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  mat.onBeforeCompile = shader => {
    leafShadows(shader)
    shader.uniforms.windTime = time
    shader.vertexShader =
      'uniform float windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       vec3 root = instanceMatrix[3].xyz;
       transformed.y *= 1. - smoothstep(30.,54.,distance(cameraPosition,root));
       transformed.x += .093 * transformed.y * sin(windTime*2.+dot(root.xz,vec2(.34,.22)));`
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
        normal = mat3(viewMatrix)*vec3(0.,1.,0.);`
    )
  }

  return (roots: number[], spans: number[], slots: string[]) => {
    const selected = []
    for (let i = 0; i < roots.length; i += 4) {
      const kind = slots[spans[i + 3]]
      if (kind !== 'daisy' && kind !== 'buttercup') continue
      const x = roots[i],
        z = roots[i + 2]
      // Leave the forest floor to shade-loving ferns.
      if (x < 460 && z < 545 && !(x > 442 && z > 163 && z < 169)) continue
      selected.push(i)
    }
    if (!selected.length) return
    const mesh = new T.InstancedMesh(flower, mat, selected.length)
    const stem = new T.Object3D()
    const tint = new T.Color()
    selected.forEach((i, j) => {
      const x = roots[i],
        z = roots[i + 2]
      const h = roots[i + 3] * (0.98 + 0.29 * Math.sin(x * 14.23))
      stem.position.set(x, roots[i + 1], z)
      stem.rotation.y = x * 3.34 + z
      stem.scale.set(1, h, 1)
      stem.updateMatrix()
      mesh.setMatrixAt(j, stem.matrix)
      mesh.setColorAt(j, tint.setHex(slots[spans[i + 3]] === 'buttercup' ? 0xffcd39 : 0xffffff))
    })
    mesh.receiveShadow = true
    return mesh
  }
}
