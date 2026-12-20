import * as T from 'three'
import { Props, V } from './geometry.ts'
import { frame, nearby, ground, shopPoint, shop } from './map.ts'
import { castShade } from './light.ts'

// Painted porcelain signs, mounted on timber backboards. Generate only at
// load so the type stays legible when the camera moves close to the shops.
export function enamel(
  scene: T.Object3D,
  text: string,
  x: number,
  y: number,
  z: number,
  angle: number,
  w: number,
  h: number,
  round = false
) {
  const canvas = document.createElement('canvas')
  canvas.width = round ? 256 : 1024
  canvas.height = 256
  const c = canvas.getContext('2d')!
  c.fillStyle = round ? '#9b4127' : '#243638'
  c.fillRect(0, 0, canvas.width, 256)
  c.strokeStyle = '#e1d2b1'
  c.lineWidth = 7
  if (round) {
    c.beginPath()
    c.arc(128, 128, 116, 0, Math.PI * 2)
    c.stroke()
  } else c.strokeRect(12, 12, 1000, 232)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = c.strokeStyle
  c.font = 'bold ' + (round ? 53 : 158) + 'px "Hiragino Mincho ProN",serif'
  c.fillText(text, canvas.width / 2, 135)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const face = new T.Mesh(
    round ? new T.CircleGeometry(w * 0.5, 32) : new T.PlaneGeometry(w, h),
    new T.MeshLambertMaterial({ map })
  )
  face.position.set(x, y, z)
  face.rotation.y = angle
  face.receiveShadow = true
  scene.add(face)
}

export function fittings(scene: T.Scene, props: Props) {
  const [x, z] = shopPoint(0, 5.91)
  const y = ground(shop.x, shop.z) + 5.24
  props.place('box', x, y, z, 5.47, 1.36, 0.18, 0x503822, shop.yaw)
  const [a, b] = shopPoint(0, 6.01)
  enamel(scene, '山 麓 商 店', a, y, b, shop.yaw, 5.29, 1.22)

}

function span(props:Props, a:T.Vector3,b:T.Vector3, sag:number, thickness:number) {
  const n=Math.max(6,Math.ceil(a.distanceTo(b)/3.3))
  let prev=a
  for(let i=1;i<=n;i++){
    const t=i/n
    const next=a.clone().lerp(b,t)
    next.y-=4*sag*t*(1-t)
    props.beam(prev,next,thickness,0x20201f)
    prev=next
  }
}

