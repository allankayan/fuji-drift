import { lookoutDistance } from './map.ts'
import { sunDirection } from './daylight.ts'
import * as T from 'three'

// Keep the same light-space texel grid on both sides of a strip boundary
// and on the adjacent terrain during the startup bake.
export const drivingSpan = 86
export const right = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), sunDirection).normalize()
export const up = new T.Vector3().crossVectors(sunDirection, right).normalize()

// All tiles use the same near and far planes along the sun ray. Depth
// values then compare directly, even where two different views meet.
const direction = sunDirection.clone().normalize()
const centreDepth = direction.dot(new T.Vector3(720, 100, 360))
export function aimSun(sun: T.DirectionalLight, p: T.Vector3, span: number) {
  const step = (2 * span) / sun.shadow.mapSize.x
  sun.target.position.copy(p)
  for (const axis of [right, up]) {
    const offset = axis.dot(p)
    sun.target.position.addScaledVector(axis, Math.round(offset / step) * step - offset)
  }
  sun.target.position.addScaledVector(direction, centreDepth - direction.dot(sun.target.position))
  sun.position.copy(sun.target.position).add(sunDirection)
  const c = sun.shadow.camera
  Object.assign(c, { left: -span, right: span, top: span, bottom: -span, near: 50, far: 3600 })
  c.updateProjectionMatrix()
}

// Static skylight occlusion. Broad penumbrae beneath crowns and tighter
// contact shadows at the roots share one metre-spaced field across the lap.
const width = 1920,
  height = 1200
const shade = new Uint8Array(width * height)
export const canopyShade = new T.DataTexture(shade, width, height, T.RedFormat)
canopyShade.magFilter = canopyShade.minFilter = T.LinearFilter
canopyShade.needsUpdate = true

export function castShade(x: number, z: number, radius: number, opacity: number) {
  x += 240
  z += 240
  const rr = radius * radius
  for (let j = Math.max(0, Math.ceil(z - radius)); j <= Math.min(height - 1, z + radius); j++)
    for (let i = Math.max(0, Math.ceil(x - radius)); i <= Math.min(width - 1, x + radius); i++) {
      const t = 1 - ((i - x) ** 2 + (j - z) ** 2) / rr
      if (t <= 0) continue
      const k = i + j * width
      shade[k] += Math.round((255 - shade[k]) * t * t * opacity)
    }
}

export const shadeGLSL = `
  uniform sampler2D canopyShade;
  float shelter(vec2 p) {
    return texture2D(canopyShade, (p+240.5)/vec2(1920.,1200.)).r;
  }
`

// A damp western valley, with clearings at the ridge and lake. Use a
// continuous weight for light, mist and dust when entering the woods.
export function valley(p: T.Vector3) {
  const smooth = T.MathUtils.smoothstep
  const opening = smooth(Math.hypot(p.x - 173, p.z - 232), 9, 33)
  const ridge = smooth(lookoutDistance(p), 18, 82)
  return ridge * opening * (1 - smooth(p.z, 450, 589)) * (1 - smooth(p.x, 364, 535)) * smooth(p.z, 118, 195)
}

// Hardware filtering already compares four texels for the finer leaves.
export function leafShadows(shader: T.WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = '#define LEAF_SHADOW\n' + shader.fragmentShader
}
