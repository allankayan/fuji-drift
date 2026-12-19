import * as T from 'three'

const loader = new T.TextureLoader()
const pending: Promise<void>[] = []
function paint(name: string, repeat = 1, anisotropy = 4) {
  const url = new URL(`../assets/world/${name}.webp`, import.meta.url)
  let map!: T.Texture
  pending.push(
    new Promise<void>((resolve, reject) => {
      map = loader.load(url.href, () => resolve(), undefined, reject)
    })
  )
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.MirroredRepeatWrapping
  map.repeat.set(repeat, repeat)
  map.anisotropy = anisotropy
  return map
}

export const panorama = paint('fuji')
export const clouds = paint('clouds')
const gravel = paint('gravel', 1, 8)
const asphalt = paint('asphalt', 1, 8)
const swept = paint('swept', 1, 8)
const grooves = paint('grooves', 1, 8)
const shoulder = paint('shoulder', 1, 8)
const concrete = paint('concrete', 1, 8)
const tarmac = paint('tarmac', 1, 8)
const aggregate = paint('aggregate', 1, 8)
const churned = paint('churned', 1, 12)
const patches = paint('patches', 1, 12)
export const guardrail = new T.MeshLambertMaterial({
  map: paint('guardrail', 1, 8),
  emissive: 0x383125,
  side: T.DoubleSide,
  vertexColors: true
})
const grass = paint('grass')
const turf = paint('turf', 1, 8)
const stone = paint('stone')
const cedar = paint('cedar')
export const timber = new T.MeshLambertMaterial({ map: cedar })
export const masonry = new T.MeshLambertMaterial({ map: stone, side: T.DoubleSide, vertexColors: true })
export const tile = new T.MeshLambertMaterial({ map: paint('tile', 3) })
export const tin = new T.MeshLambertMaterial({ map: paint('tin', 2) })
export const glass = new T.MeshLambertMaterial({ map: paint('glass') })
export const bark = new T.MeshLambertMaterial({ map: paint('bark') })
export const branchArt = paint('sprays', 1, 2)
const sunflecks = paint('sunflecks')
export const forestBark = new T.MeshLambertMaterial({
  map: sunflecks,
  emissiveMap: sunflecks,
  emissive: 0xb9a893
})
export const cherryWood = new T.MeshLambertMaterial({
  map: sunflecks,
  color: 0xbcb4c6,
  emissiveMap: sunflecks,
  emissive: 0x765844
})
// Shift the painted pools of sunlight between adjacent trunks.
forestBark.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <uv_vertex>',
    `#include <uv_vertex>
    vec2 shift = fract(instanceMatrix[3].xz * vec2(.337,.671));
    vMapUv += shift;
    vEmissiveMapUv += shift;`
  )
}
export const canopy = paint('canopy', 1, 2)
export const sugi = paint('sugi', 1, 2)
export const boulder = new T.MeshLambertMaterial({ map: stone, flatShading: true })
export const flowers = paint('flowers', 1, 1)
export const sunflowers = paint('sunflowers', 1, 2)
export const sunflowerParts = paint('sunflower-parts', 1, 2)
export const vergeArt = paint('verge', 1, 2)
export const fieldArt = paint('field', 1, 2)
export const foliage = paint('foliage', 1, 1)
export const artworkReady = Promise.all(pending)

// Project the moving footprint onto the actual receiving surfaces. A separate
// flat shadow plane intersects the road when the tires straddle the verge.
const carSpace = new T.Matrix4()
const localSun = new T.Vector3()
export function projectCarShadow(car: T.Object3D, sun: T.Vector3) {
  if (!car.visible) {
    carSpace.makeTranslation(0, 10000, 0)
    return
  }
  car.updateMatrix()
  carSpace.copy(car.matrix).invert()
  localSun.copy(sun).transformDirection(carSpace)
}

