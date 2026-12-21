import * as T from 'three'
import { channelEdge, channels, channelWidth, crossings } from './channels.ts'
import { Grid, Props, color, windTime } from './geometry.ts'
import { frame, type Point } from './map.ts'
import { boulder, kerbStone, roadReflection } from './materials.ts'

// Use the existing street probe. A dark bed shows through the ripples,
// especially where the water meets the shaded inner faces of the kerbs.
function runoff() {
  const film = new T.MeshLambertMaterial({ map: boulder.map, vertexColors: true, side: T.DoubleSide })
  film.onBeforeCompile = (shader) => {
    shader.uniforms.street = roadReflection
    shader.uniforms.windTime = windTime
    shader.fragmentShader =
      'uniform samplerCube street; uniform float windTime;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec2 uv = vMapUv;
        vec2 ripples = texture2D(map, vec2(uv.x*.46,uv.y*.37-.16*windTime)).rg;
        float ripple = sin(uv.y*24.+1.9*windTime+sin(uv.x*13.)+ripples.x*12.);
        vec3 n = normalize(vec3(.19*(ripples.y-.23),1.,.052*ripple));
        vec3 ray = -normalize(vViewPosition)*mat3(viewMatrix);
        vec3 reflection = textureCube(street,reflect(ray,n),.65).rgb;
        float sheen = pow(1.-abs(dot(n,ray)),4.);
        float shade = smoothstep(.0,.29,min(uv.x,1.-uv.x));
        outgoingLight = vColor.rgb*(.18+.82*shade)*(.14*outgoingLight+vec3(.005,.012,.008)
                        +reflection*(.053+.26*sheen));
        #include <opaque_fragment>`
      )
  }
  return film
}

