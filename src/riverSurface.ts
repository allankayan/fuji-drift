// The same world projection runs through the water and onto exposed bars.
// Correct both tangent directions when crossing mirrored tile boundaries.
export const gravelGLSL = `
  uniform highp sampler2DArray riverGravel;
  vec3 gravelColor(vec2 uv) {
    return sRGBTransferEOTF(texture(riverGravel,vec3(uv,0.))).rgb;
  }
  vec4 gravelRelief(vec2 uv) {
    return texture(riverGravel,vec3(uv,1.));
  }
  vec2 bedUV(vec2 p) {
    vec2 warp = .31*sin(p.yx*.57 + p*.29) + .21*cos(p*.89 - p.yx*.37);
    return mat2(.8,.6,-.6,.8)*(p+warp)*.294;
  }
  vec3 bedSlope(vec2 uv, vec4 packedBed) {
    vec2 slope = (packedBed.xy*2.-1.)*(1.-2.*mod(floor(uv),2.));
    slope = mat2(.8,-.6,.6,.8)*slope;
    return vec3(slope.x,sqrt(max(.08,1.-dot(slope,slope))),slope.y);
  }
`

export const bankColor = `
  float deposit = 0., wet = 0.;
  vec3 grainNormal = vec3(0.,1.,0.);
  vec4 cobble = vec4(1.);
  if (margin.x < 14. && lot.y < 958.) {
    vec2 uv = bedUV(lot + vec2(.52,-.12)*max(0.,margin.y-.35));
    cobble = gravelRelief(uv);
    vec3 gravel = gravelColor(uv);
    grainNormal = bedSlope(uv,cobble);
    float edge = margin.x + 4.*(tussock-.43) + 2.8*(clover-.48) + (cobble.a-.8);
    float high = smoothstep(.5,3.8,margin.y);
    deposit = (1.-smoothstep(3.,12.,edge+high*1.6))*(1.-smoothstep(937.,957.,lot.y));
    wet = 1.-smoothstep(.01,.53,margin.y+.21*(cobble.a-.77)+.25*(clover-.48));
    float growth = smoothstep(.24,.68,tussock+.38*shade+.26*(clover-.5)) * high;
    vec3 stones = gravel * cobble.a * mix(vec3(1.16,1.12,1.06),vec3(.48,.53,.58),wet);
    stones *= .76 + .46*tussock + .32*clover;
    stones = mix(stones,mix(litter,moss*vec3(1.7,1.9,3.8),.54),.91*growth);
    diffuseColor.rgb = mix(diffuseColor.rgb,stones*(1.-.52*shade),deposit);
  }
`

export const bankLighting = `
  if (deposit > 0.) {
    vec3 perturb = mat3(viewMatrix)*vec3(grainNormal.x,0.,grainNormal.z);
    normal = normalize(normal + (perturb - normal*dot(normal,perturb))*deposit*1.35);
    vec3 eye = normalize(vViewPosition);
    float gloss = (1.-cobble.b)*wet;
    float f = pow(1.-saturate(dot(normal,eye)),4.);
    float sun = saturate(dot(normal,normalize(eye + mat3(viewMatrix)*skylight.xyz)));
    totalEmissiveRadiance += deposit*gloss*cobble.a*(1.-shade)*
      (vec3(.16,.23,.32)*(.05+.72*f) + .79*pow(sun,90.));
  }
`

