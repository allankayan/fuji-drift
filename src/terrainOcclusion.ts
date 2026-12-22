import type { Box3, Vector3 } from 'three'
import type { GrassMap } from './grass.ts'

// Every triangle at either terrain detail level stays inside one 2x2
// patch. Its lowest vertex bounds the surface from below, even when a
// distant patch drops its midpoint. Build overlapping power-of-two
// rectangles so four lookups give the minimum of any patch rectangle.
export function terrainMinimum(map: GrassMap) {
  const width = (map.width - 1) / 2, height = (map.height - 1) / 2
  const side = map.step * 2
  const tables: Float32Array[][] = []
  for (let h = 1; h <= height; h *= 2) {
    const row: Float32Array[] = []
    for (let w = 1; w <= width; w *= 2) {
      // Only store origins where the whole w × h rectangle fits. The
      // half-width table used to build this one has a longer row.
      const columns = width - w + 1
      const table = new Float32Array(columns * (height - h + 1))
      const prior = w > 1 ? row[row.length - 1] : tables[tables.length - 1]?.[0]
      const priorColumns = w > 1 ? width - w / 2 + 1 : width
      const offset = w > 1 ? w / 2 : width * h / 2
      for (let j = 0; j <= height - h; j++)
        for (let i = 0; i < columns; i++) {
          const k = j * columns + i
          if (prior) {
            const p = j * priorColumns + i
            table[k] = Math.min(prior[p], prior[p + offset])
          } else {
            let low = Infinity
            for (let y = 0; y <= 2; y++)
              for (let x = 0; x <= 2; x++)
                low = Math.min(low, map.data[4 * ((2 * j + y) * map.width + 2 * i + x)])
            table[k] = low
          }
        }
      row.push(table)
    }
    tables.push(row)
  }
  return (x0: number, z0: number, x1: number, z1: number) => {
    const left = Math.floor((x0 - map.x) / side), top = Math.floor((z0 - map.z) / side)
    const right = Math.floor((x1 - map.x) / side), bottom = Math.floor((z1 - map.z) / side)
    if (left < 0 || top < 0 || right >= width || bottom >= height) return -Infinity
    const u = 31 - Math.clz32(right - left + 1), v = 31 - Math.clz32(bottom - top + 1)
    const t = tables[v][u]
    const columns = width - (1 << u) + 1
    const a = top * columns + left, b = a + right - left + 1 - (1 << u)
    const d = (bottom - top + 1 - (1 << v)) * columns
    return Math.min(t[a], t[b], t[a + d], t[b + d])
  }
}

export function terrainOcclusion(map: GrassMap) {
  const minimum = terrainMinimum(map)
  const side = map.step * 2
  const cuts = [.02, .04, .065, .1, .15, .22, .31, .42, .55, .68, .8, .91]
  let x = 0, z = 0, y = 0, cell = 0
  // Only cull when the near plane is entirely above the fine ground.
  // Map and out-of-bounds cameras use the ordinary frustum test.
  function begin(eye: Vector3, radius: number) {
    const l = Math.floor((eye.x - radius - map.x) / map.step)
    const t = Math.floor((eye.z - radius - map.z) / map.step)
    const r = Math.ceil((eye.x + radius - map.x) / map.step)
    const b = Math.ceil((eye.z + radius - map.z) / map.step)
    if (l < 0 || t < 0 || r >= map.width || b >= map.height || eye.y >= map.highest) return false
    for (let j = t; j <= b; j++)
      for (let i = l; i <= r; i++)
        if (map.data[4 * (j * map.width + i)] >= eye.y - radius - .05) return false
    const i = Math.floor((eye.x - map.x) / side), j = Math.floor((eye.z - map.z) / side)
    cell = i + j * map.width
    x = map.x + i * side
    z = map.z + j * side
    y = eye.y
    return true
  }

  // At a fixed fraction t, all segments from this camera cell to the
  // batch cross the rectangle below. If even the highest ray lies below
  // its lowest terrain, the entire batch is hidden. Solve for eye height
  // once and reuse it during turns and vertical camera motion.
  function ceiling({ min, max }: Box3) {
    let limit = -Infinity
    for (const t of cuts) {
      const s = 1 - t
      const floor = minimum(s * x + t * min.x, s * z + t * min.z,
        s * (x + side) + t * max.x, s * (z + side) + t * max.z)
      limit = Math.max(limit, (floor - .25 - t * max.y) / s)
    }
    return limit
  }
  function test(bounds: Box3) {
    let last = -1, limit = -Infinity
    return () => {
      if (last !== cell) {
        last = cell
        limit = ceiling(bounds)
      }
      return y < limit
    }
  }
  return { begin, test }
}
