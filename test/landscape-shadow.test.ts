import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { bakeSunlight, shadowTiles } from '../src/landscapeShadow.ts'
import { at, ground, length, meters, views } from '../src/map.ts'
import { sunDirection } from '../src/daylight.ts'

function bake(maxTextureSize: number) {
  const root = new T.Scene()
  const sun = new T.DirectionalLight()
  root.add(sun, sun.target)
  const { lookup, tiles } = shadowTiles()
  const pending = new Map(tiles.map(t => [t.dst.toArray().join(), t.position]))
  const renderer = {
    capabilities: { maxTextureSize },
    shadowMap: { needsUpdate: false },
    initRenderTarget() {},
    setRenderTarget() {},
    render(scene: T.Scene, camera: T.Camera) {
      assert.ok(this.shadowMap.needsUpdate)
      assert.ok(camera.layers.test(sun.layers))
      assert.ok(sun.shadow.camera.layers.isEnabled(0))
      scene.updateMatrixWorld()
      sun.shadow.updateMatrices(sun)
      this.shadowMap.needsUpdate = false
    },
    copyTextureToTexture(source: T.DepthTexture, target: T.DepthTexture, box: T.Box2, dst: T.Vector2) {
      const key = dst.toArray().join()
      const centre = pending.get(key)!
      assert.ok(centre, 'each tile is copied once')
      const uv = centre.clone().applyMatrix4(sun.shadow.matrix)
      const pixel = new T.Vector2(uv.x * source.image.width, uv.y * source.image.height)
      assert.ok(pixel.distanceTo(box.getCenter(new T.Vector2())) < 1e-6)
      const bounds = new T.Box2(new T.Vector2(), sun.shadow.mapSize)
      assert.ok(bounds.containsBox(box))
      assert.ok(dst.x + box.max.x - box.min.x <= target.image.width)
      assert.ok(dst.y + box.max.y - box.min.y <= target.image.height)
      pending.delete(key)
    }
  }
  bakeSunlight(renderer as unknown as T.WebGLRenderer, root, sun, new T.BufferGeometry())
  assert.equal(renderer.shadowMap.needsUpdate, false)
  assert.equal(sun.shadow.autoUpdate, false)
  assert.equal(sun.layers.mask, 1)
  assert.equal(sun.shadow.camera.layers.mask, 1)
  assert.ok(sun.shadow.mapSize.x <= maxTextureSize)
  assert.equal(sun.shadow.map!.depthTexture!.compareFunction, T.LessEqualCompare)
  return { matrix: sun.shadow.matrix, lookup, pending, tiles }
}

test('the whole circuit and scenic views sample aligned detail tiles in the frozen sun projection', () => {
  const { matrix, lookup, pending, tiles } = bake(8192)
  assert.equal(pending.size, 0)
  const { data, width, height } = lookup.image
  function cell(p: T.Vector3) {
    const uv = p.clone().applyMatrix4(matrix)
    return 4 * (Math.floor(uv.y * height) * width + Math.floor(uv.x * width))
  }
  for (const { position, dst } of tiles) {
    const k = cell(position)
    assert.equal(data[k] * 196, dst.x)
    assert.equal(data[k + 1] * 196, dst.y)
    assert.equal(data[k + 3], 255)
  }
  // The same light ray stays in the same tile at every receiver height.
  const ray = sunDirection.clone().normalize().multiplyScalar(23)
  for (let s = 0; s < length; s += .5) {
    const p = at(s)
    assert.ok(data[cell(p) + 2], 'missing detail at station ' + s)
    assert.equal(cell(p), cell(p.clone().add(ray)))
  }
  for (const [, x, z, , view] of views) {
    const p = new T.Vector3(x, ground(x, z) + (view?.eye ?? 2.3) / meters, z)
    assert.equal(data[cell(p) + 2], 15)
  }
})

test('smaller texture limits still give a static map covering the terrain', () => {
  const { matrix, pending, tiles } = bake(4096)
  assert.equal(pending.size, tiles.length)
  const bounds = new T.Box3(new T.Vector3(), new T.Vector3(1, 1, 1))
  for (let x = -240; x <= 1680; x += 24)
    for (let z = -240; z <= 960; z += 24)
      assert.ok(bounds.containsPoint(new T.Vector3(x, ground(x, z), z).applyMatrix4(matrix)))
})
