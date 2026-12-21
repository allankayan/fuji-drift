import * as T from 'three'
import { aimSun, drivingSpan, right, up } from './light.ts'
import { at, ground, length, meters, views } from './map.ts'
import { bakeRoadShadow } from './roadShadow.ts'

// Grid in the sun's image plane. One cell spans 192 of the original road
// shadow texels. The grid bounds enclose the entire 1920 x 1200 landscape.
const resolution = 3072
const tile = 192, border = 2, pitch = tile + 2 * border
const size = tile * 2 * drivingSpan / resolution
const left = -78, bottom = -94, width = 216, height = 136
function centre(x: number, y: number) {
  return right.clone().multiplyScalar((x + left) * size).addScaledVector(up, (y + bottom) * size)
}

// Allocate fine depth only along the circuit and at the scenic viewpoints.
// RG locate the tile. The four bits in B say which corners have detail on
// all sides, so the shader can blend into the wide map without a hard edge.
export function shadowTiles() {
  const cells = new Set<number>()
  function add(p: T.Vector3) {
    const x = right.dot(p) / size - left, y = up.dot(p) / size - bottom
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++)
      for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++)
        cells.add(j * width + i)
  }
  for (let s = 0; s < length; s += 2) add(at(s))
  for (const [, x, z, , view] of views) add(new T.Vector3(x, ground(x, z) + (view?.eye ?? 2.3) / meters, z))
  const table = new Uint8Array(width * height * 4)
  const columns = Math.ceil(Math.sqrt(cells.size))
  const tiles = Array.from(cells, (key, index) => {
    const x = key % width, y = Math.floor(key / width)
    const col = index % columns, row = Math.floor(index / columns)
    let corners = 0
    for (let k = 0; k < 4; k++) {
      const dx = k % 2 ? 1 : -1, dy = k >= 2 ? width : -width
      if (cells.has(key + dx) && cells.has(key + dy) && cells.has(key + dx + dy)) corners |= 1 << k
    }
    table.set([col, row, corners, 255], 4 * key)
    return { position: centre(x + .5, y + .5), dst: new T.Vector2(col * pitch, row * pitch) }
  })
  const lookup = new T.DataTexture(table, width, height)
  lookup.needsUpdate = true
  return { tiles, lookup, extent: columns * pitch }
}

function depthTarget(w: number, h: number) {
  const depthTexture = new T.DepthTexture(w, h, T.UnsignedShortType)
  depthTexture.compareFunction = T.LessEqualCompare
  depthTexture.minFilter = depthTexture.magFilter = T.LinearFilter
  return new T.WebGLRenderTarget(w, h, { format: T.RedFormat, depthTexture })
}

export function bakeSunlight(renderer: T.WebGLRenderer, scene: T.Scene, sun: T.DirectionalLight, road: T.BufferGeometry) {
  const shadow = sun.shadow
  const limit = renderer.capabilities.maxTextureSize
  const { tiles, lookup, extent } = shadowTiles()
  // Smaller GPUs still get the full static wide map.
  const atlas = extent <= limit ? depthTarget(extent, extent) : null
  if (atlas) renderer.initRenderTarget(atlas)
  shadow.mapSize.set(resolution, resolution)
  const local = depthTarget(resolution, resolution)
  shadow.map = local

  // Reuse the road passes. Copy complete tiles plus their PCF borders,
  // never resampling depth or reading it back from the GPU.
  const delta = new T.Vector3()
  function capture() {
    if (!atlas) return
    const origin = sun.target.position
    for (let i = tiles.length - 1; i >= 0; i--) {
      const { position, dst } = tiles[i]
      delta.subVectors(position, origin)
      const x = Math.round(delta.dot(right) * tile / size) + (resolution - pitch) / 2
      const y = Math.round(delta.dot(up) * tile / size) + (resolution - pitch) / 2
      if (x < 0 || y < 0 || x + pitch > resolution || y + pitch > resolution) continue
      const box = new T.Box2(new T.Vector2(x, y), new T.Vector2(x + pitch, y + pitch))
      renderer.copyTextureToTexture(local.depthTexture!, atlas.depthTexture!, box, dst)
      tiles.splice(i, 1)
    }
  }
  bakeRoadShadow(renderer, scene, sun, road, capture)

  // Fill any gaps at switchbacks and away from the track. Only the sun
  // is on the bake camera's layer, so there is no scene colour pass.
  const camera = new T.OrthographicCamera()
  camera.layers.set(3)
  sun.layers.enable(3)
  shadow.camera.layers.enable(3)
  const scratch = new T.WebGLRenderTarget(1, 1)
  renderer.setRenderTarget(scratch)
  function renderDepth() {
    renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
  }
  if (atlas) {
    while (tiles.length) {
      aimSun(sun, tiles[0].position, drivingSpan)
      const remaining = tiles.length
      renderDepth()
      capture()
      if (tiles.length === remaining) throw new Error('Shadow tile outside its own projection')
    }
    // Keep only the depth attachment after packing.
    const depth = atlas.depthTexture!
    atlas.depthTexture = null
    atlas.dispose()
    installDetail(scene, lookup, depth)
  }
  local.dispose()
  const coarse = Math.min(28, Math.floor(limit / width))
  shadow.mapSize.set(width * coarse, height * coarse)
  const wide = depthTarget(shadow.mapSize.x, shadow.mapSize.y)
  shadow.map = wide
  aimSun(sun, centre(width / 2, height / 2), width * size / 2)
  shadow.camera.top = height * size / 2
  shadow.camera.bottom = -shadow.camera.top
  shadow.camera.updateProjectionMatrix()
  renderDepth()
  shadow.autoUpdate = false
  // Only depth will be sampled. Drop the unused colour attachment and
  // framebuffer, retaining the depth texture for Three's light uniforms.
  const depth = wide.depthTexture
  wide.depthTexture = null
  wide.dispose()
  shadow.map = new T.WebGLRenderTarget(wide.width, wide.height, { depthTexture: depth })
  renderer.setRenderTarget(null)
  scratch.dispose()
  sun.layers.disable(3)
  shadow.camera.layers.disable(3)
}

