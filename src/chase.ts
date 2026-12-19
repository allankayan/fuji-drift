import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { at, length, meters, nearby } from './map.ts'

const wheelbase = 2.665
const halfWheelbase = wheelbase / 2
// A whole number of turns keeps the spokes continuous across the lap boundary.
const turns = Math.round((length * meters) / (2 * Math.PI * 0.3266))
export const downhillStart = nearby(1312.5, 447.3).s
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

type Pose = ReturnType<typeof chasePose>

export function chaseCamera(
  camera: T.PerspectiveCamera,
  pose: Pose,
  heading: number,
  pitch: number,
  bottom: number
) {
  // At 76° horizontal FOV the blockout fills ~21% of a 16:9 frame.
  const behind = 7.15
  const height = 1.72
  const { center, trailing, direction } = pose
  const offset = trailing.clone().multiplyScalar(-behind)
  offset.y = height + offset.y * Math.cos(heading)
  const centerAngle = Math.asin(offset.y / offset.length())
  const rearRay = offset.clone().addScaledVector(direction, 2.3)
  rearRay.y -= 0.18
  const bumperAngle = Math.asin(rearRay.y / rearRay.length())
  const targetAngle = Math.atan((2 * bottom - 1) * Math.tan(T.MathUtils.degToRad(camera.fov / 2)))

  // Orbit around the body for inspection. Relax the low composition at side and overhead angles.
  const follow =
    Math.max(0, Math.cos(heading)) * (1 - T.MathUtils.smoothstep(Math.abs(pitch), 0, 0.65))
  const focus = center.clone().addScaledVector(up, ((1 - follow) * 0.68) / meters)
  offset.applyAxisAngle(up, -heading)
  offset.applyAxisAngle(new T.Vector3().crossVectors(up, offset).normalize(), -pitch)
  camera.position.copy(focus).addScaledVector(offset, 1 / meters)
  // Favor the rear axle a little on bends, keeping the visible silhouette centered.
  focus.addScaledVector(trailing.clone().sub(direction), (1.3 * follow) / meters)
  camera.lookAt(focus)
  camera.rotateX((centerAngle - bumperAngle + targetAngle) * follow)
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
        float shadow = max(.35 * max(body, cabin), .85 * (1. - smoothstep(.15, .78, d)));
        gl_FragColor = vec4(.016, .012, .021, shadow + .14 * (1. - smoothstep(.06, .33, tire)));
        #include <colorspace_fragment>
      }`
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(5, 8), mat)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.045
  return mesh
}

// A sky gradient gives the metallic paint and glass a bright horizon to reflect.
function reflections() {
  const sky = document.createElement('canvas')
  sky.width = 512
  sky.height = 256
  const ctx = sky.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 0, 0, sky.height)
  gradient.addColorStop(0, '#3881d9')
  gradient.addColorStop(0.39, '#a1d6ff')
  gradient.addColorStop(0.46, '#ffffff')
  gradient.addColorStop(0.5, '#394b60')
  gradient.addColorStop(1, '#65523c')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, sky.width, sky.height)
  const texture = new T.CanvasTexture(sky, T.EquirectangularReflectionMapping)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

export async function loadCar(sunDirection: T.Vector3) {
  const url = new URL('../assets/r34/r34-blockout.glb', import.meta.url)
  const { scene: car } = await new GLTFLoader().loadAsync(url.href)
  car.scale.setScalar(1 / meters)
  const sky = reflections()
  car.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    o.receiveShadow = true
    if (o.material instanceof T.MeshStandardMaterial) {
      o.material.envMap = sky
      o.material.envMapIntensity = o.material.name === 'Smoked glass' ? 0.5 : 1.35
    }
  })
  const shadow = footprint()
  car.add(shadow)
  const localSun = new T.Vector3()
  const wheels = ['FL', 'FR', 'RL', 'RR'].map(id => car.getObjectByName('Wheel' + id)!)
  const uprights = ['FL', 'FR'].map(id => car.getObjectByName('Upright' + id)!)
  const align = new T.Matrix4()
  return {
    car,
    update(s: number, { center, direction, steer }: Pose) {
      car.position.copy(center)
      align.lookAt(origin, direction, up)
      car.quaternion.setFromRotationMatrix(align)
      localSun.copy(sunDirection).applyQuaternion(car.quaternion.clone().invert())
      shadow.material.uniforms.shadowOffset.value.set(-localSun.x, localSun.z).multiplyScalar(1 / localSun.y)
      for (const wheel of wheels) wheel.rotation.x = (-s / length) * turns * 2 * Math.PI
      for (const upright of uprights) upright.rotation.y = steer
    }
  }
}
