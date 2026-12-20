import { facade, siding, surroundings } from './architecture.ts'
import { erosion } from './erosion.ts'
import { canopyShade, localShadows, shadeGLSL } from './light.ts'
import {yardMap,surveyUV} from './homesteads.ts'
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

function normalTile(name: string) {
  const map = paint(name + '-normal', 1, 4)
  map.colorSpace = T.NoColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

export const panorama = paint('summit')
export const clouds = paint('foothills')
export const eastRidge = paint('kaido')
const gravel = paint('alluvial', 1, 12)
const wheelPaths = paint('wash', 1, 8)
const clay = paint('clay', 1, 8)
const clayNormal = normalTile('clay')
clayNormal.wrapS = clayNormal.wrapT = T.MirroredRepeatWrapping
const relief = normalTile('wash')
relief.wrapS = relief.wrapT = T.MirroredRepeatWrapping
export const bed = erosion()
export const reeds = paint('orchard', 1, 2)
const asphalt = paint('slate', 1, 8)
const asphaltNormal = normalTile('slate')
const shoulder = paint('shingle', 1, 8)
const concrete = paint('concrete', 1, 8)
const patches = paint('patches', 1, 8)
const humus = paint('duff', 1, 4)
gravel.wrapS = gravel.wrapT = asphalt.wrapS = asphalt.wrapT = T.RepeatWrapping
export const guardrail = new T.MeshLambertMaterial({
  map: paint('guardrail', 1, 8),
  emissive: 0x26221b,
  side: T.DoubleSide,
  vertexColors: true
})
const grass = paint('hay')
const stone = paint('basalt')
stone.wrapS = stone.wrapT = T.RepeatWrapping
const cedar = paint('cladding')
function exterior(map: T.Texture, name: string) {
  const normal = normalTile(name)
  normal.wrapS = normal.wrapT = T.MirroredRepeatWrapping
  if (name === 'kawara') {
    // Mirroring the pitch would alternate uphill and downhill overlaps.
    map.wrapS = map.wrapT = normal.wrapS = normal.wrapT = T.RepeatWrapping
    return siding(map, normal, true, bed)
  }
  return siding(map, normal, name === 'tin')
}
export const timber = exterior(cedar, 'cladding')
export const masonry = new T.MeshLambertMaterial({
  map: stone,
  normalMap: normalTile('basalt'),
  side: T.DoubleSide,
  vertexColors: true
})
export const plaster = exterior(paint('shikkui'), 'shikkui')
export const sashes = facade(paint('sashes', 1, 8), 'sashes')
export const workshop = facade(paint('workshop', 1, 8), 'workshop')
export const noren = facade(paint('noren', 1, 8), 'noren')
export const tile = exterior(paint('kawara',1,8), 'kawara')
export const tin = exterior(paint('tin'), 'tin')
export const glass = facade(paint('engawa', 1, 8), 'house')
export const entry = facade(paint('machiya', 1, 8), 'entry')
export const store = facade(paint('shouten', 1, 8), 'shop')
export const bark = new T.MeshLambertMaterial({ map: paint('sugiBark') })
bark.map!.wrapS = bark.map!.wrapT = T.RepeatWrapping
export const pearArt = paint('nashi', 1, 2)
export const vegetables = paint('hatake', 1, 4)
export const harbour = paint('harbour', 1, 8)
export const branchArt = paint('twigs', 1, 2)
export const forestBark = new T.MeshLambertMaterial({
  map: bark.map,
  normalMap: normalTile('sugiBark')
})
export const cherryWood = new T.MeshLambertMaterial({ map: bark.map, color: 0xcac5c0 })
// Sample a different vertical strip per tree, keeping the base in shade.
forestBark.onBeforeCompile = shader => {
  shader.uniforms.moss = { value: humus }
  shader.vertexShader =
    'varying float rootShade;\n' +
    shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
     vec2 shift = fract(instanceMatrix[3].xz * vec2(.337,.671));
     vMapUv += shift;
     vNormalMapUv += shift;
     rootShade = smoothstep(-.02,.36,position.y);`
    )
  shader.fragmentShader =
    'uniform sampler2D moss; varying float rootShade;\n' +
    shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
     vec3 mossy = texture2D(moss,vMapUv*vec2(1.2,1.8)).rgb;
     float lichens = smoothstep(.13,.21,mossy.g + .12*(1.-rootShade));
     diffuseColor.rgb = mix(diffuseColor.rgb,mossy,lichens*(1.-.89*rootShade));
     diffuseColor.rgb *= mix(vec3(.59,.71,.46),vec3(1.24,1.21,1.14),rootShade);`
    )
}
// One shared sheet supplies end grain, woven tarp, kerbs and shingle.
export const margins = paint('margins', 1, 6)
export const kohan = paint('kohan', 1, 8)
export const bridgeFinish = new T.MeshPhongMaterial({
  map: kohan, normalMap: normalTile('kohan'), normalScale: new T.Vector2(.53,.53),
  specular: 0x32322f, shininess: 12, vertexColors: true, side: T.DoubleSide
})
export const hardware = new T.MeshPhongMaterial({
  map: paint('hardware', 1, 8),
  normalMap: normalTile('hardware'),
  normalScale: new T.Vector2(.7,.7),
  specular: 0x383531, shininess: 21
})
export const millAtlas = paint('sawmill', 1, 8)
export const millNormal = normalTile('sawmill')
export const boards = new T.MeshLambertMaterial({ map: millAtlas })
boards.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
    #include <uv_vertex>
    vec2 shift = fract(instanceMatrix[3].xy*vec2(.35,.91));
    vMapUv = .016 + shift*vec2(.09,.31) + uv*vec2(.37,.15);`)
}
// Sawn ends stay circular at either end of the instanced timber stacks.
export const logs = new T.MeshLambertMaterial({ map: millAtlas, normalMap: millNormal })
logs.onBeforeCompile = shader => {
  shader.uniforms.ends = { value: margins }
  shader.vertexShader =
    'varying vec3 cut;\n' +
    shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
    #include <uv_vertex>
    float turn = dot(instanceMatrix[3].xz,vec2(4.09,13.07));
    float c=cos(turn), s=sin(turn);
    cut=vec3(mat2(c,s,-s,c)*position.xz,abs(normal.y));
    vMapUv.y*=3.7;
    vMapUv+=fract(instanceMatrix[3].yz*.981);`
    )
  shader.fragmentShader =
    'varying vec3 cut; uniform sampler2D ends;\n' +
    shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
    vec2 grainUV = mod(vMapUv,2.)-1.;
    vec2 sideUV = vec2(.012,.512)+.476*(1.-abs(grainUV));
    vec3 surface = texture2D(map, sideUV,-.48).rgb*1.25;
    if (cut.z>.5) {
      float r=length(cut.xy);
      vec3 grain=texture2D(ends,vec2(.25,.75)+.48*cut.xy,-.74).rgb;
      // Radial drying splits thin out towards the heartwood.
      float split = min(abs(cut.x+.13*cut.y),abs(cut.y-.51*cut.x));
      float check = smoothstep(.16,.42,r)*(1.-smoothstep(.0,.014,split));
      grain *= (1.-.75*check)*(1.-.34*smoothstep(.35,.47,r));
      surface=mix(surface,grain*vec3(.95,1.27,1.38),1.-smoothstep(.44,.48,r));
    }
    diffuseColor.rgb*=surface;`
    ).replace('#include <normal_fragment_maps>', `
      vec3 ridges = texture2D(normalMap,sideUV).xyz*2.-1.;
      ridges.xy *= -.7*sign(grainUV);
      if (cut.z<.5) normal = normalize(tbn*ridges);`)
}
export const canopy = paint('grove', 1, 2)
export const sugi = paint('cryptomeria', 1, 2)
export const canvasCloth = new T.MeshLambertMaterial({
  map: paint('awning', 1, 8), vertexColors: true, side: T.DoubleSide
})
export const notices = new T.MeshLambertMaterial({ map: paint('keiji', 1, 8) })
export const shrubs = paint('tsutsuji', 1, 4)
export const fieldstone = new T.MeshPhongMaterial({
  map: paint('ishigaki', 1, 8),
  normalMap: normalTile('ishigaki'),
  normalScale: new T.Vector2(0.85, 0.85),
  specular: 0x191917,
  shininess: 7
})
const fields=paint('satoyama',1,4)
export const film=paint('noubi')
export const soil = new T.MeshLambertMaterial({ map: fields, vertexColors: true, side: T.DoubleSide })
// Distant planting comes from the same seven rows as the modelled beds.
// As the individual plants fade, the vegetables in the atlas take over.
soil.onBeforeCompile=shader=>{
  const coverage='varying float cover;\n'
  shader.vertexShader=coverage+'attribute float planted;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\ncover=planted;')
  shader.fragmentShader=coverage+shader.fragmentShader.replace('#include <map_fragment>',`
    vec2 cell = (.008+.484*abs(fract(.5*vMapUv)*2.-1.));
    vec3 earth=texture2D(map,cell).rgb;
    float aerial=cover*smoothstep(51.,89.,length(vViewPosition));
    vec3 greens=texture2D(map,cell+vec2(.5,0.)).rgb;
    diffuseColor.rgb *= mix(earth*vec3(1.63,2.1,2.47),greens*vec3(2.4,3.8,5.1),aerial);
  `)
}
export const boulder = new T.MeshLambertMaterial({ map: stone, flatShading: true })
export const flowers = paint('understory', 1, 1)
export const sunflowers = paint('suns', 1, 2)
export const sunflowerParts = paint('helianthus', 1, 2)
export const vergeArt = paint('tufts', 1, 2)
export const fieldArt = paint('pasture', 1, 2)
export const fines = paint('fines', 1, 1)
export const weathered = new T.MeshLambertMaterial({ map: paint('stain'), flatShading: true })
// The same film of road dust and weathering crosses concrete
// bridge posts and poles. Project in metres so narrow beams keep their grain.
weathered.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <uv_vertex>',
    `
    #include <uv_vertex>
    vec3 scale = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    vec3 p = position * scale;
    vMapUv = (abs(normal.y)>.5 ? p.xz : (abs(normal.x)>.5 ? p.zy : p.xy))*.45 + instanceMatrix[3].xz;
  `
  )
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <map_fragment>',
    `
    #include <map_fragment>
    diffuseColor.rgb *= vec3(2.15,2.22,2.35);
  `
  )
}
// Painted sheet steel shares the stain map with the posts. Leave the
// upper panels smooth and accumulate road grit at the bottom seam.
export const enamelPaint = new T.MeshPhongMaterial({
  map: weathered.map,
  specular: 0x42413e,
  shininess: 21
})
enamelPaint.onBeforeCompile = shader => {
  shader.vertexShader = 'varying float panelHeight;\n' + shader.vertexShader.replace(
    '#include <uv_vertex>',
    `
      #include <uv_vertex>
      panelHeight = uv.y;
      vMapUv = uv * .64 + fract(instanceMatrix[3].xz);
    `
  )
  shader.fragmentShader = 'varying float panelHeight;\n' + shader.fragmentShader.replace(
    '#include <map_fragment>',
    `
      vec3 stain = texture2D(map, vMapUv).rgb * vec3(2.15,2.22,2.35);
      float rim = 1. - smoothstep(.015,.16,panelHeight);
      float dirt = .11 + rim * .57 + .27*(1.-smoothstep(.2,.52,stain.r));
      diffuseColor.rgb *= mix(vec3(1.),stain,dirt)*(1.-.24*rim);
    `
  )
}
export const shrineAtlas = paint('shrine', 1, 8)
export const shrineRelief = normalTile('shrine')
export const artworkReady = Promise.all(pending)

// Project the moving footprint onto the actual receiving surfaces. A separate
// flat shadow plane intersects the road when the tires straddle the verge.
const carSpace = new T.Matrix4()
const silhouette = new T.WebGLRenderTarget(192, 192, { depthBuffer: false })
const shadowProjection = new T.Matrix4()

// The landscape shadow map only updates every few dozen metres. Project a
// separate small mask from the actual car, reusing its wheel and body meshes.
export function carShadow(car: T.Object3D, sun: T.Vector3) {
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-3.4, 3.4, 3.4, -3.4, 0.1, 18)
  const white = new T.MeshBasicMaterial({ depthTest: false, side: T.DoubleSide })
  const offset = sun.clone().normalize().multiplyScalar(9)
  const direction = new T.Vector3()
  const lastDirection = new T.Vector3()
  const chassis = car.getObjectByName('Chassis')!
  const lastTilt = new T.Quaternion()
  let lastHeight = 0
  car.traverseVisible(part => {
    if (!(part instanceof T.Mesh && part.userData.silhouette)) return
    const copy = new T.Mesh(part.geometry, white)
    copy.matrixAutoUpdate = false
    copy.matrix = part.matrixWorld
    scene.add(copy)
  })
  return (renderer: T.WebGLRenderer) => {
    if (!car.visible) {
      carSpace.makeTranslation(10000, 10000, 10000)
      return
    }
    car.updateMatrixWorld()
    carSpace.copy(car.matrixWorld).invert()
    // The projected UVs are in car space. Translation moves the cached
    // mask exactly. Redraw it when sun or suspension motion can shift an
    // edge by roughly half a texel (6.8 world units across 192 texels).
    direction.copy(offset).transformDirection(carSpace)
    if (direction.distanceToSquared(lastDirection) < 0.006 ** 2 &&
        chassis.quaternion.angleTo(lastTilt) < 0.006 &&
        Math.abs(chassis.position.y - lastHeight) < 0.01) return
    lastDirection.copy(direction)
    lastTilt.copy(chassis.quaternion)
    lastHeight = chassis.position.y
    camera.position.copy(car.position).add(offset)
    camera.lookAt(car.position)
    renderer.setRenderTarget(silhouette)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    shadowProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(car.matrixWorld)
  }
}

function groundLighting(shader: T.WebGLProgramParametersWithUniforms) {
  shader.uniforms.carSpace = { value: carSpace }
  shader.uniforms.silhouette = { value: silhouette.texture }
  shader.uniforms.shadowProjection = { value: shadowProjection }
  const varying = 'varying vec3 carPoint;\n'
  shader.vertexShader =
    varying +
    'uniform mat4 carSpace;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
    carPoint = (carSpace * modelMatrix * vec4(position, 1.)).xyz;`
    )
  shader.fragmentShader =
    varying +
    'uniform mat4 carSpace; uniform sampler2D silhouette; uniform mat4 shadowProjection;\n' +
    shader.fragmentShader
      .replace(
        '#include <opaque_fragment>',
        `
      if (abs(carPoint.y) < 1. && dot(carPoint.xz, carPoint.xz) < 20.) {
        vec2 p = abs(carPoint.xz);
        float contact = length(max(p - vec2(.69,1.98),0.));
        float tire = length((p - vec2(.74, 1.3325)) * vec2(1.3, 1.));
        float occlusion = max(1.-smoothstep(.0,.45,tire),1.-smoothstep(.035,.69,contact));
        outgoingLight = mix(outgoingLight,vec3(.003,.002,.003),occlusion);
      }
      #include <opaque_fragment>`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
      if (abs(carPoint.y) < 1. && dot(carPoint.xz, carPoint.xz) < 20.) {
        vec2 uv = .5 + .5*(shadowProjection*vec4(carPoint,1.)).xy;
        vec2 dx = vec2(.0036,0.);
        float shade = .25*(texture2D(silhouette,uv+dx).r+texture2D(silhouette,uv-dx).r+
                            texture2D(silhouette,uv+dx.yx).r+texture2D(silhouette,uv-dx.yx).r);
        reflectedLight.directDiffuse *= 1. - shade;
      }
        // Warm shafts of sun against cool open-sky fill under the trees.
        reflectedLight.directDiffuse *= vec3(1.09,1.06,1.04);
        reflectedLight.indirectDiffuse *= vec3(.98,1.,1.02);
      `
      )
}

// The shoulder and the terrain share a single wet shingle texture. Use a
// mirrored tile inside its atlas quadrant so the tyre tracks fade into it.
const shoreGLSL = `
  uniform sampler2D beach;
  vec3 shoreline(vec3 base, vec3 point, float shade, float noiseValue) {
    vec2 uv = mat2(.87,-.5,.5,.87)*point.xz*.336;
    vec2 cell = abs(fract(uv)*2.-1.);
    vec3 pebbles = texture2D(beach, vec2(.509,.009)+.482*cell).rgb;
    float dry = smoothstep(.105,.567,point.y+.091*(noiseValue-.3));
    float drift = 1.-smoothstep(.196,.896,point.y+.315*(noiseValue-.38));
    vec3 shingle = pebbles*vec3(1.,.98,.94)*(.92-.53*shade);
    return mix(base,shingle,.89*drift)*(.52+.48*dry);
  }
`

const yardGLSL=`
  uniform sampler2D yards;
  uniform float fadeSun;
  vec2 yard(vec2 xz){
    return texture2D(yards,${surveyUV}).rg;
  }
  vec3 gardenLight(float shade) {
    float far=fadeSun*smoothstep(37.,57.,length(vViewPosition));
    return vec3(1.)-vec3(.69,.64,.53)*far*shade;
  }
`

// The ribbon and height field carry the large-scale colour changes. Use
// the surface textures for fine detail, keeping the same lighting and shadows.
function terrainMaterial(road: boolean, river = false) {
  const material = new T.MeshLambertMaterial({
    map: gravel,
    vertexColors: true,
    side: T.DoubleSide
  })
  material.customProgramCacheKey = () => (road ? 'road' : river ? 'riverbank' : 'ground')
  material.onBeforeCompile = shader => {
    shader.uniforms.detail = { value: road ? asphalt : grass }
    if (!road) {
      shader.uniforms.yards={value:yardMap}
      shader.uniforms.fields={value:fields}
      shader.uniforms.patchMap={value:bed}
      shader.uniforms.fadeSun=localShadows
      shader.uniforms.humus = { value: humus }
      shader.uniforms.beach = { value: margins }
      shader.uniforms.canopyShade = { value: canopyShade }
      shader.vertexShader =
        'varying vec3 slopeUV;\n' +
        shader.vertexShader.replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
         slopeUV = position / 7.;`
        )
      shader.fragmentShader =
        shadeGLSL + shoreGLSL + 'varying vec3 slopeUV; uniform sampler2D humus, fields, patchMap;\n' + shader.fragmentShader
    }
    shader.fragmentShader =
      'uniform sampler2D detail;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        road
          ? `
        vec3 dirt = texture2D(map, vMapUv,-.4).rgb;
        float verge = smoothstep(.31,.5,abs(vMapUv.x-.5));
        dirt = max(vec3(.03),dirt*1.62-.16) * (1.-.49*verge);
        vec3 tar = texture2D(detail, vMapUv * 1.65).rgb;
        float paved = 1. - smoothstep(.21, .46, vColor.r);
        diffuseColor.rgb *= mix(dirt * vec3(1.48,1.58,1.89), tar * 7., paved);
      `
          : `
        vec3 n = abs(normalize(cross(dFdx(slopeUV),dFdy(slopeUV))));
        float bank = 1. - smoothstep(.47,.87,n.y);
        vec2 face = vec2(n.x > n.z ? slopeUV.z : slopeUV.x, slopeUV.y);
        float shade = shelter(slopeUV.xz * 7.);
        vec3 floorTile = texture2D(humus, vMapUv*1.95).rgb;
        floorTile = mix(floorTile,texture2D(humus,face*1.48).rgb,bank);
        vec3 grass = texture2D(detail, mat2(1.48,.93,-.93,1.48)*vMapUv).rgb;
        vec3 dirt = texture2D(map, vMapUv * 2.15).rgb;
        dirt = max(vec3(.035),dirt*1.95-.25);
        float lawn = smoothstep(-.04, .065, vColor.g - vColor.r);
        vec3 pasture = grass * vec3(3.2,1.68,13.) + vec3(.08,.05,.22);
        // Patchy spring grass between the houses stays green from above,
        // under the sparse tips that show above the closely cut lawn.
        float village = (1.-smoothstep(191.,244.,abs(slopeUV.x*7.-384.)))
                         *smoothstep(558.,626.,slopeUV.z*7.);
        pasture *= mix(vec3(1.),vec3(.69,1.04,.84),village);
        vec3 litter = floorTile * vec3(6.6,3.8,20.) + vec3(.035,.025,.06);
        vec3 growth = mix(pasture,litter,smoothstep(.05,.56,shade+.68*bank));
        diffuseColor.rgb *= mix(dirt * vec3(1.76,2.53,4.35),growth,lawn) * (1.-.37*shade);
        if (slopeUV.z>125. && slopeUV.x<82. && slopeUV.y<.14) {
          diffuseColor.rgb = shoreline(diffuseColor.rgb, slopeUV*7., shade, dirt.r);
        }
      `
      )
    if(!road) {
      shader.fragmentShader=shader.fragmentShader
        .replace('void main() {',yardGLSL+'void main() {')
        .replace('#include <color_fragment>', `
          #include <color_fragment>
          vec2 lot=slopeUV.xz*7.;
          // Foot traffic scuffs pale stone through the compacted soil.
          vec2 rim = lot - vec2(460.,154.);
          if (abs(rim.x)<27. && abs(rim.y)<14.) {
            float scuff = texture2D(patchMap,lot*.23).r;
            vec2 gravelUV = abs(fract(lot*.22 + .019*scuff)*2.-1.);
            vec3 gravel = texture2D(beach,.012+.476*gravelUV).rgb;
            float edge = max(length(rim*vec2(.55,1.))-11., rim.y-9.9);
            float worn = 1.-smoothstep(-.71,.53,edge+.8*(scuff-.5)+.46*(dirt.r-.3));
            vec3 stones = mix(gravel*vec3(1.48,1.32,1.21), dirt*vec3(1.18,1.33,1.59),.28+.27*scuff);
            diffuseColor.rgb = mix(diffuseColor.rgb, stones*(1.-.42*shade), worn);
          }
          if(abs(lot.x-894.)<43. && abs(lot.y-144.)<32.) {
            // Unsorted gravel swept out of the loading bays, with islands
            // of weeds where the packed earth gives way to the verge.
            float millPatch = texture2D(patchMap,lot*.36).r;
            vec3 grit = texture2D(beach,.013+.472*abs(fract(lot*.18)*2.-1.)).rgb;
            float wear = 1.-smoothstep(-.05,.08,vColor.g-vColor.r+.059*(millPatch-.5));
            float border = max(abs(lot.x-894.)-36.,abs(lot.y-144.)-25.);
            vec3 dust = mix(grit*vec3(1.47,1.41,1.37), dirt*1.25, .48+.38*(millPatch-.5));
            diffuseColor.rgb = mix(diffuseColor.rgb, dust*(1.-.67*shade),
              .84*wear*(1.-smoothstep(0.,6.,border)));
          }
          if(village>0. && lot.y<917.){
            vec2 plot=yard(lot);
            float rough=texture2D(patchMap,lot*.042).r;
            float tuftNoise=texture2D(patchMap,lot*.213).r;
            vec2 f=abs(fract((lot+2.7*rough)*.066)*2.-1.);
            vec3 grassland=texture2D(fields,vec2(.008,.508)+.484*f).rgb;
            vec3 apron=texture2D(fields,vec2(.508)+.484*abs(fract(lot*.102)*2.-1.)).rgb;
            float wear = smoothstep(.16,.88,plot.r+.75*(tuftNoise-.5)+.46*(dirt.g-.21));
            float lush=smoothstep(.15,.83,rough*.63+tuftNoise*.47)*lawn;
            float confidence=village*(1.-smoothstep(893.,917.,lot.y));
            vec3 varied=mix(diffuseColor.rgb,grassland*vec3(.87,.86,.92)*(1.-.49*shade),
              .27+.44*lush);
            vec3 yardColor=mix(varied,apron*vec3(1.18,1.19,1.16)*(1.-.53*shade),wear);
            diffuseColor.rgb=mix(diffuseColor.rgb,yardColor*gardenLight(plot.g),confidence);
          }
        `)
    }
    if (river) {
      // Only two terrain tiles use this variant. Their spare UV channel
      // holds the bank offset and elevation above the local water level.
      shader.uniforms.pebbles={value:kohan}
      const margin='varying vec2 margin;\n'
      shader.vertexShader=margin+shader.vertexShader.replace('slopeUV = position / 7.;',
        'slopeUV = position / 7.; margin = uv; vMapUv = slopeUV.xz;')
      shader.fragmentShader=margin+'uniform sampler2D pebbles;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`
        #include <color_fragment>
        vec3 world=slopeUV*7.;
        if(margin.x<12. && world.z>637. && world.z<878.) {
          vec2 stretch = world.xz + world.y * n.xz;
          vec2 cell = abs(fract((stretch+floorTile.r*.182)*.235)*2.-1.);
          vec3 riverbed = texture2D(pebbles,vec2(.509,.009)+cell*.482).rgb;
          float wet = 1.-smoothstep(.0,.92,margin.y+.26*dirt.g);
          float drift = margin.x + (floorTile.g-.09)*13. + 2.71*sin(world.z*.48+world.x*.29);
          float blend = (1.-smoothstep(2.4,9.,drift))*smoothstep(637.,669.,world.z)*(1.-smoothstep(849.,878.,world.z));
          riverbed *= mix(vec3(1.,.98,.92),vec3(.51,.52,.57),wet);
          diffuseColor.rgb=mix(diffuseColor.rgb,riverbed*(1.-.77*shade),blend);
        }`)
    }
    groundLighting(shader)
  }
  return material
}
export const riverTerrain = terrainMaterial(false,true)
export const trackMaterial = terrainMaterial(true)
export const terrain = terrainMaterial(false)

// Two pale ribbons of compacted fines, aggregate pushed into the margins,
// weeds reclaiming the spine between them. The world UVs keep stones the
// same size on the four different widths of village lane.
export const cartTrack = new T.MeshLambertMaterial({
  map: gravel, normalMap: relief, normalScale: new T.Vector2(.51,.51),
  side: T.DoubleSide, vertexColors: true
})
cartTrack.onBeforeCompile = shader => {
  shader.uniforms.yards={value:yardMap}
  shader.uniforms.fadeSun=localShadows
  shader.uniforms.beach = { value: margins }
  shader.uniforms.aggregate = { value: shoulder }
  shader.uniforms.greenery = { value: grass }
  shader.uniforms.noiseMap = { value: bed }
  shader.uniforms.canopyShade = { value: canopyShade }
  const pos = 'varying vec3 lanePos; varying vec2 streetMargin;\n'
  shader.vertexShader = pos + 'attribute vec2 margin;\n' + shader.vertexShader.replace('#include <uv_vertex>', `
    #include <uv_vertex>
    lanePos = position; streetMargin = margin;
    vNormalMapUv = vMapUv*vec2(.21,1.);
  `)
  shader.fragmentShader = pos + shadeGLSL + shoreGLSL + 'uniform sampler2D aggregate, greenery, noiseMap;\n' +
    shader.fragmentShader.replace('void main() {',yardGLSL+'void main() {').replace('#include <map_fragment>', `
      vec2 worldXZ = lanePos.xz;
      float patchValue = texture2D(noiseMap,worldXZ*.13).r;
      vec3 stone = texture2D(aggregate, worldXZ*.57).rgb;
      float outwards = abs(vMapUv.x)/streetMargin.x;
      float verge = smoothstep(.69,1.02,outwards+.16*(patchValue-.5));
      float coverage = min(1.0-outwards,streetMargin.y*.5);
      if (coverage < .012+.28*(stone.g-.21)+.096*(patchValue-.45)) discard;
      float center = vMapUv.x + .09*sin(vMapUv.y*1.76)+.13*(patchValue-.5);
      float tyre = 1.-smoothstep(.06,.46,abs(abs(center)-1.)+.11*(patchValue-.5));
      float spine = 1.-smoothstep(.07,.6,abs(center)+.31*(stone.r-.2));
      // Foot traffic leaves one polished trail down a garden path.
      // The four cart tracks are wider, with weeds between the ruts.
      if(streetMargin.x<1.6){
        tyre=1.-smoothstep(.04,.69,abs(center)+.24*(patchValue-.45));
        spine=0.;
        verge=smoothstep(.48,1.,outwards+.32*(patchValue-.5));
      }
      float roots = clamp(verge + spine*(.16+1.23*patchValue),0.,1.);
      vec3 hardpan = texture2D(map,worldXZ*.32,-.38).rgb;
      vec3 weeds = texture2D(greenery,worldXZ*.65).rgb;
      vec3 grit = mix(max(vec3(.02),hardpan*1.45-.14),stone,.65-.41*tyre);
      grit *= (.91+.26*tyre+.43*(patchValue-.5))*vec3(1.,.96,.89);
      vec3 growth = weeds*vec3(.76,.95,.52);
      float grassMask = 1.-smoothstep(893.,907.,worldXZ.y);
      float shade = shelter(worldXZ);
      diffuseColor.rgb *= mix(grit,growth,roots*grassMask)*(.99-.46*shade)*gardenLight(yard(worldXZ).g);
      if (lanePos.y<.98 && worldXZ.y>875.) {
        diffuseColor.rgb = shoreline(diffuseColor.rgb,lanePos,shade,stone.r);
      }
    `)
  groundLighting(shader)
}

// Circuit UVs are lateral offset and distance along the route in map units.
// Project loose stones and pavement in world space to avoid stretching at
// hairpins and keep the village pavement continuous across the lap boundary.
export const roadReflection = surroundings
export const roadMaterial = new T.MeshLambertMaterial({
  map: wheelPaths,
  normalMap: relief,
  vertexColors: true,
  side: T.DoubleSide
})
roadMaterial.onBeforeCompile = shader => {
  shader.uniforms.roadReflection = roadReflection
  const tiles = { shoulder, concrete, asphalt, patches, asphaltNormal, humus, bed, clay, clayNormal }
  for (const [name, value] of Object.entries(tiles)) shader.uniforms[name] = { value }
  shader.uniforms.canopyShade = { value: canopyShade }
  const varyings = 'varying vec4 vWear; varying vec3 vGround; varying float wetness;\n'
  shader.vertexShader =
    varyings +
    'attribute vec4 wear; attribute float water;\n' +
    shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
     vWear = wear;
     wetness = water;
     vGround = position;`
    )
  shader.fragmentShader =
    shadeGLSL +
    varyings +
    'uniform samplerCube roadReflection; uniform sampler2D ' +
    Object.keys(tiles).join(', ') +
    ';\n' +
    shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
      float x = vMapUv.x;
      float s = vMapUv.y;
      float edge = abs(x);
      float track = x - vWear.x;
      float intensity = vWear.y;
      vec2 world = vGround.xz;
      // Ruts wind through loose aggregate. Wider, darker bands mark
      // earlier passes, with a more polished line where tires overlap.
      float hollow = texture2D(bed,world/17.).r;
      // The village fills most of the view with dry asphalt. Skip the
      // gravel, silt and puddle samples except on mixed surface sections.
      bool sealed = vWear.z > .999;
      float scuff = sealed ? .5 : texture2D(bed,vec2(x*.34,s*.087)).r;
      float patchiness = (hollow-.5)*.49;
      float forest = (1.-smoothstep(392.,515.,world.x))*(1.-smoothstep(455.,560.,world.y));
      float gravelArea = 1.-smoothstep(.15,.83,max(vWear.z,vWear.w));
      float damp = wetness*gravelArea;
      float canopy = sealed ? 0. : shelter(world);
      float drift = track - .13*sin(.16*s+x) + .27*(scuff-.5);
      float wheels = abs(drift) - 1.04;
      float worn = 1.-smoothstep(.055,.54,abs(wheels)+.19*(scuff-.5));
      float cut = 1.-smoothstep(.025,.19,abs(abs(wheels)-.14)+.087*patchiness);
      float edgePass = abs(abs(x+.4*vWear.x+.35*sin(.095*s))-1.68);
      float slide = 1.-smoothstep(.05,.46,edgePass+.35*patchiness);
      vec2 rutUV = vec2(.558+drift*.224,s*.154+.012*sin(2.*x));
      vec3 fines = sealed ? vec3(0.) : texture2D(map,rutUV,-.45).rgb;
      vec3 stones = texture2D(shoulder,world/2.95,-.35).rgb;
      float spill = edge-.43*sign(x)*vWear.x + 2.7*patchiness + .37*sin(.42*s+x);
      float bank = smoothstep(3.43,5.84,spill);
      float grit = sealed ? .15 : texture2D(map,vec2(x*.64,s*.33),-.34).g;
      float traffic = clamp((worn+.42*slide+.31*cut)*(.52+.53*intensity),0.,1.);
      float chipsMask = smoothstep(.16,.62,abs(stones.r-.24)+bank*.33+.26*scuff-.24*traffic);
      vec3 chips = stones * vec3(.83,.82,.84);
      vec3 dirt = mix(max(vec3(.016),1.92*fines-.14)*vec3(1.17,1.08,.96), chips, chipsMask*.85);
      dirt *= (.73+1.7*grit) * (1.35+.60*patchiness)*(1.-.33*traffic);
      // Silt collects in wheel channels, hollows and the toes of the banks.
      // Let compacted gravel show through on exposed crests and field roads.
      float retention = .28*(hollow-.5)+.22*(scuff-.5)+.14*canopy;
      float mud = gravelArea*smoothstep(.31,.82, damp+retention+.11*traffic+.095*bank-.2*(grit-.16));
      vec2 clayUV = vec2(.506+.29*drift+.04*(hollow-.5),s*.184+.014*sin(x*3.1));
      vec3 soil = sealed ? vec3(0.) : texture2D(clay,clayUV,-.53).rgb;
      float clods = smoothstep(.015,.118,soil.g);
      vec3 loam = soil*vec3(1.43,1.56,1.72)*(.74+1.32*grit);
      loam *= .81+.34*scuff+.21*clods;
      dirt = mix(dirt,loam,mud*.94);
      vec3 litter = sealed ? vec3(0.) : texture2D(humus,world*.29).rgb;
      float leaves = smoothstep(3.63,6.28,spill+stones.r+1.5*(grit-.14));
      dirt = mix(dirt,litter,leaves*max(.35,forest));
      float waterline = .99*hollow+.69*scuff+.21*traffic+.12*cut+.09*slide
                      + .4*damp - .75*grit - .42*stones.r - .31*bank;
      float pools = mud*smoothstep(1.04,1.31,waterline)*(.82-.36*clods);
      dirt *= (1.-.14*damp-.23*pools)*(1.-.26*canopy);
      // Wind-dried gravel at the crest, with fine pale dust between the ruts.
      float crest = 1.-smoothstep(28.,54.,length((world-vec2(881.,155.))*vec2(.64,1.)));
      dirt = mix(dirt, (dirt*vec3(.87,.94,1.045) + vec3(.115,.114,.117)*(.61+grit)) *
        (1.-.12*traffic),crest);
      vec3 deck = dirt;
      if (vWear.w > .01) {
        // Weathered slabs with transverse expansion joints on the high bridge.
        vec2 slabUV = mat2(.19,.084,-.084,.19) * world;
        deck = texture2D(concrete, slabUV).rgb * vec3(.61,.65,.59);
        deck += vec3(.051,.052,.054) * (1. + patchiness * .56);
        float dirtLine = smoothstep(3.71,5.84,edge+.43*patchiness);
        deck *= (.91+.52*patchiness)*(1.-.33*dirtLine-.14*worn-.085*slide);
        deck = mix(deck,loam,.13*traffic+.14*dirtLine);
        float seam = abs(fract((s + 1.) / 7. + .5) - .5) * 7.;
        float aa = max(.01, fwidth(s));
        deck *= 1. - .48 * (1. - smoothstep(.014, .014 + aa, seam)) * (.04 / (.04 + aa));
        deck = mix(deck, chips, .46 * smoothstep(4.5, 6., edge + .7 * patchiness));
      }
      vec3 paved = dirt;
      if (vWear.z > .01) {
        // Let the same worn aggregate chip the paint and show through the tar.
        vec2 paving = mat2(.85, .53, -.53, .85) * world;
        vec3 tar = texture2D(patches, (paving + .29 * sin(paving.yx * 1.25)) / vec2(10.2, 6.8)).rgb;
        vec3 fine = texture2D(asphalt, world / 3.1).rgb;
        // The centre of each lane is darker than the dusty outer shoulder.
        // Follow both traffic directions, with a second broad variation
        // in the aggregate to break up the repeating repair patches.
        float wheel = abs(abs(edge-2.51+.16*sin(.12*world.x))-1.02);
        float polished = 1.-smoothstep(.08,.57,wheel+.25*patchiness);
        paved = mix(tar, fine, .4)*vec3(.75,.83,.97);
        paved *= 1. + .4*patchiness - polished*.13 + .16*smoothstep(3.9,5.6,edge);
        paved *= .8 + .2*smoothstep(.04,.128,tar.r);
        float abrasion = tar.r + fine.r + .9 * patchiness + .065 * sin(paving.x * 1.1 + x);
        float stripe = min(edge, abs(edge - 5.)) + .065*(fine.r-.15);
        float pixel = max(.002, fwidth(x));
        float paint = 1. - smoothstep(.085 - .5 * pixel, .1 + .5 * pixel, stripe + .048 * patchiness);
        vec3 enamel = edge < 2. ? vec3(.95,.50,.105) : vec3(.96,.91,.78);
        paved = mix(paved, enamel, paint * smoothstep(.165, .44, abrasion) * .73);
        float erosion = edge + 1.31 * patchiness + .19 * sin(.93 * paving.x + x);
        paved = mix(paved, chips, .84 * smoothstep(5.16, 6.19, erosion));
      }
      float joint = .85 * patchiness + .34 * (stones.r - .50);
      diffuseColor.rgb *= mix(dirt, deck, smoothstep(.35, .65, vWear.w + joint));
      diffuseColor.rgb = mix(diffuseColor.rgb, paved, smoothstep(.32, .68, vWear.z + joint));
    `
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
      vec3 bump = texture2D(asphaltNormal, world / 3.1).xyz*2.-1.;
      if (!sealed) {
        bump = mix(texture2D(normalMap,rutUV).xyz*2.-1.,bump,vWear.z);
        // Fine directional grooves catch light along the rim of standing water.
        vec2 flip = 1.-2.*mod(floor(rutUV),2.);
        bump.xy *= mix(flip,vec2(1.),vWear.z)*(1.-.75*pools);
        vec3 mudNormal = texture2D(clayNormal,clayUV).xyz*2.-1.;
        mudNormal.xy *= (1.-2.*mod(floor(clayUV),2.))*(1.-.77*pools);
        bump = mix(bump,mudNormal,mud);
        // Crossfall into the two shallow depressions shapes the grazing highlights.
        bump.x -= sign(drift)*wheels*exp(-wheels*wheels*12.)*.95*mud;
        bump.x += .037*sin(37.*drift+scuff)*traffic*(1.-pools);
      }
      normal = normalize(tbn * bump);
    `
      )
      .replace(
        '#include <opaque_fragment>',
        `
      vec3 eye = normalize(vViewPosition);
      float glaze = pow(1.-saturate(dot(normal,eye)),4.);
      vec3 reflected = transformDirectionByInverseViewMatrix(reflect(-eye,normal),viewMatrix);
      vec3 surroundings = sealed ? vec3(0.) : textureCube(roadReflection,reflected,1.52-1.42*pools).rgb;
      vec3 mist = vec3(.13,.135,.14) * smoothstep(.01,.26,reflected.y);
      surroundings += mist;
      float wet = (pools*.61 + mud*(.036+.12*traffic+.08*clods))*(1.-smoothstep(20.,62.,length(vViewPosition)));
      vec3 halfRay = normalize(eye + directionalLights[0].direction);
      float specular = pow(saturate(dot(normal,halfRay)),mix(18.,140.,pools));
      float lit = smoothstep(.01,.14,reflectedLight.directDiffuse.g);
      outgoingLight = mix(outgoingLight,surroundings,wet*(.21+.53*glaze));
      outgoingLight += vec3(1.,.94,.83)*specular*lit*(.04+wet*.69);
      // On the wet road intersect the reflected ray with the rear fascia.
      // Surface slope breaks the inverted blue reflection into small streaks.
      vec3 bounce = mat3(carSpace)*reflected;
      float timeToPanel = (carPoint.z-2.28)/max(.01,-bounce.z);
      vec2 panel = carPoint.xy + bounce.xy*timeToPanel;
      float image = (1.-smoothstep(.76,1.,abs(panel.x))) *
         smoothstep(.05,.33,panel.y)*(1.-smoothstep(.8,1.26,panel.y)) * step(.0,timeToPanel);
      outgoingLight = mix(outgoingLight,vec3(.009,.027,.093),image*wet*.78);
      vec2 streak = vec2((abs(panel.x)-.64)*5.5,(panel.y-.7)*2.1);
      outgoingLight += vec3(.25,.003,.001)*wet*image*(.66+.85*grit)/(1.+lit*3.)/(1.+dot(streak,streak));
      outgoingLight += vec3(.035,.035,.037)*glaze*(.23+mud*(.27+.54*traffic));
      #include <opaque_fragment>
    `
      )
  groundLighting(shader)
}
