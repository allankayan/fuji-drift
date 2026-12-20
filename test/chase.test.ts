import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import {
  chaseCamera,
  chasePose,
  chaseViews,
  downhillStart,
  drivingPose,
  linkStart,
  practiceStart,
  renderCar
} from '../src/chase.ts'
import { drive, spawn, step } from '../src/driving.ts'
import { bridges, cherryPier, frame, ground, length, meters, nearby, piers, roadProfile, shop, shopPoint, shrine, surface, views } from '../src/map.ts'

test('the landmark chase presets follow the clockwise lap on gravel', () => {
  for (const [id, distance] of [['shrine', 1220], ['east-piers', 2965], ['shop', 3255], ['west-pier', 3284]] as const) {
    const preset = chaseViews.find(view => view.id === id)
    assert.ok(preset)
    assert.ok(Math.abs(preset.s * meters - distance) < 1)
    assert.equal(surface(preset.s), 'Gravel')
    const car = spawn(preset.s)
    const heading = new Vector3(Math.sin(car.yaw), 0, -Math.cos(car.yaw))
    assert.ok(heading.dot(frame(preset.s).dir) > 0.99)
    assert.ok(heading.dot(chasePose(preset.s).direction) > 0.99)
  }
})

test('the torii faces the approach and stays in the chase view above the upper hairpin', () => {
  const { x, z, yaw } = shrine
  const gate = new Vector3(x, ground(x, z) + 6, z)
  const camera = new PerspectiveCamera(47.5, 16 / 9, 0.24, 11000)
  for (const distance of [1210, 1220, 1230]) {
    chaseCamera(camera, chasePose(distance / meters), 0, 0, 0.84)
    camera.updateMatrixWorld()
    const ndc = gate.clone().project(camera)
    assert.ok(Math.abs(ndc.x) < (distance === 1220 ? 0.15 : 0.6))
    assert.ok(ndc.y > 0 && ndc.y < 0.6 && ndc.z < 1)
    const approach = camera.position.clone().sub(gate)
    assert.ok(Math.abs(Math.atan2(approach.x, approach.z) - yaw) < 0.3)
    for (let i = 1; i < 50; i++) {
      const p = camera.position.clone().lerp(gate, i / 50)
      assert.ok(p.y > ground(p.x, p.z))
    }
  }
  const [, u, v, heading] = views[1]
  assert.ok(Math.abs(Math.atan2(x - u, v - z) - (heading - 360) * Math.PI / 180) < 0.01)
})

test('the axle follows the shallow cut without rolling over a ridge at the verge', () => {
  for (const s of [downhillStart, 0, ...bridges.map(b => b.s)]) {
    const { p, right, offset } = frame(s)
    for (const side of [-1, 1]) {
      let last = drivingPose(spawn(s))
      for (let i = 1; i <= 69; i++) {
        const d = side * i / 10
        const { x, z } = offset(d)
        const pose = drivingPose({ ...spawn(s), x, z })
        const left = roadProfile(s, d - 0.74 / meters)
        const rightY = roadProfile(s, d + 0.74 / meters)
        assert.ok(Math.abs(pose.center.y - p.y - (left + rightY) / 2) < 1e-6)
        assert.ok(Math.abs(pose.center.y - last.center.y) < 0.011)
        assert.ok(pose.normal.angleTo(last.normal) < 0.015)
        if (s === downhillStart) assert.ok(Math.abs(pose.normal.dot(right)) < 0.05)
        last = pose
      }
    }
  }
})

const aspect = 16 / 9
const fov = (360 / Math.PI) * Math.atan(Math.tan((38 * Math.PI) / 180) / aspect)

function shot(s: number) {
  const pose = chasePose(s)
  const camera = new PerspectiveCamera(fov, aspect, 0.24, 11000)
  chaseCamera(camera, pose, 0, 0, 0.84)
  camera.updateMatrixWorld()
  return { ...pose, camera }
}

