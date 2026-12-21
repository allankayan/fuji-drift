import * as T from 'three'
import { Grid, Props, color, pick } from './geometry.ts'
import { ground, shop, shopPoint } from './map.ts'
import { canvasCloth } from './materials.ts'
import { elevation, roof, type Wall } from './buildings.ts'
import { castShade } from './light.ts'
import { grocery } from './lots.ts'
import { crate } from './farmWork.ts'
import { sheetRoof } from './farmRoof.ts'

// A single piece of cloth runs from the transom over the front roller.
// Follow the sewn stripes in the scan so the scallops meet at the seams.
export function awning(props: Props) {
  const edges = [
    0, 130, 260, 379, 508, 631, 751, 870, 990, 1108, 1227, 1345, 1463, 1581, 1699, 1817, 1936, 2056, 2172
  ]
  const cloth = new Grid(9)
  const base = ground(shop.x, shop.z)
  for (let i = 0; i < 19; i++) {
    // The last panel is a red repair cut from a plain strip.
    const red = i === 18
    const stripe = red ? 17 : i
    for (let j = 0; j <= 10; j++) {
      const t = j / 10
      const u = -5.75 + 0.5 * (i + t)
      const wave = Math.sin(t * Math.PI)
      const x = T.MathUtils.lerp(edges[stripe], edges[stripe + 1], red ? 0.08 + t * 0.84 : t) / 2172
      const drop = 0.18 + 0.178 * Math.sqrt(4 * t * (1 - t)) + 0.022 * Math.sin(i * 2.71)
      const hem = 0.024 * Math.sin(u * 15) + 0.043 * Math.sin(u * 5)
      const add = (out: number, y: number, v: number, tint = 1) => {
        const [a, b] = shopPoint(u, out)
        cloth.add(a, base + y, b, color(red ? 0xef5345 : 0xffffff, tint), x, v)
      }
      for (let k = 0; k <= 5; k++) {
        const p = k / 5
        add(5.41 + 2.86 * p, 3.96 - 0.94 * p - (0.13 + wave * 0.033) * Math.sin(Math.PI * p), 1 - 0.85 * p)
      }
      add(8.34, 2.96, 0.128)
      add(8.35 + hem, 2.96 - drop + 0.022, 0.012, 1.24)
      add(8.35 + hem, 2.96 - drop, 0, 0.71)
    }
  }
  cloth.mesh(props.details, canvasCloth).castShadow = true
}

// Paint the vertical nobori and price cards once on a common sheet.
let labels: T.MeshLambertMaterial | undefined
function marketSigns() {
  if (labels) return labels
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 1024
  const c = canvas.getContext('2d')!
  c.fillStyle = '#293e62'
  c.fillRect(0, 0, 330, 1024)
  c.fillStyle = '#f2e7cb'
  c.textAlign = 'center'
  c.font = 'bold 216px "Hiragino Mincho ProN",serif'
  Array.from('やさい').forEach((ch, i) => c.fillText(ch, 164, 254 + i * 233))
  c.strokeStyle = c.fillStyle
  c.lineWidth = 6
  c.strokeRect(16, 20, 294, 984)
  for (const side of [-1, 1]) {
    c.beginPath()
    c.ellipse(164 + side * 37, 848, 26, 64, side * 0.67, 0, Math.PI * 2)
    c.fill()
  }
  for (const [j, title] of ['トマト', '春キャベツ', 'みかん'].entries()) {
    const y = j * 340
    const paper=c.createLinearGradient(360,y,1006,y+320)
    paper.addColorStop(0,'#c7ab7b')
    paper.addColorStop(.38,'#e6d3ac')
    paper.addColorStop(1,'#c3a778')
    c.fillStyle = paper
    c.fillRect(340, y, 684, 340)
    for (const x of [381,984]){
      c.fillStyle='#75644a'
      c.beginPath()
      c.arc(x,y+47,12,0,Math.PI*2)
      c.fill()
      c.fillStyle='#473e34'
      c.fillRect(x-9,y+44,18,4)
    }
    c.fillStyle = '#342923'
    c.font = 'bold 114px "Hiragino Mincho ProN",serif'
    c.fillText(title, 682, y + 139)
    c.fillStyle = '#843824'
    c.fillText(['300円', '150円', '200円'][j], 682, y + 287)
  }
  c.fillStyle='#92402a'
  c.fillRect(1024,0,512,256)
  c.fillStyle='#efe4d4'
  c.font='bold 143px "Hiragino Mincho ProN",serif'
  c.fillText('料金箱',1280,184)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  labels = new T.MeshLambertMaterial({ map, vertexColors: true, side: T.DoubleSide })
  return labels
}

