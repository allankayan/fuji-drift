import * as T from 'three'
import { length, meters, nearby } from './map.ts'

// Intersect the actual strip triangles in XZ. The survey grade alone would
// leave contacts floating across the camber and clipping at every grade change.
export function roadProjection(road: T.BufferGeometry) {
  const pos = road.attributes.position
  const uv = road.attributes.uv
  const rows = Math.ceil(length)
  const columns = pos.count / (rows + 1)
  function height(x: number, z: number, a: number, b: number, c: number, roadUV?: T.Vector2) {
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
    if (roadUV) roadUV.set(
      (1 - v - w) * uv.getX(a) + v * uv.getX(b) + w * uv.getX(c),
      (1 - v - w) * uv.getY(a) + v * uv.getY(b) + w * uv.getY(c)
    )
    return (1 - v - w) * pos.getY(a) + v * pos.getY(b) + w * pos.getY(c)
  }
  return (point: T.Vector3, roadUV?: T.Vector2) => {
    const { x, z } = point
    const row = Math.floor((nearby(x, z).s * rows) / length)
    for (const delta of [0, 1, -1, 2, -2]) {
      const first = ((row + delta + rows) % rows) * columns
      for (let j = first; j < first + columns - 1; j++) {
        const end = j + columns + 1
        const y = height(x, z, j, end - 1, end, roadUV) ?? height(x, z, j, end, j + 1, roadUV)
        if (y === undefined) continue
        point.y = y
        return true
      }
    }
    return false
  }
}

// Re-rasterize only the recent contacts in a texel-snapped XZ window.
// Unlike a dark decal, this field can displace reflected rays and disturb
// water independently of the colour, lighting and roughness under each tire.
const size = 1024
const span = 22 / meters
const lifetime = 8
export const tireField = new T.WebGLRenderTarget(size, size, { depthBuffer: false })
export const tireWindow = new T.Vector3()

export function tracks(renderer: T.WebGLRenderer, noise: T.Texture) {
  const capacity = 768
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
    uniforms: { clock, bed: { value: noise }, tireWindow: { value: tireWindow } },
    depthWrite: false,
    depthTest: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    // Front and rear contact patches often overlap. Keep the deeper cut.
    blending: T.CustomBlending,
    blendEquation: T.MaxEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    vertexShader: `
      attribute vec4 mark;
      uniform vec3 tireWindow;
      varying vec4 imprint;
      varying vec2 ground;
      varying float scrub;
      void main(){
        ground = position.xz;
        scrub = position.y;
        imprint = mark;
        gl_Position = vec4((ground-tireWindow.xy)*tireWindow.z*2.,0.,1.);
      }
    `,
    fragmentShader: `
      varying vec4 imprint;
      varying vec2 ground;
      varying float scrub;
      uniform sampler2D bed;
      uniform float clock;
      void main(){
        float age = clock-imprint.z;
        if(age >= ${lifetime}.) discard;
        float lump = texture2D(bed,ground*1.72).r-.5;
        float grain = texture2D(bed,ground*6.37).r-.5;
        float x = imprint.x + .062*lump + .054*grain;
        float d = abs(x);
        float width = .128 + .055*scrub + .042*lump;
        float u = d/width;
        // Stagger the tread blocks on either side of the centre rib.
        // Lateral slip smears the blocks into a wider continuous furrow.
        float phase = imprint.y*8.6 - .4*u + .31*step(0.,x) + .13*grain;
        float tread = smoothstep(.16,.36,abs(fract(phase)-.5));
        float lug = 1.-smoothstep(.055,.18,abs(u-.48));
        float press = (1.-smoothstep(.74,1.19,u)) *
          mix(.54+.46*tread-.28*lug,.96,scrub);
        float lip = 1.-smoothstep(.006,.085+.051*grain,abs(d-width-.046));
        float force = imprint.w*(1.-smoothstep(3.,${lifetime}.,age));
        float wave = d-.095-.83*age;
        float wake = (1.-smoothstep(.0,.235,abs(wave)))*(.61+.39*cos(77.*wave+3.*lump))
                   * (1.-smoothstep(.03,.52,age));
        gl_FragColor = force*vec4(press*(1.+.5*grain),
          lip*clamp(.65+1.34*lump+grain,0.,1.),wake,press*scrub);
      }
    `
  })
  const strip = new T.Mesh(geometry, material)
  strip.frustumCulled = false
  const camera = new T.OrthographicCamera()
  const edges = Array.from({ length: 4 }, () => ({
    center: new T.Vector3(), lateral: new T.Vector3(),
    distance: 0, connected: false, age: 0, force: 0, slip: 0
  }))
  const lateral = new T.Vector3()
  let cursor = 0, count = 0, last = 0
  function reset() {
    cursor = count = clock.value = last = tireWindow.z = 0
    for (const edge of edges) edge.connected = false
  }
  function advance(dt: number) {
    clock.value += dt
    if (clock.value - last > lifetime && count) reset()
  }
  function stamp(tire: number, contact: T.Vector3, force: number, slip: number) {
    const edge = edges[tire]
    const dx = contact.x - edge.center.x, dz = contact.z - edge.center.z
    const distance = Math.hypot(dx, dz) * meters
    if (force < .01) {
      edge.connected = false
      return
    }
    if (!edge.connected || distance > 7) {
      edge.connected = true
      edge.distance = 0
    } else {
      if (distance < .065) return
      lateral.set(-dz, 0, dx).multiplyScalar(.62 / distance)
      if (!edge.distance || lateral.dot(edge.lateral) < 0) edge.lateral.copy(lateral)
      for (let j = 0; j < 4; j++) {
        const previous = j < 2
        const p = previous ? edge.center : contact
        const offset = previous ? edge.lateral : lateral
        const sign = j % 2 ? 1 : -1
        const index = 4 * cursor + j
        position.setXYZ(index, p.x + sign * offset.x, previous ? edge.slip : slip, p.z + sign * offset.z)
        marks.setXYZW(index, sign * .62, edge.distance + (previous ? 0 : distance),
          previous ? edge.age : clock.value, previous ? edge.force : force)
      }
      edge.lateral.copy(lateral)
      edge.distance += distance
      cursor = (cursor + 1) % capacity
      count = Math.min(count + 1, capacity)
      last = clock.value
    }
    edge.center.copy(contact)
    edge.force = force
    edge.slip = slip
    edge.age = clock.value
  }
  function draw(center: T.Vector3) {
    if (!count) return
    const texel = span / size
    tireWindow.set(Math.round(center.x / texel) * texel, Math.round(center.z / texel) * texel, 1 / span)
    if (last === clock.value) position.needsUpdate = marks.needsUpdate = true
    geometry.setDrawRange(0, 6 * count)
    // Clear all four channels, including the rubber mask in alpha.
    const alpha = renderer.getClearAlpha()
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(tireField)
    renderer.render(strip, camera)
    renderer.setRenderTarget(null)
    renderer.setClearAlpha(alpha)
  }
  return { advance, reset, stamp, draw }
}
