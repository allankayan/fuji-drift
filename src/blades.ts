import * as T from 'three'
import { brushVerge, grassRoot, grassUniforms } from './grass.ts'
import { canopyShade, leafShadows, shadeGLSL } from './light.ts'
import { skylight } from './daylight.ts'

export type Ring = { grid: T.DataTexture; origin: T.Vector3; layout: T.Vector2 }

// Collapse the bend onto the straight chord before dropping the middle
// row from the verge index. Each triangle retains its own root and tip.
export const curvedReach = 16
export const straightReach = 34
export function straightIndex(fan: T.BufferGeometry, sparse = false) {
  const index = []
  for (let k = 0; k < fan.attributes.position.count; k += 5) {
    // The narrower ribbons (negative roll) have already faded to zero
    // by straightReach. Keep the wide ones in their original positions.
    if (sparse && fan.attributes.blade.getW(k) < 0) continue
    index.push(k, k + 1, k + 4)
  }
  return new T.Uint16BufferAttribute(index, 1)
}

// A fan of ribbons with independent roots, lean, twist and length. At
// middle distance each ribbon collapses to a single pointed triangle.
export function bladeFan(count: number, curved: boolean) {
  const pos: number[] = [],
    normals: number[] = [],
    traits: number[] = [],
    indices: number[] = []
  for (let i = 0; i < count; i++) {
    const start = pos.length / 3
    const a = i * 2.39996
    const radius = Math.sqrt((i + .5) / count)
    const length = 1.07 - .35 * radius + .23 * Math.sin(i * 7.79)
    const roll = .93 * Math.cos(i * 5.29)
    function vertex(t: number, edge: number) {
      pos.push(edge, t, length)
      traits.push(Math.cos(a), Math.sin(a), radius, roll)
      normals.push(0, 1, 0)
    }
    vertex(0, -1)
    vertex(0, 1)
    if (curved) {
      vertex(.53, -.68)
      vertex(.53, .68)
      indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3)
    }
    const tip = pos.length / 3
    vertex(1, 0)
    indices.push(tip - 2, tip - 1, tip)
  }
  const g = new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('blade', new T.Float32BufferAttribute(traits, 4))
  return g
}

