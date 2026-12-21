import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CatmullRomCurve3, Vector3 } from 'three'
import { channelEdge, channelInset, channels, channelWidth, crossings } from '../src/channels.ts'
import {
  cornerMaples,
  directions,
  fishCrates,
  footways,
  gardenCan,
  netRacks,
  orchardPath,
  orchardRows,
  skiffBeam,
  skiffs,
  trainingSpan,
  vergePots
} from '../src/gardens.ts'
import { lanes, lots, serviceSite } from '../src/lots.ts'
import {
  frame,
  ground,
  length,
  meters,
  nearby,
  river,
  shore,
  surface,
  views,
  water,
  width,
  wrap,
  type Point
} from '../src/map.ts'
import { riverBar, riverStairs, riverWakes, wakeBounds, waterStones } from '../src/riverbar.ts'
import { tileCourses } from '../src/kawara.ts'
import { Planting } from '../src/planting.ts'

function samples(points: Point[], step = 0.23) {
  const curve = new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)))
  return curve.getSpacedPoints(Math.ceil(curve.getLength() / step))
}

test('the two asphalt channels meet across the start line and end before the gravel and bridge', () => {
  for (const { start, end, side } of channels) {
    assert.equal(channelInset(wrap(start - 2), side), 0)
    assert.equal(channelInset(end + 2, side), 0)
    for (let d = start; d <= end; d++) {
      const s = wrap(d)
      assert.equal(surface(s), 'Asphalt')
      assert.equal(channelInset(s, side), 1)
    }
  }
})

test('the drain covers span every lane and footway that crosses a kerb, including angled junctions', () => {
  const junctions = crossings.filter(c => c.lane)
  assert.equal(junctions.length, lanes.length)
  const hit = new Set<(typeof crossings)[number]>()
  for (const [path, width] of [...lanes, ...footways.map(p => [p, 2.2] as const)]) {
    // Trace each curved centre line independently of the tangent used
    // when sizing the covers. Test both edges of each access point.
    for (const p of samples(path)) {
      const { s, d } = nearby(p.x, p.z)
      if (d < channelEdge || d > channelEdge + channelWidth) continue
      const { p: origin, right } = frame(s)
      const side = Math.sign((p.x - origin.x) * right.x + (p.z - origin.z) * right.z)
      const station = s > length / 2 ? s - length : s
      if (!channels.some(r => r.side === side && station >= r.start && station <= r.end)) continue
      const crossing = crossings.find(
        c => c.side === side && c.half >= Math.abs(station - c.station) + width / 2
      )
      assert.ok(crossing, 'uncovered entrance at ' + p.x + ', ' + p.z)
      hit.add(crossing)
    }
  }
  assert.ok(junctions.every(c => hit.has(c)))
})

test('roadside trees, pots and direction signs clear the channels and curved access lanes', () => {
  const paths = [...lanes, ...footways.map(p => [p, 2.2] as const)].map(([points, width]) => ({
    path: samples(points, 0.1),
    radius: width / 2
  }))
  const signs = directions.map(([x, z]) => [x, z, 2.24])
  const trees = cornerMaples.map(([x, z]) => [x, z, 1.24])
  for (const [x, z, diameter] of [...vergePots, ...signs, ...trees, [gardenCan[0], gardenCan[1], 1.86]]) {
    const margin = diameter / 2 + 0.1
    assert.ok(nearby(x, z).d > channelEdge + channelWidth + margin, 'over the drain at ' + x)
    for (const { path, radius } of paths)
      assert.ok(path.every(p => Math.hypot(p.x - x, p.z - z) > radius + margin), 'in the lane at ' + x)
  }
})

test('orchard wires skip the footpath and stop at headlands and missing trees', () => {
  const planting = new Planting()
  const path = samples(orchardPath)
  for (const p of samples(orchardPath, 1.9)) planting.reserve(p.x, p.z, 1.9)
  const trees = [...orchardRows()].map(([x, z]) => new Vector3(x, 0, z))
  let spans = 0,
    opposite = 0
  for (let i = 1; i < trees.length; i++) {
    const a = trees[i - 1],
      b = trees[i]
    if (!trainingSpan(a, b, planting)) {
      if (a.x < 464 && b.x > 464 && a.x > 458 && b.z > 620 && b.z < 655) opposite++
      continue
    }
    spans++
    assert.ok(a.x < b.x && a.distanceTo(b) < 10)
    for (let j = 1; j < 12; j++) {
      const q = a.clone().lerp(b, j / 12)
      assert.ok(path.every(p => p.distanceToSquared(q) > 1.45 ** 2))
    }
  }
  assert.ok(spans > 60 && opposite > 0)
})

