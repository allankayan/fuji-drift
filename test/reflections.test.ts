import { cullByBox, reflectionGeometry, reflectionView } from '../src/visibility.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { reflections, renderRoad } from '../src/reflections.ts'

test('moving reflections filter only refreshed faces and settle when parked', () => {
  let face = 0
  const drawn: number[] = []
  const filtered: number[][] = [], generated: number[] = []
  const texture = {}
  let attachments = 0, created = 0
  type Buffer = { level: number }
  let read: Buffer | null = null, draw: Buffer | null = null
  const gl = {
    READ_FRAMEBUFFER: 1, DRAW_FRAMEBUFFER: 2, TEXTURE_CUBE_MAP_POSITIVE_X: 10,
    COLOR_BUFFER_BIT: 16, LINEAR: 17,
    createFramebuffer() { created++; return { level: -1 } },
    getFramebufferAttachmentParameter: () => { attachments++; return texture },
    framebufferTexture2D(target: number, _: number, side: number, cube: unknown, mip: number) {
      assert.equal(target, gl.DRAW_FRAMEBUFFER)
      assert.equal(side, gl.TEXTURE_CUBE_MAP_POSITIVE_X + face)
      assert.equal(cube, texture)
      assert.ok(draw)
      draw.level = mip
    },
    blitFramebuffer(...args: number[]) {
      assert.ok(read && draw)
      const { level } = draw
      assert.equal(read.level, level - 1)
      const n = 256 >> level
      assert.deepEqual(args, [0, 0, n * 2, n * 2, 0, 0, n, n, gl.COLOR_BUFFER_BIT, gl.LINEAR])
      filtered.push([face, level])
    }
  }
  const renderer = {
    domElement: new EventTarget(),
    getContext: () => gl,
    state: {
      bindFramebuffer(target: number, buffer: Buffer | null) {
        if (target === gl.READ_FRAMEBUFFER) read = buffer
        else if (target === gl.DRAW_FRAMEBUFFER) draw = buffer
        else assert.fail('Unexpected framebuffer target')
      }
    },
    coordinateSystem: T.WebGLCoordinateSystem,
    shadowMap: { needsUpdate: true },
    xr: { enabled: false },
    getRenderTarget: () => null,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget(target: unknown, index: number) {
      face = index
      read = draw = target ? { level: 0 } : null
    },
    render() {
      drawn.push(face)
      if (probe.texture.mipmapsAutoUpdate) generated.push(face)
    }
  } as unknown as T.WebGLRenderer
  const probe = reflections(renderer, new T.Scene(), new T.Mesh())
  const car = new T.Group()
  function update(x: number) {
    car.position.x = x
    probe.update(car)
    assert.equal(renderer.shadowMap.needsUpdate, true)
    assert.equal(probe.texture.mipmapsAutoUpdate, true)
    // A cut rebuilds the entire cube once. During motion all eight
    // smaller levels of each refreshed face must be current this frame.
    const full = drawn.length === 6
    assert.deepEqual(generated.splice(0), full ? [5] : [])
    assert.deepEqual(filtered.splice(0), full ? [] :
      drawn.flatMap(side => Array.from({ length: 8 }, (_, i) => [side, i + 1])))
    return drawn.splice(0)
  }
  assert.deepEqual(update(0), [0, 1, 2, 3, 4, 5])
  assert.deepEqual(update(0), [])
  const sides = new Set<number>()
  for (let i = 1; i <= 5; i++) {
    const faces = update(i)
    assert.equal(faces.length, 2)
    assert.equal(faces[0], 2)
    sides.add(faces[1])
  }
  assert.deepEqual(sides, new Set([0, 1, 3, 4, 5]))
  for (let i = 0; i < 4; i++) assert.equal(update(5).length, 1)
  assert.deepEqual(update(5), [])
  assert.deepEqual(update(100), [0, 1, 2, 3, 4, 5])
  assert.equal(attachments, 1)
  assert.equal(created, 2)
  renderer.domElement.dispatchEvent(new Event('webglcontextrestored'))
  assert.deepEqual(update(100), [0, 1, 2, 3, 4, 5])
  assert.equal(update(101).length, 2)
  assert.equal(attachments, 2)
  assert.equal(created, 4)
})

