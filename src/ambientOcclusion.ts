import * as T from 'three'

// Receivers are the unbroken height field and circuit. Solid objects add
// their profiles to the horizon. Foliage already has a canopy shade field.
const ground = new WeakSet<T.Mesh>()
const solids = new WeakSet<T.Mesh>()
export function ambientReceiver(mesh: T.Mesh) { ground.add(mesh) }
export function ambientCaster(mesh: T.Mesh) { solids.add(mesh) }

const ambient = { value: null as T.Texture | null }
const width = 1920, height = 1200
const top = 384, range = 512
const directions = 16
const radii = [1, 2, 3, 5, 8, 14, 24, 44, 80]

// Snap taps to the actual centres of the height texels. The signed
// slope test uses the same offsets, keeping an inclined plane open.
export function horizonSamples(scale: number) {
  const taps = []
  for (let i = 0; i < directions; i++) {
    const angle = (i + .5) * 2 * Math.PI / directions
    for (const r of radii) {
      const x = Math.round(r * Math.cos(angle)), z = Math.round(r * Math.sin(angle))
      const distance = Math.hypot(x, z) / scale
      taps.push(new T.Vector4(x, -z, 1 / (x * x + z * z), 1 / (1 + distance * distance / 225)))
    }
  }
  return taps
}

export function bakeAmbient(renderer: T.WebGLRenderer, source: T.Scene, road: T.Mesh) {
  const scale = renderer.capabilities.maxTextureSize >= 2 * width ? 2 : 1
  const w = width * scale, h = height * scale
  const camera = new T.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0, range)
  camera.position.set(width / 2 - 240, top, height / 2 - 240)
  camera.rotation.x = -Math.PI / 2
  const scene = new T.Scene()
  const receivers: T.Mesh[] = [], casters: T.Mesh[] = []
  source.traverse(node => {
    if (!(node instanceof T.Mesh)) return
    if (ground.has(node)) receivers.push(node)
    if (solids.has(node)) casters.push(node)
  })
  // Borrow the world-space meshes for the two passes, preserving the
  // parents and live visibility of every render layer.
  const heights = new T.WebGLRenderTarget(w, h, {
    format: T.RedFormat, depthTexture: new T.DepthTexture(w, h, T.UnsignedShortType)
  })
  const depth = new T.MeshBasicMaterial({ side: T.DoubleSide, colorWrite: false })
  scene.children = receivers.concat(casters)
  scene.overrideMaterial = depth
  renderer.setRenderTarget(heights)
  renderer.render(scene, camera)

  // Integrate the cosine-weighted fraction of the sky obscured in each
  // azimuth. Keep the highest obstruction in each direction and diminish
  // distant contributions. The road receives at its own elevation, so
  // cliffs beneath a bridge cannot darken the deck.
  const horizon = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      heights: { value: heights.depthTexture },
      taps: { value: horizonSamples(scale) }
    },
    vertexShader: `
      varying float level;
      varying vec3 up;
      void main() {
        level = position.y;
        up = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform highp sampler2D heights;
      uniform vec4 taps[${directions * radii.length}];
      varying float level;
      varying vec3 up;
      void main() {
        vec3 n = normalize(up);
        if (n.y < 0.) n = -n;
        ivec2 at = ivec2(gl_FragCoord.xy);
        float sum = 0.;
        for (int i = 0; i < ${directions}; ++i) {
          float peak = 0.;
          for (int j = 0; j < ${radii.length}; ++j) {
            vec4 tap = taps[i * ${radii.length} + j];
            ivec2 p = at + ivec2(tap.xy);
            if (any(lessThan(p,ivec2(0))) || any(greaterThanEqual(p,textureSize(heights,0)))) continue;
            float y = ${top}. - ${range}. * texelFetch(heights,p,0).r;
            vec3 ray = vec3(tap.x, (y - level - .045) * ${scale}., -tap.y);
            float rise = max(0., dot(ray, n));
            peak = max(peak, tap.w * rise * rise * tap.z / (1. + ray.y * ray.y * tap.z));
          }
          sum += peak;
        }
        gl_FragColor = vec4(sum / ${directions}., 0., 0., 1.);
      }`
  })
  const target = new T.WebGLRenderTarget(w, h, {
    format: T.RedFormat, depthBuffer: false, generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter
  })
  // Tiles meet edge to edge. Paint the circuit last so we can retain
  // just one R8 attachment without a persistent depth buffer.
  const strip = new T.Mesh(road.geometry, horizon)
  strip.renderOrder = 1
  scene.children = [...receivers, strip]
  scene.overrideMaterial = horizon
  renderer.setRenderTarget(target)
  renderer.render(scene, camera)
  renderer.setRenderTarget(null)
  ambient.value = target.texture
  depth.dispose()
  horizon.dispose()
  heights.dispose()
}

export function groundAmbient(shader: T.WebGLProgramParametersWithUniforms) {
  shader.uniforms.groundAO = ambient
  const varying = 'varying vec2 ambientUV;\n'
  shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    ambientUV = vec2(transformed.x + 240., 960. - transformed.z) / vec2(${width}., ${height}.);
  `)
  shader.fragmentShader = varying + 'uniform sampler2D groundAO;\n' +
    shader.fragmentShader.replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      float skyLoss = texture2D(groundAO, ambientUV).r;
      vec2 edgeAO = min(ambientUV, 1. - ambientUV);
      reflectedLight.indirectDiffuse *= 1. - .76 * skyLoss * smoothstep(0., .012, min(edgeAO.x, edgeAO.y));
    `)
}
