import { bladeFan, bladeMaterial, type Ring } from './blades.ts'
import { vergeFlowers } from './wildflowers.ts'
import { canopyShade, shadeGLSL, leafShadows } from './light.ts'
import * as T from 'three'
import { reeds, seedGrass, vergeArt, weeds } from './materials.ts'
import { GrassMap, grassCells, grassUniforms, grassVertex, landStep } from './grass.ts'
import { type Cover } from './planting.ts'

// Atlas order, left to right. Crop each slot down to the painted blade tips
// and stem bases so all species share the same pivot at ground level.
const slots: Cover[] = ['grass', 'sedge', 'plume', 'leaves', 'daisy', 'buttercup', 'puff', 'blue']
const vergeReach = 33
function meadowMaterial(time: { value: number }, reach: number, ring?: Ring) {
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
    shader.uniforms.windTime = time
    shader.uniforms.reach = { value: reach }
    if (ring) {
      shader.uniforms.weeds = { value: seedGrass }
      shader.uniforms.groundGrid = { value: ring.grid }
      shader.uniforms.gridOrigin = { value: ring.origin }
      shader.uniforms.ring = { value: ring.layout }
    } else shader.uniforms.weeds = { value: weeds }
    shader.vertexShader =
      `
      ${shadeGLSL}
      uniform float windTime, reach;
      ${ring ? grassUniforms : 'attribute vec4 root, span;'}
      varying vec3 tint;
      varying float flower;
      varying float herb;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      ${ring ? grassVertex : ''}
      ${
        ring
          ? `
      // The irregular seed heads and daisy patches occupy separate cells.
      flower = span.w;
      float start=flower>.5 ? .47 : .006;
      float stop=flower>.5 ? .993 : .463;
      vMapUv = vec2(mix(start,stop,uv.x), .154+.797*uv.y);
      // Tufts with a denser basal layer hold their coverage into the
      // distance. Shorter than the surrounding wind-blown seed heads.
      herb=step(.803-.093*drift,fract(seed.z*6.92+seed.x*1.72));
      if(herb>.5) {
        vMapUv = vec2(.5*flower+.006+.488*uv.x, .113+.678*uv.y);
        root.w*=.76+.14*seed.y;
        span.xyz*=1.24;
      }
      `
          : `
      float slot = span.w;
      flower = step(4.,slot);
      herb = step(8.,slot);
      vec2 cell = vec2(mod(slot,2.),floor(slot*.5));
      float bottom = slot < 4. ? 462. : 486.;
      float top = 15.;
      vMapUv = (cell + vec2(.006+.988*uv.x, mix(bottom,top,uv.y)/512.)) * vec2(.5,.25);
      if (herb > 0.) {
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
      float fade = 1.-smoothstep(.61*reach,reach,eyeDistance);
      float shade = shelter(root.xz);
      float h = root.w * fade * (1.-.61*shade);
      float t = uv.y;
      ${ring ? 'span.xyz *= (.51+.49*fade)*(1.-.25*shade);' : ''}
      vec3 transformed = root.xyz + span.xyz * position.x;
      vec2 across = vec2(-span.z,span.x);
      ${
        ring
          ? 'transformed.xz += normalize(across)*t*h*.34;'
          : 'transformed.xz += across * (.13*t*fade - .56*position.x*position.x);'
      }
      float gust = sin(dot(transformed.xz,vec2(.34,.22))-1.85*windTime);
      float ripple = sin(dot(transformed.xz,vec2(1.7,-1.1))-3.2*windTime);
      transformed.xz += vec2(.86,.5)*h*t*t*(.14*gust+.053*ripple);
      transformed.y += (t-.095)*h - .036;

      float patchLight = sin(root.x*.91 + root.z*.51) + .68*cos(root.z*1.12-root.x*.47);
      float light = .81 + .26*patchLight + .12*gust;
      tint = mix(vec3(.12,.18,.16),vec3(1.16,1.24,.82),smoothstep(.0,.84,t))*light;
      // Distant clumps lose contrast as their blades merge into the slope.
      tint = mix(tint,vec3(.95,1.,.92),.69*smoothstep(32.,155.,eyeDistance));
      tint = mix(tint,vec3(1.55,1.51,1.38),flower*t);
      tint *= (1.-.64*shade)*mix(vec3(.69,.85,.77),vec3(1.18,1.,.83),smoothstep(-1.5,1.5,patchLight));
      ${ring ? 'tint *= mix(vec3(.52,.72,.68),vec3(1.26,1.05,.82),smoothstep(.15,.64,surface.y));' : ''}
    `
      )
    shader.fragmentShader =
      'varying vec3 tint; varying float flower;\n' +
      'uniform sampler2D weeds; varying float herb;\n' +
      shader.fragmentShader
        .replace('#include <map_fragment>', `
          diffuseColor *= herb > 0. ? texture2D(weeds, vMapUv) : texture2D(map, vMapUv);
        `)
        .replace(
          '#include <alphatest_fragment>',
          `
        ${
          ring
            ? `
        diffuseColor.a = smoothstep(.043+.2*herb,.41+.36*herb,diffuseColor.a);
        diffuseColor.rgb *= mix(vec3(.79,.94,.84),vec3(.86,1.01,.92),herb);
        `
            : `
        if (herb > 0.) {
          // Keep the fine stems of clover and mugwort through the first mip levels.
          diffuseColor.a = smoothstep(.09,.55,diffuseColor.a);
          diffuseColor.rgb *= vec3(.91,.99,.89);
        } else {
          float fringe = smoothstep(.15,.43,diffuseColor.b);
          diffuseColor.a = smoothstep(.59,.94,diffuseColor.a-.45*fringe*(1.-.73*flower));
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
        normal = mat3(viewMatrix)*vec3(0.,1.,0.);
      `
        )
        .replace(
          '#include <lights_fragment_end>',
          `
        #include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= vec3(.79,.91,1.25);
        reflectedLight.directDiffuse *= vec3(1.14,1.08,1.02);
      `
        )
  }
  return material
}

