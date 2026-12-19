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
const stone = paint('stone')
const cedar = paint('cedar')
export const timber = new T.MeshLambertMaterial({ map: cedar })
export const masonry = new T.MeshLambertMaterial({ map: stone, side: T.DoubleSide, vertexColors: true })
export const tile = new T.MeshLambertMaterial({ map: paint('tile', 3) })
export const tin = new T.MeshLambertMaterial({ map: paint('tin', 2) })
export const glass = new T.MeshLambertMaterial({ map: paint('glass') })
export const bark = new T.MeshLambertMaterial({ map: cedar })
export const boulder = new T.MeshLambertMaterial({ map: stone, flatShading: true })
export const flowers = paint('flowers', 1, 1)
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
    shader.fragmentShader =
      'uniform sampler2D detail;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        road
          ? `
        vec3 dirt = texture2D(map, vMapUv).rgb;
        vec3 tar = texture2D(detail, vMapUv * 1.65).rgb;
        float paved = 1. - smoothstep(.21, .46, vColor.r);
        vec3 grit = mix(vec3(1.), dirt * vec3(1.7,2.4,3.8), .82);
        diffuseColor.rgb *= mix(grit, .38 + tar * 7., paved);
      `
          : `
        vec3 turf = texture2D(detail, vMapUv).rgb;
        vec3 dirt = texture2D(map, vMapUv * .74).rgb;
        float lawn = smoothstep(-.05, .09, vColor.g - vColor.r);
        vec3 blade = .32 + turf * vec3(4.,2.15,5.5);
        diffuseColor.rgb *= mix(.29 + dirt * vec3(1.2,1.8,2.9), blade, lawn);
      `
      )
  }
  return material
}
export const trackMaterial = terrainMaterial(true)
export const terrain = terrainMaterial(false)