test('road sections share the complete road buffers and cull independently for each view', () => {
  const scene = new T.Scene()
  // Long enough for two full sections and a short final section.
  const g = new T.PlaneGeometry(10, 270, 2, 270).rotateX(-Math.PI / 2)
  const source = new T.Mesh(g, new T.MeshLambertMaterial({ side: T.DoubleSide }))
  scene.add(source)
  renderRoad(scene, source, 3)
  const sections = (layer: number) => scene.children.filter(m => m.layers.isEnabled(layer)) as T.Mesh[]
  const main = sections(0), reflected = sections(1)
  assert.equal(main.length, 3)
  assert.equal(reflected.length, main.length)
  assert.equal(source.parent, null)
  assert.deepEqual(g.drawRange, { start: 0, count: Infinity })
  const index = g.index!
  const point = new T.Vector3()
  let cursor = 0
  for (const [i, part] of main.entries()) {
    const section = part.geometry
    assert.equal(section, reflected[i].geometry)
    assert.equal(part.material, source.material)
    assert.notEqual(reflected[i].material, source.material)
    assert.equal(section.index, index)
    for (const [name, attr] of Object.entries(g.attributes)) assert.equal(section.attributes[name], attr)
    assert.equal(section.drawRange.start, cursor)
    const end = cursor + section.drawRange.count
    for (; cursor < end; cursor++) {
      point.fromBufferAttribute(g.attributes.position, index.getX(cursor))
      assert.ok(section.boundingBox!.containsPoint(point))
    }
  }
  assert.equal(cursor, index.count)

  // Aim straight down over the first seam, then up into the sky.
  const eye = new T.Vector3(0, 2, -7)
  const camera = new T.PerspectiveCamera(90, 1, .35, 40)
  camera.position.copy(eye)
  function view(y: number) {
    camera.up.set(0, 0, -1)
    camera.lookAt(eye.x, y, eye.z)
    camera.updateMatrixWorld()
    return new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    )
  }
  const up = view(3), down = view(0)
  assert.ok(reflected.every(part => !part.intersectsFrustum(up)))
  assert.deepEqual(main.map(part => part.intersectsFrustum(down)), [true, true, false])
  const pick = new T.Raycaster(eye, new T.Vector3(0, -1, 0))
  assert.ok(Math.abs(pick.intersectObject(source)[0].distance - 2) < 1e-6)
})

test('reflection lists include cube corners and moving groups without changing scene parents', () => {
  const scene = new T.Scene()
  const group = new T.Group(), prop = new T.Mesh(), rail = new T.Mesh(), grass = new T.Mesh()
  prop.layers.enable(1)
  group.add(prop)
  group.visible = false
  rail.layers.enable(1)
  cullByBox(rail, new T.Box3(new T.Vector3(-115, 0, 115), new T.Vector3(-114, 3, 116)))
  scene.add(group, rail, grass)
  const select = reflectionView(scene, 1, 115)
  const eye = new T.Vector3()
  const view = select(eye)
  assert.ok(view.children.includes(rail))
  assert.ok(view.children.includes(group))
  assert.ok(!view.children.includes(grass))
  assert.equal(rail.parent, scene)
  group.visible = true
  scene.fog = new T.FogExp2()
  const jumped = select(eye.set(800, 4, -400))
  assert.deepEqual(jumped.children, [group])
  assert.equal(jumped.fog, scene.fog)
  assert.equal(group.parent, scene)
  assert.ok(select(eye.set(-1, 0, 1)).children.includes(rail))
  assert.deepEqual(scene.children, [group, rail, grass])
})

