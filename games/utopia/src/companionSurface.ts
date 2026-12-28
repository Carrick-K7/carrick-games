// Coat relief stays in animal space. Keep the three coordinates continuous
// across the sphere seam, with sub-pixel folds returning to the larger curl.
export const animal={
  curl:[98,0], tuft:[98,1], eye:[98,2], nose:[98,3], water:[98,4], tag:[98,5],
}
export const companionShader=`
vec3 petFinish(inout vec3 base,inout vec3 n,vec3 q,vec3 eye,vec3 key,float role,float day,float lamp){
  float light=.143+.857*max(day,.683*lamp);
  vec3 warm=mix(vec3(.94,.97,1.),vec3(1.,.812,.596),lamp*(1.-day));
  vec3 lampDir=mix(key,normalize(vec3(.31,.901,.24)),lamp*(1.-day));
  float edge=1.-abs(dot(n,eye));
  if(role<1.5){
    vec3 p=q*(role==0.?76.:42.);
    float width=max(max(fwidth(p.x),fwidth(p.y)),fwidth(p.z));
    float fade=1.-smoothstep(.93,3.7,width);
    vec3 radial=p+1.1*sin(p.yzx*.531+cos(p.zxy*.844));
    vec3 curl=sin(radial+.59*cos(radial.zxy));
    float fleck=dot(curl,vec3(.47,.38,.35));
    float wisp=sin(2.4*radial.x+2.8*radial.y+1.43*curl.z)*(1.-smoothstep(.43,1.47,width));
    float grain=sin(6.41*radial.z-1.25*radial.x+3.1*curl.x)*cos(radial.y*3.21+curl.y);
    float tips=1.-smoothstep(.197,.772,width);
    base*=.967+.044*q.y+(.068*fleck+.032*wisp)*fade+.052*grain*tips;
    // Gather the finest hairs into the larger locks. Only alter the
    // reflected light at distances where the strands still resolve.
    n=normalize(n+.042*tips*vec3(wisp,-grain,curl.x));
    // A broad, light-catching outline like the tips of the apricot wool.
    return warm*light*(.115*edge*edge+.014+.023*fade*fleck)*mix(base,vec3(1.),.38);
  }
  vec3 r=reflect(-eye,n);
  float shine=clamp(dot(r,normalize(vec3(.421,.692,.577))),0.,1.);
  if(role==4.){
    base*=.823+.136*n.y;
    return light*vec3(.47,.684,.73)*(.36*edge+.071+.389*pow(shine,16.));
  }
  if(role==5.)return light*vec3(1.,.743,.29)*(.127+.28*edge+.418*pow(shine,6.));
  float gloss=role==2.?1.:.62;
  float softBox=smoothstep(.324,.84,r.y);
  return light*warm*gloss*(.08*softBox+.179*pow(edge,4.)+.461*pow(shine,22.)
    +finishLobe(n,eye,lampDir,.242,vec3(.033),.189));
}
`
