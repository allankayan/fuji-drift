import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Props, V, windTime } from './geometry.ts'
import { Joinery, joineryMaterial } from './joinery.ts'
import { castShade } from './light.ts'
import { lookout, nearby, turnoutEdge } from './map.ts'

const floor = lookout.level
const up = new V(0, 1, 0)
const iron = 0x555351
const bolt = 0x948677

// Long grain follows each member, including the angled knee braces.
function timber(b: Joinery, a: T.Vector3, end: T.Vector3, width: number, light = 1, round = false) {
  const axis = end.clone().sub(a)
  const length = axis.length()
  const g = round
    ? new T.CylinderGeometry(width * 0.493, width * 0.51, length, 14)
    : new T.BoxGeometry(width, length, width)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width * (round ? 2 : 0.59), uv.getY(i) * length * 0.51)
  const mid = a.clone().lerp(end, 0.5)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, axis.normalize()))
  g.translate(mid.x, mid.y, mid.z)
  b.add(g, 'wood', 0xfff9f0, light)
}

function fence(b: Joinery, props: Props, x: number, z: number, count: number, interval: number) {
  const posts: T.Vector3[] = []
  for (let i = 0; i <= count; i++) {
    const u = x + interval * i,
      v = z + 0.034 * Math.sin(i * 2.71)
    const y = props.cover.terrain.elevation(u, v) - floor
    const top = 1.23 + 0.035 * Math.cos(i * 2.3)
    const foot = new V(u, y, v)
    posts.push(foot)
    props.contact(u, v, 0.53, 0.42)
    timber(b, foot.clone().addScaledVector(up, -0.32), foot.clone().addScaledVector(up, top), 0.245, 1.86, true)
    b.round(u, y + top, v, 0.121, 0.113, 0.013, 'stone', 0xf1d6b3, 1.6)
    for (const h of [0.46, 1.01]) {
      const pin = b.round(0, 0, 0, 0.026, 0.026, 0.265, 'plain', iron, 1, 8)
      pin.rotateX(Math.PI / 2).translate(u, y + h, v)
      if (i) {
        const a = posts[i - 1].clone().addScaledVector(up, h)
        const end = foot.clone().addScaledVector(up, h)
        timber(b, a, end, 0.156, 1.97, true)
      }
    }
  }
}

function roof(b: Joinery) {
  // Overlapping courses taper to the hips. Split them into individual
  // shingles to pick up small variations in thickness and reflected light.
  const eave = 2.62
  const peak = 4.57
  const pitch = 0.54
  for (let side = 0; side < 4; side++) {
    const yaw = (side * Math.PI) / 2
    const rotate = (p: T.Vector3) => p.applyAxisAngle(up, yaw)
    const at = (u: number, y: number, v: number) => rotate(new V(u, y, v))
    timber(b, at(-eave, 3.04, eave), at(eave, 3.04, eave), 0.15, 0.95)
    timber(b, at(0, peak, 0), at(eave, 3.16, eave), 0.105, 0.52)
    for (let i = -7; i <= 7; i++) {
      const u = i * 0.325,
        v = Math.max(0.07, Math.abs(u))
      timber(b, at(u, peak - pitch * v - 0.16, v), at(u, 2.99, eave - 0.02), 0.098, 0.95)
    }
    // A continuous dark soffit closes the joints between courses.
    b.box(0, 0, 0, 2 * eave, 0.084, eave, 'wood', 0xb29b85, 0.86, 1, (p) => {
      p.z += eave / 2
      p.x *= p.z / eave
      p.y += peak - pitch * p.z - 0.073
      rotate(p)
    })
    for (let row = 0; row < 10; row++) {
      const outer = eave * (1 - row / 10)
      const n = Math.ceil(outer * 5.2)
      const w = (2 * outer) / n
      for (let col = 0; col < n; col++) {
        const seed = Math.sin(17 * row + 39 * col + side)
        const light = 1.06 + 0.44 * seed
        b.box(0, 0, 0, w - 0.012, 0.051, 0.279, 'stone', 0xbabcc2, light, 1, (p) => {
          p.z = Math.max(0.001, p.z + outer - 0.13)
          p.x += (col + 0.5 - n / 2) * w
          p.x = T.MathUtils.clamp(p.x, -p.z, p.z)
          p.y += peak - pitch * p.z + 0.011 * seed + 0.075 * (p.z - outer)
          rotate(p)
        })
      }
    }
  }
  b.box(0, 4.58, 0, 0.45, 0.145, 0.45, 'plain', 0x343b42)
  b.round(0, 4.69, 0, 0.195, 0.137, 0.102, 'plain', iron)
  b.add(new T.SphereGeometry(0.159, 16, 10).translate(0, 4.76, 0), 'plain', 0x434748)
}

