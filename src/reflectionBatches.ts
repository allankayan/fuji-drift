import * as T from 'three'

// Keep the proxy geometry and materials shared with the main pass. Only
// instance transforms and colours are compacted, in their original order.
export function reflectionBatch(source: T.InstancedMesh) {
  const box = new T.Box3(), matrix = new T.Matrix4(), tint = new T.Color()
  const bounds = new Float32Array(6 * source.count)
  const geometry = source.geometry
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  for (let i = 0; i < source.count; i++) {
    source.getMatrixAt(i, matrix)
    // Keep the full movement allowance used by the static prop batches.
    box.copy(geometry.boundingBox!).applyMatrix4(matrix).expandByScalar(.24)
    box.min.toArray(bounds, i * 6)
    box.max.toArray(bounds, i * 6 + 3)
  }

  const faces: T.InstancedMesh[] = []
  function collect(face: number, frustum: T.Frustum) {
    if (!faces[face]) {
      const mesh = new T.InstancedMesh(source.geometry, source.material, source.count)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.setColorAt(0, tint)
      mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
      mesh.layers.set(1)
      mesh.receiveShadow = source.receiveShadow
      mesh.onBeforeRender = source.onBeforeRender
      mesh.boundingSphere = source.boundingSphere
      mesh.matrixAutoUpdate = false
      mesh.intersectsFrustum = source.intersectsFrustum
      faces[face] = mesh
    }
    const mesh = faces[face]
    mesh.count = 0
    for (let i = 0; i < source.count; i++) {
      box.min.fromArray(bounds, i * 6)
      box.max.fromArray(bounds, i * 6 + 3)
      if (!frustum.intersectsBox(box)) continue
      source.getMatrixAt(i, matrix)
      source.getColorAt(i, tint)
      mesh.setMatrixAt(mesh.count, matrix)
      mesh.setColorAt(mesh.count++, tint)
    }
    for (const attr of [mesh.instanceMatrix, mesh.instanceColor!]) {
      attr.clearUpdateRanges()
      if (!mesh.count) continue
      attr.addUpdateRange(0, mesh.count * attr.itemSize)
      attr.needsUpdate = true
    }
    return mesh
  }
  // Free only the per-face attributes. Bounds, materials and geometry are
  // shared with the source or used again on the next visit to this cell.
  collect.release = () => {
    for (const mesh of faces) mesh?.dispose()
    faces.length = 0
  }
  return collect
}
