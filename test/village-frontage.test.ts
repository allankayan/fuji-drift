import { bicycleModel } from '../src/bicycle.ts'
import { wateringCan } from '../src/wateringCan.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { frontageBatches } from '../src/frontageBatches.ts'
import { hydrangeaPot } from '../src/ajisai.ts'
import { flowerpot } from '../src/earthenware.ts'
import { fanGuard, pressureHoses } from '../src/appliances.ts'
import { accessCover } from '../src/castIron.ts'
import { creeper } from '../src/creeper.ts'
import { daylight, villageLight } from '../src/daylight.ts'
import { wovenBlind, splitCurtain } from '../src/frontage.ts'
import { eaveTiles, hipCourses, tileCourses } from '../src/kawara.ts'
import { stockModel } from '../src/provisions.ts'

function inspect(model: T.BufferGeometry, textureSheet = true) {
  const { position, uv, normal } = model.attributes
  const indices = model.index!
  assert.ok(indices.count && indices.count % 3 === 0)
  assert.ok(indices.array.every((i) => i < position.count))
  assert.equal(uv.count, position.count)
  assert.equal(normal.count, position.count)
  for (const a of Object.values(model.attributes)) assert.ok(a.array.every(Number.isFinite))
  if (textureSheet) assert.ok(uv.array.every((v) => v >= 0 && v <= 1))
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  for (let i = 0; i < normal.count; i++)
    assert.ok(Math.abs(a.fromBufferAttribute(normal, i).lengthSq() - 1) < 1e-5)
  for (let i = 0; i < indices.count; i += 3) {
    a.fromBufferAttribute(position, indices.getX(i))
    b.fromBufferAttribute(position, indices.getX(i + 1))
    c.fromBufferAttribute(position, indices.getX(i + 2))
    assert.ok(b.sub(a).cross(c.sub(a)).lengthSq() > 1e-18)
  }
  model.computeBoundingBox()
  return model.boundingBox!
}

test('the cloth keeps a free centre slit and the reed screen has separate hanging slats', () => {
  const curtain = splitCurtain()
  const blind = wovenBlind()
  const cloth = inspect(curtain),
    screen = inspect(blind, false)
  assert.ok(cloth.min.z > 0.1 && cloth.max.z - cloth.min.z > 0.1)
  assert.ok(screen.max.z - screen.min.z > 0.04)
  const { position } = curtain.attributes
  for (let i = 0; i < curtain.index!.count; i += 3) {
    const x = (j: number) => position.getX(curtain.index!.getX(i + j))
    assert.ok(x(0) * x(1) > 0 && x(0) * x(2) > 0)
  }
  for (const model of [curtain, blind]) {
    const { normal } = model.attributes
    for (let i = 0; i < normal.count; i++) assert.ok(normal.getZ(i) > 0)
  }
  // Count light gaps between successive reeds at the left cord.
  const ends = blind.attributes.position
  const heights = []
  for (let i = 0; i < ends.count; i++) if (ends.getX(i) === -0.5) heights.push(ends.getY(i))
  assert.equal(heights.length, 51 * 4)
  for (let i = 4; i < heights.length; i += 4) assert.ok(heights[i] < heights[i - 1])
})

test('the three-dimensional fan sits in front of the housing and both hoses stay inside their guard', () => {
  const fan = inspect(fanGuard())
  assert.ok(fan.min.z >= 0 && fan.max.z < 0.08)
  assert.ok(fan.min.x > -0.38 && fan.max.x < 0.38)
  const hoses = inspect(pressureHoses())
  assert.ok(hoses.min.x > -0.55 && hoses.max.x < 0.55)
  assert.ok(hoses.min.y > 1.6 && hoses.max.y < 2.2)
})

test('the creeper covers its upright and the access cover stays on its quarter of the hardware sheet', () => {
  const leaves = inspect(creeper())
  assert.ok(leaves.min.y <= 0.01 && leaves.max.y >= 3 && leaves.min.x < -0.5 && leaves.max.x > 0.5)
  const cover = accessCover()
  const seat = inspect(cover)
  assert.ok(seat.min.z < -0.02 && seat.max.z < 0.003)
  const { uv } = cover.attributes
  for (let i = 0; i < uv.count; i++) assert.ok(uv.getX(i) < 0.5 && uv.getY(i) > 0.5)
})

test('the hip and triangular pitches cut back to the ridge without duplicating tile vertices', () => {
  const slope = tileCourses(1)
  inspect(slope)
  let prev = slope.index!.count
  for (const ratio of [0.46, 0]) {
    const side = hipCourses(slope, ratio)
    inspect(side)
    const { position: p } = side.attributes
    assert.equal(p, slope.attributes.position)
    assert.ok(side.index!.count < prev && side.index!.count > slope.index!.count * 0.44)
    prev = side.index!.count
    for (const i of side.index!.array) {
      const span = 0.5 + p.getZ(i)
      assert.ok(Math.abs(p.getX(i)) * 2 <= span + (1 - span) * ratio + 0.005)
    }
  }
})

test('groceries remain within the display and behind its single pane of glass', () => {
  const stock = stockModel()
  const { min, max } = inspect(stock)
  assert.ok(min.x >= -5.5 && max.x <= -1.04)
  assert.ok(min.y > 0.905 && max.y < 3.305)
  assert.ok(min.z > 5 && max.z < 5.55)
  const { normal } = stock.attributes
  for (let i = 0; i < normal.count; i++) assert.ok(normal.getZ(i) > 0)
})

