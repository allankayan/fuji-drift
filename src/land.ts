import { floodedBeds } from './paddy.ts'
import { riceFields } from './rice.ts'
import { gravelGLSL, streamGLSL } from './riverSurface.ts'
import { riverRocks } from './riverStone.ts'
import { channelBed, gravelFans, riverBar, riverStairs, riverWakes, streamLevel, wakeBounds, waterStones } from './riverbar.ts'
import { stackStones } from './stonework.ts'
import { terrainDetail } from './terrain-detail.ts'
import * as T from 'three'
import { bed as ripples, riverGravel, clouds, eastRidge, westRidge, westernPass, kohan, panorama, terrain, riverTerrain, riceLeaf, riceSurface, mudbank, retainingWall, fieldstone } from './materials.ts'
import { Grid, Props, color, pick, random } from './geometry.ts'
import { bridges, frame, paddies, inPaddy, ground, lookout, millEdge, nearby, piers, river, shopEdge, shore, smooth, turnoutEdge, vergeDistance, water, width } from './map.ts'
import { canopyShade, castShade, shadeGLSL } from './light.ts'
import { landStep } from './grass.ts'
import { netRacks } from './gardens.ts'
import { field, woodland } from './planting.ts'
import { openWater, swellVertex, waterLight } from './lake.ts'
import { skylight, goldenHour, villageLight, sunRadius } from './daylight.ts'
import { halfWidth } from './jetty.ts'

function landShade(x: number, z: number, h: number, d: number) {
  const bank = Math.abs(x - river(z)) - width(z),
    coast = shore(x) - z
  const noise =
    0.94 + 0.15 * random() + 0.1 * Math.sin(x * 0.064 + z * 0.042) + 0.08 * Math.sin(z * 0.145 - x * 0.046)
  if (x > 115 && x < 425 && z > 575 && z < 858 && d > 14 && (x < 270 || z < 648)) {
    const row = Math.sin((x + z * 0.27) * 1.3)
    const bed = Math.sin(x * 0.074 + z * 0.02) * Math.cos(z * 0.085 - x * 0.016)
    if (Math.abs(bed) > 0.18) return color(bed < 0 ? 0x809d35 : 0x598839, noise * (1 + 0.35 * row))
  }
  if (millEdge(x, z) < 1.6) return color(0xc3b29c, noise)
  // Replace the turf worn away beneath the hanging nets with shingle.
  if (coast < 23 && netRacks.some(([u,v]) => Math.hypot(x-u,z-v)<4.2)) return color(0xb9ae9b,noise)
  if (coast < 9 + 3 * Math.sin(x * 0.11) || bank < 6) return color(0xcebfa0, noise)
  if (bank < 16 && z < 650) return color(0x778453, noise)
  // Keep the forest side of the turnout grassy. The material wears a
  // clearing through the turf on the pavilion side.
  if (Math.hypot(x - 463, z - 149) < 25 && z < 166)
    return color(0x788741, noise)
  if (x > 300 && x < 390 && z > 812 && z < 858)
    return color(0xc5ac78, noise)
  if (d < 6.35) return color(0xbaaa73, noise)
  if (d < 10) return color(0x84934a, noise)
  // Break up the upper field margins with an uncultivated hedgerow.
  if (x > 984 && x < 1098 && z > 361 && z < 493) return color(0x779344, noise)
  const crop = field(x, z)
  if (crop && d > 14 && bank > 32) {
    const row = Math.sin((x + 0.35 * z + 13 * Math.sin(0.024 * z)) * 0.89)
    // Let green undergrowth show between the stems at driving distance.
    const base = crop === 0xffc526 ? (d<36 ? 0x739733 : 0x899637) : crop === 0x68b79c ? 0x719150 : crop
    return color(base, 0.91 + 0.29 * row + random() * 0.08)
  }
  return color(woodland(x, z) ? 0x6a873f : 0x9ba84c, noise * (0.87 + 0.13 * Math.cos(x * 0.02 + h * 0.12)))
}

