import * as T from 'three'
import { stonePatches } from './gravel.ts'
import { bed, groundLighting } from './materials.ts'
import { wornRock } from './riverStone.ts'
import { roadLighting } from './roadShadow.ts'
import { tireField, tireWindow } from './tracks.ts'
import { sunVectorGLSL } from './daylight.ts'

// Both the chip and its contact shadow shrink into the surface together.
// Fresh tire pressure presses loose stones into the road.
const placement = `
  attribute vec4 chip;
  attribute vec2 grade;
  uniform sampler2D tireField;
  uniform vec3 tireWindow;
  float diameter() {
    float fade = 1.-smoothstep(8.,13.+chip.w*94.,distance(cameraPosition,chip.xyz));
    vec2 local = (chip.xz-tireWindow.xy)*tireWindow.z;
    if (tireWindow.z>0. && max(abs(local.x),abs(local.y))<.495) {
      float edge = 1.-smoothstep(.42,.495,max(abs(local.x),abs(local.y)));
      fade *= 1.-.94*edge*textureLod(tireField,local+.5,0.).r;
    }
    return fade*chip.w;
  }
`

export function roadStones(scene: T.Scene, road: T.BufferGeometry, camera: T.Camera) {
  const uniforms = { tireField: { value: tireField.texture }, tireWindow: { value: tireWindow } }
  const rock = wornRock(0, 3)
  const stone = new T.MeshLambertMaterial({ flatShading: true })
  stone.onBeforeCompile = shader => {
    roadLighting(shader)
    groundLighting(shader)
    Object.assign(shader.uniforms, uniforms)
    const varying = 'varying vec3 mineral;\n'
    shader.vertexShader = placement + varying + shader.vertexShader.replace('#include <begin_vertex>', `
      float size = diameter();
      vec3 seed = fract(chip.zxx*vec3(19.72,12.41,8.35)+chip.w*753.);
      vec2 axis = vec2(cos(seed.x*6.28),sin(seed.x*6.28));
      vec3 p = position;
      p.xz = mat2(axis,vec2(-axis.y,axis.x))*(p.xz*vec2(1.,.51+.46*seed.y));
      p.y = p.y*(.38+.52*seed.z)-.04+dot(grade,p.xz);
      vec3 transformed = chip.xyz + size*p;
      mineral = mix(vec3(.085,.061,.041),vec3(.39,.349,.294),seed.z*seed.z);
      mineral *= (.82+.4*seed.y)*smoothstep(-.23,.19,position.y);
    `)
    shader.fragmentShader = varying + shader.fragmentShader.replace('#include <color_fragment>',
      'diffuseColor.rgb *= mineral;')
  }

  // A soft contact patch follows the triangle plane. Extend the far
  // side away from the low sun without adding stones to the shadow bake.
  const quad = new T.PlaneGeometry(2, 2)
  const shadow = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: placement + `
      varying vec2 offset;
      void main() {
        vec2 down = normalize(-${sunVectorGLSL}.xz);
        offset = position.xy * vec2(1.05,.72) + vec2(.43,0.);
        vec2 xz = mat2(down,vec2(down.y,-down.x))*offset*diameter();
        vec3 p = chip.xyz + vec3(xz.x,dot(grade,xz),xz.y);
        gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: `
      varying vec2 offset;
      void main() {
        vec2 tail = (offset-vec2(.51,0.))*vec2(1.12,2.1);
        float contact = 1.-smoothstep(.04,.44,dot(offset,offset));
        float shadow = 1.-smoothstep(.15,1.,dot(tail,tail));
        gl_FragColor = vec4(.008,.005,.003,.55*contact+.34*shadow);
      }
    `
  })
  for (const { bounds, chips } of stonePatches(road, bed)) {
    const data = new T.InstancedInterleavedBuffer(new Float32Array(chips), 8)
    bounds.expandByScalar(.24)
    function batch(base: T.BufferGeometry, material: T.Material) {
      const g = new T.InstancedBufferGeometry()
      g.index = base.index
      g.setAttribute('position', base.attributes.position)
      g.setAttribute('chip', new T.InterleavedBufferAttribute(data, 4, 0))
      g.setAttribute('grade', new T.InterleavedBufferAttribute(data, 2, 4))
      g.setAttribute('uv', new T.InterleavedBufferAttribute(data, 2, 6))
      g.instanceCount = data.count
      g.boundingBox = bounds
      g.boundingSphere = bounds.getBoundingSphere(new T.Sphere())
      const mesh = new T.Mesh(g, material)
      mesh.intersectsFrustum = f => bounds.distanceToPoint(camera.position) < 27 && f.intersectsBox(bounds)
      scene.add(mesh)
    }
    batch(rock, stone)
    batch(quad, shadow)
  }
}
