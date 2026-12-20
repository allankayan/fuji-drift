import * as T from 'three'
import { grassRoot, grassUniforms } from './grass.ts'
import { canopyShade, leafShadows, shadeGLSL } from './light.ts'
import { skylight } from './daylight.ts'

export type Ring = { grid: T.DataTexture; origin: T.Vector3; layout: T.Vector2 }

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
        float height = (.39+.28*spacing) * growth * (.61+.75*seed.y) * inset * rise;
        vec2 spread = vec2(min(.55*spacing,.79*surface.z));
        float breadth = .051 * spacing;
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
      float fade = 1.-smoothstep(.66*reach,reach,dist);
      float t = position.y;
      float h = height * position.z * (1.-.56*shade) * fade;
      // The whole patch bends with the gust. Finer turbulence and twist
      // act mainly on the lighter tip, leaving the base in the soil.
      float gust = sin(dot(p,vec2(.34,.22))-1.85*windTime);
      float flutter = sin(dot(p,vec2(2.4,-1.7))-3.2*windTime+blade.w);
      vec2 bend = direction*(.14+.68*blade.z*blade.z) + vec2(.86,.5)*(.27*gust+.1*flutter);
      vec2 tangent = normalize(vec2(-direction.y,direction.x)+direction*(blade.w+.64*t));
      vec2 edge = tangent * position.x * breadth * (.86+.25*blade.w);
      vec2 offset = edge + bend*h*t*(.24+.76*t);
      vec3 transformed = vec3(p.x+offset.x,root.y+dot(foot,slope)-.025+h*t,p.y+offset.y);

      // Wrapped leaf normals soften edge-on lighting. Forward scattering
      // catches the sun through the thin upper leaf, inside the shadow term.
      vec3 leaf = normalize(vec3(-tangent.y,.54+t*length(bend),tangent.x));
      vec3 view = normalize(cameraPosition-root.xyz);
      float back = max(0.,dot(-view,sunVector.xyz));
      transmission = t * back*back * (.48+.76*abs(dot(leaf,sunVector.xyz)));
      vNormal = normalMatrix * normalize(vec3(0.,1.,0.)+leaf*.51);
      float tone = .5+.26*sin(dot(p,vec2(.74,.49)))+.18*cos(dot(p,vec2(1.33,-.83)));
      float dry = smoothstep(.43,1.08,tone+.23*blade.w-.18*fertility-.46*shade);
      vec3 green = mix(vec3(.051,.125,.027),vec3(.215,.36,.047),fertility);
      vec3 tip = mix(green,vec3(.49,.414,.106),dry);
      pigment = mix(vec3(.016,.029,.009),tip,t*(1.46-.46*t))
                * (.82+.21*blade.w+.14*gust+.23*tone)*(1.-.48*shade);
    `)
    shader.fragmentShader = varyings + shader.fragmentShader
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= pigment;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        reflectedLight.directDiffuse *= 1.+vec3(1.65,1.32,.54)*transmission;
      `)
  }
  return mat
}
