import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Props, V, color, windTime } from './geometry.ts'
import { Joinery, joineryMaterial } from './joinery.ts'
import { mapleLobes } from './treeCrowns.ts'
import { castShade } from './light.ts'
import { fadePlants } from './grass.ts'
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
    tip = new T.Color(0xc3cf40)
  // Each flower stem bends over at the tip. Several fine side branches
  // open out from its last quarter, silver on top and straw below.
  const straw = new T.Color(0xccaa69)
  const silk = new T.Color(0xffedc4)
  const c = new T.Color()
  function blade(angle: number, height: number, plume: boolean) {
    const dx = Math.cos(angle), dz = Math.sin(angle)
    function point(r: number, y: number, side: number, shade: T.Color) {
      pos.push(dx * r + dz * side, y, dz * r - dx * side)
      rgb.push(shade.r, shade.g, shade.b)
      return pos.length / 3 - 1
    }
    const radius = (t: number) => 0.07 + 0.33 * t * t + Math.max(0, t - 0.75)
    const rise = (t: number) => height * (t - 2 * Math.max(0, t - 0.75) ** 2)
    for (let j = 0; j <= 8; j++) {
      const t = j / 8
      const r = plume ? radius(t) : 0.07 + height * 0.62 * t * t
      const y = plume ? rise(t) : height * t * (1.97 - 1.34 * t * t)
      const w = plume ? 0.004 : 0.016 * (1 - t * t)
      c.copy(foot).lerp(tip, t).multiplyScalar(0.35 + 0.76 * t)
      if (plume && j >= 6) c.copy(straw)
      const k = point(r, y, -w, c)
      point(r, y, w, c.multiplyScalar(0.63))
      if (j) indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
    }
    if (!plume) return
    for (let i = 0; i < 9; i++) {
      const t = 0.75 + i / 40
      const r = radius(t), y = rise(t)
      const reach = 0.27 - 0.012 * i
      const lift = 0.068 + 0.026 * Math.cos(i * 2.4) - 0.006 * i
      const side = 0.039 * Math.sin(i * 2.4)
      const base = point(r, y, 0, straw)
      const mid = point(r + reach * 0.48, y + lift, side, silk)
      const low = point(r + reach * 0.48, y + lift - 0.009, side + 0.006, straw)
      const end = point(r + reach, y + 1.6 * lift - 0.034, side * 1.6, silk)
      indices.push(base, mid, low, low, mid, end)
    }
  }
  for (let i = 0; i < 24; i++) blade(i * 2.39, 0.63 + 0.41 * Math.sin(i * 4.3) ** 2, false)
  for (let i = 0; i < 3; i++) blade(i * 0.92 - 0.91, 1.08 + 0.36 * Math.cos(i * 2.1) ** 2, true)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.setIndex(indices)
  const m = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, alphaToCoverage: true })
  m.onBeforeCompile = (shader) => {
    fadePlants(shader)
    shader.uniforms.windTime = windTime
    shader.vertexShader =
      'uniform float windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 base=instanceMatrix[3].xyz;
        float gust=sin(dot(base.xz,vec2(.34,.22))-1.85*windTime);
        vec2 breeze=vec2(.86,.5)*(.095*gust+.024*sin(3.2*windTime+position.z*7.));
        mat2 axes=mat2(instanceMatrix[0].xz,instanceMatrix[2].xz);
        transformed.xz+=(breeze*axes)*position.y*position.y;
        setPlantFade(base.xz,distance(cameraPosition,base)/65.,1.);
      `
      )
  }
  // Keep the river mouth and piers visible between the two tall stands.
  // Vary height independently of width to keep the longest stems fine.
  const stands = [
    [448.2, 166.1, 1.2, 1.32, 12],
    [453.9, 165.64, 0.86, 1.37, 9],
    [455.7, 165.4, 1.52, 0.65, 8],
    [458.6, 165.5, 0.82, 0.94, 8],
    [460.1, 165.78, 1.08, 1.61, 13],
    [462.1, 166.8, 0.67, 1.18, 7],
    [468.4, 166.6, 1.16, 1.34, 11]
  ]
  const count = stands.reduce((n, stand) => n + stand[4], 0)
  const plants = new T.InstancedMesh(g, m, count)
  const stem = new T.Object3D()
  let i = 0
  for (const [cx, cz, spread, height, amount] of stands) {
    for (let j = 0; j < amount; j++, i++) {
      const radius = Math.sqrt(j / amount)
      const x = cx + spread * radius * Math.cos(i * 2.4)
      const z = cz + 0.55 * radius * Math.sin(i * 2.4)
      const h = height * (1 - 0.34 * radius * radius + 0.11 * Math.sin(13.71 * i))
      const w = 0.95 + 0.21 * Math.cos(3.83 * i)
      stem.position.set(x, props.cover.terrain.elevation(x, z) - 0.046, z)
      stem.scale.set(w, h, w)
      stem.rotation.y = (cx > 457 ? 2.84 : -0.22) + 0.85 * Math.sin(2.42 * i)
      stem.updateMatrix()
      plants.setMatrixAt(i, stem.matrix)
      plants.setColorAt(i, c.setScalar(0.67 + 0.69 * Math.cos(x * 3.4) ** 2))
    }
  }
  props.details.add(plants)
}

// Open tiers of new leaves against the darker trees down the slope.
function youngMaples(props: Props) {
  for (const [x, z, h, phase] of [
    [462.7, 167.3, 5.3, 2.92],
    [453.2, 166.7, 4.38, 0.4],
    [449.4, 166.2, 2.9, 1.65],
    [469.3, 164.5, 3.8, 2.1]
  ]) {
    const y = props.cover.terrain.elevation(x, z)
    const lean = 0.14 * Math.cos(phase)
    const axis = new T.Quaternion().setFromAxisAngle(new V(0, 0, 1), lean)
    props.place('saplingStem', x, y, z, h * 0.62, h, h * 0.62, 0xc3b194, axis)
    for (let i = 0; i < 17; i++) {
      const t = i / 16
      const angle = phase + 2.4 * i
      const reach = h * (0.43 - 0.19 * t + 0.043 * Math.sin(i * 3.9))
      const turn = new T.Quaternion().setFromEuler(new T.Euler(
        1.07 * Math.sin(4.31 * i), -angle, 0.34 * t - 0.04, 'YXZ'
      ))
      const tint = color(0xffdf7c, 1.6 + 4.1 * t)
      const offset = new V(0, h * (0.32 + 0.49 * t), 0).applyQuaternion(axis)
      props.place(i % 4 ? 'sunLeaves' : 'shadeLeaves', x + offset.x, y + offset.y, z,
        reach, reach * 0.48, reach, tint, turn)
    }
  }
}

// Use the same leaf outline as the maple tips. The curled edges sit
// just above the gravel, mostly where the wind traps leaves by the rail.
function fallenLeaves(props: Props, rand: () => number) {
  const pos = [0, 0, 0], indices: number[] = []
  for (const [i, [x, z]] of mapleLobes.entries()) {
    pos.push(x / 240, 0.000004 * (x * x + z * z), z / 240)
    indices.push(0, 1 + (i + 1) % mapleLobes.length, i + 1)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const leaves = new T.InstancedMesh(g, new T.MeshLambertMaterial({ side: T.DoubleSide }), 145)
  const leaf = new T.Object3D()
  const shades = [0x9d8232, 0x929636, 0xc3b646, 0x917239, 0xb5bc5c]
  for (let i = 0; i < leaves.count; i++) {
    const x = 450 + 17 * rand()
    const rim = x > 462.2 ? 161.73 : 164.12
    const z = rim - 4.8 * rand() ** 3
    leaf.position.set(x, props.cover.terrain.elevation(x, z) + 0.012, z)
    leaf.scale.setScalar(0.06 + 0.1 * rand())
    leaf.rotation.y = rand() * 2 * Math.PI
    leaf.updateMatrix()
    leaves.setMatrixAt(i, leaf.matrix)
    leaves.setColorAt(i, color(shades[i % shades.length]))
  }
  leaves.receiveShadow = true
  props.details.add(leaves)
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
    if (i % 9 === 0) props.cover.add(x, z, 'plume', 0.87 * h)
    else if (i % 9 === 1) props.cover.add(x, z, 'leaves', 0.61 * h)
    else props.cover.add(x, z, i % 3 ? 'grass' : 'sedge', h)
  }
  for (let i = 0; i < 128; i++) {
    const x = 452 + 9 * rand()
    if (Math.cos(x * 3.35) > 0.42) continue
    const z = 163.77 + 0.76 * rand()
    const height = 0.19 + 0.31 * rand()
    if (i % 5 === 0) props.cover.add(x, z, x < 456.6 || x > 459 ? 'daisy' : 'buttercup', height + 0.12)
    else props.cover.add(x, z, i % 3 ? 'sedge' : 'leaves', height)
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
  understory(props, rand)
  fallenLeaves(props, rand)
}

function understory(props: Props, rand: () => number) {
  const elevation = (x: number, z: number) => props.cover.terrain.elevation(x, z)
  // Ferns spread out of the shade at the maples and pavilion corners.
  for (const [cx, cz, height] of [
    [448.4, 164.5, 1.06], [451.8, 164.25, 1.18], [453.67, 164.27, 0.95],
    [456.8, 164.1, 0.45], [460.98, 164.16, 1.04], [461.85, 163.96, 1.18],
    [462.26, 161.85, 0.42], [467.24, 162.14, 1.22], [467.64, 164.3, 1.47]
  ]) {
    props.contact(cx, cz, height, height * 0.68, 0, 0.72)
    for (let i = 0; i < 5; i++) {
      const x = cx + height * (rand() - 0.5), z = cz - 0.41 * i / 5
      const size = height * (1 - 0.16 * i) * (0.84 + 0.3 * rand())
      props.place('swordFern', x, elevation(x, z) - 0.025, z, size, size, size, color(0xfffc97, 2.05), x * 4)
    }
  }
  // Low mounds of glossy leaves beneath the flowers and at the edge of the gravel.
  for (const [cx, cz] of [
    [449.4, 163.97], [451.4, 163.95], [453.2, 163.98], [454.79, 163.96],
    [455.4, 163.8], [456.36, 163.86], [457.72, 164.12], [460.42, 163.8],
    [461.73, 163.5], [462.95, 161.64], [466.91, 161.75]
  ]) {
    for (let i = 0; i < 4; i++) {
      const x = cx + 0.92 * (rand() - 0.5), z = cz - rand() * 0.3
      const h = 0.32 - 0.06 * i
      props.place('satsukiBuds', x, elevation(x, z) - 0.02, z, 1.91 * h, 0.83 * h, h, color(0xd6ff96, 1.37), i)
    }
  }
  // Flower colonies sit just in front of the bottom rail. Keep the gaps
  // between them low and ragged where boots wear the grass away.
  for (const [cx, cz, h, yellow] of [
    [449.7, 164.1, 0.56, true], [450.86, 164.1, 0.59, false],
    [453.13, 164.17, 0.69, true], [455.42, 164.13, 0.53, false],
    [456.31, 164.17, 0.76, false], [458.07, 164.11, 0.57, true],
    [459.7, 164.16, 0.65, false], [460.44, 164.21, 0.5, true],
    [467.42, 161.67, 0.64, false]
  ] as const) {
    props.contact(cx, cz, 0.67, 0.42, 0, 0.48)
    for (let i = 0; i < (yellow ? 4 : 2); i++) {
      const x = cx + (rand() - 0.5) * 0.73, z = cz + (rand() - 0.5) * 0.34
      const size = h * (0.6 + rand() * 0.62)
      props.place(yellow ? 'buttercup' : 'fleabane', x, elevation(x, z) + size * 0.44, z,
        size, size, size, yellow ? color(0xffdf73, 2.6) : color(0xfffadd, 1.55), i * 2.4)
    }
  }
}

export function buildLookout(props: Props) {
  rim(props)
  silverGrass(props)
  youngMaples(props)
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
