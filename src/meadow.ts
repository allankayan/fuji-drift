import { bladeFan, bladeMaterial, curvedReach, straightIndex, type Ring } from './blades.ts'
import { vergeFlowers } from './wildflowers.ts'
import { fallenSpray, litterMaterial } from './litter.ts'
import { canopyShade, shadeGLSL, leafShadows } from './light.ts'
import { skylight } from './daylight.ts'
import * as T from 'three'
import { bed, reeds, springArt, vergeArt, weeds } from './materials.ts'
import { type PlantingArea, bakePlanting, GrassMap, brushVerge, grassBlocks, grassUniforms, grassVertex, landStep } from './grass.ts'
import { type Cover, banks, plantBank } from './planting.ts'
import { NearbyBatches } from './visibility.ts'

// Atlas order, left to right. Crop each slot down to the painted blade tips
// and stem bases so all species share the same pivot at ground level.
const slots: Cover[] = ['grass', 'sedge', 'plume', 'leaves', 'daisy', 'buttercup', 'puff', 'blue']
const vergeReach = 33
function meadowMaterial(time: { value: number }, reach: number, ring?: Ring, understory = false) {
  const material = new T.MeshLambertMaterial({
    map: ring ? reeds : vergeArt,
    side: T.DoubleSide,
    alphaTest: 0.46,
    alphaToCoverage: true
  })
  material.customProgramCacheKey = () => (ring ? 'continuous-grass' : 'planted-meadow')
  material.onBeforeCompile = shader => {
    leafShadows(shader)
    shader.uniforms.canopyShade = { value: canopyShade }
    shader.uniforms.sunVector = skylight
    shader.uniforms.patchMap = { value: bed }
    shader.uniforms.windTime = time
    shader.uniforms.reach = { value: reach }
    if (ring) {
      shader.uniforms.understory = { value: understory }
      shader.uniforms.weeds = { value: springArt }
      shader.uniforms.groundGrid = { value: ring.grid }
      shader.uniforms.gridOrigin = { value: ring.origin }
      shader.uniforms.ring = { value: ring.layout }
    } else {
      shader.uniforms.weeds = { value: weeds }
      shader.uniforms.wildArt = { value: springArt }
    }
    shader.vertexShader =
      `
      ${shadeGLSL}
      uniform float windTime, reach;
      uniform vec4 sunVector;
      uniform sampler2D patchMap;
      ${ring ? grassUniforms + 'uniform bool understory;' : 'attribute vec4 root, span;'}
      varying vec3 tint;
      varying float sunlit;
      varying float flower;
      varying float herb;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      ${ring ? grassVertex : ''}
      float shade = shelter(root.xz);
      ${
        ring
          ? `
      // The irregular seed heads and daisy patches occupy separate cells.
      float start=flower>.5 ? .47 : .006;
      float stop=flower>.5 ? .993 : .463;
      vMapUv = vec2(mix(start,stop,uv.x), .154+.797*uv.y);
      // Tufts with a denser basal layer hold their coverage into the
      // distance. Shorter than the surrounding wind-blown seed heads.
      float species = fract(seed.z*6.92+seed.x*1.72);
      // Fill gaps on wooded ground and cut banks.
      // Leave flat, open verges to the individually planted flowers.
      float bank = smoothstep(.18,.92,grade);
      herb = float(understory || shade > .37 || species < .86);
      if (herb > .5) {
        // A flush of fern and mugwort below the trees, small pockets of
        // fleabane or buttercup on the drier, brighter breaks in the grass.
        float colony = .81*drift+.19*moisture;
        flower=understory ? 0. : step(shade,.37)*step(.72,colony+.28*seed.x);
        float right = flower > 0. ? step(.42,.52*seed.z+.48*moisture) : step(shade > .37 ? .54 : .69,seed.y);
        vMapUv = (vec2(right,1.-flower)+.012+.976*uv)*.5;
        if (understory) {
          float cover = max(bank,smoothstep(.18,.64,shade));
          float density = smoothstep(.24,.68,.72*moisture+.28*drift);
          if (species >= cover*(.53+.47*density)) { gl_Position=vec4(2.,2.,2.,1.); return; }
          root.w *= (1.04+.48*density+.41*bank)*(1.+.38*shade);
          diameter *= 1.17+.28*bank;
        } else if (shade > .37) {
          // Ferns follow damp seams. Between colonies the soil is bare
          // enough to see the fallen needles and the roots of the trees.
          float fernPatch = smoothstep(.31,.67,moisture*.72+drift*.28);
          if (seed.x > .43+.54*fernPatch) { gl_Position=vec4(2.,2.,2.,1.); return; }
          root.w *= 1.31+.81*fernPatch+.28*bank;
          diameter *= 1.46+.23*bank;
        } else {
          // Higher flowering stems catch the light above shorter grasses.
          // Broaden the distant groups to fill the spaces between clumps.
          float flush = smoothstep(.33,.68,.71*drift+.29*moisture);
          float field = smoothstep(25.,57.,dist);
          root.w *= 1.04 + flower*.18 + field*(.057+.34*flush);
          diameter *= .96 + field*(.17+.28*flush);
        }
      } else {
        root.w*=.98;
      }
      // The coarser rings replace many small tufts with one silhouette.
      // Widen those groups as the close foliage recedes across a hollow.
      float distant = smoothstep(38.,80.,dist)*max(bank,smoothstep(.12,.58,shade));
      diameter *= 1.+.48*distant;
      root.w *= 1.+.34*distant;
      vec2 width = axis*min(diameter,surface.z*1.52);
      vec3 span = vec3(width.x,dot(slope,width),width.y);
      `
          : `
      float slot = span.w;
      flower = step(4.,slot);
      herb = step(8.,slot);
      vec2 cell = vec2(mod(slot,2.),floor(slot*.5));
      float bottom = slot < 4. ? 462. : 486.;
      float top = 15.;
      vMapUv = (cell + vec2(.006+.988*uv.x, mix(bottom,top,uv.y)/512.)) * vec2(.5,.25);
      if (slot==2. || slot==4. || slot==5.) {
        // The fine sprays have clean gaps around each blossom and seed.
        // Keep their stems against the soil even at the edge of a bank.
        herb = 2.;
        vMapUv = vec2(slot==5. ? .5 : 0.,slot==2. ? 0. : .5)
               + .006+.488*vec2(uv.x,1.-uv.y);
      } else if (herb > 0.) {
        // Mugwort and white clover share the second sheet.
        flower = float(slot==10.);
        cell.y -= 4.;
        top = cell.x==0. ? 277. : 214.;
        bottom = cell.y==0. ? 562. : 522.;
        vMapUv = (cell + vec2(.006+.988*uv.x, mix(bottom,top,uv.y)/627.))*.5;
      }
      vMapUv.y = 1.-vMapUv.y;
      `
      }

      // Bend the patch in plan and lean its upper blades out from the roots.
      // Shared gusts cross the slope, with a faster ripple at the tips.
      float eyeDistance = distance(cameraPosition,root.xyz);
      if (eyeDistance >= reach) { gl_Position=vec4(2.,2.,2.,1.); return; }
      float fade = 1.-smoothstep(.61*reach,reach,eyeDistance);
      float h = root.w * fade * (1.-.49*shade);
      float t = uv.y;
      // Collapse width as well as height so the last few pixels of a
      // fading tuft never form a flat stripe across an inclined bank.
      vec3 widthVector = span.xyz * sqrt(fade)*(1.-.27*shade);
      vec3 transformed = root.xyz + widthVector * position.x;
      if (eyeDistance < 20.) transformed += brush(root.xyz,h*t);
      vec2 across = vec2(-widthVector.z,widthVector.x);
      ${
        ring
          ? 'transformed.xz += vec2(-axis.y,axis.x)*t*h*.23;'
          : 'transformed.xz += across * (.13*t*fade - .56*position.x*position.x);'
      }
      float gust = sin(dot(transformed.xz,vec2(.34,.22))-1.85*windTime);
      float ripple = sin(dot(transformed.xz,vec2(1.7,-1.1))-3.2*windTime);
      transformed.xz += vec2(.86,.5)*h*t*t*(.14*gust+.053*ripple);
      transformed.y += (t-.068)*h - .035;

      // The same noise drives the underlying turf and the standing grass.
      float patchLight = ${ring ? 'moisture' : 'texture2D(patchMap,root.xz*.086).r'};
      float dry = texture2D(patchMap,root.xz*.009).r+.51*(patchLight-.5);
      float light = .64 + .71*patchLight + .09*gust;
      tint = mix(vec3(.21,.32,.23),vec3(1.21,1.29,.94),smoothstep(.0,.81,t))*light;
      tint *= mix(vec3(.52,.84,.83),vec3(1.18,1.04,.83),smoothstep(.31,.83,dry));
      tint = mix(tint,vec3(1.27,1.35,1.29),flower*t);
      tint *= (1.-.58*shade);
      float back = max(0.,dot(normalize(root.xyz-cameraPosition),sunVector.xyz));
      sunlit = 1.+.82*t*back*back;
      ${ring ? `
        vec3 tilt = normalize(vec3(-slope.x,1.75,-slope.y));
        vNormal = normalMatrix * tilt;
        tint *= mix(vec3(.54,.77,.69),vec3(1.12,1.08,.82),smoothstep(.12,.58,surface.y));
      ` : ''}
    `
      )
    brushVerge(shader)
    shader.fragmentShader =
      'varying vec3 tint; varying float flower, sunlit;\n' +
      'uniform sampler2D weeds; varying float herb;\n' +
      (ring ? '' : 'uniform sampler2D wildArt;\n') +
      shader.fragmentShader
        .replace('#include <map_fragment>', `
          ${ring ? '' : 'if (herb > 1.5) diffuseColor *= texture2D(wildArt, vMapUv); else'}
          diffuseColor *= herb > 0. ? texture2D(weeds, vMapUv) : texture2D(map, vMapUv);
        `)
        .replace(
          '#include <alphatest_fragment>',
          `
        ${
          ring
            ? `
        float bloom = flower*herb*smoothstep(.33,.72,vMapUv.y*2.);
        diffuseColor.a = smoothstep(.045+.025*herb,.32+.15*herb-.11*bloom,diffuseColor.a);
        diffuseColor.rgb *= mix(vec3(.46,.61,.52),vec3(.66,.79,.64),herb);
        diffuseColor.rgb *= mix(vec3(1.),vec3(1.05,.82,.16),bloom*step(.5,vMapUv.x));
        `
            : `
        if (herb > 1.5) {
          diffuseColor.a = smoothstep(.16,.71,diffuseColor.a);
          diffuseColor.rgb *= vec3(.91,.97,.87);
        } else if (herb > 0.) {
          // Keep the fine stems of clover and mugwort through the first mip levels.
          diffuseColor.a = smoothstep(.09,.55,diffuseColor.a);
          diffuseColor.rgb *= vec3(.91,.99,.89);
        } else {
          float fringe = smoothstep(.15,.43,diffuseColor.b);
          diffuseColor.a = smoothstep(.64,.96,diffuseColor.a-.51*fringe*(1.-.59*flower));
          diffuseColor.rgb = max(vec3(.005), diffuseColor.rgb - diffuseColor.b*vec3(.73,.65,.56)*(1.-.57*flower));
        }
        `
        }
        #include <alphatest_fragment>
        diffuseColor.rgb *= tint;
      `
        )
        .replace(
          '#include <normal_fragment_begin>',
          `
        #include <normal_fragment_begin>
        normal = ${ring ? 'normalize(vNormal)' : 'mat3(viewMatrix)*vec3(0.,1.,0.)'};
      `
        )
        .replace(
          '#include <lights_fragment_end>',
          `
        #include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= vec3(.79,.91,1.25);
        reflectedLight.directDiffuse *= vec3(1.14,1.08,1.02)*sunlit;
      `
        )
  }
  return material
}

