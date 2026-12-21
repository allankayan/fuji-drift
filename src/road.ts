import { renderRoad } from './reflections.ts'
import { bridge } from './bridge.ts'
import { deckDebris, expansionJoint, viaduct } from './viaduct.ts'
import { roadsides } from './roadsides.ts'
import { trafficLine } from './ruts.ts'
import { relief } from './ride.ts'
import { crossing } from './crossing.ts'
import { channelEdge, channelInset } from './channels.ts'
import * as T from 'three'
import { roadMaterial, pavedRoad, trackMaterial, cartTrack } from './materials.ts'
import { Grid, Props, V, color, pick, random } from './geometry.ts'
import {
  type Point,
  bridges,
  frame,
  ground,
  gravelFade,
  length,
  millRoad,
  moisture,
  meters,
  nearby,
  surface,
  smooth,
  vergeDistance,
  vergeFade,
  vergeRange,
  roadProfile,
  shore
} from './map.ts'

export function lane(scene: T.Scene, props: Props, points: Point[], width: number, tint = 0xdbcdbd, street = false) {
  const curve = new T.CatmullRomCurve3(points.map(([x, z]) => new V(x, 0, z)))
  const margin: number[] = []
  const grid = new Grid(5, street ? 3 : 4),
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
        const road = nearby(x, z)
        // Run beneath the road crown and rise gently onto the rendered
        // terrain. Retain the surveyed height under the shrine steps.
        const terrain = props.cover.terrain.elevation(x, z)
        const edge = Math.abs(k) === 2
        const crown = edge ? .016 : .059
        const mouth = terrain + crown * smooth(road.d, 5.3, 7.4)
        const y = T.MathUtils.lerp(mouth, ground(x, z, road) + .13, smooth(road.d, 9, 15))
        grid.add(x, y, z, shade, k / 4 + .5, i / 6, vergeDistance(road))
        // Grass creeps into the unused corners at a junction. Set short
        // fans just inside the ragged margin, clear of the wheel paths.
        if (edge && road.d > 6.8 && road.d < 32 && Math.sin(i*.72+k) > -.45) {
          for (let j = 0; j < 5; j++) {
            const a = i*43.2+j*4.3+k
            const inset = .18*k*Math.cos(a*2.7), along = .53*Math.sin(a)
            const u = x+t.z*inset+t.x*along, v = z-t.x*inset+t.z*along
            props.cover.add(u, v, j ? 'grass' : 'sedge', .21+.2*Math.cos(a)**2)
          }
        }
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
  else junctionStones(props, mesh.geometry)
}

// Seat loose chips on the actual path triangles, including where the
// crown rolls away from the raised shoulder. Skip the swept wheel lines.
function junctionStones(props: Props, path: T.BufferGeometry) {
  const { position, uv, color } = path.attributes
  const index = path.index!
  const a = new V(), b = new V(), c = new V(), point = new V()
  let seed = 375
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < index.count; i += 3) {
    const j = index.getX(i), k = index.getX(i+1), l = index.getX(i+2)
    if (color.getW(j) >= 1) continue
    a.fromBufferAttribute(position,j)
    b.fromBufferAttribute(position,k)
    c.fromBufferAttribute(position,l)
    for (let n = 0; n < 7; n++) {
      const t = Math.sqrt(rand()), u = 1-t, v = rand()*t, w = t-v
      const d = vergeRange * (u*color.getW(j) + v*color.getW(k) + w*color.getW(l))
      if (d < 6.35 || d > 13.5) continue
      const x = Math.abs(u*uv.getX(j) + v*uv.getX(k) + w*uv.getX(l) - .5)
      if (x > .425 || (Math.abs(x-.18) < .07 && rand() < .9)) continue
      point.copy(a).multiplyScalar(u).addScaledVector(b,v).addScaledVector(c,w)
      const r = .03 + (.067+.12*x)*rand()**3
      props.place('pebble', point.x, point.y, point.z, r*1.35, r*.73, r, n%3 ? 0x91857b : 0xb9ad99, i+n)
    }
  }
}

