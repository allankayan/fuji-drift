import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { at, frame, length, lerp, meters, nearby, wrap } from './map.ts'
import { finishCar } from './skyline.ts'
import { type Car, wheelbase } from './driving.ts'

const halfWheelbase = wheelbase / 2
// A whole number of turns keeps the spokes continuous across the lap boundary.
const turns = Math.round((length * meters) / (2 * Math.PI * 0.3266))
export const downhillStart = nearby(1312.5, 447.3).s
// Anchor each run-up to its bend so earlier route edits don't move turn-in.
export const practiceStart = nearby(231, 273).s
export const linkStart = nearby(477.4, 138).s
const up = new T.Vector3(0, 1, 0)
const origin = new T.Vector3()

// Sample by distance so a seek, a pause and a moving lap give the same pose.
export function chasePose(s: number) {
  const front = at(s + halfWheelbase / meters)
  const rear = at(s - halfWheelbase / meters)
  const center = front.clone().lerp(rear, 0.5)
  const direction = front.sub(rear).normalize()
  const trailing = at(s + 1.5 / meters)
    .sub(at(s - 11.5 / meters))
    .normalize()
  // The longer chord points along the road approximately five meters back.
  const steer = Math.atan2(trailing.clone().cross(direction).y * wheelbase, 5)
  return { center, direction, trailing, steer }
}

// Blend two physical snapshots for displays whose refresh is not a
// multiple of the fixed simulation tick. Angles accumulate unwrapped.
export function renderCar(previous: Car, current: Car, alpha: number) {
  const view = { ...current }
  for (const key of [
    'x',
    'z',
    'yaw',
    'wheelAngle',
    'roll',
    'pitch',
    'heave',
    'frontSpin',
    'rearSpin',
    'cameraYaw',
    'cameraSpeed',
    'cameraLean',
    'cameraGrade',
    'cameraSurge'
  ] as const) {
    view[key] = lerp(previous[key], current[key], alpha)
  }
  const ds = wrap(current.s - previous.s + length / 2) - length / 2
  view.s = wrap(previous.s + ds * alpha)
  return view
}

// A sliding car can point across the grade. Align both the body and its
// shadow to the deck, but trail the velocity so the exit stays visible.
export function drivingPose(car: Car) {
  const { p, dir, right } = frame(car.s)
  const normal = right.cross(dir)
  const onDeck = (x: number, z: number) => -(normal.x * x + normal.z * z) / normal.y
  const heading = (yaw: number) => {
    const x = Math.sin(yaw),
      z = -Math.cos(yaw)
    return new T.Vector3(x, onDeck(x, z), z).normalize()
  }
  const center = new T.Vector3(car.x, p.y + onDeck(car.x - p.x, car.z - p.z), car.z)
  const pace = T.MathUtils.smoothstep(car.cameraSpeed, 0, 36)
  const lean = car.cameraLean
  const rig = {
    behind: 6.35 + 0.25 * pace + 0.41 * car.cameraSurge,
    height: 2.02 - 0.19 * pace + 0.23 * lean * lean + car.heave * 0.15,
    fovBoost: 12.5 * pace + 0.65 * car.cameraSurge,
    look: 0.15 * lean,
    bank: -0.015 * lean
  }
  const trailing = new T.Vector3(
    Math.sin(car.cameraYaw),
    car.cameraGrade,
    -Math.cos(car.cameraYaw)
  ).normalize()
  return {
    center,
    normal,
    rig,
    direction: heading(car.yaw),
    trailing,
    steer: -car.wheelAngle
  }
}

type Pose = ReturnType<typeof chasePose> & {
  normal?: T.Vector3
  rig?: ReturnType<typeof drivingPose>['rig']
}

