import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { at, frame, length, lerp, meters, nearby, roadProfile, shop, wrap } from './map.ts'
import { carSurfaces, finishCar } from './skyline.ts'
import { fitAfterfire } from './afterfire.ts'
import { type Car, wheelbase } from './driving.ts'
import { contacts, radius, wheelSteer } from './ride.ts'

const halfWheelbase = wheelbase / 2
// A whole number of turns keeps the spokes continuous across the lap boundary.
const turns = Math.round((length * meters) / (2 * Math.PI * radius))
export const downhillStart = nearby(1312.5, 447.3).s
// Anchor concept shots to the terrain so edits elsewhere on the lap don't move the camera.
export const chaseViews = [
  { id: 'shrine', name: 'Upper shrine', s: nearby(172, 242).s },
  { id: 'chase', name: 'Downhill chase', s: downhillStart },
  { id: 'east-piers', name: 'Cherry Lane pier', s: nearby(1105, 725).s },
  { id: 'shop', name: 'Village approach', s: nearby(...shop.approach).s },
  { id: 'west-pier', name: 'Village piers', s: nearby(773, 784).s }
]
// Anchor each run-up to its bend so earlier route edits don't move turn-in.
export const practiceStart = nearby(231, 273).s
export const linkStart = nearby(477.4, 138).s
const up = new T.Vector3(0, 1, 0)
const origin = new T.Vector3()

// Sample by distance so a seek, a pause and a moving lap give the same pose.
export function chasePose(s: number) {
  const front = at(s + halfWheelbase / meters)
  const rear = at(s - halfWheelbase / meters)
  front.y += roadProfile(s + halfWheelbase / meters, 0)
  rear.y += roadProfile(s - halfWheelbase / meters, 0)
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
    'frontDiff',
    'rearDiff',
    'fl',
    'fr',
    'rl',
    'rr',
    'rake',
    'camber',
    'rpm',
    'boost',
    'mudLeft',
    'mudRight',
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
  // Fit the rendered axle to the two contact heights when one side
  // crosses the gravel verge. Leave suspension motion and handling alone.
  const dx = car.x - p.x,
    dz = car.z - p.z
  const lateral = dx * right.x + dz * right.z
  const halfTrack = 0.74 / meters
  const leftY = roadProfile(car.s, lateral - halfTrack)
  const rightY = roadProfile(car.s, lateral + halfTrack)
  // Match the longitudinal taper at the ends of the gravel as well.
  const run = halfWheelbase / meters
  dir.y += (roadProfile(car.s + run, lateral) - roadProfile(car.s - run, lateral)) / (2 * run)
  right.y = (rightY - leftY) / (2 * halfTrack)
  const normal = new T.Vector3().crossVectors(right, dir).normalize()
  const onDeck = (x: number, z: number) => -(normal.x * x + normal.z * z) / normal.y
  const heading = (yaw: number) => {
    const x = Math.sin(yaw),
      z = -Math.cos(yaw)
    return new T.Vector3(x, onDeck(x, z), z).normalize()
  }
  const grade = onDeck(dx - lateral * right.x, dz - lateral * right.z)
  const center = new T.Vector3(car.x, p.y + grade + (leftY + rightY) * 0.5, car.z)
  const pace = T.MathUtils.smoothstep(car.cameraSpeed, 0, 36)
  const lean = car.cameraLean
  const rig = {
    behind: 6.35 + 0.25 * pace + 0.41 * car.cameraSurge,
    height: 2.02 - 0.19 * pace + 0.23 * lean * lean + car.heave * 0.38,
    fovBoost: 12.5 * pace + 0.65 * car.cameraSurge,
    look: 0.15 * lean,
    bank: -0.015 * lean + 0.21 * car.camber + 0.038 * car.roll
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
  const behind = pose.rig?.behind ?? 6.95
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

// Keep the helmet on its own pivot. In a slide the driver's head turns
// towards the exit while the chassis and front wheels point across it.
function seatDriver(chassis: T.Object3D, model: T.Group, reflection: T.Texture) {
  const suit = new T.MeshPhongMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    specular: 0x242322,
    shininess: 42
  })
  const shell = suit.clone()
  shell.envMap = reflection
  shell.combine = T.MixOperation
  shell.reflectivity = 0.19
  shell.color.setScalar(0.53)
  const visor = shell.clone()
  visor.reflectivity = 0.34
  visor.specular.setHex(0xb9c0c8)
  visor.shininess = 157
  const head = new T.Group()
  chassis.add(head)
  for (const part of [...model.children]) {
    if (!(part instanceof T.Mesh)) continue
    const name: string = part.userData.name ?? part.name
    part.material = name.endsWith('Pearl') ? shell : name.endsWith('Visor') ? visor : suit
    part.receiveShadow = true
    const joint = name.startsWith('Helmet') ? head : chassis
    joint.add(part)
  }
  return (car?: Car) => {
    const lean = car?.cameraLean ?? 0
    const surge = car?.cameraSurge ?? 0
    const look = car ? T.MathUtils.clamp((car.yaw - car.cameraYaw) * 0.76 - lean * 0.11, -0.57, 0.57) : 0
    head.rotation.set(-0.04 - 0.029 * surge, look, 0.047 * lean, 'YXZ')
    head.position.set(0.36 - 0.024 * lean, 1.122, 0.194 + 0.018 * surge)
  }
}