export function roads(scene: T.Scene, props: Props) {
  // Concentrate the extra vertices on the floor and lips of each rut.
  // Taper their lateral offset to zero before the drains and bridge curbs.
  const sections = [0, .48, .68, .94, 1.12, 1.31, 1.65, 2.85, 3.95, 4.95, 5.85, 6]
  const last = sections.length - 1
  const road = new Grid(2 * last + 1)
  const wear: number[] = []
  const water: number[] = []
  const [upperBridge] = bridges
  const n = Math.ceil(length)
  for (let i = 0; i <= n; i++) {
    const s = (i * length) / n,
      { p, dir, offset } = frame(s),
      type = surface(s)
    const dirt = type === 'Gravel'
    const { line, intensity, dust } = trafficLine(s)
    const shift = line * gravelFade(s)
    const apron = vergeFade(s)
    // The cedar descent has darker earth. Open farms get paler, dustier stretches.
    const forest = smooth(p.y, 26, 68) * (1 - smooth(p.x, 1010, 1200))
    // Signed distance to the nearer steel strip, positive on the deck.
    // Keep the approach tint continuous across the joint, even between
    // road samples. Driving and tire contacts still use the exact span.
    const deckDepth = upperBridge.half - Math.abs(s - upperBridge.s)
    if (deckDepth > -6) deckDebris(props, s, line, deckDepth)
    const grade = color(0xffffff)
    if (type !== 'Asphalt') {
      const soil = color(0xe2e1e5).lerp(color(0xbdb9b6), forest * (1 - 0.4 * dust))
      grade.lerp(soil, 1 - smooth(deckDepth, -1.5, 6))
    }
    grade.lerp(color(0xfffaf9), millRoad(p.x, p.z))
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
      const x = side * width + shift * (1 - smooth(width, 1.65, 4.95))
      const q = offset(x)
      const y = roadProfile(s, x) + relief(s,x)/meters - (edge === last ? 0.025 * apron : 0)
      // Keep the scenery seed independent of the extra samples in the ruts.
      const shade = grade.clone()
      if (!edge || edge >= 6) shade.multiplyScalar(.95 + .1 * random())
      road.add(q.x, q.y + y, q.z, shade, x, s)
      water.push(moisture(q.x, q.z))
      wear.push(line, intensity, type === 'Asphalt' ? 1 : 0, deckDepth)
    }
    // Clumps pushed to the lips of the wet grooves break the silhouette
    // of the bed at ground level. Keep their distribution world-stable.
    const soft = smooth(moisture(p.x, p.z), 0.33, 0.81)
    if (dirt && soft > 0.04) {
      for (let j = 0; j < 7; j++) {
        const a = i * 47.37 + j * 4.27
        if (Math.cos(a * 18.54) + 0.68 * Math.sin(i * 0.65) < -0.05) continue
        const side = j % 2 ? -1 : 1
        const along = .47 * Math.cos(a * 1.77)
        const groove = .97 + .045 * Math.sin(.47 * (s + along) + side)
        const lip = .32 * Math.sign(Math.sin(a * 1.52)) + .14 * Math.cos(a)
        const across = line + side * (groove + (j % 3 ? lip : .86 * Math.cos(a)))
        const q = offset(across).addScaledVector(dir, along)
        const r = soft * (0.037 + 0.083 * Math.sin(a * 7.31) ** 4)
        props.place(
          'tuft',
          q.x,
          q.y + roadProfile(s + along, across) + relief(s + along, across) / meters - .04 * r,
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
    const upper = s === upperBridge.s
    bridge(props, upper)
    if (upper) viaduct(props)
    else crossing(props)
    for (const end of [-half,half]) expansionJoint(props,s+end)
  }
  roadsides(scene, props)
  renderRoad(scene, roadMesh, road.columns, pavedRoad)
  return roadMesh
}
