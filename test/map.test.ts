import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  route,
  wrap,
  at,
  bridges,
  chevronPosts,
  frame,
  ground,
  length,
  meters,
  nearby,
  paddies,
  pavementEnd,
  pavementStart,
  piers,
  rails,
  river,
  roadProfile,
  shore,
  surface,
  turnoutEdge,
  vergeDistance,
  vergeRange,
  views,
  water,
  width
} from '../src/map.ts'

test('the three counterclockwise studies look down the lap from the opposite approaches', () => {
  for (const [id, other, material] of [[11, 9, 'Asphalt'], [12, 7, 'Gravel'], [13, 3, 'Gravel']] as const) {
    const [name, x, z, heading] = views[id - 1]
    const { d, s } = nearby(x, z)
    assert.ok(d < 1, name)
    assert.equal(surface(s), material)
    const ahead = at(s - 40).sub(at(s))
    const angle = heading * Math.PI / 180
    assert.ok(Math.cos(angle - Math.atan2(ahead.x, -ahead.z)) > 0.97, name)
    const [, ox, oz] = views[other - 1]
    const separation = (s - nearby(ox, oz).s) * meters
    assert.ok(separation > 0 && separation < 200, name)
  }
})

test('the route loops smoothly and the terrain clears its full width', () => {
  assert.ok(length * meters > 3300 && length * meters < 3600)
  assert.ok(at(0).distanceTo(at(length)) < 1e-6)
  assert.ok(frame(-0.01).dir.dot(frame(0.01).dir) > 0.999)
  for (let s = 0; s < length; s += 1) {
    const { p, dir, offset } = frame(s)
    assert.ok(Math.abs(dir.y) < 0.15, 'steep grade at ' + s)
    assert.ok(nearby(p.x, p.z).d < 0.2, 'missing road index at ' + s)
    for (const d of [-6, -3, 0, 3, 6]) {
      const q = offset(d)
      assert.ok(ground(q.x, q.z) < q.y + roadProfile(s, d), 'terrain above road at ' + s)
    }
  }
})

test('gravel carries through the forest junction and turnout but stops at sealed surfaces', () => {
  for (const [x, z] of [[130, 614], [463, 149]]) {
    const { offset } = frame(nearby(x, z).s)
    for (const lateral of [-8, -6, 6, 8]) {
      const p = offset(lateral)
      const distance = vergeDistance(nearby(p.x, p.z)) * vergeRange
      assert.ok(Math.abs(distance - Math.abs(lateral)) < .05)
    }
  }
  for (const s of [0, ...bridges.map(b => b.s)]) {
    const p = frame(s).offset(6)
    assert.equal(vergeDistance(nearby(p.x, p.z)), 1)
  }
  assert.equal(vergeDistance(nearby(-200, -200)), 1)
  assert.ok(turnoutEdge(455, 158) < 0 && turnoutEdge(455, 130) > 0)
})

test('the worn middle rises gradually to the sides and meets level bridge decks', () => {
  const { s, half } = bridges[0]
  for (const join of [pavementEnd, s - half, s + half, pavementStart]) {
    const intoGravel = surface(join + 1) === 'Gravel' ? 1 : -1
    assert.ok(Math.abs(roadProfile(join, 0)) < 1e-6)
    assert.ok(Math.abs(roadProfile(join + intoGravel, 0)) < 0.01)
    const station = join + 12 * intoGravel
    for (const side of [-1, 1]) {
      const depth = roadProfile(station, side * 5.85) - roadProfile(station, 0)
      assert.ok(depth * meters > 0.09 && depth * meters < 0.13)
      assert.ok(Math.abs(roadProfile(station, side * 7) + 0.16) < 1e-6)
    }
  }
  for (const bridge of bridges) {
    for (const d of [-6, 0, 6]) assert.equal(roadProfile(bridge.s, d), 0)
  }
})

test('tarmac ends after the lower bridge and resumes beyond the western gravel fork', () => {
  assert.equal(surface(length - 235 / meters), 'Asphalt')
  assert.equal(surface(length - 237 / meters), 'Gravel')
  assert.equal(surface(229 / meters), 'Asphalt')
  assert.equal(surface(231 / meters), 'Gravel')
  assert.equal(surface(nearby(126, 637).s), 'Gravel')
})

