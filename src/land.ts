import * as T from 'three'
import { clouds, panorama, terrain, masonry } from './materials.ts'
import { Grid, Props, color, pick, random } from './geometry.ts'
import { paddies, ground, nearby, piers, river, shopEdge, shore, smooth, water, width } from './map.ts'
import { landStep } from './grass.ts'
import { field, woodland } from './planting.ts'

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
  if (coast < 9 + 3 * Math.sin(x * 0.11) || bank < 6) return color(0xcebfa0, noise)
  if (bank < 16 && z < 650) return color(0x888d79, noise)
  if (
    Math.hypot((x - 936) * 0.55, z - 128) < 34 ||
    (Math.hypot(x - 463, z - 149) < 25 && z < 166) ||
    (x > 300 && x < 390 && z > 812 && z < 858)
  )
    return color(0xc5ac78, noise)
  if (d < 6.35) return color(0xbaaa73, noise)
  if (d < 10) return color(0x60892d, noise)
  const crop = field(x, z)
  if (crop && d > 14 && bank > 32) {
    const row = Math.sin((x + 0.35 * z + 13 * Math.sin(0.024 * z)) * 0.89)
    // Let green undergrowth show between the stems at driving distance.
    const base = crop === 0xffc526 && d < 36 ? 0x739733 : crop
    return color(base, 0.91 + 0.29 * row + random() * 0.08)
  }
  return color(woodland(x, z) ? 0x639439 : 0x96bf40, noise * (0.87 + 0.13 * Math.cos(x * 0.02 + h * 0.12)))
}

export function landscape(scene: T.Scene, props: Props) {
  // Overlap tile boundaries exactly. The finer grid keeps the graded verges smooth.
  for (let i = -1; i <= 6; i++)
    for (let j = -1; j < 4; j++) {
      const grid = new Grid(97)
      for (let b = 0; b <= 96; b++)
        for (let a = 0; a <= 96; a++) {
          const x = i * 240 + a * landStep,
            z = j * 240 + b * landStep
          const road = nearby(x, z),
            y = ground(x, z, road)
          const shade = landShade(x, z, y, road.d)
          const path = shopEdge(x, z)
          if (path < 2) shade.lerp(color(0xb9a17c), (1 - smooth(path, -1, 2)) * 0.94)
          const clearance = Math.min(road.d - 6.55, shore(x) - z - 2, Math.abs(x - river(z)) - width(z) - 1, path)
          props.cover.terrain.set(x, z, y, shade, clearance)
          grid.add(x, y, z, shade)
        }
      grid.mesh(scene, terrain)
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
      const shallow = color(0x72e7d2).lerp(color(0x13baca), smooth(depth, 0, 45))
      lake.add(x, 0, z, shallow.lerp(color(0x117abe), smooth(depth, 18, 151)))
    }
  const stream = new Grid(9)
  for (let z = -240; z <= 946; z += 2)
    for (let j = -4; j <= 4; j++) {
      const x = river(z) + (j * (width(z) + 1)) / 4
      const tint = color(Math.abs(j) > 2 ? 0x77e0d1 : 0x31aaba, 0.85 + random() * 0.3)
      stream.add(x, water(z) + 0.04, z, tint.lerp(color(0x72e7d2), smooth(z, 917, 945)))
    }
  // The main shadow camera doesn't reach the landings from the road.
  // Keep the hulls and decking grounded even in the distant chase views.
  const contacts = piers.flatMap(({ x, z, end, boats }) => [
    new T.Vector4(x, (z + end) / 2, 2.5, (end - z) / 2),
    new T.Vector4(x + 4, end + 2, 6.5, 2),
    ...boats.map(boat => new T.Vector4(boat.x, boat.z, 1.65, 4.7))
  ])
  const waterMat = new T.ShaderMaterial({
    uniforms: {
      time: { value: 0 }, skyMap: { value: panorama }, clouds: { value: clouds },
      contacts: { value: contacts }
    },
    vertexColors: true,
    side: T.DoubleSide,
    vertexShader: `
      varying vec3 pos, tint;
      void main(){
        tint=color; pos=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      ${skyShader}
      uniform float time;
      uniform vec4 contacts[${contacts.length}];
      varying vec3 pos,tint;
      void main(){
        vec2 p=pos.xz;
        float a=sin(p.x*1.72+p.y*5.2+time*2.1+sin(p.x*3.1));
        float b=cos(p.y*8.6-time*2.5+cos(p.x*.87+p.y*1.4));
        float footprint = length(fwidth(p));
        float detail=1.-smoothstep(.18,1.,footprint);
        float sparkle=smoothstep(1.9,2.,a+b)*detail;
        vec3 ray = normalize(pos-cameraPosition);
        vec3 reflected = vec3(ray.x, -ray.y, ray.z);
        reflected.y += .027*(a+b);
        reflected.x += .011*a;
        float lake = pos.y == 0.0 ? 1.0 : step(990.,p.x)*step(1.,pos.y);
        float glint = pow(max(0.,dot(ray.xz,normalize(vec2(.26,1.)))),40.);
        float far = smoothstep(90.,570.,distance(cameraPosition,pos)) * (1.-smoothstep(200.,1200.,cameraPosition.y));
        float waves=sin(p.y*1.8+sin(p.x*.35+p.y*.34+time)*2.-time);
        vec3 blue = mix(tint,skyColor(reflected)*vec3(.44,.77,.94),lake*(.15+.36*far));
        float broad = sin(p.y*.38+sin(p.x*.095-time)+time*1.35) + cos(p.x*.27+p.y*.63+time);
        float glitter = sparkle * (.38+glint*2.) * (1.-.97*far)
                      + smoothstep(1.92,2.,broad)*(.1+glint*.85)*(1.-smoothstep(3.,7.,footprint));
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
        vec3 surface = blue*(1.+.065*chop+(.085*waves+.045*a)*detail)+glitter;
        gl_FragColor=vec4(surface*(1.-.78*shade),1.);
        #include <colorspace_fragment>
      }`
  })
  for (const [cx, cz, y, w, d] of paddies) {
    props.cover.terrain.clear(cx, cz, w, d)
    const bed = new Grid(2)
    for (const z of [-d, d]) for (const x of [-w, w]) bed.add(cx + x, y, cz + z, color(0x4ea2a4))
    const rim = new Grid(3)
    for (const [x, z] of [
      [-w, -d],
      [w, -d],
      [w, d],
      [-w, d],
      [-w, -d]
    ]) {
      const u = cx + x,
        v = cz + z
      rim.add(u, y + 0.38, v, color(0xe4f0cb), x / 4 + z / 4, 1)
      rim.add(u + Math.sign(x) * 1.5, y + 0.38, v + Math.sign(z) * 1.5, color(0xb7d372), x / 4 + z / 4, 0.7)
      rim.add(u + Math.sign(x) * 2.5, y - 6, v + Math.sign(z) * 2.5, color(0xc9d2b2), x / 4 + z / 4, -0.7)
    }
    rim.mesh(scene, masonry)
    for (let i = -w - 1; i < w + 1; i += 0.55)
      for (const sign of [-1, 1])
        props.cover.add(cx + i, cz + sign * (d + 0.82), 'grass', 0.76 + 0.16 * Math.sin(i * 1.6), y + 0.38)
    for (let i = -d; i < d; i += 0.55)
      for (const sign of [-1, 1])
        props.cover.add(cx + sign * (w + 0.82), cz + i, 'grass', 0.78 + 0.14 * Math.cos(i * 1.9), y + 0.38)
    // Bushes break up the profiles of the upper embankments.
    if (cx < 1100) {
      for (let j = -d; j <= d; j += 1.65) {
        const h = 2.2 + 0.76 * Math.sin(j * 1.52) + 0.58 * Math.sin(j * 0.42)
        props.place('branch', cx + w + 1, y + 0.38 + h * 0.16, cz + j, 3.8, h, 3.3, 0xb5dc82, j)
      }
    }
    // Narrow upright leaves in rows, with open water between them.
    for (let i = -w + 1; i < w; i += 1.06)
      for (let j = -d + 1; j < d; j += 2.15) {
        const h = 0.68 + 0.085 * Math.sin(i * 7.3 + j)
        props.cover.add(cx + i, cz + j, 'sedge', h, y)
        props.cover.add(cx + i, cz + j, 'sedge', h * 0.84, y)
      }
    bed.mesh(scene, waterMat, false)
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
    props.place(
      'boulder',
      x,
      lakeSide ? ground(x, z) : Math.max(water(z) - 0.4, ground(x, z)),
      z,
      r * 1.6,
      r,
      r * 1.2,
      pick([0xeee6cc, 0xfffdec, 0xc6d4cd, 0xffffff]),
      random() * 6
    )
  }
  return waterMat.uniforms.time
}

