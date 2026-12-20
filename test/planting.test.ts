import assert from 'node:assert/strict'
import { test } from 'node:test'
import { frame, ground, inPaddy, nearby, river, shore, shrine, shrinePoint, width } from '../src/map.ts'
import { cherryRun, cherryStart, field, forest, meadows, Planting } from '../src/planting.ts'

const trees = forest(new Planting())

test('trees are rooted on land outside the driving surface, fields and water', () => {
  for (const { x, y, z, h, species } of trees) {
    const road = nearby(x, z)
    assert.equal(y, ground(x, z, road))
    assert.ok(road.d >= 9)
    assert.ok(shore(x) - z >= 8)
    assert.ok(Math.abs(x - river(z)) >= width(z) + 7)
    assert.ok(!inPaddy(x, z))
    if (road.d > 14) assert.equal(field(x, z), undefined)
    if (species === 'maple' && y + 0.27 * h < road.y + 4) assert.ok(road.d >= 7 + 0.75 * h)
  }
})

test('the shrine approach stays open between the hairpin and both torii posts', () => {
  const [cherryX, cherryZ] = shrinePoint(18, -4)
  assert.ok(trees.some(t => t.species === 'cherry' && t.x === cherryX && t.z === cherryZ))
  // Check lines from the two edges of the approach to both gateposts.
  for (const start of [-7, 3]) for (const post of [-5.34, 5.34]) {
    const [x, z] = shrinePoint(start, 39)
    const [u, v] = shrinePoint(post, 3)
    const dx = u - x, dz = v - z
    for (const tree of trees) {
      const t = ((tree.x - x) * dx + (tree.z - z) * dz) / (dx * dx + dz * dz)
      if (t < 0 || t > 1) continue
      assert.ok(Math.hypot(tree.x - x - t * dx, tree.z - z - t * dz) > 1 + .022 * tree.h)
    }
  }
  const top = ground(...shrinePoint(0, shrine.foot - shrine.run))
  assert.equal(top, ground(shrine.x, shrine.z))
  assert.ok(Math.abs(top - ground(...shrinePoint(0, shrine.foot)) - shrine.rise) < .05)
})

test('blossoms follow the lake shoulder all the way through Cherry Lane', () => {
  const stations: number[] = []
  for (const { x, z, species, angle } of trees) {
    if (species !== 'cherry') continue
    const { d, s } = nearby(x, z)
    if (d > 17.1 || s < cherryStart - 1 || s > cherryStart + cherryRun) continue
    const { p, right } = frame(s)
    assert.ok((x - p.x) * right.x + (z - p.z) * right.z < -9)
    assert.ok(Math.cos(angle) * right.x + Math.sin(angle) * right.z > 0)
    stations.push(s - cherryStart)
  }
  stations.sort((a, b) => a - b)
  assert.equal(stations.length, 12)
  assert.ok(stations[0] < 1 && stations.at(-1)! > cherryRun - 12)
  for (let i = 1; i < stations.length; i++) assert.ok(stations[i] - stations[i - 1] < 25)
})

test('footprints override planting and raised banks supply the root elevation', () => {
  const plan = new Planting()
  plan.reserve(425, 560, 12)
  const p = frame(825).offset(11)
  const y = ground(p.x, p.z) + 3
  plan.banks.push({ x: p.x, y, z: p.z })
  const layout = forest(plan)
  assert.ok(trees.some(t => t.x === 425 && t.z === 560 && t.species === 'cherry'))
  assert.ok(layout.every(t => Math.hypot(t.x - 425, t.z - 560) >= 12))
  assert.ok(layout.some(t => t.x === p.x && t.z === p.z && t.y === y && t.species === 'cedar'))
})

test('wild ground cover stays off the road and out of water and reserved turnoffs', () => {
  const plan = new Planting()
  const turnoff = frame(825).offset(9)
  plan.reserve(turnoff.x, turnoff.z, 7)
  const species = new Set<string>()
  const shoulders = new Set<number>()
  meadows(plan, (x, z, kind, height) => {
    const road = nearby(x, z)
    assert.ok(road.d >= 6)
    assert.ok(shore(x) - z >= 8)
    assert.ok(Math.abs(x - river(z)) >= width(z) + 7)
    assert.ok(!inPaddy(x, z))
    assert.ok(!plan.occupied(x, z))
    assert.ok(height > 0)
    if (road.d < 7) {
      assert.ok(height < 1)
      shoulders.add(Math.floor(road.s / 100))
    }
    species.add(kind)
  })
  assert.ok(shoulders.size >= 35)
  assert.equal(species.size, 8)
})