function groundLighting(shader: T.WebGLProgramParametersWithUniforms) {
  shader.uniforms.carSpace = { value: carSpace }
  shader.uniforms.localSun = { value: localSun }
  const varying = 'varying vec3 carPoint;\n'
  shader.vertexShader = varying + 'uniform mat4 carSpace;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
    carPoint = (carSpace * modelMatrix * vec4(position, 1.)).xyz;`
  )
  shader.fragmentShader = varying + 'uniform vec3 localSun;\n' + shader.fragmentShader
    .replace('#include <opaque_fragment>', `
      if (abs(carPoint.y) < 1. && dot(carPoint.xz, carPoint.xz) < 20.) {
        vec2 p = abs(carPoint.xz);
        vec2 sun = localSun.xz / max(.2, localSun.y);
        vec2 body = abs(carPoint.xz + .68 * sun) - vec2(.66, 1.97);
        vec2 cabin = abs(carPoint.xz + 1.25 * sun - vec2(0., .3)) - vec2(.52, 1.);
        float outline = min(length(max(body, 0.)), length(max(cabin, 0.)));
        float contact = length(max(p - vec2(.65, 1.84), 0.));
        float tire = length((p - vec2(.74, 1.3325)) * vec2(1.3, 1.));
        float shade = max(.64 * (1. - smoothstep(.08, .36, outline)), .975 * (1. - smoothstep(.24, .79, contact)));
        shade = max(shade, 1. - smoothstep(.07, .35, tire));
        outgoingLight = mix(outgoingLight, vec3(.012, .009, .019), shade);
      }
      #include <opaque_fragment>`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // Warm shafts of sun against cool open-sky fill under the trees.
        reflectedLight.directDiffuse *= vec3(1.48,1.36,1.23);
        reflectedLight.indirectDiffuse *= vec3(.66,.77,1.45);
      `)
}

// The ribbon and height field carry the large-scale colour changes. Use
// the painted tiles for fine detail, keeping the same lighting and shadows.
function terrainMaterial(road: boolean) {
  const material = new T.MeshLambertMaterial({
    map: gravel,
    vertexColors: true,
    side: T.DoubleSide
  })
  material.customProgramCacheKey = () => (road ? 'road' : 'ground')
  material.onBeforeCompile = (shader) => {
    shader.uniforms.detail = { value: road ? asphalt : grass }
    if (!road) {
      shader.uniforms.turf = { value: turf }
      shader.vertexShader = 'varying vec3 slopeUV;\n' + shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
         slopeUV = position / 7.;`
      )
      shader.fragmentShader = 'varying vec3 slopeUV;\n' + shader.fragmentShader
    }
    shader.fragmentShader =
      'uniform sampler2D turf, detail;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          road
            ? `
        vec3 dirt = texture2D(map, vMapUv).rgb;
        vec3 tar = texture2D(detail, vMapUv * 1.65).rgb;
        float paved = 1. - smoothstep(.21, .46, vColor.r);
        vec3 grit = mix(vec3(1.), dirt * vec3(1.7,2.4,3.8), .82);
        diffuseColor.rgb *= mix(grit * vec3(1.05,1.,1.16), .38 + tar * 7., paved);
      `
            : `
        // Break up the ground pattern with a second layer at a different scale and bearing.
        vec2 st = mat2(1.48,.93,-.93,1.48)*vMapUv;
        vec3 clover = texture2D(turf, st).rgb;
        vec3 moss = texture2D(detail, vMapUv * .67).rgb;
        // Project onto the bank faces as well as the top of each terrace.
        vec3 n = abs(normalize(cross(dFdx(slopeUV),dFdy(slopeUV))));
        float bank = 1. - smoothstep(.47,.87,n.y);
        vec2 face = vec2(n.x > n.z ? slopeUV.z : slopeUV.x, slopeUV.y);
        clover = mix(clover, texture2D(turf,face*1.5).rgb, bank);
        moss = mix(moss,texture2D(detail,face*.81).rgb,bank);
        vec3 dirt = texture2D(map, vMapUv * .74).rgb;
        float lawn = smoothstep(-.05, .09, vColor.g - vColor.r);
        vec3 blade = vec3(.12,.08,.23) + moss*vec3(1.7,1.22,4.) +
          vec3(clover.r*3.1+clover.g*.23,clover.g*.91,clover.g*.34);
        diffuseColor.rgb *= mix(.29 + dirt * vec3(1.2,1.8,2.9), blade, lawn);
      `
        )
    groundLighting(shader)
  }
  return material
}
export const trackMaterial = terrainMaterial(true)
export const terrain = terrainMaterial(false)

