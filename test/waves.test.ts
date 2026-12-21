import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RepeatWrapping } from 'three'
import { waveTile } from '../src/waves.ts'

test('wave slopes follow the height field across both tile seams', () => {
  const tile = waveTile()
  assert.equal(tile.wrapS, RepeatWrapping)
  assert.equal(tile.wrapT, RepeatWrapping)
  const { data, width, height } = tile.image
  const elevation = (x: number, z: number) => {
    const i = (x + width) % width + ((z + height) % height) * width
    return (data[4 * i + 2] - 128) / 10
  }
  // Compare the packed analytic slopes to centred differences over one
  // period. Quantisation and short wavelengths introduce a small error.
  let error = 0, energy = 0
  for (let z = 0; z < height; z++) {
    for (let x = 0; x < width; x++) {
      const i = 4 * (x + z * width)
      const dx = (elevation(x + 1, z) - elevation(x - 1, z)) * width / (4 * Math.PI)
      const dz = (elevation(x, z + 1) - elevation(x, z - 1)) * height / (4 * Math.PI)
      error += (data[i] - 128 - dx) ** 2 + (data[i + 1] - 128 - dz) ** 2
      energy += dx ** 2 + dz ** 2
    }
  }
  assert.ok(error < .01 * energy)
})