export function market(props: Props, stands: [number, number, number][]) {
  const signs = new Grid(2)
  for (const [x, z, yaw] of stands) {
    const y = ground(x, z)
    const put = elevation(props, x, y, z, yaw)
    const add = (u: number, h: number, t: number, a: number, b: number, light: number) => {
      signs.add(
        x + Math.cos(yaw) * u + Math.sin(yaw) * t,
        y + h,
        z - Math.sin(yaw) * u + Math.cos(yaw) * t,
        color(0xffffff, light),
        a / 1536,
        1 - b / 1024
      )
    }
    const post = -2.37
    put(post, 1.66, 0.64, 0.065, 3.53, 0.065, 0xe7d1a7, 0, 'pole')
    put(post, 0.13, 0.64, 0.42, 0.33, 0.42, 0x908676)
    signs.startStrip()
    // Cant the hanging flag toward approaching traffic.
    const pole = (u: number, t: number) =>
      new T.Vector3(
        x + Math.cos(yaw) * u + Math.sin(yaw) * t,
        y + 3.34,
        z - Math.sin(yaw) * u + Math.cos(yaw) * t
      )
    props.beam(pole(post, 0.64), pole(post - 0.69, 0.12), 0.054, 0xf2e5cf)
    for (let i = 0; i <= 20; i++) {
      const v = i / 20
      const fold = Math.sin(v * 18) * 0.063 + Math.sin(v * 10) * 0.043
      for (const s of [0, 1])
        add(
          post - 0.03 - 0.59 * s,
          3.29 - 2.32 * v - 0.056 * v * s,
          0.616 - (0.45 + fold) * s,
          324 - 319 * s,
          5 + 1014 * v,
          1.12 + fold * 2
        )
      if (i % 5 === 0) put(post, 3.29 - 2.32 * v, 0.64, 0.14, 0.055, 0.08, 0xd4c9ae)
    }
    signs.startStrip()
    for(const v of [0,1]) for(const s of [-1,1])
      add(1.58+s*.147,1.386-.157*v,.421,1280+s*248,6+243*v,1.07)
    for (let j = 0; j < 3; j++) {
      const u = (j - 1) * 1.06 - 0.13
      signs.startStrip()
      for (const row of [0, 1])
        for (const s of [-1, 1])
          add(
            u + s * 0.326,
            1.313 - 0.298*row + s*0.015*Math.sin(j+1),
            0.583+row*.069,
            682 + s * 334,
            j * 340 + 5 + row * 330,
            1.05
          )
      const crate = [0xd09833, 0x375d87, 0x93724c][j]
      put(u, 0.4, 0.18, 0.91, 0.64, 0.88, crate,0,'casing')
      for (const h of [0.14, 0.61, 0.726]) put(u, h, 0.18, 0.96, 0.052, 0.92, crate,0,'casing')
      put(u, 0.52, 0.627, 0.38, 0.085, 0.022, 0x231f1e)
      for (let k = -3; k <= 3; k++) put(u + 0.126 * k, 0.31, 0.64, 0.03, 0.31, 0.054, crate,0,'casing')
    }
  }
  signs.mesh(props.details, marketSigns()).castShadow = true
}

