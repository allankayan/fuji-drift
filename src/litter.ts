import * as T from 'three'
import type { Ring } from './blades.ts'
import { grassRoot, grassUniforms } from './grass.ts'
import { canopyShade, leafShadows, shadeGLSL } from './light.ts'

// A loose forked twig with dry leaves caught on either side. Each
// leaf folds along a raised midrib, casting a dark edge against the soil.
export function fallenSpray() {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  function point(x: number, y: number, z: number, color: T.Color, value: number) {
    positions.push(x, y, z)
    colors.push(color.r * value, color.g * value, color.b * value)
    return positions.length / 3 - 1
  }
  const wood = new T.Color(0x714e37)
  function stick(path: number[][]) {
    for (const [j, [x, z, r]] of path.entries()) {
      const k = point(x, .004, z - r, wood, .38)
      point(x, r * 2.2, z, wood, 1.04)
      point(x, .005, z + r, wood, .52)
      if (!j) continue
      indices.push(k - 3, k - 2, k, k, k - 2, k + 1, k - 2, k - 1, k + 1, k + 1, k - 1, k + 2)
    }
  }
  stick([[-.47, -.16, .018], [-.11, .016, .013], [.24, .067, .011], [.59, .25, .003]])
  stick([[-.11, .016, .013], [.08, -.04, .008], [.31, -.26, .002]])
  const leaf = new T.Color()
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, r = .083 + i * .067
    const x = r * Math.cos(a), z = r * Math.sin(a)
    const h = .034 + .027 * Math.sin(a * 3.61) ** 2
    const u = h * Math.cos(2.9 * a), v = h * Math.sin(2.9 * a)
    leaf.setHex([0x986135, 0x8e572b, 0x7e752b, 0x593314][i % 4])
    const k = point(x, h * .37, z, leaf, 1.25)
    point(x - u, .005, z - v, leaf, .45)
    point(x - v * .51, .012, z + u * .51, leaf, .67)
    point(x + u, h * .44, z + v, leaf, 1.13)
    point(x + v * .45, .006, z - u * .45, leaf, .39)
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 3, k + 4, k, k + 4, k + 1)
  }
  const g = new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

export function litterMaterial(reach: number, ring: Ring) {
  const mat = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
  mat.onBeforeCompile = shader => {
    leafShadows(shader)
    shader.uniforms.groundGrid = { value: ring.grid }
    shader.uniforms.gridOrigin = { value: ring.origin }
    shader.uniforms.ring = { value: ring.layout }
    shader.uniforms.reach = { value: reach }
    shader.uniforms.canopyShade = { value: canopyShade }
    shader.vertexShader = grassUniforms + shadeGLSL + 'uniform float reach;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        ${grassRoot}
        float shade = shelter(xz);
        if (shade < .23 || seed.x > shade+.17) { gl_Position=vec4(2.,2.,2.,1.); return; }
        float size = min(.48+.69*seed.y,surface.z)*(1.-smoothstep(.71*reach,reach,dist));
        mat2 turn = mat2(axis,vec2(-axis.y,axis.x));
        vec2 shift = turn*(position.xz*vec2(1.,.53+seed.x))*size;
        // A twig can straddle two different slopes. Sample the rendered
        // terrain at each joint so both sides stay in contact.
        vec2 at = grid+shift/gridOrigin.z;
        vec2 grade;
        vec4 floorSample = groundAt(clamp(at,vec2(0.),vec2(textureSize(groundGrid,0))-1.001),grade);
        vec3 transformed = vec3(root.x+shift.x,floorSample.x+position.y*size,root.z+shift.y);
        vec2 tilt = turn*normal.xz*.61-grade;
        vNormal = normalMatrix*normalize(vec3(tilt.x,1.,tilt.y));
        vColor *= .29+.38*seed.z;
      `)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);')
  }
  return mat
}