function pavilion(b: Joinery) {
  b.box(0, 0.018, 0, 4.34, 0.39, 4.34, 'stone', 0x837861)
  for (let i = -4; i <= 4; i++) {
    for (let j = -4; j <= 4; j++) {
      const seed = Math.cos(44 * i + 13 * j)
      b.box(
        i * 0.504,
        0.01,
        j * 0.504,
        0.485,
        0.49 + seed * 0.017,
        0.485,
        'stone',
        0xffeed9,
        1.95 + 0.74 * seed,
        2,
        (p) => {
          p.x *= 1 - 0.147 * p.y
          p.z *= 1 - 0.147 * p.y
          p.y -= 0.039 * Math.abs(p.x + p.z)
        }
      )
    }
  }

  for (const s of [-1, 1]) {
    const x = s * 1.68
    timber(b, new V(x, 2.9, -2.29), new V(x, 2.9, 2.29), 0.217, 1.18)
    timber(b, new V(-2.27, 2.9, x), new V(2.27, 2.9, x), 0.217, 1.18)
    for (const t of [-1, 1]) {
      const z = t * 1.68
      timber(b, new V(x, 0.25, z), new V(x, 3.1, z), 0.32, 2.13)
      b.box(x, 0.38, z, 0.355, 0.25, 0.355, 'plain', iron)
      for (const h of [0.31, 0.45])
        for (const side of [-0.093, 0.093]) {
          b.round(0, 0, 0, 0.021, 0.021, 0.38, 'plain', bolt, 1, 6)
            .rotateZ(Math.PI / 2)
            .translate(x, h, z + side)
          b.round(0, 0, 0, 0.021, 0.021, 0.38, 'plain', bolt, 1, 6)
            .rotateX(Math.PI / 2)
            .translate(x + side, h, z)
        }
      timber(b, new V(x, 2.16, z), new V(x - 0.72 * s, 2.87, z), 0.14, 1.16)
      timber(b, new V(x, 2.16, z), new V(x, 2.87, z - 0.72 * t), 0.14, 1.16)
    }
    // Split seats with exposed end grain and short cross rails.
    for (const z of [-0.79, 0.79]) {
      b.box(s * 1.35, 0.513, z, 0.446, 0.53, 0.26, 'wood', 0xf8e4cb)
      b.box(s * 1.35, 0.72, z, 0.61, 0.095, 0.23, 'wood')
    }
    for (const u of [-0.204, 0, 0.204]) {
      timber(b, new V(s * 1.35 + u, 0.85, -1.12), new V(s * 1.35 + u, 0.85, 1.12), 0.193, 2.29)
      for (const z of [-0.79, 0.79]) b.round(s * 1.35 + u, 0.948, z, 0.014, 0.014, 0.006, 'plain', iron)
    }
  }
  roof(b)
}

