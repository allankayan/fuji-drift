import * as T from 'three'
import { skylight, goldenHour, villageLight, sunRadius } from './daylight.ts'
import { daySky } from './materials.ts'
import { reflectedRange } from './mountains.ts'

export const skyUniforms = {
  skylight, goldenHour, villageLight,
  atmosphere: { value: daySky },
  reflectedRange
}

export const skyShader = `
  uniform sampler2D atmosphere;
  uniform samplerCube reflectedRange;
  uniform vec4 skylight;
  uniform float goldenHour, villageLight;
  const float turnAngle = 6.28318530718;

  // Each row has wrapped gutters. Derive the mip level from the ray
  // before wrapping so neither tile boundaries nor north produce streaks.
  vec3 clouds(vec3 d, float lod) {
    float u = fract(atan(-d.x,d.z)/turnAngle+.335)*3.;
    float t = asin(clamp(d.y,0.,1.))*(4./turnAngle);
    // Full angular resolution through the lowest 18 degrees, then
    // progressively lower density into the overhead cloud deck.
    float v = t<.2 ? 2.25*t : .45+1.2375*(t-.2)/(.55+1.5625*(t-.2));
    vec2 uv = vec2(8.+4080.*fract(u),8.+1360.*(2.-floor(u))+1344.*v);
    return textureLod(atmosphere,uv/vec2(4096.,4080.),min(lod,3.)).rgb;
  }

  vec3 skyColor(vec3 ray, bool showDisc, bool reflected) {
    vec3 d = normalize(ray);
    float footprint = max(length(dFdx(d)),length(dFdy(d)));
    // Temporal accumulation already integrates subpixel samples. Leave
    // fine features in the input, but prefilter divergent water rays.
    float lod = log2(max(1.,footprint*(showDisc ? 970. : 1950.)));
    vec3 sky = clouds(d,lod);

    float toward = max(0.,1.-dot(d,skylight.xyz));
    float backlight = exp(-toward*(6.+4.4*villageLight));
    float radius = length(d-skylight.xyz);
    float edge = max(.0004,.65*fwidth(radius));
    float disc = 1.-smoothstep(${sunRadius}-edge,${sunRadius}+edge,radius);
    vec3 gleam = mix(vec3(1.,.72,.44),vec3(1.,.45,.16),goldenHour);
    gleam = mix(gleam,vec3(1.,.81,.59),villageLight);
    // Retain the cool sky between bright clouds through exposure changes.
    float blue = smoothstep(.08,.38,sky.b-sky.r);
    sky *= mix(vec3(1.),vec3(.62,.80,.99),blue);
    sky = mix(sky,vec3(.44,.481,.535),.18*skylight.w);
    sky *= mix(vec3(1.),vec3(.92,.82,.7),goldenHour*backlight);
    sky += gleam*(.12*exp(-toward*80.)+.41*exp(-radius*48.));
    if(showDisc) sky += vec3(10.,8.7,6.1)*disc;
    if(reflected) {
      vec4 land=textureLod(reflectedRange,d,max(0.,lod-3.));
      sky=sky*(1.-land.a)+land.rgb;
    }
    return mix(vec3(.075,.132,.224),sky,smoothstep(-.045,0.,d.y));
  }
`

export function horizon(scene: T.Scene) {
  const probePass = { value: false }
  const sky = new T.Mesh(
    new T.SphereGeometry(8600, 48, 24),
    new T.ShaderMaterial({
      uniforms: { ...skyUniforms, probePass },
      side: T.BackSide,
      depthWrite: false,
      // Pin the panorama to the far plane even for the short-range reflection probe.
      vertexShader: `varying vec3 dir;
        void main(){
          dir=position;
          vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*dir,1.);
          gl_Position=clip.xyww;
        }`,
      fragmentShader: `
        ${skyShader}
        varying vec3 dir;
        uniform bool probePass;
        void main(){
          gl_FragColor=vec4(skyColor(dir,true,probePass),1.);
          #include <colorspace_fragment>
        }`
    })
  )
  // Depth-test the distant panorama after opaque surfaces and before glass.
  sky.onBeforeRender = (_renderer, _scene, camera) => { probePass.value = camera.layers.isEnabled(1) }
  sky.renderOrder = 5
  scene.add(sky)
  return sky
}
