import test from 'node:test'
import assert from 'node:assert/strict'
import { ground, river, water, width } from '../src/map.ts'
import { channelBed, gravelFans, riverBar, riverStairs, riverWakes, streamLevel } from '../src/riverbar.ts'
import { wornRock } from '../src/riverStone.ts'

test('the raised bed leaves a continuous submerged channel and rejoins the valley grade', () => {
  for (let z=-240; z<946; z+=.5) {
    const x = river(z)
    const base = ground(x,z)
    const bed = channelBed(x,z,riverBar(x,z,base))
    assert.ok(bed >= base && bed < water(z), 'channel at '+z)
    for (const side of [-1,1]) {
      const bank = x+side*(width(z)+6)
      const grade = ground(bank,z)
      assert.equal(channelBed(bank,z,grade),grade)
    }
  }
})

test('shingle scatter stays off the stairs and is independent of the global scenery seed', () => {
  const fans = [...gravelFans()]
  assert.deepEqual(fans,[...gravelFans()])
  for (const {x,z,r} of fans) assert.ok(!riverStairs.occupied(x,z,r))
})

test('wakes occupy less than a megabyte before mipmaps', () => {
  const {texture} = riverWakes()
  assert.ok(texture.image.data!.byteLength < 1000000)
  texture.dispose()
})

test('worn rock levels share a bounded silhouette and have finite unit normals', () => {
  for (const detail of [0,1,2,3,8]) {
    const g = wornRock(detail,.8)
    const {position, normal, uv} = g.attributes
    assert.equal(g.index!.count,60*(detail+1)**2)
    for (let i=0; i<position.count; i++) {
      const r = Math.hypot(position.getX(i),position.getY(i),position.getZ(i))
      assert.ok(r>.25 && r<.8)
      assert.ok(Math.hypot(uv.getX(i),uv.getY(i))<=Math.PI+.001)
      assert.ok(Math.abs(1-Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i)))<.0001)
    }
    g.dispose()
  }
})

test('the river surface stays above the lake plane through the mouth', () => {
  for (let z=900; z<=946; z+=2) assert.ok(streamLevel(z)>0)
})
