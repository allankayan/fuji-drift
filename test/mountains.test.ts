import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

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
