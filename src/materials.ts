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
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
        // Warm shafts of sun against cool open-sky fill under the trees.
        reflectedLight.directDiffuse *= vec3(1.48,1.36,1.23);
        reflectedLight.indirectDiffuse *= vec3(.66,.77,1.45);
      `
        )
  }
  return material
}
export const trackMaterial = terrainMaterial(true)
export const terrain = terrainMaterial(false)
