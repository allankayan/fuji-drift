import * as T from 'three'

// Shared by the runtime and the offline azimuth atlas baker.
export const varieties = [
  { tilt: .13, phase: 0 },
  { tilt: -.54, phase: 1.73 }
]
export const fieldViews = 12
export const fieldWidth = .64
export const fieldHeight = 1.08

// The three index buffers share the same plant. Thin out the petals first,
// then substitute a curved photographic head once the petals are subpixel.
export function sunflower(tilt: number, phase: number) {
  const pos: number[] = [], uv: number[] = [], tissue: number[] = []
  const close: number[] = [], middle: number[] = [], distant: number[] = []
  const sin = Math.sin, cos = Math.cos, tau = Math.PI * 2
  // tissue.x identifies green stem/bracts, leaf, seeds or petal.
  function vertex(x: number, y: number, z: number, u: number, v: number,
                  part: number, occlusion: number, flutter = 0) {
    pos.push(x, y, z)
    uv.push(u, v)
    tissue.push(part, occlusion, flutter)
    return pos.length / 3 - 1
  }
  function quad(out: number[], a: number, b: number, c: number, d: number) {
    out.push(a, b, c, c, b, d)
  }
  const bend = (y: number) => .082 * ((y + .54) / .88) ** 6
  for (let j = 0; j <= 6; j++) {
    const y = -.54 + .88 * j / 6, radius = .0105 - .00068 * j
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6
      vertex(radius * sin(a), y, bend(y) + radius * cos(a), .749 + .012 * sin(a), .16 + j * .09, 0, .61 + .052 * j)
    }
  }
  function stem(out: number[], rows: number[], stride: number) {
    for (let j = 1; j < rows.length; j++) {
      for (let i = 0; i < 6; i += stride) {
        const a = 6 * rows[j - 1], b = 6 * rows[j], k = (i + stride) % 6
        quad(out, a + i, a + k, b + i, b + k)
      }
    }
  }
  stem(close, [0, 1, 2, 3, 4, 5, 6], 1)
  stem(middle, [0, 3, 4, 5, 6], 2)
  stem(distant, [0, 4, 6], 2)

  for (let j = 0; j < 11; j++) {
    const base = pos.length / 3
    const y = -.334 + j * .057, angle = j * 2.4 + phase
    const reach = (.273 - .009 * j + .037 * sin(j * 3.5 + phase)) * Math.min(1, .61 + j * .17)
    const lift = .52 + .019 * j + .18 * cos(j * 1.7 + phase)
    for (const t of [0, .33, .69, 1]) {
      for (const across of [-.5, 0, .5]) {
        const x = across * reach * .87, z = (t - .05) * reach
        const rise = t * (lift - .94 * t) - .39 * Math.abs(across) + .13 * across * sin(t * 8 + j)
        vertex(x * cos(angle) + z * sin(angle), y + rise * reach, bend(y) + z * cos(angle) - x * sin(angle),
          .75 + .5 * across, t, 1, .52 + .027 * j + .23 * t, t * (.8 + across * .36))
      }
    }
    for (let i = base; i < base + 9; i += 3) {
      for (let k = i; k <= i + 1; k++) quad(close, k, k + 1, k + 3, k + 4)
    }
    for (const k of [base, base + 1]) {
      quad(middle, k, k + 1, k + 3, k + 4)
      quad(middle, k + 3, k + 4, k + 9, k + 10)
    }
    quad(distant, base, base + 2, base + 3, base + 5)
    quad(distant, base + 3, base + 5, base + 9, base + 11)
  }

  // Local +Z points out of the flower. The green involucre wraps around
  // the neck, so the seed face is never duplicated on the reverse side.
  function head(x: number, y: number, z: number, u: number, v: number,
                part: number, ao: number, flutter = 0) {
    return vertex(x, .34 + y * cos(tilt) + z * sin(tilt), .106 - y * sin(tilt) + z * cos(tilt),
      u, v, part, ao, flutter)
  }
  const hub = head(0, 0, .018, .25, .5, 2, 1)
  const back = head(0, 0, -.039, .75, .27, 0, .68)
  const rings = pos.length / 3
  for (let i = 0; i < 16; i++) {
    const a = tau * i / 16, x = cos(a), y = sin(a)
    head(.036 * x, .036 * y, .012, .25 + .087 * x, .5 + .174 * y, 2, 1)
    head(.052 * x, .052 * y, 0, .25 + .127 * x, .5 + .254 * y, 2, .92)
    head(.052 * x, .052 * y, -.001, .75 + .16 * x, .5 + .32 * y, 0, .85)
    head(.043 * x, .043 * y, -.024, .75 + .09 * x, .5 + .18 * y, 0, .86)
    const length = .061 + .009 * sin(8.7 * i + phase)
    head(length * x, length * y, -.012 + .008 * sin(i * 5), .751, .89, 0, 1)
  }
  for (let i = 0; i < 16; i++) {
    const a = rings + i * 5, b = rings + ((i + 1) % 16) * 5
    close.push(hub, a, b, back, b + 3, a + 3, a + 3, b + 3, a + 4)
    quad(close, a, a + 1, b, b + 1)
    quad(close, a + 2, a + 3, b + 2, b + 3)
    middle.push(hub, a + 1, b + 1, back, b + 2, a + 2)
    if (i % 2 === 0) distant.push(back, rings + ((i + 2) % 16) * 5 + 2, a + 2)
  }

  // Two overlapping whorls. Sample along the fibres of golden ray florets
  // in the atlas. Taper and twist each blade independently of the texture.
  for (let i = 0; i < 34; i++) {
    const inner = i % 2, a = phase + tau * i / 34 + .04 * sin(i * 7.3)
    const length = .054 + .009 * sin(i * 1.8 + phase) - inner * .007
    const curl = .019 * sin(i * 5.2 + phase) + inner * .012
    const width = .014 + .003 * cos(i * 2.7)
    const first = pos.length / 3
    for (const t of [0, .43, .79, 1]) {
      for (const side of t === 1 ? [0] : [-1, 0, 1]) {
        const radial = .046 + length * t
        const across = width * side * (.68 + .36 * sin(t * Math.PI)) + .007 * t * sin(i * 4.2)
        const z = -.006 + .007 * inner + .007 * sin(t * Math.PI) + curl * t * t
          + side * (.004 * side + .006 * t * cos(i * 3.57))
        head(radial * cos(a) - across * sin(a), radial * sin(a) + across * cos(a), z,
          .272 + side * .019 + .006 * sin(i) + .009 * t, .213 - .14 * t, 3,
          .65 + .32 * t + .095 * inner, .32 * t)
      }
    }
    for (const k of [first, first + 1, first + 3, first + 4])
      quad(close, k, k + 3, k + 1, k + 4)
    close.push(first + 6, first + 9, first + 7, first + 7, first + 9, first + 8)
    quad(middle, first, first + 3, first + 2, first + 5)
    middle.push(first + 3, first + 9, first + 5)
  }

  const plateStart = distant.length
  for (let y = -2; y <= 2; y++) {
    for (let x = -2; x <= 2; x++) {
      const seed = x * x + y * y <= 1
      const k = head(x * .051, y * .051, x || y ? .002 : .018,
        .25 + x * .125, .5 + y * .25, seed ? 2 : 3, 1)
      if (x > -2 && y > -2) quad(distant, k - 6, k - 5, k - 1, k)
    }
  }
  // Compute shared normals from the finest mesh, plus the separate far disc.
  const detailed = new T.BufferGeometry()
  detailed.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  detailed.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  detailed.setAttribute('tissue', new T.Float32BufferAttribute(tissue, 3))
  detailed.setIndex([...close, ...distant.slice(plateStart)])
  detailed.computeVertexNormals()
  detailed.setIndex(close)
  function level(indices: number[]) {
    const geometry = new T.BufferGeometry()
    geometry.attributes = { ...detailed.attributes }
    geometry.setIndex(indices)
    return geometry
  }
  return { detailed, medium: level(middle), far: level(distant) }
}

