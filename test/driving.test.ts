import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drivingPose, linkStart, practiceStart } from '../src/chase.ts'
import { type Car, type Input, drive, slip, spawn, step } from '../src/driving.ts'
import { afterfire } from '../src/powertrain.ts'
import { at, bridgeClearance, bridges, frame, length, meters, nearby, rails, retainingWalls, shrinePoint } from '../src/map.ts'

function run(car: Car, seconds: number, controls: Partial<Input>) {
  const input = { throttle: false, brake: false, steer: 0, handbrake: false, ...controls }
  let hit = false
  for (let i = 0; i < Math.round(seconds / step); i++) {
    if (drive(car, input)) hit = true
  }
  return hit
}

test('a loaded upshift or sharp lift burns one short charge in the exhaust', () => {
  const car = spawn(0)
  run(car, 1.9, { throttle: true })
  assert.equal(afterfire(car), 0)
  const lift = { ...car }
  run(lift, .06, {})
  assert.ok(afterfire(lift) > 0)
  for (let i = 0; i < 60 && car.gear === 1; i++) run(car, step, { throttle: true })
  assert.equal(car.gear, 2)
  assert.equal(afterfire(car), 0)
  run(car, .06, { throttle: true })
  assert.ok(afterfire(car) > afterfire(lift))
  for (const state of [car, lift]) {
    run(state, .12, {})
    for (let i = 0; i < 120; i++) {
      assert.equal(afterfire(state), 0)
      run(state, step, {})
    }
  }
})

test('low revs, low boost and partial throttle changes leave the exhaust dark', () => {
  const car = spawn(0)
  run(car, 1.2, { throttle: true })
  const low = { ...car }
  run(car, .7, { throttle: true })
  const unboosted = { ...car, boost: 0 }
  for (let i = 0; i < 24; i++) {
    run(low, step, {})
    run(unboosted, step, {})
    run(car, step, { throttle: .7 })
    assert.equal(afterfire(low) + afterfire(unboosted) + afterfire(car), 0)
  }
})

