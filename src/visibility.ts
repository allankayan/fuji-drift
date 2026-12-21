import * as T from 'three'

// All vertices of these static meshes are already in world space. A
// sphere around a long rail or a stand of trees can fill a whole probe
// face even when every vertex lies below it.
const staticBoxes = new WeakMap<T.Mesh, T.Box3>()
export function cullByBox(mesh: T.Mesh, bounds: T.Box3) {
  staticBoxes.set(mesh, bounds)
  mesh.intersectsFrustum = frustum => frustum.intersectsBox(bounds)
}

// Build after scene assembly, on the first reflection. Keep whole subtrees
// so group visibility, live materials and animated transforms still apply.
// The views borrow references only. Reparenting would break the main pass.
export function reflectionView(scene: T.Scene, layer: number, far?: number) {
  const view = new T.Scene()
  view.matrixAutoUpdate = false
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
    // A world-aligned 90° cube face extends at most 'far' along either
    // horizontal axis, including its diagonal corners. Round outwards.
    for (let z = cell(box.min.z - far); z <= cell(box.max.z + far); z++)
      for (let x = cell(box.min.x - far); x <= cell(box.max.x + far); x++) {
        const key = x + 1024 * z
        if (!regions.has(key)) regions.set(key, [])
        regions.get(key)!.push(root)
      }
  }
  for (const list of regions.values()) list.push(...shared)
  return (eye: T.Vector3) => {
    view.fog = scene.fog
    view.children = regions.get(cell(eye.x) + 1024 * cell(eye.z)) ?? shared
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
