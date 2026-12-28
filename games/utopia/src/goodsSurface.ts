// Pigments and micro-surface response for the eight independent trades.
// The shared shader runs on merchandise in a cabinet, in the room and in
// the cutaway. Channels below 100 remain compatible with wired interiors.
export const goods={
  crust:[99,0], flour:[99,1], rind:[99,2], citrus:[99,2,1], pulp:[99,3],
  bloom:[99,4], blade:[99,5], celadon:[99,6], tea:[99,7], broth:[99,8],
  waffle:[99,9], scoop:[99,10], stripe:[99,11], print:[99,12],
  label:[99,13], noodle:[99,14], iron:[99,15], cloth:[99,16],
  canvas:[99,16,1], tile:[99,17], album:(art:number)=>[99,18,art],
  tray:(style:number)=>[99,19,style],
  table:(style:number,order:number)=>[99,20,style,order],
  shelf:(style:number,tier:number)=>[99,21,style,tier],
  counter:(style:number)=>[99,22,style],
}
export const goodsShader=`
float marketSpeck(vec3 p){
  vec3 a=fract(p)-.5,w=fwidth(p);
  float noise=limeFleck(floor(p.xy)+floor(p.z)*vec2(.392,6.84));
  return noise*exp(-21.*dot(a,a))*(1.-smoothstep(.22,1.,max(max(w.x,w.y),w.z)));
}
// Local distances to the feet of the props. Both passes receive the
// same placement indices as the actual trays and open / closed books.
float marketRectangle(vec2 p,vec2 span){
  vec2 edge=abs(p)-span;
  return length(max(edge,vec2(0.)))+min(max(edge.x,edge.y),0.);
}
float marketFoot(vec2 p,float style,float order){
  if(style==2.)return length(p)-.064;
  if(style==3.)return mod(order,2.)==0.?marketRectangle(p,vec2(.304,.192)):
    marketRectangle(p+vec2(.023,0.),vec2(.244,.156));
  if(style==7.)return marketRectangle(p,vec2(.328,.173));
  return marketRectangle(p,vec2(.394,.183));
}
float marketContact(vec2 q,float role,float style,float order){
  float d=1.;
  float shadow=0.;
  if(role==19.){
    vec2 p=q*vec2(.796,.374);
    if(style==1.){
      vec2 delta=p-vec2(.246*clamp(floor(p.x/.246+.5),-1.,1.),0.);
      d=length(delta*vec2(.83,1.1))-.068;
    }else if(style==4.){
      vec2 delta=abs(p)-vec2(abs(p.x)<.123?0.:.246,.077);
      d=length(delta)-.032;
    }else if(style==5.) d=length(abs(p)-vec2(.181,0.))-.076;
    else if(style==6.){
      d=length(p+vec2(.128,0.))-.069;
      d=min(d,length(p-vec2(.164,-.076))-.086);
      d=min(d,length(p-vec2(.302,.076))-.086);
    }else{
      d=length(abs(p)-vec2(.315,.069))-.021;
      shadow=.203*exp(-max(0.,marketRectangle(p,vec2(.332,.087)))*28.);
    }
    float rim=marketRectangle(p,vec2(.384,.174));
    shadow+=.26*exp(min(rim,0.)*117.);
  }else if(role==20.){
    d=marketFoot(q*vec2(1.21,.622),style,order);
  }else if(role==21.){
    vec2 p=q*vec2(1.781,.406);
    if(style==2.||style==7.){
      float gap=style==2.?.547:.553;
      p.x-=gap*clamp(floor(p.x/gap+.5),-1.,1.);
      d=style==2.?length(p)-.064:marketRectangle(p-vec2(0.,.015),vec2(.248,.061));
    }else if(style==3.){
      d=min(marketRectangle(p+vec2(.327,0.),vec2(.485,.122)),marketRectangle(p-vec2(.49,0.),vec2(.26,.153)));
    }else{
      if(mod(order,2.)==0.)p.x=-p.x;
      d=marketFoot(p-vec2(.344,0.),style,order+2.);
      float j=clamp(floor((-p.x-.163)/.183+.5),0.,3.);
      d=min(d,length(p+vec2(.163+.183*j,-.015*mod(j,2.)))-.062);
    }
    shadow+=.24*exp(-max(p.y+.179,0.)*32.);
  }else{
    vec2 p=q*vec2(3.91,.443);
    d=min(marketFoot(p+vec2(1.296,0.),style,2.),marketFoot(p-vec2(1.281,0.),style,3.));
    d=min(d,marketRectangle(p-vec2(.02,0.),vec2(.241,.166)));
    d=min(d,marketRectangle(p-vec2(.382,0.),vec2(.077,.111)));
  }
  float x=max(d,0.);
  return 1.-min(.72,shadow+.407*exp(-x*97.)+.244*exp(-x*23.));
}
vec3 marketFinish(inout vec3 base,inout vec3 n,vec3 pos,vec3 q,vec2 uv,vec3 eye,vec3 key,
                  vec3 model,float day,float lamp){
  float role=model.x;
  float edge=1.-clamp(dot(eye,n),0.,1.);
  float light=.19+.81*max(day,.801*lamp);
  float warm=lamp*(1.-day);
  vec3 source=normalize(mix(key,vec3(-.31,.924,.31),warm));
  vec3 hue=mix(vec3(.96,.978,1.),vec3(1.,.854,.63),warm);
  vec3 lightColor=hue*light;
  vec3 glossy=finishLobe(n,eye,source,.285,vec3(.043),.134);
  if(role<1.5){
    // Scored wheat loaf and the floured crust in the opened slash.
    float freckles=marketSpeck(q*31.);
    float mottling=.77*sin(q.x*16.+sin(q.y*24.))+.48*cos(22.*q.z+4.*q.y);
    base*=1.+.037*mottling+.183*freckles;
    if(role==0.)base*=mix(vec3(.68,.456,.383),vec3(1.16,1.047,1.),smoothstep(-.41,.031,q.y));
    return lightColor*(.047*edge+.34*glossy);
  }
  if(role<3.5){
    float holes=marketSpeck(q*52.8);
    base*=.971+.095*q.y-.271*holes;
    if(model.y==1.){
      vec2 seed=uv*vec2(128.,61.);
      vec2 cell=fract(seed)-.5;
      float aa=1.-smoothstep(.27,.97,max(fwidth(seed.x),fwidth(seed.y)));
      float dimple=exp(-27.*dot(cell,cell))*aa;
      base*=1.-.117*dimple;
      n=fibreNormal(pos,seed,n,-.77*cell*dimple);
    }
    base=mix(base,base*vec3(.896,1.021,.771),smoothstep(.148,.482,q.y));
    return lightColor*(.108*edge*edge+glossy*(role==2.?.977:.41));
  }
  if(role<5.5){
    float rim=binding(uv.x-.5,.009);
    float veins=weave(vec2(uv.y-abs(uv.x-.5)*.61,uv.x)*vec2(18.,2.));
    base*=.873+.113*uv.y+.179*rim+.074*veins;
    float passLight=clamp(-dot(n,source),0.,1.);
    return lightColor*(.052+.203*passLight+.15*edge)*base;
  }
  if(role==6.){
    vec3 r=q*135.;
    float craquelure=marketSpeck(r);
    base*=.953+.071*sin(q.y*26.)+.155*craquelure;
    return lightColor*(.168*edge*edge+.03+glossy);
  }
  if(role==7.||role==8.){
    float r=length(q.xz);
    vec3 shine=reflect(-eye,n);
    float pool=smoothstep(.3,.82,shine.y);
    float edgeFilm=1.-smoothstep(.002,.021,abs(r-(role==8.?.148:.467)));
    base*=.847+.18*pool+.226*edgeFilm;
    return lightColor*(.044+.119*pool+.12*edgeFilm+1.47*glossy);
  }
  if(role==9.){
    vec2 tc=uv*vec2(18.,7.);
    vec2 d=vec2(tc.x+tc.y,tc.x-tc.y);
    vec2 aa=max(fwidth(d),vec2(.00001));
    vec2 cell=abs(fract(d)-.5);
    vec2 ridge=smoothstep(vec2(.331)-aa*.32,vec2(.46)+aa*.45,cell);
    float fade=1.-smoothstep(.24,.96,max(aa.x,aa.y));
    base*=1.+(.28*max(ridge.x,ridge.y)-.115)*fade;
    // Differentiate the same diamond pattern on the tapered shell.
    vec2 grad=(cell-.25)*sign(fract(d)-.5)*fade;
    n=fibreNormal(pos,tc,n,.476*vec2(grad.x+grad.y,grad.x-grad.y));
    return lightColor*(.036*edge+.159*glossy);
  }
  if(role==10.){
    float fleck=marketSpeck(q*27.);
    float vein=sin(q.x*7.4+sin(q.z*13.+q.y*9.)+3.*q.y);
    base*=.953+.058*vein+.282*fleck;
    return lightColor*(.127*edge+.04+.44*glossy);
  }
  if(role==11.){
    base*=.955+.06*weave(uv*vec2(37.,2.));
    return lightColor*(.104*edge+.28*glossy);
  }
  if(role==12.||role==13.){
    base*=.942+.074*weave(uv*vec2(95.,68.));
    if(role==12.){
      vec2 m=abs(uv-.5);
      float body=(1.-smoothstep(.361,.37,m.x))*(1.-smoothstep(.383,.394,m.y));
      float lines=1.-smoothstep(.181,.392,abs(fract(uv.y*21.)-.5));
      float para=mod(floor(uv.y*21.),5.)<.5?.67:1.;
      float aa=1.-smoothstep(.01,.053,fwidth(uv.y));
      base*=1.-.29*body*lines*aa*step(uv.x,.14+.737*para);
    }
    return lightColor*(.05*edge+.25*glossy);
  }
  if(role==14.)return lightColor*(.075*edge+.36*glossy);
  if(role==15.)return lightColor*(.11*edge+.853*glossy);
  if(role==16.){
    bool fabric=model.y==1.;
    vec2 st=uv*(fabric?vec2(1.41,3.56):vec2(1.72,1.86));
    vec3 t=texture2D(loomSurface,st).rgb;
    float resolved=1.-smoothstep(.001,.005,max(fwidth(st.x),fwidth(st.y)));
    base*=1.+.241*(t.r-.502)*resolved;
    n=fibreNormal(pos,st,n,resolved*((t.gb*255.-128.)/594.));
    if(fabric){
      float edgeDistance=.5-abs(uv.x-.5);
      float fold=min(edgeDistance,uv.y*.86);
      float aa=min(.012,fwidth(fold)*.65);
      float hem=1.-smoothstep(.017-aa,.026+aa,fold);
      float row=1.-smoothstep(.001-aa,.005+aa,abs(fold-.036));
      float stitch=fract((uv.y*.86<edgeDistance?uv.x:uv.y)*68.);
      row*=smoothstep(.21,.26,stitch)*(1.-smoothstep(.67,.78,stitch));
      row*=1.-smoothstep(.004,.011,aa);
      base*=1.-.21*hem+.073*cos(fold*121.)*exp(-fold*18.);
      base=mix(base,vec3(.89,.74,.53),row*.78);
    }
    return lightColor*(.078*edge+.023);
  }
  if(role==17.){
    vec2 p=uv*vec2(15.,10.);
    vec2 cell=abs(fract(p)-.5);
    vec2 aa=fwidth(p);
    vec2 seam=smoothstep(vec2(.455)-aa*.42,vec2(.495)+aa*.46,cell);
    float j=max(seam.x,seam.y);
    base=mix(base*(.976+.07*limeFleck(floor(p))),vec3(.886,.824,.746),j);
    return lightColor*(1.-j)*(.072*edge+.415*glossy);
  }
  if(role>=19.){
    vec2 grain=q.xz*vec2(role==22.?2.45:role==21.?1.12:.82,1.14);
    base*=counterMaple(vec3(grain.x,0.,grain.y),1.,.28);
    float ao=n.y>.45?marketContact(q.xz,role,model.y,model.z):1.;
    base*=ao;
    return lightColor*(.042*edge+.37*glossy)*ao;
  }
  float cover=model.y;
  vec2 sleeve=q.xy;
  vec2 p=sleeve-vec2(.13-.245*cover,.055*cover);
  float disc=length(p);
  float band=abs(sleeve.y-.17*sin(5.*sleeve.x+cover));
  float jewel=1.-smoothstep(.215,.227,disc);
  vec3 art=mix(vec3(.975,.768,.51),vec3(.267,.524,.523),step(.5,cover));
  base=mix(base,art,jewel);
  base=mix(base,vec3(.982,.845,.643),.89*(1.-smoothstep(.023,.03,band)));
  return lightColor*(.053*edge+.41*glossy);
}
`
