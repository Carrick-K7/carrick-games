/** Resolve the wet road against the untonemapped colour and 24-bit depth
 * of this very eye. No second camera or copy of the scene. A road fragment
 * carries its water film above 1 in the spare linear half-float alpha channel.
 * All screen colours here are linear. Tonemapping belongs to the caller. */
export const VILLA_RAIN_LIGHT = /* glsl */`
  uniform sampler2D depthView;
  uniform vec4 lens;
  uniform vec2 rangeMF;
  uniform vec3 wetUp, wetHorizon, wetZenith;
  uniform bool wetPass;

  // Adjacent rays can terminate on different steps. Use the sole level of
  // the linear colour and depth buffers, without implicit screen gradients.
  float rainDepth(vec2 uv) {
    return rangeMF.x / max(.000001,1.-textureLod(depthView,uv,0.).r*rangeMF.y);
  }
  vec3 rainPosition(vec2 uv) {
    return vec3((uv*2.-1.+lens.zw)*lens.xy,-1.)*rainDepth(uv);
  }
  vec2 rainProject(vec3 p) {
    return .5+.5*(-p.xy/(p.z*lens.xy)-lens.zw);
  }
  float rainEdge(vec2 uv){
    vec2 edge=min(uv,1.-uv);
    return min(edge.x,edge.y);
  }
  // A stable tangent on the actual sloping track. Reject depth breaks where
  // a wheel or a traffic island would otherwise tip the entire reflection.
  vec3 roadEdge(vec3 eye,vec2 d) {
    vec3 a=eye-rainPosition(vUv-d), b=rainPosition(vUv+d)-eye;
    return abs(dot(a,wetUp))<abs(dot(b,wetUp)) ? a : b;
  }

  // Perspective-correct depth along the projected line, with a short
  // bisection search for the first visible intersection above the road.
  vec3 wetHit(vec3 p,vec3 n,vec3 ray) {
    float distance=ray.z>.0001 ? min(145.,(-p.z-.045)/ray.z) : 145.;
    vec3 q=p+distance*ray;
    vec2 origin=rainProject(p), delta=rainProject(q)-origin;
    if (length(delta)<pixel.y*1.5) return vec3(0.);
    vec2 border=mix(vec2(0.),vec2(1.),step(vec2(0.),delta));
    vec2 factor=abs(border-origin)/max(abs(delta),vec2(.00001));
    float reach=clamp(min(factor.x,factor.y),0.,1.);
    float z0=-1./p.z, z1=-1./q.z;
    float last=0., gap=-1.;
    for(int i=1;i<=56;++i) {
      float u=float(i)/56.;
      float a=reach*u*(1.52-.52*u);
      vec2 sampleUV=origin+delta*a;
      float z=1./mix(z0,z1,a);
      float d=z-rainDepth(sampleUV);
      if(d>=0. && gap<0.) {
        float lo=last,hi=a;
        for(int j=0;j<6;++j){
          float mid=(lo+hi)*.5;
          if(1./mix(z0,z1,mid)>rainDepth(origin+mid*delta))hi=mid;
          else lo=mid;
        }
        vec2 uv=origin+hi*delta;
        vec3 hit=rainPosition(uv);
        float miss=abs(1./mix(z0,z1,hi)+hit.z);
        float thickness=.065+.033*abs(hit.z);
        float visible=1.-smoothstep(thickness*.32,thickness,miss);
        visible*=smoothstep(.006,.052,rainEdge(uv));
        visible*=smoothstep(.025,.18,dot(hit-p,n));
        visible*=1.-smoothstep(47.,126.,length(hit-p));
        // A farther road surface must not sample the same water again.
        if(visible>.001 && textureLod(picture,uv,0.).a<1.01)return vec3(uv,visible);
      }
      gap=d;last=a;
    }
    return vec3(0.);
  }
  vec3 wetResolve(vec3 source,float film){
    vec3 p=rainPosition(vUv);
    if(-p.z>145.)return source;
    vec3 e=normalize(-p);
    vec3 a=roadEdge(p,vec2(pixel.x*3.,0.)), b=roadEdge(p,vec2(0.,pixel.y*3.));
    vec3 raw=cross(a,b);
    vec3 n=raw*inversesqrt(max(1.e-21,dot(raw,raw)));
    float trust=smoothstep(.90,.99,dot(n,wetUp))*(1.-smoothstep(12.,51.,-p.z));
    n=normalize(mix(wetUp,n,trust));
    float cosine=clamp(dot(e,n),0.,1.);
    vec3 ray=reflect(-e,n);
    vec3 trace=wetHit(p+n*(.014-.0005*max(-20.,p.z)),n,ray);
    // One sky for the scene dome and any rays leaving the display. Blend
    // the two samples *before* the Fresnel term, or the far trees brighten
    // the asphalt like lamps and the horizon no longer meets its reflection.
    float altitude=pow(max(.0,dot(ray,wetUp)),.6);
    vec3 sky=mix(wetHorizon,wetZenith,altitude);
    float grazing=1.-cosine;
    float fresnel=.0204+.935*grazing*grazing*grazing*grazing*grazing;
    float energy=sqrt(film)*fresnel*(1.-smoothstep(62.,145.,-p.z));
    if(trace.z<.001)return mix(source,sky,energy);
    // A broad lobe along the direction of travel on rough asphalt fades
    // to a narrow reflection on pooled water. An elliptical kernel avoids
    // bright single pixels on lane markings and guard rails.
    vec2 blur=(.34+1.7*(1.-film))*vec2(.0018,.0043)*(1.-.54*cosine);
    vec3 color=textureLod(picture,trace.xy,0.).rgb*3.;
    const float turn=2.39996323;
    vec2 spoke=vec2(1.,0.);
    for(int i=1;i<=15;i++){
      vec2 uv=trace.xy+spoke*sqrt(float(i)/15.)*blur;
      color+=textureLod(picture,uv,0.).rgb;
      spoke=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*spoke;
    }
    color/=18.;
    return mix(source,mix(sky,color,trace.z),energy);
  }
`;
