import { renderRoad } from './reflections.ts'
import { expansionJoint, viaduct } from './viaduct.ts'
import { roadsides } from './roadsides.ts'
import { relief } from './ride.ts'
import { crossing } from './crossing.ts'
import { channelEdge, channelInset } from './channels.ts'
import * as T from 'three'
import { roadMaterial, trackMaterial, cartTrack } from './materials.ts'
import { Grid, Props, V, color, pick, random } from './geometry.ts'
import {
  type Point,
  bridgeClearance,
  bridges,
  frame,
  ground,
  length,
  millRoad,
  moisture,
  meters,
  surface,
  at,
  smooth,
  vergeFade,
  roadProfile,
  shore
} from './map.ts'

export function lane(scene: T.Scene, props: Props, points: Point[], width: number, tint = 0xdbcdbd, street = false) {
  const curve = new T.CatmullRomCurve3(points.map(([x, z]) => new V(x, 0, z)))
  const margin: number[] = []
  const grid = new Grid(5),
    steps = Math.ceil(curve.getLength())
  for (let i = 0; i <= steps; i++) {
    const p = curve.getPointAt(i / steps),
      t = curve.getTangentAt(i / steps)
    props.planting.reserve(p.x, p.z, width / 2 + 2)
    props.cover.terrain.clear(p.x, p.z, 2.4, width / 2, Math.atan2(-t.z, t.x))
    for (let k = -2; k <= 2; k++) {
      const spread = Math.abs(k) === 2 ? 0.18 * Math.sin(i * 2.7 + k) + 0.26 * Math.sin(i * 0.39 - k) : 0
      const x = p.x - t.z * ((k * width) / 4 + spread),
        z = p.z + t.x * ((k * width) / 4 + spread)
      if (!street && Math.abs(k) === 2 && p.z > 785 && i % 4 !== 0)
        props.cover.add(x, z, i % 5 ? 'grass' : 'plume', 0.32 + 0.17 * Math.sin(i * 1.73))
      const shade = color(tint, 0.94 + random() * 0.08)
      if (!street) {
        grid.add(x, ground(x, z) + 0.13, z, shade, k / 4 + .5, i / 6)
        continue
      }
      const y = props.cover.terrain.elevation(x,z)
      const verge = Math.abs(k) === 2
      const raised = k === 0 ? .114 : verge ? .026 : .058
      // Ease into the beach and vary the exposed edge across the width of
      // the lane. The shader chips away the last few centimetres of gravel.
      const beach = smooth(shore(x) - z + .59*Math.sin(x*2.7), .32, 6)
      const lift = raised * beach - .026*(1-beach)
      grid.add(x, y + lift, z, shade, k * width / 4, i / 5)
      margin.push(width/2,beach)
      if (i <= 9 || i >= steps-3 || beach < .83) continue
      if (k === 0 && Math.sin(i*.27) + .43*Math.sin(i*2.7) > -.29) {
        // Small irregular patches, with the longer blades across the grade.
        for(let j=0;j<3;j++) {
          const across = .19*Math.sin(i * 5.65+2.2*j)
          const along = .23*Math.cos(i*13.39+j*2)
          const u = x - t.z*across + t.x*along, v = z + t.x*across + t.z*along
          const h = .149 + .084 * Math.sin(i*.71+j*5.1)**2
          props.cover.add(u,v,j?'sedge':'grass',h,props.cover.terrain.elevation(u,v)+lift-.012,
            Math.atan2(t.x,-t.z) + .77*Math.cos(3.1*i+j*4.4))
        }
      }
      if (verge) {
        const d = Math.sign(k)*(.29+.27*Math.cos(i*1.632+k))
        const size = .32+.17*Math.cos(i*3.54+k)
        // Set these in the soil. The paired fans follow both terrain slopes.
        props.cover.add(x-t.z*d,z+t.x*d,i%13 ? 'sedge':'daisy',size)
      }
    }
  }
  const mesh = grid.mesh(scene, street ? cartTrack : trackMaterial)
  if (street) mesh.geometry.setAttribute('margin', new T.Float32BufferAttribute(margin,2))
}

// Look across a whole turn-in, so the worn line cuts smoothly towards
// the apex instead of following every small change in local curvature.
function bendAt(s: number, right: T.Vector3) {
  const turn = at(s + 19)
    .add(at(s - 19))
    .sub(at(s).multiplyScalar(2))
  return Math.tanh(turn.dot(right) * 0.13)
}

