import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drivingInput } from '../src/input.ts'

test('keyboard throttle can be feathered during a steering reversal', () => {
  const keys = new Set(['KeyW', 'KeyD'])
  assert.equal(drivingInput(keys).throttle, 1)
  keys.add('ShiftLeft')
  keys.delete('KeyD')
  keys.add('KeyA')
  assert.deepEqual(drivingInput(keys), { throttle: 0.7, steer: -1, brake: false, handbrake: false })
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
  assert.equal(drivingInput(new Set(), { ...pad, axes: [0.02] }).steer, 0)
})
