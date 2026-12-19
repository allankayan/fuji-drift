import * as T from 'three'

export const V = T.Vector3
export const random = () => T.MathUtils.seededRandom()
export const pick = <A>(list: A[]) => list[Math.floor(random() * list.length)]
export const color = (hex: number, brightness = 1) => new T.Color(hex).multiplyScalar(brightness)
export const flat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide })

// Indexed ribbons and height fields share vertices along their rows.
export class Grid {
  positions: number[] = []
  colors: number[] = []
  indices: number[] = []
  readonly columns: number
  constructor(columns: number) {
    this.columns = columns
  }
  add(x: number, y: number, z: number, c: T.Color) {
    const i = this.positions.length / 3,
      w = this.columns
    this.positions.push(x, y, z)
    this.colors.push(c.r, c.g, c.b)
    if (i >= w && i % w) this.indices.push(i - w - 1, i - 1, i, i - w - 1, i, i - w)
  }
  mesh(parent: T.Object3D, material: T.Material = flat, shadows = true) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    const m = new T.Mesh(g, material)
    m.receiveShadow = shadows
    parent.add(m)
    return m
  }
}

const shapes = {
  box: new T.BoxGeometry(),
  pole: new T.CylinderGeometry(0.5, 0.5, 1, 8),
  rock: new T.DodecahedronGeometry(0.5),
  tuft: new T.IcosahedronGeometry(0.5),
  pine: new T.ConeGeometry(0.5, 1, 7)
}
type Shape = keyof typeof shapes
type Batch = { shape: Shape; matrices: T.Matrix4[]; colors: T.Color[] }
const material = new T.MeshLambertMaterial({ flatShading: true })
const up = new V(0, 1, 0)

// Batch repeated props by region so a road camera can cull whole groves.
export class Props {
  private batches = new Map<string, Batch>()
  private object = new T.Object3D()
  place(
    shape: Shape,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: number | T.Color,
    rotation: number | T.Quaternion = 0
  ) {
    const key = shape + '_' + Math.floor(x / 220) + '_' + Math.floor(z / 220)
    if (!this.batches.has(key)) this.batches.set(key, { shape, matrices: [], colors: [] })
    const batch = this.batches.get(key)!
    const o = this.object
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    if (typeof rotation === 'number') o.rotation.set(0, rotation, 0)
    else o.quaternion.copy(rotation)
    o.updateMatrix()
    batch.matrices.push(o.matrix.clone())
    batch.colors.push(typeof tint === 'number' ? color(tint) : tint)
  }
  beam(a: T.Vector3, b: T.Vector3, size: number, tint: number, round = false) {
    const mid = a.clone().lerp(b, 0.5),
      axis = b.clone().sub(a)
    this.place(
      round ? 'pole' : 'box',
      mid.x,
      mid.y,
      mid.z,
      size,
      axis.length(),
      size,
      tint,
      new T.Quaternion().setFromUnitVectors(up, axis.normalize())
    )
  }
  flush(parent: T.Object3D) {
    for (const { shape, matrices, colors } of this.batches.values()) {
      const mesh = new T.InstancedMesh(shapes[shape], material, matrices.length)
      matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, colors[i])
      })
      mesh.castShadow = mesh.receiveShadow = true
      parent.add(mesh)
    }
    this.batches.clear()
  }
}