test('each pier meets its path on land and both boats clear the shoreline', () => {
  for (const { x, z, end, path, boats } of piers) {
    assert.deepEqual(path.at(-1), [x, z - 1])
    assert.ok(ground(x, z) > 0)
    assert.ok(ground(x, end) < 0)
    for (const boat of boats) {
      assert.ok(boat.z - 5 > shore(boat.x) && boat.z + 5 < end)
      assert.ok(Math.abs(boat.x - x) > 2.5 + 1.84)
    }
  }
})

test('gravel bends take the centerline more than 3 m off a straight heading within 100 m', () => {
  for (let s = 0; s < length; s += 2 / meters) {
    if (surface(s) !== 'Gravel') continue
    const { p, right } = frame(s)
    for (let d = 5; d <= 100; d += 5) {
      const ahead = s + d / meters
      if (surface(ahead) !== 'Gravel') break
      const lateral = at(ahead).sub(p).dot(right) * meters
      if (Math.abs(lateral) > 3) break
      if (d === 100) assert.fail('long gravel straight at ' + s * meters)
    }
  }
})

test('there are two river crossings and each has a deck above water', () => {
  let inStream = false,
    crossings = 0
  for (let s = 0; s < length; s++) {
    const p = at(s)
    const wet = Math.abs(p.x - river(p.z)) <= width(p.z)
    if (wet && !inStream) crossings++
    if (wet) {
      assert.ok(bridges.some((b) => Math.abs(s - b.s) < b.half))
      assert.ok(p.y > water(p.z) + 3)
    }
    inStream = wet
  }
  assert.equal(crossings, 2)
  assert.equal(surface(bridges[0].s), 'Concrete')
  assert.equal(surface(bridges[1].s), 'Asphalt')
  assert.equal(surface(nearby(1212, 487).s), 'Gravel')
  assert.equal(surface(0), 'Asphalt')
})

test('rice terraces stay flooded and their banks clear the shoulder', () => {
  for (const [x, z, level, w, d] of paddies) {
    for (let i = -w; i <= w; i += 2)
      for (let j = -d; j <= d; j += 2) {
        assert.ok(nearby(x + i, z + j).d > 11, 'bank on road at ' + [x + i, z + j])
        assert.ok(ground(x + i, z + j) < level, 'dry bed at ' + [x + i, z + j])
      }
  }
})

test('guardrails keep the full driving surface open through bends', () => {
  for (const { start, run, side, offset } of rails) {
    for (let i = 0; i + 4 <= run; i += 4) {
      const a = frame(start + i).offset(side * offset)
      const b = frame(start + i + 4).offset(side * offset)
      const mid = a.lerp(b, 0.5)
      assert.ok(nearby(mid.x, mid.z).d >= offset - 0.2)
    }
  }
})

test('chevrons follow the outside of tight bends in groups of at least three', () => {
  const directions = new Set<number>()
  for (const rail of rails) {
    const bays = Math.round(rail.run / 4)
    const signs = chevronPosts(rail, bays)
    for (const i of signs) {
      assert.ok(i >= 0 && i <= bays && i % 3 === 0)
      if (!signs.has(i - 3)) assert.ok(signs.has(i + 3) && signs.has(i + 6))
      const s = rail.start + (i * rail.run) / bays
      const road = frame(s)
      // The centre of the bend lies on the same side as the chord midpoint.
      const chord = at(s - 12).lerp(at(s + 12), 0.5).sub(road.p)
      assert.ok(chord.dot(road.right) * rail.side < 0)
      directions.add(rail.side)
    }
  }
  assert.deepEqual(directions, new Set([-1, 1]))
})

test('cached route coefficients match the original spline through every segment and lap seam', () => {
  for (const s of [...route.getLengths(), ...Array.from({ length: 12000 }, (_, i) => (i - 6000) * .783)]) {
    assert.deepEqual(at(s), route.getPointAt(wrap(s) / length))
  }
})

test('shortlists preserve the nearest segment on both sides of the road', () => {
  const n = Math.ceil(length / 4)
  const samples = route.getSpacedPoints(n)
  for (let s = 0; s < length; s += 3.17) {
    const { x, z } = frame(s).offset(Math.sin(s * .57) * 29)
    let best = Infinity, station = 0
    for (let i = 0; i < n; i++) {
      const a = samples[i], b = samples[i + 1], dx = b.x - a.x, dz = b.z - a.z
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)))
      const d = Math.hypot(a.x + t * dx - x, a.z + t * dz - z)
      if (d >= best) continue
      best = d
      station = (i + t) * length / n
    }
    const p = nearby(x, z)
    assert.ok(Math.abs(p.d - best) < 1e-10)
    assert.ok(Math.abs(p.s - station) < 1e-9)
  }
})