export function powerLines(props: Props, feeds:T.Vector3[]) {
  const poles:T.Vector3[]=[]
  for (const [x, z, run, side] of [
    [581, 768, 535, 1],
    [1284, 474, 95, -1],
    [1210, 487, 351, 1],
    [1110, 730, 387, 1]
  ]) {
    const start = nearby(x, z).s
    const lines = [
      [-1.27, 0.34],
      [0, 0.34],
      [1.27, 0.34],
      [0.32, -1.62],
      [0.32, -1.82]
    ]
    const ends: T.Vector3[] = []
    for (let i = 0; i < run; i += 44) {
      const cross = frame(start + i)
      // Set the last pole back from the grocery sign and bicycle.
      const p = cross.offset(side < 0 ? (i === 0 ? -11.5 : -13) : 11)
      if (side < 0 && i === 44) p.addScaledVector(cross.dir,8)
      if (Math.hypot(p.x - shop.x, p.z - shop.z) < 20) p.addScaledVector(cross.right, 13)
      const q = cross.right.clone().setY(0).normalize()
      const yaw = Math.atan2(-q.z, q.x)
      props.planting.reserve(p.x, p.z, 2.5)
      castShade(p.x, p.z, 1.5, 0.71)
      p.y = ground(p.x, p.z) + 10
      if(x===581)poles.push(p.clone().addScaledVector(q,.32).add(new V(0,-1.82,0)))
      const concrete = i % 132 === 0 || (x === 581 && i < 220) || (x===1210 && i===44)
      props.place('pole', p.x, p.y - 4.85, p.z, 0.376, 11.6, 0.376, concrete ? 0x968e7e : 0x504237)
      props.place('box', p.x, p.y, p.z, 3.21, 0.163, 0.173, 0x5d5547, yaw)
      props.place('box', p.x, p.y - 1.72, p.z, 1.1, 0.14, 0.12, 0x4d4a47, yaw)
      for (const h of [-9.1, -8.65, -2.14, -1.68, -1.2, -0.26, 0.79])
        props.place('pole', p.x, p.y + h, p.z, 0.413, 0.094, 0.413, h < -8 ? 0xc0a049 : 0x39362f)
      for (const s of [-1, 1]) {
        const end = p.clone().addScaledVector(q, s * 1.14)
        props.beam(end, p.clone().add(new V(0, -0.96, 0)), 0.065, 0x4b4c42)
      }
      if (concrete) {
        const can = p.clone().addScaledVector(q, -0.78)
        props.place('box', can.x, p.y - 1.42, can.z, 1.36, 0.14, 0.76, 0x45473c, yaw)
        props.place('pole', can.x, p.y - 0.88, can.z, 0.72, 1.01, 0.72, 0x828684)
        for (const h of [-1.34, -0.42]) props.place('pole', can.x, p.y + h, can.z, 0.79, 0.07, 0.79, 0x545450)
        props.beam(can.clone().add(new V(0, -0.46, 0)), p.clone().addScaledVector(q, -1.27), 0.047, 0x22221e)
        // Porcelain bushings, cooling fins and the two slack jumpers.
        // Short pieces use the same local fittings batches as the houses.
        for(let j=0;j<12;j++) {
          const a=j*Math.PI/6
          props.place('fitting',can.x+.373*Math.cos(a),can.y-.88,can.z+.373*Math.sin(a),
            .082,.71,.023,0x737875,-a)
        }
        for(const s of [-1,1]) {
          const top = can.clone().addScaledVector(cross.dir,.16*s)
          top.y -= .21
          props.place('peg',top.x,top.y,top.z,.072,.37,.072,0x544d42)
          for(let j=0;j<4;j++) props.place('peg',top.x,top.y-.096+.056*j,top.z,.13,.033,.13,0xcacbc1)
          const feed = new T.CatmullRomCurve3([
            top, top.clone().addScaledVector(cross.dir,.21*s).add(new V(0,.29,0)),
            top.clone().addScaledVector(cross.dir,.56*s).add(new V(0,.12,0)),
            top.clone().addScaledVector(q,.48*s).addScaledVector(cross.dir,.27*s).add(new V(0,.19,0)),
            p.clone().addScaledVector(q,s<0?-1.27:0).add(new V(0,.34,0))
          ]).getPoints(18)
          for (let j=1;j<feed.length;j++){
            const axis=feed[j].clone().sub(feed[j-1])
            const mid=feed[j].clone().lerp(feed[j-1],.5)
            props.place('fitting',mid.x,mid.y,mid.z,.025,axis.length()+.01,.025,0x25231f,
              new T.Quaternion().setFromUnitVectors(new V(0,1,0),axis.normalize()))
          }
        }
        const box = p.clone().addScaledVector(q,.39)
        props.place('fitting',box.x,p.y-2.71,box.z,.49,.59,.38,0x89887f,yaw)
        props.place('fitting',box.x,p.y-2.42,box.z,.56,.056,.44,0x5c5b56,yaw)
      }
      lines.forEach(([offset, h], n) => {
        const anchor = p.clone().addScaledVector(q, offset)
        anchor.y += h
        if (n < 3) {
          props.place('pole', anchor.x, anchor.y - 0.14, anchor.z, 0.102, 0.32, 0.102, 0x6a6456)
          for (const dy of [-0.03, -0.15])
            props.place('pole', anchor.x, anchor.y + dy, anchor.z, 0.225, 0.086, 0.225, 0xb2b6aa)
        }
        const prev = ends[n]
        if(prev)span(props,prev,anchor,n<3?.887:1.286,n<3?.028:.041)
        ends[n] = anchor
      })
    }
  }
  // Use the nearest tap on the low pair. The service wire and the
  // companion line bow by different amounts between the same supports.
  for(const eye of feeds){
    const tap=poles.reduce((best,p)=>p.distanceToSquared(eye)<best.distanceToSquared(eye)?p:best)
    const sag=Math.min(.824,.0253*tap.distanceTo(eye))
    span(props,tap,eye,sag,.032)
    const lower=new V(0,-.152,0)
    span(props,tap.clone().add(lower),eye.clone().add(lower),sag*1.14,.017)
    props.place('peg',tap.x,tap.y-.091,tap.z,.1,.296,.1,0x292925)
  }
}
