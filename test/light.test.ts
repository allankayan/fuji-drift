import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3, Vector4 } from 'three'
import { daylight, goldenHour, projectSun, skylight, sunDirection, sunRadius } from '../src/daylight.ts'
import { canopyShade, castShade, valley } from '../src/light.ts'

test('the sky stays aligned with the shadow light through clearings and open ground', () => {
  const expected = sunDirection.clone().normalize()
  for (const [x, z, warmth] of [[365, 327, 0], [156, 216, 0], [891, 747, 1], [459, 902, 0]]) {
    daylight(new Vector3(x, 0, z), true)
    const sky = new Vector3().copy(skylight.value)
    assert.ok(sky.distanceTo(expected) < 1e-12)
    assert.equal(goldenHour.value, warmth)
  }
})

test('overlapping crowns darken the ground gradually without wrapping at the field edge', () => {
  const { data, width } = canopyShade.image
  const centre = 240 * width
  castShade(-240, 0, 4, 0.5)
  assert.equal(data[centre], 128)
  assert.ok(data[centre + 2] > 0 && data[centre + 2] < data[centre])
  assert.equal(data[centre + 4], 0)
  assert.equal(data[centre - 1], 0)
  castShade(-240, 0, 4, 0.5)
  assert.equal(data[centre], 192)
})

test('the forest mist clears at the lake, eastern farms and the opening onto Fuji', () => {
  const fog = (x: number, z: number) => valley(new Vector3(x, 0, z))
  assert.equal(fog(173, 232), 0)
  assert.ok(fog(193, 232) > 0 && fog(193, 232) < 1)
  assert.equal(fog(213, 232), 1)
  assert.equal(fog(173, 610), 0)
  assert.equal(fog(815, 300), 0)
})

test('the flare follows the projected sky disc through orbit, zoom and banking', () => {
  const camera = new PerspectiveCamera(47.5, 16 / 9, .24, 11000)
  const viewSun = new Vector3(), uv = new Vector4()
  for (const [aspect, fov] of [[16 / 9, 47.5], [16 / 9, 60], [9 / 16, 75]]) {
    camera.aspect = aspect
    camera.fov = fov
    camera.updateProjectionMatrix()
    camera.position.set(451, 9, 754)
    const sun = camera.position.clone().add(sunDirection)
    camera.lookAt(sun)
    camera.rotateY(.24)
    camera.rotateZ(.18)
    camera.updateMatrixWorld()
    projectSun(camera, viewSun, uv)
    const ndc = sun.project(camera)
    assert.ok(Math.abs(uv.x * 2 - 1 - ndc.x) < 1e-10)
    assert.ok(Math.abs(uv.y * 2 - 1 - ndc.y) < 1e-10)
    assert.equal(uv.z, 1)
    assert.ok(Math.abs(uv.w * -viewSun.z * 2 * Math.tan(fov * Math.PI / 360) - sunRadius) < 1e-10)
    camera.position.set(1200, 60, 200)
    camera.updateMatrixWorld()
    const previous = uv.clone()
    projectSun(camera, viewSun, uv)
    assert.ok(uv.sub(previous).lengthSq() < 1e-20)
  }
})

test('the flare fades at the frame edge and disappears behind the camera', () => {
  const camera = new PerspectiveCamera(60, 1)
  const viewSun = new Vector3(), uv = new Vector4()
  function strength(turn: number) {
    camera.lookAt(sunDirection)
    camera.rotateY(turn)
    camera.updateMatrixWorld()
    projectSun(camera, viewSun, uv)
    return uv.z
  }
  assert.equal(strength(0), 1)
  const edge = strength(Math.PI / 6)
  assert.ok(edge > 0 && edge < 1)
  assert.equal(strength(Math.PI / 3), 0)
  assert.equal(strength(Math.PI), 0)
})
