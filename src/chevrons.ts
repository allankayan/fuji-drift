import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { guardrail } from './materials.ts'

// Local +X points into the bend. The two faces share a tip at the road
// edge and open towards the verge, so each approach sees the correct arrow.
function chevronAssembly() {
  const parts: T.BufferGeometry[] = []
  function add(shape: T.BufferGeometry, tint: number, panel = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape
    const { position, normal, uv } = g.attributes
    const metal = new T.Color(tint)
    const colors = []
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i)
      if (panel && normal.getZ(i) * panel > 0.99) {
        uv.setXY(i, x / 0.8 + 0.5, y / 0.9 + 0.5)
        colors.push(1, 1, 1)
      } else {
        uv.setXY(i, x + 0.27 * position.getZ(i), y * 1.38)
        colors.push(metal.r, metal.g, metal.b)
      }
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    parts.push(g)
    return g
  }

  add(new T.CylinderGeometry(0.042, 0.046, 3, 16), 0xb6b8b4).translate(0, -0.17, 0)
  add(new T.CylinderGeometry(0.047, 0.047, 0.03, 16), 0x726958).translate(0, 1.33, 0)
  for (const y of [0.72, 1.26]) {
    add(new T.CylinderGeometry(0.051, 0.051, 0.064, 16), 0x77756a).translate(0, y, 0)
    add(new T.BoxGeometry(0.061, 0.047, 0.35), 0x8c877d).translate(0, y, 0)
  }
  for (const face of [-1, 1]) {
    const angle = face * 0.43
    const mount = (g: T.BufferGeometry) => g.rotateY(angle).translate(0, 0.99, face * 0.18)
    mount(add(new RoundedBoxGeometry(0.8, 0.9, 0.024, 2, 0.011), 0x9c9b8e, face))
    for (const y of [-0.27, 0.27]) {
      mount(add(new T.BoxGeometry(0.67, 0.043, 0.023), 0x838579).translate(0, y, -face * 0.022))
      for (const x of [-0.315, 0.315]) {
        const washer = add(new T.CylinderGeometry(0.018, 0.018, 0.006, 12), 0x87512f)
        mount(washer.rotateX(Math.PI / 2).translate(x, y, face * 0.014))
        const bolt = add(new T.CylinderGeometry(0.012, 0.012, 0.014, 6), 0xbbb9a9)
        mount(bolt.rotateX(Math.PI / 2).translate(x, y, face * 0.019))
      }
    }
  }
  return mergeVertices(mergeGeometries(parts))
}

export const chevron = chevronAssembly()
export const signFinish = new T.MeshStandardMaterial({
  map: guardrail.map,
  vertexColors: true,
  roughness: 0.58,
  metalness: 0.36
})
signFinish.onBeforeCompile = (shader) => {
  // Keep the graphic in plate space. Offset the enamel sample per post.
  const varying = 'varying vec2 plate;\n'
  shader.vertexShader =
    varying +
    shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
    #include <uv_vertex>
    plate = uv;
    vMapUv = uv * vec2(.45,1.15) + fract(instanceMatrix[3].xz * .317);
  `
    )
  shader.fragmentShader =
    varying +
    shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
    vec3 wear = texture2D(map, vMapUv).rgb;
    bool film = vColor.r > .99;
    if (film) {
      vec2 p = plate - .5;
      float edge = max(abs(p.x),abs(p.y));
      float arrow = abs(p.x + .83 * abs(p.y) - .17);
      float aa = max(.001, .5*fwidth(arrow));
      float ink = 1. - smoothstep(.184-aa,.184+aa,arrow);
      float border = max(.001,.5*fwidth(edge));
      ink *= 1. - smoothstep(.435-border,.435+border,edge);
      ink += smoothstep(.449-border,.449+border,edge)-smoothstep(.475-border,.475+border,edge);
      vec3 printColor = mix(vec3(.99,.615,.023),vec3(.014,.015,.013),saturate(ink));
      float chip = (1.-smoothstep(.036,.32,wear.b)) * (.16+.84*smoothstep(.35,.5,edge));
      diffuseColor.rgb = mix(printColor*(.67+.4*wear),wear,chip);
      // The glass beads return more light when seen near square-on.
      float alignment = saturate(dot(normalize(vNormal),normalize(vViewPosition)));
      totalEmissiveRadiance += diffuseColor.rgb * (.09+.21*pow(alignment,6.));
    } else {
      diffuseColor.rgb *= wear * 1.15;
    }
  `
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `
    float metalnessFactor = film ? 0. : metalness;
  `
      )
}
