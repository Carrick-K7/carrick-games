/** Water in the shallow depressions of the existing pavement. The finest
 * gravel stays comparatively matte. The wet normal also reaches Three's
 * physical light loop so the live driveway lanterns track the observer. */
export const villaWetRoadGLSL = `
  uniform bool villaRainScreen;
  uniform sampler2D villaWetHorizon;
  float villaRoadGrade(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f*f*(3. - 2.*f);
    float a = mix(villaRainSeed(cell).x, villaRainSeed(cell+vec2(1.,0.)).x, f.x);
    float b = mix(villaRainSeed(cell+vec2(0.,1.)).x, villaRainSeed(cell+1.).x, f.x);
    return mix(a,b,f.y);
  }

  #ifndef VILLA_SHORT_RAIN
    // A short expanding wave after an impact, then a quiet interval. Move
    // the centre for the next event, without an evolving noise texture.
    vec2 villaImpact(vec2 p) {
      vec2 tile = p * 3.7;
      vec3 seed = villaRainSeed(floor(tile));
      float t = villaWeather.x * (66. + 3. * floor(24. * seed.x)) + seed.y;
      float age = fract(t) * 3.;
      vec2 centre = .32 + .36 * villaRainSeed(floor(tile) + mod(floor(t), 3.)).xy;
      vec2 r = fract(tile) - centre;
      float d = length(r);
      float wave = 1. - smoothstep(.0,.055,abs(d - .28 * age));
      return (r / max(.01,d)) * wave * (1. - smoothstep(.0,1.,age)) * .038;
    }
  #endif`;

export const villaWetRoadSurface = `
  #include <normal_fragment_maps>
  float villaFilm = 0.;
  float villaPool = 0.;
  if (villaWeather.y > .001) {
    float up = dot(normal,viewMatrix[1].xyz);
    vec2 ground = (cameraPosition - vViewPosition * mat3(viewMatrix)).xz;
    // Roads and their margins can share a batch with a verge or a rail.
    villaFilm = villaWeather.y * smoothstep(.69,.96,up) * villaPaving;
    #ifdef VILLA_MIXED_VERGE
      villaFilm *= 1. - smoothstep(.007, .043, diffuseColor.g - diffuseColor.r);
    #endif
    float grade = villaRoadGrade(ground * .83);
    #ifndef VILLA_SHORT_RAIN
      // Nested depressions interrupted by the aggregate, in metres.
      float footprint=length(fwidth(ground));
      float grain=1.-smoothstep(.009,.054,footprint);
      float ridges=villaRoadGrade(ground*vec2(2.13,3.91));
      float chips=villaRoadGrade(ground*29.71);
      grade=.62*grade+.38*ridges+.28*grain*(chips-.5);
      float drained=.55+.45*smoothstep(.16,.59,grade);
      villaFilm*=drained;
    #endif
    villaPool = smoothstep(.51,.74,grade)*villaFilm;
    diffuseColor.rgb *= 1. - villaFilm * .28 - villaPool * .14;
    roughnessFactor = mix(roughnessFactor, .596 - .393 * villaPool, villaFilm);
    #ifndef VILLA_SHORT_RAIN
      if (villaPool > .01 && dot(vViewPosition,vViewPosition) < 169.) {
        vec2 ripple = villaImpact(ground) * villaPool * (1. - smoothstep(7.,13.,length(vViewPosition)));
        normal = normalize(normal + mat3(viewMatrix) * vec3(ripple.x,0.,ripple.y));
      }
    #endif
  }`;

export const villaWetRoadReflection = `
  if (villaFilm > .001) {
    vec3 eye = normalize(vViewPosition);
    vec3 ray = reflect(-eye,normal) * mat3(viewMatrix);
    vec2 sky = vec2(atan(ray.z,ray.x+.00001)*RECIPROCAL_PI2 + .5, (ray.y+.53)/1.30);
    // Outside the visible frame keep a broad sky lobe, never recognisable
    // trees borrowed from the garden on a distant circuit.
    vec3 horizon = textureLod(villaWetHorizon,vec2(sky.x,max(.75,sky.y)),5.6).rgb;
    #if NUM_HEMI_LIGHTS > 0
      horizon *= .68*hemisphereLights[0].skyColor + .12*ambientLightColor;
    #endif
    float a = 1. - clamp(dot(eye,normal),0.,1.);
    float fresnel=.028+.87*a*a*a*a;
    // Primary HDR composes the sky and seen buildings together once.
    // Direct renderers have no depth reader and keep their soft sky lobe.
    float energy=villaRainScreen?0.:.42*villaFilm+.25*villaPool;
    outgoingLight=mix(outgoingLight,horizon,fresnel*energy);
  }
  #include <opaque_fragment>
  #ifndef VILLA_SHORT_RAIN
    // Only the half-float colour target of the active weather pass reserves
    // alpha above 1. Transparent paint-over naturally reduces its coverage.
    if(villaRainScreen&&villaFilm>.001)
      gl_FragColor.a=1.+min(1.,.27*villaFilm+.73*villaPool);
  #endif`;
