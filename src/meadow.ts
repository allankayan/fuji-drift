import * as T from 'three'
import { vergeArt } from './materials.ts'
import { ground, lerp } from './map.ts'
import { type Cover } from './planting.ts'

// Atlas order, left to right. Crop each slot down to the painted blade tips
// and stem bases so all species share the same pivot at ground level.
const slots: Cover[] = ['grass', 'sedge', 'plume', 'leaves', 'daisy', 'buttercup', 'puff', 'blue']
function meadowMaterial(time: { value: number }, reach: number) {
  const material = new T.MeshLambertMaterial({
    map: vergeArt,
    side: T.DoubleSide,
    alphaTest: 0.39,
    alphaToCoverage: true
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.windTime = time
    shader.uniforms.reach = { value: reach }
    shader.vertexShader =
      `
      uniform float windTime, reach;
      attribute vec4 root;
      attribute vec4 span;
      varying vec3 tint;
      varying float flower;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      float slot = span.w;
      flower = step(4.,slot);
      vec2 cell = vec2(mod(slot,2.),floor(slot*.5));
      float bottom = slot < 2. ? 475. : (slot < 4. ? 462. : 486.);
      float top = slot == 0. ? 125. : (slot == 3. ? 68. : 3.);
      vMapUv = (cell + vec2(.006+.988*uv.x, mix(bottom,top,uv.y)/512.)) * vec2(.5,.25);
      vMapUv.y = 1.-vMapUv.y;

      // Bend the patch in plan and lean its upper blades out from the roots.
      // Shared gusts cross the slope, with a faster ripple at the tips.
      float fade = 1.-smoothstep(.61*reach,reach,distance(cameraPosition,root.xyz));
      float h = root.w * fade;
      float t = uv.y;
      vec3 transformed = root.xyz + span.xyz * position.x;
      vec2 across = vec2(-span.z,span.x);
      transformed.xz += across * (.13*t*fade - .56*position.x*position.x);
      float gust = sin(dot(transformed.xz,vec2(.34,.22))-1.85*windTime);
      float ripple = sin(dot(transformed.xz,vec2(1.7,-1.1))-3.2*windTime);
      transformed.xz += vec2(.86,.5)*h*t*t*(.14*gust+.053*ripple);
      transformed.y += (t-.095)*h - .036;

      float light = .92+.17*sin(root.x*.81+root.z*.47)+.10*gust;
      tint = mix(vec3(.26,.39,.42),vec3(1.18,1.1,.94),smoothstep(.0,.84,t))*light;
      tint = mix(tint,vec3(1.25,1.2,1.13),flower*t);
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

// Sample the two triangles actually drawn by the landscape grid. On the
// switchbacks the smooth road grade can be well above or below that mesh.
export const landStep = 2.5
function terrainSampler() {
  const heights = new Map<number, number>()
  function vertex(i: number, j: number) {
    const key = i + j * 1024
    if (!heights.has(key)) heights.set(key, ground(i * landStep, j * landStep))
    return heights.get(key)!
  }
  return (x: number, z: number) => {
    const i = Math.floor(x / landStep),
      j = Math.floor(z / landStep)
    const u = x / landStep - i,
      v = z / landStep - j
    const a = vertex(i, j),
      b = vertex(i + 1, j + 1)
    return u > v
      ? lerp(a, b, v) + (u - v) * (vertex(i + 1, j) - a)
      : lerp(a, b, u) + (v - u) * (vertex(i, j + 1) - a)
  }
}

export class GroundCover {
  private tiles = new Map<number, Tile>()
  private sample = terrainSampler()
  private point = new T.Vector3()
  private seed = 92

  add(x: number, z: number, kind: Cover, height: number, level?: number) {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    const angle = this.seed * ((2 * Math.PI) / 4294967296)
    const w = height * (kind === 'grass' ? 2.42 : kind === 'plume' ? 1.36 : 1.68)
    const dx = Math.cos(angle) * w,
      dz = Math.sin(angle) * w
    const y = level ?? this.sample(x, z)
    const dy =
      level === undefined
        ? this.sample(x + dx * 0.5, z + dz * 0.5) - this.sample(x - dx * 0.5, z - dz * 0.5)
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
      const slope = this.sample(x + dz * 0.34, z - dx * 0.34) - this.sample(x - dz * 0.34, z + dx * 0.34)
      if (Math.abs(slope) < w * 0.85) {
        tile.roots.push(x, y, z, height * 0.83)
        tile.spans.push(dz * 0.68, slope, -dx * 0.68, kind === 'grass' ? 1 : 0)
      }
    }
    tile.bounds.expandByPoint(this.point.set(x, y, z))
  }

  build(scene: T.Scene, time: { value: number }) {
    // High terraces and wall caps remain visible across the valley.
    const ranges = [116, 205]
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
    this.sample = terrainSampler()
    return (eye: T.Vector3) => {
      for (const { mesh, distance } of meshes)
        mesh.visible = mesh.geometry.boundingSphere!.distanceToPoint(eye) < distance
    }
  }
}
