import * as T from 'three'

// Thrown earthenware section. Radius, height, occlusion and distance
// along the wall of the pot, from the heel to the turned-over rim.
// The second index skips the fine grooves and every other radial cut.
export function flowerpot() {
  const section = [
    [0.273, -0.562, 0.24, 0.011],
    [0.315, -0.503, 0.49, 0.032],
    [0.334, -0.489, 0.61, 0.038],
    [0.337, -0.457, 0.84, 0.057],
    [0.339, -0.434, 0.71, 0.07],
    [0.331, -0.425, 0.51, 0.077],
    [0.332, -0.408, 0.55, 0.084],
    [0.354, -0.386, 0.76, 0.092],
    [0.357, -0.35, 0.86, 0.116],
    [0.407, -0.094, 1, 0.35],
    [0.444, 0.078, 1, 0.52],
    [0.472, 0.226, 0.92, 0.654],
    [0.478, 0.254, 0.92, 0.675],
    [0.477, 0.268, 0.71, 0.691],
    [0.471, 0.277, 0.46, 0.704],
    [0.483, 0.294, 0.55, 0.72],
    [0.514, 0.302, 0.77, 0.749],
    [0.531, 0.319, 0.963, 0.766],
    [0.536, 0.342, 1, 0.788],
    [0.538, 0.383, 0.97, 0.817],
    [0.536, 0.4, 0.87, 0.828],
    [0.542, 0.412, 0.95, 0.842],
    [0.547, 0.438, 1, 0.864],
    [0.544, 0.467, 1, 0.895],
    [0.532, 0.492, 1, 0.918],
    [0.509, 0.503, 1, 0.937],
    [0.468, 0.501, 0.96, 0.96],
    [0.445, 0.489, 0.88, 0.972],
    [0.435, 0.458, 0.73, 0.982],
    [0.424, 0.402, 0.58, 0.989],
    [0.422, 0.334, 0.36, 0.998]
  ]
  const steps = 36
  const p: number[] = [],
    uv: number[] = [],
    shade: number[] = [],
    fullIndex: number[] = [],
    farIndex: number[] = []
  const start: number[] = []
  function ring(radius: number, y: number, light: number, v: number, soil = false) {
    start.push(p.length / 3)
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2
      const uneven = 0.0042 * Math.cos(t * 3 + 0.73 * y) + 0.0023 * Math.sin(t * 7 - 1.6 * y)
      const r = radius * (1 + uneven)
      const x = r * Math.sin(t),
        z = r * Math.cos(t)
      p.push(x, y + uneven * (soil ? 1.77 : 0.83), z)
      if (soil) uv.push(0.33 + 0.52 * x, 0.099 + 0.17 * z)
      else uv.push(i / steps, v)
      shade.push(light, soil ? 1 : 0)
    }
  }
  for (const [r, h, light, v] of section) ring(r, h, light, v)
  const lip = start.length
  ring(0.432, 0.358, 0.39, 0, true)
  ring(0.37, 0.386, 0.76, 0, true)
  ring(0.127, 0.393, 0.93, 0, true)
  const center = p.length / 3
  p.push(0, 0.388, 0)
  uv.push(0.33, 0.099)
  shade.push(0.79, 1)
  function stitch(indices: number[], pitch: number, rows: number[]) {
    for (let j = 1; j < rows.length; j++) {
      for (let i = 0; i < steps; i += pitch) {
        const a = start[rows[j - 1]] + i,
          d = start[rows[j]] + i
        indices.push(a, a + pitch, d, a + pitch, d + pitch, d)
      }
    }
  }
  stitch(
    fullIndex,
    1,
    section.map((_, i) => i)
  )
  stitch(farIndex, 2, [0, 3, 7, 13, 16, 18, 23, 25, 27, 30])
  for (const [indices, pitch] of [
    [fullIndex, 1],
    [farIndex, 2]
  ] as const) {
    stitch(indices, pitch, [lip, lip + 1, lip + 2])
    for (let i = 0; i < steps; i += pitch)
      indices.push(start[lip + 2] + i, start[lip + 2] + i + pitch, center)
  }
  const full = new T.BufferGeometry()
  full.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  full.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  full.setAttribute('finish', new T.Float32BufferAttribute(shade, 2))
  full.setIndex(fullIndex)
  full.computeVertexNormals()
  // Smooth the duplicated texture seam.
  const n = full.attributes.normal
  for (const i of start) {
    const average = new T.Vector3()
      .fromBufferAttribute(n, i)
      .add(new T.Vector3().fromBufferAttribute(n, i + steps))
      .normalize()
    for (const j of [i, i + steps]) n.setXYZ(j, average.x, average.y, average.z)
  }
  const distant = new T.BufferGeometry()
  distant.attributes = { ...full.attributes }
  distant.setIndex(farIndex)
  return { full, distant }
}