type Tile = { roots: number[]; spans: number[]; bounds: T.Box3 }

// Only send candidate cells. The GPU still places and animates each root.
function grassRings(scene: T.Scene, time: { value: number }, map: GrassMap, outer: boolean) {
  const { grid, origin } = map
  const layers: PlantingArea[] = []
  const plane = new T.PlaneGeometry()
  for (let i = 0; i < 4; i++) plane.attributes.normal.setXYZ(i, 0, 1, 0)
  const meshes: ((eye: T.Vector3, frustum: T.Frustum, edge: number) => void)[] = []
  function layer(spacing: number, previous: number, reach: number, fan: T.BufferGeometry,
    material: (reach: number, ring: Ring) => T.Material, understoryStart?: number) {
    // Grass and low foliage share one planting mask, cull and upload.
    // Keep the inner cells for the foliage even as the blades switch LOD.
    const understory = !outer && understoryStart !== undefined
    const padding = fan === plane || understory ? 4 : 2
    const { roots, populate } = grassBlocks(map, spacing, reach, padding, understory ? understoryStart : previous, layers)
    const offsets = new T.InstancedBufferAttribute(roots, 2)
    offsets.setUsage(T.DynamicDrawUsage)
    function draw(shape: T.BufferGeometry, mat: T.Material) {
      const geometry = new T.InstancedBufferGeometry()
      geometry.index = shape.index
      geometry.attributes = { ...shape.attributes }
      geometry.setAttribute('cellOffset', offsets)
      const mesh = new T.Mesh(geometry, mat)
      mesh.receiveShadow = true
      mesh.frustumCulled = false
      mesh.renderOrder = 1
      scene.add(mesh)
      return mesh
    }
    const layout = new T.Vector2(spacing, previous)
    const group = [draw(fan, material(reach, { grid, origin, layout }))]
    if (understory) {
      const layout = new T.Vector2(spacing, understoryStart)
      group.push(draw(plane, flowers(reach, { grid, origin, layout }, true)))
    }
    meshes.push((eye, frustum, edge) => {
      const visible = eye.y < reach + map.highest && (!outer || edge < reach)
      const count = visible ? populate(eye, frustum) : 0
      for (const mesh of group) {
        mesh.geometry.instanceCount = count
        mesh.visible = count > 0
      }
      if (!count) return
      offsets.clearUpdateRanges()
      offsets.addUpdateRange(0, count * 2)
      offsets.needsUpdate = true
    })
  }
  const blades = bladeMaterial.bind(null, time)
  const flowers = meadowMaterial.bind(null, time)
  layer(.218, 0, 15, bladeFan(9, true), blades)
  layer(.41, 15, 34, bladeFan(7, false), blades)
  layer(.59, 34, 68, bladeFan(6, false), blades, 0)
  layer(1.02, 68, 126, bladeFan(5, false), blades, 68)
  layer(1.78, 126, 212, bladeFan(4, false), blades)
  layer(.87, 25, 82, plane, flowers)
  layer(1.62, 82, 169, plane, flowers)
  if (!outer) layer(1.24, 0, 26, fallenSpray(), litterMaterial)
  bakePlanting(map, layers)
  return (eye: T.Vector3, frustum: T.Frustum) => {
    const edge = Math.min(eye.x + 240, 1680 - eye.x, eye.z + 240, 960 - eye.z)
    for (const update of meshes) update(eye, frustum, edge)
  }
}

