import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BufferGeometry, Float32BufferAttribute, Vector2, Vector3 } from 'three'
import { axleSlip, spawn } from '../src/driving.ts'
import { erosion, erosionAt } from '../src/erosion.ts'
import { kerbChips, stonePatches } from '../src/gravel.ts'
import { channelEdge } from '../src/channels.ts'
import { bridges, frame, length, pavementEnd, pavementStart } from '../src/map.ts'
import { wheelbase, wheelLoad } from '../src/ride.ts'
import { rutHeight, sampleSoil, trafficLine } from '../src/ruts.ts'
import { voice } from '../src/sound.ts'
import { impacts, sprayRate } from '../src/spray.ts'
import { roadProjection } from '../src/tracks.ts'

const bed = erosion()
const dry = { wet: 0, pool: 0 }
const mud = { wet: 1, pool: 0 }
const water = { wet: 1, pool: 1 }

test('loose chips follow the graded triangles and leave the compacted paths clear', () => {
  const road = new BufferGeometry()
  const points = [], coordinates = []
  for (const z of [0, 12]) {
    for (const x of [-5, 5]) {
      points.push(x, .05 * x - .125 * z, z)
      coordinates.push(x, 1000 + z)
    }
  }
  road.setAttribute('position', new Float32BufferAttribute(points, 3))
  road.setAttribute('uv', new Float32BufferAttribute(coordinates, 2))
  road.setIndex([0, 2, 3, 0, 3, 1])
  function scatter(moisture: number, paved = 0, deck = -20) {
    road.setAttribute('water', new Float32BufferAttribute(Array(4).fill(moisture), 1))
    road.setAttribute('wear', new Float32BufferAttribute(Array(4).fill([0, .5, paved, deck]).flat(), 4))
    return stonePatches(road, bed)
  }
  const patches = scatter(.13)
  assert.deepEqual(patches, scatter(.13))
  assert.equal(patches.length, 1)
  const { bounds, chips } = patches[0]
  assert.ok(chips.length > 0)
  for (let i = 0; i < chips.length; i += 8) {
    const [x, y, z, diameter, dx, dz, lateral, station] = chips.slice(i, i + 8)
    assert.ok(bounds.containsPoint(new Vector3(x, y, z)))
    assert.ok(Math.abs(y - (.05 * x - .125 * z)) < 1e-6)
    assert.ok(Math.abs(dx - .05) < 1e-6 && Math.abs(dz + .125) < 1e-6)
    assert.ok(Math.abs(x - lateral) < 1e-6 && Math.abs(z + 1000 - station) < 1e-6)
    assert.ok(diameter > 0 && diameter < .15)
    const groove = .97 + .045 * Math.sin(.47 * station + Math.sign(x))
    assert.ok(Math.abs(Math.abs(x) - groove) > .08)
  }
  assert.deepEqual(scatter(.86), [])
  road.setAttribute('water', new Float32BufferAttribute([0, 0, 1, 1], 1))
  const [shore] = stonePatches(road, bed)
  for (let i = 2; i < shore.chips.length; i += 8) assert.ok(shore.chips[i] < .45 * 12)
  assert.deepEqual(scatter(.13, 1), [])
  assert.deepEqual(scatter(.13, 0, 5), [])
})

test('countersteer can align the front tires while the rear slides and loads the outside wheel', () => {
  const car = spawn(900)
  car.forward = 20
  car.sideways = -5
  car.yawRate = .7
  car.wheelAngle = Math.atan2(car.sideways + .5 * wheelbase * car.yawRate, car.forward)
  assert.equal(axleSlip(car, true), 0)
  assert.ok(axleSlip(car, false) > .25)
  car.roll = .04
  car.transfer = .05
  car.verticalLoad = .86
  const [rl, rr, fl, fr] = [false, true].flatMap(front => [-1, 1].map(side => wheelLoad(car, front, side)))
  assert.ok(rl > rr && fl > fr && rl > fl && rr > fr)
  assert.ok(Math.abs((rl + rr + fl + fr) / 4 - car.verticalLoad) < 1e-8)
})

test('the two depressions have broken raised edges and cut deeper into wet clay', () => {
  for (const side of [-1, 1]) {
    function depth(s: number) {
      const { line } = trafficLine(s)
      const x = line + side * .97
      assert.equal(rutHeight(s, line), 0)
      assert.ok(rutHeight(s, x) < 0)
      for (const edge of [-.32, .32]) assert.ok(rutHeight(s, x + edge) > 0)
      return -rutHeight(s, x)
    }
    assert.ok(depth(900) > 2 * depth(2700))
    assert.ok(depth(1170) > 2 * depth(2800))
  }
  for (const s of [0, length, pavementEnd - 1, pavementStart + 1, ...bridges.map(b => b.s)]) {
    assert.equal(rutHeight(s, trafficLine(s).line + 1), 0)
  }
  assert.ok(Math.abs(rutHeight(length + 900, -.6) - rutHeight(900, -.6)) < 1e-10)
})

test('wheel contacts use the actual road triangle for both height and soil coordinates', () => {
  const rows = Math.ceil(length)
  const road = new BufferGeometry()
  const positions = new Float32BufferAttribute(6 * (rows + 1), 3)
  const uv = new Float32BufferAttribute(4 * (rows + 1), 2)
  for (const i of [899, 900]) {
    const s = i * length / rows
    for (const j of [0, 1]) {
      const x = 6 * (2 * j - 1), p = frame(s).offset(x)
      positions.setXYZ(i * 2 + j, p.x, i - 899 + 2 * j, p.z)
      uv.setXY(i * 2 + j, x, s)
    }
  }
  road.setAttribute('position', positions)
  road.setAttribute('uv', uv)
  const project = roadProjection(road)
  const point = new Vector3(), result = new Vector2()
  for (const index of [1798, 1800, 1801]) point.add(new Vector3().fromBufferAttribute(positions, index))
  point.divideScalar(3)
  point.y = -10
  assert.ok(project(point, result))
  assert.ok(Math.abs(point.y - 4 / 3) < 1e-5)
  assert.ok(Math.abs(result.x + 2) < 1e-5)
  assert.ok(Math.abs(result.y - (900 - 1 / 3) * length / rows) < .0001)
  assert.equal(project(frame(900).offset(11), result), false)
})

