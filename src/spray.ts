import * as T from 'three'
import { clamp, smooth } from './map.ts'
import type { WetContact } from './ruts.ts'

const capacity = 128

// Accumulate the amount thrown toward the chase camera, not a random
// chance per frame. Low-speed spray falls short of the boom. A sliding
// rear axle flings more slurry from the loaded side of the car.
export function sprayRate(contact: WetContact, forward: number, slide: number) {
  const momentum = smooth(forward, 8, 22) * clamp(forward, 0, 35)
  const mud = smooth(contact.wet, .28, .96)
  return momentum * (.016 * mud + .061 * contact.pool) * (1 + 1.65 * slide)
}

export function impacts() {
  const drops = Array.from({ length: capacity }, () => ({
    x: 0, y: 0, radius: 0, stretch: 0, angle: 0, tint: 0, seed: 0, age: 0, life: 0
  }))
  let seed = 41, cursor = 0, remaining = .57
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function reset(station = 0) {
    seed = 41 ^ Math.imul(Math.floor(station), 2654435761)
    cursor = 0
    remaining = .57
    for (const drop of drops) drop.life = 0
  }
  function advance(dt: number) {
    for (const drop of drops) if (drop.age < drop.life) drop.age += dt
  }
  function throwMud(dt: number, left: WetContact, right: WetContact, forward: number,
    slide: number, sideways: number, exposure: number, aspect: number) {
    const bias = clamp(sideways * .095, -.78, .78)
    const l = sprayRate(left, forward, slide) * (1 + bias)
    const r = sprayRate(right, forward, slide) * (1 - bias)
    const dose = dt * exposure * (l + r)
    if (dose <= 0) return
    remaining -= dose
    while (remaining <= 0) {
      const side = random() * (l + r) < l ? -1 : 1
      const pool = side < 0 ? left.pool : right.pool
      const energy = .48 + .34 * pool + .24 * slide + .26 * random()
      // Aim mostly outside the road sightline. Distances within a burst
      // use the shorter screen dimension, also on a portrait display.
      const x = .5 + side * (.15 + .31 * random()) - .048 * bias
      const y = .04 + .92 * random() ** 1.38
      const size = (.018 + .032 * random() ** 1.6) * energy
      const direction = Math.atan2(y - .23, (x - .5) * aspect)
      const flight = 5.2 / (forward + 5) + dt * remaining / dose
      const count = 9 + Math.floor(energy * 21)
      for (let i = 0; i < count; i++) {
        const drop = drops[cursor++ % capacity]
        const angle = direction + (random() - .5) * (i % 3 ? 2.2 : 6.28)
        const distance = i === 0 ? 0 : (.015 + .29 * random() ** 2) * energy
        drop.x = x + Math.cos(angle) * distance * Math.min(1, 1 / aspect)
        drop.y = y + Math.sin(angle) * distance * Math.min(1, aspect)
        drop.radius = i === 0 ? size : (.0028 + .014 * random() ** 3) * energy
        drop.stretch = 1 + .85 * random() ** 2
        drop.angle = angle
        drop.tint = clamp(.71 + .54 * random() - .45 * pool, .29, 1)
        drop.seed = random() * 37
        drop.age = -flight - .066 * random()
        drop.life = 1.25 + 1.65 * random() + .52 * drop.tint
      }
      remaining += .44 + 1.22 * random()
    }
  }
  return { drops, reset, advance, throwMud }
}