export class GroundCover {
  private tiles = new Map<number, Tile>()
  private verge = new Map<number, Tile>()
  readonly terrain = new GrassMap(-240, -240, landStep, 769, 481)
  readonly hills = new GrassMap(-1196, -1140, 20, 193, 105)
  private point = new T.Vector3()
  private seed = 92

  add(x: number, z: number, kind: Cover, height: number, level?: number, contour?: number) {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    const angle = contour ?? this.seed * ((2 * Math.PI) / 4294967296)
    const seed = this.seed / 4294967296
    let slot = slots.indexOf(kind)
    // Keep occasional broad leaves among the grass on damp banks.
    if (kind === 'grass' && seed < .13 && height > .44 && Math.sin(.512*x+.23*z) + .57*Math.cos(.83*z-.17*x) > -.5)
      slot = 9
    if (kind === 'leaves' && seed < .58) slot = 9
    if (kind === 'daisy' && seed < .37) slot = 10
    if ((kind === 'plume' && seed < .32) || (kind === 'puff' && seed < .46)) slot = 11
    if (slot === 10) height *= .62
    const grass = slot === 0 || slot === 1
    const aspect = slot === 10 ? 2.64 : grass ? 1.74 + .62 * seed :
      slot === 2 || slot === 4 || slot === 5 ? .96 + .24 * seed : 1.68
    const w = height * aspect
    const dx = Math.cos(angle) * w,
      dz = Math.sin(angle) * w
    const y = level ?? this.terrain.elevation(x, z)
    const dy =
      level === undefined
        ? this.terrain.elevation(x + dx * 0.5, z + dz * 0.5) - this.terrain.elevation(x - dx * 0.5, z - dz * 0.5)
        : 0
    if (Math.abs(dy) > w * 1.25) return
    // Tighter bounds keep dense banks out of the near pass around bends.
    const size = grass ? 12 : level === undefined ? 32 : 48
    const tiles = grass ? this.verge : this.tiles
    const key = 2 * (Math.floor(x / size) + Math.floor(z / size) * 1024) + Number(!grass && level !== undefined)
    if (!tiles.has(key)) tiles.set(key, { roots: [], spans: [], bounds: new T.Box3() })
    const tile = tiles.get(key)!
    tile.roots.push(x, y, z, height)
    tile.spans.push(dx, dy, dz, slot)
    // A lower crossing fan gives the sparse fringe volume when viewed end on.
    if (grass && level === undefined) {
      const slope =
        this.terrain.elevation(x + dz * 0.34, z - dx * 0.34) - this.terrain.elevation(x - dz * 0.34, z + dx * 0.34)
      if (Math.abs(slope) < w * 0.85) {
        tile.roots.push(x, y, z, height * 0.83)
        tile.spans.push(dz * 0.68, slope, -dx * 0.68, kind === 'grass' ? 1 : 0)
      }
    }
    tile.bounds.expandByPoint(this.point.set(x, y, z))
  }

