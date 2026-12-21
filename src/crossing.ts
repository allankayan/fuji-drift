import * as T from 'three'
import { Grid, Props, V, color } from './geometry.ts'
import { roadReflector } from './guardrails.ts'
import { stackStones } from './stonework.ts'
import { bridgeFinish, bridgeStone, fieldstone, masonry, railFittings, terrain } from './materials.ts'
import { coping, riverStairs, westBank } from './riverbar.ts'
import { bridgeClearance, bridges, frame, meters, smooth, water } from './map.ts'

const up = new V(0, 1, 0)

// Cast the piers in courses with a chamfer around all four corners, a
// recessed collar beneath the coping and a darker, damp plinth.
function endPost(stone: Grid, plates: Grid, props: Props, station: number, side: number, end: number) {
  const { offset, dir, right } = frame(station)
  const p = offset(side * (bridgeClearance + 0.464))
  const point = (u: number, h: number, t: number) =>
    p
      .clone()
      .addScaledVector(right, -u * end)
      .addScaledVector(up, h)
      .addScaledVector(dir, t * end)
  // Elevation, half-width, half-depth, reflected light.
  const profile = [
    [-0.18, 0.462, 0.65, 0.36],
    [0.305, 0.462, 0.65, 0.77],
    [0.329, 0.454, 0.642, 1.22],
    [0.39, 0.389, 0.565, 1.05],
    [0.414, 0.387, 0.563, 0.58],
    [0.433, 0.395, 0.57, 0.72],
    [0.62, 0.395, 0.57, 1.22],
    [1.49, 0.395, 0.57, 1.42],
    [1.656, 0.395, 0.57, 0.89],
    [1.678, 0.388, 0.563, 0.46],
    [1.707, 0.388, 0.563, 0.38],
    [1.735, 0.456, 0.645, 0.53],
    [1.769, 0.456, 0.645, 1.15],
    [1.91, 0.456, 0.645, 1.37],
    [1.993, 0.361, 0.537, 1.43]
  ]
  function ring([h, w, d, light]: number[]) {
    const bevel = 0.036
    const points = [
      [-w + bevel, d],
      [w - bevel, d],
      [w, d - bevel],
      [w, -d + bevel],
      [w - bevel, -d],
      [-w + bevel, -d],
      [-w, -d + bevel],
      [-w, d - bevel]
    ]
    return points.map(([x, z]) => ({ p: point(x, h, z), x, z, h, light }))
  }
  const rings = profile.map(ring)
  for (let i = 0; i < 8; i++) {
    stone.startStrip()
    for (const row of rings) {
      for (const index of [i, (i + 1) % 8]) {
        const { p, x, z, h, light } = row[index]
        const u = [x, x - z, -z, -x - z, -x, z - x, z, x + z][i]
        stone.add(
          p.x,
          p.y,
          p.z,
          color(0xfffcf9, light),
          0.37 * i + 0.13 * side + u / 3.5,
          h / 3.5 + 0.34 + 0.083 * end
        )
      }
    }
  }
  // Triangulate the octagonal top between corresponding bevels.
  stone.startStrip()
  for (const i of [6, 5, 7, 4, 0, 3, 1, 2]) {
    const { p, x, z } = rings[rings.length - 1][i]
    stone.add(p.x, p.y, p.z, color(0xffffff, 1.24), x / 3.5, z / 3.5)
  }

  // Retain the village's bronze inscription from the original atlas.
  const yaw = Math.atan2(-dir.z, dir.x)
  const plaque = point(0, 1.041, 0.583)
  props.place('box', plaque.x, plaque.y, plaque.z, 0.038, 1.074, 0.406, 0x51412e, yaw)
  plates.startStrip()
  for (const [x, h, u, v] of [
    [-0.19, 1.56, 206, 21],
    [0.19, 1.56, 422, 21],
    [-0.19, 0.526, 206, 605],
    [0.19, 0.526, 422, 605]
  ]) {
    const q = point(x, h, 0.604)
    plates.add(q.x, q.y, q.z, color(0xffffff, 1.32), u / 1254, 1 - v / 1254)
  }
  const axis = new T.Quaternion().setFromUnitVectors(up, dir.clone().multiplyScalar(end))
  for (const x of [-0.172, 0.172])
    for (const h of [0.548, 1.538]) {
      const a = point(x, h, 0.609)
      props.place('peg', a.x, a.y, a.z, 0.024, 0.013, 0.024, 0xb39767, axis)
    }

  const lamp = new T.Mesh(roadReflector, railFittings)
  lamp.scale.setScalar(1.37)
  lamp.position.copy(point(side * end * 0.256, 1.73, 0.411))
  lamp.rotation.y = yaw
  lamp.castShadow = lamp.receiveShadow = true
  props.details.add(lamp)
  for (let i = 0; i < 7; i++) {
    const pos = point(-side * end * (0.68 + 0.267 * Math.sin(i)), 0, 0.55 + i * 0.26)
    props.cover.add(pos.x, pos.z, i % 2 ? 'leaves' : 'blue', 0.46 + 0.19 * Math.sin(i * 2.35))
  }
}

