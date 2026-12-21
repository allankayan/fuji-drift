import * as T from 'three'
import { at, length } from './map.ts'
import { aimSun, drivingSpan } from './light.ts'

// Road UVs are lateral offset and station. Each strip fits inside one
// driving shadow map, including the verges and a gutter for mip filtering.
const halfWidth = 7.25
const strips = Math.ceil(length / (2 * (drivingSpan - 12)))
const stripLength = length / strips
const rows = 2640
const gutter = 16
const height = rows + 2 * gutter
const roadShade = new T.WebGLArrayRenderTarget(256, height, strips, {
  format: T.RedFormat, depthBuffer: false, generateMipmaps: true,
  minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter
})

export function bakeRoadShadow(
  renderer: T.WebGLRenderer, scene: T.Scene, sun: T.DirectionalLight, geometry: T.BufferGeometry,
  capture?: () => void
) {
  // Only the unwrapped road is visible to the bake camera. The shadow
  // camera still draws the ordinary layer, with the original depth masks.
  const layer = 3
  const camera = new T.OrthographicCamera()
  camera.layers.set(layer)
  const centre = { value: 0 }
  const material = new T.ShadowMaterial({ transparent: false, side: T.DoubleSide, fog: false })
  material.onBeforeCompile = shader => {
    shader.uniforms.centre = centre
    shader.vertexShader = 'uniform float centre;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      `float station = uv.y;
       // The second instance fills the gutter across the finish line.
       if (gl_InstanceID == 1) station += centre < ${stripLength} ? -${length} : ${length};
       gl_Position = vec4(uv.x / ${halfWidth}, (station - centre) * ${2 * rows / (height * stripLength)}, 0., 1.);`
    )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <tonemapping_fragment>', 'gl_FragColor.r = gl_FragColor.a;'
    )
  }
  const strip = new T.InstancedMesh(geometry, material, 2)
  strip.frustumCulled = false
  strip.receiveShadow = true
  strip.layers.set(layer)
  scene.add(strip)
  sun.layers.enable(layer)
  sun.shadow.camera.layers.enable(layer)
  for (let i = 0; i < strips; i++) {
    strip.count = i === 0 || i === strips - 1 ? 2 : 1
    centre.value = (i + .5) * stripLength
    aimSun(sun, at(centre.value), drivingSpan)
    renderer.shadowMap.needsUpdate = true
    roadShade.texture.mipmapsAutoUpdate = i === strips - 1
    renderer.setRenderTarget(roadShade, i)
    renderer.render(scene, camera)
    capture?.()
  }
  renderer.setRenderTarget(null)
  sun.shadow.camera.layers.disable(layer)
  sun.layers.disable(layer)
  scene.remove(strip)
  strip.dispose()
  material.dispose()
}

// One filtered lookup replaces the local PCF pass on the circuit and
// its reflection. Differentiate before wrapping to avoid a blurry seam.
export function roadLighting(shader: T.WebGLProgramParametersWithUniforms) {
  shader.uniforms.roadShade = { value: roadShade.texture }
  const varying = 'varying vec2 roadCoord;\n'
  shader.vertexShader = '#undef USE_SHADOWMAP\n' + varying + shader.vertexShader.replace('#include <uv_vertex>', `
    #include <uv_vertex>
    roadCoord = vec2(.5 + uv.x / ${2 * halfWidth}, uv.y / ${stripLength});
  `)
  shader.fragmentShader = '#undef USE_SHADOWMAP\nuniform highp sampler2DArray roadShade;\n' + varying +
    shader.fragmentShader.replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      float strip = min(floor(roadCoord.y), ${strips - 1}.);
      vec2 uvRoad = vec2(roadCoord.x, .5 + (roadCoord.y - strip - .5) * ${rows / height});
      // Grazing views stretch the footprint along the road. Retain the
      // smaller gaps between branches until they are several pixels deep.
      vec2 scaleRoad = .25 * vec2(1., ${rows / height});
      reflectedLight.directDiffuse *= 1. - textureGrad(roadShade, vec3(uvRoad, strip),
        dFdx(roadCoord)*scaleRoad, dFdy(roadCoord)*scaleRoad).r;
    `)
}
