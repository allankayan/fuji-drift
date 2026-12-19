import { test } from 'node:test'
import assert from 'node:assert/strict'
import { downhillStart, drivingPose, practiceStart } from '../src/chase.ts'
import { type Car, type Input, drive, slip, spawn, step } from '../src/driving.ts'
import { at, bridges, frame, length, meters, nearby } from '../src/map.ts'

function run(car: Car, seconds: number, controls: Partial<Input>) {
  const input = { throttle: false, brake: false, steer: 0, handbrake: false, ...controls }
  for (let i = 0; i < Math.round(seconds / step); i++) drive(car, input)
}

test('at rest on a grade, braking to a stop, reversing and driving away', () => {
  const car = spawn(downhillStart)
  run(car, 1, { steer: 1 })
  assert.equal(car.forward, 0)
  assert.equal(car.roll, 0)
  run(car, 1.5, { throttle: true })
  assert.ok(car.forward > 10)
  run(car, 1.2, { brake: true })
  assert.equal(car.forward, 0)
  run(car, 1, { brake: true })
  assert.ok(car.forward < -1)
  run(car, 1, { throttle: true })
  assert.ok(car.forward > 1)
})

test('steering and momentum determine the path, with stronger braking on asphalt', () => {
  const asphalt = spawn(0)
  const gravel = spawn(790 / meters)
  asphalt.forward = gravel.forward = 20
  run(asphalt, 0.6, { brake: true })
  run(gravel, 0.6, { brake: true })
  assert.ok(asphalt.forward < gravel.forward)
  const car = spawn(0)
  const yaw = car.yaw
  run(car, 3.5, { throttle: true })
  assert.equal(car.yaw, yaw)
  const left = { ...car }
  run(left, 0.5, { steer: -1 })
  run(car, 0.5, { steer: 1 })
  assert.ok(left.yaw < yaw && car.yaw > yaw)
  assert.ok(Math.hypot(car.x - left.x, car.z - left.z) * meters > 1)
})

test('a handbrake tap starts a sustained gravel drift and countersteer catches it', () => {
  const car = spawn(practiceStart)
  run(car, 2.2, { throttle: true })
  const rear = car.rearSpin
  const corner = { throttle: true, steer: 1 }
  run(car, 0.3, { ...corner, handbrake: true })
  assert.equal(car.rearSpin, rear)
  assert.ok(car.frontSpin < rear)
  run(car, 0.65, corner)
  for (let i = 0; i < 7; i++) {
    run(car, 0.1, corner)
    assert.ok(slip(car) > 0.24 && slip(car) < 0.5)
    assert.ok(nearby(car.x, car.z).d < 4)
    const { direction, trailing, normal } = drivingPose(car)
    assert.ok(Math.abs(direction.dot(normal)) < 1e-6)
    assert.ok(direction.angleTo(trailing) > 0.2)
  }
  const coasting = { ...car }
  run(coasting, 0.4, {})
  run(car, 0.4, { throttle: true, steer: -1 })
  assert.ok(slip(coasting) > slip(car))
  run(car, 0.65, { throttle: true })
  assert.ok(Math.abs(slip(car)) < 0.05 && car.forward > 15)
})

test('bridge rails stop the car on both sides of both decks', () => {
  for (const { s } of bridges) {
    for (const side of [-1, 1]) {
      const car = spawn(s)
      car.yaw += (side * Math.PI) / 2
      car.forward = 25
      run(car, 0.2, {})
      assert.ok(nearby(car.x, car.z).d + 2.3 / meters < 6)
      assert.ok(car.forward <= 0)
    }
  }
})

test('a complete lap using only digital controls stays inside the road and wraps', () => {
  const car = spawn(0)
  // Test driver looks 12 m ahead, aiming for 43 km/h with 15 inputs per second.
  for (let i = 0; i < 15 * 320; i++) {
    const p = at(car.s + 12 / meters)
    const bearing = Math.atan2(p.x - car.x, car.z - p.z)
    const error = Math.sin(bearing - car.yaw + slip(car) * 0.45 - car.yawRate * 0.105)
    const previous = car.s
    run(car, 1 / 15, {
      steer: Math.abs(error) > 0.024 ? Math.sign(error) : 0,
      throttle: car.forward < 12,
      brake: car.forward > 13.5
    })
    assert.ok(nearby(car.x, car.z).d < 3, 'off line at ' + car.s * meters)
    if (previous > length - 5 && car.s < 5) {
      assert.ok(drivingPose(car).direction.dot(frame(0).dir) > 0.99)
      return
    }
  }
  assert.fail('lap did not finish')
})