// Project the painting around the southern bearing. Continue the cloud
// banks around the other three sides without repeating the peak.
const skyShader = `
  uniform sampler2D skyMap, clouds;
  vec3 skyColor(vec3 ray) {
    vec3 d = normalize(ray);
    float bearing = atan(cameraPosition.x - 600., 5260. - cameraPosition.z);
    float a = atan(-d.x,d.z) - bearing;
    a = atan(sin(a),cos(a));

    float u = .5 + a / 1.48;

    float elevation = asin(clamp(d.y,-1.,1.));
    float v = .064 + (elevation + cameraPosition.y / 3900.) * 2.26;
    vec3 sky = texture2D(skyMap,vec2(u,clamp(v,.005,.998))).rgb;
    float sweep = (a < 0. ? a+6.283185 : a) - .63;
    vec3 hills = texture2D(clouds,vec2(sweep*.598,clamp(v,.005,.998))).rgb;
    sky = mix(sky,hills,smoothstep(.57,.74,abs(a)));
    return mix(sky, vec3(.005,.145,.69),smoothstep(.88,1.28,v));
  }
`

export function horizon(scene: T.Scene) {
  const sky = new T.Mesh(
    new T.SphereGeometry(8600, 48, 24),
    new T.ShaderMaterial({
      uniforms: { skyMap: { value: panorama }, clouds: { value: clouds } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;
        void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
        ${skyShader}
        varying vec3 dir;
        void main(){
          gl_FragColor=vec4(skyColor(dir),1.);
          #include <colorspace_fragment>
        }`
    })
  )
  sky.renderOrder = -5
  scene.add(sky)
  return sky
}
