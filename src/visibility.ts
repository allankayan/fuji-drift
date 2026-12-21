import { reflectionBatch } from './reflectionBatches.ts'
import type { GrassMap } from './grass.ts'
import { terrainOcclusion } from './terrainOcclusion.ts'
import * as T from 'three'

// All vertices of these static meshes are already in world space. A
// sphere around a long rail or a stand of trees can fill a whole probe
// face even when every vertex lies below it.
const staticBoxes = new WeakMap<T.Mesh, T.Box3>()

// Two index buffers can reference the same set of static vertices. Both
// the full and distant meshes retain the original normals and weathering.
export const indexLevels = new WeakMap<T.Mesh, {
  near: T.BufferGeometry
  far: T.BufferGeometry
  range: (camera: T.PerspectiveCamera) => number
}>()

export function distantIndex(mesh: T.Mesh, index: number[], range: (camera: T.PerspectiveCamera) => number) {
  const near = mesh.geometry
  const far = new T.BufferGeometry()
  far.attributes = { ...near.attributes }
  far.setIndex(index)
  far.boundingBox = near.boundingBox
  indexLevels.set(mesh, {near, far, range})
}

export function cullByBox(mesh: T.Mesh, bounds: T.Box3) {
  staticBoxes.set(mesh, bounds)
  mesh.intersectsFrustum = frustum => frustum.intersectsBox(bounds)
}

// A 256-pixel cube face cannot resolve folded sheet edges. Moving probe
// batches can keep the same transforms and use a cheaper shared mesh.
export const reflectionGeometry = new WeakMap<T.InstancedMesh, T.BufferGeometry>()

// Build after scene assembly, on the first reflection. Keep whole subtrees
// so group visibility, live materials and animated transforms still apply.
// Borrow the original objects or their buffers without reparenting them.
export function reflectionView(scene: T.Scene, layer: number, far?: number) {
  const view = new T.Scene()
  view.matrixAutoUpdate = false
  const batches = new Map<T.InstancedMesh, ReturnType<typeof reflectionBatch>>()
  type Face = {
    origin: T.Vector3
    children: T.Object3D[]
    instances: { source: T.InstancedMesh; mesh: T.InstancedMesh }[]
  }
  const faces: Face[] = []
  const expanded = new T.Frustum()
  const reuse = 6
  const shared: T.Object3D[] = []
  const regions = new Map<number, T.Object3D[]>()
  const cell = (x: number) => Math.floor(x / 64)
  for (const root of scene.children) {
    let included = false
    root.traverse(node => { if (node.layers.isEnabled(layer)) included = true })
    if (!included) continue
    const box = root instanceof T.Mesh && !root.children.length && staticBoxes.get(root)
    if (!far || !box) {
      shared.push(root)
      continue
    }
    // Only the world-space props have static instance transforms. Keep
    // animated groups, small draws and the harbour on their original path.
    if (layer === 1 && root instanceof T.InstancedMesh && root.count >= 16 && root.instanceColor)
      batches.set(root, reflectionBatch(root))
    // A world-aligned 90° cube face extends at most 'far' along either
    // horizontal axis, including its diagonal corners. Round outwards.
    const reach = far + reuse
    for (let z = cell(box.min.z - reach); z <= cell(box.max.z + reach); z++)
      for (let x = cell(box.min.x - reach); x <= cell(box.max.x + reach); x++) {
        const key = x + 1024 * z
        if (!regions.has(key)) regions.set(key, [])
        regions.get(key)!.push(root)
      }
  }
  for (const list of regions.values()) list.push(...shared)
  // A lap passes many thousands of static props. Keep the six sets of
  // matrix and colour buffers only while the probe can reach the batch.
  let active: T.Object3D[] = []
  function activate(candidates: T.Object3D[]) {
    if (active === candidates || !batches.size) return
    const next = new Set(candidates)
    for (const root of active)
      if (root instanceof T.InstancedMesh && !next.has(root)) batches.get(root)?.release()
    for (const face of faces) {
      if (!face?.instances.some(({ source }) => !next.has(source))) continue
      face.origin.x = Infinity
      face.children.length = face.instances.length = 0
    }
    active = candidates
  }
  return (eye: T.Vector3, face?: number, frustum?: T.Frustum) => {
    view.fog = scene.fog
    const candidates = regions.get(cell(eye.x) + 1024 * cell(eye.z)) ?? shared
    activate(candidates)
    if (face === undefined || !frustum) {
      view.children = candidates
      return view
    }
    // Cube cameras translate but never rotate. Inflating each normalised
    // plane covers every eye within the reuse radius, including the near
    // and far planes. The region lookup needs the same extra reach.
    faces[face] ??= { origin: new T.Vector3(Infinity, 0, 0), children: [], instances: [] }
    const cache = faces[face]
    if (cache.origin.distanceToSquared(eye) > reuse * reuse) {
      cache.origin.copy(eye)
      cache.children.length = cache.instances.length = 0
      expanded.copy(frustum)
      for (const plane of expanded.planes) plane.constant += reuse
      for (const root of candidates) {
        const box = root instanceof T.Mesh && !root.children.length && staticBoxes.get(root)
        if (box && !expanded.intersectsBox(box)) continue
        if (root instanceof T.InstancedMesh && batches.has(root)) {
          const mesh = batches.get(root)!(face, expanded)
          if (!mesh.count) continue
          cache.children.push(mesh)
          cache.instances.push({ source: root, mesh })
        } else cache.children.push(root)
      }
    }
    // Stand visibility and the wood detail index can change while the
    // car stays inside this cache, including on an orbit around the car.
    for (const { source, mesh } of cache.instances) {
      mesh.visible = source.visible
      mesh.geometry = reflectionGeometry.get(source) ?? source.geometry
    }
    view.children = cache.children
    return view
  }
}

