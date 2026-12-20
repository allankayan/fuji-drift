// Run from the project root with node --experimental-strip-types scripts/layout.mjs.
// The SVG is a survey drawing, rasterized with librsvg for the aerial concept guide.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { CatmullRomCurve3, Vector3 } from 'three'
import { at, bridges, cherryPier, frame, length, paddies, pavementEnd, pavementStart,
  piers, rails, river, shop, shore, shrine, shrinePoint, width } from '../src/map.ts'
import { lanes, lots, walledStore } from '../src/lots.ts'
import { forest, Planting } from '../src/planting.ts'

const svg = [`<svg xmlns="http://www.w3.org/2000/svg" width="1448" height="1086" viewBox="0 0 1448 1086">
<defs>
  <linearGradient id="lake" x2="0" y2="1">
    <stop stop-color="#237789"/><stop offset="1" stop-color="#123e63"/>
  </linearGradient>
  <pattern id="crops" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(-20)">
    <path d="M1 0V9" stroke="#314d39" opacity=".24" stroke-width="3"/>
  </pattern>
  <pattern id="grove" width="38" height="32" patternUnits="userSpaceOnUse">
    <path d="M3 16l6-11 6 11M22 30l6-11 6 11" stroke="#65926f" opacity=".26" stroke-width="2" fill="none"/>
  </pattern>
</defs>
<rect width="100%" height="100%" fill="#244934"/>
<rect width="100%" height="100%" fill="url(#grove)"/>
<path fill="#94ac63" d="M-5 535Q57 482 146 546T399 567Q509 545 648 706L671 986H-5Z"/>
<path fill="#a6b963" d="M664 956L724 654Q767 480 737 373L923 229 1119 252 1376 375 1460 680V950Z"/>`]
const round = n => +n.toFixed(2)
const samples = (start, end, fn) => {
  const count = Math.ceil((end - start) / 2)
  return Array.from({ length: count + 1 }, (_, i) => fn(start + (end - start) * i / count))
}
const line = (points, color, size, extra = '') =>
  svg.push(`<polyline points="${points.map(p => p.map(round).join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="${size}" stroke-linejoin="round" ${extra}/>`)
const group = (x, z, yaw, body) => svg.push(`<g transform="translate(${round(x)} ${round(z)}) rotate(${round(-yaw * 180 / Math.PI)})">${body}</g>`)
const box = (w, h, color) => `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="${color}"/>`
const roof = (w, h, color) => box(w + 2, h + 2, '#473f36') + box(w, h, color) +
  `<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h/2}" fill="#fff" opacity=".27"/>`

// Simplify the terraces and field boundaries while preserving the flooded beds.
for (const [x,z,w,h,angle,fill] of [
  [825,383,130,60,.35,'#719348'],[847,468,144,82,.35,'#869954'],[887,564,177,71,.28,'#779348'],
  [861,643,164,72,.25,'#d7ad39'],[1054,303,145,78,.15,'#edc44c'],[1266,308,104,57,.29,'#80a354'],
  [1005,590,92,72,.23,'#e1ba43'],[1102,655,103,64,.28,'#7c9549'],[1363,605,104,144,-.3,'#eac348'],
  [312,600,108,42,.09,'#708e4a'],[225,809,57,51,-.26,'#6a883d'],[56,711,87,72,.38,'#d8ad3d']
]) group(x,z,angle,box(w,h,fill)+box(w,h,'url(#crops)'))
for (const [x,z,,w,h] of paddies) group(x,z,0,box(2*w+4,2*h+4,'#586e42')+box(2*w,2*h,'#83b1a0')+box(2*w,2*h,'url(#crops)'))

const bank = side => samples(-5, 955, z => [round(river(z) + side * width(z)), z])
svg.push(`<polygon points="${bank(-1).concat(bank(1).reverse()).join(' ')}" fill="#5297a1" stroke="#89af99" stroke-width="4"/>`)
const coast = samples(-12,1460,x=>[x,shore(x)])
svg.push(`<polygon points="${coast.map(p=>p.map(round).join(',')).join(' ')} 1460,1090 -12,1090" fill="url(#lake)"/>`)
for (const side of [-1,1]) {
  const beach = coast.filter(([x,z]) => (x - river(z)) * side > width(z))
  line(beach,'#71bdb1',9)
  line(beach,'#c4d2ab',3)
}
for (const {x,z,end,boats} of piers) {
  const shape = [[x,z],[x,end+2],[x+10,end+2]]
  line(shape,'#573e31',8)
  line(shape,'#deb17f',5.5)
  for (const boat of boats) group(boat.x,boat.z,0,'<path fill="#fff6dc" stroke="#164863" d="M-3 -6H3Q4 4 0 8Q-4 4 -3 -6"/><path stroke="#518db0" stroke-width="3" d="M0 -4V3"/>')
}