// A field uses three compact instance lists and one static billboard batch.
// Only repack when the eye moves. Frustum culling still applies on rotation,
// Before the first cull, use the medium geometry for the static sun bake.
export function flowerLevels(parent: T.Object3D, plant: ReturnType<typeof sunflower>, material: T.Material,
                             matrices: T.Matrix4[], colors: T.Color[], reach: number) {
  const bounds = new T.Box3()
  const point = new T.Vector3()
  for (const matrix of matrices) bounds.expandByPoint(point.setFromMatrixPosition(matrix))
  const levels = [plant.detailed, plant.medium, plant.far].map(geometry => {
    const mesh = new T.InstancedMesh(geometry, material, matrices.length)
    mesh.setColorAt(0, colors[0])
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
    mesh.receiveShadow = mesh.castShadow = true
    mesh.boundingSphere = new T.Sphere()
    mesh.count = 0
    parent.add(mesh)
    return { mesh, box: new T.Box3() }
  })
  const caster = levels[1].mesh
  matrices.forEach((m, i) => caster.setMatrixAt(i, m))
  caster.count = matrices.length
  bounds.getBoundingSphere(caster.boundingSphere!)
  caster.boundingSphere!.radius += 3
  const last = new T.Vector3(Infinity, Infinity, Infinity)
  return (eye: T.Vector3) => {
    if (last.distanceToSquared(eye) < .25) return
    last.copy(eye)
    for (const { mesh, box } of levels) {
      mesh.visible = false
      mesh.count = 0
      box.makeEmpty()
    }
    // Leave half a unit of slack for the distance between list updates.
    if (bounds.distanceToPoint(eye) > reach + .5) return
    for (let i = 0; i < matrices.length; i++) {
      const matrix = matrices[i]
      const d2 = point.setFromMatrixPosition(matrix).distanceToSquared(eye)
      if (d2 > (reach + .5) ** 2) continue
      const { mesh, box } = levels[d2 < 14 ** 2 ? 0 : d2 < 32 ** 2 ? 1 : 2]
      mesh.setMatrixAt(mesh.count, matrix)
      mesh.setColorAt(mesh.count++, colors[i])
      box.expandByPoint(point)
    }
    for (const { mesh, box } of levels) {
      if (!mesh.count) continue
      mesh.visible = true
      box.getBoundingSphere(mesh.boundingSphere!)
      mesh.boundingSphere!.radius += 3
      for (const attr of [mesh.instanceMatrix, mesh.instanceColor!]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, mesh.count * attr.itemSize)
        attr.needsUpdate = true
      }
    }
  }
}
