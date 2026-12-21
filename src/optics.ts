import * as T from 'three'

// Fraction of the old reading retained after dt seconds. Open the iris
// slowly in shade, close faster in bright light. A cut has no history.
export function lensPersistence(dt: number, cut: boolean, weights: T.Vector4) {
  if (cut) return weights.setScalar(0)
  return weights.set(Math.exp(-dt / .8), Math.exp(-dt / .32), Math.exp(-dt / .075), Math.exp(-dt / .12))
}

// Fixed to the glass, independent of world-space particles and the scene
// random stream. Stamp soft wipe marks and out-of-focus flecks once.
export function lensDust() {
  const width = 512, height = 256
  const pixels = new Uint8Array(width * height)
  let seed = 3509
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < 950; i++) {
    const x = width * random(), y = height * random()
    const smear = i < 50
    const radius = smear ? 8 + random() * 24 : 1 + 6 * random() ** 3
    const strength = smear ? 35 : 35 + 195 * random() ** 2
    const slope = random() - .5
    for (let v = Math.max(0, Math.floor(y - radius)); v <= Math.min(height - 1, y + radius); v++)
      for (let u = Math.max(0, Math.floor(x - radius)); u <= Math.min(width - 1, x + radius); u++) {
        const dx = (u - x) / radius, dy = (v - y) / radius
        const r2 = dx * dx + (smear ? 8 * (dy - slope * dx) ** 2 : dy * dy)
        if (r2 >= 1) continue
        const k = v * width + u
        pixels[k] = Math.min(255, pixels[k] + strength * (1 - r2) ** 2)
      }
  }
  const glass = new T.DataTexture(pixels, width, height, T.RedFormat)
  glass.minFilter = glass.magFilter = T.LinearFilter
  glass.needsUpdate = true
  return glass
}

// Sample the solar disc once per frame on the GPU. Thin branches can
// occult part of the aperture without triggering a full-frame flash.
export const meter = `
  uniform sampler2D depth, scatterMap, priorMeter;
  uniform vec2 texel;
  uniform float forest;
  uniform vec4 retention;
  uniform vec4 lightUV;
  float visibility() {
    if(lightUV.z<=0.) return 0.;
    vec2 radius = lightUV.w*vec2(texel.x/texel.y,1.);
    float visible = 0.;
    for(int i=0;i<48;i++){
      float a = float(i)*2.399963;
      vec2 uv = lightUV.xy+radius*vec2(cos(a),sin(a))*sqrt((float(i)+.5)/48.);
      if(all(greaterThan(uv,vec2(0.))) && all(lessThan(uv,vec2(1.))))
        visible += step(1.,texture2D(depth,uv).r);
    }
    return lightUV.z*visible/48.;
  }

  // Nearby shafts light up the surrounding air even when a branch
  // covers the disc. Use their mean radiance separately from lens glare.
  float surroundingLight() {
    if(lightUV.z<=0.) return 0.;
    float light = 0.;
    for(int i=0;i<48;i++){
      float a = float(i)*2.399963;
      vec2 offset = vec2(cos(a)*texel.x/texel.y,sin(a))*(float(i)+.5)*.004;
      light += texture2D(scatterMap,lightUV.xy+offset).a;
    }
    return lightUV.z*light/48.;
  }
  // Meter log luminance across the road and shoulders. Limit the
  // contribution of gaps in the sky, black paint and specular glints.
  float exposure() {
    float sum = 0.;
    float weights = 0.;
    for(int y=0;y<8;y++) for(int x=0;x<12;x++){
      vec2 uv = (vec2(x,y)+.5)/vec2(12.,8.);
      vec2 offset = uv-vec2(.5,.53);
      float weight = 1./(1.+10.*dot(offset,offset));
      vec4 scene = texture2D(scatterMap,uv);
      // Include light in the air so a shaded road under a bright shaft
      // doesn't ask the lens for the same gain as a tunnel of trees.
      float luma = dot(scene.rgb,vec3(.2126,.7152,.0722))+scene.a*(.04+.56*forest);
      sum += weight*log2(clamp(luma,.01,.65));
      weights += weight;
    }
    return clamp(.26*(log2(.095)-sum/weights),-.25,.54);
  }
  void main() {
    vec4 last = texelFetch(priorMeter,ivec2(0),0);
    float mask = visibility();
    // Ease glints through small openings. A solid obstruction or a pan
    // away from the sun must extinguish direct reflections immediately.
    float flare = min(mix(mask,last.r,retention.z),mask*1.6);
    float air = mix(surroundingLight(),last.g,retention.w);
    float ev = exposure()-.23*forest*smoothstep(.15,.55,air);
    // Keep biased stops for the next frame and compute the linear
    // multiplier once for the resolve. Both fit in the RGBA8 fallback.
    float previous = last.a-.45;
    ev = mix(ev,previous,ev>previous ? retention.x : retention.y);
    gl_FragColor = vec4(flare,min(air,1.5*lightUV.z),.5*exp2(ev),ev+.45);
  }
`

