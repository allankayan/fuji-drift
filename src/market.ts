import * as T from 'three'
import { Grid, Props, color } from './geometry.ts'
import { ground, shop, shopPoint } from './map.ts'
import { canvasCloth } from './materials.ts'
import { elevation } from './buildings.ts'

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
function marketSigns() {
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
  return new T.MeshLambertMaterial({ map, vertexColors: true, side: T.DoubleSide })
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
