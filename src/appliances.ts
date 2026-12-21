import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Match the guard to the pressed surround on the hardware sheet. Axial
// positions are measured from the photographed face, in building units.
export function fanGuard() {
  const parts: T.BufferGeometry[] = []
  function part(g: T.BufferGeometry, colour: number, weather = 0) {
    const { position: p } = g.attributes
    const values: number[] = []
    const c = new T.Color(colour)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i)
      const scale = 1 - weather * (0.49 - y + 0.35 * Math.sin(73 * x) * Math.cos(97 * y))
      values.push(c.r * scale, c.g * scale, c.b * scale)
    }
    g.setAttribute('color', new T.Float32BufferAttribute(values, 3))
    parts.push(g)
  }
  // The old print is still the distant representation. Mask its wire
  // pattern under the blades to avoid two grids beating against each other.
  part(new T.CircleGeometry(0.367, 44), 0x241e18)
  for (let i = 0; i < 5; i++) {
    const blade = new T.PlaneGeometry(1, 1, 7, 5)
    const { position: p } = blade.attributes
    for (let v = 0; v < p.count; v++) {
      const u = p.getX(v),
        t = p.getY(v) + 0.5
      const a = i * Math.PI * 0.4 - 0.26 * t + u * (1.1 - 0.41 * t)
      const r = 0.055 + t * (0.289 - 0.102 * u * u)
      p.setXYZ(v, r * Math.sin(a), r * Math.cos(a), 0.018 + 0.016 * u + 0.004 * Math.sin(2 * t))
    }
    blade.computeVertexNormals()
    part(blade, 0x64615a, 0.365)
  }
  for (let i = 0; i < 13; i++) {
    const radius = 0.093 + i * 0.0221
    part(
      new T.TorusGeometry(radius, 0.0041, 4, 36).translate(0, 0, 0.048 - 0.016 * (i / 12) ** 3),
      0xf0ebdc,
      0.283
    )
  }
  for (let i = 0; i < 8; i++) {
    const angle = (Math.PI * i) / 4
    part(
      new T.CylinderGeometry(0.006, 0.006, 0.721, 5).rotateZ(angle).translate(0, 0, 0.052),
      0xe6e1d4,
      0.257
    )
  }
  part(new T.TorusGeometry(0.36, 0.009, 5, 40).translate(0, 0, 0.049), 0xc7b99f, 0.293)
  part(
    new T.CylinderGeometry(0.082, 0.083, 0.05, 30).rotateX(Math.PI / 2).translate(0, 0, 0.043),
    0xd6d2cc,
    0.199
  )
  for (let i = 0; i < 4; i++) {
    const angle = 0.76 + (i * Math.PI) / 2
    part(
      new T.CylinderGeometry(0.006, 0.006, 0.022, 6)
        .rotateX(Math.PI / 2)
        .translate(0.065 * Math.cos(angle), 0.065 * Math.sin(angle), 0.064),
      0x997a61
    )
  }
  return mergeGeometries(parts)
}

export function pressureHoses() {
  const curves = [-1, 1].map(
    (s) =>
      new T.CatmullRomCurve3([
        new T.Vector3(s * 0.326, 1.646, 0.443),
        new T.Vector3(s * 0.445, 1.676, 0.455),
        new T.Vector3(s * 0.49 + 0.024, 1.844, 0.388 + s * 0.046),
        new T.Vector3(s * 0.411 - 0.022, 2.035 + s * 0.064, 0.243),
        new T.Vector3(s * 0.272, 2.08, 0.129),
        new T.Vector3(s * 0.091, 2.08, 0.112)
      ])
  )
  return mergeGeometries(curves.map((path) => new T.TubeGeometry(path, 16, 0.018, 6, false)))
}

// Black ownership stencil, warning band and two small inspection stickers.
// The horizontal seam is on the back of the cylinder. Surface weathering
// runs through both the base coat and the printed layer.
function gasStencil() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fffcf6'
  c.fillRect(0, 0, 512, 512)
  c.textAlign = 'center'
  function ink(label: string, x: number, y: number, size: number, color = '#4a4b46') {
    c.font = 'bold ' + size + 'px sans-serif'
    c.fillStyle = color
    c.fillText(label, x, y)
  }
  ink('LP ガス', 256, 115, 31)
  ink('火 気 厳 禁', 256, 147, 19, '#9b392b')
  ink('山 麓 ガ ス', 118, 343, 19)
  ink('山 麓 ガ ス', 390, 343, 19)
  ink('50', 256, 185, 17)
  ink('LP', 256, 428, 23)
  c.strokeStyle = '#686759'
  c.strokeRect(232, 399, 48, 39)
  for (const [x, y, a] of [
    [292, 164, -0.081],
    [221, 321, 0.052]
  ]) {
    c.save()
    c.translate(x, y)
    c.rotate(a)
    c.fillStyle = '#ded4b8'
    c.fillRect(-18, -12, 36, 47)
    c.fillStyle = '#55748a'
    c.fillRect(-17, -10, 34, 11)
    ink('点検済', 0, -2, 7, '#f8f2df')
    for (let i = 0; i < 5; i++) {
      c.fillStyle = i % 3 ? '#818179' : '#9e7052'
      c.fillRect(-13, 6 + i * 5, 25 - i, 1.8)
    }
    c.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = T.RepeatWrapping
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  return map
}

export function paintedBottle(metal: T.Texture, surface: T.Texture) {
  const bottle = new T.MeshStandardMaterial({ map: gasStencil(), normalMap: surface })
  bottle.onBeforeCompile = (shader) => {
    shader.uniforms.metal = { value: metal }
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
      #include <uv_vertex>
      vec2 randomId=fract(instanceMatrix[3].xz*vec2(.782,.477));
      vMapUv=vec2(uv.x+.5+.217*(randomId.y-.5),position.y);
      vNormalMapUv=vec2(uv.x*2.,position.y*1.72)+vec2(0.,randomId.x);
    `
    )
    shader.fragmentShader =
      'uniform sampler2D metal;\n' +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
        vec2 st=vNormalMapUv;
        vec2 turn=1.-2.*mod(floor(st),2.);
        vec2 atlas=.25+.476*turn*(fract(st)-.5);
        vec2 dx=.476*turn*dFdx(st),dy=.476*turn*dFdy(st);
        vec4 finish=textureGrad(normalMap,atlas,dx,dy);
        vec3 bare=textureGrad(metal,atlas,dx,dy).rgb;
        float weld=min(abs(vMapUv.y-.56),abs(vMapUv.y-.884));
        float grime=1.-smoothstep(.0,.24,vMapUv.y)+.41*(1.-smoothstep(.009,.058,weld));
        float chipped=smoothstep(.35,.91,.38+grime*.72-finish.a);
        float roughnessFactor=.48+.34*finish.b+.11*chipped;
        diffuseColor.rgb*=.738+.31*bare.g-.185*grime;
        diffuseColor.rgb=mix(diffuseColor.rgb,bare*.87,chipped);
      `
        )
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=.5*chipped*finish.a;')
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec2 slope=turn*(finish.rg*255.-128.)/127.;
        normal=normalize(tbn*vec3(slope*(.32+.88*chipped),1.));
      `
        )
  }
  return bottle
}
