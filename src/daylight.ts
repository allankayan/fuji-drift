import * as T from 'three'
import { shrine, type Point } from './map.ts'

// Keep the full offset for the shadow camera. Shaders use its unit direction
// in xyz. Only the local haze and warmth change as the car crosses the map.
export const sunDirection = new T.Vector3(-1500, 390, 80)
// One angular radius for the sky, its reflections and the lens aperture.
export const sunRadius = 0.0085
export const sunVectorGLSL = `vec3(${sunDirection.clone().normalize().toArray().join(',')})`
export const skylight = { value: new T.Vector4(...sunDirection.toArray(), 0).normalize() }
export const goldenHour = { value: 0 }
export const villageLight = { value: 0 }

type Clearing = { centre: Point; spread: Point; warmth: number }
const openings: Clearing[] = [
  {
    centre: [365, 327],
    spread: [92, 104],
    warmth: 0
  },
  {
    centre: [shrine.x, shrine.z + 31],
    spread: [109, 123],
    warmth: 0
  },
  {
    centre: [891, 747],
    spread: [183, 118],
    warmth: 1
  }
]

export function daylight(eye: T.Vector3, enabled: boolean) {
  skylight.value.w = 0
  goldenHour.value = 0
  // Keep the calibrated blue-sky exposure local to the main street,
  // the lake lanes and the grocery. Fade back to the original daylight
  // on the approaches and as the view rises above the rooftops.
  const street = Math.max(175-eye.x,eye.x-817,636-eye.z,eye.z-905,eye.y-36)
  villageLight.value = enabled ? 1 - T.MathUtils.smoothstep(street, 0, 51) : 0
  if (!enabled) return
  for (const field of openings) {
    const x = (eye.x - field.centre[0]) / field.spread[0]
    const z = (eye.z - field.centre[1]) / field.spread[1]
    const intensity = 1 - T.MathUtils.smoothstep(Math.hypot(x, z), 0.5, 1)
    if (intensity <= skylight.value.w) continue
    skylight.value.w = intensity
    goldenHour.value = intensity * field.warmth
  }
}

// Project the sun at infinity with the unjittered camera. The last two
// components hold edge falloff and the disc radius in viewport heights.
export function projectSun(camera: T.PerspectiveCamera, viewSun: T.Vector3, lightUV: T.Vector4) {
  viewSun.copy(sunDirection).transformDirection(camera.matrixWorldInverse)
  const projection = camera.projectionMatrix.elements
  const forward = Math.max(.01, -viewSun.z)
  const x = .5 * (1 + viewSun.x * projection[0] / forward - projection[8])
  const y = .5 * (1 + viewSun.y * projection[5] / forward - projection[9])
  const edge = Math.max(Math.abs(x - .5), Math.abs(y - .5))
  const fade = viewSun.z >= 0 ? 0 : 1 - T.MathUtils.smoothstep(edge, .46, .52)
  lightUV.set(x, y, fade, .5 * sunRadius * projection[5] / forward)
}

// Fine streaks from openings too small for the wide landscape shadow.
// Only unobstructed sky transmits light, even behind bright leaves.
export const canopyScatter = `
  uniform vec4 lightUV;
  float shaft(float distanceToEye, float jitter) {
    float weight = forest*lightUV.z*smoothstep(6.,28.,distanceToEye);
    if(weight<.001) return 0.;
    vec2 delta = uv0-lightUV.xy;
    float r = length(delta*vec2(texel.y/texel.x,1.));
    float integral = 0.;
    for(int i=0;i<24;i++){
      float t = (float(i)+jitter)/24.;
      vec2 uv = lightUV.xy+delta*(.045+t*(.36+.5*t));
      integral += step(1.,texture2D(depth,uv).r)*(1.4-.8*t);
    }
    return weight*exp(-r*3.6)*integral/24.;
  }
`
