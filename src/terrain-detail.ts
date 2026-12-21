import { ambientReceiver } from './ambientOcclusion.ts'
import { cullByBox, distantIndex } from './visibility.ts'
import type * as T from 'three'

// Collapse flat 2x2 patches seen across the valley. Keep every tile edge
// and every significant break in grade, so adjacent levels always join.
// Midpoint tests depend only on the shared edge, never on its neighbours.
export function distantIndices(positions: ArrayLike<number>, stride: number) {
  const indices: number[] = []
  const height = (i: number) => positions[3 * i + 1]
  function kink(a: number, b: number) {
    return Math.abs(height((a + b) / 2) - (height(a) + height(b)) / 2) > 0.13
  }
  for (let z = 0; z < stride - 1; z += 2)
    for (let x = 0; x < stride - 1; x += 2) {
      const a = z * stride + x,
        b = a + 2,
        c = b + 2 * stride,
        d = c - 2
      const top = !z || kink(a, b)
      const right = x === stride - 3 || kink(b, c)
      const bottom = z === stride - 3 || kink(c, d)
      const left = !x || kink(d, a)
      if (!top && !right && !bottom && !left && !kink(a, c)) {
        indices.push(a, d, c, a, c, b)
        continue
      }
      const center = (a + c) / 2
      function fan(i: number, j: number, split: boolean) {
        const mid = (i + j) / 2
        if (split) indices.push(i, mid, center, mid, j, center)
        else indices.push(i, j, center)
      }
      fan(a, d, left)
      fan(d, c, bottom)
      fan(c, b, right)
      fan(b, a, top)
    }
  return indices
}

// Every square terrain grid has the same fine topology. Share that
// immutable buffer across tiles, retaining a custom index for each
// distant silhouette. Neither level needs a vertex upload when switching.
const regular = new Map<number, T.BufferAttribute>()
export function terrainDetail(tile: T.Mesh, stride: number) {
  const g = tile.geometry
  ambientReceiver(tile)
  if (!regular.has(stride)) regular.set(stride,g.index!)
  g.setIndex(regular.get(stride)!)
  g.computeBoundingBox()
  cullByBox(tile, g.boundingBox!)
  distantIndex(tile, distantIndices(g.attributes.position.array, stride), () => 420)
}
