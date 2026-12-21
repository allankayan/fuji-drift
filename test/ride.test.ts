import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drive, spawn, step } from '../src/driving.ts'
import { contacts, relief, suspend, tireHeight, wheelSteer } from '../src/ride.ts'
import { bridges, frame, length, meters, nearby } from '../src/map.ts'
import { idle } from '../src/powertrain.ts'
import { renderCar } from '../src/chase.ts'
import { drivers, simulateLap } from '../src/laps.ts'

const gas = { throttle: 1, brake: false, steer: 0, handbrake: false }

test('road relief meets at the lap seam and tires rise on the steel nosings', () => {
  for (const x of [-4, 0, 1.8]) {
    assert.equal(Math.abs(relief(0, x) - relief(length, x)), 0)
    for (const { s, half } of bridges) {
      assert.equal(tireHeight(s, x), 0)
      for (const side of [-1, 1]) assert.equal(tireHeight(s + side * half, x), 0.014)
    }
  }
})

test('contact patches track the road under a rotated chassis, including in reverse', () => {
  const s = nearby(1312.5, 447.3).s
  const { p, dir } = frame(s)
  const yaw = Math.atan2(dir.x, -dir.z)
  const wheels = contacts(s, p.x, p.z, yaw)
  const back = contacts(s, p.x, p.z, yaw + Math.PI)
  const cross = contacts(s, p.x, p.z, yaw + Math.PI / 2)
  assert.ok(Math.abs(wheels.fl - back.rr) < 0.001)
  assert.ok(Math.abs(wheels.fr - back.rl) < 0.001)
  assert.ok(Math.abs(cross.fl - tireHeight(s + 0.74 / meters, 1.3325 / meters)) < 1e-8)
  assert.notEqual(wheels.rl, wheels.rr)
})

test('inside wheel turns more tightly and rear differential stops on handbrake', () => {
  assert.ok(wheelSteer(0.46, -1) > wheelSteer(0.46, 1))
  assert.equal(wheelSteer(0.28, 1), -wheelSteer(-0.28, -1))
  const car = spawn(0)
  car.forward = 13
  for (let i = 0; i < 26; i++) drive(car, { ...gas, steer: 1, handbrake: true })
  assert.equal(car.rearSpin, 0)
  assert.equal(car.rearDiff, 0)
  assert.ok(car.frontDiff > 0)
})

test('an upshift drops engine speed and keeps the chassis and wheel travel continuous', () => {
  const car = spawn(0)
  assert.equal(car.rpm, idle)
  let peak = idle
  for (let i = 0; i < 3 / step && car.gear === 1; i++) {
    drive(car, gas)
    peak = Math.max(peak, car.rpm)
  }
  assert.equal(car.gear, 2)
  assert.ok(car.shiftTime > 0 && car.boost > 0.7)
  const first = { ...car }
  for (let i = 0; i < 0.22 / step; i++) drive(car, gas)
  assert.ok(car.rpm < peak - 950 && car.forward > first.forward)
  const pose = renderCar(first, car, 0.5)
  for (const key of ['fl', 'rr', 'heave', 'pitch', 'rake', 'rpm'] as const)
    assert.ok(Math.abs(pose[key] - (car[key] + first[key]) / 2) < 1e-8)
})

test('acceleration lifts the nose half as much as equal braking dips it', () => {
  const accelerating = spawn(0)
  const braking = spawn(0)
  for (let i = 0; i < 0.5 / step; i++) {
    suspend(accelerating, step, 0, 10, 0)
    suspend(braking, step, 0, -10, 0)
    assert.equal(accelerating.pitch, -0.5 * braking.pitch)
  }
  assert.ok(braking.pitch < -0.04)
})

test('suspension filters wheel travel and stays within the stops on a timed lap', () => {
  let prev = spawn(0)
  let travel = 0,
    sprung = 0,
    compression = 0,
    dip = 0,
    crest = 0
  simulateLap(drivers.experienced, 1, false, (car) => {
    travel += Math.abs(car.fl - prev.fl)
    sprung += Math.abs(car.heave - prev.heave)
    compression = Math.max(compression, Math.abs(car.fl - car.heave - car.pitch * 1.33 + car.roll * 0.74))
    dip = Math.max(dip, car.verticalLoad - 1)
    crest = Math.min(crest, car.verticalLoad - 1)
    prev = { ...car }
  })
  assert.ok(sprung < travel * 0.6 && sprung > 0)
  assert.ok(compression > 0.04 && compression < 0.15)
  assert.ok(dip > 0.12 && crest < -0.12)
})