// Ground the feet of the pots and wheels within the broad awning shadow.
// One shared strip follows the same terrain triangles as the door step.
export function forecourt(props: Props) {
  for (const i of [-6.6, -5.7, -4.85, -3.8, -2.94, 0.7, 4.7, 6.8]) {
    const [x, z] = shopPoint(i, 7.4 + 0.37 * Math.sin(i))
    const base = props.cover.terrain.elevation(x, z)
    const radius = 0.33 + 0.09 * Math.cos(i * 4.51)
    const clay = i < -4 && i > -6 ? 0x385288 : i === -3.8 ? 0xb7af99 : 0xbb7352
    props.place('planter', x, base + radius, z, radius * 2, radius * 2, radius * 2, clay)
    props.place('pole', x, base + 1.77 * radius, z, radius * 1.77, 0.068, radius * 1.77, 0x392c1f)
    props.contact(x, z, 1.94 * radius, 1.94 * radius)
    props.place(
      i === 4.7 ? 'sunflower' : i < -3 ? 'hydrangea' : 'wildflowers',
      x,
      base + radius * 3.41,
      z,
      radius * 4.3,
      radius * 4.78,
      radius * 4.3,
      0xffffff,
      i
    )
  }
  // Galvanised watering can at the foot of the crate stack.
  const [canX, canZ] = shopPoint(6.44, 8.18)
  const canY = props.cover.terrain.elevation(canX, canZ)
  for (const [h, r, depth] of [
    [0.32, 0.53, 0.64],
    [0.05, 0.561, 0.04],
    [0.57, 0.56, 0.042],
    [0.63, 0.47, 0.045]
  ])
    props.place('pole', canX, canY + h, canZ, r, depth, r, 0xbabebd)
  const metal = (u: number, h: number) => {
    const [x, z] = shopPoint(6.44 + u, 8.18)
    return new T.Vector3(x, canY + h, z)
  }
  props.beam(metal(-0.2, 0.13), metal(-0.73, 0.63), 0.072, 0xaab4b6, true)
  props.beam(metal(-0.69, 0.6), metal(-0.77, 0.67), 0.15, 0xc0c1ba, true)
  const hoop = (a: number) => metal(0.23 * Math.cos(a), 0.64 + 0.24 * Math.sin(a))
  for (let i = 0; i < 10; i++)
    props.beam(hoop((i * Math.PI) / 10), hoop(((i + 1) * Math.PI) / 10), 0.026, 0xbab7a8, true)

  props.contact(canX, canZ, 0.52, 0.52)
  props.contact(...shopPoint(5.8, 6.7), 1.49, 1.3)
  for (const s of [-1, 1])
    props.contact(...shopPoint(shop.bike[0] + s * 0.79, shop.bike[1] - 0.04 - s * 0.068), 0.46, 0.22)
}

// Bent conduit, porcelain bulb and a folded enamel rim. The lamps
// sit clear of both the signboard and the scalloped roller below it.
function lamp(wall: Wall, x: number, y: number, z: number) {
  const brass = 0x9d8b63
  wall(x, y, z, 0.209, 0.081, 0.219, brass, Math.PI / 2, 'peg')
  wall(x, y, z + 0.312, 0.059, 0.624, 0.059, 0x414539, Math.PI / 2, 'peg')
  for (let i = 0; i < 5; i++) {
    const t = ((i + 0.5) * Math.PI) / 10
    wall(
      x,
      y - 0.162 * (1 - Math.cos(t)),
      z + 0.607 + 0.162 * Math.sin(t),
      0.058,
      0.064,
      0.058,
      brass,
      Math.PI / 2 + t,
      'peg'
    )
  }
  wall(x, y - 0.196, z + 0.77, 0.102, 0.127, 0.102, 0x686257, 0, 'peg')
  wall(x, y - 0.373, z + 0.77, 0.614, 0.614, 0.614, 0x3f665e, 0, 'lamp')
  wall(x, y - 0.406, z + 0.766, 0.154, 0.205, 0.157, 0xffedc4, 0, 'produce')
}