  build(scene: T.Scene, time: { value: number }) {
    this.terrain.banks((x, z, height, y, angle) => this.add(x, z, 'grass', height, y, angle))
    // High terraces and wall caps remain visible across the valley.
    const ranges = [83, 151]
    const materials = ranges.map(distance => meadowMaterial(time, distance))
    const fieldFlowers = vergeFlowers(time, this.terrain)
    const blades = bladeFan(17, true)
    const straight = straightIndex(blades)
    const grass = bladeMaterial(time, vergeReach)
    // Subdivision lets the blade tips bend independently of their roots.
    function tuft(rows: number) {
      const shape = new T.PlaneGeometry(1, 1, 2, rows)
      // Use the same upward normal for shadow bias on both sides.
      const normals = shape.attributes.normal
      for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0)
      return shape
    }
    const patch = tuft(2), distantPatch = tuft(1)
    const batches = new NearbyBatches()
    function bladeDetail(mesh: T.Mesh, range: number) {
      mesh.geometry.index = range > curvedReach ? straight : blades.index
    }
    function batch({ roots, spans, bounds }: Tile, shape: T.BufferGeometry, material: T.Material, distance: number) {
      const geometry = new T.InstancedBufferGeometry()
      geometry.index = shape.index
      geometry.attributes = { ...shape.attributes }
      geometry.setAttribute('root', new T.InstancedBufferAttribute(new Float32Array(roots), 4))
      geometry.setAttribute('span', new T.InstancedBufferAttribute(new Float32Array(spans), 4))
      geometry.instanceCount = roots.length / 4
      geometry.boundingBox = bounds.expandByScalar(2)
      geometry.boundingSphere = bounds.getBoundingSphere(new T.Sphere())
      const mesh = new T.Mesh(geometry, material)
      mesh.receiveShadow = true
      batches.add({ mesh, reach: distance, bounds, detail: shape === blades ? bladeDetail : undefined })
      return bounds
    }
    const bankMaterials = new Map<number, T.Material>([[ranges[1], materials[1]]])
    for (const bank of Object.values(banks)) {
      const tile: Tile = { roots: [], spans: [], bounds: new T.Box3() }
      plantBank(bank, this.terrain, (x, y, z, height, dx, dy, dz, kind) => {
        tile.roots.push(x, y, z, height)
        tile.spans.push(dx, dy, dz, slots.indexOf(kind))
        tile.bounds.expandByPoint(this.point.set(x, y, z))
        tile.bounds.expandByPoint(this.point.set(x, y + height, z))
      })
      const { reach } = bank
      if (!bankMaterials.has(reach)) bankMaterials.set(reach, meadowMaterial(time, reach))
      batch(tile, reach > 225 ? distantPatch : patch, bankMaterials.get(reach)!, reach)
    }
    for (const [key, tile] of this.tiles) {
      const bounds = batch(tile, patch, materials[key & 1], ranges[key & 1])
      if (!(key & 1)) {
        for (const plume of [false, true]) {
          const stems = fieldFlowers(tile.roots, tile.spans, slots, plume)
          if (!stems) continue
          batches.add({ mesh: stems, reach: 42, bounds })
        }
      }
    }
    for (const tile of this.verge.values()) batch(tile, blades, grass, vergeReach)
    this.verge.clear()
    this.tiles.clear()
    batches.attach(scene)
    const updateGrass = grassRings(scene, time, this.terrain, false)
    const updateHills = grassRings(scene, time, this.hills, true)
    const frustum = new T.Frustum(), clip = new T.Matrix4()
    return (camera: T.Camera) => {
      const eye = camera.position
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      updateGrass(eye, frustum)
      updateHills(eye, frustum)
      // Narrow strips on a steep bank can have a very large bounding
      // sphere. Test the actual tile and submit only its visible detail.
      batches.cull(eye, frustum)
    }
  }
}
