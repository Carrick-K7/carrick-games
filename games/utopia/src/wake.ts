import { sections, serviceTypes, tunnel, wakeSeconds } from './hulls.ts'

// The transverse and divergent waves come from different places. Anchor
// the shoulder wave to the current bow. Sweep two foam filaments along
// the past positions of each stern, allowing the wash to outlive a turn.
const dimensions=serviceTypes.map(i=>{
  const {length,beam,stern}=sections[i]
  return 'vec4('+[length/2,beam*.5,beam*stern*.5,i===3?tunnel:0].map(x=>x.toFixed(5)).join(',')+')'
})
const n=wakeSeconds.length
export const wakeShader=`
uniform vec4 traffic[${n*dimensions.length}];
const vec4 moulding[5]=vec4[5](${dimensions.join(',')});
const float recorded[${n}]=float[${n}](${wakeSeconds.map(x=>x.toFixed(3)).join(',')});
float band(float distanceToLine,float width){
  return 1.-smoothstep(width*.23,width,abs(distanceToLine));
}
// A segment returns foam density and signed normal deflection. Accumulate
// the strongest lobe only, to avoid bright dots at history knots.
vec3 shipWaves(vec2 p,int id,float roughWater,float pixel){
  int base=id*${n};
  vec4 live=traffic[base];
  vec2 rel=p-live.xy;
  if(dot(rel,rel)>12100.)return vec3(0.);
  vec4 h=moulding[id];
  float speed=length(live.zw);
  vec2 dir=live.zw/max(.001,speed);
  vec2 ortho=vec2(-dir.y,dir.x);
  float along=dot(rel,dir);
  float side=dot(rel,ortho);
  float fromBow=h.x-along;
  float flank=clamp(fromBow/h.x,0.,1.);
  float rail=h.y*(1.-pow(1.-flank,3.45));
  float ridge=abs(abs(side)-h.w)-rail-.072-.095*fromBow+roughWater*.19;
  float spume=band(ridge,.107+flank*.185+pixel*.5)*smoothstep(.062,.42,fromBow)
             *(1.-smoothstep(h.x,2.36*h.x,fromBow))*smoothstep(.09,1.14,speed);
  vec3 crest=vec3(spume,ortho*sign(side)*spume);
  float travel=0.;
  for(int j=0;j<${n-1};j++){
    vec4 a=traffic[base+j],b=traffic[base+j+1];
    float sa=length(a.zw),sb=length(b.zw);
    float leg=length(b.xy-a.xy);
    if(max(sa,sb)<=.057){travel+=leg;continue;}
    vec2 front=sa>.057?a.zw/sa:b.zw/sb;
    vec2 back=sb>.057?b.zw/sb:front;
    vec2 nose=a.xy-h.x*front;
    vec2 tail=b.xy-h.x*back-nose;
    float length2=dot(tail,tail);
    if(length2<.0001||leg<.003||dot(front,back)<.52){travel+=leg;continue;}
    float f=clamp(dot(p-nose,tail)/length2,0.,1.);
    vec2 gap=p-(nose+tail*f);
    vec2 tangent=tail*inversesqrt(length2);
    vec2 normal=vec2(tangent.y,-tangent.x);
    float lane=dot(gap,normal);
    float across=abs(lane);
    float run=travel+f*leg;
    travel+=leg;
    float age=mix(recorded[j],recorded[j+1],f);
    float drive=smoothstep(.063,1.04,mix(sa,sb,f));
    float spread=run*.309;
    float width=.154+run*.024+.73*pixel;
    if(across>h.w+h.y+spread+width+1.1)continue;
    float cap=band(dot(gap,tangent),width+.28);
    float change=roughWater*(.23+.031*run);
    float chine=across-h.w-h.z-spread+change;
    float outer=band(chine,width+.145)+.42*band(chine+.64+run*.072,width);
    float inner=abs(across-h.w)-.097*sin(run*1.59-age*2.);
    float churn=band(inner,h.z*.78+.082*run+.16)*(1.-smoothstep(.33,5.4,age));
    float arcs=cos(3.61*run-1.28*across*across/(1.+run)-time*2.8);
    float mask=drive*cap*(1.-smoothstep(1.22,7.79,age));
    float foam=(outer*.69+churn*(.858+.21*arcs))*mask;
    if(foam>crest.x)crest=vec3(foam,(normal*sign(lane)*(outer+.14*arcs)-tangent*churn*arcs)*mask);
  }
  return crest;
}`
