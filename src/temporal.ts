// Both temporal reprojection and motion blur need the same car mask.
// Leave the bottom 6 cm for road relief, including under the rear bumper.
export const carMask = `
  bool onCar(vec3 p) {
    return p.y > .06 && p.y < 1.515 && abs(p.x) < 1.052 && abs(p.z) < 2.4;
  }
`

// Short-range ambient visibility in the built-up stretches. Sample a
// spiral in view space before reprojection so the lens can accumulate
// different directions across frames. No extra G-buffer or render target.
const streetContact = `
  uniform vec2 viewScale;
  uniform float village, rotation;

  vec3 toNeighbour(vec2 uv, vec2 offset, vec3 ray, float center) {
    float z = texture2D(depth,uv+offset).r;
    float d = planes.x/(1.-z*(1.-planes.x/planes.y));
    return (d-center)*ray + vec3(2.*offset*viewScale*d,0.);
  }

  float contact(vec2 uv, float d) {
    vec3 ray = vec3((uv*2.-1.)*viewScale,-1.);
    vec3 l = toNeighbour(uv,vec2(-texel.x,0.),ray,d);
    vec3 r = toNeighbour(uv,vec2(texel.x,0.),ray,d);
    vec3 b = toNeighbour(uv,vec2(0.,-texel.y),ray,d);
    vec3 t = toNeighbour(uv,vec2(0.,texel.y),ray,d);
    // Favour the same surface when a neighbour crosses a silhouette.
    vec3 n = normalize(cross(abs(l.z)<abs(r.z) ? -l : r, abs(b.z)<abs(t.z) ? -b : t));
    float phase = fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837)))+rotation);
    vec2 dir = vec2(cos(phase*6.283),sin(phase*6.283));
    float radius = min(43.,.49/(2.*d*texel.y*viewScale.y));
    float blocked = 0.;
    for(int i=0;i<6;i++) {
      float u = (float(i)+.5)/6.;
      vec2 offset = round(dir*(1.5+radius*u*u))*texel;
      vec3 v = toNeighbour(uv,offset,ray,d);
      float square = dot(v,v);
      float cosine = (dot(v,n)-.002)*inversesqrt(square+.00001);
      blocked += max(0.,cosine-.043)*max(0.,1.-square*1.72);
      dir = mat2(-.73737,.67549,-.67549,-.73737)*dir;
    }
    return min(.59,.32*blocked);
  }
`

// The history buffer holds scene-linear light and view depth. Reproject
// static surfaces with the previous camera. The moving car needs its own
// transform or its paint leaves a trail on the road in every tight bend.
export const combine = `
  varying vec2 uv0;
  uniform sampler2D frame, depth, history;
  uniform vec2 texel, planes;
  uniform mat4 previousClip, previousCar, clipToCar;
  uniform float persistence;
  uniform bool hasCar, still;
  ${carMask}
  ${streetContact}

  void main() {
    float z=texture2D(depth,uv0).r;
    float distanceNow=planes.x/(1.-z*(1.-planes.x/planes.y));
    vec3 current=texture2D(frame,uv0).rgb;
    if (village>0. && distanceNow<60.) {
      float amount = village*(1.-smoothstep(27.,60.,distanceNow));
      current *= 1.-amount*contact(uv0,distanceNow);
    }
    gl_FragColor=vec4(current,distanceNow);
    if(persistence<=0.) return;

    vec4 clip=vec4(uv0*2.-1.,z*2.-1.,1.);
    vec4 old=previousClip*clip;
    if(hasCar && distanceNow<24.) {
      vec4 local=clipToCar*clip;
      if(onCar(local.xyz/local.w)) old=previousCar*local;
    }
    vec2 sampleUV=still ? uv0 : .5+.5*old.xy/old.w;
    if(old.w<=0. || any(lessThan(sampleUV,vec2(0.))) || any(greaterThan(sampleUV,vec2(1.)))) return;
    vec4 h=texture2D(history,sampleUV);
    vec2 motion=(sampleUV-uv0)/texel;
    float speed=length(motion);
    float mismatch=abs(h.a-distanceNow*old.w)/max(1.,distanceNow);
    float trust=still ? 1. : 1.-smoothstep(.012,.068,mismatch);
    float weight=persistence*trust*(1.-.55*smoothstep(3.,39.,speed));
    if(weight<.01) return;

    // Constrain the old sample to colours that still exist here. Clamping
    // toward the box centre preserves the hue of leaves and brake lights.
    vec3 n=texture2D(frame,uv0+vec2(0.,texel.y)).rgb;
    vec3 s=texture2D(frame,uv0-vec2(0.,texel.y)).rgb;
    vec3 e=texture2D(frame,uv0+vec2(texel.x,0.)).rgb;
    vec3 w=texture2D(frame,uv0-vec2(texel.x,0.)).rgb;
    vec3 lo=min(current,min(min(n,s),min(w,e)));
    vec3 hi=max(current,max(max(n,s),max(w,e)));
    vec3 mean=(hi+lo)*.5;
    vec3 limit=(hi-lo)*(still ? .69 : .53)+.002;
    vec3 extent=abs(h.rgb-mean)/limit;
    float scale=max(extent.x,max(extent.y,extent.z));
    vec3 prior=mean+(h.rgb-mean)/max(1.,scale);
    float change=abs(dot(current-prior,vec3(.23,.66,.11)));
    if(!still) weight*=1.-.4*smoothstep(.15,.55,change);
    if (distanceNow>1000.) {
      // The distant range now reprojects at its own depth. Limit
      // history on fine, high-contrast snow channels in motion.
      if (!still) weight *= .72;
      // Recover fine contrast lost to jitter and bilinear filtering.
      // Fade out near foreground silhouettes and the bright solar disc.
      float contrast = dot(hi-lo,vec3(.23,.66,.11));
      vec3 detail = current-.25*(n+s+e+w);
      current += clamp(detail,-.018,.018)*.55*(1.-smoothstep(.06,.22,contrast));
    }
    gl_FragColor.rgb=mix(current,prior,weight);
  }
`

// A centred eight-sample sequence in render pixels. Neither the unjittered
// projection used by the HUD nor the velocity used by the shutter changes.
export const pattern = [
  [0.0625, -0.16667],
  [-0.1875, 0.16667],
  [0.3125, -0.38889],
  [-0.3125, -0.05556],
  [0.1875, 0.27778],
  [-0.0625, -0.27778],
  [0.4375, 0.05556],
  [-0.4375, 0.38889]
]
