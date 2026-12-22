import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { crownForms, crownGeometry } from '../src/treeCrowns.ts'
import { branchClusters, cedarSections, TreeDetail } from '../src/treeDetail.ts'
import { coarseWood } from '../src/treeWood.ts'
import { installDetail } from '../src/landscapeShadow.ts'
import { coverage } from '../src/visibility.ts'

test('all close tree forms have depth, tapered wood and non-degenerate foliage', () => {
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  for (const form of new Set(Object.values(crownForms))) {
    const { branches: geometry, tips: detail } = crownGeometry(form)
    const { position, normal, growth, uv, color } = geometry.attributes
    for (const attr of [normal, growth, uv, color]) assert.equal(attr.count, position.count)
    const size = geometry.boundingBox!.getSize(a)
    assert.ok(Math.min(size.x, size.y, size.z) > .25, form)
    const primary = geometry.index!.array, extra = detail.index!.array
    assert.ok(primary.length && extra.length, form)
    const faces = [...primary, ...extra]
    const main = new Set(primary)
    assert.ok(extra.every(i => !main.has(i)), form)
    assert.equal(new Set(faces).size, position.count)
    assert.deepEqual(detail.attributes, geometry.attributes)
    let wood = 0, tips = 0
    for (let i = 0; i < position.count; i++) {
      if (growth.getX(i) === 0) wood++
      if (growth.getZ(i) > .8) tips++
      assert.ok(Math.abs(a.fromBufferAttribute(normal, i).length() - 1) < 1e-5, form)
      assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1)
    }
    assert.ok(wood > 0 && tips > 0, form)
    for (let i = 0; i < faces.length; i += 3) {
      a.fromBufferAttribute(position, faces[i])
      b.fromBufferAttribute(position, faces[i + 1])
      c.fromBufferAttribute(position, faces[i + 2])
      assert.ok(b.sub(a).cross(c.sub(a)).lengthSq() > 1e-14, form)
      assert.equal(growth.getX(faces[i]), growth.getX(faces[i + 1]))
      assert.equal(growth.getX(faces[i]), growth.getX(faces[i + 2]))
    }
    detail.dispose()
    geometry.dispose()
  }
})

test('every leaf and spray in the close templates starts on a wooden branch', () => {
  const tmp = new T.Vector3()
  for (const form of new Set(Object.values(crownForms))) {
    const { branches: geometry, tips: detail } = crownGeometry(form)
    const { position, uv, growth } = geometry.attributes
    const limbs: T.Line3[] = [], roots: T.Vector3[] = []
    let last = new T.Vector3()
    for (let i = 0; i < position.count; i++) {
      if (growth.getX(i) === 0) {
        // Recover the centre of each wood ring, omitting the duplicate
        // vertex at the UV seam. Each sequence starts at V = 0.
        const centre = new T.Vector3(), start = i
        while (uv.getX(i) < 1) centre.add(tmp.fromBufferAttribute(position, i++))
        centre.divideScalar(i - start)
        if (uv.getY(i) > 0) limbs.push(new T.Line3(last, centre))
        last = centre
      } else if (growth.getZ(i) === 0) {
        // Flutter is zero at the petiole or along the first folded row.
        const start = i
        while (i + 1 < position.count && growth.getX(i + 1) > 0 && growth.getZ(i + 1) === 0) i++
        roots.push(new T.Vector3().fromBufferAttribute(position, (start + i) / 2))
      }
    }
    assert.ok(roots.length > 0, form)
    for (const root of roots) {
      assert.ok(limbs.some(s => s.closestPointToPoint(root, true, tmp).distanceToSquared(root) < 1e-12), form)
    }
    detail.dispose()
    geometry.dispose()
  }
})

