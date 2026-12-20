import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3, Frustum, Matrix4, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three'
import { seedlings } from '../src/crops.ts'
import { GrassMap } from '../src/grass.ts'
import { leaflets } from '../src/leaflets.ts'
import { fallenSpray } from '../src/litter.ts'
import { sunflower } from '../src/sunflower.ts'
import { NearbyBatches } from '../src/visibility.ts'
import { vergeFlowers } from '../src/wildflowers.ts'

test('a region reappears after a long jump and can still supply off-screen reflections', () => {
  const scene = new Scene(), batches = new NearbyBatches()
  const patch = new Mesh(), distant = new Mesh()
  const eye = new Vector3()
  const bounds = new Box3(new Vector3(-2, -2, 4), new Vector3(2, 2, 8))
  const visits: number[] = []
  batches.add({ mesh: patch, bounds, reach: 30, detail: (_, d) => visits.push(d) })
  batches.add({ mesh: distant, bounds: bounds.clone().translate(new Vector3(300, 0, 0)), reach: 30 })
  batches.attach(scene)
  const visible = () => {
    const meshes: Mesh[] = []
    scene.traverseVisible(node => { if (node instanceof Mesh) meshes.push(node) })
    return meshes
  }
  const camera = new PerspectiveCamera(65, 1, .1, 200)
  const frustum = new Frustum().setFromProjectionMatrix(camera.projectionMatrix)
  batches.cull(eye, frustum)
  assert.deepEqual(visible(), [])
  batches.cull(eye)
  assert.deepEqual(visible(), [patch])
  batches.cull(eye.set(303, 1, 0))
  assert.deepEqual(visible(), [distant])
  batches.cull(eye.set(0, 0, 37))
  assert.deepEqual(visible(), [patch])
  assert.deepEqual(visits, [4, 29])
  batches.cull(eye.set(0, 0, 39))
  assert.deepEqual(visible(), [])
})

test('sunflower detail levels preserve the root, outer leaves and height of each plant', () => {
  for (const [tilt, phase] of [[.22, 0], [-.49, 1.73]]) {
    const { detailed, far } = sunflower(tilt, phase)
    assert.ok(far.index!.count < detailed.index!.count / 2)
    assert.equal(far.attributes.uv, detailed.attributes.uv)
    assert.equal(far.attributes.normal, detailed.attributes.normal)
    const { position } = far.attributes
    const low = new Vector3(Infinity, Infinity, Infinity), high = low.clone().negate()
    const point = new Vector3()
    for (const i of far.index!.array) {
      assert.ok(i < position.count)
      point.fromBufferAttribute(position, i)
      low.min(point)
      high.max(point)
    }
    detailed.computeBoundingBox()
    assert.ok(low.distanceTo(detailed.boundingBox!.min) < .02)
    assert.ok(high.distanceTo(detailed.boundingBox!.max) < .02)
  }
})

test('distant rice keeps every tip and submerged root while reducing the triangle count', () => {
  const { detailed, far } = seedlings()
  const { position, bend } = detailed.attributes
  assert.ok(far.index!.count < detailed.index!.count / 2)
  assert.equal(far.attributes.position, position)
  const farVertices = new Set(far.index!.array)
  let curved = 0
  for (let i = 0; i < position.count; i++) {
    const offset = new Vector3().fromBufferAttribute(bend, i)
    if (farVertices.has(i)) assert.equal(offset.length(), 0)
    else if (offset.length() > 0) curved++
  }
  assert.ok(curved > 0)
  for (let j = 0; j < far.index!.count; j += 3) {
    const [a, b, tip] = far.index!.array.slice(j, j + 3)
    // The local waterline is at -.46 of the crop height.
    assert.ok(position.getY(a) < -.46 && position.getY(b) < -.46)
    assert.ok(position.getY(tip) > -.46)
  }
})

test('flowers and seed heads meet sloping ground without leaning the stems downhill', () => {
  const map = new GrassMap(798, 598, 1, 5, 5)
  for (let x = 798; x <= 802; x++)
    for (let z = 598; z <= 602; z++)
      map.set(x, z, 10 + .5 * (x - 800) - .25 * (z - 600), { r: .1, g: .3 }, 3)
  const build = vergeFlowers({ value: 0 }, map)
  const slots = ['grass', 'daisy', 'buttercup', 'plume']
  for (const [k, kind] of slots.entries()) {
    const plume = kind === 'plume'
    const mesh = build([800, 10, 600, 1], [1, 0, 0, k], slots, plume)
    if (kind === 'grass') {
      assert.equal(mesh, undefined)
      continue
    }
    assert.ok(mesh)
    const m = new Matrix4()
    mesh.getMatrixAt(0, m)
    assert.ok(m.elements[5] > 0)
    assert.equal(m.elements[4], 0)
    assert.equal(m.elements[6], 0)
    const { position } = mesh.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      const p = new Vector3().fromBufferAttribute(position, i).applyMatrix4(m)
      const height = p.y - map.elevation(p.x, p.z)
      assert.ok(Math.abs(height - position.getY(i) * m.elements[5]) < 1e-5)
    }
  }
})

test('the repeating leaf layer has stable openings and varied folds between loads', () => {
  const a = leaflets(), b = leaflets()
  assert.deepEqual(a.image.data, b.image.data)
  const pixels = a.image.data
  let gaps = 0, left = 0, right = 0
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) gaps++
    else if (pixels[i] < 100) left++
    else if (pixels[i] > 156) right++
  }
  assert.ok(gaps && left && right)
  assert.ok(a.generateMipmaps)
  a.dispose()
  b.dispose()
})

test('fallen twigs and leaves have well-defined faces just above the ground', () => {
  const spray = fallenSpray()
  const { position, normal, color } = spray.attributes
  assert.equal(position.count, color.count)
  const p = new Vector3(), q = new Vector3(), r = new Vector3()
  for (let i = 0; i < position.count; i++) {
    assert.ok(position.getY(i) >= 0 && position.getY(i) < .05)
    assert.ok(Math.abs(p.fromBufferAttribute(normal, i).length() - 1) < 1e-5)
  }
  const index = spray.index!
  for (let i = 0; i < index.count; i += 3) {
    p.fromBufferAttribute(position, index.getX(i))
    q.fromBufferAttribute(position, index.getX(i + 1))
    r.fromBufferAttribute(position, index.getX(i + 2))
    assert.ok(q.sub(p).cross(r.sub(p)).lengthSq() > 0)
  }
  spray.dispose()
})
