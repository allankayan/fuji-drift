import * as T from 'three'
import { channelEdge, channels, channelWidth, crossings } from './channels.ts'
import { Grid, Props, color, windTime } from './geometry.ts'
import { frame, type Point } from './map.ts'
import { boulder, margins, roadReflection } from './materials.ts'

// Use the existing street probe. A dark bed shows through the ripples,
// especially where the water meets the shaded inner faces of the kerbs.
function runoff() {
  const film = new T.MeshLambertMaterial({ map: boulder.map, side: T.DoubleSide })
  film.onBeforeCompile = shader => {
    shader.uniforms.street = roadReflection
    shader.uniforms.windTime = windTime
    shader.fragmentShader =
      'uniform samplerCube street; uniform float windTime;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec2 uv = vMapUv;
        vec2 ripples = texture2D(map, vec2(uv.x*.46,uv.y*.37-.16*windTime)).rg;
        float ripple = sin(uv.y*26.+2.7*windTime+sin(uv.x*13.)+ripples.x*14.);
        vec3 n = normalize(vec3(.19*(ripples.y-.23),1.,.052*ripple));
        vec3 ray = -normalize(vViewPosition)*mat3(viewMatrix);
        vec3 reflection = textureCube(street,reflect(ray,n),.65).rgb;
        float sheen = pow(1.-abs(dot(n,ray)),4.);
        float shade = smoothstep(.0,.23,min(uv.x,1.-uv.x));
        outgoingLight = (.27+.73*shade)*(.15*outgoingLight+vec3(.007,.017,.013)
                        +reflection*(.07+.22*sheen));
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
    const level = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), normal)
    props.place('pole', p.x, p.y - 0.008, p.z, size * 1.072, 0.027, size * 1.072, 0x423e38, level)
    props.place('accessCover', p.x, p.y + 0.012, p.z, size, size, 1, s % 2 ? 0xd1c9be : 0xe6ddd2, q)
  }
  const water = runoff()
  const stone = new T.MeshLambertMaterial({ map: margins, vertexColors: true, side: T.DoubleSide })
  for (const { start, end, side } of channels) {
    // Chamfered coping, dampened at the waterline. The outer skirt extends
    // below the ground mesh to hide small differences in grade on curves.
    const profile: Point[] = [
      [-0.11, -0.21],
      [-0.11, -0.035],
      [-0.08, -0.012],
      [0.13, -0.014],
      [0.15, -0.045],
      [0.15, -0.16]
    ]
    const kerbs = [new Grid(profile.length), new Grid(profile.length)]
    const stream = new Grid(2)
    for (let s = start; s <= end; s++) {
      const { offset } = frame(s)
      for (let i = 0; i < 2; i++) {
        const sample = (u: number) => offset(side * (channelEdge + (i ? channelWidth - u : u)))
        const p = sample(0.145)
        stream.add(p.x, p.y - 0.125, p.z, color(0xffffff), i, s)
        const moss = 0.5 + 0.35 * Math.sin(s * 0.32 + i) + 0.21 * Math.sin(s * 2.8)
        for (const [u, h] of profile) {
          const q = sample(u)
          const tone = color(0xf7f7ee).lerp(
            color(0x697139),
            Math.max(0, moss - 0.35) * (h < -0.04 ? 1 : 0.65)
          )
          tone.multiplyScalar((h < -0.05 ? 0.59 : 1.18) * (0.93 + 0.14 * Math.cos(s * 18.42)))
          // Mirror each metre to keep the UVs in the concrete quadrant.
          const grain = 0.021 + 0.455 * (Math.abs(s + i) % 2)
          const damp = 0.16 + 1.04 * (h + 0.16) - 0.39 * u
          kerbs[i].add(q.x, q.y + h, q.z, tone, grain, damp)
        }
      }
      if (s === end) break
      const center = s + 0.5
      const crossing = crossings.find(c => c.side === side && Math.abs(center - c.station) < c.half + 0.5)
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
        tint: number
      ) => {
        const q = row.offset(side * (mid + across)).addScaledVector(row.dir, along)
        props.place('box', q.x, q.y + y, q.z, w, h, d, tint, rotation)
      }
      // Reinforced grilles at the margins of the vehicle crossings,
      // solid covers where both wheels pass. Leave the slots open over
      // the moving water and expose the angle iron seated in the kerb.
      const slab = crossing?.lane && Math.abs(center-crossing.station)<crossing.half-1
      if (slab || s === start || s === end - 1 || (side === 1 && s >= -120 && s < -108)) {
        part(0, 0, -0.047, 0.989, 0.12, 0.78, s % 3 ? 0x918b7d : 0x797767)
        if(slab) {
          for(const d of [-1,1])part(0,d*.253,.014,.134,.006,.034,0x353330)
        }
      } else if (crossing || s % 19 === 0) {
        const iron = s % 3 ? 0x6a5246 : 0x4d4640
        for (const a of [-.358,-.108,.108,.358]) part(0,a,-.004,1,.047,.027,iron)
        for (const a of [-.481,.481]) part(a,0,.007,.036,.061,.774,0x665145)
        for (let j = 0; j < 15; j++) part((j-7)*.062,0,.008,.022,.051,.723,
          j%5===0?0x4f4138:j%3===0?0x927c6a:0x74685b)
      } else {
        const edge = row.offset(side * (channelEdge + channelWidth + 0.28))
        if (s % 2)
          props.cover.add(edge.x, edge.z, s % 7 ? 'sedge' : 'daisy', 0.41 + 0.18 * Math.sin(s * 3.78))
        if (s % 5 === 0) {
          for (const sign of [-1, 1]) part(-0.48, sign * 0.44, -0.008, 0.029, 0.013, 0.21, 0x473e31)
        }
      }
    }
    for (const edge of kerbs) edge.mesh(props.details, stone)
    stream.mesh(props.details, water)
  }
}
