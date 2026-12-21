import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, PlaneGeometry, PerspectiveCamera } from 'three'
import { distantIndices, terrainDetail } from '../src/terrain-detail.ts'
import { indexLevels } from '../src/visibility.ts'

test('distant ground retains tile seams, cliff tops and winding without internal cracks', () => {
  const size = 97
  const p = Array.from({ length: size * size }, (_, i) => [
    i % size,
    i === 1499 ? 5 : 0,
    Math.floor(i / size)
  ]).flat()
  const indices = distantIndices(p, size)
  assert.ok(indices.includes(1499))
  assert.ok(indices.length < 6 * (size - 1) ** 2 * 0.32)
  let area = 0
  const edges = new Set<number>()
  const key = (i: number, j: number) => i * size * size + j
  for (let k = 0; k < indices.length; k += 3) {
    const [a, b, c] = indices.slice(k, k + 3)
    const twice =
      (p[3 * b + 2] - p[3 * a + 2]) * (p[3 * c] - p[3 * a]) -
      (p[3 * b] - p[3 * a]) * (p[3 * c + 2] - p[3 * a + 2])
    assert.ok(twice > 0)
    area += twice / 2
    for (const [i, j] of [
      [a, b],
      [b, c],
      [c, a]
    ]) {
      if (!edges.delete(key(j, i))) edges.add(key(i, j))
    }
  }
  assert.equal(area, (size - 1) ** 2)
  assert.equal(edges.size, 4 * (size - 1))
  for (let i = 0; i < size - 1; i++) {
    const last = size * (size - 1)
    assert.ok(edges.has(key(i + 1, i)))
    assert.ok(edges.has(key(last + i, last + i + 1)))
    assert.ok(edges.has(key(i * size, (i + 1) * size)))
    assert.ok(edges.has(key((i + 2) * size - 1, (i + 1) * size - 1)))
  }
})

test('regular tiles share the fine index while distant indices follow the local grade', () => {
  function tile(stride:number, ridge:boolean) {
    const mesh = new Mesh(new PlaneGeometry(22,22,stride-1,stride-1).rotateX(-Math.PI/2))
    if (ridge) mesh.geometry.attributes.position.setY((stride**2-1)/2,3)
    terrainDetail(mesh,stride)
    const levels = indexLevels.get(mesh)!
    assert.equal(levels.near,mesh.geometry)
    assert.equal(levels.near.attributes.position,levels.far.attributes.position)
    assert.equal(levels.range(new PerspectiveCamera()),420)
    return levels
  }
  const a=tile(15,false),b=tile(15,true),c=tile(17,false)
  assert.equal(a.near.index,b.near.index)
  assert.notEqual(a.near.index,c.near.index)
  assert.notEqual(a.far.index,b.far.index)
  assert.ok(a.far.index!.count<b.far.index!.count)
  assert.ok(b.far.index!.count<b.near.index!.count)
})
