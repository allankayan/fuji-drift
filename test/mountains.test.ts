import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { farShore } from '../src/farShore.ts'

const bytes = readFileSync(new URL('../assets/world/massif.bin', import.meta.url))
const [count, ...sizes] = new Uint32Array(bytes.buffer, bytes.byteOffset, 33)
const position = new Int16Array(bytes.buffer, bytes.byteOffset + 132, count * 3)
const index = new Uint16Array(
  bytes.buffer,
  bytes.byteOffset + 132 + count * 6,
  (bytes.byteLength - 132 - count * 6) / 2
)
const split = sizes.slice(0, 16).reduce((a, b) => a + b)
const x = (i: number) => position[3 * i]
const y = (i: number) => position[3 * i + 1] / 8
const z = (i: number) => position[3 * i + 2]

test('the mountain sectors fit the shared vertex and triangle budgets', () => {
  assert.ok(count < 65536)
  assert.ok(sizes.every((n) => n % 3 === 0))
  assert.equal(
    sizes.reduce((a, b) => a + b),
    index.length
  )
  assert.ok(index.every((i) => i < count))
  assert.ok(split / 3 < 130000)
  assert.ok((index.length - split) / 3 < 15000)
})

for (const [view, triangles] of [
  ['driving', index.subarray(0, split)],
  ['reflected', index.subarray(split)]
] as const) {
  test(view + ' terrain has upward faces and no exposed interior edges across sectors', () => {
    const edges = new Map<number, number>()
    function edge(a: number, b: number) {
      const key = Math.min(a, b) * 65536 + Math.max(a, b)
      edges.set(key, (edges.get(key) ?? 0) + 1)
    }
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i],
        b = triangles[i + 1],
        c = triangles[i + 2]
      assert.ok((z(b) - z(a)) * (x(c) - x(a)) > (x(b) - x(a)) * (z(c) - z(a)))
      edge(a, b)
      edge(b, c)
      edge(c, a)
    }
    for (const [key, n] of edges) {
      if (n === 2) continue
      assert.equal(n, 1)
      const a = Math.floor(key / 65536),
        b = key % 65536
      if (y(a) <= 0 && y(b) <= 0) continue
      const outerX = x(a) === x(b) && (x(a) === -7552 || x(a) === 8832)
      const outerZ = z(a) === z(b) && (z(a) === -6784 || z(a) === 9600)
      assert.ok(outerX || outerZ, `open edge at ${x(a)},${z(a)} to ${x(b)},${z(b)}`)
    }
  })
}

test('the foothills shift at least twice as far as the summit across the lakeside road', () => {
  let peak = 0,
    spur = 0
  for (const i of index.subarray(0, split)) {
    if (y(i) > y(peak)) peak = i
    if (Math.abs(x(i) - 600) < 290 && z(i) > 2900 && z(i) < 4000 && (!spur || y(i) > y(spur))) spur = i
  }
  assert.ok(y(peak) > 1100 && z(peak) > 7800 && Math.abs(x(peak) - 600) < 100)
  assert.ok(spur && y(spur) > 100)
  const shift = (i: number) => Math.atan2(x(i) - 400, z(i) - 800) - Math.atan2(x(i) - 800, z(i) - 800)
  assert.ok(shift(spur) > 2 * shift(peak))
})

test('shoreline homes share one batch of lake-facing cutouts with separate plots', () => {
  const vertices = new T.Float32BufferAttribute(position, 3)
  for (let i = 0; i < count; i++) vertices.setY(i, y(i))
  const homes = new T.ShaderMaterial()
  const group = farShore(vertices, new T.BufferAttribute(index, 1), split, new T.ShaderMaterial(), homes)
  const batches = group.children.filter((m): m is T.Mesh => m instanceof T.Mesh && m.material === homes)
  assert.equal(batches.length, 1)
  const mesh = batches[0].geometry
  const p = mesh.getAttribute('position')
  const uv = mesh.getAttribute('uv')
  assert.equal(p.count, uv.count)
  assert.equal(mesh.index!.count, 6 * (p.count / 4))
  const cells = new Set<number>()
  const plots: { center: T.Vector3; radius: number }[] = []
  for (let i = 0; i < p.count; i += 4) {
    const column = Math.round(uv.getX(i) * 3)
    const row = Math.round(uv.getY(i) * 4)
    for (let j = 0; j < 4; j++) {
      assert.ok(Math.abs(uv.getX(i + j) * 3 - column - (j % 2)) < 0.00001)
      assert.equal(uv.getY(i + j) * 4, row + Math.floor(j / 2))
    }
    cells.add(row * 3 + column)
    const left = new T.Vector3().fromBufferAttribute(p, i)
    const right = new T.Vector3().fromBufferAttribute(p, i + 1)
    const radius = left.distanceTo(right) / 2
    const center = left.clone().lerp(right, 0.5).setY(0)
    const normal = new T.Vector3().subVectors(right, left).cross(new T.Vector3(0, 1, 0))
    assert.ok(normal.dot(new T.Vector3(600, 0, 770).sub(center)) > 0)
    for (const plot of plots) assert.ok(center.distanceTo(plot.center) + 0.001 >= radius + plot.radius)
    plots.push({ center, radius })
  }
  assert.equal(cells.size, 12)
})
