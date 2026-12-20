import * as T from 'three'

// A repeating layer of overlapping, folded leaves. R/G store the slope of
// the uppermost leaf, B its brightness, and A the gaps between the leaves.
// The mip chain averages the normals and closes the gaps at a distance.
export function leaflets() {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  let seed = 7381
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = pixels[i + 1] = 128
    pixels[i + 2] = 82
  }
  for (let i = 0; i < 1360; i++) {
    const x = Math.floor(random() * size), y = Math.floor(random() * size)
    const angle = random() * Math.PI * 2
    const c = Math.cos(angle), s = Math.sin(angle)
    const length = 6 + random() * 6, width = length * (.33 + random() * .28)
    const tilt = random() - .5, lift = random() - .5
    const value = .36 + .42 * random()
    const extent = Math.ceil(length)
    for (let v = -extent; v <= extent; v++) {
      for (let u = -extent; u <= extent; u++) {
        const t = (c * u + s * v) / length, side = (c * v - s * u) / width
        if (t * t + Math.abs(side) > 1) continue
        const offset = 4 * (((x + u) & (size - 1)) + size * ((y + v) & (size - 1)))
        const fold = tilt + .34 * Math.sign(side)
        const bend = lift + .32 * t
        pixels[offset] = 128 + 103 * (bend * c - fold * s)
        pixels[offset + 1] = 128 + 103 * (bend * s + fold * c)
        pixels[offset + 2] = 255 * (value + .12 * t + (Math.abs(side) < .09 ? .08 : 0))
        pixels[offset + 3] = 255
      }
    }
  }
  const texture = new T.DataTexture(pixels, size, size)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

const folds = leaflets()

// Keep the leaf scale in metres when stretching a branch or crown. The
// extra layer stays on the bough as it moves in the wind.
export function foldedLeaves(shader: T.WebGLProgramParametersWithUniforms) {
  shader.uniforms.folds = { value: folds }
  const varying = 'varying vec2 foldUV;\n'
  shader.vertexShader = varying + shader.vertexShader.replace(
    '#include <uv_vertex>', `
      #include <uv_vertex>
      float span = length(instanceMatrix[0].xyz);
      foldUV = vMapUv*vec2(2.,1.)*span*.68 + fract(instanceMatrix[3].xz*vec2(.61,.13));
    `)
  shader.fragmentShader = varying + 'uniform sampler2D folds;\n' + shader.fragmentShader.replace(
    '#include <map_fragment>', `
      diffuseColor *= texture2D(map,vMapUv,-.55);
      // Measure the ratio between long and short axes of the pixel's
      // footprint in the atlas. Suppress slivers on steeply tilted leaves
      // even when a stretched instance faces the camera.
      vec2 texel = vMapUv * vec2(textureSize(map,0));
      vec2 dx = dFdx(texel), dy = dFdy(texel);
      float shape = 2.*abs(dx.x*dy.y-dx.y*dy.x) / max(.00001,dot(dx,dx)+dot(dy,dy));
      diffuseColor.a *= smoothstep(.25,.55,shape);
      // Fine twigs vanish as their mips average leaf and sky. Restore
      // coverage gradually, before the stem becomes the only visible part.
      float distanceToEye = length(vViewPosition);
      diffuseColor.a = min(1.,diffuseColor.a*(1.+.38*smoothstep(24.,91.,distanceToEye)));
      float closeUp = 1.-smoothstep(15.,54.,distanceToEye);
      vec2 slope = vec2(0.);
      if (closeUp > 0.) {
        vec4 detail = texture2D(folds,foldUV,-.38);
        diffuseColor.a *= mix(1.,.18+.88*detail.a,closeUp);
        diffuseColor.rgb *= 1.+(detail.b-.53)*closeUp*vec3(1.81,1.56,1.21);
        slope = (detail.rg-.5)*closeUp;
      }
    `).replace(
    '#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      normal = normalize(normal + mat3(viewMatrix)*vec3(slope.x,0.,slope.y)*1.61);
    `)
}
