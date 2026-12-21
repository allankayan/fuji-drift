import * as T from 'three'
import { cornerMaples, directions } from './gardens.ts'
import { elevation } from './buildings.ts'
import type { Props } from './geometry.ts'

// The sign blades point along the path into the village. Paint directly
// on the wood, so the lettering picks up the scratches and grain.
function fingerboard(props: Props, x: number, z: number, yaw: number, text: string) {
  const y = props.cover.terrain.elevation(x, z)
  const put = elevation(props, x, y, z, yaw, undefined, 'framing')
  put(0, 0.09, 0, 0.45, 0.48, 0.42, 0x94897b, 0, 'footing')
  put(0, 1.19, 0, 0.165, 2.29, 0.168, 0x94715a)
  put(0, 2.37, 0, 0.196, 0.064, 0.198, 0x635f56, 0, 'steelwork')
  props.contact(x, z, 0.56, 0.47)
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 160
  const c = canvas.getContext('2d')!
  c.fillStyle = '#eee4c6'
  c.font = 'bold 94px "Hiragino Mincho ProN",serif'
  c.textBaseline = 'middle'
  c.fillText(text, 230, 84, 493)
  c.lineWidth = 10
  c.strokeStyle = c.fillStyle
  c.beginPath()
  c.moveTo(208, 77)
  c.lineTo(37, 77)
  c.moveTo(108, 35)
  c.lineTo(37, 77)
  c.lineTo(108, 119)
  c.stroke()
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const w = 2.24,
    h = 0.468
  put(0, 1.953, 0.137, w, h, 0.101, 0x826550)
  for (const s of [-1, 1]) put(s * 1.059, 1.964, 0.193, 0.041, 0.039, 0.041, 0x6a5a48, Math.PI / 2, 'peg')
  const board = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map, alphaTest: 0.47 }))
  board.position.set(x + Math.sin(yaw) * 0.191, y + 1.953, z + Math.cos(yaw) * 0.191)
  board.rotation.y = yaw
  board.receiveShadow = true
  props.details.add(board)
}

// Trained garden trees on the inside of the bend. Fork the trunks high
// so the branches can reach across the drain without hiding the entrances.
// Their leaf masks are rendered into the same road shadow bake as the forest.
function gardenMaple(props: Props, x: number, z: number, h: number, phase: number) {
  const y = props.cover.terrain.elevation(x, z)
  const fork = h * 0.473
  const p = new T.Vector3(x, y + fork, z)
  const up = new T.Vector3(0, 1, 0)
  const bark = 0xd6c6b4
  props.place('trunk', x, y, z, h * 0.058, fork, h * 0.058, bark, phase)
  props.contact(x, z, 1.08, 0.94)
  for (let i = 0; i < 8; i++) {
    const a = phase + 2.4 * i + 0.33 * Math.cos(i * 13.9)
    const radius = h * (i === 0 ? 0 : 0.235 + 0.058 * Math.cos(i * 7.34))
    const y0 = y + h * (i === 0 ? 0.887 : 0.722 + 0.105 * Math.sin(i * 1.713))
    const q = new T.Vector3(x + radius * Math.cos(a), y0, z + radius * Math.sin(a) - 0.17 * h)
    const axis = q.clone().sub(p)
    const rotation = new T.Quaternion().setFromUnitVectors(up, axis.clone().normalize())
    rotation.multiply(new T.Quaternion().setFromAxisAngle(up, i * 1.73))
    const d = h * (i === 0 ? 0.032 : 0.019 + i * 0.0017)
    props.place('forkArm', x, p.y, z, d, q.distanceTo(p), d, bark, rotation)
    const size = h * (0.447 + 0.093 * Math.sin(i * 2.7 + phase))
    props.place('maple', q.x, q.y, q.z, size, size * 0.614, size, i % 3 ? 0xb5c579 : 0x9fad6f, a)
    // Small lower fans of leaves feather the silhouette where each
    // branch reaches into the light above the verge.
    const tip = q.clone().lerp(p, 0.19)
    const lean = new T.Quaternion().setFromEuler(
      new T.Euler(0.27 * Math.cos(a * 2), -a + 0.7, Math.sin(a) * 0.33, 'YXZ')
    )
    props.place(
      'branch',
      tip.x,
      tip.y + 0.09,
      tip.z - 0.64,
      size * 0.526,
      size * 0.326,
      size * 0.532,
      i % 3 ? 0xb7cb79 : 0xaabd6f,
      lean
    )
    for (const s of [-1, 1]) {
      const tilt = new T.Quaternion().setFromEuler(new T.Euler(s * 0.73, -a + s * 0.91, -0.22, 'YXZ'))
      props.place(
        s < 0 ? 'shadeLeaves' : 'sunLeaves',
        q.x,
        q.y,
        q.z,
        size * 0.78,
        size * 0.365,
        size * 0.63,
        0xe3edbc,
        tilt
      )
    }
  }
}

export function junctions(props: Props) {
  for (const tree of cornerMaples) gardenMaple(props, ...tree)
  directions.forEach(([x, z, a], i) => fingerboard(props, x, z, a, i ? '舟着場' : '湖畔遊歩道'))
}