// tint carries the measured bottom depth, channel gradient and cross-flow.
// Warp highlights and foam with the current while the gravel stays fixed.
export const streamGLSL = `
  uniform vec4 upperBridge;
  float deckShadow(vec4 deck, float offset, vec2 point) {
    return 1.-smoothstep(5.3,7.8,abs(dot(point-deck.xy,deck.zw)-offset));
  }
  vec3 runningWater(vec3 ray) {
    vec2 p = pos.xz;
    float gorge = 1.-smoothstep(470.,675.,p.y);
    float footprint = length(fwidth(p));
    float detail = 1.-smoothstep(.067,.65,footprint);
    // Vary spatial frequency instead of multiplying time by a varying
    // speed, which would stretch the transition indefinitely during a lap.
    float station = p.y + .39*max(0.,570.-p.y);
    vec2 src = vec2(across, station-1.46*time);
    vec2 meander = texture2D(swells,mat2(.018,.012,-.012,.018)*src).rg-.15;
    vec2 surge = vec2(texture2D(current,mat2(.048,.041,-.041,.048)*src+meander*.29).r,
                      texture2D(current,mat2(.122,-.056,.056,.122)*src+meander*.31).r)-.5;
    vec2 q = src + surge*.47 + meander*1.38;
    float crest = texture2D(current,q*vec2(.37,.79)).r;
    vec2 wave = texture2D(swells,mat2(.093,.037,-.048,.159)*q).rg-vec2(.15);
    vec2 ripple = texture2D(swells,src*.28+surge*.061-vec2(.041,.13)*time).gr-.15;
    vec2 flow = .34*surge + vec2(wave.x+ripple.y-.86*meander.x,
                                    ripple.x+meander.y-.73*wave.y);
    flow.x += .37*flow.y*tint.b;
    float wake = texture2D(wakes,(vec2(across,p.y)+.72*flow-wakeBounds.xy)/wakeBounds.zw).r;
    float contact = shelter(p+.26*flow);
    float shade = max(deckShadow(bridge,4.1,p+flow),deckShadow(upperBridge,-21.,p+flow));
    float column = max(.01,tint.r + .076*surge.y);
    float shallow = 1.-smoothstep(.06,.98,column);
    float energy = .8 + .46*gorge + 1.16*wake + .33*shallow;
    vec3 n = normalize(vec3(energy*flow.x*.43,1.,tint.g+energy*flow.y*.54));
    float cosine = clamp(dot(n,-ray),0.,1.);
    vec3 reflected = reflect(ray,n);
    float fresnel = .03+.68*pow(1.-cosine,4.7);
    float opening = smoothstep(-.16,.52,reflected.y + .23*flow.y-.09*gorge);
    vec3 trees = vec3(.035,.059,.034)*(.91+.72*surge.x);
    vec3 sky = mix(trees,vec3(.39,.562,.77),opening);
    // Look ahead along the reflected ray into the static rock footprints.
    // Foreshorten their shadows at steep viewing angles.
    float occluder = shelter(p+reflected.xz*(1.9-1.52*cosine)+.66*flow);
    sky *= (1.-.49*contact-.24*shallow)*(1.-.73*occluder);
    vec3 channel = vec3(.009,.059,.059);
    if (footprint < .83) {
      // The refracted ray intersects the sloping bed. Absorption increases
      // along the optical path and is strongest in the red channel.
      vec3 through = refract(ray,n,.752);
      float path = min(column,2.)/max(.48,-through.y);
      vec2 uv = bedUV(p + path*through.xz);
      vec4 bed = gravelRelief(uv);
      vec3 stones = gravelColor(uv);
      float sun = max(0.,dot(bedSlope(uv,bed),skylight.xyz));
      float lens = 1.-smoothstep(.012,.102,abs(wave.x+ripple.y-.035));
      stones *= bed.a*(.46+.96*sun+.34*lens)*vec3(.79,.91,.81);
      channel += (stones-channel)*exp(-path*vec3(1.14,.79,.78))*(1.-smoothstep(.21,.83,footprint));
    }
    channel *= 1.+.27*flow.x+.12*flow.y;
    vec3 stream = mix(channel,sky,fresnel);
    float sparkle = smoothstep(.048,.175,ripple.g+wave.r)*smoothstep(.29,.72,crest);
    sparkle += .43*smoothstep(.094,.265,meander.x+wave.y)*smoothstep(.48,.82,crest);
    float glint = pow(max(0.,dot(reflected,skylight.xyz)),165.);
    stream += detail*(1.17*sparkle+2.7*glint);
    stream *= (1.-.68*contact)*(1.-.62*shade);
    float front = smoothstep(.43,.93,wake);
    float spray = .73*crest+.76*flow.x+.83*flow.y+.85*ripple.x;
    float froth = smoothstep(.43,.93,.34*wake+spray)*wake;
    froth += .26*front*smoothstep(.1,.62,spray);
    stream += vec3(.73,.84,.83)*froth*(.39+.65*detail)*(1.-.57*shade);
    return stream;
  }
`
