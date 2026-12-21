import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drivingInput } from '../src/input.ts'

test('either Shift key fires nitro without reducing throttle during a steering reversal', () => {
  const keys = new Set(['KeyW', 'KeyD'])
  assert.equal(drivingInput(keys).throttle, 1)
  keys.delete('KeyD')
  keys.add('KeyA')
  for (const shift of ['ShiftLeft', 'ShiftRight']) {
    keys.add(shift)
    assert.deepEqual(drivingInput(keys), { throttle: 1, steer: -1, brake: false, handbrake: false, nitro: true })
    keys.delete(shift)
  }
  keys.add('KeyZ')
  assert.equal(drivingInput(keys).throttle, 0.7)
  assert.equal(drivingInput(keys).nitro, false)
})

test('standard gamepad trigger and stick preserve partial inputs and ignore stick drift', () => {
  const buttons = Array.from({ length: 8 }, () => ({ value: 0, pressed: false }))
  buttons[6].value = 0.32
  buttons[7].value = 0.54
  const pad = { axes: [-0.55], buttons } as Gamepad
  const input = drivingInput(new Set(), pad)
  assert.ok(Math.abs(input.steer + 0.5) < 1e-8)
  assert.equal(input.throttle, 0.54)
  assert.equal(input.brake, 0.32)
  buttons[6].value = 0.02
  assert.equal(drivingInput(new Set(), pad).brake, false)
  assert.equal(drivingInput(new Set(['KeyS']), pad).brake, true)
  buttons[0].pressed = true
  assert.ok(drivingInput(new Set(), pad).handbrake)
  buttons[5].pressed = true
  assert.ok(drivingInput(new Set(), pad).nitro)
  assert.equal(drivingInput(new Set(), { ...pad, axes: [0.02] }).steer, 0)
})
