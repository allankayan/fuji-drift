import * as T from 'three'
import { skylight, goldenHour, villageLight, sunRadius } from './daylight.ts'
import { daySky, ranges } from './materials.ts'

export const skyUniforms = {
  skylight, goldenHour, villageLight,
  atmosphere: { value: daySky },
  ridges: { value: ranges }
}

// A fixed cylinder centres Fuji at (600,7310). The land has finite
// distance and a shoreline at sea level. The sky is at infinity.
export const skyShader = `
  uniform sampler2D atmosphere, ridges;
  uniform vec4 skylight;
  uniform float goldenHour, villageLight;
  const vec2 basin = vec2(600.,710.);
  const float shoreRadius = 6600.;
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

  vec4 mountains(vec3 d, vec3 origin, float lod) {
    vec2 p = origin.xz-basin;
    float horizontal = max(.0001,length(d.xz));
    vec2 direction = d.xz/horizontal;
    float projection = dot(p,direction);
    float distanceToBank = sqrt(max(0.,projection*projection+shoreRadius*shoreRadius-dot(p,p)))-projection;
    vec2 hit = p+distanceToBank*direction;
    float height = origin.y+distanceToBank*d.y/horizontal;
    float u = fract(atan(-hit.x,hit.y)/turnAngle+900./12192.)*3.;
    float row = clamp(height/2.1,0.,543.);
    vec2 uv = vec2(16.+4064.*fract(u),16.5+576.*(2.-floor(u))+row);
    vec4 bank = textureLod(ridges,uv/vec2(4096.,1728.),min(lod,4.));
    // Rays under the edge of the modelled lake, e.g. in the short
    // reflection probe, should resolve to water instead of vertical strips.
    return mix(vec4(.075,.132,.224,1.),bank,smoothstep(-5.,0.,height));
  }

  vec3 skyColor(vec3 ray, vec3 origin, bool showDisc) {
    vec3 d = normalize(ray);
    float footprint = max(length(dFdx(d)),length(dFdy(d)));
    // Temporal accumulation already integrates subpixel samples. Leave
    // fine features in the input, but prefilter divergent water rays.
    float lod = log2(max(1.,footprint*(showDisc ? 970. : 1950.)));
    vec3 sky = clouds(d,lod);
    vec4 land = mountains(d,origin,lod);
    float toward = max(0.,1.-dot(d,skylight.xyz));
    float backlight = exp(-toward*(6.+4.4*villageLight));
    float radius = length(d-skylight.xyz);
    float edge = max(.0004,.65*fwidth(radius));
    float disc = 1.-smoothstep(${sunRadius}-edge,${sunRadius}+edge,radius);
    vec3 gleam = mix(vec3(1.,.72,.44),vec3(1.,.45,.16),goldenHour);
    gleam = mix(gleam,vec3(1.,.81,.59),villageLight);
    // Airlight lifts distant shadows more in the direction of the sun.
    float air = .085+.26*backlight;
    land.rgb = mix(land.rgb,vec3(.23,.32,.46)*land.a,air);
    // Retain the cool sky between bright clouds through exposure changes.
    float blue = smoothstep(.08,.38,sky.b-sky.r);
    sky *= mix(vec3(1.),vec3(.62,.80,.99),blue);
    sky = mix(sky,vec3(.44,.481,.535),.18*skylight.w);
    sky *= mix(vec3(1.),vec3(.92,.82,.7),goldenHour*backlight);
    sky += gleam*(.12*exp(-toward*80.)+.41*exp(-radius*48.));
    if(showDisc) sky += vec3(10.,8.7,6.1)*disc;
    return sky*(1.-land.a)+land.rgb;
  }
`

export function horizon(scene: T.Scene) {
  const sky = new T.Mesh(
    new T.SphereGeometry(8600, 48, 24),
    new T.ShaderMaterial({
      uniforms: skyUniforms,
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
        void main(){
          gl_FragColor=vec4(skyColor(dir,cameraPosition,true),1.);
          #include <colorspace_fragment>
        }`
    })
  )
  // Depth-test the distant panorama after opaque surfaces and before glass.
  sky.renderOrder = 5
  scene.add(sky)
  return sky
}
