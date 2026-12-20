import { test } from 'node:test'
import assert from 'node:assert/strict'
import { frame, ground, millApproach, millStacks, moisture, nearby, surface } from '../src/map.ts'
import { forest, Planting } from '../src/planting.ts'

test('the timber stacks sit on level pads clear of the road and the trees', () => {
  const trees = forest(new Planting())
  for (const { x, z, yaw, length, diameter } of millStacks) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const halfWidth = diameter * 3.5
    for (const t of trees) {
      const along = (t.x - x) * c - (t.z - z) * s
      const across = (t.x - x) * s + (t.z - z) * c
      assert.ok(Math.abs(along) > length / 2 + 1 || Math.abs(across) > halfWidth + 1)
    }
    const base = ground(x, z)
    for (const side of [-1, 1]) {
      for (let i = -10; i <= 10; i++) {
        const u = (length * i) / 20,
          v = side * halfWidth
        const a = x + u * c + v * s,
          b = z - u * s + v * c
        assert.ok(nearby(a, b).d > 7.5)
        assert.ok(Math.abs(ground(a, b) - base) < diameter / 4)
      }
    }
  }
})

test('the approach stays dry across both wheel tracks through the timber yard', () => {
  for (let i = 0; i <= 60; i++) {
    const s = millApproach + i
    assert.equal(surface(s), 'Gravel')
    for (const d of [-3, 0, 3]) {
      const { x, z } = frame(s).offset(d)
      assert.ok(moisture(x, z) < 0.25)
    }
  }
})
