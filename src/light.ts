import { lookoutDistance } from './map.ts'
import { sunDirection } from './daylight.ts'
import * as T from 'three'

// Keep the same light-space texel grid on both sides of a strip boundary
// and on the adjacent terrain as the local shadow camera moves.
export const drivingSpan = 86
const right = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), sunDirection).normalize()
const up = new T.Vector3().crossVectors(sunDirection, right).normalize()

export function aimSun(sun: T.DirectionalLight, p: T.Vector3, span: number) {
  const step = (2 * span) / sun.shadow.mapSize.x
  sun.target.position.copy(p)
  for (const axis of [right, up]) {
    const offset = axis.dot(p)
    sun.target.position.addScaledVector(axis, Math.round(offset / step) * step - offset)
  }
  sun.position.copy(sun.target.position).add(sunDirection)
  const c = sun.shadow.camera
  Object.assign(c, { left: -span, right: span, top: span, bottom: -span, near: 50, far: 3600 })
  c.updateProjectionMatrix()
}

// Motion along a sun ray does not move its shadow. Check the two axes of
// the square map independently, but limit travel for distance-culled props.
const travel = new T.Vector3()
export function shadowCovers(anchor: T.Vector3, eye: T.Vector3, span: number) {
  travel.subVectors(eye, anchor)
  const margin = span * .32
  if (span !== drivingSpan) return travel.lengthSq() < margin * margin
  return travel.lengthSq() < 38 * 38 &&
    Math.abs(travel.dot(right)) < margin && Math.abs(travel.dot(up)) < margin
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

// Project crowns along the sun onto the y=0 plane. Receivers use the same
// projection at their actual elevation, so shade follows the hillside. One
// metre texels resolve individual trees beyond the cached near shadow map.
const sunWidth = 2112, sunHeight = 1472
const sx = sunDirection.x / sunDirection.y, sz = sunDirection.z / sunDirection.y
// Red stores accumulated coverage. Green stores the elevation at which
// the sun ray first meets the canopy, including the high northern ridge.
const elevationRange = 340
const density = new Uint8Array(2 * sunWidth * sunHeight)
export const forestShadow = new T.DataTexture(density, sunWidth, sunHeight, T.RGFormat)
forestShadow.magFilter = T.LinearFilter
forestShadow.minFilter = T.LinearMipmapLinearFilter
forestShadow.generateMipmaps = true
forestShadow.needsUpdate = true

export function projectCrown(x: number, y: number, z: number, h: number, cedar: boolean) {
  const radius = h * (cedar ? .255 : .436)
  // Overlapping lobes give the tall, narrow conifers longer shadows.
  for (let l = 0; l < 4; l++) {
    const level = y + h * (cedar ? .45 + .142 * l : .56 + .09 * l)
    const u = x + 432 - sx * level + .22 * radius * Math.sin(x + l * 2.4)
    const v = z + 480 - sz * level + .22 * radius * Math.cos(x + l * 2.4)
    const r = radius * (cedar ? 1 - .155 * l : .89)
    const inv = 1 / (r * r)
    const height = Math.min(255, Math.round((level + .5*r) * 255 / elevationRange))
    for (let j = Math.max(0, Math.ceil(v - r)); j <= v + r && j < sunHeight; j++) {
      for (let i = Math.max(0, Math.ceil(u - r)); i <= u + r && i < sunWidth; i++) {
        const t = 1 - ((i - u) ** 2 + (j - v) ** 2) * inv
        if (t <= 0) continue
        const k = 2 * (j * sunWidth + i)
        density[k] += Math.round((255 - density[k]) * t * (cedar ? .89 : .58))
        density[k+1] = Math.max(density[k+1], height)
      }
    }
  }
}

export const forestGLSL = `
  uniform sampler2D forestShadow;
  float crownShadow(vec3 p) {
    vec2 uv = (p.xz - p.y*vec2(${sx},${sz}) + vec2(432.5,480.5)) / vec2(${sunWidth}.,${sunHeight}.);
    vec2 sampleRG = texture2D(forestShadow, uv).rg;
    // Exposed tips and the high side of a cutting can be above the
    // projected crown. Thin layers transmit more light than deep stands.
    float depth = sampleRG.g*${elevationRange}. - p.y;
    float opacity = smoothstep(-1.,4.,depth)*(.58+.32*smoothstep(3.,21.,depth));
    return sampleRG.r*opacity;
  }
`

// Evaluate the low-frequency light at vertices. Keep the fine, moving
// shadow lookup on individual leaves only within the sun camera's reach.
export function woodlandLight(shader: T.WebGLProgramParametersWithUniforms, foliage = false) {
  shader.uniforms.forestShadow = { value: forestShadow }
  shader.uniforms.fadeSun = localShadows
  const varying = 'varying float forestLight;\n'
  shader.vertexShader = varying + forestGLSL + 'uniform float fadeSun;\n' +
    shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vec3 site = (instanceMatrix * vec4(transformed,1.)).xyz;
      float distant = smoothstep(37.,57.,length(mvPosition.xyz));
      forestLight = 1.;
      if (distant > 0.) {
        // Tall boughs can sit above the branches casting the shadow.
        // Let their exposed tips catch sunlight above the darker interior.
        ${foliage ? 'distant *= 1.-.61*smoothstep(2.,8.,length(instanceMatrix[1].xyz))*smoothstep(-.2,.46,position.y);' : ''}
        forestLight -= .88*fadeSun*distant*crownShadow(site);
      }
    `)
  shader.fragmentShader = varying + shader.fragmentShader.replace('#include <lights_fragment_end>', `
    #include <lights_fragment_end>
    reflectedLight.directDiffuse *= forestLight;
  `)
}

// A damp western valley, with clearings at the ridge and lake. Use a
// continuous weight for light, mist and dust when entering the woods.
export function valley(p: T.Vector3) {
  const smooth = T.MathUtils.smoothstep
  const opening = smooth(Math.hypot(p.x - 173, p.z - 232), 9, 33)
  const ridge = smooth(lookoutDistance(p), 18, 82)
  return ridge * opening * (1 - smooth(p.z, 450, 589)) * (1 - smooth(p.x, 364, 535)) * smooth(p.z, 118, 195)
}

// A hardware-filtered depth lookup already compares four texels. Keep the
// wider penumbra on broad road surfaces, but use one lookup for leaf detail.
export function leafShadows(shader: T.WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <shadowmap_pars_fragment>',
    `#include <shadowmap_pars_fragment>
    #if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF)
      float leafShadow(highp sampler2DShadow map, vec2 size, float strength, float bias, float radius, vec4 coord) {
        vec3 p = coord.xyz/coord.w;
        if(any(lessThan(p,vec3(0.))) || any(greaterThan(p,vec3(1.)))) return 1.;
        return mix(1.,texture(map,vec3(p.xy,p.z+bias)),strength);
      }
      #define getShadow leafShadow
    #endif`
  )
}