export function drainage(props: Props) {
  // Flush access covers sit just inside the painted edge line. Align
  // each one with the cross-road axis and the local longitudinal grade.
  for (const [s, across] of [
    [-114, -4.21],
    [-75, 4.18],
    [-18, -4.12],
    [43, 4.09],
    [79, -4.11],
    [129, 4.17],
    [169, 4.24],
    [214, -4.14]
  ]) {
    const { dir, right, offset } = frame(s)
    const normal = right.clone().cross(dir)
    const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(right, dir, normal))
    q.multiply(
      new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), (-Math.sign(across) * Math.PI) / 2)
    )
    const p = offset(across)
    const size = 0.92 + 0.078 * Math.sin(s)
    props.place('accessCover', p.x, p.y + 0.012, p.z, size, size, 1, s % 2 ? 0xd1c9be : 0xe6ddd2, q)
  }
  const water = runoff()
  for (const { start, end, side } of channels) {
    // Measured distance around the casting maintains the grain over the
    // eased arrises. Stagger the joints, then recess, dampen and chip them.
    const profile: Point[] = [
      [-0.11, -0.21],
      [-0.11, -0.051],
      [-0.095, -0.024],
      [-0.074, -0.012],
      [0.111, -0.013],
      [0.134, -0.022],
      [0.15, -0.044],
      [0.15, -0.165]
    ]
    let perimeter = 0
    const grain = profile.map(([u, h], k) => {
      if (k) perimeter += Math.hypot(u - profile[k - 1][0], h - profile[k - 1][1])
      return perimeter
    })
    const coping = new Grid(profile.length)
    for (let i = 0; i < 2; i++) {
      coping.startStrip()
      const seed = i * 7.43 + side * 2.15
      function section(s: number, joint = 0) {
        const { offset } = frame(s)
        const moss =
          0.28 +
          0.33 * Math.sin(s * 0.42 + seed) +
          0.26 * Math.sin(s * 1.737) +
          0.19 * Math.sin(s * 4.85 + seed)
        const age = 0.92 + 0.12 * Math.sin(seed + Math.floor((s + 0.4) / 3) * 4.07)
        for (const [k, [u, h]] of profile.entries()) {
          const wear = 0.5 + 0.5 * Math.sin(seed + s * 3.7 + k * 1.78)
          const dent = joint * (0.016 + 0.022 * wear) + 0.007 * wear
          const t = u - (u > 0.02 ? 1 : -1) * dent * 0.49
          const q = offset(side * (channelEdge + (i ? channelWidth - t : t)))
          const algae = Math.max(0, moss + 0.13 * wear) * (h < -0.034 ? 1 : 0.62)
          const tone = color(0xb9b5aa).lerp(color(0x677145), algae)
          tone.multiplyScalar((h < -0.05 ? 0.42 : h < -0.025 ? 0.83 : 1.04) * age * (1 - joint * 0.79))
          coping.add(q.x, q.y + h - dent, q.z, tone, seed + grain[k] / 1.16, s / 1.16)
        }
      }
      for (let s = start; s <= end; s++) {
        const seam = s > start && s < end && (s + i) % 3 === 0
        if (seam) section(s - 0.038)
        section(s, seam ? 1 : 0)
        if (seam) section(s + 0.038)
      }
    }
    coping.mesh(props.details, kerbStone)

    const stream = new Grid(2)
    for (let s = start; s < end; s++) {
      const center = s + 0.5
      const crossing = crossings.find((c) => c.side === side && Math.abs(center - c.station) < c.half + 0.5)
      const mid = channelEdge + channelWidth / 2
      const row = frame(center)
      const angle = Math.atan2(-row.dir.z, row.dir.x)
      const rotation = new T.Quaternion().setFromEuler(new T.Euler(0, angle, Math.asin(row.dir.y), 'YXZ'))
      const root = row.offset(side * mid)
      props.cover.terrain.clear(root.x, root.z, 1.34, 0.62, angle)
      const part = (
        along: number,
        across: number,
        y: number,
        w: number,
        h: number,
        d: number,
        tint: number,
        finish: 'steelwork' | 'footing' | 'peg' | 'fitting' = 'steelwork'
      ) => {
        const q = row.offset(side * (mid + across)).addScaledVector(row.dir, along)
        props.place(finish, q.x, q.y + y, q.z, w, h, d, tint, rotation)
      }
      // Reinforced grilles at the margins of the vehicle crossings,
      // solid covers where both wheels pass. Leave the slots open over
      // the moving water and expose the angle iron seated in the kerb.
      const slab = crossing?.lane && Math.abs(center - crossing.station) < crossing.half - 1
      const covered = slab || s === start || s === end - 1 || (side === 1 && s >= -120 && s < -108)
      const grated = crossing || s % 19 === 0
      // The void stays dark under the grilles, even in a bright reflection.
      for (const t of s === end - 1 ? [s, center, end] : [s, center]) {
        const { offset } = frame(t)
        for (const u of [0, 1]) {
          const p = offset(side * (channelEdge + (u ? channelWidth - 0.145 : 0.145)))
          const shade = covered ? 0.08 : grated ? 0.32 : 0.93 + 0.07 * Math.cos(2.81 * t)
          stream.add(p.x, p.y - 0.125, p.z, color(0xffffff, shade), u, t)
        }
      }
      if (covered) {
        part(0, 0, -0.047, 0.977, 0.12, 0.78, s % 3 ? 0xb7b0a1 : 0xa39e8d, 'footing')
        if (slab) {
          // Recesses with a pair of steel lifting loops.
          for (const d of [-1, 1]) {
            part(0, d * 0.253, 0.014, 0.156, 0.006, 0.049, 0x272420, 'fitting')
            part(0, d * 0.253, 0.019, 0.017, 0.014, 0.056, 0x797267)
          }
        }
      } else if (grated) {
        const iron = s % 3 ? 0x8c7c69 : 0x6a6560
        for (const d of [-1, 1]) {
          part(0, d * 0.347, -0.016, 0.972, 0.068, 0.033, iron)
          part(0, d * 0.36, 0.011, 0.985, 0.023, 0.083, iron)
          part(0, d * 0.121, -0.018, 0.97, 0.053, 0.022, 0x514b44)
          part(d * 0.469, 0, 0.001, 0.036, 0.064, 0.697, 0x776052)
          for (const a of [-1, 1]) part(a * 0.424, d * 0.36, 0.027, 0.039, 0.014, 0.039, 0xafa598, 'peg')
        }
        for (let j = 0; j < 15; j++)
          part(
            (j - 7) * 0.062,
            0,
            0.006,
            0.024,
            0.051,
            0.663,
            j % 5 === 0 ? 0x615347 : j % 3 === 0 ? 0xa89887 : 0x887c71
          )
      } else {
        const edge = row.offset(side * (channelEdge + channelWidth + 0.28))
        if (s % 2)
          props.cover.add(edge.x, edge.z, s % 7 ? 'sedge' : 'daisy', 0.41 + 0.18 * Math.sin(s * 3.78))
        // Small pockets of vegetation rooted in the soil just outside
        // the crown, clear of the lane mouths.
        if (s % 9 === 0 || s % 13 === 2) {
          const verge = row.offset(side * (channelEdge + channelWidth + 0.124))
          props.place('swordFern', verge.x, verge.y - 0.098, verge.z, 0.29, 0.28, 0.31, 0xc5c97c, s * 1.77)
        }
      }
    }
    stream.mesh(props.details, water)
  }
}
