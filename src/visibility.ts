import * as T from 'three'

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
    shader.fragmentShader =
      varying + 'uniform vec2 coverage;\n' +
      shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `
        #include <alphatest_fragment>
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