export async function loadCar(reflection: T.Texture) {
  const url = new URL('../assets/r34/r34.glb', import.meta.url)
  const driver = new URL('../assets/r34/driver.glb', import.meta.url)
  const mask = new URL('../assets/r34/spray.webp', import.meta.url)
  const loader = new GLTFLoader()
  const [{ scene: car }, { scene: person }, spray, surfaces] = await Promise.all([
    loader.loadAsync(url.href),
    loader.loadAsync(driver.href),
    new T.TextureLoader().loadAsync(mask.href),
    carSurfaces()
  ])
  spray.wrapS = T.RepeatWrapping
  spray.anisotropy = 4
  car.scale.setScalar(1 / meters)
  const updateFinish = finishCar(car, reflection, spray, surfaces)
  const wheels = ['FL', 'FR', 'RL', 'RR'].map((id) => car.getObjectByName('Wheel' + id)!)
  const uprights = ['FL', 'FR', 'RL', 'RR'].map((id) => car.getObjectByName('Upright' + id)!)
  const chassis = car.getObjectByName('Chassis')!
  const updateAfterfire = fitAfterfire(chassis)
  const driverPose = seatDriver(chassis, person, reflection)
  const align = new T.Matrix4()
  return {
    car,
    update(s: number, { center, direction, steer, normal }: Pose, driving?: Car) {
      car.position.copy(center)
      align.lookAt(origin, direction, normal ?? up)
      car.quaternion.setFromRotationMatrix(align)
      const spin = -(s / length) * turns * 2 * Math.PI
      const height = driving ?? contacts(s, center.x, center.z, Math.atan2(direction.x, -direction.z))
      const corners = ['fl', 'fr', 'rl', 'rr'] as const
      wheels.forEach((wheel, i) => {
        const side = i % 2 ? 1 : -1
        wheel.rotation.x = driving
          ? i < 2
            ? driving.frontSpin + side * driving.frontDiff
            : driving.rearSpin + side * driving.rearDiff
          : spin
        uprights[i].position.y = radius + height[corners[i]]
        if (i < 2) uprights[i].rotation.y = wheelSteer(steer, side)
      })
      chassis.position.y = driving?.heave ?? (height.fl + height.fr + height.rl + height.rr) * 0.25
      chassis.rotation.set(
        driving ? driving.pitch + driving.rake : 0,
        0,
        driving ? driving.roll + driving.camber : 0
      )
      driverPose(driving)
      updateAfterfire(driving)
      updateFinish(!!driving?.braking, driving?.mudLeft, driving?.mudRight, driving?.forward)
    }
  }
}