export function landscape(scene: T.Scene, props: Props) {
  // Overlap tile boundaries exactly. The finer grid keeps the graded verges smooth.
  for (let i = -1; i <= 6; i++)
    for (let j = -1; j < 4; j++) {
      const grid = new Grid(97, 4)
      const riverTile = i === 2 || (i === 3 && j < 3)
      for (let b = 0; b <= 96; b++)
        for (let a = 0; a <= 96; a++) {
          const x = i * 240 + a * landStep,
            z = j * 240 + b * landStep
          const road = nearby(x, z)
          const base = ground(x,z,road)
          const y = riverTile ? channelBed(x,z,riverBar(x,z,base)) : base
          const shade = landShade(x, z, y, road.d)
          const path = shopEdge(x, z)
          if (path < 2) shade.lerp(color(0xb9a17c), (1 - smooth(path, -1, 2)) * 0.94)
          const clearance = Math.min(road.d - 6.55, shore(x) - z - 2, Math.abs(x - river(z)) - width(z) - 1, path, turnoutEdge(x,z))
          props.cover.terrain.set(x, z, y, shade, clearance)
          const verge = vergeDistance(road)
          if (riverTile) grid.add(x,y,z,shade,Math.abs(x-river(z))-width(z),y-streamLevel(z),verge)
          else grid.add(x, y, z, shade, x/7, z/7, verge)
        }
      const tile = grid.mesh(scene, riverTile ? riverTerrain : terrain)
      // Only the river margin stores data independent of world position.
      if (!riverTile) tile.geometry.deleteAttribute('uv')
      terrainDetail(tile, grid.columns)
    }
  // Carry the foothills beyond the detailed tiles when the map is tilted.
  const skirt = new Grid(193)
  for (let j = 0; j <= 104; j++)
    for (let i = 0; i <= 192; i++) {
      const x = -1196 + i * 20,
        z = -1140 + j * 20
      const edge = Math.max(-240 - x, x - 1680, -240 - z)
      const y = ground(x, z) - Math.max(0, Math.min(60, 4 - edge * 0.35))
      const shade = color(0x447841, 0.8 + random() * 0.35)
      props.cover.hills.set(x, z, y, shade, edge)
      skirt.add(x, y, z, shade)
    }
  skirt.mesh(scene, terrain)
  // Concentrate the existing rows around the moorings. Beyond the
  // swells the surface is flat and can span progressively larger gaps.
  const lake = new Grid(331)
  for (let j = 0; j <= 96; j++)
    for (let i = 0; i <= 330; i++) {
      const x = -900 + i * 10 + Math.sign(i - 165) * Math.max(0, Math.abs(i - 165) - 140) ** 2 * 5,
        coast = shore(x),
        z = j === 0 ? 730 : coast + 2 * (j - 5) + 3.8 * Math.max(0, j - 60) ** 2,
        depth = z - coast
      const shallow = color(0x688d85).lerp(color(0x366778), smooth(depth, 0, 45))
      lake.add(x, 0, z, shallow.lerp(color(0x1e4265), smooth(depth, 18, 151)),depth,0)
    }
  const stream = new Grid(25)
  for (let z = -240; z <= 946; z += 2) {
    const centre = river(z), level = streamLevel(z)
    const fall = (streamLevel(z-1)-streamLevel(z+1))*.5, bend = (river(z+1)-river(z-1))*.5
    for (let j = -12; j <= 12; j++) {
      const across = j * (width(z)+3) / 12
      const x = centre + across
      const depth = level - props.cover.terrain.elevation(x,z)
      // Keep the original nine samples per row in the global scenery seed.
      if (j % 3 === 0) random()
      stream.add(x,level,z,new T.Color(depth,fall,bend),z-shore(x),across)
    }
  }
  // Water has its own shader. Keep the hulls and decking grounded even
  // in the distant chase views.
  const contacts = piers.flatMap(({ x, z, end, boats }) => [
    new T.Vector4(x, (z + end) / 2, halfWidth, (end - z) / 2),
    new T.Vector4(x + 3.82, end + 2, 3*halfWidth, 2),
    ...boats.map(boat => new T.Vector4(boat.x, boat.z, boat.side>0?1.32:1.04, boat.side>0?3.92:2.87))
  ])
  const [upperBridge, bridge] = bridges.map(({s}) => frame(s))
  const wakes=riverWakes()
  const waterMat = new T.ShaderMaterial({
    uniforms: {
      ...waterLight,
      skylight, goldenHour, villageLight,
      time: { value: 0 },
      skyMap: { value: panorama },
      clouds: { value: clouds },
      westRidge: { value: westRidge },
      westernPass: { value: westernPass },
      eastRidge: { value: eastRidge },
      contacts: { value: contacts },
      canopyShade: { value: canopyShade },
      current: { value: ripples },
      riverbed: { value: kohan },
      riverGravel: { value: riverGravel },
      wakes: { value: wakes.texture },
      wakeBounds: { value: new T.Vector4(...wakeBounds) },
      upperBridge: { value: new T.Vector4(upperBridge.p.x, upperBridge.p.z, upperBridge.right.x, upperBridge.right.z) },
      bridge: { value: new T.Vector4(bridge.p.x, bridge.p.z, bridge.right.x, bridge.right.z) }
    },
    vertexColors: true,
    side: T.DoubleSide,
    vertexShader: `
      ${swellVertex}
      varying vec3 pos, tint;
      varying float depth, across;
      void main(){
        tint=color; pos=position; depth=uv.x; across=uv.y;
        // Keep pos on the reference plane for river selection and the mirror.
        vec3 surface = position;
        surface.y += lakeSwell(position,depth);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(surface,1.);
      }`,
    fragmentShader: `
      ${skyShader}
      ${shadeGLSL}
      uniform float time;
      uniform sampler2D current,riverbed,wakes;
      uniform vec4 wakeBounds;
      uniform vec4 bridge;
      varying float depth, across;
      uniform vec4 contacts[${contacts.length}];
      varying vec3 pos,tint;
      ${openWater}
      ${gravelGLSL}
      ${streamGLSL}
      void main(){
        vec3 ray = normalize(pos-cameraPosition);
        bool inRiver = pos.y > 0. && pos.x < 990.;
        if (inRiver && pos.z <= 899.) {
          gl_FragColor = vec4(runningWater(ray),1.);
          #include <colorspace_fragment>
          return;
        }
        float shade = 0.;
        if (!inRiver && pos.z < ${Math.ceil(Math.max(...piers.map(p => p.end)) + 9)}.) {
          vec2 ripple = pos.xz + .23*sin(pos.zx*2.6+sin(pos.xz*.84)+time*.8);
          for(int i=0; i<${contacts.length}; i++){
            vec4 contact = contacts[i];
            vec2 edge = abs(ripple - contact.xy) - contact.zw;
            shade = max(shade, 1. - smoothstep(-.6, 2.4, max(edge.x,edge.y)));
          }
        }
        vec3 water = openWater(pos.xz,ray,distance(cameraPosition,pos),shade,
                               inRiver ? vec3(.138,.266,.235) : tint);
        if (inRiver) water = mix(runningWater(ray),water,smoothstep(899.,941.,pos.z));
        gl_FragColor=vec4(water,1.);
        #include <colorspace_fragment>
      }`
  })
  const flooded = floodedBeds(waterMat.uniforms.time)
  const plantRice = riceFields(props.local,riceLeaf,riceSurface,waterMat.uniforms.time,flooded.root)
  for (const [cx, cz, y, w, d] of paddies) {
    props.cover.terrain.clear(cx, cz, w, d)
    const rim = new Grid(6), wall = new Grid(3)
    for (const sign of [-1,1]) for (const along of [true,false]){
      rim.startStrip()
      wall.startStrip()
      const span=along ? w : d
      // Continue each exposed stone face down into the sloping bank.
      // Keep courses level across changes in the depth of the backfill.
      const across = along ? d : w
      // Wrap the outer bank around the square water bed. Adjacent runs
      // meet halfway around the arc, with the same radial direction.
      function edgePoint(u: number, offset: number, height: number, outward?: T.Vector3) {
        const side = (u-span)*(1+offset/span)
        const radius = Math.max(0,offset+.28)
        const end = Math.sign(side)*Math.max(0,Math.abs(side)-(span-.28))
        const scale = radius ? radius/Math.hypot(end,radius) : 1
        const a = side-end*(1-scale), b = sign*(across+offset-radius*(1-scale))
        if (outward) outward.set(along ? end : sign*radius,0,along ? sign*radius : end).normalize()
        return new T.Vector3(cx+(along ? a : b),y+height,cz+(along ? b : a))
      }
      let depth = .56
      for (let u = 0; u <= 2*span; u++) {
        const p = edgePoint(u,2.7,0)
        depth = Math.max(depth,y-props.cover.terrain.elevation(p.x,p.z)+.48)
      }
      const footOffset = Math.min(2.55,1.66+.145*depth)
      stackStones(scene,fieldstone,{
        seed: cx*123+cz*43+sign*7+Number(along), length: 2*span,
        setting: 'paddy', plants: props,
        section: u => {
          const outward = new T.Vector3()
          return { foot: edgePoint(u,footOffset,-depth), crown: edgePoint(u,1.55,.29,outward), outward }
        }
      })
      for (let i=-3*span; i<=3*span; i++) {
        const x=along ? i/3 : w*sign, z=along ? d*sign : i/3
        const u=cx+x, v=cz+z, phase=u*.68+v*1.1
        const lip=.30+.053*Math.cos(2.4*phase)+.034*Math.cos(5.3*phase)
        const rough=.095*Math.cos(3.1*phase)
        const drift = Math.sin(u*.87+v*1.63) + .58*Math.cos(phase*4.4)
        const ledge = -.18 + rough + .077*drift
        // Undercut the toe in places. Leave broken shelves of damp mud
        // just clear of the water and a worn footpath between the weeds.
        for (const [offset,height,tint] of [
          [ledge-.16,-.095,0x806c54], [ledge,.024+.033*drift,0xbda993],
          [.14+rough,.13+.047*drift,0xd0c2a0], [.35,lip,0xdaca97],
          [.73,lip+.019*drift,0xfff0d7], [1.49,lip+.02,0xd3c58a]
        ]) {
          const p=edgePoint(i/3+span,offset,height)
          rim.add(p.x,p.y,p.z,color(tint),p.x*.39,p.z*.39)
        }
        for (const [offset,height] of [[1.49,lip+.02],[1.63+rough,-.34],[footOffset,-depth]]) {
          const p=edgePoint(i/3+span,offset,height)
          wall.add(p.x,p.y,p.z,color(0x706d54),i/9,height*.31)
        }
        if (drift > -.42) {
          const toe = edgePoint(i/3+span,ledge,.016+.033*drift)
          const r = .075 + .071*Math.cos(phase*8.6)**2 + .042*drift
          props.place('pebble',toe.x,toe.y,toe.z,1.58*r,.81*r,r,0x91806a,phase)
        }
        if (drift < .68) {
          const tuft = edgePoint(i/3+span,.35,lip-.033)
          const h = .2-.079*drift+.098*Math.sin(phase*7)**2
          props.place('foxtail',tuft.x,tuft.y+.31*h,tuft.z,1.26*h,h,h,0xc0cf84,phase)
          if (drift < -.34)
            props.place(i%7 ? 'woodFern' : 'buttercup',tuft.x,tuft.y+.22*h,tuft.z,1.62*h,h,h,0xb6cf74,phase+1.23)
        }
        const {x:a,z:b}=edgePoint(i/3+span,1.35,0)
        if (i%2===0) {
          const h=.29+.18*Math.cos(2.46*phase)
          props.cover.add(a,b,i%4?'sedge':'leaves',h,y+lip)
        }
        if(Math.abs(i)%5===1)props.place('foxtail',a,y+lip+.12,b,.5,.5,.48,0xcbce8f,phase)
        // Sedge roots hold the lip of an exposed terrace. Let fern tips
        // hang down over the stones, with breaks where water runs off.
        const drop = y - props.cover.terrain.elevation(u+x*2.7/w, v+z*2.7/d)
        const patch = Math.cos(phase*.79) + .58*Math.sin(u*1.73 - v*.27)
        if (drop > .81 && patch > -.27 && i%2) {
          const h = .46 + .25*patch + .21*Math.sin(phase*7)**2
          props.cover.add(a,b,i%3 ? 'leaves' : 'plume',h,y+lip-.11)
          if (patch > .41 && i%3)
            props.place('fern',a,y+lip+.14*h,b,1.66*h,h,1.38*h,0xb6cb6e,phase)
        }
        // The narrow bank below a wall has more area than its footprint
        // on the map. Plant along its contours between the flooded beds.
        if (drop > 1.55 && i%2 === 0) {
          const reach = 2.96 + .61*Math.sin(phase*5.31)
          const px = along ? u : u + sign*reach, pz = along ? v + sign*reach : v
          if (inPaddy(px,pz) || nearby(px,pz).d < 8.5) continue
          const base = props.cover.terrain.elevation(px,pz)
          const h = 1.29 + .48*patch
          props.cover.add(px,pz,i%3 ? 'leaves' : 'plume',h,base,along ? 0 : Math.PI/2)
          if (patch > .25)
            props.place('thicket',px,base+.24*h,pz,1.54*h,h,h,0xacc382,phase)
        }
      }
    }
    rim.mesh(scene,mudbank)
    wall.mesh(scene,retainingWall)
    // Bushes break up the profiles of the upper embankments.
    if (cx < 1100) {
      for (let j = -d; j <= d; j += 1.65) {
        const h = 2.2 + 0.76 * Math.sin(j * 1.52) + 0.58 * Math.sin(j * 0.42)
        props.place('branch', cx + w + 1, y + 0.38 + h * 0.16, cz + j, 3.8, h, 3.3, 0xb5dc82, j)
      }
    }
    plantRice(cx,cz,y,w,d)
    flooded.add(scene,cx,cz,y,w,d)
  }
  // Strewn stones and uncut sedges on the bank beside each jetty.
  for (const { x } of piers)
    for (const side of [-1, 1])
      for (let i = 0; i < 120; i++) {
        const a = i * 2.4
        const u = x + side * (3.25 + 0.089 * i + 0.83 * Math.sin(a))
        const v = shore(u) - 4.5 + 6.8 * Math.sin(i * 1.52)
        const y = ground(u, v)
        const r = 0.22 + 1.15 * Math.sin(a * 1.27) ** 6
        if (v > shore(u) - 3 || i % 6 === 0)
          props.place('boulder', u, y - 0.08, v, r * 1.6, r, r * 1.25, 0xaaa799, a)
        else props.cover.add(u, v, i % 2 ? 'plume' : 'sedge', 0.6 + 0.62 * r)
      }
  lake.mesh(scene, waterMat, false)
  stream.mesh(scene, waterMat, false)
  const rocks = riverRocks(props.local,fieldstone.map!,fieldstone.normalMap!)
  for (let i = 0; i < 3300; i++) {
    const lakeSide = i < 1550,
      z0 = random() * 925,
      x0 = random() * 1750 - 159
    const z = lakeSide ? shore(x0) + random() * 12 - 10 : z0
    const x = lakeSide ? x0 : river(z) + pick([-1, 1]) * width(z) * (0.52 + random() * 0.91)
    if (lakeSide && piers.some(pier => Math.abs(pier.x - x) < 13)) continue
    const r = 0.5 + random() ** 3 * (lakeSide ? 3 : 6)
    const tint = pick([0xeee6cc, 0xfffdec, 0xc6d4cd, 0xffffff])
    const yaw = random() * 6
    // Keep the working beach clear of boulders. Draw the same random
    // numbers here so stones elsewhere on the shore stay in place.
    if (lakeSide && x > 450 && x < 472 && z < 918) continue
    const village = x > 140 && x < 685 && z > 621 && z < 951
    if (lakeSide) {
      const y = village ? props.cover.terrain.elevation(x,z) : ground(x,z)
      if (village) {
        castShade(x,z,1.65*r,.96)
        castShade(x-.29*r,z-.33*r,1.14*r,.9)
      }
      if (Math.abs(x-river(z)) < width(z)+10) {
        if (y+.34*r > 0) rocks.add(x,y-.1*r,z,r*1.6,r,r*1.2,yaw,color(tint))
      } else props.place('boulder',x,village ? y-.18*r : y,z,r*1.6,r,r*1.2,tint,yaw)
      continue
    }
    const size = r*(z < 625 ? .8 : .64)
    if (riverStairs.occupied(x,z,size)) continue
    const bottom = props.cover.terrain.elevation(x,z)
    const level = streamLevel(z)
    const y = bottom > level ? bottom-.18*size : Math.min(level-.13*size,bottom+.32*size)
    if (y+.49*size < level) continue
    if (Math.abs(y-level)<.42*size) wakes.add(x,z,.83*size)
    castShade(x,z,1.38*size,.9)
    rocks.add(x,y,z,1.59*size,size*(.85+.22*Math.sin(yaw*4)),1.28*size,yaw,
      color(tint,.72+.33*Math.sin(yaw*18)))
  }
  for(const {x,z,r,yaw,height,shade} of waterStones()) {
    const surface=streamLevel(z)
    const bottom=props.cover.terrain.elevation(x,z)
    if (bottom>surface) continue
    const y = surface-.14*r
    rocks.add(x,y,z,1.61*r,height*r,1.27*r,yaw,color(0xe4e3de,shade))
    wakes.add(x,z,r)
    castShade(x,z,r*1.48,.93)
  }
  // Alternate shingle bars with clumps of sedge. The feet of the
  // plants use the actual terrain triangles including the new gravel.
  for(let i=0;i<2200;i++){
    const z=667+i*.084
    const side=i%2?1:-1
    const patch=Math.sin(z*.29+side)+.62*Math.cos(z*.87)
    const offset=2.27+patch+7.13*Math.sin(i*2.174)**3
    const x=river(z)+side*(width(z)+offset)
    const road=nearby(x,z)
    if((road.d<8.4&&x<603)||(side<0&&x<567)||riverStairs.occupied(x,z,.65))continue
    const y=props.cover.terrain.elevation(x,z)
    const dry=y-water(z)
    if(dry<-.47)continue
    const r=.186+.197*Math.sin(i*1.472)**2+.84*Math.cos(i*.31434)**10
    if(offset<1.6 || (i%4===0&&patch<.46)){
      rocks.add(x,y-r*.155,z,r*1.61,r,r*1.17,i*.647,
        color(i%3?0xfefdfa:0xc9b596,.66+.54*Math.sin(i*1.79)**2))
      if(r>.49)castShade(x,z,r*1.47,.81)
      continue
    }
    const size=.97+.36*patch+.46*Math.sin(i*7.3)
    const h=road.d<9?size*.54:size
    if(i%8===0&&patch>-.26&&offset>3.1&&road.d>10){
      props.place('branch', x,y+.73*h,z,3.54*h,2.4*h,3.25*h,0xacc17e,i)
      castShade(x,z,2.67*h,.68)
    }
    else if(i%7===0&&patch>-.52) props.place('fern',x,y+.38*h,z,h*1.57,h*1.28,h*1.46,0x9eba6d,i)
    else props.cover.add(x,z,i%3?'plume':'sedge',h*1.377)
  }
  // Reeds collect against the outcrops on the steep opposite bank.
  // Ferns follow the waterline and give way to twiggy shrubs uphill.
  for (let i = 0; i < 620; i++) {
    const z = 706 + i * .1017
    const x = river(z) + width(z) + 3.42 + 3.13 * Math.sin(i * 2.35)
    if (nearby(x, z).d < 9.5) continue
    const y = props.cover.terrain.elevation(x, z)
    const rise = y - water(z)
    const patch = Math.cos(z * .32) + .42 * Math.sin(1.7 * z + x)
    const h = .83 + .28 * patch + .31 * Math.sin(i * 1.7)
    if (i % 5) {
      props.cover.add(x, z, i % 4 ? 'plume' : 'sedge', h * 1.43)
    } else if (rise > .03 && patch > -.94) {
      if (rise > 1.24 && i % 3 === 0) {
        props.place('thicket', x, y + .24 * h, z, 2.52 * h, 1.38 * h, 1.84 * h, 0xacc687, i)
        props.place('shadeLeaves', x, y, z, 1.47 * h, .83 * h, h, 0xdef1be, i + .62)
        castShade(x, z, 1.4 * h, .54)
      } else {
        props.place('woodFern', x, y + .31 * h, z, 1.72 * h, h, h, 0x8db88d, i)
        if (patch > -.31)
          props.place('swordFern', x, y, z, 1.27 * h, 1.46 * h, 1.27 * h, 0xc3ca8d, i + .79)
      }
    }
  }
  for (const {x,z,r,margin,yaw,shade,plant} of gravelFans()) {
    const y = props.cover.terrain.elevation(x,z)
    const rise = y-streamLevel(z)
    if (rise < -.29*r || (z > 725 && z < 767 && x < river(z) && margin > -.34)) continue
    const gorge = z < 620
    if (rise > .19 && margin > .47 && plant < (gorge ? .38 : .16)) {
      if (nearby(x,z).d < 8) continue
      const size = .54 + 1.37*r + .53*shade
      if (plant < .042) {
        props.place('woodFern',x,y+.26*size,z,1.49*size,size,1.32*size,0x93af71,yaw)
        castShade(x,z,size*.95,.74)
      } else props.cover.add(x,z,plant < .14 ? 'plume' : 'sedge',size)
      continue
    }
    const tone = shade > 1.24 ? 0xf6e2ca : shade < .78 ? 0xbbc5c6 : 0xf4f3ed
    rocks.add(x,y-.072*r,z,1.46*r,.67*r,1.06*r,yaw,color(tone,shade))
    if (r > .39) {
      castShade(x,z,r*1.41,.84)
      if (Math.abs(rise) < .23*r) wakes.add(x,z,.68*r)
    }
  }
  // Root clusters above the flood line. On the steep cut, fern fronds
  // spill over the gravel, while rushes take the lower pockets of silt.
  for (let i=0; i<2850; i++) {
    const upper = i < 2048
    const z = upper ? 144 + .067*i : 697 + .087*(i-2048)
    const side = upper && i%2 ? -1 : 1
    const band = .54 + .46*Math.sin(z*.39+side*2.7)
    const offset = (upper ? 5.3 : 3.4) + (upper ? 5.8 : 3.6)*Math.sin(i*2.83)
    const x = river(z) + side*(width(z)+offset)
    const y = props.cover.terrain.elevation(x,z)
    const rise = y-water(z)
    if (rise < .13 || nearby(x,z).d < 8.5 || band+.15*offset < .58) continue
    const h = .48 + .58*band + .76*Math.sin(i*3.93)**2
    if (i%7===0 && rise > .64) {
      props.place('woodFern',x,y+.23*h,z,1.66*h,h,1.35*h,0xacc58a,i)
      props.place('swordFern',x,y,z,1.27*h,1.25*h,1.07*h,0xc3ca8d,i+.79)
      castShade(x,z,1.07*h,.78)
    } else if (i%13===0 && offset > 4) {
      props.place('thicket',x,y+.32*h,z,1.9*h,1.34*h,1.8*h,0xa7ba71,i)
      castShade(x,z,1.6*h,.71)
    } else props.cover.add(x,z,i%3 ? 'sedge' : 'plume',h)
  }
  rocks.flush()
  return waterMat.uniforms.time
}