export function crossing(props: Props) {
  const { s, half } = bridges[1]
  const stone = new Grid(2),
    plates = new Grid(2)
  for (const side of [-1, 1]) for (const end of [-1, 1]) endPost(stone, plates, props, s + end * half, side, end)
  embankment(props)
  plates.mesh(props.details, bridgeFinish)
  const posts = stone.mesh(props.details, bridgeStone)
  posts.castShadow = true
  posts.layers.enable(1)
}

// Follow the bend rather than repeating straight wall modules. The damp
// toe is hidden in the gravel bars, and the backfill rejoins the hillside.
function embankment(props: Props) {
  const face = new Grid(5)
  const grass = new Grid(6)
  const bankTop = (z: number) =>
    water(z) + (coping(z) - water(z) + .52) * smooth(z, 726, 735) - .52
  stackStones(props.details, fieldstone, {
    seed: 726, length: 41, setting: 'river', plants: props,
    section: u => {
      const z = 726+u, x = westBank(z)
      return {
        foot: new V(x+.06, water(z)-.73,z),
        crown: new V(x-1.39, bankTop(z),z),
        outward: new V(1,0,0)
      }
    }
  })
  let length = 0
  for (let i = 0; i <= 82; i++) {
    const z = 726 + i * 0.5
    const x = westBank(z)
    const y = water(z)
    const top = bankTop(z)
    length += Math.hypot(0.5, westBank(z - 0.5) - x)
    for (const [d, h, light] of [
      [0.06, -0.73, 0.34],
      [-0.26, 0.076, 0.57],
      [-1.28, top - y - 0.263, 1.08],
      [-1.39, top - y, 0.91],
      [-1.91, top - y - 0.019, 1.12]
    ]) {
      face.add(x + d, y + h, z, color(0xe1dfd5, light), length / 4.83, (h + 1.6 + Math.max(-d - 1.39, 0)) / 4.83)
    }
    for (let j = 0; j <= 5; j++) {
      const u = x - 1.85 - j * 1.52
      const natural = props.cover.terrain.elevation(u, z)
      const h = T.MathUtils.lerp(top - 0.058, natural - 0.26, j / 5)
      grass.add(u, h, z, color(0x909e46))
      if (j === 5 || h < natural - 0.1 || riverStairs.occupied(u, z, 0.68) || z > 764) continue
      props.cover.add(u, z, i % 8 ? 'grass' : 'buttercup', 0.64 + 0.24 * Math.cos(i * 2.7 + j * 3), h)
      if (!j) {
        props.cover.add(u + 0.55, z, i % 5 ? 'plume' : 'leaves', 0.83, h)
        if (i % 4 === 0) props.place('fern', u + 0.7, h + 0.13, z, 1.8, 1.56, 1.86, 0xc0d499, i)
        if (i % 11 === 6) props.place('azalea', u - 0.5, h + 0.74, z, 3.8, 2.1, 3.3, 0xe9a7a3, i)
      }
    }
  }
  face.mesh(props.details, masonry).castShadow = true
  grass.mesh(props.details, terrain)
  const { count, run, rise, point, yaw, top, end } = riverStairs
  for (let j = 0; j < count; j++) {
    const tread = point(0, ((j + 0.5) * run) / count - 0.07)
    const y = top - (j * rise) / count
    const h = y - end + 0.35
    const wet = water(tread.z) + .28
    const base = y - h
    // A continuous tide mark follows the slope through the individual risers.
    const line = Math.min(y,wet)
    if (line > base)
      props.place('stainedStone',tread.x,(base+line)/2,tread.z,1.96,line-base,run/count+.012,0x697260,yaw)
    if (y > line)
      props.place('stainedStone',tread.x,(line+y)/2,tread.z,1.96,y-line,run/count+.012,0xc0bfb4,yaw)
    props.place('stainedStone',tread.x,y-.04,tread.z,2.01,.094,run/count+.055,
      y < wet ? 0x888a7b : j % 4 ? 0xf6f3eb : 0xe9e6d9,yaw)
  }
  // Survey staff mounted just downstream where the wall meets the flow.
  const z = 759.34,
    x = westBank(z) + 0.27
  const y = water(z)
  props.place('box', x, y + 1.38, z, 0.19, 4.01, 0.22, 0x66543a, yaw)
  const staff = new V(x, y, z).addScaledVector(new V(Math.sin(yaw), 0, Math.cos(yaw)), 0.136)
  const unit = 0.1 / meters
  for (let i = -2; i < 30; i++) {
    const h = y + (i + 0.5) * unit
    const tick = i % 5 === 0
    props.place('fitting', staff.x, h, staff.z, 0.39, unit, 0.06, tick ? 0xa43524 : 0xd9d3be, yaw)
    const v = tick ? 0.01 : -0.095
    props.place(
      'fitting',
      staff.x + 0.05 * Math.sin(yaw) + v * Math.cos(yaw),
      h,
      staff.z + 0.05 * Math.cos(yaw) - v * Math.sin(yaw),
      tick ? 0.31 : 0.183,
      0.021,
      0.036,
      0x312c29,
      yaw
    )
  }
}