// A few loose sprays of susuki above the dense meadow. Curve the blades
// in space so the grass still reads when looking along the fence.
function silverGrass(props: Props) {
  const pos: number[] = [],
    rgb: number[] = [],
    indices: number[] = []
  const foot = new T.Color(0x475820),
    tip = new T.Color(0xb0b83c)
  const straw = new T.Color(0xd3be7a)
  const c = new T.Color()
  function blade(angle: number, height: number, plume: boolean) {
    const dx = Math.cos(angle),
      dz = Math.sin(angle)
    for (let j = 0; j <= 6; j++) {
      const t = j / 6,
        arch = plume ? 0.28 : 0.53
      const r = 0.13 + height * (0.05 + arch * t * t)
      const y = height * (plume ? t : t * (1.97 - 1.34 * t * t))
      const w = plume ? (j === 5 ? 0.011 : 0.002) : 0.014 * (1 - t * t)
      c.copy(foot)
        .lerp(tip, t)
        .multiplyScalar(0.48 + 0.52 * t)
      if (plume && j >= 4) c.copy(straw).multiplyScalar(j === 4 ? 0.36 : 0.87)
      const k = pos.length / 3
      for (const side of [-w, w]) {
        pos.push(dx * r + dz * side, y, dz * r - dx * side)
        rgb.push(c.r, c.g, c.b)
      }
      if (j) indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
    }
  }
  for (let i = 0; i < 22; i++) blade(i * 2.39, 0.58 + 0.37 * Math.sin(i * 4.3) ** 2, false)
  for (let i = 0; i < 3; i++) blade(i * 2.39, 0.83 + 0.38 * Math.cos(i * 2.1) ** 2, true)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.setIndex(indices)
  const m = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = windTime
    shader.vertexShader =
      'uniform float windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 base=instanceMatrix[3].xyz;
        float gust=sin(dot(base.xz,vec2(.34,.22))-1.85*windTime);
        transformed.x+=.094*gust*position.y*position.y;
        transformed.y*=1.-smoothstep(42.,65.,distance(cameraPosition,base));
      `
      )
  }
  const plants = new T.InstancedMesh(g, m, 96)
  const stem = new T.Object3D()
  for (let i = 0; i < plants.count; i++) {
    const x = 450 + 11.6 * (i / 96),
      z = 165.2 + 0.76 * Math.sin(i * 13.72)
    const size = (0.5 + 0.51 * Math.sin(i * 8.46) ** 2) * T.MathUtils.smoothstep(z, 163.86, 165.48)
    stem.position.set(x, props.cover.terrain.elevation(x, z) - 0.057, z)
    stem.scale.setScalar(size)
    stem.rotation.y = i * 2.45
    stem.updateMatrix()
    plants.setMatrixAt(i, stem.matrix)
    plants.setColorAt(i, c.setScalar(0.51 + 0.74 * Math.cos(x * 3.4) ** 2))
  }
  props.details.add(plants)
}

function rim(props: Props) {
  let seed = 891
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const elevation = (x: number, z: number) => props.cover.terrain.elevation(x, z)
  // Seed heads rise above the grass behind the rail. The flowers and
  // loose stones taper out towards the footpath in front.
  for (let i = 0; i < 640; i++) {
    const x = 444 + 18 * rand()
    const z = 163.94 + 3.6 * rand() + 0.22 * Math.sin(x * 3.1)
    const h = (0.57 + 0.61 * rand()) * T.MathUtils.smoothstep(z, 163.6, 166)
    if (i % 9 === 0) props.cover.add(x, z, 'plume', 1.14 * h)
    else if (i % 9 === 1) props.cover.add(x, z, 'daisy', 0.61 * h)
    else props.cover.add(x, z, i % 3 ? 'grass' : 'sedge', h)
  }
  for (let i = 0; i < 128; i++) {
    const x = 452 + 9 * rand()
    if (Math.cos(x * 3.35) > 0.42) continue
    const z = 164.18 + 0.51 * rand()
    props.cover.add(x, z, i % 8 ? 'sedge' : 'daisy', 0.28 + 0.32 * rand())
  }
  for (let i = 0; i < 25; i++) {
    const x = 450 + rand() * 11,
      z = 164.36 + rand() * 0.63
    const size = 0.31 + rand() * 0.51
    props.place('fern', x, elevation(x, z) + 0.2 * size, z, size * 0.96, size * 0.72, size, 0xd4e497, i)
    props.contact(x, z, size * 0.52, size * 0.42, 0, 0.61)
  }
  for (let i = 0; i < 780; i++) {
    const x = 451 + rand() * 11
    const z = 161 + rand() * 3.84
    const size = 0.017 + rand() ** 3 * 0.068 + (z > 164.26 ? rand() ** 8 * 0.33 : 0)
    props.place('pebble', x, elevation(x, z), z, size * 1.35, size * 0.67, size, i % 2 ? 0xaaa79c : 0xc2ac95, i)
    if (size > 0.11) props.contact(x, z, size * 1.14, size)
  }
  // Small patches of understory where the gravel meets the tree roots.
  for (const [cx, cz] of [
    [474, 159.5],
    [467.45, 167.7],
    [452.58, 167.6]
  ]) {
    props.contact(cx, cz, 2.4, 2.1)
    for (let i = 0; i < 62; i++) {
      const r = 0.5 + 2.25 * rand(),
        x = cx + r * Math.cos(i),
        z = cz + r * Math.sin(i)
      const size = 0.41 + rand() * 0.83
      if (i % 2) props.place('fern', x, elevation(x, z) + 0.23 * size, z, size * 1.31, size, size, 0xbbd687, i)
      else props.cover.add(x, z, i % 8 ? 'leaves' : 'buttercup', size * 0.84)
    }
  }
  for (let i = 0; i < 110; i++) {
    const x = 446 + rand() * 25
    if (x > 453 && x < 463) continue
    const z = 167.4 + rand() * 6.2
    const size = 1.5 + rand() * 2.9
    props.place('branch', x, elevation(x, z) + size * 0.29, z, size, size * 0.74, size, 0xc3d48f, i)
  }
  // Gravel thrown out of the bend collects in shallow, broken fans.
  // Leave the central approach to the rail open for foot traffic.
  for (let i = 0; i < 190; i++) {
    const cx = 440 + 40 * rand(), cz = 144 + 14 * rand()
    const edge = turnoutEdge(cx, cz)
    if (edge > 1 || nearby(cx, cz).d < 7) continue
    const verge = edge > -2.4 && (cx < 451 || cx > 466)
    for (let j = 0; j < 11; j++) {
      const x = cx + 1.65 * (rand() - rand()), z = cz + .77 * (rand() - rand())
      if (nearby(x, z).d < 6.55) continue
      const r = .028 + (.078 + (verge ? .087 : 0)) * rand() ** 3
      props.place('pebble', x, elevation(x,z), z, r*1.35, r*.73, r, j % 3 ? 0x91857b : 0xb9ad99, i+j)
      if (verge && j % 2) props.cover.add(x,z,j === 1 ? 'sedge' : 'grass',.17 + .31*rand())
    }
  }
}

export function buildLookout(props: Props) {
  rim(props)
  silverGrass(props)
  const b = new Joinery()
  const [x, z] = lookout.pavilion
  pavilion(b)
  for (const piece of b.pieces) piece.scale(1, 0.969, 0.82).translate(x, 0, z)
  props.cover.terrain.clear(x, z, 2.4, 2.4, 0, true)
  castShade(x, z, 4.7, 0.91)
  fence(b, props, 460.84, 164.78, 13, -2.49)
  fence(b, props, 462.33, 166.18, 11, 2.55)
  const structure = new T.Mesh(mergeGeometries(b.pieces), joineryMaterial())
  structure.position.y = floor
  structure.castShadow = structure.receiveShadow = true
  structure.layers.enable(1)
  props.details.add(structure)
}