test('cube faces reuse conservative instance lists without changing the source or its live material', () => {
  const scene = new T.Scene()
  const geometry = new T.BoxGeometry()
  const material = new T.MeshLambertMaterial()
  const source = new T.InstancedMesh(geometry, material, 24)
  source.layers.enable(1)
  source.receiveShadow = true
  const transform = new T.Matrix4(), tint = new T.Color()
  // Include a seam, an instance that enters the face while reusing its
  // cache, and a stand crossing the far plane when the car moves.
  const positions = [[0, 0, -20], [20, 0, -20], [23, 0, -20], [0, 0, -117], [28, 0, 0]]
  for (let i = 0; i < source.count; i++) {
    const [x, y, z] = positions[i] ?? [0, 0, 80 + i]
    source.setMatrixAt(i, transform.makeTranslation(x, y, z))
    source.setColorAt(i, tint.setRGB(i, 0, 0))
  }
  source.computeBoundingBox()
  source.computeBoundingSphere()
  cullByBox(source, source.boundingBox!.expandByScalar(.24))
  scene.add(source)
  const select = reflectionView(scene, 1, 115)
  const camera = new T.PerspectiveCamera(90, 1, .35, 115)
  const frustum = new T.Frustum()
  function pick(face: number, x: number, z: number) {
    camera.position.set(x, 0, z)
    camera.rotation.y = face === 5 ? 0 : -Math.PI / 2
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(transform.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    return select(camera.position, face, frustum).children[0] as T.InstancedMesh
  }
  function ids(mesh: T.InstancedMesh) {
    return Array.from({ length: mesh.count }, (_, i) => {
      mesh.getColorAt(i, tint)
      mesh.getMatrixAt(i, transform)
      assert.equal(transform.elements[12], positions[tint.r][0])
      return tint.r
    })
  }
  const front = pick(5, 0, 0)
  assert.deepEqual(ids(front), [0, 1, 2, 3])
  assert.equal(front.material, material)
  assert.equal(front.geometry, geometry)
  assert.equal(front.receiveShadow, true)
  assert.equal(front.onBeforeRender, source.onBeforeRender)
  const version = front.instanceMatrix.version
  const right = pick(0, 0, 0)
  assert.deepEqual(ids(right), [1, 2, 4])
  assert.notEqual(right, front)
  assert.equal(pick(5, 3, -2), front)
  assert.equal(front.instanceMatrix.version, version)
  source.geometry = geometry.clone()
  assert.equal(pick(5, 2, 0).geometry, source.geometry)
  const simple = new T.PlaneGeometry()
  reflectionGeometry.set(source, simple)
  assert.equal(pick(5, 2, 0).geometry, simple)
  assert.notEqual(source.geometry, simple)
  assert.deepEqual(ids(pick(5, -12, 0)), [0, 3])
  assert.ok(front.instanceMatrix.version > version)
  source.visible = false
  assert.ok(!pick(5, 0, 0).visible)
  source.visible = true
  assert.equal(select(camera.position).children[0], source)
  assert.equal(source.parent, scene)
  assert.equal(source.count, 24)
})

test('cached faces keep far-plane entries across region boundaries and leave moving groups intact', () => {
  const scene = new T.Scene(), edge = new T.Mesh(), moving = new T.Mesh(), child = new T.Mesh()
  edge.layers.enable(1)
  child.layers.enable(1)
  moving.add(child)
  // The new camera cell starts at 64. A candidate at x=181 is outside
  // the old cell plus the 115-unit reach but inside a reused face.
  cullByBox(edge, new T.Box3(new T.Vector3(181, 0, 0), new T.Vector3(182, 1, 1)))
  cullByBox(moving, new T.Box3(new T.Vector3(-500, 0, 0), new T.Vector3(-499, 1, 1)))
  scene.add(edge, moving)
  const select = reflectionView(scene, 1, 115)
  const camera = new T.PerspectiveCamera(90, 1, .35, 115)
  camera.rotation.y = -Math.PI / 2
  for (const x of [63, 68]) {
    camera.position.x = x
    camera.updateMatrixWorld()
    const frustum = new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    )
    const view = select(camera.position, 0, frustum)
    assert.ok(view.children.includes(edge) && view.children.includes(moving))
    assert.equal(edge.intersectsFrustum(frustum), x === 68)
  }
})

test('leaving a probe region releases its face buffers and revisiting rebuilds the visible set', () => {
  const scene = new T.Scene()
  const source = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 16)
  source.layers.enable(1)
  for (let i = 0; i < source.count; i++) {
    source.setMatrixAt(i, new T.Matrix4().makeTranslation(i, 0, -20))
    source.setColorAt(i, new T.Color(0xffffff))
  }
  source.computeBoundingBox()
  cullByBox(source, source.boundingBox!)
  scene.add(source)
  const select = reflectionView(scene, 1, 115)
  const camera = new T.PerspectiveCamera(90, 1, .35, 115)
  const frustum = new T.Frustum().setFromProjectionMatrix(camera.projectionMatrix)
  const released: T.InstancedMesh[] = []
  const old = [2, 5].map(face => {
    const mesh = select(camera.position, face, frustum).children[0] as T.InstancedMesh
    mesh.addEventListener('dispose', () => released.push(mesh))
    return mesh
  })
  // Keep the proxies when the cell changes but both regions can see them.
  select(new T.Vector3(-1, 0, 0))
  assert.equal(released.length, 0)
  assert.equal(select(new T.Vector3(500, 0, 0)).children.length, 0)
  assert.deepEqual(released, old)
  for (const [i, face] of [2, 5].entries()) {
    const mesh = select(camera.position, face, frustum).children[0] as T.InstancedMesh
    assert.notEqual(mesh, old[i])
    assert.equal(mesh.count, source.count)
    assert.equal(mesh.geometry, source.geometry)
  }
})

test('pavement shortcut excludes bridge decks and both sides of a mixed seam', () => {
  const scene = new T.Scene()
  const geometry = new T.PlaneGeometry(10, 512, 2, 512)
  const wear = new T.BufferAttribute(new Float32Array(geometry.attributes.position.count * 4), 4)
  for (let i = 0; i < wear.count; i++) wear.setXYZW(i, 0, 0, 1, -35)
  wear.setZ(128 * 3 + 1, .95)
  wear.setW(512 * 3 + 2, -2)
  geometry.setAttribute('wear', wear)
  const mixed = new T.MeshLambertMaterial(), pavement = new T.MeshLambertMaterial()
  const source = new T.Mesh(geometry, mixed)
  scene.add(source)
  renderRoad(scene, source, 3, pavement)
  const sections = scene.children.filter(m => m.layers.isEnabled(0)) as T.Mesh[]
  assert.deepEqual(sections.map(m => m.material === pavement), [false, false, true, false])
})
