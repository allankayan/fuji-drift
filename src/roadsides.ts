import { railings } from './guardrails.ts'
import { plantCap } from './grass.ts'
import { ambientCaster } from './ambientOcclusion.ts'
import { splitRibbon } from './visibility.ts'
import * as T from 'three'
import { Grid, Props, color } from './geometry.ts'
import { stackStones } from './stonework.ts'
import { fieldstone, retainingWall, terrain } from './materials.ts'
import { frame, ground, rails, retainingWalls } from './map.ts'

export function roadsides(scene: T.Scene, props: Props) {
  railings(scene, props)
  for (const { start, run, side, offset } of rails) {
    for (let i = 0; i <= run; i++) {
      const section = frame(start + i)
      // Sparse patches of weeds, seeded by distance so changing the plants
      // does not change the layout of any other part of the course.
      if (Math.sin(i * 0.51 + start) + 0.6 * Math.cos(3.43 * i) < -0.71) continue
      for (let j = 0; j < 3; j++) {
        const a = i * 43.13 + j * 31.83 + start
        const base = section
          .offset(side * (offset - 0.55 + 0.97 * Math.cos(a)))
          .addScaledVector(section.dir, 0.45 * Math.sin(2.27 * a))
        const h = 0.32 + 0.39 * Math.cos(a * 0.5) ** 2
        const y = props.cover.terrain.elevation(base.x, base.z)
        const plant = j === 0 ? 'foxtail' : i % 5 === 3 ? 'buttercup' : j === 2 ? 'fleabane' : 'woodFern'
        props.place(plant, base.x, y + 0.39 * h, base.z, h * 1.17, h, h, 0xf2f9d1, a)
      }
    }
  }
  // The cut face leans back from the shoulder. Return its grassy cap
  // into the existing hillside without disturbing the road grade.
  for (const { x, start, side, run, height } of retainingWalls) {
    const face = new Grid(2), cap = new Grid(4)
    function profile(i: number) {
      const rise = height * Math.min(1, i / 12, (run - i) / 12) *
        (.93 + .07 * Math.cos(i * .28) + .015 * Math.sin(i * 3.1) + .016 * Math.sin(i * 7.42))
      return { rise, toe: 8.15 + .18 * Math.sin(i * .72) }
    }
    const setting = x === 316 ? 'cedar' : x < 740 ? 'grove' : 'meadow'
    const meadow = setting === 'meadow'
    stackStones(scene, fieldstone, {
      seed: x, length: run, setting, plants: props,
      section: i => {
        const { rise, toe } = profile(i)
        const { offset, right } = frame(start+i)
        const foot = offset(side*(toe+.13))
        foot.y -= .55
        const crown = offset(side*(toe+rise*.36+.13))
        crown.y += rise-.55+.08
        return { foot, crown, outward: right.multiplyScalar(-side) }
      }
    })
    for (let n = 0; n <= 6 * run; n += 2) {
      const i = n / 6
      const { offset, p } = frame(start + i)
      const { rise, toe } = profile(i)
      // Dark rubble behind open joints joins the underside of the cap.
      for (const dy of [0,rise]) {
        const q = offset(side * (toe + dy*.36 + .14))
        face.add(q.x,p.y-.55+dy,q.z,color(0x64645b),i*.4,dy*.4)
      }
      if (n % 6) continue
      const base = offset(side * (toe - 0.31 - 0.26 * Math.cos(i * 2.52)))
      const foot = props.cover.terrain.elevation(base.x, base.z)
      const h = 0.46 + 0.39 * Math.cos(i * 4.2) ** 2
      if (meadow && Math.cos(i*.72) > -.35)
        props.place('fleabane', base.x, foot + .26*h, base.z, h, h*.81, h, 0xfff3cd, i*.61)
      else if (!meadow && i % 3 === 0) props.place('swordFern', base.x, foot + 0.03, base.z, h, h, h, 0xc0c199, i * 0.61)
      props.place(
        i % 5 ? (meadow ? 'foxtail' : 'woodFern') : 'buttercup',
        base.x,
        foot + h * 0.32,
        base.z,
        h * 1.27,
        h,
        h,
        0xd3deb6,
        i * 1.13
      )
      if (i % 3) props.place('riverStone', base.x, foot - 0.04, base.z, h, h * 0.49, h * 0.88, 0xb0a891, i)
      let previous: T.Vector3 | undefined
      for (const t of [0, 0.25, 0.6, 1]) {
        const q = offset(side * (toe + rise * 0.36 + 8 * t))
        const natural = ground(q.x, q.z)
        const y = T.MathUtils.lerp(p.y + rise - 0.55, natural - 0.36, t)
        cap.add(q.x, y, q.z, color(0x86aa37))
        // The cap is above the height field, so root its grass on the
        // same cross-section as the mesh, all the way back to the hill.
        q.y = y
        if (previous) {
          const steps = Math.ceil(previous.distanceTo(q) / 0.62)
          for (let k = 0; k < steps; k++) {
            const root = previous.clone().lerp(q, (k + 0.5) / steps)
            props.cover.add(
              root.x,
              root.z,
              k % 2 ? 'grass' : 'sedge',
              0.58 + 0.19 * Math.sin(i * 1.4 + k * 3.1),
              root.y - 0.07
            )
          }
        }
        previous = q
        if (t === 0 && rise > 0.65) {
          const size = 0.64 + 0.26 * Math.sin(i * 3.63)
          props.place(
            meadow || !(i % 4) ? 'foxtail' : 'woodFern',
            q.x,
            y + 0.31 * size,
            q.z,
            1.34 * size,
            size,
            size,
            0xebefbe,
            i * 1.73
          )
        }
        // Let the understorey spill over the lip beneath the cedar trunks.
        if (t === 0 && x === 316 && rise > 1.5) {
          const fan = offset(side * (toe + rise * .36 - .12))
          const size = 1.07 + .46 * Math.cos(i * 1.229)
          props.place('swordFern', fan.x, y - .06, fan.z, size, size * 1.14, size, 0xc3d696, i * .73)
          if (Math.cos(i * 1.52) > -.24)
            props.place('fern', q.x, y + .09, q.z, 1.88 * size, size, 1.6 * size, 0xd4e7a5, i)
          else
            props.place('shadeLeaves', q.x, y, q.z, size * 1.52, size, size, 0xcad3b7, i * 1.37)
        }
        if (t === 0.25 && rise > 1.5) {
          // Root the taller shrubs uphill from the ferns, in small
          // colonies interrupted by gaps along the top of the cut.
          const patch = Math.cos(i * .49) + .42 * Math.sin(i * 1.694)
          const size = 1.42 + .37 * patch + .38 * Math.sin(i * 3.77)
          if (x === 316 && patch > .61)
            props.place('hydrangea', q.x, y + .29 * size, q.z, 1.14 * size, size, size, 0xf2e5fc, i)
          else if (patch > -.51)
            props.place('scrub', q.x, y + .33 * size, q.z, 1.57 * size, size, 1.42 * size, 0xb9c698, i)
          else
            props.place('woodFern', q.x, y + .31 * size, q.z, 1.88 * size, size, size, 0xcde3ae, i)
          if (i % 8 === 0 && (x !== 316 || i % 24 === 0)) {
            props.planting.banks.push({ x: q.x, y, z: q.z })
          }
        }
      }
    }
    const wall = face.mesh(scene, retainingWall)
    wall.castShadow = true
    wall.layers.enable(1)
    splitRibbon(wall, 2, 64).forEach(ambientCaster)
    cap.mesh(scene, terrain)
    plantCap(cap, x, (u, y, v, h, yaw) => {
      if (y < props.cover.terrain.elevation(u, v)) return
      const fern = Math.sin(.73 * u + .31 * v) + Math.cos(.57 * v - .49 * u) > (meadow ? -.34 : -.67)
      props.place(fern ? 'fern' : 'foxtail', u, y + .4 * h, v, 1.65 * h, 1.22 * h, 1.14 * h,
        fern ? 0xb9c68a : 0xbac590, yaw)
    })
  }
}
