import * as T from 'three'
import { length, meters, nearby } from './map.ts'

// Intersect the actual strip triangles in XZ. The survey grade alone would
// leave decals floating across the camber and clipping at every grade change.
export function roadProjection(road: T.BufferGeometry) {
  const pos = road.attributes.position
  const rows = Math.ceil(length)
  const columns = pos.count / (rows + 1)
  function height(x: number, z: number, a: number, b: number, c: number) {
    const ax = pos.getX(a),
      az = pos.getZ(a)
    const bx = pos.getX(b) - ax,
      bz = pos.getZ(b) - az
    const cx = pos.getX(c) - ax,
      cz = pos.getZ(c) - az
    const d = bx * cz - bz * cx
    if (Math.abs(d) < 1e-8) return
    const v = ((x - ax) * cz - (z - az) * cx) / d
    if (v < -0.00001 || v > 1.00001) return
    const w = ((z - az) * bx - (x - ax) * bz) / d
    if (w < -0.00001 || w + v > 1.00001) return
    return (1 - v - w) * pos.getY(a) + v * pos.getY(b) + w * pos.getY(c)
  }
  return (point: T.Vector3) => {
    const { x, z } = point
    const row = Math.floor((nearby(x, z).s * rows) / length)
    for (const delta of [0, 1, -1, 2, -2]) {
      const first = ((row + delta + rows) % rows) * columns
      for (let j = first; j < first + columns - 1; j++) {
        const end = j + columns + 1
        const y = height(x, z, j, end - 1, end) ?? height(x, z, j, end, j + 1)
        if (y === undefined) continue
        point.y = y
        return true
      }
    }
    return false
  }
}

// A fixed ring of paired contact ribbons. Age in simulation time so pausing
// freezes the marks, and flushing on seek does not connect unrelated turns.
export function tracks(scene: T.Scene, project: ReturnType<typeof roadProjection>) {
  const capacity = 192
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(12 * capacity), 3).setUsage(T.DynamicDrawUsage)
  const marks = new T.BufferAttribute(new Float32Array(16 * capacity), 4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('mark', marks)
  const index = []
  for (let i = 0; i < 4 * capacity; i += 4) index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2)
  geometry.setIndex(index)
  const clock = { value: 0 }
  const material = new T.ShaderMaterial({
    uniforms: { clock },
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    blending: T.MultiplyBlending,
    premultipliedAlpha: true,
    vertexShader: `
      attribute vec4 mark;
      varying vec4 imprint;
      void main(){
        imprint=mark;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec4 imprint;
      uniform float clock;
      void main(){
        float x = imprint.x;
        float age = clock-imprint.z;
        float line = 1.-smoothstep(.72,1.,abs(x));
        float ridges = smoothstep(.16,.67,cos(18.*x));
        float block = smoothstep(.15,.55,cos(55.*imprint.y-2.7*abs(x)));
        float tread = .54+.16*ridges+.3*block*(1.-smoothstep(.025,.19,fwidth(imprint.y)));
        float cover = line*tread*imprint.w*(1.-smoothstep(1.7,4.3,age));
        gl_FragColor = vec4(1.-cover*vec3(.94,1.,1.),1.);
      }
    `
  })
  const strip = new T.Mesh(geometry, material)
  strip.frustumCulled = strip.visible = false
  strip.renderOrder = 1
  scene.add(strip)
  const edges = Array.from({ length: 2 }, () => ({
    center: new T.Vector3(),
    a: new T.Vector3(),
    b: new T.Vector3(),
    length: 0,
    connected: false
  }))
  const now = new T.Vector3(),
    lateral = new T.Vector3()
  const left = new T.Vector3(),
    right = new T.Vector3()
  let cursor = 0,
    size = 0,
    last = 0
  function reset() {
    cursor = size = clock.value = last = 0
    strip.visible = false
    for (const edge of edges) edge.connected = false
  }
  function advance(dt: number) {
    clock.value += dt
    if (clock.value - last > 4.3 && size) reset()
  }
  function stamp(tire: number, contact: T.Vector3, amount: number) {
    const edge = edges[tire]
    if (amount < 0.02) {
      edge.connected = false
      return
    }
    if (!edge.connected) {
      edge.center.copy(contact)
      edge.connected = true
      edge.length = 0
      return
    }
    const distance = edge.center.distanceTo(contact)
    if (distance < 0.28) return
    const steps = Math.ceil(distance / 0.36)
    const dx = (contact.x - edge.center.x) / steps,
      dz = (contact.z - edge.center.z) / steps
    lateral
      .set(-dz, 0, dx)
      .normalize()
      .multiplyScalar(0.154 / meters)
    for (let i = 1; i <= steps; i++) {
      now.copy(edge.center).lerp(contact, i / steps)
      left.copy(now).sub(lateral)
      right.copy(now).add(lateral)
      if (!project(left) || !project(right)) {
        edge.length = 0
        continue
      }
      const next = edge.length + distance / steps
      if (edge.length > 0) {
        const k = 4 * cursor
        for (const [j, p] of [edge.a, edge.b, left, right].entries()) {
          position.setXYZ(k + j, p.x, p.y + 0.006, p.z)
          marks.setXYZW(k + j, j % 2 ? 1 : -1, j < 2 ? edge.length : next, clock.value, amount)
        }
        cursor = (cursor + 1) % capacity
        size = Math.min(size + 1, capacity)
        position.needsUpdate = marks.needsUpdate = true
        geometry.setDrawRange(0, 6 * size)
        last = clock.value
        strip.visible = true
      }
      edge.a.copy(left)
      edge.b.copy(right)
      edge.length = next
    }
    edge.center.copy(contact)
  }
  return { advance, reset, stamp }
}