export function bladeMaterial(time: { value: number }, reach: number, ring?: Ring) {
  const mat = new T.MeshLambertMaterial({ side: T.DoubleSide })
  mat.customProgramCacheKey = () => (ring ? 'field-blades' : 'verge-blades')
  mat.onBeforeCompile = shader => {
    leafShadows(shader)
    shader.uniforms.windTime = time
    shader.uniforms.sunVector = skylight
    shader.uniforms.canopyShade = { value: canopyShade }
    shader.uniforms.reach = { value: reach }
    if (ring) {
      shader.uniforms.groundGrid = { value: ring.grid }
      shader.uniforms.gridOrigin = { value: ring.origin }
      shader.uniforms.ring = { value: ring.layout }
    }
    const varyings = 'varying vec3 pigment; varying float transmission;\n'
    shader.vertexShader = varyings + shadeGLSL + `
      uniform float windTime, reach;
      uniform vec4 sunVector;
      attribute vec4 blade;
      ${ring ? grassUniforms : 'attribute vec4 root, span;'}
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      ${ring ? grassRoot + `
        // The coarser rings stand in for several overlapping tufts.
        float height = (.41+.22*min(spacing,1.)) * growth * (.66+.66*seed.y) * inset;
        vec2 spread = vec2(min(.53*spacing,.79*surface.z));
        // Distant blades stand in for whole bunches as their spacing
        // increases. Keep their combined width on the slopes in view.
        float breadth = min(.078,.041*spacing*(1.+.42*smoothstep(.48,1.28,spacing)));
        float fertility = smoothstep(.08,.44,surface.y);
      ` : `
        float dist = distance(cameraPosition,root.xyz);
        if(dist >= reach) { gl_Position=vec4(2.,2.,2.,1.); return; }
        float width = length(span.xz);
        vec2 axis = span.xz / width;
        vec2 slope = axis * (span.y/width);
        float height = root.w * mix(.91,1.08,span.w);
        vec2 spread = min(vec2(.49,.12)*width,vec2(.51,.13));
        float breadth = .012+.002*span.w;
        float fertility = .53+.17*span.w;
      `}
      mat2 fan = mat2(axis,vec2(-axis.y,axis.x));
      vec2 direction = fan*blade.xy;
      vec2 foot = fan*(blade.xy*spread*blade.z);
      vec2 p = root.xz + foot;
      float shade = shelter(p);
      float t = position.y;
      // Shorter, broader blades under the canopy. Keep enough height
      // above the buried base for grass to read between the fern clumps.
      float h = height * position.z * (1.-.42*shade);
      // Thin the ribbon about its centreline. The tip, wind and contact
      // with the car stay in the same place throughout the handoff.
      float limit = ${ring ? 'reach' : `blade.w < 0. ? ${straightReach}. : reach`};
      float fade = 1.-smoothstep((.59+.07*blade.w)*limit,limit,dist);
      breadth *= (1.+.42*shade)*fade${ring ? '*innerWeight' : ''};
      // The whole patch bends with the gust. Finer turbulence and twist
      // act mainly on the lighter tip, leaving the base in the soil.
      float gust = sin(dot(p,vec2(.34,.22))-1.85*windTime);
      float flutter = sin(dot(p,vec2(2.4,-1.7))-3.2*windTime+blade.w);
      vec2 bend = direction*(.14+.68*blade.z*blade.z) + vec2(.86,.5)*(.22*gust+.084*flutter);
      float straight = ${ring ? '0.' : `smoothstep(10.,${curvedReach}.,dist)`};
      vec2 tangent = normalize(vec2(-direction.y,direction.x)+direction*(blade.w+.64*t*(1.-straight)));
      float side = mix(position.x,sign(position.x)*(1.-t),straight);
      vec2 edge = tangent * side * breadth * (.86+.25*blade.w);
      vec2 offset = edge + bend*h*t*mix(.24+.76*t,1.,straight);
      vec3 transformed = vec3(p.x+offset.x,root.y+dot(foot,slope)-.025+h*t,p.y+offset.y);
      if (dist < 20.) transformed += brush(vec3(p.x,root.y+dot(foot,slope),p.y),h*t);

      // Wrapped leaf normals soften edge-on lighting. Forward scattering
      // catches the sun through the thin upper leaf, inside the shadow term.
      vec3 leaf = normalize(vec3(-tangent.y,.54+t*length(bend),tangent.x));
      vec3 view = normalize(cameraPosition-root.xyz);
      float back = max(0.,dot(-view,sunVector.xyz));
      transmission = t * back*back * (.48+.76*abs(dot(leaf,sunVector.xyz)));
      vNormal = normalMatrix * normalize(vec3(-.39*slope.x,1.,-.39*slope.y)+leaf*.57);
      float tone = .5+.26*sin(dot(p,vec2(.41,.21)))+.23*cos(dot(p,vec2(1.13,-.83)));
      float dry = smoothstep(.39,1.04,tone+.21*blade.w-.13*fertility-.46*shade);
      vec3 green = mix(vec3(.055,.122,.025),vec3(.201,.323,.044),fertility);
      vec3 tip = mix(green,vec3(.51,.371,.097),dry);
      float far = smoothstep(22.,88.,dist);
      vec3 straw = mix(vec3(.018,.034,.008),green*.57,far);
      tip = mix(tip,green*1.04,.59*far);
      transmission *= 1.-.57*far;
      pigment = mix(straw,tip,t*(1.46-.46*t))
                * (.76+.23*blade.w+.12*gust+.27*tone)*(1.-.48*shade);
    `)
    brushVerge(shader)
    shader.fragmentShader = varyings + shader.fragmentShader
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= pigment;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        reflectedLight.directDiffuse *= (1.+vec3(1.65,1.32,.54)*transmission);
      `)
  }
  return mat
}
