import * as T from 'three'

// Whole stands can switch index buffers once every trunk has finished
// collapsing its extra edges. Keep the rings at roots and branch sockets.
export const woodRange = 102
export function coarseWood(fine: T.BufferGeometry, sides: number, rings: number[]) {
  const count = fine.attributes.position.count
  const destination: number[] = []
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / (sides + 1)), side = i % (sides + 1)
    const ring = rings.reduce((a, b) => Math.abs(row - a) <= Math.abs(row - b) ? a : b)
    destination.push(ring * (sides + 1) + side - side % 2)
  }
  for (const name of ['position', 'normal', 'uv']) {
    const source = fine.getAttribute(name) as T.BufferAttribute
    const target = source.clone()
    destination.forEach((to, i) => target.copyAt(i, source, to))
    fine.setAttribute('far_' + name, target)
  }
  const coarse = new T.BufferGeometry()
  coarse.attributes = { ...fine.attributes }
  const faces = fine.index!.array, indices: number[] = []
  for (let i = 0; i < faces.length; i += 3) {
    const a = destination[faces[i]], b = destination[faces[i + 1]], c = destination[faces[i + 2]]
    if (a !== b && b !== c && a !== c) indices.push(a, b, c)
  }
  coarse.setIndex(indices)
  return coarse
}

export function woodMaterial(source: T.Material) {
  const material = source.clone()
  material.customProgramCacheKey = () => source.customProgramCacheKey() + '-tree-wood'
  material.onBeforeCompile = (shader, renderer) => {
    source.onBeforeCompile(shader, renderer)
    shader.vertexShader = 'attribute vec3 far_position, far_normal; attribute vec2 far_uv;\n' +
      shader.vertexShader.replace('#include <uv_vertex>', `
        float shrink = smoothstep(56.,${woodRange}.,distance(cameraPosition,instanceMatrix[3].xyz));
        #include <uv_vertex>
        vMapUv = mix(vMapUv,(mapTransform * vec3(far_uv,1.)).xy,shrink);
      `).replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        objectNormal = mix(objectNormal,far_normal,shrink);
      `).replace('#include <begin_vertex>', `
        #include <begin_vertex>
        transformed = mix(transformed,far_position,shrink);
      `)
  }
  return material
}
