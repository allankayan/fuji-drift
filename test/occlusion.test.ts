import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { GrassMap } from '../src/grass.ts'
import { terrainMinimum, terrainOcclusion } from '../src/terrainOcclusion.ts'
import { cullByBox, distantIndex, indexLevels, installTerrainOcclusion, reflectionView } from '../src/visibility.ts'
import { ambientCaster, ambientReceiver, bakeAmbient, groundAmbient, horizonSamples } from '../src/ambientOcclusion.ts'

function heightField(height: (x: number, z: number) => number) {
  const map = new GrassMap(-32, -16, 1, 65, 33)
  for (let z = -16; z <= 16; z++)
    for (let x = -32; x <= 32; x++)
      map.set(x, z, height(x, z), { r: .1, g: .2 }, 1)
  return map
}

test('terrain minimum includes the full patches spanned by both terrain levels', () => {
  const map = heightField((x, z) => (17*x + 97*z) % 29)
  const minimum = terrainMinimum(map)
  for (let i = 0; i < 32; i++)
    for (let j = 0; j < 16; j++) {
      const left = Math.floor(i / 3), top = Math.floor(j / 5)
      let low = Infinity
      for (let z = top * 2; z <= j * 2 + 2; z++)
        for (let x = left * 2; x <= i * 2 + 2; x++)
          low = Math.min(low, map.data[4 * (z * map.width + x)])
      assert.equal(minimum(2*left - 31.7, 2*top - 15.9, 2*i - 30.1, 2*j - 14.2), low)
    }
  assert.equal(minimum(-33, 0, 3, 5), -Infinity)
  assert.equal(minimum(0, 0, 3, 17), -Infinity)
})

test('compact terrain tables include the last row and column of every rectangle size', () => {
  const map = new GrassMap(0, 0, 1, 23, 15)
  for (let z = 0; z < map.height; z++)
    for (let x = 0; x < map.width; x++)
      map.set(x, z, (x * 53 + z * 97) % 347, { r: 0, g: 0 }, 1)
  const minimum = terrainMinimum(map)
  for (let top = 0; top < 14; top += 2)
    for (let left = 0; left < 22; left += 2)
      for (let bottom = top; bottom < 14; bottom += 2)
        for (let right = left; right < 22; right += 2) {
          let low = Infinity
          for (let z = top; z <= bottom + 2; z++)
            for (let x = left; x <= right + 2; x++)
              low = Math.min(low, map.data[4 * (z * map.width + x)])
          assert.equal(minimum(left, top, right, bottom), low)
        }
})

const ridge = () => heightField((x, z) => Math.abs(x) <= 6 && Math.abs(z) <= 8 ? 12 : 0)
const batch = (top: number, end = 2) => new T.Box3(new T.Vector3(18, 0, -2), new T.Vector3(23, top, end))

test('only a ridge covering the complete sightline can hide a batch', () => {
  const cull = terrainOcclusion(ridge())
  const low = cull.test(batch(3)), high = cull.test(batch(40)), wide = cull.test(batch(3, 40))
  const eye = new T.Vector3(-19, 2, 0)
  assert.ok(cull.begin(eye, .4))
  assert.ok(low())
  assert.ok(!high())
  assert.ok(!wide())
  // Vertical motion in the same cell must immediately reveal the batch.
  const tallRidge = heightField((x, z) => x === 32 && z === 16 ? 80 : Math.abs(x) <= 6 ? 12 : 0)
  const second = terrainOcclusion(tallRidge)
  const visibleFromAbove = second.test(batch(3))
  assert.ok(second.begin(eye, .4))
  assert.ok(visibleFromAbove())
  assert.ok(second.begin(eye.setY(40), .4))
  assert.ok(!visibleFromAbove())
  assert.ok(cull.begin(eye.set(15, 2, 0), .4))
  assert.ok(!low())
  assert.ok(!cull.begin(eye.set(0, 2, 0), .4))
  assert.ok(!cull.begin(eye.set(-33, 2, 0), .4))
  assert.ok(!cull.begin(eye.set(-19, 13, 0), .4))
})

test('camera occlusion stays out of reflections, map and sun passes', () => {
  const scene = new T.Scene(), mesh = new T.Mesh()
  scene.add(mesh)
  scene.fog = new T.FogExp2()
  const main = new T.PerspectiveCamera(60, 1, .2, 200)
  main.position.set(-19, 2, 0)
  cullByBox(mesh, batch(3))
  installTerrainOcclusion(scene, main, ridge())
  const frustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().makeScale(.01,.01,.01))
  const renderer = {} as T.WebGLRenderer
  function render(camera: T.Camera, expected: boolean) {
    scene.onBeforeRender(renderer, scene, camera, null)
    assert.equal(mesh.intersectsFrustum(frustum), expected)
    scene.onAfterRender(renderer, scene, camera)
    assert.ok(mesh.intersectsFrustum(frustum))
  }
  render(main, false)
  render(new T.OrthographicCamera(), true)
  scene.fog = null
  render(main, true)
})

