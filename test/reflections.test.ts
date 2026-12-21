import { cullByBox, reflectionView } from '../src/visibility.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { reflections, renderRoad } from '../src/reflections.ts'

test('the rear glass tracks overhead scenery on every moving frame and settles when parked', () => {
  let face = 0
  const drawn: number[] = []
  const renderer = {
    coordinateSystem: T.WebGLCoordinateSystem,
    shadowMap: { needsUpdate: true },
    xr: { enabled: false },
    getRenderTarget: () => null,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget: (_: unknown, index: number) => { face = index },
    render: () => drawn.push(face)
  } as unknown as T.WebGLRenderer
  const probe = reflections(renderer, new T.Scene(), new T.Mesh())
  const car = new T.Group()
  function update(x: number) {
    car.position.x = x
    probe.update(car)
    assert.equal(renderer.shadowMap.needsUpdate, true)
    assert.equal(probe.texture.mipmapsAutoUpdate, true)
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
