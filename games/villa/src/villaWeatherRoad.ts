/** Water in the shallow depressions of the existing pavement. The finest
 * gravel stays comparatively matte. The wet normal also reaches Three's
 * physical light loop so the live driveway lanterns track the observer. */
export const villaWetRoadGLSL = `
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
      grade = .74 * grade + .26 * villaRoadGrade(ground * 3.91);
    #endif
    villaPool = smoothstep(.49, .74, grade) * villaFilm;
    diffuseColor.rgb *= 1. - villaFilm * .28 - villaPool * .14;
    roughnessFactor = mix(roughnessFactor, .4 - .22 * villaPool, villaFilm);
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
    vec3 horizon = texture2D(villaWetHorizon, sky, 1.6 - villaPool).rgb;
    #if NUM_HEMI_LIGHTS > 0
      horizon *= .68*hemisphereLights[0].skyColor + .12*ambientLightColor;
    #endif
    float a = 1. - clamp(dot(eye,normal),0.,1.);
    float fresnel = .037 + .89*a*a*a*a;
    outgoingLight = mix(outgoingLight, horizon, fresnel * (.39*villaFilm + .52*villaPool));
  }
  #include <opaque_fragment>`;