test('the shop faces the final bend with the whole awning and bike above the car', () => {
  const normal = new Vector3(Math.sin(shop.yaw), 0, Math.cos(shop.yaw))
  for (const distance of [3220, 3235, 3250, 3255]) {
    const { camera } = shot(distance / meters)
    for (const [across, out, height] of [[-5.68, 8.31, 2.65], [3.68, 8.31, 2.65], [...shop.bike, 0.48]]) {
      const [x, z] = shopPoint(across, out)
      const target = new Vector3(x, ground(x, z) + height, z)
      assert.ok(camera.position.clone().sub(target).normalize().dot(normal) > 0.76)
      const ndc = target.clone().project(camera)
      assert.ok(Math.abs(ndc.x) < 0.85 && ndc.y > -0.07 && ndc.y < 0.5 && Math.abs(ndc.z) < 1)
      for (let i = 1; i < 50; i++) {
        const p = camera.position.clone().lerp(target, i / 50)
        assert.ok(p.y > ground(p.x, p.z))
      }
    }
  }
})

test('the chase view clears the shoreline on both approaches to the piers', () => {
  for (const pier of piers) {
    const { x, z, end } = pier
    const id = pier === cherryPier ? 'east-piers' : 'west-pier'
    const { camera } = shot(chaseViews.find(view => view.id === id)!.s)
    const deck = new Vector3(x, 1, (z + end) / 2)
    const ndc = deck.clone().project(camera)
    assert.ok(Math.abs(ndc.x) < 0.6 && Math.abs(ndc.y) < 0.3 && Math.abs(ndc.z) < 1, 'pier at ' + x)
    for (let i = 1; i < 100; i++) {
      const p = camera.position.clone().lerp(deck, i / 100)
      assert.ok(p.y > ground(p.x, p.z), 'blocked view to pier at ' + x)
    }
  }
})

test('the downhill shot frames the Skyline below Fuji at the concept aspect ratio', () => {
  const { center, direction, camera } = shot(downhillStart)
  const right = direction.clone().cross(camera.up).normalize()
  const bumper = center.clone().addScaledVector(direction, -2.3 / meters)
  bumper.y += 0.18 / meters
  const leftEdge = bumper
    .clone()
    .addScaledVector(right, -0.89 / meters)
    .project(camera)
  const rightEdge = bumper
    .clone()
    .addScaledVector(right, 0.89 / meters)
    .project(camera)
  const width = (rightEdge.x - leftEdge.x) / 2
  assert.ok(width > 0.2 && width < 0.25)
  assert.ok(Math.abs((1 - bumper.project(camera).y) / 2 - 0.84) < 0.02)
  const peak = new Vector3(600, 1300, 5260).project(camera)
  assert.ok(peak.x > -0.6 && peak.x < 0 && peak.y > 0.5 && peak.y < 1)
})

test('camera clears the road, axle centers follow the grade, and the lap wraps cleanly', () => {
  for (let s = 0; s < length; s += 2) {
    const { center, direction, camera } = shot(s)
    const { x, y, z } = camera.position
    const road = nearby(x, z)
    assert.ok(road.d < 3 && (y - road.y - roadProfile(road.s, road.d)) * meters > 1.5, 'camera clearance at ' + s)
    for (const axle of [-1.3325, 1.3325]) {
      const axleBase = center.clone().addScaledVector(direction, axle / meters)
      // Measure against the deck below the rigid axle, including on tight curves.
      const deck = nearby(axleBase.x, axleBase.z)
      assert.ok(deck.d < 0.2 && Math.abs(axleBase.y - deck.y - roadProfile(deck.s, deck.d)) * meters < 0.02, 'axle at ' + s)
    }
  }
  const first = shot(0)
  const last = shot(length)
  assert.ok(first.camera.position.distanceTo(last.camera.position) < 1e-6)
  assert.ok(first.camera.quaternion.angleTo(last.camera.quaternion) < 1e-6)
})