type Tile = { roots: number[]; spans: number[]; bounds: T.Box3 }

// Blend between increasingly wide grass patches. No per-frame CPU planting
// or instance uploads are needed, even when jumping to a distant camera.
function grassRings(scene: T.Scene, time: { value: number }, map: GrassMap, outer: boolean) {
  const grid = new T.DataTexture(map.data, map.width, map.height, T.RGBAFormat, T.FloatType)
  grid.needsUpdate = true
  const origin = new T.Vector3(map.x, map.z, map.step)
  const plane = new T.PlaneGeometry()
  for (let i = 0; i < 4; i++) plane.attributes.normal.setXYZ(i, 0, 1, 0)
  const meshes: { mesh: T.Mesh; reach: number }[] = []
  let previous = 0
  for (const [spacing, reach, fan] of [
    [0.218, 15, bladeFan(9, true)],
    [0.41, 34, bladeFan(7, false)],
    [0.83, 72, bladeFan(6, false)],
    [1.73, 139, plane],
    [3.8, 225, plane]
  ] as const) {
    const offsets = new T.InstancedBufferAttribute(grassCells(spacing, reach), 2)
    const geometry = new T.InstancedBufferGeometry()
    geometry.index = fan.index
    geometry.attributes = { ...fan.attributes }
    geometry.setAttribute('cellOffset', offsets)
    geometry.instanceCount = offsets.count
    const layout = new T.Vector2(spacing, previous)
    const material = fan === plane ? meadowMaterial : bladeMaterial
    const mesh = new T.Mesh(geometry, material(time, reach, { grid, origin, layout }))
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    scene.add(mesh)
    meshes.push({ mesh, reach })
    previous = reach
  }
  return (eye: T.Vector3) => {
    const edge = Math.min(eye.x + 240, 1680 - eye.x, eye.z + 240, 960 - eye.z)
    for (const { mesh, reach } of meshes) mesh.visible = eye.y < reach + map.highest && (!outer || edge < reach)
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
    if (kind === 'daisy' && seed < .37) slot = 10
    if (slot === 10) height *= .62
    const grass = slot === 0 || slot === 1
    const aspect = slot === 10 ? 2.64 : grass ? 1.74 + .62 * seed : kind === 'plume' ? 1.36 : 1.68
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
    const size = grass ? 12 : 48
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
    const fieldFlowers = vergeFlowers(time)
    const blades = bladeFan(17, true)
    const grass = bladeMaterial(time, vergeReach)
    // Subdivision lets the blade tips bend independently of their roots.
    const patch = new T.PlaneGeometry(1, 1, 2, 2)
    // Use the same upward normal for shadow bias on both sides.
    const normals = patch.attributes.normal
    for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0)
    const meshes: { mesh: T.Mesh; distance: number; bounds: T.Sphere }[] = []
    function batch({ roots, spans, bounds }: Tile, shape: T.BufferGeometry, material: T.Material, distance: number) {
      const geometry = new T.InstancedBufferGeometry()
      geometry.index = shape.index
      geometry.attributes = { ...shape.attributes }
      geometry.setAttribute('root', new T.InstancedBufferAttribute(new Float32Array(roots), 4))
      geometry.setAttribute('span', new T.InstancedBufferAttribute(new Float32Array(spans), 4))
      geometry.instanceCount = roots.length / 4
      geometry.boundingSphere = bounds.expandByScalar(2).getBoundingSphere(new T.Sphere())
      const mesh = new T.Mesh(geometry, material)
      mesh.receiveShadow = true
      scene.add(mesh)
      meshes.push({ mesh, distance, bounds: geometry.boundingSphere })
      return geometry.boundingSphere
    }
    for (const [key, tile] of this.tiles) {
      const bounds = batch(tile, patch, materials[key & 1], ranges[key & 1])
      if (!(key & 1)) {
        const stems = fieldFlowers(tile.roots, tile.spans, slots)
        if (stems) {
          scene.add(stems)
          meshes.push({ mesh: stems, distance: 54, bounds })
        }
      }
    }
    for (const tile of this.verge.values()) batch(tile, blades, grass, vergeReach)
    this.verge.clear()
    this.tiles.clear()
    const updateGrass = grassRings(scene, time, this.terrain, false)
    const updateHills = grassRings(scene, time, this.hills, true)
    return (eye: T.Vector3) => {
      updateGrass(eye)
      updateHills(eye)
      for (const { mesh, distance, bounds } of meshes) mesh.visible = bounds.distanceToPoint(eye) < distance
    }
  }
}
