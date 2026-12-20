import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Grid, Props, V, color, windTime } from './geometry.ts'
import { frame, nearby, smooth } from './map.ts'
import { bed, concrete, roadReflection } from './materials.ts'
import { castShade } from './light.ts'

// One welded assembly for the field cart, including the hollow pressed pan,
// curled lip, through axle, braces and rubber grips. Local +X is the handle end.
function barrow() {
  const parts: T.BufferGeometry[] = []
  function part(g: T.BufferGeometry, tint: number) {
    const c = color(tint)
    const rgb = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    parts.push(g)
  }
  function tube(a: T.Vector3, b: T.Vector3, r: number, tint: number) {
    const axis = b.clone().sub(a)
    const q = new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), axis.clone().normalize())
    const p = a.clone().lerp(b, 0.5)
    part(new T.CylinderGeometry(r, r, axis.length(), 8).applyQuaternion(q).translate(p.x, p.y, p.z), tint)
  }
  const steel = 0x8d8982,
    dark = 0x393e3d
  const pan = new T.LatheGeometry(
    [
      [0, 0.448],
      [0.28, 0.448],
      [0.32, 0.48],
      [0.406, 0.747],
      [0.418, 0.753],
      [0.419, 0.767],
      [0.39, 0.767],
      [0.305, 0.49],
      [0.27, 0.467],
      [0, 0.467]
    ].map(([r, y]) => new T.Vector2(r, y)),
    40
  )
  const p = pan.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    p.setXYZ(
      i,
      x * (1.55 + 0.41 * Math.abs(z)) - 0.43 * (p.getY(i) - 0.48),
      p.getY(i),
      z * (1 + 0.48 * Math.abs(x))
    )
  }
  pan.computeVertexNormals()
  part(pan, 0x9f9e96)
  const axle = new V(-0.54, 0.207, 0)
  part(new T.TorusGeometry(0.164, 0.045, 10, 30).translate(axle.x, axle.y, 0), 0x21221f)
  tube(new V(axle.x, axle.y, -0.034), new V(axle.x, axle.y, 0.034), 0.133, 0x9f4830)
  tube(new V(axle.x, axle.y, -0.186), new V(axle.x, axle.y, 0.186), 0.036, 0x81766a)
  for (const s of [-1, 1]) {
    const nose = new V(axle.x, axle.y, s * 0.142),
      leg = new V(0.39, 0.01, s * 0.258)
    const grip = new V(1.13, 0.731, s * 0.353)
    tube(nose, new V(0.12, 0.48, s * 0.22), 0.028, dark)
    tube(new V(0.02, 0.436, s * 0.202), grip, 0.027, dark)
    tube(grip, new V(0.9, 0.67, s * 0.327), 0.036, 0x272623)
    tube(leg, new V(0.06, 0.441, s * 0.18), 0.022, dark)
    tube(leg, new V(0.494, 0.51, s * 0.232), 0.022, dark)
    tube(new V(-0.36, 0.293, s * 0.17), new V(-0.48, 0.67, s * 0.28), 0.018, steel)
    tube(new V(0.31, 0.433, s * 0.185), new V(0.409, 0.669, s * 0.27), 0.017, steel)
  }
  return mergeGeometries(parts)
}

