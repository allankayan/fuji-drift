import * as T from 'three'

// Keep the large instancing batches, but submit only the small groups of
// fittings in front of the camera. The shadow bake runs first. This is
// restricted to items that never appear in the moving reflection probe.
export function frontageBatches(mesh: T.InstancedMesh, reach: number) {
  const block = 9
  const transform = new T.Matrix4(),
    local = new T.Box3()
  const cells = new Map<number, number>()
  const groups: { bounds: T.Box3; visible: boolean }[] = []
  const group = new Uint16Array(mesh.count)
  const geometry = mesh.geometry
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, transform)
    const p = transform.elements
    const key = Math.floor(p[12] / block) + 1024 * Math.floor(p[14] / block)
    let id = cells.get(key)
    if (id === undefined) {
      id = groups.length
      cells.set(key, id)
      groups.push({ bounds: new T.Box3(), visible: true })
    }
    group[i] = id
    groups[id].bounds.union(local.copy(geometry.boundingBox!).applyMatrix4(transform))
  }

  // Leave room for swaying plants and subpixel jitter. When a cell
  // enters or leaves the view, partition the instances in place. The
  // invisible suffix retains its original colour and transform on the CPU.
  for (const item of groups) item.bounds.expandByScalar(0.49)
  const attributes = [mesh.instanceMatrix, mesh.instanceColor!]
  for (const attr of attributes) attr.setUsage(T.DynamicDrawUsage)
  return function select(eye: T.Vector3, frustum: T.Frustum) {
    let changed = false
    for (const item of groups) {
      const show = frustum.intersectsBox(item.bounds) && item.bounds.distanceToPoint(eye) < reach
      if (show !== item.visible) {
        changed = true
        item.visible = show
      }
    }
    if (!changed) return
    let i = 0,
      end = group.length
    while (i < end) {
      if (groups[group[i]].visible) {
        i++
        continue
      }
      if (!groups[group[--end]].visible) continue
      const cell = group[i]
      group[i] = group[end]
      group[end] = cell
      for (const { array, itemSize: w } of attributes) {
        for (let j = 0; j < w; j++) {
          const value = array[i * w + j]
          array[i * w + j] = array[end * w + j]
          array[end * w + j] = value
        }
      }
      i++
    }
    mesh.count = end
    if (!end) return
    for (const attr of attributes) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, end * attr.itemSize)
      attr.needsUpdate = true
    }
  }
}