export function chaseCamera(
  camera: T.PerspectiveCamera,
  pose: Pose,
  heading: number,
  pitch: number,
  bottom: number,
  baseFov?: number
) {
  // At 76° horizontal FOV the blockout fills ~21% of a 16:9 frame.
  const behind = pose.rig?.behind ?? 7.15
  const height = pose.rig?.height ?? 1.72
  const fov = baseFov === undefined ? camera.fov : baseFov + (pose.rig?.fovBoost ?? 0)
  if (camera.fov !== fov) {
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
  const { center, trailing, direction } = pose
  const offset = trailing.clone().multiplyScalar(-behind)
  offset.y = height + offset.y * Math.cos(heading)
  const centerAngle = Math.asin(offset.y / offset.length())
  // Compose against the boom so the horizon doesn't bob as the tail swings across it.
  const rearRay = offset.clone().addScaledVector(pose.rig ? trailing : direction, 2.3)
  rearRay.y -= 0.18
  const bumperAngle = Math.asin(rearRay.y / rearRay.length())
  const targetAngle = Math.atan((2 * bottom - 1) * Math.tan(T.MathUtils.degToRad(camera.fov / 2)))

  // Orbit around the body for inspection. Relax the low composition at side and overhead angles.
  const follow = Math.max(0, Math.cos(heading)) * (1 - T.MathUtils.smoothstep(Math.abs(pitch), 0, 0.65))
  const focus = center.clone().addScaledVector(up, ((1 - follow) * 0.68) / meters)
  offset.applyAxisAngle(up, -heading)
  offset.applyAxisAngle(new T.Vector3().crossVectors(up, offset).normalize(), -pitch)
  camera.position.copy(focus).addScaledVector(offset, 1 / meters)
  // Lead the turn in drive mode. The automatic preview favors the rear axle.
  if (pose.rig) focus.addScaledVector(trailing.clone().cross(up), (behind * pose.rig.look) / meters)
  else focus.addScaledVector(trailing.clone().sub(direction), (1.3 * follow) / meters)
  camera.lookAt(focus)
  camera.rotateX((centerAngle - bumperAngle + targetAngle) * follow)
  if (pose.rig) camera.rotateZ(pose.rig.bank)
}

// The terrain shadow atlas is cached. Use a soft footprint that moves with the car.
function footprint() {
  const mat = new T.ShaderMaterial({
    uniforms: { shadowOffset: { value: new T.Vector2() } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform vec2 shadowOffset;
      float shape(vec2 p, vec2 extent) {
        float d = length(max(abs(p) - extent, 0.));
        return 1. - smoothstep(.08, .36, d);
      }
      void main() {
        vec2 ground = (vUv - 0.5) * vec2(5., 8.);
        vec2 p = abs(ground);
        float d = length(max(p - vec2(.65, 1.84), 0.));
        float tire = length((p - vec2(.74, 1.3325)) * vec2(1.3, 1.));
        float body = shape(ground - .68 * shadowOffset, vec2(.66, 1.97));
        float cabin = shape(ground - 1.25 * shadowOffset + vec2(0., .3), vec2(.52, 1.));
        float shadow = max(.35 * max(body, cabin), .96 * (1. - smoothstep(.24, .79, d)));
        gl_FragColor = vec4(.016, .012, .021, shadow + .14 * (1. - smoothstep(.06, .33, tire)));
        #include <colorspace_fragment>
      }`
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(5, 8), mat)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.045
  return mesh
}

export async function loadCar(sunDirection: T.Vector3, clouds: T.Texture) {
  const url = new URL('../assets/r34/r34.glb', import.meta.url)
  const mask = new URL('../assets/r34/spray.webp', import.meta.url)
  const [{ scene: car }, spray] = await Promise.all([
    new GLTFLoader().loadAsync(url.href),
    new T.TextureLoader().loadAsync(mask.href)
  ])
  spray.wrapS = T.RepeatWrapping
  spray.anisotropy = 4
  car.scale.setScalar(1 / meters)
  const brakeLights = finishCar(car, clouds, spray)
  const shadow = footprint()
  car.add(shadow)
  const localSun = new T.Vector3()
  const wheels = ['FL', 'FR', 'RL', 'RR'].map((id) => car.getObjectByName('Wheel' + id)!)
  const uprights = ['FL', 'FR'].map((id) => car.getObjectByName('Upright' + id)!)
  const chassis = car.getObjectByName('Chassis')!
  const align = new T.Matrix4()
  return {
    car,
    update(s: number, { center, direction, steer, normal }: Pose, driving?: Car) {
      car.position.copy(center)
      align.lookAt(origin, direction, normal ?? up)
      car.quaternion.setFromRotationMatrix(align)
      localSun.copy(sunDirection).applyQuaternion(car.quaternion.clone().invert())
      shadow.material.uniforms.shadowOffset.value.set(-localSun.x, localSun.z).multiplyScalar(1 / localSun.y)
      const spin = (-s / length) * turns * 2 * Math.PI
      wheels.forEach((wheel, i) => {
        wheel.rotation.x = driving ? (i < 2 ? driving.frontSpin : driving.rearSpin) : spin
      })
      chassis.position.y = driving?.heave ?? 0
      chassis.rotation.set(driving?.pitch ?? 0, 0, driving?.roll ?? 0)
      brakeLights(!!driving?.braking)
      for (const upright of uprights) upright.rotation.y = steer
    }
  }
}