test('the forest shares repeatable crowns with a bounded triangle count', () => {
  const { branches: a, tips } = crownGeometry('cedar'), b = crownGeometry('cedar').branches
  assert.deepEqual(a.attributes.position.array, b.attributes.position.array)
  assert.deepEqual(a.attributes.color.array, b.attributes.color.array)
  assert.deepEqual(a.attributes.shelter.array, b.attributes.shelter.array)
  assert.ok(a.index!.count / 3 < 3000)
  assert.ok((a.index!.count + tips.index!.count) / 3 < 6000)
  const bough = crownGeometry('bough')
  assert.ok((bough.branches.index!.count + bough.tips.index!.count) / 3 < 400)
})

test('only the close layer carries the folded needles and lobed maple leaves', () => {
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), d = new T.Vector3()
  for (const form of ['cedar', 'bough', 'maple', 'shrub', 'sapling', 'shoot'] as const) {
    const { branches, tips } = crownGeometry(form)
    const { position, growth } = tips.attributes
    const conifer = form === 'cedar' || form === 'bough'
    const kind = conifer ? 6 : 5
    assert.ok(branches.index!.array.every(i => growth.getX(i) !== kind), form)
    const blades = tips.index!.array.filter(i => growth.getX(i) === kind)
    assert.ok(blades.length > 0, form)
    // Both sides of a needle share the central edge. The shoulders
    // must not lie in the same plane, even on the smallest shoot.
    if (conifer) for (let i = 0; i < blades.length; i += 6) {
      assert.equal(blades[i], blades[i + 3])
      assert.equal(blades[i + 2], blades[i + 4])
      a.fromBufferAttribute(position, blades[i])
      b.fromBufferAttribute(position, blades[i + 1]).sub(a)
      c.fromBufferAttribute(position, blades[i + 2]).sub(a)
      d.fromBufferAttribute(position, blades[i + 5]).sub(a)
      assert.ok(Math.abs(b.cross(c).dot(d)) > 1e-14)
    }
  }
})

test('the canopy bake stores an open direction and varying exposure without changing the wood', () => {
  const normal = new T.Vector3()
  for (const form of ['cedar', 'maple', 'blossom'] as const) {
    const { branches, tips } = crownGeometry(form)
    const { shelter, growth, position } = branches.attributes
    assert.equal(tips.attributes.shelter, shelter)
    assert.equal(shelter.array.byteLength, position.count * 4)
    let min = 1, max = 0, root = 0, end = 0, roots = 0, ends = 0
    for (let i = 0; i < position.count; i++) {
      normal.fromBufferAttribute(shelter, i)
      const exposure = shelter.getW(i)
      if (growth.getX(i) === 0) {
        assert.equal(normal.lengthSq() + exposure, 0)
        continue
      }
      assert.ok(Math.abs(normal.length() - 1) < .01)
      assert.ok(exposure >= 0 && exposure <= 1)
      min = Math.min(min, exposure)
      max = Math.max(max, exposure)
      if (growth.getZ(i) === 0) { root += exposure; roots++ }
      if (growth.getZ(i) >= 1) { end += exposure; ends++ }
    }
    assert.ok(max - min > .3, form)
    assert.ok(end / ends > root / roots, form)
  }
})

test('culling the tops of cedars keeps every triangle exactly once, with conservative bounds', () => {
  const point = new T.Vector3()
  function triangles(part: T.BufferGeometry) {
    const index = part.index!.array, names: string[] = []
    for (let i = 0; i < index.length; i += 3) names.push(index.subarray(i, i + 3).join(','))
    return names
  }
  for (const tree of Object.values(crownGeometry('cedar'))) {
    const sections = cedarSections(tree)
    assert.deepEqual(sections.flatMap(triangles).sort(), triangles(tree).sort())
    for (const section of sections) {
      assert.equal(section.attributes.position, tree.attributes.position)
      assert.equal(section.attributes.normal, tree.attributes.normal)
      for (const i of section.index!.array) {
        assert.ok(section.boundingBox!.containsPoint(point.fromBufferAttribute(tree.attributes.position, i)))
      }
    }
    assert.ok(sections[0].index!.count < tree.index!.count / 3)
    assert.ok(sections[1].boundingBox!.min.y > -.2 && sections[2].boundingBox!.min.y > 0)
  }
})