// Draw just the occupied glass after temporal filtering and motion blur.
// The quarter-size scene supplies defocused refraction through the thinner
// rim. More suspended clay absorbs more light through the centre.
export function glassSpray(noise: T.Texture) {
  const spray = impacts()
  const plane = new T.PlaneGeometry(2, 2)
  const geometry = new T.InstancedBufferGeometry()
  geometry.attributes = plane.attributes
  geometry.index = plane.index
  const placement = new T.InstancedBufferAttribute(new Float32Array(4 * capacity), 4).setUsage(T.DynamicDrawUsage)
  const shape = new T.InstancedBufferAttribute(new Float32Array(4 * capacity), 4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('placement', placement)
  geometry.setAttribute('shape', shape)
  const uniforms = {
    grain: { value: noise }, backgroundLight: { value: null as T.Texture | null },
    aspect: { value: new T.Vector2() }, sun: { value: new T.Vector3() }
  }
  const material = new T.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false, transparent: true,
    vertexShader: `
      uniform vec2 aspect;
      attribute vec4 placement, shape;
      varying vec2 uv0, p, radial;
      varying vec4 deposit;
      void main() {
        vec2 axis = vec2(cos(shape.x),sin(shape.x));
        mat2 rotation = mat2(axis,vec2(-axis.y,axis.x));
        p = position.xy*1.72;
        radial = rotation*p;
        uv0 = placement.xy + (rotation*(p*vec2(shape.y,1.)))*placement.z*aspect;
        deposit = vec4(shape.zw,placement.zw);
        gl_Position = vec4(uv0*2.-1.,0.,1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D grain, backgroundLight;
      uniform vec2 aspect;
      uniform vec3 sun;
      varying vec2 uv0, p, radial;
      varying vec4 deposit;
      void main() {
        float clay = deposit.x;
        vec2 origin = vec2(.37,.71)*deposit.y;
        float lump = texture2D(grain,origin+p*.43).r;
        float fines = texture2D(grain,origin+p*1.45).r;
        vec2 q = p;
        q.y *= 1.+.27*p.x;
        float d = length(q)+(.42+.33*clay)*(.5-lump)+.19*(.5-fines);
        float blur = .22 + min(.62,.0034/deposit.z);
        float fringe = 1.-smoothstep(.88-blur,1.+blur,d);
        float core = 1.-smoothstep(.39,.92+blur,d+.18*(.5-fines));
        float thickness = clamp((core+.21)*clay*(.75+.48*lump),0.,1.);
        vec3 behind = texture2D(backgroundLight,uv0-radial*aspect*(.018+deposit.z)).rgb;
        vec3 mud = mix(vec3(.029,.016,.009),vec3(.125,.076,.044),lump);
        mud *= (.64+.71*fines)*(.75+.56*min(1.,behind.g*3.));
        vec3 colour = mix(behind*vec3(.61,.48,.36),mud,thickness);
        float bead = exp(-24.*(d-.73)*(d-.73));
        vec2 light = normalize(vec2(.12,.79)+.5*sun.xy);
        float highlight = clamp(dot(radial,light),0.,1.);
        colour += vec3(.32,.3,.26)*bead*pow(highlight,4.)*(.92-.56*clay);
        float alpha = fringe*(.53+.42*thickness+.15*bead)*deposit.w;
        gl_FragColor = vec4(colour,alpha);
        #include <colorspace_fragment>
      }
    `
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  function draw(renderer: T.WebGLRenderer, camera: T.Camera, sceneLight: T.Texture, sun: T.Vector3, size: T.Vector2) {
    let count = 0
    for (const drop of spray.drops) {
      if (drop.age < 0 || drop.age >= drop.life) continue
      const t = drop.age / drop.life
      const r = drop.radius * (.72 + .28 * smooth(drop.age, 0, .05))
      const sag = 1.8 * r * (1.2 - drop.tint) * t * t
      const opacity = (.61 + .39 * smooth(r, .002, .008)) * (1 - smooth(t, .37, 1))
      placement.setXYZW(count, drop.x, drop.y - sag, r, opacity)
      shape.setXYZW(count, drop.angle, drop.stretch, drop.tint, drop.seed)
      count++
    }
    if (!count) return
    geometry.instanceCount = count
    placement.needsUpdate = shape.needsUpdate = true
    uniforms.aspect.value.setScalar(Math.min(size.x, size.y)).divide(size)
    uniforms.backgroundLight.value = sceneLight
    uniforms.sun.value.copy(sun)
    const clear = renderer.autoClear
    renderer.autoClear = false
    renderer.render(mesh, camera)
    renderer.autoClear = clear
  }
  return { ...spray, draw }
}