// Use the same high-resolution mineral grain and rain streaks as the
// plasterwork. The outer wall is one full revolution. A thin wash of
// salts builds up above the foot and in the grooves below the lip.
export function earthenware(map: T.Texture, normalMap: T.Texture, clay: T.Texture) {
  const pots = new T.MeshStandardMaterial({ map, normalMap })
  pots.onBeforeCompile = (shader) => {
    const surface = 'varying vec3 vessel;\n'
    shader.uniforms.kiln = { value: clay }
    shader.vertexShader =
      surface +
      'attribute vec2 finish;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      vessel=vec3(position.y,finish);
      // One full mirrored repeat closes the texture at the back seam.
      vMapUv.x=2.*vMapUv.x+fract(dot(instanceMatrix[3].xz,vec2(.457,.825)));
      vNormalMapUv=vMapUv;
    `
      )
    shader.fragmentShader =
      surface +
      'uniform sampler2D kiln;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec3 mineral=texture2D(map,vMapUv).rgb;
      vec4 layer=texture2D(normalMap,vNormalMapUv);
      vec2 firingUV=vMapUv*vec2(1.,.817)+.109;
      vec2 flip=1.-2.*mod(floor(firingUV),2.);
      vec2 locus=vec2(.75,.25)+flip*.469*(fract(firingUV)-.5);
      vec3 glaze=textureGrad(kiln,locus,.469*flip*dFdx(firingUV),.469*flip*dFdy(firingUV)).rgb;
      float mottling=dot(glaze,vec3(.21,.72,.07));
    `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      float height=vessel.x, earth=vessel.z;
      float glazed=smoothstep(.0,.055,diffuseColor.b-diffuseColor.r);
      float dirt=1.-smoothstep(-.44,-.25,height);
      float rim=smoothstep(.28,.49,height);
      float stripe=sin(height*287.+(mineral.r-.6)*3.91);
      float deposits=smoothstep(.62,.95,mineral.r+.08*stripe+.095*rim);
      float salt=deposits*(.37*dirt+.117*rim+.021)*(1.-.84*glazed);
      float flakes=smoothstep(.096,.193,mottling);
      salt+=flakes*(.51*dirt+.38*rim+.076);
      vec3 base=diffuseColor.rgb;
      base*= (.38+1.23*mineral.r+.029*stripe)*(.734+.535*layer.a);
      base*=(1.-.21*dirt)*(.44+min(.94,mottling*5.73));
      base=mix(base,vec3(.445,.377,.269),salt);
      base*=1.+glazed*(.59*rim-.31*dirt);
      vec3 loam=vec3(.065,.033,.016)*(.057+mineral.r)*(.038+1.83*layer.a)*(.14+9.1*mottling);
      diffuseColor.rgb=mix(base,loam,earth)*vessel.y;
      float roughnessFactor=mix(mix(.52+.28*layer.b,.21+.057*stripe+.139*layer.b+.23*flakes,glazed),.937,earth);
    `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      vec2 shape=(layer.xy*255.-128.)/127.;
      shape.x*=1.-2.*mod(floor(vNormalMapUv.x),2.);
      shape.y+=.018*stripe;
      shape*=mix(.81-.39*glazed,1.57,earth);
      normal=normalize(tbn*vec3(shape,1.));
    `
        )
        .replace(
          '#include <lights_fragment_end>',
          `
      vec3 ray=reflect(-geometryViewDir,normal)*mat3(viewMatrix);
      radiance=mix(vec3(.067,.041,.02),vec3(.52,.61,.761),smoothstep(.0,.71,ray.y));
      radiance*=1.-.94*material.roughness;
      #include <lights_fragment_end>
    `
        )
  }
  return pots
}
