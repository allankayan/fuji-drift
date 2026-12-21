import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Conductors } from '../src/conductors.ts'
import { phases, secondary, communications, poleModel } from '../src/pole.ts'

test('unequal-height spans meet their seats and do not stitch adjacent circuits together', () => {
  const bundle = new Conductors()
  const offset = new Vector3(36, -5, 23)
  const seats = [...phases, ...secondary, ...communications]
  for (const seat of seats) bundle.span(seat, seat.clone().add(offset), 1.1, 0.028)
  const g = bundle.geometry()
  const { centre, position, axis } = g.attributes
  const stride = centre.count / seats.length
  const point = (i: number) => new Vector3().fromBufferAttribute(centre, i)
  for (const [j, seat] of seats.entries()) {
    const first = stride * j
    assert.ok(point(first).distanceTo(seat) < 1e-5)
    assert.ok(point(first + stride - 1).distanceTo(seat.clone().add(offset)) < 1e-5)
    let sag = 0
    for (let k = 0; k < stride; k += 2) {
      const i = first + k
      const chord = seat.y + (offset.y * k) / (stride - 2)
      sag = Math.max(sag, chord - point(i).y)
      const width = new Vector3()
        .fromBufferAttribute(position, i)
        .sub(new Vector3().fromBufferAttribute(position, i + 1))
      assert.ok(Math.abs(width.length() - 0.028) < 1e-5)
      assert.ok(Math.abs(width.dot(new Vector3().fromBufferAttribute(axis, i))) < 1e-5)
    }
    assert.ok(Math.abs(sag - 1.1) < 0.02)
  }
  for (let i = 0; i < g.index!.count; i += 3) {
    const run = (k: number) => Math.floor(g.index!.getX(i + k) / stride)
    assert.equal(run(0), run(1))
    assert.equal(run(1), run(2))
  }
})

test('each pole shares one indexed draw per level and retains its silhouette at distance', () => {
  for (const village of [true, false])
    for (const transformer of [true, false]) {
      const near = poleModel(transformer, village, true)
      const far = poleModel(transformer, village, false)
      for (const mesh of [near, far]) {
        assert.equal(mesh.groups.length, 0)
        for (const a of Object.values(mesh.attributes)) {
          assert.equal(a.count, mesh.attributes.position.count)
          assert.ok(a.array.every(Number.isFinite))
        }
        for (const seat of [...phases, ...secondary, ...(village ? communications : [])])
          assert.ok(mesh.boundingBox!.containsPoint(seat))
      }
      assert.ok(near.boundingBox!.min.distanceTo(far.boundingBox!.min) < 0.17)
      assert.ok(near.boundingBox!.max.distanceTo(far.boundingBox!.max) < 0.15)
      assert.ok(far.index!.count < near.index!.count / 10)
    }
})