test('ambient bake uses static solids, paints the road last and retains only a filtered R8 mask', () => {
  const source = new T.Scene()
  const tile = new T.Mesh(), wall = new T.Mesh(), car = new T.Mesh(), road = new T.Mesh()
  source.add(tile, wall, car)
  ambientReceiver(tile)
  ambientCaster(wall)
  const passes: T.Scene['children'][] = []
  const targets: (T.WebGLRenderTarget | null)[] = []
  let disposed = false
  const renderer = {
    capabilities: { maxTextureSize: 4096 },
    setRenderTarget(target: T.WebGLRenderTarget | null) {
      if (!targets.length) target!.addEventListener('dispose', () => disposed = true)
      targets.push(target)
    },
    render(scene: T.Scene) { passes.push([...scene.children]) }
  }
  bakeAmbient(renderer as unknown as T.WebGLRenderer, source, road)
  assert.deepEqual(passes[0], [tile, wall])
  assert.equal(passes[1].length, 2)
  assert.equal(passes[1][0], tile)
  assert.equal((passes[1][1] as T.Mesh).geometry, road.geometry)
  assert.equal(tile.parent, source)
  assert.equal(road.parent, null)
  assert.ok(disposed)
  assert.equal(targets[2], null)
  const target = targets[1]!
  assert.equal(target.depthBuffer, false)
  assert.equal(target.texture.format, T.RedFormat)
  assert.equal(target.texture.minFilter, T.LinearMipmapLinearFilter)
  assert.equal(target.width * target.height, 9_216_000)
  const shader = { ...T.ShaderLib.lambert, uniforms: {} } as T.WebGLProgramParametersWithUniforms
  groundAmbient(shader)
  assert.equal(shader.uniforms.groundAO.value, target.texture)
  assert.match(shader.fragmentShader, /indirectDiffuse \*=/)
  assert.doesNotMatch(shader.fragmentShader, /reflectedLight\.directDiffuse \*=/)
})

test('ambient taps are symmetric and a plane of constant grade has no self-occlusion', () => {
  const taps = horizonSamples(2)
  assert.equal(taps.length, 16 * 9)
  for (let i = 0; i < taps.length; i++) {
    const { x, y, z, w } = taps[i]
    const opposite = taps[(i + taps.length / 2) % taps.length]
    assert.equal(x + opposite.x, 0)
    assert.equal(y + opposite.y, 0)
    assert.equal(z, 1 / (x*x + y*y))
    assert.ok(w > 0 && w < 1)
    const normal = new T.Vector3(-.25, 1, .5).normalize()
    const offset = new T.Vector3(x, x*.25 + y*.5, -y)
    assert.ok(Math.abs(offset.dot(normal)) < 1e-12)
  }
})

test('the car probe uses the low wall index without changing the map or close road detail', () => {
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 1, 2, 1))
  const scene = new T.Scene()
  scene.add(mesh)
  scene.fog = new T.FogExp2()
  mesh.layers.enable(1)
  cullByBox(mesh, new T.Box3().setFromObject(mesh))
  distantIndex(mesh, [0,3,2,2,3,5], () => 10)
  const {near,far} = indexLevels.get(mesh)!
  const camera = new T.PerspectiveCamera(54, 1, .1, 100)
  installTerrainOcclusion(scene, camera, heightField(() => 0))
  const frustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().makeScale(.1,.1,.1))
  const renderer = {} as T.WebGLRenderer
  function select(view: T.Scene, eye: T.Camera) {
    view.onBeforeRender(renderer,view,eye,null)
    assert.ok(mesh.intersectsFrustum(frustum))
    view.onAfterRender(renderer,view,eye)
    return mesh.geometry
  }
  const probe = reflectionView(scene, 1, 115)
  camera.position.set(0, 3, 5)
  assert.equal(select(scene,camera),near)
  assert.equal(select(probe(camera.position),new T.PerspectiveCamera()),far)
  assert.equal(select(scene,camera),near)
  camera.position.y = 25
  assert.equal(select(scene,camera),far)
  scene.fog = null
  assert.equal(select(scene,camera),near)
})