test('flower and roof levels share their vertices and keep the silhouette', () => {
  const flowers = hydrangeaPot()
  for (const level of [flowers, flowerpot(), eaveTiles(), eaveTiles(12)]) {
    const { full, distant } = level
    const a = inspect(full, level === flowers),
      b = inspect(distant, level === flowers)
    for (const key of Object.keys(full.attributes))
      assert.equal(full.attributes[key], distant.attributes[key])
    assert.ok(a.equals(b))
    const count = Math.min(distant.index!.count, distant.drawRange.count)
    assert.ok(count < full.index!.count / 2 && count % 3 === 0)
    if (level === flowers) assert.equal(full.index, distant.index)
    else assert.notEqual(full.index, distant.index)
  }
})

test('the clear daylight blends out on the approach and leaves the map and distant views alone', () => {
  function sample(x: number, y = 10, z = 754, enabled = true) {
    daylight(new T.Vector3(x, y, z), enabled)
    return villageLight.value
  }
  assert.equal(sample(457), 1)
  assert.equal(sample(792), 1)
  assert.equal(sample(457, 10, 754, false), 0)
  assert.equal(sample(457, 220), 0)
  assert.ok(sample(457, 12, 929) > 0)
  assert.equal(sample(457, 12, 1170), 0)
  assert.equal(sample(1282), 0)
  let previous = 0
  for (let x = 75; x < 175; x++) {
    const current = sample(x)
    assert.ok(current >= previous && current - previous < 0.03)
    previous = current
  }
})

test('turning away and back restores every selected fitting with the right material', () => {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(), 6)
  const centers = [6, 182, 5, 183, 181, 4]
  centers.forEach((x, i) => {
    mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, -12))
    mesh.setColorAt(i, new T.Color(x, 0, 0))
  })
  const select = frontageBatches(mesh, 49)
  const eye = new T.PerspectiveCamera(62, 1.77, 0.12, 512)
  const view = new T.Frustum(),
    pos = new T.Matrix4(),
    tint = new T.Color()
  function visible(x: number, direction: number) {
    eye.position.set(x, 0, 0)
    eye.rotation.y = direction
    eye.updateMatrixWorld()
    view.setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
    )
    select(eye.position, view)
    const result = []
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, pos)
      mesh.getColorAt(i, tint)
      assert.equal(tint.r, pos.elements[12])
      result.push(tint.r)
    }
    return result.sort((a, b) => a - b)
  }
  assert.deepEqual(visible(5, 0), [4, 5, 6])
  const version = mesh.instanceMatrix.version
  assert.deepEqual(visible(4, 0), [4, 5, 6])
  assert.equal(mesh.instanceMatrix.version, version)
  assert.deepEqual(visible(4, Math.PI), [])
  assert.deepEqual(visible(181, 0), [181, 182, 183])
  assert.deepEqual(visible(5, 0), [4, 5, 6])
})

test('overlapping visibility cells partition the batch without losing an instance', () => {
  const centers = Array.from({ length: 13 }, (_, i) => i * 9 + 4)
  // Interleave the instances so successive partitions require several swaps.
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(), centers.length * 3)
  for (let i = 0; i < mesh.count; i++) {
    const x = centers[i % centers.length]
    const y = Math.floor(i / centers.length)
    mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, y, -4))
    mesh.setColorAt(i, new T.Color(x, y, 0))
  }
  const select = frontageBatches(mesh, 19)
  const eye = new T.Vector3(),
    transform = new T.Matrix4(),
    tint = new T.Color()
  const view = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().makeScale(0.001, 0.001, 0.001))
  const all = centers.flatMap((x) => [x, x + 0.1, x + 0.2])
  for (const x of [4, 31, 76, 103, 103, 49, 220, 4, 94, 58, 4]) {
    select(eye.set(x, 1, 0), view)
    const actual = []
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, transform)
      mesh.getColorAt(i, tint)
      assert.equal(tint.r, transform.elements[12])
      assert.equal(tint.g, transform.elements[13])
      actual.push(tint.r + tint.g / 10)
    }
    const expected = all.filter((n) => Math.abs(Math.floor(n) - x) <= 18)
    assert.deepEqual(
      actual.sort((a, b) => a - b),
      expected
    )
  }
})

test('the sprinkler fits its verge footprint from the foot to the last hole in the rose', () => {
  const shell = wateringCan()
  const { min, max } = inspect(shell, false)
  assert.ok(min.x > -0.93 && max.x < 0.49 && min.y < 0 && max.y < 0.86)
  assert.ok(min.z > -0.27 && max.z < 0.27)
  assert.equal(shell.attributes.color.count, shell.attributes.position.count)
})

test('the shop bicycle keeps its silhouette without the near-only fittings', () => {
  const { model, distantCount } = bicycleModel()
  const bounds = inspect(model, false)
  const { position, coat } = model.attributes
  assert.ok(coat.normalized && coat.count === position.count)
  const coarse = new T.Box3()
  const p = new T.Vector3()
  for (let i = 0; i < distantCount; i++)
    coarse.expandByPoint(p.fromBufferAttribute(position, model.index!.getX(i)))
  assert.ok(coarse.min.distanceTo(bounds.min) < 0.035 && coarse.max.distanceTo(bounds.max) < 0.035)
  assert.ok(distantCount < model.index!.count * 0.7)
})
