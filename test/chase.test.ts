import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { chaseCamera, chasePose, downhillStart } from '../src/chase.ts'
import { length, meters, nearby } from '../src/map.ts'

const aspect = 16 / 9
const fov = (360 / Math.PI) * Math.atan(Math.tan((38 * Math.PI) / 180) / aspect)

function shot(s: number) {
  const pose = chasePose(s)
  const camera = new PerspectiveCamera(fov, aspect, 0.24, 11000)
  chaseCamera(camera, pose, 0, 0, 0.84)
  camera.updateMatrixWorld()
  return { ...pose, camera }
}

test('the downhill shot frames the Skyline below Fuji at the concept aspect ratio', () => {
  const { center, direction, camera } = shot(downhillStart)
  const right = direction.clone().cross(camera.up).normalize()
  const bumper = center.clone().addScaledVector(direction, -2.3 / meters)
  bumper.y += 0.18 / meters
  const leftEdge = bumper.clone().addScaledVector(right, -0.89 / meters).project(camera)
  const rightEdge = bumper.clone().addScaledVector(right, 0.89 / meters).project(camera)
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
    assert.ok(road.d < 3 && (y - road.y) * meters > 1.5, 'camera clearance at ' + s)
    for (const axle of [-1.3325, 1.3325]) {
      const axleBase = center.clone().addScaledVector(direction, axle / meters)
      // Measure against the deck below the rigid axle, including on tight curves.
      const deck = nearby(axleBase.x, axleBase.z)
      assert.ok(deck.d < 0.2 && Math.abs(axleBase.y - deck.y) * meters < 0.02, 'axle at ' + s)
    }
  }
  const first = shot(0)
  const last = shot(length)
  assert.ok(first.camera.position.distanceTo(last.camera.position) < 1e-6)
  assert.ok(first.camera.quaternion.angleTo(last.camera.quaternion) < 1e-6)
})
