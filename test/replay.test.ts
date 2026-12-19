import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drive, spawn, step } from '../src/driving.ts'
import { meters, wrap } from '../src/map.ts'
import { recordLap, replays } from '../src/replay.ts'

for (const profile of replays) {
  test(profile.name + ' replay follows the physics from rest to the finish', () => {
    const lap = recordLap(profile)
    const car = spawn(0)
    assert.deepEqual(lap.sample(0).car, car)
    const corner = lap.sample(37.25)
    let braked = false
    for (let tick = 1; tick <= Math.round(lap.seconds / step); tick++) {
      const frame = lap.sample(tick * step)
      drive(car, frame.input)
      braked ||= frame.input.brake
      assert.ok(Math.abs(frame.car.x - car.x) < 1e-6 && Math.abs(frame.car.z - car.z) < 1e-6)
      assert.ok(Math.abs(frame.car.cameraYaw - car.cameraYaw) < 1e-6)
    }
    assert.equal(braked, profile.id !== 'lift-only')
    assert.ok(wrap(-lap.sample(lap.seconds + 1).car.s) * meters < 1)
    assert.deepEqual(lap.sample(37.25), corner)
  })
}
