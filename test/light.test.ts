import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { daylight, goldenHour, skylight, sunDirection } from '../src/daylight.ts'
import { canopyShade, castShade, forestShadow, projectCrown, valley } from '../src/light.ts'

test('the sky stays aligned with the shadow light through clearings and open ground', () => {
  const expected = sunDirection.clone().normalize()
  for (const [x, z, warmth] of [[365, 327, 0], [156, 216, 0], [891, 747, 1], [459, 902, 0]]) {
    daylight(new Vector3(x, 0, z), true)
    const sky = new Vector3().copy(skylight.value)
    assert.ok(sky.distanceTo(expected) < 1e-12)
    assert.equal(goldenHour.value, warmth)
  }
})

test('overlapping crowns darken the ground gradually without wrapping at the field edge', () => {
  const { data, width } = canopyShade.image
  const centre = 240 * width
  castShade(-240, 0, 4, 0.5)
  assert.equal(data[centre], 128)
  assert.ok(data[centre + 2] > 0 && data[centre + 2] < data[centre])
  assert.equal(data[centre + 4], 0)
  assert.equal(data[centre - 1], 0)
  castShade(-240, 0, 4, 0.5)
  assert.equal(data[centre], 192)
})

test('distant crown shadows follow the sunlight through changes in receiver height', () => {
  const { data, width } = forestShadow.image
  const sx = sunDirection.x / sunDirection.y, sz = sunDirection.z / sunDirection.y
  const shadow = (x: number, y: number, z: number, channel = 0) =>
    data[2 * (Math.round(x + 432 - y * sx) + width * Math.round(z + 480 - y * sz)) + channel]
  projectCrown(380, 54, 380, 30, true)
  // Both receivers are on the same ray from the centre of the cedar.
  const under = shadow(380 - 18 * sx, 54, 380 - 18 * sz)
  assert.ok(under > 100)
  assert.equal(under, shadow(380 - 9 * sx, 63, 380 - 9 * sz))
  const height = shadow(380 - 18 * sx, 54, 380 - 18 * sz, 1) * 340 / 255
  assert.ok(height > 67 && height < 86)
  assert.equal(shadow(380, 54, 380), 0)
  const before = shadow(380 - 12 * sx, 54, 380 - 12 * sz)
  projectCrown(380, 54, 380, 30, true)
  assert.ok(shadow(380 - 12 * sx, 54, 380 - 12 * sz) > before)
  // A lower tree on the same ray adds coverage without lowering the canopy.
  projectCrown(380 - 24 * sx, 30, 380 - 24 * sz, 30, true)
  assert.equal(shadow(380 - 18 * sx, 54, 380 - 18 * sz, 1) * 340 / 255, height)
  projectCrown(-420, 0, 0, 24, false)
  assert.ok(shadow(-432, 0, -16) > 0)
  assert.equal(shadow(-433, 0, -16), 0)
})

test('the forest mist clears at the lake, eastern farms and the opening onto Fuji', () => {
  const fog = (x: number, z: number) => valley(new Vector3(x, 0, z))
  assert.equal(fog(173, 232), 0)
  assert.ok(fog(193, 232) > 0 && fog(193, 232) < 1)
  assert.equal(fog(213, 232), 1)
  assert.equal(fog(173, 610), 0)
  assert.equal(fog(815, 300), 0)
})