// Split an indexed Grid after computing normals and any displacement.
// Only the draw ranges and bounds are new. Adjacent runs share the same
// vertices and index buffer, and the original stays intact for picking.
export function splitRibbon(source: T.Mesh, columns: number, rows: number) {
  const parent = source.parent!
  const index = source.geometry.index!
  const attributes = source.geometry.attributes
  const point = new T.Vector3()
  const step = rows * (columns - 1) * 6
  const parts: T.Mesh[] = []
  parent.remove(source)
  for (let start = 0; start < index.count; start += step) {
    const end = Math.min(start + step, index.count)
    const bounds = new T.Box3()
    for (let i = start; i < end; i++)
      bounds.expandByPoint(point.fromBufferAttribute(attributes.position, index.getX(i)))

    const section = new T.BufferGeometry()
    section.attributes = { ...attributes }
    section.setIndex(index)
    section.setDrawRange(start, end - start)
    section.boundingBox = bounds
    section.boundingSphere = bounds.getBoundingSphere(new T.Sphere())
    const part = source.clone(false)
    part.geometry = section
    cullByBox(part, bounds)
    parent.add(part)
    parts.push(part)
  }
  return parts
}

type Batch = {
  mesh: T.Mesh
  bounds: T.Box3
  reach: number
  detail?: (mesh: T.Mesh, distance: number) => void
}

// Each member is a static batch in world space. Keep the whole set in
// the scene for shader warmup, but skip matrix walks through hidden
// regions on every reflection and main camera pass.
class Region extends T.Group {
  zone = new T.Box3()
  batches: Batch[] = []
  override updateMatrixWorld(force?: boolean) {
    if (this.visible || force) super.updateMatrixWorld(force)
  }
}

export class NearbyBatches {
  private regions = new Map<number, Region>()
  private zone = new T.Box3()

  add(batch: Batch) {
    const { mesh, bounds, reach } = batch
    // Group by the centre of each box. The union includes the full
    // footprint plus the material's fade distance in every direction.
    const side = 96
    const x = Math.floor((bounds.min.x + bounds.max.x) / (2 * side))
    const z = Math.floor((bounds.min.z + bounds.max.z) / (2 * side))
    const key = x + 1024 * z
    let region = this.regions.get(key)
    if (!region) {
      region = new Region()
      this.regions.set(key, region)
    }
    region.add(mesh)
    region.zone.union(this.zone.copy(bounds).expandByScalar(reach))
    region.batches.push(batch)
  }

  attach(parent: T.Object3D) {
    for (const region of this.regions.values()) parent.add(region)
  }

