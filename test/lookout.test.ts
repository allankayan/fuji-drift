import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ground, lookout, meters, nearby, river, views, villagePiers } from '../src/map.ts'
import { forest, Planting } from '../src/planting.ts'

test('the lookout pavilion stands on the graded turnout, clear of the rally road', () => {
  const [x, z] = lookout.pavilion
  for (const dx of [-2.27, 2.27])
    for (const dz of [-1.86, 1.86]) {
      assert.ok(nearby(x + dx, z + dz).d > 8)
      assert.ok(Math.abs(ground(x + dx, z + dz) - lookout.level) < 0.18)
    }
})

test('the lookout can see the river mouth and both village pier ends through the forest', () => {
  const [, x, z] = views[3]
  const eye = ground(x, z) + 2.3 / meters
  const trees = forest(new Planting())
  const targets = villagePiers.map((p) => [p.x, p.end])
  targets.push([river(838), 838])
  for (const [u, v] of targets) {
    for (let i = 1; i < v - z; i++) {
      const t = i / (v - z)
      assert.ok(ground(x + t * (u - x), z + i) < eye * (1 - t))
    }
    for (const tree of trees) {
      const t = (tree.z - z) / (v - z)
      if (t <= 0 || t >= 1 || Math.abs(tree.x - x - t * (u - x)) > 0.21 * tree.h) continue
      assert.ok(tree.y + tree.h < eye * (1 - t), 'blocked by tree at ' + [tree.x, tree.z])
    }
  }
})