// Circuit UVs are lateral offset and distance along the route in map units.
// Project loose stones and pavement in world space to avoid stretching at
// hairpins and keep the village pavement continuous across the lap boundary.
export const roadMaterial = new T.MeshLambertMaterial({
  map: swept,
  vertexColors: true,
  side: T.DoubleSide
})
roadMaterial.onBeforeCompile = (shader) => {
  const tiles = { shoulder, grooves, concrete, tarmac, patches, aggregate, churned }
  for (const [name, value] of Object.entries(tiles))
    shader.uniforms[name] = { value }
  const varyings = 'varying vec4 vWear; varying vec2 vGround;\n'
  shader.vertexShader = varyings + 'attribute vec4 wear;\n' + shader.vertexShader.replace(
    '#include <uv_vertex>',
    `#include <uv_vertex>
     vWear = wear;
     vGround = position.xz;`
  )
  shader.fragmentShader = varyings + 'uniform sampler2D ' + Object.keys(tiles).join(', ') + ';\n' +
    shader.fragmentShader.replace('#include <map_fragment>', `
      float x = vMapUv.x;
      float s = vMapUv.y;
      float edge = abs(x);
      float track = x - vWear.x;
      float intensity = vWear.y;
      vec3 stones = texture2D(shoulder, vGround / 3.25, -.45).rgb;
      float patchiness = texture2D(concrete, vGround / 12.).r - .47;

      // Broad sweeps and finer overlapping ruts take different paths through the bend.
      vec2 path = vec2(.5 + track * .089, s * .035 + .075 * sin(s * .066));
      vec3 sand = texture2D(map, path).rgb * vec3(.96, 1.16, 1.16);
      vec3 ruts = texture2D(grooves, vec2(track / 5.3, s / 7.7)).rgb * vec3(.91, 1.28, 1.55);
      float wheels = abs(track) - 1.08 - .17 * sin(.14 * s + x);
      float cuts = 1. - smoothstep(.08, .57, abs(wheels) + patchiness * .46);
      float sweptWidth = 1. - smoothstep(2.2, 4.9, abs(track));
      float scuff = abs(abs(x + .4 * vWear.x + .33 * sin(.114 * s)) - 1.74);
      float slide = 1. - smoothstep(.04, .39, scuff + .4 * patchiness);
      vec3 dirt = mix(sand, ruts, (.1 + intensity * (.25 + .64 * cuts)) * sweptWidth);
      float furrow = abs(abs(wheels) - .16 + .026 * sin(.58 * s + x));
      float trace = 1. - smoothstep(.013, .085, furrow + .11 * patchiness);

      // Interrupt the packed earth with coarser patches. Swept paths clear first.
      vec2 gritUV = mat2(.85,.53,-.53,.85) * vGround / vec2(5.1, 1.7);
      vec3 scatter = texture2D(aggregate, gritUV).rgb * vec3(1.16, 1.26, 1.31);
      float rough = smoothstep(.03, .68, .47 * cos(.095 * s + x * .38) + .29 * sin(.27 * s) - patchiness);
      float flecks = 1. - smoothstep(.16, .43, scatter.r);
      vec2 rutUV = vec2(track / 4.45 + .036 * sin(s * .32 + x), s / 6.85 + .08 * sin(x * 1.5));
      vec3 churn = texture2D(churned, rutUV, -.5).rgb * vec3(1.33, 1.69, 2.04);
      dirt = mix(dirt, churn, .62 + .18 * cuts + .14 * intensity);
      dirt = mix(dirt, scatter, max(flecks, .23 + .60 * rough * (1. - .72 * cuts)));
      dirt *= 1. + .42 * patchiness - (.21 * cuts + .16 * slide + .19 * trace) * intensity;

      // Loose stone fans narrow on the inside of a corner and spill out at the exit.
      float spill = edge - .43 * sign(x) * vWear.x + 1.7 * patchiness + .34 * sin(.42 * s + x);
      float bank = smoothstep(3.45, 6.05, spill + .78 * rough);
      vec3 chips = stones * vec3(1.22, 1.46, 1.60);
      // Retain individual light and dark facets through the blended materials.
      float grit = smoothstep(.17, .36, abs(stones.r - .50));
      dirt = mix(dirt, chips, mix(.13 + grit * (.59 + .23 * rough), .91, bank));
      dirt = max(vec3(.045), dirt * 1.26 - vec3(.19, .13, .079));
      dirt *= 1. - .31 * smoothstep(5.58, 6.55, edge);

      // Weathered slabs with transverse expansion joints on the high bridge.
      vec2 slabUV = mat2(.19,.084,-.084,.19) * vGround;
      vec3 deck = texture2D(concrete, slabUV).rgb * vec3(.61,.65,.59);
      deck += vec3(.35,.34,.293) * (1. + patchiness * .56);
      float seam = abs(fract((s + 1.) / 7. + .5) - .5) * 7.;
      float aa = max(.01, fwidth(s));
      deck *= 1. - .48 * (1. - smoothstep(.014, .014 + aa, seam)) * (.04 / (.04 + aa));
      deck = mix(deck, chips, .46 * smoothstep(4.5, 6., edge + .7 * patchiness));

      // Let the same worn aggregate chip the paint and show through the tar.
      vec2 paving = mat2(.85, .53, -.53, .85) * vGround;
      vec3 tar = texture2D(patches, (paving + .29 * sin(paving.yx * 1.25)) / vec2(10.2, 6.8)).rgb;
      vec3 fine = texture2D(tarmac, vGround / 3.1).rgb;
      vec3 paved = tar * vec3(.61,.73,.85) * (.59 + 3.1 * fine.r);
      float abrasion = tar.r + fine.r + .68 * patchiness + .065 * sin(paving.x * 1.1 + x);
      float stripe = min(edge, abs(edge - 5.));
      float pixel = max(.002, fwidth(x));
      float paint = 1. - smoothstep(.085 - .5 * pixel, .1 + .5 * pixel, stripe + .048 * patchiness);
      vec3 enamel = edge < 2. ? vec3(.95,.50,.105) : vec3(.96,.91,.78);
      paved = mix(paved, enamel, paint * smoothstep(.19, .48, abrasion) * .74);
      float erosion = edge + 1.31 * patchiness + .19 * sin(.93 * paving.x + x);
      paved = mix(paved, chips, .84 * smoothstep(5.16, 6.19, erosion));

      float joint = .45 * patchiness + .34 * (stones.r - .50);
      diffuseColor.rgb *= mix(dirt, deck, smoothstep(.35, .65, vWear.w + joint));
      diffuseColor.rgb = mix(diffuseColor.rgb, paved, smoothstep(.32, .68, vWear.z + joint));
    `)
  groundLighting(shader)
}