// Lens coatings split the edges of off-axis reflections into faint
// colours. These defocused shapes and the broad veil run at 1/8 scale.
export const reflections = `
  vec3 ghost(vec2 pos, vec2 axis, float shift, float size, vec3 coating) {
    vec2 p = (pos-axis*shift)/size;
    float along = dot(p,axis);
    float r2 = dot(p,p)+.8*along*along;
    vec3 edge = r2+vec3(-.12,0.,.16)*along;
    vec3 rim = 1.-smoothstep(.0,.48,abs(edge-.73));
    vec3 disc = 1.-smoothstep(.1,1.15,edge);
    return coating*(disc*.48+rim*(.52+.22*along));
  }
  vec3 flareGlow(float mask) {
    if(mask<=.001) return vec3(0.);
    vec2 aspect = vec2(texel.y/texel.x,1.);
    vec2 axis = (lightUV.xy-.5)*aspect;
    vec2 pos = (uv0-.5)*aspect;
    vec2 p = pos-axis;
    float r2 = dot(p,p);
    float veil = .0016/(.018+r2)+.012/(.22+r2);
    vec3 ghosts = ghost(pos,axis,.52,.085,vec3(.036,.015,.006))
                + ghost(pos,axis,-.37,.032,vec3(.006,.026,.018))
                + ghost(pos,axis,-.76,.115,vec3(.008,.015,.024))
                + ghost(pos,axis,-1.14,.033,vec3(.046,.022,.006));
    return mask*(vec3(1.,.75,.48)*veil+ghosts*smoothstep(.04,.31,length(axis)));
  }
`

// Keep fine diffraction and glass detail at native render resolution.
export const diffraction = `
  uniform sampler2D glass;
  vec3 sunGlare(vec2 p, float mask) {
    if(mask<=.001) return vec3(0.);
    float r = length(p);
    vec3 temp = mix(vec3(1.,.72,.38),vec3(1.,.53,.21),blossomLight);
    float star = 0.;
    if(r<.32){
      float angle = atan(p.y,p.x+.000001);
      float spike = pow(abs(cos(5.*angle+.25)),110.);
      star = spike*.56*exp(-r*21.)+.23*exp(-r*37.);
    }
    float streak = .17*exp(-abs(p.y)*320.-abs(p.x)*6.);
    float dust = texture2D(glass,uv0).r*.006/(.045+r*r);
    // Measure both bloom widths in projected solar radii so the bright
    // core and softer warm halo follow changes in field of view.
    float radii = r/lightUV.w;
    vec3 bloom = vec3(1.,.91,.73)*1.65*exp(-.16*radii*radii)
               + temp*.36*exp(-.014*radii*radii);
    // Keep broad glare low over shaded timber in the village.
    vec3 glare = temp*(star+streak+dust)*(1.-.63*village);
    return mask*(bloom+glare);
  }
`
