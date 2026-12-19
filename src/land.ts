import * as T from 'three'
import { clouds, panorama, terrain, masonry } from './materials.ts'
import { Grid, Props, color, pick, random } from './geometry.ts'
import { paddies, ground, nearby, river, shore, smooth, water, width } from './map.ts'

export function field(x: number, z: number) {
  const u = x + 0.35 * z + 13 * Math.sin(0.024 * z),
    v = z - 0.31 * x + 12 * Math.sin(0.026 * x)
  const i = Math.floor(u / 95),
    j = Math.floor(v / 66)
  const crop = (i * 13 + j * 23 + 100) % 7
  if (
    x > 736 + 22 * Math.sin(z * 0.03) &&
    x < 1370 + 35 * Math.cos(z * 0.047) &&
    z > 260 + 40 * Math.cos(x * 0.023) &&
    z < 736 + 23 * Math.sin(0.04 * x) &&
    u - i * 95 > 6 &&
    v - j * 66 > 6
  ) {
    if ((x > 984 && x < 1125 && z < 356) || (x > 965 && x < 1060 && z > 542 && z < 625) || crop === 0)
      return 0xffc526
    return [0, 0x68b79c, 0x9fc63c, 0x80ae2e, 0x629838, 0xb8ce41, 0x81b750][crop]
  }
}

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
    Math.hypot(x - 463, z - 149) < 25 ||
    (x > 300 && x < 390 && z > 812 && z < 858)
  )
    return color(0xc5ac78, noise)
  if (d < 8.5) return color(0xbaaa73, noise)
  const crop = field(x, z)
  if (crop && d > 14 && bank > 32) {
    const row = Math.sin((x + 0.35 * z + 13 * Math.sin(0.024 * z)) * 0.89)
    return color(crop, 0.91 + 0.29 * row + random() * 0.08)
  }
  const woods =
    (x < 755 && z < 570 + Math.cos(x * 0.03) * 30) ||
    z < 239 + 30 * Math.cos(x * 0.023) ||
    x > 1360 + 40 * Math.sin(z * 0.023)
  return color(woods ? 0x639439 : 0x96bf40, noise * (0.87 + 0.13 * Math.cos(x * 0.02 + h * 0.12)))
}

export function landscape(scene: T.Scene, props: Props) {
  // Overlap tile boundaries exactly. The finer grid keeps the graded verges smooth.
  for (let i = -1; i <= 6; i++)
    for (let j = -1; j < 4; j++) {
      const grid = new Grid(97)
      for (let b = 0; b <= 96; b++)
        for (let a = 0; a <= 96; a++) {
          const x = i * 240 + a * 2.5,
            z = j * 240 + b * 2.5
          const road = nearby(x, z),
            y = ground(x, z, road)
          grid.add(x, y, z, landShade(x, z, y, road.d))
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
      skirt.add(x, y, z, color(0x447841, 0.8 + random() * 0.35))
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
  const waterMat = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, skyMap: { value: panorama }, clouds: { value: clouds } },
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
        float lake = max(step(990.,p.x)*step(1.,pos.y),smoothstep(900.,980.,p.y));
        float glint = pow(max(0.,dot(ray.xz,normalize(vec2(.26,1.)))),40.);
        float far = smoothstep(90.,570.,distance(cameraPosition,pos)) * (1.-smoothstep(200.,1200.,cameraPosition.y));
        float waves=sin(p.y*1.8+sin(p.x*.35+p.y*.34+time)*2.-time);
        vec3 blue = mix(tint,skyColor(reflected)*vec3(.44,.77,.94),lake*(.15+.36*far));
        float broad = sin(p.y*.38+sin(p.x*.095-time)+time*1.35) + cos(p.x*.27+p.y*.63+time);
        float glitter = sparkle * (.38+glint*2.) * (1.-.97*far)
                      + smoothstep(1.92,2.,broad)*(.1+glint*.85)*(1.-smoothstep(3.,7.,footprint));
        float chop = sin(p.y*.54+sin(p.x*.44+p.y*.23-time))*cos(p.x*.17+p.y*.45+time);
        chop = mix(chop,sin(p.y*.08+time)*cos(p.x*.04+p.y*.13+time),far);
        gl_FragColor=vec4(blue*(1.+.065*chop+(.085*waves+.045*a)*detail)+glitter,1.);
        #include <colorspace_fragment>
      }`
  })
  for (const [cx, cz, y, w, d] of paddies) {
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
    for (let i = -w + 1; i < w; i += 1.55)
      for (let j = -d + 1; j < d; j += 2.6)
        props.place('meadow', cx + i, y + 0.15, cz + j, 0.94, 0.55, 1.35, 0xc0e345, 0)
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
    if (lakeSide && [463, 347, 529].some((pier) => Math.abs(pier - x) < (pier === 463 ? 13 : 8))) continue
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
