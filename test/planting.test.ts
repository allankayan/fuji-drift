import assert from 'node:assert/strict'
import { test } from 'node:test'
import { frame, ground, inPaddy, nearby, river, shore, shrine, shrinePoint, width } from '../src/map.ts'
import { GrassMap, landStep } from '../src/grass.ts'
import { banks, cherryRun, cherryStart, field, forest, meadows, plantBank, Planting, understory, type Tree } from '../src/planting.ts'

const trees = forest(new Planting())

test('exposed banks around the lap keep rooted cover clear of crops, roads and river gravel', () => {
  // Sample a 12 m square on each slope. Count occupied metres so a single
  // clump cannot satisfy the coverage check for a whole hillside.
  const sites = {
    orchard: [239, 568], cedars: [357, 241], upstream: [703, 122],
    ridge: [960, 242], forest: [1424, 346], granary: [1025, 372],
    pasture: [894, 428], cottage: [978, 535], bridge: [677, 758]
  }
  for (const [name, [u, v]] of Object.entries(sites)) {
    const bank = banks[name as keyof typeof sites]
    const x0 = Math.floor(bank.left / landStep) * landStep - landStep
    const z0 = Math.floor(bank.top / landStep) * landStep - landStep
    const cols = Math.ceil((bank.right - x0) / landStep) + 2
    const rows = Math.ceil((bank.bottom - z0) / landStep) + 2
    const soil = new GrassMap(x0, z0, landStep, cols, rows)
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const x = x0 + i * landStep, z = z0 + j * landStep
        const road = nearby(x, z)
        soil.set(x, z, ground(x, z, road), { r: .1, g: .24 }, road.d - 6.55)
      }
    const cells = new Set<string>()
    plantBank(bank, soil, (x, y, z, height, dx, dy, dz) => {
      assert.equal(y, soil.elevation(x, z))
      assert.ok(height > 0 && Number.isFinite(dy))
      assert.ok(soil.canPlant(x, z, Math.hypot(dx, dz) / 2))
      assert.ok(!inPaddy(x, z) && field(x, z) !== 0xffc526)
      assert.ok(Math.abs(x - river(z)) >= width(z) + 7)
      if (Math.abs(x - u) < 6 && Math.abs(z - v) < 6) cells.add(Math.floor(x) + ',' + Math.floor(z))
    })
    assert.ok(cells.size >= 45, name + ' has only ' + cells.size + ' planted metres')
  }
})

test('fern and scrub colonies follow the ground and leave paths and buildings clear', () => {
  const soil = new GrassMap(180, 370, 2.5, 25, 25)
  for (let x = 180; x <= 240; x += 2.5)
    for (let z = 370; z <= 430; z += 2.5)
      soil.set(x, z, 22 + .45 * (z - 400), { r: .1, g: .24 }, Math.abs(x - 210) - 2)
  soil.clear(224, 400, 6, 8, 0, true)
  const stand: Tree[] = []
  for (let x = 185; x < 240; x += 7)
    for (let z = 375; z < 430; z += 7)
      stand.push({ x, z, y: soil.elevation(x, z), h: 24, species: 'cedar', angle: 0, detail: false })
  function grow() {
    const sites: number[][] = []
    understory(stand, soil, (x, y, z, h, a, fern) => {
      assert.equal(y, soil.elevation(x, z))
      assert.ok(h > 0 && Math.abs(x - 210) > 2 + h)
      assert.ok(Math.abs(x - 224) > 6 + h || Math.abs(z - 400) > 8 + h)
      sites.push([x, y, z, h, a, Number(fern)])
    })
    return sites
  }
  const first = grow()
  assert.ok(first.some(site => site[5] === 1))
  assert.ok(first.some(site => site[5] === 0))
  assert.deepEqual(grow(), first)
  stand.reverse()
  const byPosition = (a: number[], b: number[]) => a[0] - b[0] || a[2] - b[2]
  assert.deepEqual(grow().sort(byPosition), first.sort(byPosition))
})

test('regrowth fills the hollow but leaves the western pear rows clear', () => {
  const soil = new GrassMap(142, 575, 2.5, 31, 31)
  for (let x = 142; x <= 217; x += 2.5)
    for (let z = 575; z <= 650; z += 2.5)
      soil.set(x, z, 15, { r: .1, g: .24 }, 5)
  const stand: Tree[] = []
  for (let x = 152; x < 207; x += 7)
    for (let z = 585; z < 646; z += 7)
      stand.push({ x, z, y: 15, h: 24, species: 'cedar', angle: 0, detail: false })
  const sites: number[] = []
  understory(stand, soil, (_x, _y, z) => sites.push(z))
  assert.ok(sites.some(z => z > 615))
  assert.ok(sites.every(z => z <= 633))
})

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
