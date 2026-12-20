import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CatmullRomCurve3, Vector3 } from 'three'
import { lots, lanes, grocery, walledStore } from '../src/lots.ts'
import { boundaries, gates, gardens, footways, yardTrees, lines, logPiles, stands } from '../src/gardens.ts'
import { nearby, type Point } from '../src/map.ts'

const buildings = [...lots, walledStore, grocery]

function samples(points: Point[]) {
  const curve = new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)))
  return curve.getSpacedPoints(Math.ceil(curve.getLength() * 2))
}
const paths = lanes.map(([points, width]) => ({ points: samples(points), width }))

test('village footprints leave the rally road and curved side lanes open', () => {
  for (const [name, x, z, w, d, angle] of buildings) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const label = name + ' at ' + x + ', ' + z
    for (const u of [-w / 2, 0, w / 2])
      for (const v of [-d / 2, 0, d / 2]) {
        const road = nearby(x + u * c + v * s, z - u * s + v * c)
        assert.ok(road.d > 8, label + ' encroaches on the shoulder')
      }
    for (const path of paths)
      for (const p of path.points) {
        const across = Math.abs((p.x - x) * c - (p.z - z) * s) - w / 2
        const out = Math.abs((p.z - z) * c + (p.x - x) * s) - d / 2
        assert.ok(Math.max(across, out) > path.width / 2 + 0.4, label + ' blocks a lane')
      }
  }
})

test('neighbouring houses leave space for the projecting eaves', () => {
  // Separating axes of the two rotated footprints, including both overhangs.
  for (const [i, [, x, z, w, d, a]] of buildings.entries()) {
    for (const [, u, v, width, depth, b] of buildings.slice(i + 1)) {
      const separated = [a, b, a + Math.PI / 2, b + Math.PI / 2].some(axis => {
        const radius = (yaw: number, span: number, length: number) =>
          (Math.abs(Math.cos(axis - yaw)) * span + Math.abs(Math.sin(axis - yaw)) * length) / 2
        const distance = Math.abs((x - u) * Math.cos(axis) - (z - v) * Math.sin(axis))
        return distance > radius(a, w, d) + radius(b, width, depth) + 3
      })
      assert.ok(separated, 'overlapping roofs near ' + x + ', ' + z + ' and ' + u + ', ' + v)
    }
  }
})

function* fences() {
  for (const [, ...points] of boundaries) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i]
      const count = Math.ceil(Math.hypot(u - x, v - z) * 2)
      for (let j = 0; j <= count; j++) yield new Vector3(x + ((u - x) * j) / count, 0, z + ((v - z) * j) / count)
    }
  }
}

const divisions = [...fences()]
// Half extents include the projecting roof on the stand and log cover.
type Footprint = [x: number, z: number, yaw: number, halfWidth: number, halfDepth: number]
const beds: Footprint[] = gardens.map(([x, z, a, rows, length]) => [x, z, a, length / 2, rows * 0.675])
const drying: Footprint[] = lines.map(site => [...site, 3.2, 0.4])
const wood: Footprint[] = logPiles.map(site => [...site, 2.1, 0.82])
const stalls: Footprint[] = stands.map(site => [...site, 2.3, 1.2])

function gap(p: Vector3, [x, z, yaw, w, d]: Footprint) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  return Math.max(Math.abs((p.x - x) * c - (p.z - z) * s) - w, Math.abs((p.x - x) * s + (p.z - z) * c) - d)
}

test('garden beds, walls, trees and yard furniture leave the streets and houses clear', () => {
  const houses: Footprint[] = buildings.map(([, x, z, w, d, a]) => [x, z, a, w / 2, d / 2])
  const roots = yardTrees.map(([x, z]) => new Vector3(x, 0, z))
  const corners = [...beds, ...drying, ...wood, ...stalls].flatMap(([x, z, a, w, d]) =>
    [-w, w].flatMap(u =>
      [-d, d].map(
        v => new Vector3(x + u * Math.cos(a) + v * Math.sin(a), 0, z - u * Math.sin(a) + v * Math.cos(a))
      )
    )
  )
  for (const p of [...roots, ...corners, ...divisions]) {
    const label = 'near ' + p.x + ', ' + p.z
    assert.ok(nearby(p.x, p.z).d > 8, 'road shoulder ' + label)
    assert.ok(
      houses.every(h => gap(p, h) > 0.65),
      'house ' + label
    )
    for (const path of paths)
      assert.ok(
        path.points.every(q => p.distanceToSquared(q) > (path.width / 2 + 0.4) ** 2),
        'lane ' + label
      )
  }
  for (const item of [...drying, ...wood, ...stalls]) {
    assert.ok(
      divisions.every(p => gap(p, item) > 0.2),
      'fence at ' + item
    )
    assert.ok(
      roots.every(p => gap(p, item) > 0.8),
      'trunk at ' + item
    )
  }
})

test('curved garden paths pass through openings and stay clear of beds and racks', () => {
  const obstacles = [...beds, ...drying, ...wood]
  for (const p of footways.flatMap(samples)) {
    const label = 'near ' + p.x + ', ' + p.z
    assert.ok(
      divisions.every(q => p.distanceToSquared(q) > 1),
      'closed gate ' + label
    )
    assert.ok(
      obstacles.every(item => gap(p, item) > 0.8),
      'obstacle ' + label
    )
    assert.ok(
      yardTrees.every(([x, z]) => (p.x - x) ** 2 + (p.z - z) ** 2 > 1.44),
      'tree ' + label
    )
  }
})

test('tiled gates straddle a path with clearance for the folded leaves', () => {
  const walkers = footways.flatMap(samples)
  for (const [x, z, yaw] of gates) {
    const label = 'gate at ' + x + ', ' + z
    assert.ok(nearby(x, z).d > 9, label)
    assert.ok(walkers.some(p => Math.hypot(p.x - x, p.z - z) < 0.35), label)
    for (const side of [-1, 1]) {
      const u = 1.43 * side
      const leaf: Footprint = [
        x + u * Math.cos(yaw) - 0.83 * Math.sin(yaw),
        z - u * Math.sin(yaw) - 0.83 * Math.cos(yaw),
        yaw,
        0.09,
        0.75
      ]
      assert.ok(walkers.every(p => gap(p, leaf) > 0.84), label)
    }
  }
})
