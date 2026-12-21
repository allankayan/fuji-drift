import * as T from 'three'
import { mountainDetail, mountainLight, shoreHomes } from './materials.ts'
import { goldenHour, skylight } from './daylight.ts'
import { farShore } from './farShore.ts'
import { cullByBox } from './visibility.ts'

const reflection = new T.WebGLCubeRenderTarget(192, {
  colorSpace: T.SRGBColorSpace,
  generateMipmaps: true,
  minFilter: T.LinearMipmapLinearFilter
})
export const reflectedRange = { value: reflection.texture }

// The static sun's incidence, cast shadows and sky visibility come from
// the full-resolution height field, independently of mesh simplification.
const vertexShader = `
  varying vec3 point;
  #ifdef USE_COLOR
    varying vec3 tint;
  #endif
  #ifdef SHORE_HOMES
    varying vec2 houseUV;
  #endif
  void main() {
    point = position;
    #ifdef SHORE_HOMES
      houseUV=uv;
    #endif
    #ifdef USE_COLOR
      tint=color;
    #endif
    gl_Position = projectionMatrix * viewMatrix * vec4(point,1.);
  }`
const fragmentShader = `
  uniform sampler2D ridgeRelief, detail;
  uniform vec4 skylight;
  uniform float goldenHour;
  varying vec3 point;

  #ifdef USE_COLOR
    varying vec3 tint;
  #endif
  #ifdef SHORE_HOMES
    uniform sampler2D homes;
    varying vec2 houseUV;
  #endif
  // Integrate an exponential density profile along the eye ray. The
  // denser aerosol layer stays in the valleys below the snowline.
  float columnDensity(float y, float scale) {
    float x = y/scale;
    return exp(-cameraPosition.y/scale)*(abs(x)<.001 ? 1.-.5*x : (1.-exp(-x))/x);
  }
  vec3 scatter(vec3 surface,vec3 ray) {
    float distanceToEye = length(ray);
    float mu = dot(ray/distanceToEye,skylight.xyz);
    float molecular = distanceToEye*columnDensity(ray.y,2600.);
    float aerosol = distanceToEye*columnDensity(ray.y,330.)*(1.+.42*skylight.w);
    vec3 tau = molecular*vec3(.000049,.000102,.000184)+aerosol*.000077;
    vec3 transmission = exp(-tau);
    float phase = .076/pow(max(.08,1.52-1.44*mu),1.5);
    vec3 air = vec3(.19,.317,.543)*(.86+.14*mu*mu);
    air *= mix(vec3(.74,.67,.54),vec3(1.),smoothstep(1400.,6200.,distanceToEye));
    vec3 warm = mix(vec3(1.,.88,.75),vec3(1.,.63,.32),goldenHour);
    air += warm*(.128*phase+.035*max(0.,mu));
    return mix(air,surface,transmission);
  }

  void main() {
    vec2 uv = (point.xz+vec2(7556.,6788.))/16384.;
    uv.y = 1.-uv.y;
    vec3 field = texture2D(ridgeRelief,uv,-.55).rgb;
    #ifdef USE_COLOR
    vec3 surface = tint*(.51+1.83*field.r);
    #ifdef SHORE_HOMES
      // At driving distance a dwelling covers only a few pixels. Bound
      // the filter to its own cell, including the coarsest sampled mip.
      vec2 cell = vec2(3.,4.);
      vec2 size = vec2(textureSize(homes,0));
      vec2 texels = houseUV*size;
      float lod = clamp(log2(max(length(dFdx(texels)),length(dFdy(texels))))-.45,0.,3.);
      vec2 margin = .5*exp2(ceil(lod))*cell/size;
      vec2 local = houseUV*cell;
      vec2 coord = (floor(local)+clamp(fract(local),margin,1.-margin))/cell;
      vec4 home = textureLod(homes,coord,lod);
      if (home.a < .4) discard;
      surface *= home.rgb*1.35;
    #endif
    #else
    // Project the crown texture obliquely to retain texture density
    // on steep faces and use a separate scale for forest compartments.
    vec2 stand = vec2(point.x+.26*point.z,point.z*.17+point.y);
    // Keep detail along the east and west slopes as well.
    vec2 side = vec2(point.z-.32*point.x,point.x*.24+point.y);
    vec3 wood = texture2D(detail,stand/846.,-.83).rgb;
    vec3 region = texture2D(detail,point.xz/2390.).rgb;
    vec3 rock = texture2D(detail,side/844.,-.76).rgb;
    float sun = field.r;
    float ao = field.g;
    float altitude = point.y;
    float species = smoothstep(.29,.83,region.g+.44*(wood.g-.5)+.22*(ao-.65));
    vec3 leaf = mix(vec3(.018,.04,.031),vec3(.085,.108,.031),species);
    float crown = clamp(.76+1.45*(wood.r-.46)+.94*(rock.r-.46),.22,1.9);
    vec3 diffuse = vec3(.32,.43,.63)*(.3+.81*ao);
    vec3 direct = mix(vec3(1.,.87,.64),vec3(1.,.63,.34),goldenHour);
    vec3 forest = leaf*crown*(diffuse+direct*sun*2.37);
    vec3 basalt = vec3(.053,.056,.075)*(.28+rock.b+.47*wood.g)*(diffuse+direct*sun*2.);
    float bare = smoothstep(375.,505.,altitude+90.*(region.g-.5)+55.*(wood.b-.5));
    vec3 surface = mix(forest,basalt,bare);

    // Snow accumulates in protected radial channels. Exposed ridgelines
    // break through, even at the rim of the crater.
    vec2 radial = point.xz-vec2(600.,8107.);
    float azimuth = atan(radial.x,-radial.y);
    float sweep = azimuth*4.4+.034*wood.b+.066*region.g;
    vec3 drift = texture2D(detail,vec2(sweep,altitude/2650.),-.89).rgb;
    float gully = texture2D(detail,vec2(azimuth*10.8+.021*drift.g,altitude/1430.),-.75).g;
    float channel = .38*(field.b-.5)+.98*(drift.g-.5)+.68*(gully-.5)+.16*(rock.b-.5);
    float snow = smoothstep(-.07,.08,channel+(altitude-838.)*.00146);
    vec3 ice = vec3(.67,.79,.97)*(.4+.56*ao+.41*channel)+direct*sun*1.53;
    surface = mix(surface,ice,snow);
    #endif
    gl_FragColor=vec4(scatter(surface,point-cameraPosition),1.);
    #include <colorspace_fragment>
  }`