test('a moving camera selects individual branches and preserves the reflection and shadow proxies', () => {
  const trees = new TreeDetail()
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(60, 1, .1, 2000)
  const material = new T.MeshLambertMaterial({ alphaTest: .5 })
  // One branch lies behind the eye, one is past its reach. A wider branch
  // at the same distance should still be drawn. Include a second region.
  const stations = [[0, 6, 2], [0, -26, 2], [2, -26, 5], [-500, -9, 2]]
  for (const [x, z, width] of stations) {
    const proxy = new T.InstancedMesh(new T.BoxGeometry(), material, 1)
    proxy.castShadow = true
    proxy.layers.enable(1)
    proxy.setMatrixAt(0, new T.Matrix4().makeScale(width, width, width).setPosition(x, 0, z))
    proxy.setColorAt(0, new T.Color(.2, .4, .8))
    proxy.computeBoundingBox()
    trees.add('cedarBough', proxy)
    assert.ok(proxy.castShadow && proxy.visible && proxy.layers.isEnabled(1))
  }
  const map = new T.Texture()
  trees.attach(scene, { sprigs: map, branchArt: map, sugi: map, bark: map, pearLeaf: map }, { value: 0 })
  const [batch, branches] = scene.children as T.InstancedMesh[]
  assert.equal(scene.children.length, 2)
  for (const m of [batch, branches]) {
    assert.ok(m.instanceMatrix.count < stations.length)
    assert.ok(m.receiveShadow && !m.castShadow && !m.layers.isEnabled(1))
  }
  function view(x: number, yaw: number) {
    camera.position.x = x
    camera.rotation.y = yaw
    camera.updateMatrixWorld()
    trees.cull(camera)
    if (!batch.visible) return null
    assert.equal(batch.count, 1)
    const matrix = new T.Matrix4()
    batch.getMatrixAt(0, matrix)
    return new T.Vector3().setFromMatrixPosition(matrix).toArray()
  }
  assert.deepEqual(view(0, 0), [2, 0, -26])
  assert.equal(branches.count, 2)
  assert.deepEqual(view(0, Math.PI), [0, 0, 6])
  assert.equal(branches.count, 1)
  assert.equal(view(-240, 0), null)
  assert.ok(!branches.visible && !branches.count)
  assert.deepEqual(view(-500, 0), [-500, 0, -9])
  assert.deepEqual(view(0, 0), [2, 0, -26])
  const tint = new T.Color()
  batch.getColorAt(0, tint)
  assert.ok(Math.abs(tint.g - .4) < 1e-6)
})

test('branch batches draw near sockets first and keep their colours and tips through a turn', () => {
  const tree = new TreeDetail(), scene = new T.Scene()
  const camera = new T.PerspectiveCamera(60, 1, .1, 2000)
  const mat = new T.MeshLambertMaterial({ alphaTest: .5 })
  const source = new T.InstancedMesh(new T.BoxGeometry(), mat, 3)
  for (const [i, z] of [-32, -8, -16].entries()) {
    source.setMatrixAt(i, new T.Matrix4().makeScale(2, 2, 2).setPosition(0, 0, z))
    source.setColorAt(i, new T.Color(i, 0, 0))
  }
  tree.add('cedarBough', source)
  const map = new T.Texture()
  tree.attach(scene, { sprigs: map, branchArt: map, sugi: map, bark: map, pearLeaf: map }, { value: 0 })
  const [tips, branches] = scene.children as T.InstancedMesh[]
  assert.ok(branches.renderOrder < source.renderOrder)
  function sockets(mesh: T.InstancedMesh) {
    const matrix = new T.Matrix4(), colour = new T.Color()
    return Array.from({ length: mesh.count }, (_, i) => {
      mesh.getMatrixAt(i, matrix)
      mesh.getColorAt(i, colour)
      return [matrix.elements[14], colour.r]
    })
  }
  for (const reverse of [false, true, false]) {
    camera.position.z = reverse ? -40 : 0
    camera.rotation.y = reverse ? Math.PI : 0
    camera.updateMatrixWorld()
    tree.cull(camera)
    const order = [[-8, 1], [-16, 2], [-32, 0]]
    assert.deepEqual(sockets(branches), reverse ? order.reverse() : order)
    assert.deepEqual(sockets(tips), reverse ? [[-32, 0]] : [[-8, 1], [-16, 2]])
    assert.deepEqual(sockets(source), [[-32, 0], [-8, 1], [-16, 2]])
  }
})

