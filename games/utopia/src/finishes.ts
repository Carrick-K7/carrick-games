// Opt in on individual parts. The table top, a vertical stile and a horizontal
// rail share the same wood source, but run the grain along different axes.
export const finish = {
  rail: 63,
  stile: [63, 1],
  top: [63, 2],
  enamel: 64,
  plaster: 65,
}

// Both renderers have the maple sampler. Use only local coordinates, so a
// moved or mirrored building keeps its pattern and its cutaway matches.
export const finishShader = `
float limeFleck(vec2 p){
 vec3 h=fract(p.xyx*vec3(.1031,.103,.0973));
 h+=dot(h,h.yzx+33.33);
 return fract((h.x+h.y)*h.z)-.5;
}

vec3 plaster(vec3 base,vec2 st){
 vec2 footprint=fwidth(st);
 float stepSize=max(footprint.x,footprint.y);
 if(stepSize>=.021)return base;
 // A broad, irregular trowel mark with a finer mineral aggregate. Fade
 // each scale separately before an individual speck can shimmer.
 vec2 p=st*vec2(23.,15.);
 vec2 cell=floor(p);
 vec2 f=fract(p);
 f=f*f*(3.-2.*f);
 float wash=mix(mix(limeFleck(cell),limeFleck(cell+vec2(1.,0.)),f.x),
                mix(limeFleck(cell+vec2(0.,1.)),limeFleck(cell+1.),f.x),f.y);
 vec2 sand=mat2(17.,7.,-7.,17.)*p+vec2(4.,-3.)*wash;
 float speck=limeFleck(floor(sand));
 vec2 offset=fract(sand)-.5+vec2(.21,-.16)*speck;
 float grit=speck*max(0.,1.-dot(offset,offset)*4.)*(1.-smoothstep(.00065,.0023,stepSize));
 float amount=(.059*wash+.097*grit)*(1.-smoothstep(.005,.021,stepSize));
 return base*(1.+amount*vec3(.81,.96,1.08));
}

vec3 finishSurface(vec3 base,vec3 q,vec2 uv,vec3 n,vec3 eye,vec3 key,vec2 kind){
 if(kind.x==65.)return plaster(base,uv);
 if(kind.x==63.){
   bool top=kind.y==2.;
   vec2 p=kind.y==1.?q.yx:q.xy;
   vec3 board=top?q:vec3(p.x*.708,0.,p.y*.48+q.z*.106);
   vec2 footprint=fwidth(board.xz);
   float grain=1.-smoothstep(.015,.112,max(footprint.x,footprint.y));
   return base*counterMaple(board,top?n.y:1.,grain*(top?.348:.307));
 }
 // A box face has its own 0..1 UV. Resolve the rolled edge in pixels,
 // attenuating it on narrow poles instead of outlining the far skyline.
 vec2 stepUV=max(fwidth(uv),vec2(.00001));
 float detail=1.-smoothstep(.048,.21,max(stepUV.x,stepUV.y));
 if(detail<=0.)return base;
 vec2 rim=min(uv,1.-uv);
 vec2 d=rim/(.007+stepUV*1.28);
 float edge=1.-smoothstep(.04,1.14,min(d.x,d.y));
 float lip=mix(.37,1.,smoothstep(.04,.75,uv.y));
 float grazing=1.-abs(dot(eye,n));
 float glint=max(0.,dot(reflect(-eye,n),key));
 glint*=glint;
 glint*=glint;
 vec3 coat=mix(vec3(.74,.867,1.),vec3(1.,.927,.763),smoothstep(.1,.42,base.r-base.b));
 float sheen=.077*grazing*grazing+.121*glint*glint+.242*edge*lip;
 vec3 lacquer=base*(.898+.109*uv.y)+coat*sheen;
 return mix(base,lacquer,detail);
}
`