test('soil heights sample texel centres and filter across both wrapping seams', () => {
  const { width, height, data } = bed.image
  assert.equal(erosionAt(bed, .5 / width, .5 / height), data![0] / 255)
  const last = width * height - 1
  const corners = (data![0] + data![width - 1] + data![last - width + 1] + data![last]) / (4 * 255)
  assert.equal(erosionAt(bed, -1, 2), corners)
  assert.equal(erosionAt(bed, -.125, -.25), erosionAt(bed, .875, .75))
})

test('standing water varies along a wet rut and does not carry onto gravel, bridges or asphalt', () => {
  const patch = { ...dry }
  function sample(s: number) {
    const x = trafficLine(s).line + .97
    return sampleSoil(bed, frame(s).offset(x), new Vector2(x, s), patch)
  }
  assert.ok(sample(900))
  assert.ok(patch.wet > .9 && patch.pool > .8)
  assert.ok(sample(1000))
  assert.ok(patch.wet > .9 && patch.pool < .1)
  assert.ok(sample(2700))
  assert.deepEqual(patch, dry)
  for (const s of [30, ...bridges.map(b => b.s)]) {
    sample(900)
    assert.equal(sample(s), false)
    assert.deepEqual(patch, dry)
  }
})

test('a single wheel hitting water raises the hiss and clay muffles the gravel', () => {
  const car = spawn(900)
  car.forward = 22
  const sound = (wheel: typeof dry) => voice(car, 0, 1, [dry, dry, dry, wheel])
  assert.equal(sound(dry).spray, 0)
  assert.ok(sound(water).spray > sound(mud).spray)
  assert.ok(sound(mud).gravel < sound(dry).gravel)
  car.forward = 0
  assert.equal(sound(water).spray, 0)
})

test('camera spray requires forward momentum and increases with slip and standing water', () => {
  for (const speed of [-20, 0, 7]) assert.equal(sprayRate(water, speed, 1), 0)
  assert.equal(sprayRate(dry, 35, 1), 0)
  assert.ok(sprayRate(mud, 12, 0) < sprayRate(mud, 22, 0))
  assert.ok(sprayRate(mud, 22, 0) < sprayRate(water, 22, 0))
  assert.ok(sprayRate(water, 22, 0) < sprayRate(water, 22, 1))
})

test('lens hits arrive after flight, agree across frame rates, expire and clear on seek', () => {
  const spray = impacts()
  function simulate(fps: number, seconds: number, exposure = 1) {
    spray.reset(900)
    for (let i = 0; i < fps * seconds; i++) {
      spray.advance(1 / fps)
      spray.throwMud(1 / fps, water, water, 22, 0, 0, exposure, 16 / 9)
    }
    return spray.drops.filter(d => d.age >= 0 && d.age < d.life).map(d => [d.x, d.y, d.radius])
  }
  assert.equal(simulate(60, 2, 0).length, 0)
  assert.equal(simulate(60, .25).length, 0)
  assert.ok(spray.drops.some(d => d.age < 0 && d.life > 0))
  const slow = simulate(30, 1)
  assert.ok(slow.length > 0)
  assert.deepEqual(simulate(120, 1), slow)
  spray.advance(4)
  assert.ok(spray.drops.every(d => d.age >= d.life))
  simulate(60, 1)
  spray.reset()
  assert.ok(spray.drops.every(d => d.life === 0))
})

test('kerb grit hugs both sealed edges and follows the road camber across the lap line', () => {
  function strip(side:number, station:number, paved=1) {
    const road=new BufferGeometry()
    const pos:number[]=[], uv:number[]=[], wear:number[]=[]
    for(const z of [0,9]) for(const u of [4,6]) {
      const x=u*side
      pos.push(x,.12*x-.05*z+3,z)
      uv.push(x,station+z)
      wear.push(0,0,paved,0)
    }
    road.setAttribute('position',new Float32BufferAttribute(pos,3))
    road.setAttribute('uv',new Float32BufferAttribute(uv,2))
    road.setAttribute('wear',new Float32BufferAttribute(wear,4))
    road.setIndex([0,2,1,1,2,3])
    return kerbChips(road)
  }
  for(const s of [-1,1]) for(const start of [length-17,19]) {
    const patches=strip(s,start)
    assert.ok(patches.length>0)
    assert.deepEqual(patches,strip(s,start))
    for (const {bounds,chips} of patches) {
      for(let i=0;i<chips.length;i+=8) {
        const [x,y,z,size,dx,dz,u,t]=chips.slice(i,i+8)
        assert.ok(bounds.containsPoint(new Vector3(x,y,z)))
        assert.ok(x*s>4.8 && Math.abs(x)+size/2<channelEdge-.1)
        assert.ok(Math.abs(y-(.12*x-.05*z+3))<1e-5)
        assert.ok(Math.abs(dx-.12)<1e-5 && Math.abs(dz+.05)<1e-5)
        assert.ok(Math.abs(u-x)<1e-5 && Math.abs(t-z-start)<.001)
      }
    }
  }
  assert.deepEqual(strip(1,370),[])
  assert.deepEqual(strip(-1,15,0),[])
})