export function roads(scene: T.Scene, props: Props) {
  const sections = [0, 1.65, 2.85, 3.95, 4.95, 5.85, 6]
  const last = sections.length - 1
  const road = new Grid(2 * last + 1)
  const wear: number[] = []
  const water: number[] = []
  const n = Math.ceil(length)
  for (let i = 0; i <= n; i++) {
    const s = (i * length) / n,
      { p, dir, right, offset } = frame(s),
      type = surface(s)
    const dirt = type === 'Gravel'
    const bend = bendAt(s, right)
    const line = 1.65 * bend + 0.34 * Math.sin(s * 0.069) + 0.17 * Math.cos(s * 0.143)
    const apron = vergeFade(s)
    // The cedar descent has darker earth. Open farms get paler, dustier stretches.
    const forest = smooth(p.y, 26, 68) * (1 - smooth(p.x, 1010, 1200))
    const dust = 0.5 + 0.28 * Math.sin(s * 0.043) + 0.22 * Math.cos(s * 0.114)
    const grade = dirt ? color(0xe2e1e5).lerp(color(0xbdb9b6), forest * (1 - 0.4 * dust)) : color(0xffffff)
    grade.lerp(color(0xfffaf9), millRoad(p.x, p.z))
    const intensity = 0.22 + 0.57 * Math.abs(bend) + 0.21 * (1 - dust)
    for (let k = -last; k <= last; k++) {
      const side = Math.sign(k)
      const edge = Math.abs(k)
      // Sink just the last row under the terrain to close the ragged margin.
      let width = sections[edge]
      if (edge === last) {
        const variation = dirt ? 0.36 * random() : 0.26
        width += apron * (0.53 + 0.19 * Math.sin(s * 0.38 + side * 2) + variation)
        if (type === 'Asphalt') width += (channelEdge + .035 - width) * channelInset(s, side)
      }
      const x = side * width
      const q = offset(x)
      const y = roadProfile(s, x) + relief(s,x)/meters - (edge === last ? 0.025 * apron : 0)
      const shade = grade.clone().multiplyScalar(0.95 + 0.1 * random())
      road.add(q.x, q.y + y, q.z, shade, x, s)
      water.push(moisture(q.x, q.z))
      wear.push(line, intensity, type === 'Asphalt' ? 1 : 0, type === 'Concrete' ? 1 : 0)
    }
    // Clumps pushed to the lips of the wet grooves break the silhouette
    // of the bed at ground level. Keep their distribution world-stable.
    const soft = smooth(moisture(p.x, p.z), 0.33, 0.81)
    if (dirt && soft > 0.04) {
      for (let j = 0; j < 7; j++) {
        const a = i * 47.37 + j * 4.27
        if (Math.cos(a * 18.54) + 0.68 * Math.sin(i * 0.65) < -0.05) continue
        const across = line + (j % 2 ? -1 : 1) * (1.09 + 0.62 * Math.cos(a) + 0.49 * Math.sin(a * 1.52))
        const q = offset(across)
        const r = soft * (0.037 + 0.083 * Math.sin(a * 7.31) ** 4)
        q.addScaledVector(right, 0.12 * Math.sin(a * 0.27))
        q.addScaledVector(dir, 0.47 * Math.cos(a * 1.77))
        props.place(
          'tuft',
          q.x,
          q.y + roadProfile(s, across) + relief(s,across)/meters,
          q.z,
          r,
          r * 0.52,
          r * 1.24,
          j % 3 === 0 ? 0x70503a : 0x4f382d,
          a
        )
      }
    }
    if (dirt)
      for (let j = 0; j < 3; j++) {
        const side = pick([-1, 1])
        const x = side * (j ? 4.25 + 1.55 * Math.sqrt(random()) : 5.4 * random())
        const q = offset(x)
        const r = random() ** 2 * (j ? 0.147 : 0.081) + 0.032
        const y = q.y + roadProfile(s, x) + relief(s,x)/meters
        props.place('tuft', q.x, y, q.z, r, 0.58 * r, r * 1.25, pick([0x8d7e71, 0xaca59d, 0x524c46]), s * j)
      }
  }
  const roadMesh = road.mesh(scene, roadMaterial, false)
  roadMesh.geometry.setAttribute('water', new T.Float32BufferAttribute(water, 1))
  roadMesh.geometry.setAttribute('wear', new T.Float32BufferAttribute(wear, 4))
  for (const { s, half } of bridges) {
    const deck = new Grid(4)
    const curbWidth = 0.68
    const railing = bridgeClearance + curbWidth / 2
    const upper = s === bridges[0].s
    const steel = 0xd5cfb8
    if (upper) viaduct(props,railing)
    else crossing(props, railing)
    for (let i = -half; i <= half; i++) {
      const { offset, dir } = frame(s + i)
      const yaw = Math.atan2(-dir.z, dir.x)
      for (const side of [-1, 1]) {
        const p = offset(railing * side)
        if (!upper && (i + half) % 4 === 0) {
          props.place('box', p.x, p.y + 0.74, p.z, 0.148, 1.12, 0.18, steel, yaw)
          props.place('box', p.x, p.y + 0.294, p.z, 0.34, 0.09, 0.38, 0x645e52, yaw)
          props.place('box', p.x, p.y + 1.233, p.z, 0.215, 0.124, 0.244, 0x56574d, yaw)
          for (const d of [-1, 1])
            props.place(
              'pole',
              p.x + 0.121 * d * dir.x,
              p.y + 0.35,
              p.z + 0.121 * d * dir.z,
              0.056,
              0.067,
              0.056,
              0x6a462d
            )
        }
        if (!upper && i < half) {
          const next = frame(s + i + 1).offset(side * railing)
          props.place(
            'box',
            (p.x + next.x) * 0.5,
            p.y + 0.054,
            (p.z + next.z) * 0.5,
            p.distanceTo(next) + 0.019,
            0.389,
            curbWidth,
            i % 9 ? 0x908e82 : 0x77736a,
            yaw
          )
        }
        for (const y of side === 1 ? [-0.03, -1.7] : [-1.7, -0.03])
          deck.add(p.x, p.y + y, p.z, color(y < -0.1 ? 0x565652 : 0x9b9686))
      }
      if (Math.abs(i) === half - 3) {
        const { p } = frame(s + i)
        props.place('box', p.x, p.y - 7.5, p.z, 5, 13.8, 13, 0x99978c, yaw)
      }
    }
    deck.mesh(scene)
    for (const end of [-half,half]) expansionJoint(props,s+end)
  }
  roadsides(scene, props)
  renderRoad(scene, roadMesh, road.columns)
  return roadMesh
}
