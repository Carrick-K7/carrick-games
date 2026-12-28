import { VILLA_GARAGE_EXTENT as garage } from './villaEstateLayout.js';

/** The facade shares its material with interior guards. Only its fitted panes
 * have the two tagged UV islands in exteriorPane. Work in metres on the outer
 * face so one trickle occupies the same spot when seen from both sides. */
export const villaWetGlassGLSL = `
  vec3 villaBead(vec2 offset, vec2 radii, float footprint) {
    vec2 p = offset / radii;
    float r = length(p);
    float aa = clamp(.62 * footprint / radii.x, .07, 1.);
    float mask = (1. - smoothstep(1. - aa, 1. + aa, r))
               * (1. - smoothstep(.8, 3.1, footprint / radii.x));
    return vec3(mask, p * mask);
  }

  // Sky caught under the rounded foot, dark meniscus, narrow specular rim.
  vec3 villaWaterLens(vec2 p, float viewSide) {
    float rim = smoothstep(.48,.86, length(p));
    float sky = 1. - smoothstep(-.72,.15,p.y + .1*p.x);
    vec2 glint = p - vec2(-.29 + .26 * viewSide, .57);
    float hot = 1. - smoothstep(.025,.21,dot(glint,glint));
    return vec3(.011,.02,.026) + (.025 + (.43 - .29*rim) * sky + 1.9*hot) *
      mix(vec3(.84,.95,1.),vec3(.19,.27,.38),villaWeather.z);
  }

  vec3 villaCondensate(vec2 p, float pitch, float aa) {
    vec2 cell = p / pitch;
    vec3 seed = villaRainSeed(floor(cell));
    vec2 bead = (fract(cell) - (.19 + .62 * seed.xy)) * pitch;
    // Pinned drops accumulate before the next rivulet clears their path.
    float radius = (.034 + .077 * seed.z * seed.z) * pitch;
    float age = fract(seed.y + villaWeather.x * (6. + floor(seed.x * 15.)));
    radius *= .71 + .29 * smoothstep(.0, .66, age) * (1. - smoothstep(.92, 1., age));
    return villaBead(bead, vec2(radius, radius * (1.12 + .3*seed.x)), aa);
  }

  vec3 villaWetGlass(inout vec3 light, inout float opacity, vec3 face, vec2 chart, vec3 toEye) {
    vec3 sight = toEye * mat3(viewMatrix);
    vec3 world = cameraPosition - sight;
    vec3 n = face * mat3(viewMatrix);
    float distanceToGlass = length(sight);
    // The garage and house share this wall. Neither face gets outdoor rain.
    bool sheltered = abs(world.x - ${garage.minX}) < .04 && world.z < ${garage.maxZ.toFixed(2)}
                     && world.z > ${garage.minZ.toFixed(2)} && world.y < ${garage.roofY};
    if (sheltered || distanceToGlass >= 12. || abs(n.y) > .1) return vec3(0.);
    bool inner = chart.x > 5.;
    vec2 uv = vec2(chart.x - (inner ? 6. : 3.), chart.y);
    vec2 margin = min(uv, 1. - uv);
    float seal = smoothstep(.017,.028,min(margin.x,margin.y*1.65));
    vec3 v = normalize(sight);
    if (inner) {
      vec3 transmitted = refract(-v, n, .81);
      world += transmitted * (.035 / max(.5, -dot(n, transmitted)));
    }
    bool alongX = abs(n.z) > .5;
    vec2 p = vec2(alongX ? world.x : world.z, world.y);
    p.x += (alongX ? world.z : world.x) * .87;
    float aa = max(.0002, length(fwidth(p)) * .64);
    float wetness = villaWeather.y * seal * (1. - smoothstep(5.,12.,distanceToGlass));

    // A drop may stall, then accelerate. Its path depends on the height of
    // each point on the pane, so the thin wet trace stays put as it drains.
    float column = floor(p.x * 6.);
    vec3 lane = villaRainSeed(vec2(column, 138.));
    float cycle = villaWeather.x * (17. + floor(lane.y * 39.)) + lane.z;
    cycle += .056 * sin(12.56637 * cycle);
    float dy = (fract(p.y / 1.17 + cycle + .09) - .09) * 1.17;
    float bend = sin(23. * p.y + column) + .44 * sin(57. * p.y - column);
    float dx = (fract(p.x * 6.) - .19 - lane.x * .62) / 6. + .0038 * bend;
    float tail = smoothstep(-.01,.012,dy) * (1. - smoothstep(.065,.21 + lane.z*.43,dy));
    float track = tail * (1. - smoothstep(.003,.014,abs(dx)));
    float width = .00175 + .00043*bend;
    float thread = tail * (1. - smoothstep(width - aa,width + aa,abs(dx))) * min(1., .003/aa);

    vec3 bead = villaCondensate(p,.064,aa);
    #ifndef VILLA_SHORT_RAIN
      vec3 pin = villaCondensate(p + .137, .031, aa);
      if (pin.x > bead.x) bead = pin;
    #endif
    bead *= 1. - .91 * track;
    vec3 run = villaBead(vec2(dx,dy), vec2(.006 + .004*lane.z,.012 + .006*lane.y),aa);
    if (run.x > bead.x) bead = run;
    float side = alongX ? v.x : v.z;
    vec3 lens = villaWaterLens(bead.yz / max(.001,bead.x),side);
    vec3 sheen = mix(vec3(.017,.032,.046),vec3(.55,.68,.72),smoothstep(-width,width,dx));
    light = mix(light, sheen * (1. - .71 * villaWeather.z), .68 * thread * wetness);
    light = mix(light,lens, .93 * bead.x * wetness);
    opacity += (1. - opacity) * wetness * max(.54 * bead.x, .29 * thread);
    return vec3(bead.yz / max(bead.x,.001),bead.x*wetness);
  }`;

