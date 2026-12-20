import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drive, spawn, step } from '../src/driving.ts'
import { bridges, frame, length, meters, moisture, wrap } from '../src/map.ts'
import { recordLap, replays } from '../src/replay.ts'

const controls = { steer: 0, brake: false, throttle: false, handbrake: false }
const station = (m: number) => wrap(-m / meters)

test('drainage leaves open stretches firm and sheltered stream approaches muddy', () => {
  function wetness(m: number) {
    const { x, z } = frame(station(m)).p
    return moisture(x, z)
  }
  for (const m of [500, 700, 1000, 1300, 3250]) assert.ok(wetness(m) < 0.25)
  for (const m of [1800, 2400, 2700, 2800, 2900]) assert.ok(wetness(m) > 0.51)
  for (let s = 0; s < length; s++) {
    const { x, z } = frame(s).p
    assert.ok(moisture(x, z) >= 0 && moisture(x, z) <= 1)
  }
})

test('a clean car stays clean while parked or driving on hard surfaces', () => {
  for (const s of [0, ...bridges.map(b => b.s), station(2800)]) {
    const car = spawn(s)
    if (s !== station(2800)) car.forward = 14
    for (let tick = 0; tick < 0.5 / step; tick++) drive(car, controls)
    assert.equal(car.mudLeft, 0)
    assert.equal(car.mudRight, 0)
  }
})

test('mud builds faster on damp clay and slides throw it to one side', () => {
  const deposit = (m: number, sideways: number) => {
    const car = spawn(station(m))
    car.forward = 20
    car.sideways = sideways
    drive(car, controls)
    return car
  }
  const warm = deposit(900, 0)
  const wet = deposit(2800, 0)
  const left = deposit(2800, 6)
  const right = deposit(2800, -6)
  assert.ok(warm.mudLeft > 0 && wet.mudLeft > 3 * warm.mudLeft)
  assert.ok(left.mudLeft > left.mudRight && left.mudRight > wet.mudRight)
  assert.ok(right.mudRight > right.mudLeft)
})

test('a replay seek restores both sides of the car exactly, including the clean start', () => {
  const lap = recordLap(replays[0])
  const first = lap.sample(25.413).car
  const end = lap.sample(lap.seconds).car
  for (const side of ['mudLeft', 'mudRight'] as const) {
    assert.ok(first[side] > 0 && first[side] < end[side] && end[side] < 1)
    assert.equal(lap.sample(0).car[side], 0)
    assert.equal(lap.sample(25.413).car[side], first[side])
  }
})
