import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Props, V } from './geometry.ts'
import { shop, shopPoint } from './map.ts'

// Build the step-through in axle space, with the basket, fenders and
// luggage rack straddling the wheels. Bake everything into one draw.
export function bicycle(props: Props) {
  const parts: T.BufferGeometry[] = []
  const tyre = 0x262421,
    chrome = 0xbebdb2,
    blue = 0x277cb0,
    leather = 0x834326
  const up = new V(0, 1, 0)
  function add(g: T.BufferGeometry, tint: number) {
    const color = new T.Color(tint)
    const rgb = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    parts.push(g)
  }
  function rod(a: T.Vector3, b: T.Vector3, r: number, tint = chrome) {
    const axis = b.clone().sub(a)
    const mid = a.clone().lerp(b, 0.5)
    add(
      new T.CylinderGeometry(r, r, axis.length(), 6)
        .applyQuaternion(new T.Quaternion().setFromUnitVectors(up, axis.normalize()))
        .translate(mid.x, mid.y, mid.z),
      tint
    )
  }
  for (const x of [-1, 1]) {
    add(new T.TorusGeometry(0.637, 0.051, 8, 40).translate(x, 0, 0), tyre)
    add(new T.TorusGeometry(0.571, 0.024, 6, 40).translate(x, 0, 0), chrome)
    add(
      new T.TorusGeometry(0.75, 0.036, 6, 26, x < 0 ? 2.36 : 1.75)
        .scale(1, 1, 1.96)
        .rotateZ(x < 0 ? 0.48 : 1.17)
        .translate(x, 0, 0),
      chrome
    )
    rod(new V(x, 0, -0.106), new V(x, 0, 0.106), 0.061)
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12
      rod(new V(x, 0, i % 2 ? 0.054 : -0.054), new V(x + 0.57 * Math.sin(a), 0.57 * Math.cos(a), 0), 0.0075)
    }
  }
  const crank = new V(-0.032, -0.095, 0),
    seat = new V(-0.34, 0.87, 0),
    head = new V(0.655, 0.81, 0)
  for (const s of [-1, 1]) {
    const rear = new V(-1, 0, s * 0.088)
    rod(rear, seat, 0.024, blue)
    rod(rear, crank, 0.031, blue)
    rod(new V(1, 0, s * 0.089), head, 0.036, blue)
    rod(rear, new V(-1.28, 0.88, s * 0.15), 0.015)
    rod(new V(-1.49, 0.88, s * 0.15), new V(-0.35, 0.88, s * 0.15), 0.022)
    rod(new V(1, 0, s * 0.089), new V(1.16, 0.85, s * 0.21), 0.014)
    rod(new V(0.556, 1.22, 0), new V(0.45, 1.33, s * 0.42), 0.023)
    rod(new V(0.45, 1.33, s * 0.42), new V(0.21, 1.31, s * 0.46), 0.036, leather)
    rod(new V(-0.04, -0.09, 0.19 * s), new V(0.085 * s, -0.09 - 0.255 * s, 0.19 * s), 0.024)
    add(new T.BoxGeometry(0.172, 0.054, 0.25).translate(0.085 * s, -0.09 - 0.255 * s, 0.225 * s), tyre)
  }
  for (let i = 0; i < 5; i++)
    rod(new V(-1.46 + i * 0.18, 0.88, -0.15), new V(-1.46 + i * 0.18, 0.88, 0.15), 0.014)
  rod(crank, seat, 0.049, blue)
  rod(seat, new V(-0.39, 1.04, 0), 0.04)
  add(new T.SphereGeometry(1, 12, 6).scale(0.235, 0.083, 0.167).translate(-0.42, 1.05, 0), leather)
  rod(new V(0.73, 0.61, 0), new V(0.55, 1.24, 0), 0.047)
  rod(new V(0.73, 0.61, 0), head, 0.067, blue)
  for (const dy of [0, 0.17]) {
    const bend = new V(0.21, 0.091 + dy, 0)
    rod(new V(-0.1, 0.035 + dy, 0), bend, 0.036, blue)
    rod(bend, new V(0.69, 0.616 + dy, 0), 0.036, blue)
  }
  add(new T.TorusGeometry(0.171, 0.025, 6, 24).translate(crank.x, crank.y, 0.127), chrome)
  rod(new V(-1, 0, 0.123), new V(-0.028, -0.078, 0.123), 0.084, blue)
  // Taper the basket and carry its wire around all four corners.
  const point = (u: number, v: number, t: number) =>
    new V(1.15 + u * (0.29 + 0.09 * t), 0.84 + t * 0.55, v * (0.215 + 0.084 * t))
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 6; i++) {
      const t = i / 6,
        r = i === 6 ? 0.019 : 0.008
      rod(point(-1, s, t), point(1, s, t), r)
      rod(point(s, -1, t), point(s, 1, t), r)
    }
    for (let i = 0; i < 8; i++) {
      const t = i * 0.25 - 1
      rod(point(t, s, 0), point(t, s, 1), 0.008)
      rod(point(s, t, 0), point(s, t, 1), 0.008)
    }
  }
  rod(new V(-0.61, 0.01, 0.082), new V(-0.74, -0.65, 0.42), 0.019, tyre)
  const bike = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshPhongMaterial({
      vertexColors: true,
      specular: 0x363434,
      shininess: 32
    })
  )
  const [x, z] = shopPoint(...shop.bike)
  bike.scale.setScalar(0.79)
  bike.position.set(x, props.cover.terrain.elevation(x, z) + 0.69 * bike.scale.y, z)
  bike.rotation.set(0.086, shop.yaw + 0.086, 0, 'YXZ')
  bike.castShadow = bike.receiveShadow = true
  props.details.add(bike)
}