// Each half of the index buffer has 4 x 4 independently culled sectors.
// Positions use whole map units in X/Z and eighths of a unit vertically.
export async function mountains(scene: T.Scene) {
  const response = await fetch(new URL('../assets/world/massif.bin', import.meta.url))
  if (!response.ok) throw Error('Could not load mountain elevation mesh')
  const data = await response.arrayBuffer()
  const [count, ...sizes] = new Uint32Array(data, 0, 33)
  const packed = new Int16Array(data, 132, count * 3)
  const positions = new T.Float32BufferAttribute(packed, 3)
  for (let i = 0; i < count; i++) positions.setY(i, positions.getY(i) / 8)
  const indices = new T.BufferAttribute(new Uint16Array(data, 132 + count * 6), 1)
  const material = new T.ShaderMaterial({
    uniforms: { skylight, goldenHour, ridgeRelief: { value: mountainLight }, detail: { value: mountainDetail } },
    vertexShader,
    fragmentShader
  })
  const reflected = new T.Scene()
  let offset = 0
  for (const [i, length] of sizes.entries()) {
    if (!length) continue
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', positions)
    geometry.setIndex(indices)
    geometry.setDrawRange(offset, length)
    const bounds = new T.Box3()
    const p = new T.Vector3()
    for (let k = offset; k < offset + length; k++)
      bounds.expandByPoint(p.fromBufferAttribute(positions, indices.getX(k)))
    offset += length
    geometry.boundingBox = bounds
    geometry.boundingSphere = bounds.getBoundingSphere(new T.Sphere())
    const mesh = new T.Mesh(geometry, material)
    mesh.renderOrder = 4
    cullByBox(mesh, bounds)
    const target = i < 16 ? scene : reflected
    target.add(mesh)
  }

  const shoreMaterial = new T.ShaderMaterial({
    uniforms: material.uniforms,
    vertexShader,
    fragmentShader,
    vertexColors: true,
    side: T.DoubleSide
  })
  const homeMaterial = new T.ShaderMaterial({
    uniforms: { ...material.uniforms, homes: { value: shoreHomes } },
    vertexShader,
    fragmentShader,
    vertexColors: true,
    defines: { SHORE_HOMES: 1 }
  })
  const mainCount = sizes.slice(0, 16).reduce((a, b) => a + b)
  scene.add(farShore(positions, indices, mainCount, shoreMaterial, homeMaterial))

  // The car's short-range probe can't reach the mountains. Share this
  // small transparent terrain pass with the lake, moving only after the
  // eye has travelled about one texel at the distance of the far bank.
  const camera = new T.CubeCamera(5, 15000, reflection)
  const last = new T.Vector3(Infinity, 0, 0)
  return (renderer: T.WebGLRenderer, eye: T.Vector3) => {
    if ((last.x - eye.x) ** 2 + (last.z - eye.z) ** 2 < 24 * 24) return
    last.copy(eye)
    camera.position.set(eye.x, 0, eye.z)
    const alpha = renderer.getClearAlpha()
    renderer.setClearAlpha(0)
    camera.update(renderer, reflected)
    renderer.setClearAlpha(alpha)
  }
}