test('the driving camera pulls back, widens with speed and compresses on the brakes', () => {
  const car = spawn(0)
  const camera = new PerspectiveCamera(fov, aspect, 0.24, 11000)
  const track = () => {
    const pose = drivingPose(car)
    chaseCamera(camera, pose, 0, 0, 0.84, fov)
    camera.updateMatrixWorld()
    const { x, y, z } = camera.position
    assert.ok((y - nearby(x, z).y) * meters > 1.5)
    assert.ok(camera.fov >= fov && camera.fov <= fov + 15)
    const bumper = pose.center.clone().addScaledVector(pose.direction, -2.3 / meters)
    bumper.y += 0.18 / meters
    assert.ok(Math.abs((1 - bumper.project(camera).y) / 2 - 0.84) < 0.025)
    return camera.position.distanceTo(pose.center) * meters
  }
  const rest = track()
  for (let i = 0; i < 2.5 / step; i++) {
    drive(car, { steer: 0, throttle: true, brake: false, handbrake: false })
    track()
  }
  const fast = track()
  assert.ok(fast > rest + 0.3 && camera.fov > fov + 8)
  for (let i = 0; i < 0.4 / step; i++)
    drive(car, { steer: 0, throttle: false, brake: true, handbrake: false })
  assert.ok(track() < fast - 0.5)
})

test('in a drift the camera leads the turn and keeps the body in view', () => {
  const car = spawn(practiceStart, 'clockwise')
  const camera = new PerspectiveCamera(fov, aspect, 0.24, 11000)
  for (let i = 0; i < 3.5 / step; i++) {
    const t = i * step - 2.2
    drive(car, { steer: t >= 0 ? 1 : 0, throttle: true, brake: false, handbrake: t >= 0 && t < 0.25 })
  }
  const pose = drivingPose(car)
  chaseCamera(camera, pose, 0, 0, 0.84, fov)
  camera.updateMatrixWorld()
  const right = pose.trailing.clone().cross(camera.up)
  assert.ok(camera.getWorldDirection(new Vector3()).dot(right) > 0.03)
  const center = pose.center.clone().project(camera)
  assert.ok(center.x < 0 && center.x > -0.3 && center.y > -0.75 && center.y < 0)
})

test('the chase boom eases through the direction change and interpolates subframes', () => {
  const car = spawn(linkStart, 'clockwise')
  const camera = new PerspectiveCamera(fov, aspect, 0.24, 11000)
  let lastView: Vector3 | undefined, lastRate: Vector3 | undefined
  let right = 0,
    left = 0
  for (let i = 0; i < 4.8 / step; i++) {
    const t = i * step - 2
    const previous = { ...car }
    drive(car, {
      throttle: 1,
      steer: t < 0 ? 0 : t < 1.2 ? 1 : -1,
      brake: false,
      handbrake: t >= 0 && t < 0.25
    })
    const blended = renderCar(previous, car, 0.5)
    assert.ok(Math.abs(blended.cameraYaw - (previous.cameraYaw + car.cameraYaw) / 2) < 1e-8)
    const pose = drivingPose(blended)
    const prior = camera.quaternion.clone()
    chaseCamera(camera, pose, 0, 0, 0.84, fov)
    if (i) assert.ok(camera.quaternion.angleTo(prior) < 0.02)
    // Bound abrupt changes in pan and tilt even when each frame moves
    // only a little. Measure the final view, including turn lead and grade.
    const view = camera.getWorldDirection(new Vector3())
    if (lastView) {
      const rate = view.clone().sub(lastView).multiplyScalar(1 / step)
      if (lastRate) assert.ok(rate.distanceTo(lastRate) / step < 3.5)
      lastRate = rate
    }
    lastView = view
    right = Math.max(right, car.cameraYawRate)
    left = Math.min(left, car.cameraYawRate)
  }
  assert.ok(right > 0.3 && left < -0.3)
  const wrapStart = renderCar(spawn(length - 0.1), spawn(0.1), 0.5)
  assert.ok(Math.min(wrapStart.s, length - wrapStart.s) < 1e-6)
})
