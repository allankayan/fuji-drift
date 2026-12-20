import { lookoutDistance } from './map.ts'
import * as T from 'three'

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
// the last anchor and is recentered after 27.5 units. Finish the penumbra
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
        'directionalLightShadow.shadowIntensity,',
        'directionalLightShadow.shadowIntensity * (1.-localShadows*smoothstep(37.,57.,length(vViewPosition))),'
      )
      shader.fragmentShader =
        'uniform float localShadows;\n' + shader.fragmentShader.replace('#include <lights_fragment_begin>', light)
    }
  })
}
