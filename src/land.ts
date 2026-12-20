import { riverBar, riverStairs, riverWakes, wakeBounds, waterStones } from './riverbar.ts'
import { terrainDetail } from './terrain-detail.ts'
import * as T from 'three'
import { bed as ripples, clouds, eastRidge, westRidge, westernPass, kohan, panorama, terrain, riverTerrain, mudbank, retainingWall } from './materials.ts'
import { Grid, Props, color, pick, random } from './geometry.ts'
import { bridges, frame, paddies, inPaddy, ground, lookout, millEdge, nearby, piers, river, shopEdge, shore, smooth, water, width } from './map.ts'
import { canopyShade, castShade, shadeGLSL } from './light.ts'
import { landStep } from './grass.ts'
import { netRacks } from './gardens.ts'
import { field, woodland } from './planting.ts'
import { openWater, waterLight } from './lake.ts'
import { skylight, goldenHour } from './daylight.ts'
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
  if (bank < 16 && z < 650) return color(0x888d79, noise)
  if (
    (Math.hypot(x - 463, z - 149) < 25 && z < 166) ||
    (x > 300 && x < 390 && z > 812 && z < 858)
  )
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
      const grid = new Grid(97)
      const lowerRiver = i===2 && j>=2
      for (let b = 0; b <= 96; b++)
        for (let a = 0; a <= 96; a++) {
          const x = i * 240 + a * landStep,
            z = j * 240 + b * landStep
          const road = nearby(x, z)
          const base = ground(x,z,road)
          const y = lowerRiver ? riverBar(x,z,base) : base
          const shade = landShade(x, z, y, road.d)
          const path = shopEdge(x, z)
          if (path < 2) shade.lerp(color(0xb9a17c), (1 - smooth(path, -1, 2)) * 0.94)
          const clearance = Math.min(road.d - 6.55, shore(x) - z - 2, Math.abs(x - river(z)) - width(z) - 1, path)
          props.cover.terrain.set(x, z, y, shade, clearance)
          if (lowerRiver) grid.add(x,y,z,shade,Math.abs(x-river(z))-width(z),y-water(z))
          else grid.add(x, y, z, shade)
        }
      terrainDetail(grid.mesh(scene, lowerRiver ? riverTerrain : terrain), grid.columns)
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
  const lake = new Grid(331)
  for (let j = 0; j <= 96; j++)
    for (let i = 0; i <= 330; i++) {
      const x = -900 + i * 10 + Math.sign(i - 165) * Math.max(0, Math.abs(i - 165) - 140) ** 2 * 5,
        z = 730 + j * 5 + j * j * 0.45,
        depth = z - shore(x)
      const shallow = color(0x688d85).lerp(color(0x366778), smooth(depth, 0, 45))
      lake.add(x, 0, z, shallow.lerp(color(0x1e4265), smooth(depth, 18, 151)),depth,0)
    }
  const stream = new Grid(9)
  for (let z = -240; z <= 946; z += 2)
    for (let j = -4; j <= 4; j++) {
      const x = river(z) + (j * (width(z) + 1)) / 4
      const tint = color(Math.abs(j) > 2 ? 0x4d8177 : 0x275659, 0.85 + random() * 0.3)
      stream.add(x, water(z) + 0.04, z, tint.lerp(color(0x688d85), smooth(z, 917, 945)), width(z) - Math.abs(x-river(z)), x-river(z))
    }
  // The main shadow camera doesn't reach the landings from the road.
  // Keep the hulls and decking grounded even in the distant chase views.
  const contacts = piers.flatMap(({ x, z, end, boats }) => [
    new T.Vector4(x, (z + end) / 2, halfWidth, (end - z) / 2),
    new T.Vector4(x + 3.82, end + 2, 3*halfWidth, 2),
    ...boats.map(boat => new T.Vector4(boat.x, boat.z, boat.side>0?1.32:1.04, boat.side>0?3.92:2.87))
  ])
  const bridge = frame(bridges[1].s)
  const wakes=riverWakes()
  const waterMat = new T.ShaderMaterial({
    uniforms: {
      ...waterLight,
      skylight, goldenHour,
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
      paddySoil: { value:mudbank.map },
      wakes: { value: wakes.texture },
      wakeBounds: { value: new T.Vector3(...wakeBounds) },
      bridge: { value: new T.Vector4(bridge.p.x, bridge.p.z, bridge.right.x, bridge.right.z) }
    },
    vertexColors: true,
    side: T.DoubleSide,
    vertexShader: `
      varying vec3 pos, tint;
      varying float depth, across;
      void main(){
        tint=color; pos=position; depth=uv.x; across=uv.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      ${skyShader}
      ${shadeGLSL}
      uniform float time;
      uniform sampler2D current,riverbed,wakes,paddySoil;
      uniform vec3 wakeBounds;
      uniform vec4 bridge;
      varying float depth, across;
      uniform vec4 contacts[${contacts.length}];
      varying vec3 pos,tint;
      ${openWater}
      void main(){
        vec2 p=pos.xz;
        p += vec2(.23,.18)*sin(p.yx*2.6+sin(p*.84)+time*.8);
        float a=sin(p.x*1.72+p.y*5.2+time*2.1+sin(p.x*3.1));
        float b=cos(p.y*8.6-time*2.5+cos(p.x*.87+p.y*1.4));
        float footprint = length(fwidth(p));
        float detail=1.-smoothstep(.18,1.,footprint);
        float sparkle=smoothstep(1.9,2.,a+b)*detail;
        vec3 ray = normalize(pos-cameraPosition);
        vec3 reflected = vec3(ray.x, -ray.y, ray.z);
        reflected.y += .064*(a+b)*detail;
        reflected.x += .011*a*detail;
        float lake = pos.y == 0.0 ? 1.0 : step(990.,p.x)*step(1.,pos.y);
        float glint = pow(max(0.,dot(ray.xz,normalize(skylight.xz))),24.);
        float far = smoothstep(90.,570.,distance(cameraPosition,pos)) * (1.-smoothstep(200.,1200.,cameraPosition.y));
        float waves=sin(p.y*1.8+sin(p.x*.35+p.y*.34+time)*2.-time);
        vec3 blue = mix(tint,skyColor(reflected)*vec3(.67,.78,.87),mix(.15,.43+.28*far,lake));
        float broad = sin(p.y*.38+sin(p.x*.095-time)+time*1.35) + cos(p.x*.27+p.y*.63+time);
        float glitter = sparkle * (.46+glint*2.) * (1.-.97*far)
                      + smoothstep(1.92,2.,broad)*(.09+glint*.65)*(1.-smoothstep(.55,2.4,footprint));
        float chop = sin(p.y*.54+sin(p.x*.44+p.y*.23-time))*cos(p.x*.17+p.y*.45+time);
        chop = mix(chop,sin(p.y*.08+time)*cos(p.x*.04+p.y*.13+time),far);
        float shade = 0.;
        if (pos.y == 0. && p.y < ${Math.ceil(Math.max(...piers.map(p => p.end)) + 9)}.) {
          vec2 ripple = p + .28 * vec2(a,b);
          for(int i=0; i<${contacts.length}; i++){
            vec4 contact = contacts[i];
            vec2 edge = abs(ripple - contact.xy) - contact.zw;
            shade = max(shade, 1. - smoothstep(-.6, 2.4, max(edge.x,edge.y)));
          }
        }
        if(pos.y==0.) {
          gl_FragColor=vec4(openWater(pos.xz,ray,distance(cameraPosition,pos),shade),1.);
          #include <colorspace_fragment>
          return;
        }
        vec3 surface = blue*(1.+.065*chop+(.085*waves+.045*a)*detail)+glitter;
        // Fine capillary ripples break up the reflection beyond the docks.
        vec3 seed = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
        seed += dot(seed,seed.yzx+33.33);
        float grain = fract((seed.x+seed.y)*seed.z);
        float flash = smoothstep(.83,1.,grain+.09*chop+.06*waves);
        // The lower river is shallow enough to see through. Advect the
        // small waves downstream. Refraction bends the submerged gravel,
        // but the stones themselves stay fixed in world coordinates.
        if (pos.y>0. && pos.z>630. && pos.z<906. && pos.x<785.) {
          vec2 src = vec2(across, pos.z - 1.41*time);
          vec2 flow = vec2(texture2D(current,src*.083).r,
                           texture2D(current,src.yx*.187-vec2(time*.037,0.)).r)-.5;
          float turbulence = .72*flow.x + .39*flow.y;
          float shore = 1.-smoothstep(.15,8.2,depth+flow.x*2.);
          float low = smoothstep(630.,667.,pos.z)*(1.-smoothstep(854.,906.,pos.z));
          vec2 uv = abs(fract((pos.xz+.27*flow)*.235)*2.-1.);
          vec3 stones = texture2D(riverbed, vec2(.509,.009)+.482*uv).rgb;
          float contact = shelter(pos.xz+.37*flow);
          float parapet = dot(pos.xz-bridge.xy, bridge.zw);
          float overhang = 1.-smoothstep(4.8,8.3,abs(parapet-4.1+turbulence));
          float edge = 1.-smoothstep(.09,.47,abs(contact-.42));
          float wake = texture2D(wakes,(pos.xz+1.27*flow-wakeBounds.xy)/wakeBounds.z).r;
          float crest = texture2D(current,(src+.74*flow)*vec2(.51,.68)).r;
          float froth = smoothstep(.59,1.18,wake*.45+crest*.88+.87*turbulence+.39*grain-.22);
          froth *= (wake+.19*edge)*(.26+.98*crest);
          float fresnel = .126+.312*pow(1.-clamp(-ray.y,0.,1.),4.);
          vec3 sky = vec3(.38,.575,.79)*(.69+.64*turbulence+.124*a+.07*b);
          sky *= 1.-.39*shore;
          vec3 channel = mix(vec3(.009,.051,.056),stones*vec3(.64,.89,.86),.098+.77*shore+.121*wake);
          channel *= 1.+.43*turbulence+.069*waves+.036*a;
          vec3 stream = mix(channel,sky,fresnel);
          stream += detail*(.043*flash+.136*sparkle);
          stream *= 1.-.613*contact;
          stream += (.23+.59*detail)*froth*vec3(.77,.85,.82);
          stream *= 1.-.61*overhang;
          surface = mix(surface,stream,low);
        }
        // Quiet shallow water in the flooded plots. The raised banks cut
        // off the sky at the edge, revealing wet straw and silt underneath.
        if (pos.y>1. && pos.x>990.) {
          float edge=min(depth,across);
          vec2 ripple=vec2(a,b)*(.003+.007*detail);
          float textureHeight=texture2D(current,pos.xz*.127).r;
          vec3 sediment=texture2D(paddySoil,pos.xz*.32 + ripple).rgb;
          vec3 mud=mix(sediment*1.6,vec3(.113,.097,.046),smoothstep(.0,3.8,edge)*.66);
          float sky=smoothstep(.03,1.2,edge+.64*(textureHeight-.5));
          float fresnel=.073+.83*pow(1.-clamp(-ray.y,0.,1.),5.);
          vec3 reflection=skyColor(normalize(vec3(ray.x+ripple.x,-ray.y+.032*b,ray.z)));
          reflection=mix(vec3(.134,.15,.063),reflection,smoothstep(.06,.38,-ray.y+textureHeight*.24));
          surface=mix(mud,reflection,sky*fresnel*.87);
          surface*=.51+.39*sky+.14*textureHeight;
          surface+=glitter*.26;
        }
        gl_FragColor=vec4(surface,1.);
        #include <colorspace_fragment>
      }`
  })
  for (const [cx, cz, y, w, d] of paddies) {
    props.cover.terrain.clear(cx, cz, w, d)
    const bed = new Grid(3)
    for (const z of [-d, 0, d]) for (const x of [-w, 0, w]) bed.add(cx+x,y,cz+z,color(0x586752),w-Math.abs(x),d-Math.abs(z))
    const rim = new Grid(3), wall = new Grid(3)
    for (const sign of [-1,1]) for (const along of [true,false]){
      rim.startStrip()
      wall.startStrip()
      const span=along ? w : d
      for (let i=-3*span; i<=3*span; i++) {
        const x=along ? i/3 : w*sign, z=along ? d*sign : i/3
        const u=cx+x, v=cz+z, phase=u*.68+v*1.1
        const lip=.30+.053*Math.cos(2.4*phase)+.034*Math.cos(5.3*phase)
        const rough=.095*Math.cos(3.1*phase)
        for(const [offset,height,tint] of [[-.35+rough,-.08,0x897860],[.29,lip,0xeee2cf],[1.49,lip+.02,0xd3c58a]]){
          const a=u+x*offset/w,b=v+z*offset/d
          rim.add(a,y+height,b,color(tint),a*.39,b*.39)
        }
        for (const [offset,height] of [[1.49,lip+.02],[1.69+rough,-.34],[2.5,-6]])
          wall.add(u+x*offset/w,y+height,v+z*offset/d,color(0xc7cf9f),i/9,height*.31)
        const a=u+x*1.35/w,b=v+z*1.35/d
        if (i%2===0) {
          props.place('riverStone',a,y+lip-.11,b,.79,.43+.14*Math.cos(i),.86,0xb4b49f,phase)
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
    // Narrow upright leaves in rows, with open water between them.
    for (let i=-w+.72; i<w-.31; i+=.83)
      for (let j=-d+.69; j<d-.31; j+=.96) {
        const phase = i*7.31 + j*19.22 + cx
        const growth = Math.cos(.57*i-.11*j) + .54*Math.sin(.88*j+cz)
        if (Math.cos(phase*23.4) > .96 + .05*growth) continue
        const h = .55 + .093*Math.sin(phase) + .076*growth
        const w = h * (1.13 + .22*Math.sin(2.6*phase))
        props.place('rice',cx+i+.063*Math.sin(j),y+.46*h,cz+j+.056*Math.cos(phase),w,h,w,
          color(growth > .27 ? 0x88af39 : 0x9baa3c, .94+.23*Math.cos(phase*1.7)),phase)
      }
    bed.mesh(scene, waterMat, false)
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
    // Beyond the river mesh, stones must sit on the sloping bank. Using
    // water height there leaves them suspended beside the village bridge.
    const village = x > 140 && x < 685 && z > 621 && z < 951
    const terrainY = village ? props.cover.terrain.elevation(x, z) : ground(x, z)
    const lowerRiver = village && !lakeSide && z<875
    if (lowerRiver && riverStairs.occupied(x,z,.94*r)) continue
    const inStream = !lakeSide && Math.abs(x - river(z)) < width(z) + 1
    const y = inStream ? Math.max(water(z) - 0.4, terrainY) : terrainY
    // Bed the river stones into the bank. Stamp the contact into the
    // skylight field too, beyond the range of the cached sun shadow.
    if (village) {
      castShade(x, z, 1.65 * r, .96)
      castShade(x - .29 * r, z - .33 * r, 1.14 * r, .9)
    }
    if (lowerRiver && inStream && Math.abs(y-water(z))<.32*r) wakes.add(x,z,Math.min(3.2,r*.81))
    props.place(
      lowerRiver?'riverStone':'boulder',
      x,
      lowerRiver ? y - r*(terrainY>water(z)+1.2?.41:terrainY>water(z)?.269:.073) : village ? y - .18 * r : y,
      z,
      r * 1.6,
      r,
      r * 1.2,
      lowerRiver ? color(tint,.74+.25*Math.sin(yaw*18)) : tint,
      yaw
    )
  }
  for(const {x,z,r,yaw,height,shade} of waterStones()) {
    const surface=water(z)+.04
    const bottom=props.cover.terrain.elevation(x,z)
    if (bottom>surface) continue
    const y = surface-.14*r
    props.place(r<.8?'pebble':'riverStone',x,y,z,1.61*r,height*r,1.27*r,
      color(r<.73?0xc1b499:0xbdbab2,shade),yaw)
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
      props.place('pebble',x,y-r*.155,z,r*1.61,r,r*1.17,
        color(i%3?0xadaba3:0x9e8d75,.66+.54*Math.sin(i*1.79)**2),i*.647)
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
  return waterMat.uniforms.time
}

// Project the painting around the southern bearing. Continue the cloud
// banks around the other three sides without repeating the peak.
const skyShader = `
  uniform sampler2D skyMap, clouds, eastRidge, westRidge, westernPass;
  uniform vec4 skylight;
  uniform float goldenHour;
  vec3 skyColor(vec3 ray) {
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
    vec3 gleam=mix(vec3(1.,.823,.614),vec3(1.,.57,.246),goldenHour);
    return sky+gleam*(.29*exp(-toward*12.)+1.6*exp(-toward*547.)+9.*exp(-toward*38000.));
  }
`

export function horizon(scene: T.Scene) {
  const sky = new T.Mesh(
    new T.SphereGeometry(8600, 48, 24),
    new T.ShaderMaterial({
      uniforms: { skylight, goldenHour, skyMap: { value: panorama }, clouds: { value: clouds }, eastRidge: { value: eastRidge }, westRidge: { value: westRidge }, westernPass: { value:westernPass } },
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
          gl_FragColor=vec4(skyColor(dir),1.);
          #include <colorspace_fragment>
        }`
    })
  )
  // Depth-test the distant panorama after opaque surfaces and before glass.
  sky.renderOrder = 5
  scene.add(sky)
  return sky
}
