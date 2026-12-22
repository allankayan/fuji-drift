import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drive, spawn, step } from '../src/driving.ts'
import { renderCar } from '../src/chase.ts'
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
      assert.deepEqual(frame.car, car)
    }
    assert.equal(braked, profile.id !== 'lift-only')
    assert.ok(wrap(lap.sample(lap.seconds + 1).car.s) * meters < 1)
    assert.deepEqual(lap.sample(37.25), corner)
  })
}

test('seeking in either direction interpolates across checkpoint boundaries with the ending input', () => {
  const lap = recordLap(replays[0])
  const snapshots = Array.from({ length: 42 }, (_, tick) => lap.sample(tick * step))
  for (const tick of [39, 7, 8, 23, 0, 15, 7]) {
    const time = (tick + .5) * step
    const before = snapshots[tick], after = snapshots[tick + 1]
    assert.deepEqual(lap.sample(time), {
      car: renderCar(before.car, after.car, time / step - tick),
      input: after.input
    })
  }
})