test('a large cedar drops individual needles before its supporting sprays in both directions', () => {
  const tree = new TreeDetail(), scene = new T.Scene()
  const camera = new T.PerspectiveCamera(60, 1, .1, 2000)
  const source = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 1)
  source.setMatrixAt(0, new T.Matrix4().makeScale(12, 18, 12))
  source.setColorAt(0, new T.Color())
  tree.add('cedar', source)
  const map = new T.Texture()
  tree.attach(scene, { sprigs: map, branchArt: map, sugi: map, bark: map, pearLeaf: map }, { value: 0 })
  const draws = scene.children as T.InstancedMesh[]
  const needles = draws.filter(m => m.name.startsWith('Foliage'))
  const branches = draws.filter(m => m.name.startsWith('Branches'))
  for (const z of [16, 32, 34, 72, 140, 72, 34, 32, 16]) {
    camera.position.z = z
    camera.updateMatrixWorld()
    tree.cull(camera)
    assert.equal(needles.some(m => m.visible), z < 33)
    assert.equal(branches.some(m => m.visible), z < 140)
  }
})

test('shared trees keep one camera fade alongside the static shadow lookup', () => {
  const trees = new TreeDetail()
  const source = new T.MeshLambertMaterial({ alphaTest: .39 })
  const root = new T.Scene()
  const add = (kind: string, m: T.Material, reach = 0) => {
    const mesh = new T.InstancedMesh(new T.BoxGeometry(), m, 1)
    mesh.setColorAt(0, new T.Color())
    mesh.computeBoundingBox()
    mesh.receiveShadow = true
    assert.ok(trees.add(kind, mesh, reach))
    root.add(mesh)
    return mesh
  }
  const whole = add('cedar', source)
  const branch = add('cedarBough', source)
  const local = add('thicket', source, 257)
  const distant = add('branch', source)
  assert.equal(local.geometry.attributes.treeLod.getY(0), 257)
  assert.equal(distant.geometry.attributes.treeLod.getY(0), 0)
  assert.equal(branch.geometry.attributes.treeLod.getY(0), 0)
  const map = new T.Texture()
  trees.attach(root, { sprigs: map, branchArt: map, sugi: map, bark: map, pearLeaf: map }, { value: 0 })
  const lookup = new T.Texture()
  const depth = new T.DepthTexture(32, 32)
  installDetail(root, lookup, depth)
  const compile = (mesh: T.Mesh) => {
    const shader = { ...T.ShaderLib.lambert, uniforms: {} } as T.WebGLProgramParametersWithUniforms
    const material = mesh.material as T.Material
    material.onBeforeCompile(shader, {} as T.WebGLRenderer)
    assert.equal(shader.vertexShader.split('flat varying float treeFade;').length, 2)
    assert.equal(shader.fragmentShader.split('flat varying float treeFade;').length, 2)
    assert.equal(shader.uniforms.shadowTiles.value, lookup)
    assert.equal(shader.uniforms.treeCoverage, coverage)
    return shader
  }
  assert.equal(compile(whole).uniforms.reach, undefined)
  const far = compile(branch)
  const near = compile(root.getObjectByName('Foliage · bough') as T.Mesh)
  assert.match(far.vertexShader, /#define TREE_CROWN/)
  assert.match(compile(local).vertexShader, /rangeToTree\/treeLod.y/)
  assert.match(far.fragmentShader, /smoothstep\(alphaTest-edge,alphaTest\+edge/)
  const bough = root.getObjectByName('Branches · bough') as T.Mesh
  const middle = compile(bough)
  assert.deepEqual([near, middle, far].map(s => s.uniforms.treeLevel.value), [0, 1, 2])
  assert.notDeepEqual(whole.geometry.attributes.color.array, branch.geometry.attributes.color.array)
  const overlap = (mesh: T.Mesh) => mesh.geometry.attributes.treeLod.getX(0)
  assert.ok(overlap(whole) > overlap(branch))
  assert.equal(overlap(branch), overlap(bough))
  assert.match(far.vertexShader, /treeView \? 1.-branches : 0./)
  for (const shader of [near, middle, far, compile(local)]) {
    // The sample count can soften edges, but a new frame or a different
    // pixel must not re-roll the visibility of a whole branch.
    assert.match(shader.vertexShader, /leafRank = fract\(dot\(position,/)
    assert.match(shader.fragmentShader, /opacity \*= smoothstep\(treeFade/)
    assert.doesNotMatch(shader.fragmentShader, /gl_FragCoord|treeCoverage\.y/)
  }
  assert.match(near.vertexShader, /attribute vec3 growth/)
  assert.match(near.fragmentShader, /textureGrad\(pearLeaf/)
})

test('distant sprays keep depth around their socket and are fitted once per shared template', () => {
  const trees = new TreeDetail()
  const material = new T.MeshLambertMaterial()
  for (const shape of ['sakuraTip', 'sakuraFan', 'sunLeaves', 'shadeLeaves', 'cedarBough', 'cedarTip']) {
    const panel = new T.PlaneGeometry(1, 1, 3, 2).translate(.5, .5, 0)
    const faces = panel.index!.count
    for (let stand = 0; stand < 2; stand++) {
      const mesh = new T.InstancedMesh(panel, material, 1)
      assert.ok(trees.add(shape, mesh))
      const { position, uv, treeLod } = panel.attributes
      assert.equal(panel.index!.count, 2 * faces)
      assert.equal(position.count, uv.count)
      assert.equal(treeLod.count, position.count)
      const span = panel.boundingBox!.getSize(new T.Vector3())
      assert.ok(span.z > .2 && span.x > .8 && span.y > .5, shape)
      let roots = 0
      for (let i = 0; i < position.count; i++) {
        const point = new T.Vector3().fromBufferAttribute(position, i)
        assert.ok(panel.boundingBox!.containsPoint(point))
        if (!point.lengthSq()) roots++
      }
      assert.equal(roots, 2, shape)
    }
  }
})

test('the middle branches stay in place across camera cells, in both directions', () => {
  const tree = new TreeDetail()
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(54, 1.6, .1, 2000)
  const proxy = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 1)
  const matrix = new T.Matrix4().makeScale(5, 3.4, 5).setPosition(0, 0, 39)
  proxy.setMatrixAt(0, matrix)
  proxy.setColorAt(0, new T.Color())
  proxy.computeBoundingBox()
  tree.add('blossom', proxy)
  const map = new T.Texture()
  tree.attach(scene, { sprigs: map, branchArt: map, sugi: map, bark: map, pearLeaf: map }, { value: 0 })
  const [tips, branches] = scene.children as T.InstancedMesh[]
  const actual = new T.Matrix4()
  for (let frame = -500; frame <= 500; frame++) {
    const distance = 4 + Math.abs(frame) * .2
    camera.position.z = 39 + distance
    camera.updateMatrixWorld()
    tree.cull(camera)
    if (distance < 68) {
      assert.equal(branches.count, 1)
      branches.getMatrixAt(0, actual)
      assert.equal(actual.elements[14], 39)
    }
    if (distance > 76) assert.equal(branches.count, 0)
    if (distance < 30) assert.equal(tips.count, 1)
    if (distance > 34) assert.equal(tips.count, 0)
    assert.ok(!tips.visible || branches.visible)
  }
})

test('the last frame of each wood morph is identical to its cheaper index buffer', () => {
  for (const [sides, rings] of [[16, [0, 1, 2, 4, 5]], [8, [0, 3, 6]]] as const) {
    const fine = new T.CylinderGeometry(.1, .6, 1, sides, rings.at(-1), true)
    const coarse = coarseWood(fine, sides, [...rings])
    const target = fine.attributes.far_position, p = fine.attributes.position
    const to: number[] = []
    for (let i = 0; i < p.count; i++) {
      const row = Math.floor(i / (sides + 1)), side = i % (sides + 1)
      if (side % 2 === 0 && rings.some(r => r === row)) {
        assert.equal(target.getY(i), p.getY(i))
        assert.equal(target.getX(i), p.getX(i))
      }
      const uv = fine.attributes.far_uv
      const j = Math.round((1 - uv.getY(i)) * rings.at(-1)!) * (sides + 1) + Math.round(uv.getX(i) * sides)
      to.push(j)
      for (const attr of ['position', 'normal', 'uv']) {
        const a = fine.attributes['far_' + attr], b = coarse.attributes[attr]
        for (let k = 0; k < b.itemSize; k++) assert.equal(a.getComponent(i, k), b.getComponent(j, k))
      }
    }
    const remapped = Array.from(fine.index!.array, v => to[v]), surviving: number[] = []
    for (let i = 0; i < remapped.length; i += 3) {
      const triangle = remapped.slice(i, i + 3)
      if (new Set(triangle).size === 3) surviving.push(...triangle)
    }
    assert.equal(surviving.length, 3 * sides * (rings.length - 1))
    assert.deepEqual(surviving, Array.from(coarse.index!.array))
  }
})

test('rotated tree clusters enclose every supporting triangle and reduce empty space', () => {
  const point = new T.Vector3(), transform = new T.Matrix4()
  let tighter = 0
  for (const form of new Set(Object.values(crownForms))) {
    const { branches, tips } = crownGeometry(form)
    const clusters = branchClusters(branches, tips)
    assert.ok(clusters.length > 1 && clusters.length <= 8)
    for (const yaw of [.34, 1.17, 3.2]) {
      transform.makeRotationY(yaw).scale(new T.Vector3(5, 2, 3)).setPosition(250, 5, 340)
      const bounds = new T.Box3()
      for (const cluster of clusters) bounds.union(cluster.clone().applyMatrix4(transform))
      const old = branches.boundingBox!.clone().union(tips.boundingBox!).applyMatrix4(transform)
      assert.ok(old.containsBox(bounds))
      if (bounds.min.x > old.min.x + .01) tighter++
      for (const part of [branches, tips])
        for (const i of part.index!.array)
          assert.ok(bounds.containsPoint(point.fromBufferAttribute(part.attributes.position, i).applyMatrix4(transform)))
    }
  }
  assert.ok(tighter > 0)
})

test('camera cells keep visible sockets through the last part of the seeded fade', () => {
  const trees = new TreeDetail(), scene = new T.Scene()
  const camera = new T.PerspectiveCamera(60, 1, .1, 2000)
  const source = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 5)
  const stations = [-128, -32, 0, 32, 640]
  const width = 4, reach = 42 + width * 6.75
  for (const [i, x] of stations.entries()) {
    source.setMatrixAt(i, new T.Matrix4().makeScale(width, width, width).setPosition(x, 0, 0))
    source.setColorAt(i, new T.Color(i, 0, 0))
  }
  trees.add('cedarBough', source)
  const map = new T.Texture()
  trees.attach(scene, { sprigs: map, branchArt: map, sugi: map, bark: map, pearLeaf: map }, { value: 0 })
  const branches = scene.getObjectByName('Branches · bough') as T.InstancedMesh
  assert.ok(branches.instanceMatrix.count < source.count)
  const tint = new T.Color()
  for (const [id, x] of stations.entries()) {
    const phase = x * .7147 + width * .42
    const end = reach * (.91 + .09 * (phase - Math.floor(phase)))
    for (const dx of [-.01, .01]) {
      for (const dz of [-.05, .05]) {
        camera.position.set(x + dx, 0, end + dz)
        camera.updateMatrixWorld()
        trees.cull(camera)
        const ids = Array.from({ length: branches.count }, (_, i) => {
          branches.getColorAt(i, tint)
          return tint.r
        })
        assert.equal(ids.includes(id), dz < 0)
      }
    }
  }
})
