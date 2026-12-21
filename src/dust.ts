import * as T from 'three'
import { sunVectorGLSL } from './daylight.ts'
import type { impacts } from './spray.ts'
import { sampleSoil } from './ruts.ts'
import { bed, dustArt } from './materials.ts'
import { canopyShade, shadeGLSL } from './light.ts'
import { type Car, axleSlip } from './driving.ts'
import { meters, smooth } from './map.ts'
import { wheelbase, rearTrack, frontTrack, wheelLoad } from './ride.ts'
import { roadProjection, tracks } from './tracks.ts'

// Suspended dust is independent of the tyres. Repeat a fixed volume
// around the eye, wrapping only beyond the distance where motes fade out.
export function forestDust(scene: T.Scene, shadow: T.DirectionalLightShadow) {
  const geometry = new T.BufferGeometry()
  const seeds = new Float32Array(18000 * 3)
  let state = 179
  for (let i = 0; i < seeds.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    seeds[i] = state / 4294967296
  }
  geometry.setAttribute('position', new T.BufferAttribute(seeds, 3))
  const material = new T.ShaderMaterial({
    uniforms: {
      sunDepth: { value: shadow.map!.depthTexture },
      toShadow: { value: shadow.matrix },
      clock: { value: 0 },
      forest: { value: 0 },
      height: { value: 0 }
    },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform highp sampler2DShadow sunDepth;
      uniform mat4 toShadow;
      uniform float clock, forest, height;
      varying float radiance;
      void main() {
        float phase = position.x*63. + clock*(.37+.41*position.z);
        vec3 drift = vec3(.085,-.027,.036)*clock +
          vec3(.24*sin(phase),.16*cos(phase*.79),.17*sin(phase*1.25));
        vec3 offset = mod(position*56.+drift-cameraPosition+28.,56.)-28.;
        float d = length(offset);
        gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*offset,1.);
        float size = fract(position.y*251.);
        gl_PointSize = clamp((.046+.076*size)*height/max(d,1.),2.,max(2.,height*.013));
        if(d>=27. || d<=2.5 || gl_Position.w<=0.){
          gl_Position = vec4(2.,2.,2.,1.);
          return;
        }
        // A little light spills into the penumbra at the edge of a
        // gap. Motes in the centre of a beam still catch the most sun.
        vec3 p = (toShadow*vec4(cameraPosition+offset,1.)).xyz;
        vec3 stepUV = vec3(2./vec2(textureSize(sunDepth,0)),0.);
        float fringe = texture(sunDepth,p+stepUV) + texture(sunDepth,p-stepUV)
          + texture(sunDepth,p+stepUV*vec3(1.,-1.,0.)) + texture(sunDepth,p-stepUV*vec3(1.,-1.,0.));
        float light = .8*texture(sunDepth,p)+.05*fringe;
        float facing = max(0.,dot(offset,${sunVectorGLSL})/max(d,.001));
        float fade = smoothstep(2.5,6.,d)*(1.-smoothstep(15.,27.,d));
        radiance = forest*fade*light*(.28+1.6*pow(facing,6.))*(.2+.8*size*size);
      }
    `,
    fragmentShader: `
      varying float radiance;
      void main() {
        vec2 p = gl_PointCoord*2.-1.;
        float r2 = dot(p,p);
        float grain = exp(-10.*r2)+.12*exp(-3.8*r2);
        gl_FragColor = vec4(vec3(1.,.79,.46)*radiance*grain,1.);
      }
    `
  })
  const motes = new T.Points(geometry, material)
  motes.frustumCulled = motes.visible = false
  motes.renderOrder = 4
  scene.add(motes)
  return (time: number, strength: number, height: number) => {
    motes.visible = strength > 0
    material.uniforms.clock.value = time
    material.uniforms.forest.value = strength
    material.uniforms.height.value = height
  }
}

const maxClouds = 144,
  maxStones = 420

// All particles share one instanced draw. Project their world-space centres
// before turning the billboards, so old plumes remain in the corner.
function powder(scene: T.Scene, shadow: T.DirectionalLightShadow) {
  const panel = new T.PlaneGeometry(1, 1)
  const geometry = new T.InstancedBufferGeometry()
  geometry.attributes = panel.attributes
  geometry.index = panel.index
  const center = new T.InstancedBufferAttribute(new Float32Array(maxClouds * 4), 4).setUsage(
    T.DynamicDrawUsage
  )
  const detail = new T.InstancedBufferAttribute(new Float32Array(maxClouds * 4), 4).setUsage(
    T.DynamicDrawUsage
  )
  const rise = new T.InstancedBufferAttribute(new Float32Array(maxClouds), 1).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('rise', rise)
  geometry.setAttribute('center', center)
  geometry.setAttribute('detail', detail)
  const material = new T.ShaderMaterial({
    uniforms: {
      dustArt: { value: dustArt },
      canopyShade: { value: canopyShade },
      sunDepth: { value: shadow.map!.depthTexture },
      toShadow: { value: shadow.matrix }
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      ${shadeGLSL}
      uniform highp sampler2DShadow sunDepth;
      uniform mat4 toShadow;
      attribute vec4 center, detail;
      attribute float rise;
      varying vec2 cell;
      varying float aboveRoad;
      varying vec4 tint;
      void main(){
        vec4 view=viewMatrix*vec4(center.xyz,1.);
        float shade=shelter(center.xz);
        float angle=detail.x;
        vec2 puff=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*position.xy;
        float wet=detail.w;
        vec2 offset=puff*vec2(1.11,.90+.22*wet)*center.w;
        view.xy+=offset;
        // Fade into the wheel's contact plane before depth testing cuts
        // a straight line through the bottom of the translucent puff.
        aboveRoad=rise+dot(viewMatrix[1].xy,offset);
        cell=vec2(mod(detail.z,2.),floor(.5*detail.z))*.5+.011+.478*uv;
        float open=1.-.84*shade;
        // Sample the cached tree shadows once per vertex. Backlit
        // particles brighten only as the plume crosses a sunbeam.
        float lit=texture(sunDepth,(toShadow*vec4(center.xyz,1.)).xyz);
        float forward=max(0.,dot(normalize(center.xyz-cameraPosition),${sunVectorGLSL}));
        vec3 fill=mix(vec3(.104,.095,.089),vec3(.32,.273,.225),open);
        vec3 direct=vec3(.57,.376,.174)*lit*(1.+1.45*pow(forward,8.));
        vec3 dust = (fill+direct)*(.83+.31*puff.y);
        // Backlit spray scatters even in shadow. Warm brown clay is
        // concentrated at the foot of the fan, fine mist above it.
        vec3 mist = mix(vec3(.092,.055,.032),vec3(.39,.425,.48),.43+.75*puff.y);
        vec3 color = mix(dust,mist*(.6+.5*open)+direct*.73,wet);
        float visible=smoothstep(.86,2.44,-view.z);
        tint=vec4(color,detail.y*visible);
        gl_Position=projectionMatrix*view;
      }
    `,
    fragmentShader: `
      uniform sampler2D dustArt;
      varying vec2 cell;
      varying float aboveRoad;
      varying vec4 tint;
      void main(){
        float density = texture2D(dustArt,cell).g;
        float alpha = tint.a*smoothstep(.029,.87,density)*smoothstep(.01,.26,aboveRoad);
        gl_FragColor = vec4(tint.rgb,alpha);
        #include <colorspace_fragment>
      }
    `
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = mesh.visible = false
  mesh.renderOrder = 3
  scene.add(mesh)
  return { mesh, center, detail, rise }
}

// The particle generator has its own small random sequence. Changing frame
// rate only changes the number emitted per draw, not the rate per metre.
export function gravelDust(
  renderer: T.WebGLRenderer, scene: T.Scene, road: T.BufferGeometry, shadow: T.DirectionalLightShadow,
  spray: ReturnType<typeof impacts>, camera: T.PerspectiveCamera
) {
  const project = roadProjection(road)
  const trail = tracks(renderer, bed)
  const { mesh, center, detail, rise } = powder(scene, shadow)
  const puffs = Array.from({ length: maxClouds }, () => ({
    origin: new T.Vector3(),
    velocity: new T.Vector3(),
    angle: 0,
    speed: 0,
    cell: 0,
    age: 0,
    life: 0,
    size: 0,
    density: 0,
    wet: 0
  }))
  const stones = Array.from({ length: maxStones }, () => ({
    origin: new T.Vector3(),
    velocity: new T.Vector3(),
    age: 1,
    size: 0,
    lift: 0,
    water: false,
    wet: 0
  }))
  const chips = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.5),
    new T.MeshPhongMaterial({ flatShading: true, shininess: 50, specular: 0x55514f }),
    maxStones
  )
  chips.frustumCulled = chips.visible = false
  chips.receiveShadow = true
  chips.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(chips)
  const shades = [0x584735, 0x806348, 0xa59583, 0x453526, 0x554738, 0xc8c1ad].map((c) => new T.Color(c))
  const chip = new T.Object3D(),
    point = new T.Vector3()
  const rear = new T.Vector3(), boom = new T.Vector3()
  const axis = new T.Vector3(0, 0, 1)
  const clay = new T.Color(0x543422)
  const tint = new T.Color()
  const previous = [new T.Vector3(), new T.Vector3()]
  // Rear pair first. These contacts also feed spray, sound and the lens.
  const wheels = Array.from({ length: 4 }, () => new T.Vector3())
  const patches = Array.from({ length: 4 }, () => ({ uv: new T.Vector2(), gravel: false, wet: 0, pool: 0 }))
  let puffIndex = 0,
    stoneIndex = 0,
    carry = 0,
    seeded = false,
    seed = 287
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function clear() {
    seeded = mesh.visible = chips.visible = false
    seed = 287
    carry = puffIndex = stoneIndex = 0
    for (const puff of puffs) puff.life = 0
    for (const stone of stones) stone.age = 1
    for (const patch of patches) {
      patch.gravel = false
      patch.wet = patch.pool = 0
    }
    trail.reset()
    spray.reset()
  }

  function emit(dt: number, model: T.Object3D, car?: Car) {
    // The automatic route preview advances at 22 m/s without a driver.
    const forward = car?.forward ?? 22, sideways = car?.sideways ?? 0
    const speed = Math.hypot(forward, sideways)
    const moving = smooth(speed, .15, 2.5)
    const slide = car ? Math.max(car.lock, smooth(Math.abs(axleSlip(car, false)), .04, .36)) : 0
    const scrub = car ? smooth(Math.abs(axleSlip(car, true)), .07, .31) : 0
    if (seeded && previous[0].distanceToSquared(model.position) > 10 ** 2) clear()
    for (let i = 0; i < 4; i++) {
      const front = i >= 2, side = i % 2 ? 1 : -1
      const wheel = wheels[i]
        .set(side * (front ? frontTrack : rearTrack), 0, front ? -wheelbase : wheelbase)
        .multiplyScalar(.5 / meters)
        .applyQuaternion(model.quaternion)
        .add(model.position)
      const patch = patches[i]
      const onRoad = project(wheel, patch.uv)
      patch.gravel = onRoad && sampleSoil(bed, wheel, patch.uv, patch)
      if (!onRoad) patch.wet = patch.pool = 0
      const slip = front ? scrub : slide
      const load = car ? wheelLoad(car, front, side) : 1
      const pressure = patch.gravel ? .67 + .24 * patch.wet + .22 * slip : .73 * slip
      trail.stamp(i, wheel, onRoad ? moving * pressure * load * (front ? .83 : 1) : 0, slip)
    }
    if (!seeded) {
      spray.reset(patches[0].uv.y)
      previous.forEach((v, i) => v.copy(wheels[i]))
      seeded = true
    }
    const force = smooth(speed, 1.4, 11) * (0.42 + 0.33 * smooth(speed, 11, 29) + 0.48 * slide)
    trail.draw(model.position)
    rear.copy(axis).applyQuaternion(model.quaternion)
    boom.subVectors(camera.position, model.position).normalize()
    const exposure = smooth(boom.dot(rear), .32, .91)
    spray.throwMud(dt, patches[0], patches[1], forward, slide, sideways, exposure, camera.aspect)
    if ((patches[0].gravel || patches[1].gravel) && force > 0.01) {
      const amount = dt * Math.min(140, speed * (3.92 + 2.23 * slide))
      carry += amount
      while (carry >= 1) {
        carry--
        const which = patches[0].gravel && patches[1].gravel ? puffIndex % 2 : patches[0].gravel ? 0 : 1
        const { wet, pool } = patches[which]
        const roost = smooth(speed, 4, 22) * (.63 * wet + .57 * pool) * (1 + .43 * slide)
        const side = which ? 1 : -1
        const t = carry / amount
        const puff = puffs[puffIndex++ % maxClouds]
        puff.origin.copy(wheels[which]).lerp(previous[which], t)
        puff.origin.y += 0.093
        puff.velocity
          .set(
            side * (.33 + random() * 1.4 + roost * 2.4) - .21 * sideways,
            .68 + random() + 3.2 * roost,
            .44 + random() * 1.84 + roost
          )
          .multiplyScalar(1 / meters)
          .applyQuaternion(model.quaternion)
        puff.velocity.x += 0.62
        puff.cell = Math.floor(4 * random())
        puff.angle = random() * Math.PI * 2
        puff.speed = 3.8 * (random() - 0.5)
        puff.wet = wet
        puff.age = t * dt
        puff.life = (0.64 + 0.39 * random()) * (1 - 0.7 * wet)
        puff.size = (0.94 + 0.37 * random()) * (0.78 + 0.49 * force) * (1 - 0.43 * wet)
        puff.density = force * (0.24 + 0.31 * random()) * (.91 - .41 * wet + .61 * pool)
        const count = 1 + Math.floor(random() * (2 + 3.3 * force + 5 * wet + 9 * roost))
        for (let j = 0; j < count; j++) {
          const stone = stones[stoneIndex++ % maxStones]
          stone.origin.copy(puff.origin)
          stone.origin.y -= 0.059
          stone.wet = wet
          stone.water = wet > .36 && random() < wet * (.42 + .36 * pool)
          stone.velocity
            .set(
              (random() - .5) * (4 + 2.7 * roost) + side * (.37 + 2.29 * roost) - .24 * sideways,
              0,
              0.49 + random() * (2.5 + 0.09 * speed + 3.7 * roost)
            )
            .multiplyScalar(1 / meters)
            .applyQuaternion(model.quaternion)
          stone.age = puff.age
          // A few fast flecks reach the camera. Most of the displaced
          // mass follows a shorter, lower ballistic arc.
          const jet = random() ** 1.6 * roost
          stone.lift = .6 + random() * (1.33 + force + 1.32 * wet) + 11 * jet
          stone.size = (.009 + random() ** 2 * (stone.water ? .018 : .032 + .027 * wet)) / (1 + .7 * jet)
        }
      }
    }
    previous.forEach((v, i) => v.copy(wheels[i]))
  }

  function draw() {
    let count = 0
    for (const puff of puffs) {
      if (puff.age >= puff.life) continue
      const t = puff.age / puff.life
      const distance = 0.46 * (1 - Math.exp(-puff.age / 0.46))
      point.copy(puff.origin).addScaledVector(puff.velocity, distance)
      point.y += 0.38 * t * t
      const r = puff.size * (0.53 + 3.83 * t ** 0.68)
      const opacity = puff.density * (1 - t) ** 1.68
      rise.setX(count, point.y - puff.origin.y + .093)
      center.setXYZW(count, point.x, point.y, point.z, r)
      detail.setXYZW(count, puff.angle + t * puff.speed, opacity, puff.cell, puff.wet)
      count++
    }
    mesh.geometry.instanceCount = count
    mesh.visible = count > 0
    if (count) center.needsUpdate = detail.needsUpdate = rise.needsUpdate = true
    chips.count = 0
    for (const [i, stone] of stones.entries()) {
      if (stone.age >= 1) continue
      const t = stone.age
      const flight = stone.lift / 4.905
      const bounce = t - flight
      const height =
        t <= flight
          ? t * (stone.lift - 4.905 * t)
          : stone.water
            ? 0
            : bounce * (0.31 * stone.lift - 4.905 * bounce)
      if (height <= 0) {
        stone.age = 1
        continue
      }
      chip.position.copy(stone.origin).addScaledVector(stone.velocity, t - 0.54 * Math.max(0, bounce))
      chip.position.y += height / meters
      if (stone.water) {
        point.copy(stone.velocity)
        point.y += (stone.lift - 9.81 * t) / meters
        chip.quaternion.setFromUnitVectors(axis, point.normalize())
      } else chip.rotation.set(t * 19, stone.size * 90, t * 26)
      const r = stone.size * Math.min(1, height * 56) * smooth(camera.position.distanceToSquared(chip.position), .3, 2.5)
      chip.scale.set(r, r * 0.62, r * (stone.water ? 3.45 : 1.27))
      chip.updateMatrix()
      tint.copy(shades[i % 5]).lerp(clay, stone.wet * .89)
      chips.setColorAt(chips.count, stone.water ? shades[5] : tint)
      chips.setMatrixAt(chips.count++, chip.matrix)
    }
    chips.visible = chips.count > 0
    if (chips.visible) chips.instanceColor!.needsUpdate = chips.instanceMatrix.needsUpdate = true
  }

  function update(dt: number, model: T.Object3D, car?: Car) {
    if (dt <= 0) return
    for (const puff of puffs) puff.age += dt
    for (const stone of stones) stone.age += dt
    trail.advance(dt)
    spray.advance(dt)
    emit(dt, model, car)
    draw()
  }
  return { update, clear, patches }
}
