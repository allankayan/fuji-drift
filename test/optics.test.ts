import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RedFormat, Vector4 } from 'three'
import { lensDust, lensPersistence } from '../src/optics.ts'

test('exposure and flare smoothing follow elapsed time across frame rates', () => {
  const full = lensPersistence(1/30, false, new Vector4())
  const half = lensPersistence(1/60, false, new Vector4())
  assert.ok(half.multiply(half).sub(full).lengthSq() < 1e-20)
  // Gain rises slowly in the shade and falls faster in a clearing.
  // Glints respond faster than the surrounding haze.
  assert.ok(1 > full.x && full.x > full.y && full.y > full.w && full.w > full.z && full.z > 0)
  assert.deepEqual(lensPersistence(0, false, full).toArray(), [1, 1, 1, 1])
  assert.deepEqual(lensPersistence(0, true, full).toArray(), [0, 0, 0, 0])
})

test('the glass mask stays fixed and fits in a single 128 KiB channel', () => {
  const a = lensDust(), b = lensDust()
  assert.equal(a.format, RedFormat)
  assert.equal(a.generateMipmaps, false)
  assert.equal(a.image.data.byteLength, 128 * 1024)
  assert.deepEqual(a.image.data, b.image.data)
  assert.ok(a.image.data.some(x => x > 100))
  assert.ok(a.image.data.filter(x => x === 0).length > a.image.data.length / 2)
})