// Project the painting around the southern bearing. Continue the cloud
// banks around the other three sides without repeating the peak.
const skyShader = `
  uniform sampler2D skyMap, clouds, eastRidge, westRidge, westernPass;
  uniform vec4 skylight;
  uniform float goldenHour, villageLight;
  vec3 skyColor(vec3 ray, bool showDisc) {
    vec3 d = normalize(ray);
    float bearing = atan(cameraPosition.x - 600., 5260. - cameraPosition.z);
    float a = atan(-d.x,d.z) - bearing;
    a = atan(sin(a),cos(a));

    float u = .5 + a / 1.24;

    float elevation = asin(clamp(d.y,-1.,1.));
    float v = .04 + (elevation + cameraPosition.y / 3900.) * 3.11;
    // Allow a little more sky above Fuji from the high north ridge.
    float high = 1.-smoothstep(25.,140.,distance(cameraPosition.xz,vec2(${lookout.x},${lookout.z})));
    float peakV = v + (.103+.125*high)*(v-.05);
    vec3 sky = texture2D(skyMap,clamp(vec2(u,peakV),.005,.998)).rgb;
    // A second bank of cumulus above the west shoulder. Extract the
    // bright tops from the far edge of the same photographic panorama.
    if (high > 0. && a < -.06 && a > -.56) {
      vec2 uv = vec2(.91 + (a+.33)*.55, .184 + .765*v);
      vec3 cloud = texture2D(skyMap,uv).rgb;
      float fringe = smoothstep(.265,.49,cloud.r) * smoothstep(.35,.52,v);
      fringe *= (1.-smoothstep(.937,.998,uv.x))*smoothstep(-.56,-.44,a);
      fringe *= smoothstep(.44,.55,v-1.08*(a+.33));
      sky = mix(sky,cloud,high*fringe);
    }
    sky = mix(sky,sky*vec3(.89,1.015,1.091)+vec3(.013,.029,.058),high*(1.-smoothstep(.2,.6,v)));
    float sweep = a < 0. ? a+6.283185 : a;
    // The seams overlap behind the cedar ridges. Each side of the lake
    // has its own skyline. No mirroring as the camera passes due north.
    vec2 westUV = vec2(1.-(sweep-.41)*.347, .012+v*.876);
    vec2 northUV = vec2((sweep-2.94)*.352, .023+v*.947);
    vec3 west = texture2D(westRidge,clamp(westUV,.003,.997)).rgb;
    vec3 north = texture2D(clouds,clamp(northUV,.003,.997)).rgb;
    // Continue the ridge up to the saddle behind Cherry Lane. Project
    // from a fixed bearing for the distant range. Keep the shoreline of
    // the same height in the direct view, wet roads and lake reflections.
    float pass = atan(-d.x,d.z);
    vec2 passUV=vec2(1.-.55*(pass-.65),.012+1.066*v);
    float margin=min(passUV.x,1.-passUV.x);
    // Both panoramas have foothills on their ends. Match the silhouette
    // heights there so the sky never shows through the middle of a hill.
    passUV.y+=max(0.,v)*(1.-smoothstep(0.,.265,margin))*mix(1.17,1.46,passUV.x);
    vec3 saddle=texture2D(westernPass,clamp(passUV,.003,.997)).rgb;
    saddle=mix(saddle, vec3(.083,.24,.63), smoothstep(.83,.993,passUV.y));
    float ridgeBlend=smoothstep(.003,.081,margin);
    float cloudBlend=smoothstep(.125,.37,margin);
    west=mix(west,saddle,mix(ridgeBlend,cloudBlend,smoothstep(.418,.824,passUV.y)));
    vec3 hills = mix(west, north, smoothstep(2.98,3.37,sweep));
    float haze = 1.-smoothstep(.14,.66,v);
    hills = mix(hills*vec3(.92,.9,.87),vec3(.235,.324,.47),.24*haze);
    sky = mix(sky,hills,smoothstep(.46,.606,abs(a)));
    // The eastern range rises above the near foothills at the summit.
    // Use the same compass bearing for the sky, cube probe and water.
    float azimuth = atan(d.z,d.x);
    float summit = 1.-smoothstep(80.,225.,distance(cameraPosition.xz,vec2(882.,155.)));
    float bridge = 1.-smoothstep(107.,223.,distance(cameraPosition.xz,vec2(652.,208.)));
    float ridge = (1.-smoothstep(.35,.52,abs(azimuth-.134))) * max(bridge,summit);
    // Let the eastern shore show below the distant peaks on the viaduct.
    ridge *= mix(1.,smoothstep(-.043,.005,elevation),bridge);
    vec2 uvEast = vec2(.5+(azimuth-.134)*.945,.061+elevation*2.68);
    vec3 mountains = texture2D(eastRidge,clamp(uvEast,.003,.997)).rgb;
    // Match clear blue portions to the zenith gradient while keeping
    // the white cloud edges intact.
    float blue = smoothstep(.13,.5,mountains.b-mountains.r);
    mountains = mix(mountains*.83+vec3(.051,.061,.071),vec3(.115,.315,.68),
      blue*smoothstep(.48,.97,uvEast.y));
    sky = mix(sky,mountains,ridge);
    // Match the luminance of the bare sky, preserving the top edges of
    // the cumulus. Use elevation for zenith colour, independent of heading.
    vec3 zenith = mix(vec3(.071,.233,.59),vec3(.018,.089,.29),smoothstep(.11,.88,elevation));
    float clear = smoothstep(.109,.372,sky.b-sky.r);
    sky = mix(sky,zenith,max(clear*smoothstep(.52,1.05,v),smoothstep(.89,1.19,v)));
    float toward = 1.-min(1.,dot(d,skylight.xyz));
    sky = mix(sky,vec3(.44,.481,.535),(.36-.24*goldenHour)*skylight.w);
    // Resolve the solar limb separately from the atmospheric aureole.
    float radius = length(d-skylight.xyz);
    float edge = max(.0004, .65*fwidth(radius));
    float disc = 1.-smoothstep(${sunRadius}-edge,${sunRadius}+edge,radius);
    // Keep headroom in the backlit clouds for the bright disc and spikes.
    float backlight = exp(-toward*(6.+4.4*villageLight));
    vec3 sunTint = mix(vec3(.69,.56,.4),vec3(.84,.80,.78),villageLight);
    sky *= mix(vec3(1.),sunTint,backlight);
    // Dry air above the lake reveals more blue between the sunlit
    // cumulus. Keep the low range and clouds at their original values.
    float blueSky = smoothstep(.042,.246,sky.b-sky.r)*smoothstep(.247,.59,v);
    sky = mix(sky, sky*vec3(.33,.65,.906), blueSky*villageLight*backlight);
    vec3 gleam = mix(vec3(1.,.626,.276),vec3(1.,.45,.16),goldenHour);
    gleam = mix(gleam,vec3(1.,.769,.508),villageLight);
    float halo = (.25-.201*villageLight)*backlight + (.19-.052*villageLight)*exp(-toward*115.) + .35*exp(-radius*61.);
    // The lake integrates the disc separately over the wave slopes.
    return sky+gleam*halo+vec3(10.,8.7,6.1)*(showDisc ? disc : 0.);
  }
`

export function horizon(scene: T.Scene) {
  const sky = new T.Mesh(
    new T.SphereGeometry(8600, 48, 24),
    new T.ShaderMaterial({
      uniforms: { skylight, goldenHour, villageLight, skyMap: { value: panorama }, clouds: { value: clouds }, eastRidge: { value: eastRidge }, westRidge: { value: westRidge }, westernPass: { value:westernPass } },
      side: T.BackSide,
      depthWrite: false,
      // Pin the panorama to the far plane even for the short-range reflection probe.
      vertexShader: `varying vec3 dir;
        void main(){
          dir=position;
          vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*dir,1.);
          gl_Position=clip.xyww;
        }`,
      fragmentShader: `
        ${skyShader}
        varying vec3 dir;
        void main(){
          gl_FragColor=vec4(skyColor(dir,true),1.);
          #include <colorspace_fragment>
        }`
    })
  )
  // Depth-test the distant panorama after opaque surfaces and before glass.
  sky.renderOrder = 5
  scene.add(sky)
  return sky
}