test('the middle lane and the two shore paths leave room for the hulls, net racks and stacked crates', () => {
  const [approach, width] = lanes[1]
  const lane = samples(approach)
  const paths = footways
    .filter(p => p.some(([x, z]) => z > 890 && x > 430 && x < 490))
    .flatMap(p => samples(p))
  assert.ok(paths.length)
  const check = (x: number, z: number) => {
    const label = 'shoreline at ' + x + ', ' + z
    assert.ok(
      lane.every(p => Math.hypot(p.x - x, p.z - z) > width / 2 + 0.4),
      label
    )
    assert.ok(
      paths.every(p => Math.hypot(p.x - x, p.z - z) > 1.4),
      label
    )
  }
  const rectangles = [
    ...netRacks.map(([x, z, yaw, covered]) => [x, z, yaw, 2.95, covered ? 2.08 : 1.04]),
    ...fishCrates.map(([x, z, yaw]) => [x, z, yaw, 0.62, 0.44])
  ]
  for (const [x, z, yaw, w, d] of rectangles) {
    for (let i = 0; i <= 24; i++)
      for (const side of [-1, 1]) {
        const t = i / 12 - 1
        for (const [u, v] of [
          [t * w, side * d],
          [side * w, t * d]
        ])
          check(x + u * Math.cos(yaw) + v * Math.sin(yaw), z + v * Math.cos(yaw) - u * Math.sin(yaw))
      }
  }
  for (const [x, z, yaw, span] of skiffs) {
    for (let j = 0; j <= 24; j++) {
      const t = j / 24
      const v = (t - 0.5) * span
      for (const u of [-skiffBeam(t), 0, skiffBeam(t)]) {
        const a = x + u * Math.cos(yaw) + v * Math.sin(yaw),
          b = z + v * Math.cos(yaw) - u * Math.sin(yaw)
        check(a, b)
        assert.ok(b < shore(a) + 0.3, 'hull is beached')
      }
    }
  }
})

test('the scenic views open at unique addresses and return to asphalt at the lane entrance', () => {
  const seen = new Set<string>()
  for (const [, x, z, , village] of views) {
    if (!village) continue
    assert.ok(!seen.has(village.id))
    seen.add(village.id)
    const road = village.turnoff ? nearby(...village.turnoff) : nearby(x, z)
    assert.ok(road.d < 6)
    assert.equal(surface(road.s), 'Asphalt')
  }
  for (const name of [
    'farm-stand',
    'orchard-lane',
    'orchard',
    'lake-lane',
    'landing',
    'river-steps',
    'inn-path',
    'rooftops',
    'village-overlook'
  ])
    assert.ok(seen.has(name))
})

test('gravel bars stay in the lower river and leave the outer terrain seams untouched', () => {
  let exposed = 0
  for (let z = 480; z <= 960; z += 2.5) {
    for (let x = 480; x <= 720; x += 2.5) {
      const base = ground(x, z)
      const next = riverBar(x, z, base)
      if (x === 480 || x === 720 || z < 645 || z > 869 || Math.abs(x - river(z)) > width(z) + 6) {
        assert.equal(next, base)
      }
      assert.ok(next >= base && next <= Math.max(base, water(z) + 0.721))
      if (base < water(z) && next > water(z)) exposed++
    }
  }
  assert.ok(exposed > 10)
})

test('river stairs meet the water and every foaming outcrop leaves room for the treads and bridge', () => {
  const { point, run, rise, count, end, occupied } = riverStairs
  assert.ok((run / count) * meters > 0.26 && (rise / count) * meters < 0.2)
  const last = point(0, run)
  assert.ok(end < water(last.z))
  const stones = [...waterStones()]
  assert.ok(stones.length)
  const [left, top, span, length] = wakeBounds
  const { texture, add } = riverWakes()
  for (const { x, z, r } of stones) {
    assert.ok(Math.abs(x - river(z)) + r <= width(z))
    assert.ok(nearby(x, z).d > 7 + r)
    assert.ok(!occupied(x, z, r))
    assert.ok(x-river(z) > left && x-river(z) < left + span && z > top && z < top + length)
    add(x, z, r)
  }
  const { width: w, height: h, data } = texture.image
  for (const { x, z, r } of stones) {
    if (r < 1) continue
    const i = Math.floor(((x - river(z) - left) * w) / span),
      j = Math.floor(((z - top) * h) / length)
    assert.ok(data![j * w + i] > 200)
  }
  texture.dispose()
})

test('both roof pitches face out and their near surfaces stay above the simple distant roof', () => {
  for (const side of [-1, 1] as const) {
    const mesh = tileCourses(side)
    const { position, normal, uv } = mesh.attributes
    for (let i = 0; i < position.count; i++) {
      assert.ok(position.getY(i) > 0.5)
      assert.ok(normal.getY(i) > 0)
      assert.ok(Math.abs(uv.getY(i) + side * position.getZ(i) - 0.5) < 1e-6)
    }
    mesh.dispose()
  }
})

test('service equipment stays on the solid wall and out of the side paths', () => {
  const paths = footways.flatMap(path => samples(path))
  for (const [index, lot] of lots.entries()) {
    const site = serviceSite(lot, index)
    if (!site) continue
    const { x, z, yaw, along, side, tanks, windowLimit, edge, face } = site
    const tag = lot[0] + ' at ' + x + ', ' + z
    if (tanks) {
      assert.ok(along - 0.66 > windowLimit, tag)
      assert.ok(along + 0.66 < face, tag)
      assert.ok(along - 1.6 > -edge, tag)
    }
    const half = tanks ? 0.65 : 0.86
    for (const u of [-half, 0, half, ...(tanks ? [-side * 1.1] : [])]) {
      const px = x + u * Math.cos(yaw) + 0.72 * Math.sin(yaw)
      const pz = z - u * Math.sin(yaw) + 0.72 * Math.cos(yaw)
      assert.ok(
        paths.every(q => Math.hypot(q.x - px, q.z - pz) > 1.35),
        tag
      )
    }
  }
})