const detailGLSL = `
  #include <shadowmap_pars_fragment>
  #if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF)
    uniform highp sampler2DShadow fineDepth;
    uniform highp sampler2D shadowTiles;
    float landscapeShadow(highp sampler2DShadow wide, vec2 dimensions, float strength, float bias, float radius, vec4 coord) {
      vec3 p = coord.xyz / coord.w;
      if (any(lessThan(p, vec3(0.))) || any(greaterThanEqual(p, vec3(1.)))) return 1.;
      vec2 cell = p.xy * vec2(textureSize(shadowTiles, 0));
      ivec3 address = ivec3(texelFetch(shadowTiles, ivec2(cell), 0).rgb * 255. + .5);
      if (address.z == 0) return mix(1., texture(wide, vec3(p.xy, p.z+bias)), strength);
      vec2 f = fract(cell);
      vec4 mask = vec4((ivec4(address.z) >> ivec4(0,1,2,3)) & 1);
      float blend = smoothstep(0., 1., mix(mix(mask.x,mask.y,f.x), mix(mask.z,mask.w,f.x), f.y));
      vec2 extent = vec2(textureSize(fineDepth, 0));
      vec2 uv = (vec2(address.xy) * ${pitch}. + ${border}. + f * ${tile}.) / extent;
      #ifdef LEAF_SHADOW
        float fine = mix(1., texture(fineDepth, vec3(uv,p.z+bias)), strength);
      #else
        float fine = getShadow(fineDepth, extent, strength, bias, radius, vec4(uv,p.z,1.));
      #endif
      if (blend >= 1.) return fine;
      return mix(mix(1., texture(wide, vec3(p.xy, p.z+bias)), strength), fine, blend);
    }
    #define getShadow landscapeShadow
  #endif`

export function installDetail(root: T.Scene, lookup: T.Texture, depth: T.DepthTexture) {
  const seen = new Set<T.Material>()
  root.traverse(node => {
    if (!(node instanceof T.Mesh && node.receiveShadow)) return
    const m = node.material
    if (!(m instanceof T.MeshLambertMaterial || m instanceof T.MeshPhongMaterial || m instanceof T.MeshStandardMaterial) || seen.has(m)) return
    seen.add(m)
    const prepare = m.onBeforeCompile.bind(m)
    const key = m.customProgramCacheKey()
    m.customProgramCacheKey = () => key + '-static-shadow'
    m.onBeforeCompile = (shader, renderer) => {
      prepare(shader, renderer)
      if (shader.uniforms.shadowTiles) return
      shader.uniforms.shadowTiles = { value: lookup }
      shader.uniforms.fineDepth = { value: depth }
      shader.fragmentShader = shader.fragmentShader.replace('#include <shadowmap_pars_fragment>', detailGLSL)
    }
  })
}
