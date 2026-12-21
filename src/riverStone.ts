import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { ambientCaster } from './ambientOcclusion.ts'
import { streamLevel } from './riverbar.ts'
import { cullByBox, transition, type NearbyBatches } from './visibility.ts'

// A weathered block: cut the shoulders on oblique fracture planes before
// rounding the corners. All resolutions evaluate the same continuous form.
export function wornRock(detail: number, phase: number) {
  const sphere = new T.IcosahedronGeometry(1, detail)
  sphere.deleteAttribute('uv')
  sphere.deleteAttribute('normal')
  const g = mergeVertices(sphere)
  const p = g.getAttribute('position')
  const uv = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const power = 2.45 + .62 * Math.sin(phase + .58)
    const radius = (Math.abs(x)**power + Math.abs(y)**power + Math.abs(z)**power)**(-1/power)
    const joint = Math.max(.81*x+.72*y-.37*z, -.74*x+.44*y+.84*z, -.85*z-.56*y-.37*x)
    const seam = .064 * Math.sin(5*x + 3*z + phase) * Math.cos(4*y - z)
    const chip = .022 * Math.sin(14*z + 9*y) * Math.sin(11*x - 7*y + phase)
    const r = .48 * Math.min(radius, 1.12 / Math.max(.1, joint)) * (1 + seam + chip)
    const h = Math.min(r*y, .405 + .062*Math.sin(phase) + .043*x + .018*Math.cos(8*z))
    p.setXYZ(i, r*x + .107*y + .04*z*y, h + .078*z - .039*x, r*z - .053*x*y)
    // Azimuthal projection from above. Its only singularity is buried.
    const scale = Math.acos(T.MathUtils.clamp(y,-1,1)) / Math.max(.001,Math.hypot(x,z))
    uv.push(x*scale, -z*scale)
  }
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
  return g
}

function stoneSurface(map: T.Texture, normalMap: T.Texture) {
  const material = new T.MeshStandardMaterial({ map, normalMap })
  material.onBeforeCompile = shader => {
    const varying = 'varying float freeboard;\n'
    shader.vertexShader = varying + 'attribute vec2 waterline;\n' + shader.vertexShader.replace(
      '#include <uv_vertex>', `
        vec3 delta = mat3(instanceMatrix)*position;
        freeboard = waterline.x + delta.y - waterline.y*delta.z;
        vec3 seed = fract(instanceMatrix[3].xzz * vec3(.471,.839,.0571));
        float bare = step(.41 + .31*step(70.,instanceMatrix[3].y),seed.z);
        float span = min(.145, .047+.024*length(instanceMatrix[0].xyz));
        vec2 tileUV = .5 + (.88-5.8*span)*(seed.xy-.5) + span*uv;
        vMapUv = vNormalMapUv = vec2(.5*(bare+tileUV.x),tileUV.y);
      `).replace('#include <color_vertex>', `
        #include <color_vertex>
        vColor.rgb *= .32 + .75*smoothstep(-.19,.28,position.y);
      `)
    shader.fragmentShader = varying + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        vec4 stone = texture2D(normalMap,vNormalMapUv);
        float wet = 1.-smoothstep(.035,.46,freeboard+.16*(stone.a-.84)+.28*(diffuseColor.g-.13));
        float roughnessFactor = mix(stone.b,.19+.14*stone.b,wet);
        diffuseColor.rgb *= stone.a * mix(vec3(1.),vec3(.39,.44,.49),wet);
      `).replace('#include <normal_fragment_maps>', `
        normal = normalize(tbn * vec3(stone.xy*2.-1.,.79+.41*wet));
      `).replace('#include <opaque_fragment>', `
        float fresnel = pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.);
        outgoingLight += vec3(.18,.26,.33)*wet*(.043+.55*fresnel)*stone.a;
        #include <opaque_fragment>
      `)
  }
  return material
}

type Batch = { transforms: T.Matrix4[], colors: T.Color[], levels: number[], tier: number, variant: number }

// Share the sculpt and material across reaches. Only the two waterline
// coefficients and the usual placement and colour vary per instance.
export function riverRocks(local: NearbyBatches, map: T.Texture, surface: T.Texture) {
  const batches = new Map<number, Batch>()
  const transform = new T.Object3D()
  function add(x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, color: T.Color) {
    const tier = w > 1.65 ? 2 : w > .62 ? 1 : 0
    const variant = tier === 2 ? Math.floor(z * 7.18 + x * 3.13) & 1 : 0
    const key = Math.floor(z / (tier === 2 ? 78 : 42))*8 + tier*2 + variant
    if (!batches.has(key)) batches.set(key,{transforms:[],colors:[],levels:[],tier,variant})
    const batch = batches.get(key)!
    transform.position.set(x,y,z)
    transform.scale.set(w,h,d)
    transform.rotation.set(0,yaw,0)
    transform.updateMatrix()
    batch.transforms.push(transform.matrix.clone())
    batch.colors.push(color)
    batch.levels.push(y - streamLevel(z), (streamLevel(z+1)-streamLevel(z-1))*.5)
  }
  function flush() {
    const material = stoneSurface(map,surface)
    const rocks = [[wornRock(1,0), wornRock(0,0)], [wornRock(3,2), wornRock(1,2)],
      [wornRock(8,.8), wornRock(2,.8)], [wornRock(8,3.8), wornRock(2,3.8)]]
    for (const { transforms, colors, levels, tier, variant } of batches.values()) {
      const reach = [58,125,325][tier]
      const near = [16,34,62][tier]
      const line = new T.InstancedBufferAttribute(new Float32Array(levels),2)
      const [fine, coarse] = rocks[tier+variant].map(source => {
        const g = new T.BufferGeometry()
        g.index = source.index
        g.attributes = { ...source.attributes, waterline: line }
        return g
      })
      const mesh = new T.InstancedMesh(coarse, transition(material,reach), transforms.length)
      transforms.forEach((m,i) => {
        mesh.setMatrixAt(i,m)
        mesh.setColorAt(i,colors[i])
      })
      mesh.castShadow = tier > 0
      mesh.receiveShadow = true
      if (tier > 0) ambientCaster(mesh)
      mesh.computeBoundingBox()
      const bounds = mesh.boundingBox!.expandByScalar(.65)
      mesh.boundingSphere = bounds.getBoundingSphere(new T.Sphere())
      cullByBox(mesh,bounds)
      local.add({ mesh, bounds, reach, detail: (object, range) => {
        object.geometry = range < near ? fine : coarse
      } })
    }
    batches.clear()
  }
  return { add, flush }
}