  cull(eye: T.Vector3, frustum?: T.Frustum) {
    for (const region of this.regions.values()) {
      region.visible = region.zone.containsPoint(eye)
      if (!region.visible) continue
      for (const { mesh, bounds, reach, detail } of region.batches) {
        const range = bounds.distanceToPoint(eye)
        mesh.visible = range < reach && (!frustum || frustum.intersectsBox(bounds))
        if (mesh.visible && detail) detail(mesh, range)
      }
    }
  }
}

// In the multisampled pass fade the coverage of the mask itself. In the
// lighter temporal pass rotate the threshold with the projection samples.
export const coverage = { value: new T.Vector2() }
// Keep each transition centred on the plant, never its batch. Complementary
// coverage for the distant plant lets both meshes keep normal depth writes.
const variants = new Map<string, T.Material>()
export function transition(source: T.Material, reach: number, distant = false) {
  const key = source.id + '-' + reach + '-' + distant
  const existing = variants.get(key)
  if (existing) return existing
  const material = source.clone()
  const mask = material.alphaTest > 0
  if(mask) material.alphaToCoverage = true
  const prepare = source.onBeforeCompile.bind(source)
  material.customProgramCacheKey = () => source.customProgramCacheKey() + '-transition-' + distant
  material.onBeforeCompile = (shader, renderer) => {
    prepare(shader, renderer)
    shader.uniforms.reach = { value: reach }
    shader.uniforms.coverage = coverage
    const varying = 'varying float detailWeight;\n'
    shader.vertexShader =
      varying +
      'uniform float reach;\n' +
      shader.vertexShader.replace(
        'void main() {',
        `void main() {
        vec3 rootPos=instanceMatrix[3].xyz;
        float randomStart=fract(dot(rootPos.xz,vec2(.7147,.371)));
        float range=distance(cameraPosition,rootPos)/reach;
        detailWeight=smoothstep(.57+.11*randomStart,.9+.1*randomStart,range);
        if(detailWeight ${distant ? '<= 0.' : '>= 1.'}) {
          gl_Position=vec4(2.,2.,2.,1.); return;
        }`
      )
    // Apply the distance fade after each material's own alpha cutoff.
    shader.fragmentShader =
      varying + 'uniform vec2 coverage;\n' +
      shader.fragmentShader.replace(
        '#include <alphahash_fragment>',
        `
        #include <alphahash_fragment>
        ${mask ? 'if (coverage.x>0.) diffuseColor.a *= ' + (distant ? 'detailWeight' : '(1.-detailWeight)') + '; else' : ''}
        {
          float threshold=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837)))+coverage.y);
          if(threshold ${distant ? '>=' : '<'} detailWeight) discard;
        }`
      )
  }
  variants.set(key, material)
  return material
}

// Install after the sunlight bake. The reflection scenes share the same
// meshes, but never inherit occlusion from the chase camera.
export function installTerrainOcclusion(scene: T.Scene, camera: T.PerspectiveCamera, map: GrassMap) {
  const terrain = terrainOcclusion(map)
  let active = false
  let mainPass = false
  scene.traverse(node => {
    if (!(node instanceof T.Mesh)) return
    const box = staticBoxes.get(node)
    if (!box || !node.layers.isEnabled(0)) return
    const hidden = terrain.test(box)
    const levels = indexLevels.get(node)
    node.intersectsFrustum = frustum => {
      if (!frustum.intersectsBox(box) || (active && hidden())) return false
      // Three resolves geometry just after this test. A 256px probe
      // face can use the coarse stone bevels even near the car. The
      // lighting bake runs before installation. Keep the map full size.
      if (levels) {
        const distant = !mainPass || box.distanceToPoint(camera.position) > levels.range(camera)
        node.geometry = scene.fog && distant ? levels.far : levels.near
      }
      return true
    }
  })
  scene.onBeforeRender = (_, __, view) => {
    if (view !== camera || !scene.fog) return
    mainPass = true
    const m = camera.projectionMatrix.elements
    // Include the asymmetric chase framing and subpixel jitter.
    const radius = camera.near * Math.hypot(1, (1 + Math.abs(m[8])) / m[0], (1 + Math.abs(m[9])) / m[5])
    active = terrain.begin(camera.position, radius)
  }
  scene.onAfterRender = () => { active = mainPass = false }
}
