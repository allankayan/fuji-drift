import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {
  approaches,
  doorOffset,
  farmGrade,
  farmPoint,
  farms,
  hasLeanTo,
  shedRun,
  shedSide
} from '../src/farmLots.ts'
import { farmSurface, flutes, halfRound, pressedSheet } from '../src/farmSurfaces.ts'
import { GrassMap, landStep } from '../src/grass.ts'
import { ground, inPaddy, nearby } from '../src/map.ts'
import { banks, plantBank } from '../src/planting.ts'
import { transition } from '../src/visibility.ts'

test('both slopes facing the sunflower field carry rooted grass below the buildings', () => {
  const soil = new GrassMap(1210, 510, landStep, 36, 16)
  for (let x = 1210; x <= 1297.5; x += landStep)
    for (let z = 510; z <= 547.5; z += landStep)
      soil.set(x, z, ground(x, z), { r: .1, g: .24 }, nearby(x, z).d - 6.55)
  for (const lot of farms)
    soil.clear(...farmPoint(lot, 0, 1.32), lot.width / 2 + .61, lot.depth / 2 + 1.99, lot.yaw, true)
  const barn = new Set<string>(), loft = new Set<string>()
  plantBank(banks.farm, soil, (x, y, z, height, dx, dy, dz, kind) => {
    assert.ok(soil.canPlant(x, z, Math.hypot(dx, dz) / 2))
    assert.equal(y, soil.elevation(x, z))
    assert.equal(dy, soil.elevation(x + dx / 2, z + dz / 2) - soil.elevation(x - dx / 2, z - dz / 2))
    assert.ok(height > 0)
    if (kind !== 'grass' && kind !== 'sedge') return
    const cell = Math.floor(x) + ',' + Math.floor(z)
    if (x >= 1228 && x < 1245 && z >= 526 && z < 533) barn.add(cell)
    if (x >= 1260 && x < 1275 && z >= 524 && z < 532) loft.add(cell)
  })
  assert.ok(barn.size > 90 && loft.size > 90)
})

test('east-bank footings and lean-tos sit on the rendered land, clear of the route and rice beds', () => {
  for (const lot of farms) {
    // Match the triangles of the land grid, including its world-space
    // alignment. Sampling the analytical height alone misses the corners.
    const x0 = Math.floor(lot.x / landStep) * landStep - 20
    const z0 = Math.floor(lot.z / landStep) * landStep - 20
    const terrain = new GrassMap(x0, z0, landStep, 17, 17)
    for (let x = x0; x <= x0 + 40; x += landStep)
      for (let z = z0; z <= z0 + 40; z += landStep) terrain.set(x, z, ground(x, z), { r: 1, g: 1 }, 0)
    function check(u: number, v: number, leanTo = false) {
      const [x, z] = farmPoint(lot, u, v)
      const id = lot.kind + ' at ' + x + ', ' + z
      const offset = terrain.elevation(x, z) - lot.level
      assert.ok(offset > -0.2 && offset < (leanTo ? 0.115 : 0.2), id + ' is off grade')
      assert.ok(nearby(x, z).d > 10, id + ' reaches the verge')
      assert.ok(!inPaddy(x, z), id + ' overlaps the rice')
    }
    for (let i = 0; i <= 20; i++)
      for (let j = 0; j <= 12; j++) {
        check((i / 20 - 0.5) * lot.width, (j / 12 - 0.5) * lot.depth)
        if (hasLeanTo(lot))
          check(shedSide(lot) * (lot.width / 2 + (i / 20) * shedRun(lot)), (j / 12 - 0.5) * lot.depth * 0.71, true)
      }
  }
})

test('farm paths start at their doors and earthworks leave the road profile untouched', () => {
  for (const [i, lot] of farms.entries()) {
    const { samples, radius } = approaches[i]
    assert.deepEqual(samples[0], farmPoint(lot, doorOffset(lot), lot.depth / 2 + 1.5))
    for (const [j, [x, z]] of samples.entries()) {
      if (j) assert.ok(Math.hypot(x - samples[j - 1][0], z - samples[j - 1][1]) <= 1.001)
      assert.ok(nearby(x, z).d > 6 + radius)
      assert.ok(!inPaddy(x, z))
    }
    for (const d of [0, 5, 8, 10]) assert.equal(farmGrade(lot.x, lot.z, 13, d), 13)
    assert.equal(farmGrade(lot.x, lot.z, 13, 20), lot.level)
  }
})

test('corrugated sheets meet at the same rib height and tangent on both ends', () => {
  const panel = pressedSheet()
  const { position, normal } = panel.attributes
  const stride = 6 * flutes + 1
  assert.equal(position.count, 2 * stride)
  for (const row of [0, stride]) {
    const last = row + stride - 1
    assert.equal(position.getX(last) - position.getX(row), 1)
    assert.equal(position.getY(last), position.getY(row))
    assert.ok(position.getY(row) - position.getY(row + 3) > 0.037)
    for (const i of [row, last]) {
      assert.ok(Math.abs(normal.getX(i)) < 1e-6)
      assert.equal(normal.getY(i), 1)
    }
  }
})

test('the eave channel remains open above and contains a lower return', () => {
  const { position, normal } = halfRound().attributes
  let bottom = 0
  for (let i=0; i<position.count; i++) {
    // The local X axis points up after the quarter turn at placement.
    assert.ok(position.getX(i) <= 1e-6)
    bottom = Math.min(bottom,position.getX(i))
    assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(normal,i).length()-1)<1e-6)
  }
  assert.ok(bottom < -.49)
})

test('cedar and steel keep separate PBR programs through the near-detail fade', () => {
  const map = new T.Texture(),
    surface = new T.Texture()
  const cedar = farmSurface(map, surface)
  const steel = farmSurface(map, surface, true)
  assert.notEqual(cedar.customProgramCacheKey(), steel.customProgramCacheKey())
  for (const material of [steel, cedar, transition(cedar, 114)]) {
    const shader = { ...T.ShaderLib.standard, uniforms: {} } as T.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader, {} as T.WebGLRenderer)
    assert.match(shader.fragmentShader, /texture2D\(normalMap,vNormalMapUv\)/)
    assert.match(shader.fragmentShader, /roughnessFactor = clamp\(finish.b/)
    assert.equal(shader.fragmentShader.includes('metalnessFactor = mix'), material === steel)
    assert.equal(shader.vertexShader.includes('detailWeight'), material !== cedar && material !== steel)
  }
})
