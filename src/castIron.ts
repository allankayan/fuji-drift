import * as T from 'three'

// Section from the centre of the casting outwards. The seat dips into
// a dark expansion joint, comes up to a worn lip, then sinks into the
// pavement. The gaps and fasteners in the Fuji stamp stay inside the lip.
export function accessCover() {
  const pos = [0, 0, 0],
    uv = [0.25, 0.75],
    indices: number[] = []
  const profile = [
    [0.476, 0, 0.473],
    [0.493, 0, 0.491],
    [0.499, -0.004, 0.496],
    [0.503, -0.011, 0.499],
    [0.511, -0.009, 0.497],
    [0.514, 0.001, 0.493],
    [0.529, 0.002, 0.486],
    [0.536, -0.002, 0.48],
    [0.551, -0.022, 0.478]
  ]
  const n = 72
  for (const [j, [radius, height, sample]] of profile.entries()) {
    const start = pos.length / 3
    for (let i = 0; i < n; i++) {
      const t = (2 * Math.PI * i) / n,
        x = Math.cos(t),
        y = Math.sin(t)
      const r = radius + (j === profile.length - 1 ? 0.008 * Math.cos(i * 13.9) : 0)
      pos.push(r * x, r * y, height)
      uv.push(0.25 + sample * x * 0.489, 0.75 + sample * y * 0.489)
      const a = start + i,
        b = start + ((i + 1) % n)
      if (j === 0) indices.push(0, a, b)
      else indices.push(a - n, a, b, a - n, b, b - n)
    }
  }
  const cover = new T.BufferGeometry()
  cover.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  cover.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  cover.setIndex(indices)
  cover.computeVertexNormals()
  return cover
}

// All four pieces use the original hardware sheet. Resolve the shallow
// parallax of the raised casting within arm's reach only. At a distance
// retain just the lighting from the material's tangent-space normals.
export function hardwareFinish(map: T.Texture, normalMap: T.Texture, street: { value: T.Texture | null }) {
  const material = new T.MeshStandardMaterial({ map, normalMap })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.street = street
    const varying = 'varying vec2 plate;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      plate=position.xy;
    `
      )
    shader.fragmentShader =
      varying +
      'uniform samplerCube street;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        bool iron=vMapUv.x<.5 && vMapUv.y>.5;
        float radius=length(plate);
        vec2 st=vMapUv,dx=dFdx(st),dy=dFdy(st);
        float nearView=1.-smoothstep(3.,11.,length(vViewPosition));
        mat3 basis=getTangentFrame(-vViewPosition, normalize(vNormal), st);
        if(iron && nearView>0. && radius<.456) {
          vec3 local=normalize(vViewPosition)*basis;
          vec2 offset=local.xy/max(.34,local.z)*.0081*nearView*(1.-smoothstep(.404,.456,radius));
          float peak=textureGrad(normalMap,st,dx,dy).a;
          float relief=textureGrad(normalMap,st+offset*(peak-.49),dx,dy).a;
          st+=offset*(mix(peak,relief,.6)-.49);
        }
        vec3 pigment=textureGrad(map,st,dx,dy).rgb;
        vec4 finish=textureGrad(normalMap,st,dx,dy);
        diffuseColor.rgb*=pigment*(.68+.62*finish.a);
        float oxide=smoothstep(.017,.13,pigment.r-pigment.b);
        float joint=iron ? 1.-smoothstep(.0,.012,abs(radius-.504)) : 0.;
        if(iron) {
          float rim=smoothstep(.502,.518,radius);
          diffuseColor.rgb+=vec3(.012,.008,.003)+rim*vec3(.011,.006,.003);
          diffuseColor.rgb*=1.-.91*joint;
        }
      `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor=clamp(finish.b+.28*joint,.26,.98);'
        )
        .replace(
          '#include <metalnessmap_fragment>',
          'float metalnessFactor=iron ? .61*(1.-oxide)*(1.-joint) : .064;'
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec2 slope=(finish.rg*255.-128.)/127.;
        normal=normalize(tbn*vec3(slope,sqrt(max(.13,1.-dot(slope,slope)))));
      `
        )
        .replace(
          '#include <lights_fragment_end>',
          `
        vec3 ray=reflect(-geometryViewDir,normal)*mat3(viewMatrix);
        radiance=textureLod(street,ray,material.roughness*6.).rgb*(1.-joint);
        #include <lights_fragment_end>
      `
        )
  }
  return material
}