function water() {
  const material = new T.MeshPhongMaterial({ map: bed, side: T.DoubleSide, vertexColors: true })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.streamTime = windTime
    shader.uniforms.mountains = roadReflection
    shader.fragmentShader =
      'uniform float streamTime; uniform samplerCube mountains;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec2 st=vMapUv*vec2(.31,.26)-vec2(.0,.41)*streamTime;
        vec2 ripple=vec2(texture2D(map,st).r,texture2D(map,st.yx*1.67).r)-.5;
      `
        )
        .replace(
          '#include <opaque_fragment>',
          `
        vec3 n=normalize(normal+vec3(ripple*.29,.0));
        vec3 ray=transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition),n),viewMatrix);
        vec3 env=textureCube(mountains,ray,1.3).rgb;
        outgoingLight=diffuseColor.rgb*(vec3(.107,.103,.071)+env*.44);
        #include <opaque_fragment>
      `
        )
  }
  return material
}

export function irrigation(scene: T.Scene, props: Props) {
  const start = nearby(1212, 491).s
  const channel = new Grid(10),
    stream = new Grid(4)
  const cursor = 7.87
  const height = (x: number, z: number) => props.cover.terrain.elevation(x, z)
  for (let i = 0; i <= 200; i++) {
    const t = i * 0.4
    const { offset, dir } = frame(start + t)
    const mid = offset(cursor)
    const lip = smooth(Math.min(t, 80 - t), 0, 3)
    const y = height(mid.x, mid.z) - 0.23 * (1 - lip)
    const yaw = Math.atan2(-dir.z, dir.x)
    props.cover.terrain.clear(mid.x, mid.z, 0.86, 0.54, yaw)
    if (i % 2 === 0) props.planting.reserve(mid.x, mid.z, 0.74)
    for (const [d, h, light] of [
      [-0.57, -0.46, 0.46],
      [-0.56, 0.228, 0.73],
      [-0.54, 0.263, 1],
      [-0.36, 0.263, 0.93],
      [-0.33, 0.04, 0.3],
      [0.33, 0.04, 0.27],
      [0.36, 0.267, 0.7],
      [0.55, 0.267, 1],
      [0.56, 0.226, 0.92],
      [0.58, -0.52, 0.47]
    ]) {
      const q = offset(cursor + d)
      const stain = (1 - 0.24 * Math.sin(t * 0.92 + d) ** 4) * (i % 6 ? 1 : 0.68)
      channel.add(q.x, y + h, q.z, color(0xb7ae9b, light * stain), d * 0.69, t * 0.46)
    }
    for (const d of [-0.35, -0.2, 0.23, 0.35]) {
      const q = offset(cursor + d)
      stream.add(
        q.x,
        y + 0.126 + 0.009 * Math.sin(i),
        q.z,
        color(0xffffff, Math.abs(d) > 0.29 ? 0.38 : 1),
        d,
        t
      )
    }
    if (i % 2 === 0) {
      const d = 0.76 + 0.19 * Math.cos(i)
      const weed = offset(cursor + d)
      const h = 0.29 + 0.21 * Math.cos(2.6 * i) ** 2
      props.place(
        i % 6 ? 'foxtail' : 'buttercup',
        weed.x,
        height(weed.x, weed.z) + 0.37 * h,
        weed.z,
        h,
        h,
        h,
        0xd3c18d,
        i
      )
    }
    if ([46, 114, 168].includes(i)) {
      // Split plank crossings at the paddies, mitred onto the banks.
      for (let j = -2; j <= 2; j++) {
        const a = frame(start + t + 0.33 * j).offset(cursor)
        const h = height(a.x, a.z) + 0.32
        props.place(
          'slats',
          a.x,
          h,
          a.z,
          0.319,
          0.121,
          1.87,
          j % 2 ? 0xb9a382 : 0xe7d2ab,
          yaw + 0.005 * Math.cos(j)
        )
        for (const s of [-1, 1]) {
          const k = frame(start + t + 0.33 * j).offset(cursor + 0.432 * s)
          props.place('peg', k.x, h + 0.064, k.z, 0.039, 0.013, 0.039, 0x484338)
        }
      }
    }
  }
  channel.mesh(
    scene,
    new T.MeshLambertMaterial({ map: concrete, side: T.DoubleSide, vertexColors: true })
  ).castShadow = true
  stream.mesh(scene, water())
  const cart = barrow()
  const metal = new T.MeshPhongMaterial({
    vertexColors: true,
    specular: 0x35312d,
    shininess: 24,
    side: T.DoubleSide
  })
  for (const [t, angle] of [
    [20.5, 0.36],
    [68.2, -2.62]
  ]) {
    const q = frame(start + t).offset(9.92)
    q.y = height(q.x, q.z)
    props.cover.terrain.clear(q.x, q.z, 1.66, 1.27, angle)
    props.planting.reserve(q.x, q.z, 1.69)
    castShade(q.x, q.z, 1.97, 0.65)
    const body = new T.Mesh(cart, metal)
    body.castShadow = body.receiveShadow = true
    body.scale.setScalar(1.13)
    body.position.copy(q)
    body.rotation.set(0, angle, 0.065, 'YXZ')
    scene.add(body)
    const bucket = frame(start + t - 1.6).offset(9.84)
    const y = height(bucket.x, bucket.z)
    props.place('planter', bucket.x, y + 0.212, bucket.z, 0.46, 0.49, 0.46, 0x5297a2)
    props.place('peg', bucket.x, y + 0.366, bucket.z, 0.415, 0.012, 0.415, 0x273b3e)
    props.place(
      'hose',
      bucket.x,
      y + 0.439,
      bucket.z,
      0.54,
      0.54,
      0.54,
      0x78979a,
      new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), 0.74)
    )
    for (const d of [-3.02, -1.62]) {
      const peg = frame(start + t + d).offset(11.25)
      props.place('peg', peg.x, height(peg.x, peg.z) + 0.55, peg.z, 0.11, 1.56, 0.11, 0x655039)
    }
    const a = frame(start + t - 3.02).offset(11.25),
      b = frame(start + t - 1.62).offset(11.25)
    a.y = b.y = y + 0.94
    props.beam(a, b, 0.086, 0x846442)
    for (let j = 0; j < 5; j++) {
      const base = frame(start + t - 2.17 - j * 0.12).offset(10.73)
      base.y = height(base.x, base.z)
      const top = base.clone().add(new V(0.17 * j, 1.48 + 0.38 * Math.cos(j), -0.72))
      props.beam(base, top, j ? 0.069 : 0.11, j % 2 ? 0x7d6040 : 0xb9a888, true)
    }
  }
}