// Gable-front grocery at the lower bridge. The loading porch faces the
// passing car, perpendicular to the shopfront and its rolled canvas.
export function shopBuilding(props: Props) {
  const [, x, z, w, d, yaw] = grocery
  const y = ground(x, z)
  const [storefront, right, back, lane] = Array.from({ length: 4 }, (_, i) =>
    elevation(props, x, y, z, yaw + (i * Math.PI) / 2, shop)
  )
  const wood = 0x734937,
    dark = 0x443938
  props.cover.terrain.clear(x, z, w / 2 + 0.5, d / 2 + 0.5, yaw, true)
  props.planting.reserve(x, z, Math.hypot(w, d) / 2 + 2)
  castShade(x, z, Math.hypot(w, d) * 0.9, 0.87)
  storefront(0, -0.416, 0, w + 0.54, 1.51, d + 0.54, 0x817d73)
  storefront(0, 2.29, 0, w, 4.23, d, pick([0xc3b9b6, 0xe6d7ce, 0xfffff8, 0xdebfac]), 0, 'board')
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) storefront(s * 6.953, 2.27, t * 5.451, 0.31, 4.33, 0.291, 0x876349, 0, 'board')
    back(3.41 * s, 1.926, 5.538, 6.45, 3.083, 1, 0xe5d6c6, 0, s === 1 ? 'shutters' : 'entry')
    right(2.68 * s, 1.959, 7.043, 5.12, 2.814, 1, 0xece3d6, 0, s === 1 ? 'curtain' : 'glass')
    for (const h of [0.42, 3.494, 4.153]) {
      storefront(0, h, s * 5.548, 14.18, 0.16, 0.182, 0x997054, 0, 'board')
      storefront(s * 7.048, h, 0, 0.175, 0.156, 11.31, 0x89664d, 0, 'board')
    }
    back(s * 6.695, 1.969, 5.621, 0.19, 3.25, 0.214, 0xa68162, 0, 'board')
    back(0, 1.958 + s * 1.53, 5.613, w - 0.42, 0.152, 0.227, 0x966d50, 0, 'board')
    right(0, 1.948 + s * 1.421, 7.138, d - 0.27, 0.096, 0.231, 0xa37e59, 0, 'board')
    for (let i = 1; i <= 3; i++)
      right(s * (0.087 + 1.29 * i), 1.958, 7.132, 0.074, 2.785, 0.083, 0x9d7e61, 0, 'joinery')
  }
  back(0, 1.964, 5.613, 0.203, 3.279, 0.246, 0x836549, 0, 'board')
  for (const u of [1.804, 3.416, 5.028]) back(u, 1.948, 5.602, 0.097, 3.037, 0.116, 0x845f45, 0, 'joinery')
  for (const u of [-5.356, 0, 5.356]) right(u, 1.953, 7.114, 0.144, 3.199, 0.204, 0x8e6e52, 0, 'board')
  roof(right, [storefront, back], d, w, 4.4, 0x485363, false, 9)
  for (const s of [-1, 1]) lamp(storefront, s * 1.603, 6.342, 5.595)
  for (const d of [9, 13, 17]) props.planting.reserve(...shopPoint(-2.8, d), 7.5)
  props.planting.reserve(...shopPoint(shop.bike[0], 16), 6)
  // A glazed grocery, with display cases on the left and sliding doors
  // on the right. Recess the panes behind the thick sill and door posts.
  storefront(-1, 1.82, 5.55, 9.12, 2.96, 1, 0xffffff, 0, 'store')
  storefront(-1, 3.37, 5.74, 9.46, 0.21, 0.38, wood)
  storefront(-3.28, 0.88, 5.7, 4.59, 0.102, 0.3, wood)
  storefront(-1, 0.245, 6.11, 9.5, 0.23, 1.09, 0x948f81)
  for (const u of [-5.59, -1, 3.59]) storefront(u, 1.82, 5.66, 0.19, 3.07, 0.27, dark)
  for (const u of [-4.43, -3.28, -2.14, 1.28]) storefront(u, 1.99, 5.61, 0.062, 2.53, 0.1, wood)
  // A small stock window and a planter occupy the last bay beside the canopy.
  storefront(5, 2.14, 5.56, 2.31, 2.32, 1, 0xf6ebdf, 0, 'display')
  for (const s of [-1, 1]) {
    storefront(5 + s * 1.16, 2.13, 5.66, 0.12, 2.43, 0.2, wood)
    storefront(5, 2.14 + s * 1.16, 5.71, 2.53, 0.13, 0.34, wood)
    storefront(5 + s * 0.41, 2.59, 5.64, 0.058, 1.36, 0.08, wood)
  }
  storefront(5, 1.89, 5.68, 2.38, 0.094, 0.22, wood)
  // The awning only shades the glazed shopfront, leaving a bay for the bike.
  awning(props)
  for (const u of [-5.72, 3.72]) {
    storefront(u, 3.35, 6.86, 0.08, 0.09, 3.1, dark, 0.32)
    storefront(u, 2.52, 6.91, 0.044, 0.056, 2.91, 0x514b43, -0.3)
  }
  // Overlapping door tracks, brass pulls, deep display mullions and
  // a narrow glass transom over the shelves of provisions.
  for (const s of [-1, 1]) {
    const u = 1.285 + s * 0.224
    storefront(u, 1.56, 5.719, 0.06, 0.47, 0.074, 0xaf8b52, 0, 'peg')
    for (const h of [1.357, 1.762]) storefront(u, h, 5.64, 0.073, 0.179, 0.073, 0xc3a369, Math.PI / 2, 'peg')
    storefront(1.278, 0.397 + 0.041 * s, 5.661, 4.5, 0.036, 0.047, 0xab9f89, 0, 'fitting')
    storefront(-1 + s * 2.293, 0.337, 5.76, 4.495, 0.154, 0.218, 0x9b785e, 0, 'board')
    storefront(-1 + s * 2.26, 3.458, 5.866, 4.45, 0.063, 0.078, 0xc1956c, 0, 'joinery')
    storefront(s * 2.55, 5.24, 6.043, 0.093, 0.074, 0.093, 0x887968, Math.PI / 2, 'peg')
  }
  for (const h of [1.583, 2.286]) storefront(-3.286, h, 5.597, 4.481, 0.05, 0.058, 0xae8966, 0, 'joinery')
  for (let i = 0; i < 3; i++) crate(storefront, 5.806 + 0.034 * i, 0.601 * i, 6.665, i === 1 ? 0xe9c392 : 0xc9a37e)
  for (let j = 0; j < 4; j++)
    for (let k = 0; k < 3; k++) {
      storefront(
        5.88 + (j - 1.5) * 0.229,
        1.836 + 0.069 * Math.sin(j + 3 * k),
        6.674 + (k - 1) * 0.233,
        0.243,
        0.236,
        0.241,
        0xfc8d3c,
        0,
        'fruit'
      )
    }
  const [a, b] = shopPoint(-8.64, -1.27)
  props.cover.terrain.clear(a, b, 1.88, 3.372, yaw, true)
  props.contact(a, b, 2.46, 4.69, yaw)
  sheetRoof(lane, -1.25, 7, 3.68, 6.73, 3.12, 0.264, 31)
  lane(-1.25, -0.353, 8.448, 6.21, 1.044, 3.156, 0xece1d4, 0, 'floor')
  lane(-1.25, 2.53, 9.694, 6.69, 0.251, 0.214, 0xa68059, 0, 'board')
  lane(-1.25, 1.702, 7.106, 5.55, 2.98, 1, 0xece4d9, 0, 'display')
  lane(3.621, 1.98, 7.064, 3.275, 2.86, 1, 0xe1c7b1, 0, 'shutters')
  for (let i = -2; i <= 2; i++) lane(3.62 + i * 0.812, 1.978, 7.144, 0.069, 2.88, 0.107, 0x94684e, 0, 'joinery')
  for (const s of [-1, 1]) {
    lane(3.62, 1.978 + s * 1.422, 7.158, 3.47, 0.098, 0.195, 0x937251, 0, 'board')
    lane(3.62 + s * 0.129, 1.65, 7.201, 0.049, 0.366, 0.089, 0x4d483e, 0, 'fitting')
  }
  // The bridge side is downhill of the sill. Two courses descend from
  // the slab to the forecourt without cutting into the road shoulder.
  lane(2.104, -0.388, 8.94, 0.557, 0.575, 2.053, 0xbeb39e)
  lane(2.623, -0.561, 8.94, 0.498, 0.387, 2.159, 0xafa391)
  const [footX, footZ] = shopPoint(-8.94, 2.41)
  props.cover.terrain.clear(footX, footZ, 1.327, 0.874, yaw, true)
  props.contact(footX, footZ, 1.67, 1.11, yaw)
  const [px, pz] = shopPoint(-7.281, 5.2)
  const drop = y - props.cover.terrain.elevation(px, pz)
  lane(5.2, -drop * 0.44, 7.26, 0.147, drop * 0.93, 0.147, 0x918b82, 0, 'pole')
  lane(5.2, 0.119 - drop, 7.425, 0.143, 0.428, 0.14, 0x988976, -1.147, 'pole')
  lane(5.2, -0.019, 7.26, 0.168, 0.132, 0.169, 0x544d46, 0, 'peg')
  for (const s of [-1, 1]) {
    const u = -1.25 + s * 2.84
    lane(u, 1.386, 9.664, 0.184, 2.512, 0.202, 0xaa845c, 0, 'board')
    lane(u, 0.237, 9.664, 0.34, 0.245, 0.37, 0x817c71)
    lane(u - s * 0.342, 2.113, 9.664, 0.14, 1.013, 0.16, 0xba9069, 0, 'joinery', s * 0.777)
    lane(u, 1.813, 7.161, 0.173, 3.324, 0.16, 0x967151, 0, 'board')
    lane(u, 1.827, 9.047, 0.118, 0.137, 1.656, 0xb38765, -0.721, 'joinery')
  }
  lane(-1.33, 0.931, 8.785, 4.89, 0.157, 1.26, 0xcbab82, 0, 'board')
  for (const u of [-3.34, 0.68])
    for (const v of [8.35, 9.23]) lane(u, 0.538, v, 0.138, 0.77, 0.128, 0xa47752, 0, 'board')
  const tags = new Grid(2)
  const contact = (u: number, v: number, rx: number, rz: number) =>
    props.contact(...shopPoint(-v, u), rx, rz, yaw - Math.PI / 2, 0.84, y + 0.169)
  for (const u of [-3.34, 0.68]) for (const v of [8.35, 9.23]) contact(u, v, 0.34, 0.32)
  contact(-3.079, 9.41, 0.84, 0.603)
  for (let i = 0; i < 4; i++) {
    const u = -3.11 + 1.178 * i
    crate(lane, u, 1.014, 8.813, 0xd3a06a)
    const greens = i === 1 || i === 2
    const columns = greens ? 3 : 5,
      rows = greens ? 2 : 3
    for (let j = 0; j < columns; j++)
      for (let k = 0; k < rows; k++) {
        const t = 13.4 * j + 4.18 * k + i,
          r = (greens ? 0.369 : 0.224) + 0.018 * Math.cos(t)
        lane(
          u + ((j - (columns - 1) / 2) * 0.968) / columns,
          1.525 + 0.39 * r + 0.037 * Math.sin(t),
          8.819 + ((k - (rows - 1) / 2) * 0.633) / rows,
          r,
          r * 0.973,
          r,
          greens ? 0xd4e5ac : i === 0 ? 0xc94123 : 0xff9f3c,
          t,
          greens ? 'cabbageHead' : 'fruit'
        )
      }
    // Price tickets use the same print sheet as the village produce stands.
    if (i === 2) continue
    const label = greens ? 1 : i === 0 ? 0 : 2
    const center = greens ? u + 0.589 : u
    tags.startStrip()
    for (const j of [0, 1])
      for (const s of [-1, 1]) {
        const [x, z] = shopPoint(-9.323 - 0.053 * j, center + s * 0.337)
        tags.add(
          x,
          y + 1.528 - j * 0.326 + s * 0.018 * Math.sin(i + 1),
          z,
          color(0xffffff, 1.06),
          (682 + s * 334) / 1536,
          1 - (340 * label + 5 + j * 330) / 1024
        )
      }
  }
  tags.mesh(props.details, marketSigns())
  crate(lane, -3.067, 0.177, 9.496, 0xc59561)
}
