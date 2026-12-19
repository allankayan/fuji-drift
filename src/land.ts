import * as T from 'three'
import { Grid, Props, color, pick, random } from './geometry.ts'
import { ground, nearby, river, shore, smooth, water, width } from './map.ts'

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
      grid.mesh(scene)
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
  skirt.mesh(scene)
  const lake = new Grid(331)
  for (let j = 0; j <= 96; j++)
    for (let i = 0; i <= 330; i++) {
      const x = -900 + i * 10,
        z = 730 + j * 5 + j * j * 0.24,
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
    uniforms: { time: { value: 0 } },
    vertexColors: true,
    side: T.DoubleSide,
    vertexShader: `
      varying vec3 pos, tint;
      void main(){
        tint=color; pos=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float time;
      varying vec3 pos,tint;
      void main(){
        vec2 p=pos.xz;
        float a=sin(p.x*1.72+p.y*5.2+time*2.1+sin(p.x*3.1));
        float b=cos(p.y*8.6-time*2.5+cos(p.x*.87+p.y*1.4));
        float sparkle=smoothstep(1.91,2.,a+b);
        float waves=sin(p.y*1.8+sin(p.x*.35+p.y*.34+time)*2.-time);
        gl_FragColor=vec4(tint*(1.+.055*waves+.04*a)+sparkle*.85,1.);
        #include <colorspace_fragment>
      }`
  })
  lake.mesh(scene, waterMat, false)
  stream.mesh(scene, waterMat, false)
  for (let i = 0; i < 3300; i++) {
    const lakeSide = i < 1550,
      z0 = random() * 925,
      x0 = random() * 1750 - 159
    const z = lakeSide ? shore(x0) + random() * 12 - 10 : z0
    const x = lakeSide ? x0 : river(z) + pick([-1, 1]) * width(z) * (0.52 + random() * 0.91)
    if (lakeSide && [463, 347, 529].some((pier) => Math.abs(pier - x) < 4)) continue
    const r = 0.5 + random() ** 3 * (lakeSide ? 3 : 6)
    props.place(
      'tuft',
      x,
      lakeSide ? ground(x, z) : Math.max(water(z) - 0.4, ground(x, z)),
      z,
      r * 1.6,
      r,
      r * 1.2,
      pick([0x99978c, 0xc0bca8, 0x838981, 0xd4c9b3]),
      random() * 6
    )
  }
  return waterMat.uniforms.time
}

export function horizon(scene: T.Scene) {
  scene.background = color(0x9ad9fb)
  const sky = new T.Mesh(
    new T.SphereGeometry(8600, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;
      void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
      varying vec3 dir;
      float hash(vec2 p){return fract(sin(dot(p,vec2(41.7,289.1)))*43758.54);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(dir);
        float t=smoothstep(0.,.57,d.y);
        vec3 c=mix(vec3(.69,.9,1.),vec3(.035,.36,.91),sqrt(t));
        vec2 p=d.xz*1.35/(d.y+.18);
        float n=noise(p)+.45*noise(p*3.)+.2*noise(p*8.)+.075*noise(p*23.);
        c=mix(c,mix(vec3(.78,.89,1.),vec3(1.),smoothstep(1.03,1.16,n)),smoothstep(.97,1.,n)*smoothstep(.01,.12,d.y));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
    })
  )
  sky.renderOrder = -5
  scene.add(sky)
  const backdrop = new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true, fog: false })
  for (let i = 0; i < 3; i++) {
    const ridge = new Grid(361)
    for (let j = 0; j <= 7; j++)
      for (let k = 0; k <= 360; k++) {
        const a = (k * Math.PI) / 180,
          r = 1620 + i * 570 - j * 72 + 560 * Math.max(0, Math.cos(a))
        const ridgeHeight =
          175 + i * 114 + 65 * Math.sin(7 * a + i * 4) + 42 * Math.cos(a * 17 + i) + 14 * Math.sin(a * 43)
        const y =
          (1 - j / 6) * (ridgeHeight + Math.sin((k % 360) * 57) * 12) * (1 - 0.59 * Math.max(0, Math.cos(a)))
        ridge.add(
          724 + r * Math.sin(a),
          y,
          500 + r * Math.cos(a),
          color(
            [0x437e7e, 0x5791a5, 0x73add1][i],
            0.94 + 0.08 * Math.sin(a * 61) + 0.14 * Math.sin((k % 360) * 11 + j)
          ).lerp(color(0x9ac4d5), j * 0.074)
        )
      }
    ridge.mesh(scene, backdrop, false)
  }
  const fuji = new Grid(321)
  for (let j = 0; j <= 60; j++)
    for (let k = 0; k <= 320; k++) {
      const a = (2 * Math.PI * k) / 320,
        t = j / 60,
        r = 166 + 1790 * t
      const groove = Math.cos(a * 57 + t * 10) + 0.55 * Math.cos(a * 115 - t * 14) + 0.3 * Math.sin(a * 31)
      const y = 1300 * (1 - t) ** 1.92 + groove * (8 + 13 * Math.sin(t * 3))
      const snow = t < 0.18 + 0.045 * groove + random() * 0.035
      const c = color(snow ? (groove < -0.35 ? 0xc1dbff : 0xffffff) : groove < 0 ? 0x5683c3 : 0x719fda)
      fuji.add(
        600 + r * Math.sin(a),
        y,
        5260 + r * Math.cos(a),
        c.lerp(color(0xb4d5ee), smooth(t, 0.11, 0.82))
      )
    }
  fuji.mesh(scene, backdrop, false)
  return sky
}
