import * as T from 'three'
import { shrine, type Point } from './map.ts'

// Keep the full offset for the shadow camera. Shaders use its unit direction
// in xyz. Only the local haze and warmth change as the car crosses the map.
export const sunDirection = new T.Vector3(850, 825, 970)
export const skylight = { value: new T.Vector4(...sunDirection.toArray(), 0).normalize() }
export const goldenHour = { value: 0 }

type Clearing = { centre: Point; spread: Point; warmth: number }
const openings: Clearing[] = [
  {
    centre: [365, 327],
    spread: [92, 104],
    warmth: 0
  },
  {
    centre: [shrine.x, shrine.z + 31],
    spread: [109, 123],
    warmth: 0
  },
  {
    centre: [891, 747],
    spread: [183, 118],
    warmth: 1
  }
]

export function daylight(eye: T.Vector3, enabled: boolean) {
  skylight.value.w = 0
  goldenHour.value = 0
  if (!enabled) return
  for (const field of openings) {
    const x = (eye.x - field.centre[0]) / field.spread[0]
    const z = (eye.z - field.centre[1]) / field.spread[1]
    const intensity = 1 - T.MathUtils.smoothstep(Math.hypot(x, z), 0.5, 1)
    if (intensity <= skylight.value.w) continue
    skylight.value.w = intensity
    goldenHour.value = intensity * field.warmth
  }
}

// Occlusion from the actual image of the overhead branches. Integrate a
// short pencil of light at quarter size, jittered between radial samples.
export const canopyScatter = `
  uniform vec3 lightUV;
  float shaft(float distanceToEye) {
    if(lightUV.z<=.001)return 0.;
    vec2 delta=uv0-lightUV.xy;
    float r=length(delta*vec2(texel.y/texel.x,1.));
    float opacity=lightUV.z*exp(-r*4.45)*smoothstep(9.,42.,distanceToEye);
    if(opacity<.012)return 0.;
    float jitter=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    float integral=0.;
    for(int i=0;i<24;i++){
      float t=(float(i)+jitter)/24.;
      vec2 uv=lightUV.xy+delta*(.014+t*(.32+.51*t));
      float z=texture2D(depth,uv).r;
      float d=planes.x/(1.-z*(1.-planes.x/planes.y));
      vec3 c=texture2D(frame,uv).rgb;
      // Dense silhouettes several rows behind the nearest trees still
      // block the beam. Reserve full transmission for the real sky.
      float gap=smoothstep(54.,107.,d);
      float transmitted=smoothstep(.087,.57,c.g);
      integral+=max(gap,transmitted*smoothstep(7.,23.,d))*(1.46-.92*t);
    }
    return opacity*smoothstep(.065,.43,integral/24.);
  }
`

// The sky draws the disc. Add diffraction only where the sky is exposed.
export const diffraction = `
  vec3 sunGlare(float distanceToEye){
    if(lightUV.z<=.001)return vec3(0.);
    vec2 p=(uv0-lightUV.xy)*vec2(texel.y/texel.x,1.);
    float r=length(p);
    if(r>.64)return vec3(0.);
    float mask=0.;
    for(int i=0;i<8;i++){
      float t=float(i)*2.39996;
      float z=texture2D(depth,lightUV.xy+vec2(cos(t),sin(t))*(.003*sqrt(float(i)))).r;
      mask+=step(1.,z)*.125;
    }
    float f=smoothstep(2.,16.,distanceToEye);
    float haze=.0027/(.009+dot(p,p)*5.4);
    float spike=pow(abs(cos(6.*atan(p.y,p.x+.000001)+.25)),46.);
    float star=spike*.64*exp(-r*28.)+.57*exp(-r*36.);
    float light=haze*(.068+.86*mask)*(.18+.82*f)+mask*star*f;
    vec3 temp=mix(vec3(1.,.823,.614),vec3(1.,.57,.246),blossomLight);
    return temp*light*lightUV.z*(1.-smoothstep(.39,.64,r));
  }
`