// During a drive the cached sun map covers 86 units on either side of
// the last anchor, with up to 27.5 units of drift per axis. Finish the fade
// inside the common footprint so a refresh cannot cast a whole new shadow
// across a distant bend. The overview keeps the full landscape shadow.
export const localShadows = { value: 1 }
export function softenBoundary(root: T.Scene) {
  const seen = new Set<T.Material>()
  root.traverse(node => {
    if (!(node instanceof T.Mesh && node.receiveShadow)) return
    const m = node.material
    if (!(m instanceof T.MeshLambertMaterial || m instanceof T.MeshPhongMaterial) || seen.has(m)) return
    seen.add(m)
    const prepare = m.onBeforeCompile.bind(m)
    const key = m.customProgramCacheKey()
    m.customProgramCacheKey = () => key + '-local-shadow'
    m.onBeforeCompile = (shader, renderer) => {
      prepare(shader, renderer)
      if (shader.uniforms.localShadows) return
      shader.uniforms.localShadows = localShadows
      const light = T.ShaderChunk.lights_fragment_begin.replace(
        'directionalLightShadow = directionalLightShadows[ i ];',
        `directionalLightShadow = directionalLightShadows[ i ];
         directionalLightShadow.shadowIntensity *= 1.-localShadows*smoothstep(37.,57.,length(vViewPosition));
         if (directionalLightShadow.shadowIntensity > 0.)`
      )
      shader.fragmentShader =
        'uniform float localShadows;\n' + shader.fragmentShader.replace('#include <lights_fragment_begin>', light)
    }
  })
}
