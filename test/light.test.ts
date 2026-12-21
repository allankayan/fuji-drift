import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { daylight, goldenHour, skylight, sunDirection } from '../src/daylight.ts'
import { canopyShade, castShade, valley } from '../src/light.ts'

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

test('the forest mist clears at the lake, eastern farms and the opening onto Fuji', () => {
  const fog = (x: number, z: number) => valley(new Vector3(x, 0, z))
  assert.equal(fog(173, 232), 0)
  assert.ok(fog(193, 232) > 0 && fog(193, 232) < 1)
  assert.equal(fog(213, 232), 1)
  assert.equal(fog(173, 610), 0)
  assert.equal(fog(815, 300), 0)
})
