import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GrassMap } from '../src/grass.ts'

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
})
