import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { stackStones } from '../src/stonework.ts'
import { indexLevels } from '../src/visibility.ts'

function bank(freestanding: boolean) {
  const parent = new T.Group()
  stackStones(parent, new T.MeshStandardMaterial(), {
    length: 44,
    setting: freestanding ? 'orchard' : 'cedar',
    seed: 348,
    freestanding,
    section(u) {
      const foot = new T.Vector3(u, u * 0.02, Math.sin(u * 0.35))
      const h = Math.min(1, u / 4, (44 - u) / 4) * 3.2
      const crown = foot.clone().add(new T.Vector3(0, h, freestanding ? 0 : -0.36 * h))
      return { foot, crown, outward: new T.Vector3(0, 0, 1) }
    }
  })
  return parent.children as T.Mesh[]
}

test('curved banks are deterministic and stay in bounded shadow and reflection batches', () => {
  const first = bank(false),
    repeat = bank(false)
  assert.ok(first.length >= 2)
  assert.equal(first.length, repeat.length)
  for (const [i, mesh] of first.entries()) {
    assert.ok(mesh.layers.isEnabled(1) && mesh.castShadow && mesh.receiveShadow)
    const g = mesh.geometry
    assert.ok(g.boundingBox!.getSize(new T.Vector3()).x < 25)
    assert.ok(g.index!.array instanceof Uint16Array)
    for (const [name, attr] of Object.entries(g.attributes)) {
      assert.deepEqual(attr.array, repeat[i].geometry.getAttribute(name).array)
      assert.ok(attr.array.every(Number.isFinite))
    }
  }
})

test('both stone levels share the dressed surfaces and preserve watertight garden walls', () => {
  for (const mesh of bank(true)) {
    const { far } = indexLevels.get(mesh)!
    assert.ok(far.index!.count < 0.36 * mesh.geometry.index!.count)
    assert.equal(far.attributes.position, mesh.geometry.attributes.position)
    assert.equal(far.attributes.normal, mesh.geometry.attributes.normal)
    for (const geo of [mesh.geometry, far]) checkClosed(geo)
  }
  function checkClosed({ index, attributes }: T.BufferGeometry) {
    const tex = attributes.stoneCoord
    const edges = new Map<number, number>()
    for (let i = 0; i < index!.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const a = index!.getX(i + k),
          b = index!.getX(i + ((k + 1) % 3))
        assert.ok(a < tex.count && b < tex.count && a !== b)
        assert.equal(tex.getX(a) < 0.5, tex.getX(b) < 0.5)
        const key = Math.min(a, b) * tex.count + Math.max(a, b)
        edges.set(key, (edges.get(key) ?? 0) + 1)
      }
    }
    for (const count of edges.values()) assert.equal(count, 2)
  }
})

test('a single orchard block rounds each corner between the flat sides', () => {
  const parent = new T.Group()
  const width = 0.73,
    height = 0.57
  stackStones(parent, new T.MeshStandardMaterial(), {
    length: width,
    setting: 'orchard',
    seed: 35,
    freestanding: true,
    section(u) {
      return { foot: new T.Vector3(u, 0, 0), crown: new T.Vector3(u, height, 0), outward: new T.Vector3(0, 0, 1) }
    }
  })
  const pos = (parent.children[0] as T.Mesh).geometry.getAttribute('position')
  // Only the perimeter shared by the two sides lies in the centre plane.
  const arcs = [0, 0, 0, 0]
  for (let i = 0; i < pos.count; i++) {
    if (pos.getZ(i) !== 0) continue
    const x = pos.getX(i) / width - 0.5,
      y = pos.getY(i) / height - 0.5
    assert.ok(Math.hypot(x, y) < 0.68)
    if (Math.min(Math.abs(x), Math.abs(y)) > 0.1) arcs[Number(x > 0) + 2 * Number(y > 0)]++
  }
  assert.ok(arcs.every(samples => samples >= 2))
})

test('the same grade has different courses, moss and moisture under cedars and in a meadow', () => {
  function sample(setting: 'cedar' | 'meadow') {
    const parent = new T.Group()
    stackStones(parent, new T.MeshStandardMaterial(), {
      length: 16,
      setting,
      seed: 72,
      section: u => ({
        foot: new T.Vector3(u, 0, 0),
        crown: new T.Vector3(u, 3, 0),
        outward: new T.Vector3(0, 0, 1)
      })
    })
    const g = (parent.children[0] as T.Mesh).geometry
    const weather = g.getAttribute('weather')
    assert.ok(weather.normalized && weather.count === g.getAttribute('position').count)
    let moss = 0,
      moisture = 0
    for (let i = 0; i < weather.count; i++) {
      moss += weather.getX(i)
      moisture += weather.getZ(i)
    }
    return { count: weather.count, moss: moss / weather.count, moisture: moisture / weather.count }
  }
  const cedar = sample('cedar'),
    meadow = sample('meadow')
  assert.notEqual(cedar.count, meadow.count)
  assert.ok(cedar.moss > meadow.moss + 0.25 && cedar.moisture > meadow.moisture + 0.25)
})