export const villaWetGlassFinish = `
  #ifdef USE_MAP
    if (villaWeather.y > .001 && vMapUv.x > 2.5 && vMapUv.x < 7.5) {
      vec3 drop=villaWetGlass(outgoingLight, diffuseColor.a, normal, vMapUv, vViewPosition);
      #if defined(VILLA_FACADE_FIELD) && !defined(VILLA_SHORT_RAIN)
        if(drop.z>.005 && villaLocalClimate.w>.5) {
          // The curved surface is on the garden side of the insulating unit.
          // From inside we leave the water through its curved boundary. From
          // outside the same patch is the entry normal. RGB is still linear.
          bool intoGarden=vMapUv.x>5.;
          vec3 viewRay=transformDirectionByInverseViewMatrix(-normalize(vViewPosition),viewMatrix);
          vec3 toRoom=transformNormalByInverseViewMatrix(normal,viewMatrix);
          vec3 across=abs(toRoom.z)>.5?vec3(1,0,0):vec3(0,0,1);
          vec3 grad=across*drop.x+vec3(0,drop.y*.83,0);
          vec3 curved=normalize(toRoom+(intoGarden?-1.:1.)*1.44*grad);
          vec3 enter=intoGarden?toRoom:curved;
          vec3 exitFace=intoGarden?curved:toRoom;
          vec3 inside=refract(viewRay,enter,1./1.333);
          vec3 through=refract(inside,exitFace,1.333);
          vec3 flashed=reflect(viewRay,curved);
          float total=step(dot(through,through),.1);
          vec3 gardenRay=intoGarden?mix(through,flashed,total):flashed;
          vec3 roomRay=intoGarden?flashed:mix(through,flashed,total);
          vec3 anchor=vEstateSun+.42*toRoom*(intoGarden?1.:-1.);
          vec3 room= villaReflectedRoom(outgoingLight,anchor,roomRay,.066);
          vec3 garden=villaGardenView(outgoingLight,vEstateSun,gardenRay);
          float edge=1.-clamp(-dot(inside,exitFace),0.,1.);
          float f=max(.021+.979*pow(edge,5.),total);
          vec3 field=intoGarden?mix(garden,room,f):mix(room,garden,f);
          // Pinpoints and the dark contact line are preserved when sampling
          // a larger region of scene colour inside the lens.
          float contour=smoothstep(.68,1.02,length(drop.xy));
          float point=smoothstep(.25,1.,max(outgoingLight.r,outgoingLight.b));
          float gain=(.71-.38*contour)*(1.-point*.55);
          outgoingLight=mix(outgoingLight,field,drop.z*gain);
          diffuseColor.a+=.21*drop.z*(1.-diffuseColor.a);
        }
      #endif
    }
  #endif
  #include <opaque_fragment>`;
