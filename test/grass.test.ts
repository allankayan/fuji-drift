import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Frustum, Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { bladeFan, straightIndex } from '../src/blades.ts'
import { GrassMap, blockSize, grassBlocks, grassCells } from '../src/grass.ts'

const lawn = { r: 0.12, g: 0.42 }
const dirt = { r: 0.55, g: 0.35 }

test('roots follow both triangles of the rendered height field', () => {
  const grid = new GrassMap(-5, 10, 2.5, 2, 2)
  grid.set(-5, 10, 2, lawn, Infinity)
  grid.set(-2.5, 10, 4, lawn, Infinity)
  grid.set(-5, 12.5, 8, lawn, Infinity)
  grid.set(-2.5, 12.5, 12, lawn, Infinity)
  assert.equal(grid.elevation(-2.5, 12.5), 12)
  assert.equal(grid.elevation(-3.75, 11.25), 7)
  assert.equal(grid.elevation(-3.125, 10.625), 5.5)
  assert.equal(grid.elevation(-4.375, 11.875), 7.5)
  let count = 0
  grid.banks((x, z, height, y) => {
    assert.ok(Math.abs(grid.elevation(x, z) - y) < 1e-10)
    assert.ok(height > 0)
    count++
  })
  assert.ok(count > 0)
})

test('steep grass covers open banks while avoiding dirt, roads and rotated footprints', () => {
  const grid = new GrassMap(-10, -10, 1, 21, 21)
  for (let x = -10; x <= 10; x++)
    for (let z = -10; z <= 10; z++) grid.set(x, z, 24 + 2 * x, z >= 7 ? dirt : lawn, Math.abs(x) - 2)
  grid.clear(-6, 0, 4, 1, Math.PI / 2, true)
  const sides = new Set<number>()
  grid.banks((x, z) => {
    assert.ok(Math.abs(x) > 2)
    assert.ok(z < 7)
    assert.ok(Math.abs(x + 6) > 1 || Math.abs(z) > 4)
    sides.add(Math.sign(x))
  })
  assert.equal(sides.size, 2)
})

test('a grass strip narrower than one cell survives between a path and a foundation', () => {
  const grid = new GrassMap(0, 0, 2.5, 2, 2)
  for (const x of [0, 2.5])
    for (const z of [0, 2.5]) grid.set(x, z, 10 + 3 * z, lawn, Infinity)
  grid.clear(0, 1.25, 0.6, 4)
  grid.clear(2.5, 1.25, 0.6, 4, 0, true)
  const roots: number[] = []
  grid.banks(x => roots.push(x))
  assert.ok(roots.length > 0)
  assert.ok(roots.every(x => x > 0.6 && x < 1.9))
  assert.ok(grid.canPlant(1.25, 1, .6))
  assert.ok(!grid.canPlant(1.25, 1, .7))
  assert.ok(!grid.canPlant(1.95, 1, .1))
  assert.ok(!grid.canPlant(-1, 1, 0))
})

test('block culling keeps every visible grass cell through a turn and a block boundary', () => {
  const grid = new GrassMap(-32, -32, 2, 33, 33)
  for (let x = -32; x <= 32; x += 2)
    for (let z = -32; z <= 32; z += 2)
      grid.set(x, z, 3 + .05 * x + 3 * Math.sin(z * .35) ** 2, lawn, Infinity)
  const spacing = .51, reach = 25
  const { blocks, collect } = grassBlocks(grid, spacing, reach, 2)
  const camera = new PerspectiveCamera(55, 1.85, .2, 100)
  const frustum = new Frustum(), clip = new Matrix4(), root = new Vector3()
  for (const [x, yaw] of [[-.01, 0], [.01, 0], [.01, 1.83], [.01, Math.PI]]) {
    camera.position.set(x, 6, 0)
    camera.rotation.set(-.19, yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const count = collect(camera.position, frustum)
    const submitted = new Set<string>()
    for (let k = 0; k < count * 2; k += 2) submitted.add([blocks[k], blocks[k + 1]].join())
    assert.equal(submitted.size, count)
    assert.ok(count > 0 && count < blocks.length * .35)
    const origin = (i: number) => blockSize * Math.floor(i / blockSize)
    for (let i = -50; i <= 50; i++) {
      for (let j = -50; j <= 50; j++) {
        const u = (i + .07) * spacing, v = (j + .93) * spacing
        root.set(u, grid.elevation(u, v), v)
        if (root.distanceTo(camera.position) > reach) continue
        root.y += 1.4
        if (frustum.containsPoint(root)) assert.ok(submitted.has([origin(i), origin(j)].join()))
      }
    }
  }
})

test('no grass blocks on bare soil, in water, on paths or inside buildings', () => {
  const camera = new PerspectiveCamera(80, 2, .1, 100)
  camera.position.set(0, 3, 5)
  camera.updateMatrixWorld()
  const clip = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const frustum = new Frustum().setFromProjectionMatrix(clip)
  for (const kind of ['green', 'dirt', 'water', 'path', 'building']) {
    const grid = new GrassMap(-8, -8, 2, 9, 9)
    for (let x = -8; x <= 8; x += 2)
      for (let z = -8; z <= 8; z += 2)
        grid.set(x, z, kind === 'water' ? -.1 : 2, kind === 'dirt' ? dirt : lawn, kind === 'path' ? -1 : 1)
    if (kind === 'building') grid.clear(0, 0, 9, 9, 0, true)
    const { collect } = grassBlocks(grid, .25, 17, 1)
    assert.equal(collect(camera.position, frustum) > 0, kind === 'green')
  }
})

test('grass rings cover jittered roots across camera cell boundaries and omit the corners', () => {
  const cells = grassCells(0.4, 3.1)
  const offsets = new Set<string>()
  for (let i = 0; i < cells.length; i += 2) offsets.add([cells[i], cells[i + 1]].join())
  assert.equal(offsets.size, cells.length / 2)
  assert.ok(!offsets.has('8,8'))
  for (const x of [0.001, 0.399])
    for (const z of [0.001, 0.399])
      for (let angle = 0; angle < 2 * Math.PI; angle += 0.01) {
        const u = Math.floor((x + 3.099 * Math.cos(angle)) / 0.4)
        const v = Math.floor((z + 3.099 * Math.sin(angle)) / 0.4)
        assert.ok(offsets.has([u, v].join()))
      }
})

test('the verge can switch to straight blades without moving the base or the tip', () => {
  const fan = bladeFan(17, true)
  const far = straightIndex(fan)
  assert.equal(far.count * 3, fan.index!.count)
  for (let i = 0; i < far.count; i += 3) {
    assert.equal(far.getX(i), fan.index!.getX(3 * i))
    assert.equal(far.getX(i + 1), fan.index!.getX(3 * i + 1))
    assert.equal(far.getX(i + 2), fan.index!.getX(3 * i + 8))
  }
})

test('each grass blade tapers from a rooted pair to a single tip at both detail levels', () => {
  for (const curved of [true, false]) {
    const fan = bladeFan(9, curved)
    const verts = curved ? 5 : 3
    const { position, blade } = fan.attributes
    assert.equal(position.count, 9 * verts)
    assert.equal(blade.count, position.count)
    assert.equal(fan.index!.count, 9 * (curved ? 9 : 3))
    for (let i = 0; i < position.count; i += verts) {
      assert.equal(position.getY(i), 0)
      assert.equal(position.getY(i + 1), 0)
      assert.ok(position.getX(i) < 0 && position.getX(i + 1) > 0)
      assert.equal(position.getY(i + verts - 1), 1)
      assert.equal(position.getX(i + verts - 1), 0)
    }
  }
})