test('at rest on a grade, braking to a stop, reversing and driving away', () => {
  const car = spawn(nearby(1312.5, 447.3).s, 'clockwise')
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

test('three seconds driving the wrong way resets in place facing the original direction', () => {
  for (const direction of ['clockwise', 'counterclockwise'] as const) {
    const car = spawn(0, direction, frame(0).offset(2))
    car.yaw += Math.PI
    car.forward = 5
    car.mudLeft = 0.4
    const controls = { throttle: 0.25 }
    assert.equal(run(car, 3 - step, controls), false)
    assert.ok(car.forward > 5 && !car.recovered)

    // Let an identical car finish this tick without recovery to check the
    // exact position, including lateral offset and the lap seam.
    const moving = { ...car, wrongWayTicks: 0 }
    run(moving, step, controls)
    run(car, step, controls)
    assert.ok(car.recovered)
    assert.deepEqual([car.x, car.z, car.s], [moving.x, moving.z, moving.s])
    assert.equal(car.yaw, spawn(car.s, direction).yaw)
    assert.equal(car.cameraYaw, car.yaw)
    assert.deepEqual([car.forward, car.sideways, car.yawRate, car.wrongWayTicks], [0, 0, 0, 0])
    assert.equal(car.mudLeft, 0.4)
    run(car, 0.5, { throttle: true })
    assert.ok(!car.recovered && car.forward > 0)
  }
})

test('brief reversing is allowed and stopping clears the wrong-way timer', () => {
  const car = spawn(0)
  run(car, 2, { brake: true })
  assert.ok(car.forward < -4 && car.wrongWayTicks > 0)
  run(car, 1.3, { handbrake: true })
  assert.equal(car.forward, 0)
  assert.equal(car.wrongWayTicks, 0)
  run(car, 3, { brake: true })
  assert.ok(car.forward < -7)
  for (let i = 0; i < 1 / step && !car.recovered; i++) run(car, step, { brake: true })
  assert.ok(car.recovered && car.forward === 0)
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

function enterSlide() {
  const car = spawn(practiceStart, 'clockwise')
  // The slide must come from the handbrake alone, without a rail impact.
  assert.equal(run(car, 2.2, { throttle: true }), false)
  const rear = car.rearSpin
  assert.equal(run(car, 0.25, { throttle: true, steer: 1, handbrake: true }), false)
  assert.equal(car.rearSpin, rear)
  assert.ok(car.frontSpin < rear)
  assert.equal(run(car, 0.55, { throttle: true, steer: 1 }), false)
  assert.ok(slip(car) > 0.4)
  return car
}

test('a short nitro burst pulls a wide drift inward along the nose while countersteering', () => {
  const entry = enterSlide()
  const { x, z } = frame(entry.s).offset(-4.5)
  const normal = { ...entry, x, z }
  const boosted = { ...normal }
  const controls = { throttle: true, steer: -0.55 }
  assert.equal(run(normal, 0.4, controls), false)
  assert.equal(run(boosted, 0.4, { ...controls, nitro: true }), false)
  assert.ok(boosted.forward > normal.forward + 4)
  assert.ok((nearby(normal.x, normal.z).d - nearby(boosted.x, boosted.z).d) * meters > 0.3)
  assert.ok(slip(boosted) > 0.3 && boosted.wheelAngle < 0)
  run(boosted, step, controls)
  assert.equal(boosted.nitroTicks, 0)
  assert.ok(boosted.cooldownTicks > 0)
  run(boosted, step, { ...controls, nitro: true })
  assert.equal(boosted.nitroTicks, 0)
})

test('releasing Shift immediately stops thrust and preserves the momentum already gained', () => {
  const car = spawn(0)
  run(car, 0.5, { nitro: true })
  const before = car.forward
  const held = { ...car }
  run(car, step, {})
  run(held, step, { nitro: true })
  assert.ok(held.forward > before)
  assert.ok(car.forward < before && car.forward > before - 0.1)
  assert.equal(car.nitroTicks, 0)
  assert.ok(car.cooldownTicks > 0)
})

test('nitro cuts out after two seconds, cools for five and requires a fresh press', () => {
  const car = spawn(0)
  const boost = { nitro: true }
  run(car, 2, boost)
  assert.equal(car.nitroTicks * step, 2)
  assert.ok(car.forward > 20)
  run(car, step, boost)
  assert.equal(car.nitroTicks, 0)
  assert.equal(car.cooldownTicks, 5 / step - 1)
  run(car, 5, boost)
  assert.equal(car.cooldownTicks, 0)
  assert.equal(car.nitroTicks, 0)
  run(car, step, {})
  run(car, step, boost)
  assert.equal(car.nitroTicks, 1)
})

test('nitro works with the handbrake during a slide and cuts out on the foot brake', () => {
  const car = enterSlide()
  const normal = { ...car }
  run(normal, 0.15, { handbrake: true })
  run(car, 0.15, { handbrake: true, nitro: true })
  assert.ok(car.forward > normal.forward + 1)
  run(car, step, { brake: true, nitro: true })
  assert.equal(car.nitroTicks, 0)
  assert.ok(car.cooldownTicks > 0)
})

test('an unchecked handbrake slide carries momentum through broadside in both directions', () => {
  for (const steer of [-1, 1]) {
    const car = spawn(0)
    car.forward = 25
    const controls = { steer, throttle: true, handbrake: true }
    assert.equal(run(car, 0.8, controls), false)
    assert.ok(steer * slip(car) > 1.2 && steer * car.sideways < -14)
    assert.equal(run(car, 0.4, controls), false)
    assert.ok(steer * slip(car) > 2.4 && car.forward < -10)
    // The car is facing backwards but its momentum still carries it down the course.
    assert.equal(car.wrongWayTicks, 0)
  }
})

test('a short correction under hard braking settles without opposite lock at 144 km/h', () => {
  const car = spawn(nearby(484, 138).s, 'clockwise')
  car.forward = 40
  car.gas = 1
  assert.equal(run(car, 0.3, { steer: 1, brake: true }), false)
  assert.ok(car.yawRate > 0.35 && Math.abs(slip(car)) < 0.15)
  assert.equal(run(car, 0.5, { brake: true }), false)
  assert.ok(Math.abs(car.yawRate) < 0.08 && Math.abs(slip(car)) < 0.05)
})

test('power opens the drift and easing off restores rear traction with the same countersteer', () => {
  const entry = enterSlide()
  const angles = [0, 0.7, 0.85, 1].map((throttle) => {
    const car = { ...entry }
    run(car, 0.9, { throttle, steer: -0.55 })
    assert.ok(car.wheelAngle < 0 && nearby(car.x, car.z).d < 4)
    return slip(car)
  })
  assert.ok(angles[0] < angles[1] && angles[1] < angles[2] && angles[2] < angles[3])
  assert.ok(angles[3] - angles[0] > 0.25)
})

test('the driver supplies opposite lock, and lifting catches a slide', () => {
  const car = enterSlide()
  const neutral = { ...car }
  run(neutral, 0.6, { throttle: true })
  assert.equal(neutral.wheelAngle, 0)
  run(car, 0.6, { throttle: true, steer: -1 })
  assert.ok(car.wheelAngle < 0 && car.yawRate < 0)
  assert.ok(slip(car) < slip(neutral) - 0.2)
  run(neutral, 1.4, {})
  assert.ok(Math.abs(slip(neutral)) < 0.05)
})

test('lateral position on the same road never changes the tire forces', () => {
  const car = enterSlide()
  const { offset } = frame(car.s)
  const states = [-3.5, 0, 3.5].map((d) => {
    const { x, z } = offset(d)
    const copy = { ...car, x, z }
    drive(copy, { steer: 1, throttle: 1, handbrake: false, brake: false })
    return [copy.forward, copy.sideways, copy.yawRate, copy.wheelAngle]
  })
  assert.deepEqual(states[0], states[1])
  assert.deepEqual(states[1], states[2])
})

test('grip and drag match the road all the way to physical barriers', () => {
  function check(s: number, side: number, edge: number) {
    const center = spawn(s)
    center.forward = 20
    center.sideways = -side * 4
    const { x, z } = frame(s).offset(side * (edge - 0.9 / meters - 0.05))
    const outside = { ...center, x, z }
    for (const car of [center, outside]) {
      assert.equal(run(car, step, { brake: 0.4, steer: -side }), false)
    }
    assert.equal(outside.forward, center.forward)
    assert.equal(outside.sideways, center.sideways)
    assert.equal(outside.yawRate, center.yawRate)
  }
  for (const { start, run, side, offset } of rails) check(start + run / 2, side, offset - 0.2)
  for (const { start, run, side } of retainingWalls) check(start + run / 2, side, 8)
  for (const { s } of bridges) for (const side of [-1, 1]) check(s, side, bridgeClearance)
})

test('only the outer strip of open runoff slows the car', () => {
  function speed(d: number) {
    const car = spawn(linkStart, 'clockwise', frame(linkStart).offset(d))
    car.forward = 20
    assert.equal(run(car, step, {}), false)
    return car.forward
  }
  for (const side of [-1, 1]) {
    assert.equal(speed(side * 6.9), speed(0))
    assert.ok(speed(side * 7.7) < speed(0))
  }
})

test('a sliding car can run wider on either open verge before hitting the boundary', () => {
  for (const side of [-1, 1]) {
    const car = spawn(linkStart)
    const { x, z } = frame(car.s).offset(side * 6.2)
    car.x = x
    car.z = z
    car.yaw -= side * Math.PI / 6
    car.forward = 15
    car.sideways = side * 13
    // The trailing corner is already past the old 8-unit boundary.
    assert.equal(run(car, step, {}), false)
    assert.equal(run(car, 0.3, {}), true)
    assert.ok(car.impact > 0)
  }
})

test('the downhill guardrail and opposite stone wall still stop the car at 8 map units', () => {
  const s = nearby(1312.5, 447.3).s
  for (const side of [-1, 1]) {
    for (const edge of [7.9, 8.1]) {
      const { x, z } = frame(s).offset(side * (edge - 0.9 / meters))
      assert.equal(run({ ...spawn(s), x, z }, step, {}), edge > 8)
    }
  }
})

test('the guardrail protects the drop but leaves the shrine entrance clear', () => {
  const entrance = nearby(...shrinePoint(0, 37)).s
  function touchesRail(s: number) {
    // The outer tires are beyond the rail line but within the open verge.
    const { x, z } = frame(s).offset(-6.4)
    return run({ ...spawn(s), x, z }, step, {})
  }
  assert.ok(touchesRail(entrance - 15))
  for (const across of [-2.5, 0, 2.5]) {
    assert.equal(touchesRail(nearby(...shrinePoint(across, 37)).s), false)
  }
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

for (const target of [12, 18]) {
  test('a full lap with digital controls at a cruising speed of ' + target + ' m/s', () => {
    const car = spawn(0)
    // Test driver looks 12 m ahead with 15 inputs per second.
    for (let i = 0; i < 15 * 320; i++) {
      const p = at(car.s + 12 / meters)
      const bearing = Math.atan2(p.x - car.x, car.z - p.z)
      const error = Math.sin(bearing - car.yaw + slip(car) * 0.45 - car.yawRate * 0.105)
      const previous = car.s
      // Ease off for hairpins, where the old line correction supplied extra grip.
      const speed = target - (target > 12 ? 2 * Math.min(1, Math.abs(car.yawRate)) : 0)
      run(car, 1 / 15, {
        steer: Math.abs(error) > 0.024 ? Math.sign(error) : 0,
        throttle: car.forward < speed,
        brake: car.forward > speed + 1.5
      })
      assert.ok(nearby(car.x, car.z).d < 3, 'off line at ' + car.s * meters)
      if (previous > length - 5 && car.s < 5) {
        assert.ok(drivingPose(car).direction.dot(frame(0).dir) > 0.99)
        return
      }
    }
    assert.fail('lap did not finish')
  })
}

test('responsive launch and fast steering reversal', () => {
  const car = spawn(0)
  run(car, 2.5, { throttle: true })
  assert.ok(car.forward * 3.6 > 80)
  run(car, 0.17, { throttle: true, steer: 1 })
  assert.ok(car.steering > 0.95 && car.yawRate > 0.35)
  run(car, 0.2, { throttle: true, steer: -1 })
  assert.ok(car.steering < -0.5 && car.yawRate < 0)
})

function checkClearance(car: Car) {
  const sin = Math.sin(car.yaw),
    cos = Math.cos(car.yaw)
  for (const end of [-2.3, 2.3])
    for (const side of [-0.89, 0.89]) {
      const x = car.x + (end * sin + side * cos) / meters
      const z = car.z + (side * sin - end * cos) / meters
      assert.ok(nearby(x, z).d < 6, 'road edge at ' + car.s * meters)
    }
}

test('both bumpers clear gravel bends under power with manual countersteer', () => {
  for (const [x, z, steer, speed, catchTime] of [
    [1306.6, 403.6, 1, 80, 0.8],
    [393.4, 312.5, -1, 65, 1],
    [1118.7, 514.7, -1, 65, 0.8]
  ]) {
    const car = spawn(nearby(x, z).s, 'clockwise')
    car.forward = speed / 3.6
    car.gas = 1
    let drifting = 0
    for (let i = 0; i < 2 / step; i++) {
      const t = i * step
      const catchSlide = t >= catchTime
      drive(car, {
        steer: catchSlide ? -0.48 * steer : steer,
        throttle: catchSlide ? 0.7 : 1,
        brake: false,
        handbrake: t < 0.3
      })
      if (slip(car) * steer > 0.22) drifting += step
      checkClearance(car)
    }
    assert.ok(drifting > 1.2)
  }
})

function checkLinkedDrift(car: Car, direction: number, switchTime: number, duration: number) {
  let first = 0,
    second = 0,
    transition = 0
  for (let i = 0; i < duration / step; i++) {
    const t = i * step
    const before = direction * slip(car)
    const steer = t < switchTime ? direction : -direction
    drive(car, { steer, throttle: 1, brake: false, handbrake: t < 0.25 })
    checkClearance(car)
    const angle = direction * slip(car)
    assert.ok(Math.abs(angle - before) < 0.03 && car.forward > 14)
    if (angle > 0.3) first += step
    if (angle < -0.3) second += step
    if (t > switchTime && Math.abs(angle) < 0.12) transition += step
  }
  assert.ok(first > 0.8 && second > 0.4 && transition < 0.2)
}

test('full throttle and steering through the gravel S-bend do not force a drift', () => {
  const car = spawn(linkStart, 'clockwise')
  function hold(seconds: number, steer: number) {
    for (let i = 0; i < Math.round(seconds / step); i++) {
      assert.equal(drive(car, { steer, throttle: true, brake: false, handbrake: false }), false)
      checkClearance(car)
      assert.ok(Math.abs(slip(car)) < 0.12)
    }
  }
  hold(2, 0)
  hold(1.4, 1)
  assert.ok(car.yawRate > 0.4)
  hold(0.9, -1)
  assert.ok(car.yawRate < -0.4 && car.forward > 20)
})

test('a sharp lift in a fast gravel turn rotates the rear, then unwinding restores grip', () => {
  const entry = spawn(linkStart, 'clockwise')
  entry.forward = 32
  entry.gas = 1
  assert.equal(run(entry, 0.3, { steer: 1, throttle: 1 }), false)
  for (const throttle of [0, 0.5, 1]) {
    const car = { ...entry }
    assert.equal(run(car, 0.3, { steer: 1, throttle }), false)
    assert.equal(run(car, 0.3, { steer: 1, throttle: 1 }), false)
    if (throttle === 0) assert.ok(slip(car) > 0.16 && slip(car) < 0.35)
    else assert.ok(Math.abs(slip(car)) < 0.1)
    assert.equal(run(car, 0.7, {}), false)
    assert.ok(Math.abs(slip(car)) < 0.05 && Math.abs(car.yawRate) < 0.1)
  }
})

test('progressive braking slows the car and leaves more steering grip at light pressure', () => {
  const speeds = [0, 0.25, 0.5, 1].map(brake => {
    const car = spawn(linkStart, 'clockwise')
    car.forward = 27
    assert.equal(run(car, 0.7, { steer: 1, brake }), false)
    return { speed: Math.hypot(car.forward, car.sideways), yawRate: car.yawRate }
  })
  for (let i = 1; i < speeds.length; i++) assert.ok(speeds[i].speed < speeds[i - 1].speed)
  assert.ok(speeds[1].yawRate > speeds[3].yawRate)
})

test('one handbrake tap links right and left drifts through the S-bend', () => {
  const car = spawn(linkStart, 'clockwise')
  run(car, 2, { throttle: true })
  checkLinkedDrift(car, 1, 1.2, 2.8)
})

for (const [section, x, z, speed, direction, switchTime] of [
  ['cedar climb', 266, 338, 90, 1, 1.1],
  ['farm bends', 1264, 492, 80, 1, 1],
  ['Cherry Lane', 951, 710, 70, -1, 1.1]
] as const) {
  test(section + ' supports linked slides with one steering reversal', () => {
    const car = spawn(nearby(x, z).s, 'clockwise')
    car.forward = speed / 3.6
    car.gas = 1
    checkLinkedDrift(car, direction, switchTime, 3.1)
  })
}
