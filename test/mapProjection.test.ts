import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector2 } from 'three'
import { length } from '../src/map.ts'
import { course, mapWidth, mapHeight, mapPoint, pickRoad } from '../src/mapProjection.ts'

test('the entire circuit clears the feathered edges of the photograph', () => {
  for (const point of course) {
    assert.ok(point.x > .07 * mapWidth && point.x < .93 * mapWidth)
    assert.ok(point.y > .10 * mapHeight && point.y < .90 * mapHeight)
  }
  assert.deepEqual(mapPoint(0), mapPoint(length))
})

test('the projected road selects the correct station around both hairpins and the lap seam', () => {
  for (let s = 0; s < length; s += 3.7) {
    const picked = pickRoad(mapPoint(s), 22)
    assert.ok(picked !== undefined && Math.abs(picked - s) < .1, String(s))
  }
  assert.equal(pickRoad(new Vector2(0, 0), 22), undefined)
  assert.equal(pickRoad(new Vector2(mapWidth / 2, mapHeight / 2), 80), undefined)
})
