import { test } from 'node:test'
import assert from 'node:assert/strict'
import { slip, step } from '../src/driving.ts'
import { drivers, simulateLap } from '../src/laps.ts'
import { frame, meters, surface } from '../src/map.ts'

for (const liftOnly of [false, true]) {
  const style = liftOnly ? 'lifting off' : 'braking'
  test('delayed, imprecise steering stays manageable when ' + style, () => {
    const laps = [1, 2, 3, 4, 5].map(seed => simulateLap(drivers.beginner, seed, liftOnly))
    for (const lap of laps) {
      assert.ok(lap.average > 70, 'slowed to a crawl')
      assert.ok(lap.wide < 6, 'spent too long at the edge')
      assert.ok(lap.contacts <= 2, 'repeated impacts')
    }
    assert.ok(laps.filter(lap => !lap.contacts).length >= 3, 'too few clean laps')
  })
}

test('full-lock keyboard taps still allow a beginner to finish at speed', () => {
  // Wait for a noticeable error, then send only -1, 0 or +1 for each decision.
  const deadband = 0.15
  const keyboard = { ...drivers.beginner, deadband, gain: 1 / deadband }
  const laps = [1, 2, 3, 4, 5].map(seed => simulateLap(keyboard, seed))
  assert.ok(laps.every(lap => lap.average > 70 && lap.contacts <= 2 && lap.wide < 6))
  assert.ok(laps.filter(lap => !lap.contacts).length >= 3)
})

test('the experienced replay takes gravel turns without constant corrections or sustained drift', () => {
  let direction = 0, reversals = 0, quick = 0
  let time = 0, lastReversal = -Infinity
  let cornering = 0, drifting = 0
  simulateLap(drivers.experienced, 1, false, (car, input) => {
    time += step
    const sign = Math.sign(input.steer)
    if (sign && direction && sign !== direction) {
      reversals++
      if (time - lastReversal < 0.35) quick++
      lastReversal = time
    }
    if (sign) direction = sign
    if (surface(car.s) !== 'Gravel') return
    // At least ~11 degrees of change in road heading over 20 metres.
    const a = frame(car.s - 10 / meters).dir
    const b = frame(car.s + 10 / meters).dir
    const turn = a.x * b.z - a.z * b.x
    if (Math.abs(turn) < 0.2) return
    cornering += step
    if (Math.abs(slip(car)) >= Math.PI / 20) drifting += step
  })
  assert.ok(reversals < 50 && quick < 5)
  assert.ok(cornering > 50 && drifting < 0.1 * cornering)
})

test('precise steering and braking allow clean fast laps', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const lap = simulateLap(drivers.experienced, seed)
    assert.equal(lap.contacts, 0)
    assert.ok(lap.average > 95 && lap.peak > 135)
    assert.ok(lap.wide < 3)
  }
})