for (const [points, w] of [...lanes, [cherryPier.path,4], [[[-100,570],[32,582],[86,596],[130,614]],7]]) {
  const path = new CatmullRomCurve3(points.map(([x,z])=>new Vector3(x,0,z)))
  line(path.getSpacedPoints(90).map(p=>[p.x,p.z]),'#e4cd9d',w)
}
for (const [i,[,x,z,w,h,a]] of [...lots,walledStore].entries())
  group(x,z,a,roof(w+2,h+2,['#5a6262','#94593b','#475355','#796459'][i%4]))
for (const [x,z] of [[1299,495],[1317,501],[1004,369],[1090,481],[1270,516],[1237,520],[1021,770],
  [786,827],[985,523],[925,553],[1151,660],[1155,754],[1021,794]]) group(x,z,.22,roof(17,11,'#976345'))

// Plant the same sakura groups, with the shop forecourt kept clear.
const plan = new Planting()
for (const [,x,z,w,h] of [...lots,walledStore]) plan.reserve(x,z,Math.hypot(w,h)/2+2)
plan.reserve(shop.x,shop.z,13)
for (const {x,z,h,species} of forest(plan)) {
  if (species !== 'cherry') continue
  group(x,z,0,`<circle r="${h*.65}" fill="#714e49" opacity=".55" cy="2"/>
    <circle r="${h*.59}" fill="#e797a0"/><circle cx="-2" cy="-2" r="${h*.44}" fill="#ffd0cb"/>`)
}
group(shop.x,shop.z,shop.yaw,roof(23,15,'#5e4d44')+
  '<path stroke="#fff4dd" stroke-width="6" d="M-10 10H10"/><path stroke="#eb932c" stroke-dasharray="3 3" stroke-width="6" d="M-10 10H10"/>')
group(467,157,0,'<path d="M-14 -5L0 -12L14 -5V5L0 12L-14 5Z" fill="#a56750" stroke="#ead3a5" stroke-width="3"/>')
group(925,126,-.17,box(106,45,'#bc995f')+roof(33,18,'#895137')+
  '<path stroke="#794222" stroke-width="4" d="M-45 0h19M-45 6h19M-45 12h19M24 -15h23M24 -9h23M24 -3h23"/>')
group(965,154,-.17,roof(29,15,'#555859'))
line([shrinePoint(0,-29),shrinePoint(0,42)],'#dac39e',8)
group(...shrinePoint(0,-29),shrine.yaw,roof(27,17,'#41494b'))
group(shrine.x,shrine.z,shrine.yaw,'<path stroke="#fc4b30" stroke-width="4" fill="none" d="M-10 6V-7M10 6V-7M-15 -1H15M-19 -9Q0 -6 19 -9"/>')

const route = (from,to,d=0) => samples(from,to,s=>{
  const p = d ? frame(s).offset(d) : at(s)
  return [p.x,p.z]
})
line(route(0,length),'#664d37',18)
line(route(pavementEnd,pavementStart),'#ffe3b0',15)
const paved = route(pavementStart,length).concat(route(0,pavementEnd))
line(paved,'#35424a',15)
line(paved,'#ffdb93',1.8,'stroke-dasharray="9 7"')
for (const [i,{s,half}] of bridges.entries()) {
  const span = route(s-half,s+half)
  line(span,'#fff7dd',20)
  line(span,i ? '#35424a' : '#afb2ad',15)
}
for (const {start,run,side,offset} of rails) line(route(start,start+run,side*(offset+3)),'#e0e6d9',2)
for (const s of [86,345,695,1100,1530,1970,2350,2690,3030,3470,3800]) {
  const {p,dir} = frame(s)
  group(p.x,p.z,-Math.atan2(dir.z,dir.x),`<path fill="${s < pavementEnd || s > pavementStart ? '#fff4bd' : '#7b5537'}" d="M-6 -6L8 0L-6 6L-2 0Z"/>`)
}
svg.push('</svg>')
writeFileSync('concept/north-shore-layout.png',execFileSync('rsvg-convert',[],{input:svg.join('\n'),maxBuffer:4000000}))
