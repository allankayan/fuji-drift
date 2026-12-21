import assert from 'node:assert/strict'
import { test } from 'node:test'
import { InstancedMesh, Scene, Texture, Vector3 } from 'three'
import { seedlings } from '../src/crops.ts'
import { paddies } from '../src/map.ts'
import { riceFields, transplant } from '../src/rice.ts'
import { NearbyBatches } from '../src/visibility.ts'

test('all planted hills stay inside the wet bed and keep clear of the earthen shelf', () => {
  for (const [cx, cz, , w, d] of paddies) {
    let count = 0
    transplant(cx, cz, w, d, (x, z, h) => {
      assert.ok(Math.min(w - Math.abs(x - cx), d - Math.abs(z - cz)) > .39)
      assert.ok(h > .25 && h < .75)
      count++
    })
    const density = count / (4 * w * d)
    assert.ok(density > 2.5 && density < 3.5)
  }
})

test('coarser models keep the same blade UVs and endpoints after the curvature fades', () => {
  const { detailed, middle, far } = seedlings()
  const { uv, fold, bend } = detailed.attributes
  assert.ok(detailed.index!.count > middle.index!.count && middle.index!.count > far.index!.count)
  assert.equal(uv, middle.attributes.uv)
  assert.equal(uv, far.attributes.uv)
  for (const i of middle.index!.array) assert.ok(new Vector3().fromBufferAttribute(fold, i).length() < 1e-6)
  for (const i of far.index!.array) assert.equal(new Vector3().fromBufferAttribute(bend, i).length(), 0)
  for (let i = 0; i < detailed.index!.count; i += 3) {
    const strip = (j: number) => Math.floor(uv.getX(detailed.index!.getX(j)) * 4)
    assert.equal(strip(i), strip(i+1))
    assert.equal(strip(i), strip(i+2))
  }
})

test('near reflections share the planting transforms and disappear before the rice does', () => {
  const scene = new Scene(), local = new NearbyBatches()
  const leaf = new Texture()
  let planted = 0
  const add = riceFields(local, leaf, leaf, { value: 0 }, () => planted++)
  add(1200, 466, 53, 14, 9)
  local.attach(scene)
  function count(z: number) {
    local.cull(new Vector3(1200, 55, z))
    let hills = 0, reflections = 0
    const sources = new Set()
    scene.traverseVisible(mesh => {
      if (!(mesh instanceof InstancedMesh)) return
      if (mesh.material.transparent) {
        assert.ok(sources.has(mesh.instanceMatrix))
        reflections += mesh.count
      } else {
        sources.add(mesh.instanceMatrix)
        hills += mesh.count
      }
    })
    return [hills, reflections]
  }
  assert.ok(planted > 0)
  assert.deepEqual(count(466), [planted, planted])
  assert.deepEqual(count(525), [planted, 0])
  assert.deepEqual(count(675), [0, 0])
  assert.deepEqual(count(466), [planted, planted])
})
