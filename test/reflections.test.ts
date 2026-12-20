import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { reflections } from '../src/reflections.ts'

test('the rear glass tracks overhead scenery on every moving frame and settles when parked', () => {
  let face = 0
  const drawn: number[] = []
  const renderer = {
    coordinateSystem: T.WebGLCoordinateSystem,
    shadowMap: { needsUpdate: true },
    xr: { enabled: false },
    getRenderTarget: () => null,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget: (_: unknown, index: number) => { face = index },
    render: () => drawn.push(face)
  } as unknown as T.WebGLRenderer
  const probe = reflections(renderer, new T.Scene(), new T.Mesh())
  const car = new T.Group()
  function update(x: number) {
    car.position.x = x
    probe.update(car)
    assert.equal(renderer.shadowMap.needsUpdate, true)
    assert.equal(probe.texture.mipmapsAutoUpdate, true)
    return drawn.splice(0)
  }
  assert.deepEqual(update(0), [0, 1, 2, 3, 4, 5])
  assert.deepEqual(update(0), [])
  const sides = new Set<number>()
  for (let i = 1; i <= 5; i++) {
    const faces = update(i)
    assert.equal(faces.length, 2)
    assert.equal(faces[0], 2)
    sides.add(faces[1])
  }
  assert.deepEqual(sides, new Set([0, 1, 3, 4, 5]))
  for (let i = 0; i < 4; i++) assert.equal(update(5).length, 1)
  assert.deepEqual(update(5), [])
  assert.deepEqual(update(100), [0, 1, 2, 3, 4, 5])
})
