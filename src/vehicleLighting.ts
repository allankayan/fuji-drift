import * as T from 'three'

// Keep the moving car out of the cached landscape shadow. The colour
// attachment projects its silhouette onto the road and the depth attachment
// lets the wing, roof and door mirrors also shade the paint below them.
const resolution = 384
export const silhouette = new T.WebGLRenderTarget(resolution, resolution, {
  depthTexture: new T.DepthTexture(resolution, resolution, T.UnsignedIntType)
})
export const shadowProjection = new T.Matrix4()
export const chassisToShadow = new T.Matrix4()
// Shared by projected shadows, falling petals and the grass at the tyres.
export const carSpace = new T.Matrix4()
export const airflow = { value: 0 }
// Shared by the car's stop rings and their reflection in standing water.
export const rearLight = { value: 0 }

export function bodyShadows(shader: T.WebGLProgramParametersWithUniforms) {
  shader.uniforms.shellDepth = { value: silhouette.depthTexture }
  shader.uniforms.chassisToShadow = { value: chassisToShadow }
  shader.fragmentShader =
    `
    uniform mat4 chassisToShadow, modelMatrix;
    uniform sampler2D shellDepth;
    float visibility(vec3 point) {
      vec3 p = .5+.5*(chassisToShadow*vec4(point,1.)).xyz;
      vec2 uv = p.xy*${resolution}.-.5;
      ivec2 start = ivec2(floor(uv));
      vec4 depths = vec4(
        texelFetch(shellDepth,start,0).r, texelFetch(shellDepth,start+ivec2(1,0),0).r,
        texelFetch(shellDepth,start+ivec2(0,1),0).r, texelFetch(shellDepth,start+ivec2(1,1),0).r);
      vec4 occlusion = smoothstep(.0012,.0027,p.z-depths);
      vec2 row = mix(occlusion.xz,occlusion.yw,fract(uv.x));
      return 1.-mix(row.x,row.y,fract(uv.y));
    }
  ` + shader.fragmentShader
}
