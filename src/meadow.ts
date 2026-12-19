import * as T from 'three'
import { vergeArt } from './materials.ts'
import { GrassMap, grassUniforms, grassVertex, landStep } from './grass.ts'
import { type Cover } from './planting.ts'

// Atlas order, left to right. Crop each slot down to the painted blade tips
// and stem bases so all species share the same pivot at ground level.
const slots: Cover[] = ['grass', 'sedge', 'plume', 'leaves', 'daisy', 'buttercup', 'puff', 'blue']
type Ring = { grid: T.DataTexture; origin: T.Vector3; layout: T.Vector3 }
function meadowMaterial(time: { value: number }, reach: number, ring?: Ring) {
  const material = new T.MeshLambertMaterial({
    map: vergeArt,
    side: T.DoubleSide,
    alphaTest: 0.39,
    alphaToCoverage: true
  })
  material.customProgramCacheKey = () => (ring ? 'continuous-grass' : 'planted-meadow')
  material.onBeforeCompile = shader => {
    shader.uniforms.windTime = time
    shader.uniforms.reach = { value: reach }
    if (ring) {
      shader.uniforms.groundGrid = { value: ring.grid }
      shader.uniforms.gridOrigin = { value: ring.origin }
      shader.uniforms.ring = { value: ring.layout }
    }
    shader.vertexShader =
      `
      uniform float windTime, reach;
      ${ring ? grassUniforms : 'attribute vec4 root, span;'}
      varying vec3 tint;
      varying float flower;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      ${ring ? grassVertex : ''}
      float slot = span.w;
      flower = step(4.,slot);
      vec2 cell = vec2(mod(slot,2.),floor(slot*.5));
      float bottom = slot < 2. ? 475. : (slot < 4. ? 462. : 486.);
      float top = slot == 0. ? 125. : (slot == 3. ? 68. : 3.);
      vMapUv = (cell + vec2(.006+.988*uv.x, mix(bottom,top,uv.y)/512.)) * vec2(.5,.25);
      vMapUv.y = 1.-vMapUv.y;

      // Bend the patch in plan and lean its upper blades out from the roots.
      // Shared gusts cross the slope, with a faster ripple at the tips.
      float eyeDistance = distance(cameraPosition,root.xyz);
      float fade = 1.-smoothstep(.61*reach,reach,eyeDistance);
      float h = root.w * fade;
      float t = uv.y;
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

      float light = .92+.17*sin(root.x*.81+root.z*.47)+.10*gust;
      tint = mix(vec3(.26,.39,.42),vec3(1.18,1.1,.94),smoothstep(.0,.84,t))*light;
      // Distant clumps lose contrast as their blades merge into the slope.
      tint = mix(tint,vec3(.95,1.,.92),.69*smoothstep(32.,155.,eyeDistance));
      tint = mix(tint,vec3(1.25,1.2,1.13),flower*t);
      ${ring ? 'tint *= mix(vec3(.52,.72,.68),vec3(1.26,1.05,.82),smoothstep(.15,.64,surface.y));' : ''}
    `
      )
    shader.fragmentShader =
      'varying vec3 tint; varying float flower;\n' +
      shader.fragmentShader
        .replace(
          '#include <alphatest_fragment>',
          `
        // The soft seed heads and petals have a translucent fringe.
        diffuseColor.a = smoothstep(.34+.26*flower,.61+.24*flower,diffuseColor.a);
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
        reflectedLight.directDiffuse *= vec3(1.32,1.18,1.08);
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
  for (const [spacing, reach] of [
    [0.23, 16],
    [0.41, 40],
    [0.72, 91],
    [1.24, 182],
    [2.5, 340],
    [5, 615]
  ]) {
    const count = 2 * (Math.ceil(reach / spacing) + 1)
    const geometry = new T.InstancedBufferGeometry()
    geometry.index = plane.index
    geometry.attributes = { ...plane.attributes }
    geometry.instanceCount = count * count
    const layout = new T.Vector3(spacing, count, previous)
    const mesh = new T.Mesh(geometry, meadowMaterial(time, reach, { grid, origin, layout }))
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
  readonly terrain = new GrassMap(-240, -240, landStep, 769, 481)
  readonly hills = new GrassMap(-1196, -1140, 20, 193, 105)
  private point = new T.Vector3()
  private seed = 92

  add(x: number, z: number, kind: Cover, height: number, level?: number, contour?: number) {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    const angle = contour ?? this.seed * ((2 * Math.PI) / 4294967296)
    const w = height * (kind === 'grass' ? 2.42 : kind === 'plume' ? 1.36 : 1.68)
    const dx = Math.cos(angle) * w,
      dz = Math.sin(angle) * w
    const y = level ?? this.terrain.elevation(x, z)
    const dy =
      level === undefined
        ? this.terrain.elevation(x + dx * 0.5, z + dz * 0.5) -
          this.terrain.elevation(x - dx * 0.5, z - dz * 0.5)
        : 0
    if (Math.abs(dy) > w * 1.25) return
    // Batch the raised walls and terraces separately for a longer view distance.
    const key = 2 * (Math.floor(x / 48) + Math.floor(z / 48) * 1024) + Number(level !== undefined)
    if (!this.tiles.has(key)) this.tiles.set(key, { roots: [], spans: [], bounds: new T.Box3() })
    const tile = this.tiles.get(key)!
    tile.roots.push(x, y, z, height)
    tile.spans.push(dx, dy, dz, slots.indexOf(kind))
    // A lower crossing fan gives the sparse fringe volume when viewed end on.
    if ((kind === 'grass' || kind === 'sedge') && level === undefined) {
      const slope =
        this.terrain.elevation(x + dz * 0.34, z - dx * 0.34) -
        this.terrain.elevation(x - dz * 0.34, z + dx * 0.34)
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
    const ranges = [116, 365]
    const materials = ranges.map(distance => meadowMaterial(time, distance))
    const patch = new T.PlaneGeometry(1, 1, 3, 2)
    // Use the same upward normal for shadow bias on both sides.
    const normals = patch.attributes.normal
    for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0)
    const meshes: { mesh: T.Mesh; distance: number }[] = []
    for (const [key, { roots, spans, bounds }] of this.tiles) {
      const geometry = new T.InstancedBufferGeometry()
      geometry.index = patch.index
      geometry.attributes = { ...patch.attributes }
      geometry.setAttribute('root', new T.InstancedBufferAttribute(new Float32Array(roots), 4))
      geometry.setAttribute('span', new T.InstancedBufferAttribute(new Float32Array(spans), 4))
      geometry.instanceCount = roots.length / 4
      geometry.boundingSphere = bounds.expandByScalar(2).getBoundingSphere(new T.Sphere())
      const mesh = new T.Mesh(geometry, materials[key & 1])
      mesh.receiveShadow = true
      scene.add(mesh)
      meshes.push({ mesh, distance: ranges[key & 1] })
    }
    this.tiles.clear()
    const updateGrass = grassRings(scene, time, this.terrain, false)
    const updateHills = grassRings(scene, time, this.hills, true)
    return (eye: T.Vector3) => {
      updateGrass(eye)
      updateHills(eye)
      for (const { mesh, distance } of meshes)
        mesh.visible = mesh.geometry.boundingSphere!.distanceToPoint(eye) < distance
    }
  }
}
