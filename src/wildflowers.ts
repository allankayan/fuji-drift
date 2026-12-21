import * as T from 'three'
import { leafShadows } from './light.ts'
import { brushVerge, fadePlants, type GrassMap } from './grass.ts'

// A loose fan of arching stems. Flatten the tips as the seed heads
// droop, and turn the rows of spikelets out to opposite sides.
function plumes() {
  const pos: number[] = [], colors: number[] = [], indices: number[] = [], normals: number[] = []
  const foot = new T.Color(0x454620), stalk = new T.Color(0x85843d)
  const grain = new T.Color(0xb48e4b), husk = new T.Color(0xe4c483)
  for (let i = 0; i < 7; i++) {
    const yaw = i * 2.4
    const u = Math.cos(yaw), v = Math.sin(yaw)
    const h = 1.03 + .21 * Math.sin(i * 3.84)
    const lean = .16 + .28 * Math.sin(i * 7.24) ** 2
    const r = .13 + .045 * i
    const start = pos.length / 3
    for (const [j, t] of [0, .35, .63, .78, .87, .94, 1].entries()) {
      const tip = Math.max(0, (t - .78) / .22)
      const d = r + lean * t * t + .123 * tip
      const y = h * (1.42 * t - .39 * t * t) - .148 * tip * tip - .073
      const width = j < 4 ? .004 : j === 6 ? .001 : .009
      for (const side of [-1, 1]) {
        pos.push(d * u + side * v * width, y, d * v - side * u * width)
        normals.push(.46 * u, 1, .46 * v)
        const c = j === 0 ? foot : j < 3 ? stalk : side > 0 ? husk : grain
        colors.push(c.r, c.g, c.b)
      }
      if (j === 0) continue
      const k = start + j * 2
      indices.push(k - 2, k, k - 1, k - 1, k, k + 1)
    }
    for (let j = 0; j < 6; j++) {
      const k = start + 6 + j
      const side = j % 2 ? 1 : -1
      // Short awns grow nearly parallel to the tassel. Alternate the
      // highlights along its length so the grains separate in sunlight.
      const reach = side * (.019 - .0016 * j)
      const spike = .06 + .013 * Math.sin(i * 3.78 + j)
      pos.push(pos[k * 3] + spike * u + reach * v, pos[k * 3 + 1] + .043 - .015 * j,
        pos[k * 3 + 2] + spike * v - reach * u)
      const c = j % 3 ? husk : grain
      colors.push(c.r, c.g, c.b)
      normals.push(.73 * u, 1, .73 * v)
      indices.push(k, k + 2, pos.length / 3 - 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  return g
}

// Thin triangular blades share a single instanced draw with field daisies.
function daisies() {
  const pos: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    normals: number[] = []
  const green = new T.Color(0x687225),
    base = new T.Color(0x32391a)
  const straw = new T.Color(0xc3ac6f),
    centre = new T.Color(0xffab0c)
  const white = new T.Color(0xfffbef), ivory = new T.Color(0xece2ce)
  const normal = new T.Vector3()
  function point(x: number, y: number, z: number, c: T.Color) {
    pos.push(x, y, z)
    normals.push(normal.x, normal.y, normal.z)
    colors.push(c.r, c.g, c.b)
    return pos.length / 3 - 1
  }
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4,
      u = Math.cos(a),
      v = Math.sin(a)
    const r = 0.13 + 0.33 * Math.sin(i * 3.23) ** 2
    const x = r * u,
      z = r * v,
      h = (i < 5 ? .68 : .43) + .31 * Math.cos(i * 13.24) ** 2
    const tx = x + 0.19 * u,
      tz = z + 0.19 * v
    normal.set(.56 * u, 1, .56 * v).normalize()
    indices.push(
      point(x - .009 * v, -.087, z + .009 * u, base),
      point(x + .009 * v, -.087, z - .009 * u, base),
      point(tx, h, tz, i % 3 ? green : straw)
    )
    if (i >= 5) continue
    // Rays around a slightly raised pollen disc, with each flower facing
    // out at its own angle. The tips fold back on the more mature blooms.
    const angle = .31 + .76 * Math.cos(7.43 * i) ** 2
    const up = Math.sin(angle), out = Math.cos(angle)
    const radius = .049 + .009 * Math.cos(3.43 * i)
    const petals = 8 + i
    normal.set(u * out, up, v * out)
    const hub = point(tx, h, tz, centre)
    function petal(theta: number, length: number, fold: number, color: T.Color) {
      const s = Math.sin(theta) * length, c = Math.cos(theta) * length
      return point(tx + s * v - c * u * up + normal.x * fold, h + c * out + normal.y * fold,
        tz - s * u - c * v * up + normal.z * fold, color)
    }
    for (let j = 0; j < petals; j++) {
      const phase = Math.PI * 2 / petals
      const r = radius * (1 + .11 * Math.sin(4.34 * j + a))
      const bend = .009 * Math.cos(2.4 * j) - .003 * i
      indices.push(hub, petal(phase * (j - .46), r, bend, ivory), petal(phase * (j + .46), r, bend, white))
    }
    const pollen = [0, 1, 2, 3].map(j => petal(j * Math.PI / 2, radius * .36, .005, centre))
    indices.push(pollen[0], pollen[1], pollen[2], pollen[2], pollen[3], pollen[0])
  }
  const flower = new T.BufferGeometry()
  flower.setIndex(indices)
  flower.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  flower.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  flower.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  return flower
}

export function vergeFlowers(time: { value: number }, terrain: GrassMap) {
  const flower = daisies(), plume = plumes()
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, alphaToCoverage: true })
  mat.onBeforeCompile = shader => {
    leafShadows(shader)
    shader.uniforms.windTime = time
    shader.vertexShader =
      'uniform float windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       vec3 root = instanceMatrix[3].xyz;
       float dist = distance(cameraPosition, root);
       if (dist >= 42.) { gl_Position=vec4(2.,2.,2.,1.); return; }
       float height = max(0.,position.y);
       float gust = sin(dot(root.xz,vec2(.34,.22))-1.85*windTime);
       vec2 wind = vec2(.86,.5)*height*height*(.135*gust+.039*sin(3.2*windTime+position.z*7.));
       mat2 axes = mat2(instanceMatrix[0].xz,instanceMatrix[2].xz);
       transformed.xz += wind * axes;
       if (dist < 20.) {
         vec3 push = brush(root,height*instanceMatrix[1].y);
         transformed.xz += (push.xz*axes)/dot(axes[0],axes[0]);
         transformed.y += push.y/instanceMatrix[1].y;
       }
       setPlantFade(root.xz,dist/42.,1.);`
      )
    brushVerge(shader)
    fadePlants(shader)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
        normal = normalize(vNormal + mat3(viewMatrix)*vec3(0.,.86,0.));`
    )
  }

  return (roots: number[], spans: number[], slots: string[], grass: boolean) => {
    const selected = []
    for (let i = 0; i < roots.length; i += 4) {
      const kind = slots[spans[i + 3]]
      if (grass ? kind !== 'plume' : kind !== 'daisy' && kind !== 'buttercup') continue
      const x = roots[i],
        z = roots[i + 2]
      // Leave the forest floor to shade-loving ferns.
      if (x < 460 && z < 545 && !(x > 442 && z > 163 && z < 169)) continue
      selected.push(i)
    }
    if (!selected.length) return
    const mesh = new T.InstancedMesh(grass ? plume : flower, mat, selected.length)
    const stem = new T.Object3D()
    const tint = new T.Color()
    selected.forEach((i, j) => {
      const x = roots[i],
        z = roots[i + 2]
      const h = Math.min(grass ? 1.54 : 1.21, roots[i + 3] * (0.98 + 0.29 * Math.sin(x * 14.23)))
      stem.position.set(x, roots[i + 1], z)
      stem.rotation.y = x * 3.34 + z
      const width = .91 + .21 * Math.sin(z * 17.36)
      stem.scale.set(width, h, width)
      stem.updateMatrix()
      // Shear the clump along the local grade to keep the outer stems
      // planted on steep verges. The vertical axis stays upright.
      const sx = terrain.elevation(x + .5, z) - terrain.elevation(x - .5, z)
      const sz = terrain.elevation(x, z + .5) - terrain.elevation(x, z - .5)
      const m = stem.matrix.elements
      m[1] = sx * m[0] + sz * m[2]
      m[9] = sx * m[8] + sz * m[10]
      mesh.setMatrixAt(j, stem.matrix)
      mesh.setColorAt(j, tint.setHex(slots[spans[i + 3]] === 'buttercup' ? 0xffcd39 : 0xffffff))
    })
    mesh.receiveShadow = true
    return mesh
  }
}
