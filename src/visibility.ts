import * as T from 'three'

type Batch = {
  mesh: T.Mesh
  bounds: T.Box3
  reach: number
  detail?: (mesh: T.Mesh, distance: number) => void
}

// Each member is a static batch in world space. Keep the whole set in
// the scene for shader warmup, but skip matrix walks through hidden
// regions on every reflection, mirror and main camera pass.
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
