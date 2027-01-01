// Water-to-air critical angle and underwater sun share n(water)=1.333.
// Only the diving view needs the beam integral or the suspended particles.
export const lagoonLight = `
vec3 refractedSun(){
  vec2 horizontal=sun.xz*.75019;
  return vec3(horizontal.x,sqrt(max(.001,1.-dot(horizontal,horizontal))),horizontal.y);
}
vec2 waveTilt(vec2 x){
  vec3 k=vec3(dot(x,vec2(1.57,.813)),dot(x,vec2(-2.17,2.66)),dot(x,vec2(4.16,4.91)));
  vec3 wave=k+vec3(1.63,-1.21,1.91)*time+.39*cos(k.zxy*.38+time*.81);
  vec3 w=cos(wave);
  return vec2(w.x-.46*w.y+.45*w.z,.63*w.x+.74*w.y+.23*w.z)*(.039+rain*.033);
}
vec3 deepTint(float v,float depth){
  float up=smoothstep(-.5,.8,v);
  vec3 shelf=mix(vec3(.028,.224,.367),vec3(.047,.532,.674),up);
  shelf*=mix(.63,1.06,exp(-.21*depth));
  // The sky still lights the upper water under cloud. Looking down into
  // a channel must stay darker than looking out through the shallows.
  vec3 night=mix(vec3(.012,.064,.115),vec3(.078,.292,.406),smoothstep(-.56,.46,v));
  night*=mix(.67,1.,exp(-depth*.21));
  vec3 background=mix(night,vec3(.018,.091,.159),day);
  return mix(background,shelf,day*(1.-rain*.42))+
    dusk*vec3(.094,.092,.054)*(.26+.58*up);
}
float lace(vec2 p){
  vec3 k=vec3(dot(p,vec2(4.62,2.42)),dot(p,vec2(-4.73,6.196)),dot(p,vec2(7.321,-8.82)));
  vec3 moving=k+vec3(1.023,-.834,1.119)*time;
  vec3 v=sin(moving+1.06*sin(moving.zxy*.787+moving.yzx*.253));
  float line=abs(dot(v,v.yzx)+.426);
  return exp(-33.*line*line);
}
float shafts(vec3 p,vec3 light){
  float h=max(0.,-.87-p.y);
  vec2 q=p.xz+light.xz*h/light.y;
  vec2 u=vec2(dot(q,vec2(2.18,-.819)),dot(q,vec2(1.811,1.547)));
  float s=sin(u.x+.61*sin(u.y+time*.417)+.49*time)+.61*cos(u.y-time*.53);
  return smoothstep(.24,1.2,s)*(.562+.438*sin(u.x*3.7+u.y+time*.794));
}
// Each layer owns its phase. Crossing the nearest plane must not re-seed
// the five layers behind it. At 0.8 spacing the seventh is outside the fade.
float motes(vec3 c,vec3 r,float reach,vec2 salt,float footprint){
  float dir=sign(r.z);
  float first=floor(c.z*1.25)+step(0.,r.z);
  float specks=0.;
  for(int i=0;i<6;i++){
    float layer=first+float(i)*dir;
    float plane=layer*.8;
    float d=(plane-c.z)/r.z;
    if(d>=min(reach,4.3))break;
    if(d<=.16)continue;
    vec2 uv=(c.xy+r.xy*d)*4.+vec2(.063,-.208)*time+.13*sin(.33*time+plane);
    vec2 id=floor(uv)+vec2(17.,29.)*layer+salt;
    vec2 ofs=vec2(hash(id),hash(id+11.13))-.5;
    vec2 a=fract(uv)-.5-.77*ofs;
    // Broaden subpixel grains without increasing their integrated light.
    float size=.006+d*.0035;
    float cone=1.64*d*footprint/abs(r.z);
    float variance=size*size+cone*cone;
    float bright=exp(-dot(a,a)/variance)*size*size/variance;
    specks+=bright*smoothstep(.16,.7,d)*(1.-smoothstep(2.3,4.3,d))*
      smoothstep(d,d+.16,reach)*smoothstep(.32,.95,hash(id+.759));
  }
  return specks;
}
float flake(vec3 cam,vec3 ray,float len){
  float footprint=max(length(dFdx(ray)),length(dFdy(ray)));
  // Blend at diagonals. No unit vector has all three components below .42.
  vec3 w=smoothstep(vec3(.42),vec3(.82),abs(ray));
  w/=max(.0001,w.x+w.y+w.z);
  float dots=0.;
  if(w.x>0.)dots+=w.x*motes(cam.yzx,ray.yzx,len,vec2(37.,97.),footprint);
  if(w.y>0.)dots+=w.y*motes(cam.zxy,ray.zxy,len,vec2(101.,61.),footprint);
  if(w.z>0.)dots+=w.z*motes(cam,ray,len,vec2(11.,53.),footprint);
  return dots;
}
vec3 waterPath(vec3 colour,vec3 v,float distanceInWater){
  float y=max(0.,-.87-cameraPosition.y);
  float d=min(56.,distanceInWater);
  vec3 raySun=refractedSun();
  float forward=pow(max(0.,dot(v,raySun)),5.);
  float beamDistance=min(13.,d);
  vec3 travel=v*beamDistance;
  float beam=.26*shafts(cameraPosition+.168*travel,raySun)+
    .31*shafts(cameraPosition+.37*travel,raySun)+
    .25*shafts(cameraPosition+.617*travel,raySun)+
    .18*shafts(cameraPosition+.853*travel,raySun);
  vec3 depthColour=deepTint(v.y,y);
  vec3 transmission=exp(-vec3(.108,.076,.061)*d*(.612+.388*smoothstep(3.,18.,d))*(1.+.274*rain));
  vec3 c=mix(depthColour,colour,transmission);
  float light=day*(1.-.792*rain);
  c+=vec3(.368,.772,.771)*beam*light*(.148+.264*forward)*(1.-exp(-.311*d));
  c+=vec3(.534,.75,.717)*(.31+.69*light)*flake(cameraPosition,v,d);
  return c;
}
`

export const lagoonSky = `
vec3 lowerSky(vec3 v){
  float depth=max(.04,-.87-cameraPosition.y);
  float fade=smoothstep(.048,.27,v.y);
  float len=mix(56.,depth/max(.048,v.y),fade);
  vec2 hit=cameraPosition.xz+v.xz*len;
  vec2 perturb=waveTilt(hit);
  vec3 normal=normalize(vec3(-perturb.x,1.,-perturb.y));
  float mu=clamp(dot(normal,v),0.,1.);
  // The critical boundary on a flat patch is acos(.6613), about 48.6°.
  float sin2=1.776889*max(0.,1.-mu*mu);
  float a=max(.002,min(.067,fwidth(sin2)));
  float window=1.-smoothstep(1.-a,1.+a,sin2);
  float z=sqrt(max(0.,1.-sin2));
  vec3 air=normalize(1.333*(v-mu*normal)+z*normal);
  vec3 sky=skyColor(air);
  float cloud=noise(hit*.013+time*.0008);
  sky=mix(sky,haze,.12*cloud+.31*rain);
  sky+=vec3(1.,.968,.861)*pow(max(0.,dot(air,sun)),42.)*day*(1.-rain)*.62;
  vec3 reflected=reflect(v,normal);
  float shelf=lace(hit+reflected.xz*1.62);
  float fresnel=.021+.979*pow(1.-z,5.);
  vec3 reef=deepTint(reflected.y,3.)+day*(1.-.49*rain)*vec3(.033,.111,.103)*(1.+shelf);
  reef+=vec3(.021,.083,.105)*(.34+.66*shelf)*(1.-day);
  vec3 surface=mix(reef,sky*vec3(.753,.981,1.08),window*(1.-fresnel));
  return waterPath(mix(vec3(.019,.178,.249)*(.27+.73*day),surface,fade),v,len);
}
`

import { swimVertex, swimFilm } from './swimLight.ts'
export const lagoonVert=`
attribute vec3 tint;
attribute vec4 fx;
uniform float time;
varying vec3 P,N,C,Q;
varying vec2 U;
flat varying vec4 V;
${swimVertex}
void main(){
  mat3 m=mat3(instanceMatrix);
  vec3 size=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
  vec3 q=position;
  vec3 norm=normal;
  if(fx.x>=25.&&fx.x<=29.)poseSwimmer(q,norm,fx);
  vec3 p=(instanceMatrix*vec4(q,1.)).xyz;
  vec3 n=normalize(m*(norm/size));
  if(fx.x==19.||fx.x==18.||fx.x==17.){
    float u=max(0.,position.y);
    float scale=fx.x==19.?.101:fx.x==18.?.046:.019;
    float phase=fx.y+time*1.016+.59*p.x+.492*p.z;
    vec2 dir=vec2(sin(phase)+.324*cos(phase*2.79),.817*cos(phase*.863));
    p.xz+=scale*u*u*dir;
    n.y-=2.*u*scale*dot(dir,n.xz);
    n=normalize(n);
  }
  P=p;N=n;C=tint;Q=position;U=uv;V=fx;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`

// Style numbers below belong exclusively to the submerged pass. Above-water
// materials have an independent table, including those used by boats.
export const lagoonSurface=`
varying vec3 P,N,C,Q;
varying vec2 U;
flat varying vec4 V;
${swimFilm}
void main(){
  vec3 n=normalize(N);
  vec3 view=P-cameraPosition;
  float range=max(.0001,length(view));
  vec3 ray=view/range;
  float grazing=1.-clamp(dot(n,-ray),0.,1.);
  vec3 light=refractedSun();
  float h=max(.0,-.87-P.y);
  vec3 albedo=C;
  float amb=1.,gloss=.12,translucent=.0;
  float close=1.-smoothstep(4.6,17.,range);
  float detail=1.-smoothstep(.004,.021,max(length(dFdx(P)),length(dFdy(P))));
  float phase=V.y;
  float kind=V.x;
  if(kind==11.){
    // Crest, mineral specks, finer cross-grain and the cooler sand in cuts.
    vec2 st=P.xz;
    float dune=st.x*18.2+st.y*3.6+1.57*sin(st.y*1.376+.84*sin(st.x*1.167));
    float turn=sin(st.y*2.4+st.x*1.21);
    float ripples=sin(dune+.97*turn);
    float grains=noise(st*1.95)-.5;
    float shells=noise(st*.726);
    float deep=smoothstep(6.1,6.92,-P.y);
    albedo=mix(C*vec3(.914,.977,.915),vec3(.304,.497,.459),.68*deep);
    albedo*=.938+.122*noise(st*.067)+close*(.047*ripples+.258*grains*detail-.173*smoothstep(.81,.94,shells)*detail);
    n=normalize(n+vec3(cos(dune)*.086,.0,turn*.049)*close);
    gloss=.034;
  }else if(kind==12.){
    vec2 uv=(Q.xz+Q.y*vec2(.657,.312))*vec2(.714,1.24);
    float grit=noise(uv*.69+phase);
    float band=sin(Q.y*61.+sin(4.648*Q.z)+cos(4.2*Q.x)+phase+grit*.821);
    float film=noise(uv*.069+phase)+n.y*.252;
    albedo=mix(C,C*vec3(.59,.821,.434),smoothstep(.528,.837,film));
    albedo*=.858+.151*U.y+(.292*(grit-.5)+.061*band)*detail;
    amb=.716+.274*smoothstep(-.08,.302,Q.y);
    n=normalize(n+vec3(.097*grit,.113*band,-.083*grit)*detail);
    gloss=.061;
  }else if(kind>=13.&&kind<=18.){
    float top=max(.0,U.y);
    vec3 growth=mix(C*.637,C,clamp(top*1.395,0.,1.));
    vec3 tip=kind==13.?vec3(1.,.93,.78):kind==14.?vec3(1.,.784,.904):
             kind==18.?vec3(.916,1.,.784):vec3(1.,.838,.638);
    albedo=mix(growth,tip,pow(top,4.)*(kind==17.?.315:.726));
    amb=mix(.268,1.,smoothstep(-.683,.489,U.y));
    vec2 uv=vec2(Q.x+.437*Q.y,Q.z+.825*Q.y);
    vec2 pos=uv*39.6+phase+sin(uv.yx*27.39)*.277;
    float hole=length(fract(pos)-.5);
    float pores=(1.-smoothstep(.108,.181,hole))-.37*exp(-254.*(hole-.238)*(hole-.238));
    if(kind==16.){
      float thickness=min(.246,.062+.525*fwidth(U.x));
      float groove=1.-smoothstep(.326-thickness,.326+thickness,U.x);
      float rim=smoothstep(.437,.719,U.x);
      vec3 recess=albedo*vec3(.317,.418,.416);
      vec3 live=mix(albedo*.718,albedo*vec3(1.071,1.083,1.12),rim);
      float skeleton=noise(uv*.183+phase)*.186-.07;
      live*=1.+detail*(skeleton-.172*pores);
      albedo=mix(albedo*.793,mix(live,recess,groove),.189+.811*close);
      amb*=1.-groove*.282*close;
    }else{
      float grain=noise(uv*.746+phase)-.5;
      albedo*=1.+detail*(.154*grain-.292*pores);
    }
    if(kind==14.)albedo*=.517+.483*smoothstep(-.1,.362,U.y);
    if(kind==18.||kind==17.)translucent=.347;
    gloss=.186;
  }else if(kind==19.){
    float spiral=.5+.5*sin(Q.y*7.61+phase+Q.x*37.);
    albedo=C*(.697+.426*U.y+.137*spiral+.061*detail*noise(Q.xy));
    amb=.66+.34*U.y;
    translucent=.416;
  }else if(kind==20.||kind==21.){
    float theta=atan(Q.z/max(.375,.804*(1.+.32*Q.x)),Q.x+1.13);
    float spots=length(fract(Q.xz*19.531)-.5);
    float edge=1.-smoothstep(.051,.319,spots);
    if(kind==20.)albedo=mix(albedo,vec3(1.,.853,.368),edge*.72*detail);
    else{
      float bands=length(vec2(Q.x+.421,Q.z*1.193));
      float scallop=cos(theta*35.);
      float shell=.78+.14*scallop+.064*cos(31.*bands+.318*scallop);
      float mineral=.5+.5*sin(theta*11.+phase+2.12*bands);
      vec3 earth=mix(vec3(.746,.382,.195),vec3(.903,.701,.516),mineral);
      albedo=mix(earth,C,.29+.131*scallop)*shell;
      albedo*=1.+.121*(noise(Q.xz*1.69)-.5)*detail;
    }
    gloss=.197;
  }
  if(kind>=25.&&kind<=29.)coat(albedo,gloss,translucent,n,ray,detail);
  float nl=dot(n,light);
  vec2 contact=vec2(1.);
  if(contactParams.w!=0.)contact=localVisibility(P,n,light,1.);
  float daylight=day*(1.-.81*rain);
  vec2 stamp=P.xz+light.xz*h/light.y;
  float caustic=lace(stamp+waveTilt(stamp)*2.16)*(.17+.83*close);
  float sky=smoothstep(-1.,1.,n.y);
  float key=(max(0.,nl)+translucent*max(0.,-nl))*contact.x;
  float intensity=key*daylight*(.524+.337*caustic);
  vec3 diffuse=vec3(.449,.518,.608)+sky*vec3(.247,.204,.152);
  // Sky fill reaches the swimmers above the darker rock shelves. At
  // night the rim comes from the sky hemisphere, not the sun direction.
  float shallow=1.-smoothstep(1.1,6.8,h);
  vec3 nightFill=vec3(.61,.599,.684)+shallow*vec3(.22,.255,.214);
  diffuse*=mix(nightFill,vec3(1.),day);
  diffuse*=mix(vec3(1.),vec3(.86,.911,.985),rain);
  vec3 c=albedo*(amb*diffuse+vec3(1.,.948,.736)*intensity);
  c*=exp(-h*vec3(.037,.018,.006))*contact.y;
  float pearl=pow(max(dot(reflect(ray,n),light),.0),39.);
  c+=vec3(.779,.941,.978)*(.128*pow(grazing,3.)+gloss*pearl)*daylight*contact.x;
  c+=vec3(.105,.173,.207)*pow(grazing,3.)*(.36+.64*sky)*(1.-day)*contact.y;
  if(kind>=13.&&kind<=19.)c+=C*(.147+.15*(1.-day))*max(0.,U.y);
  // Near-field return from the warm sand reaches the shaded side of
  // swimmers. Preserve the contrast between orange flesh and pearl bands.
  if(kind<11.||kind>22.)c+=albedo*vec3(.237,.117,.059)*(.438+.562*close);
  else if(kind>=13.)c+=C*vec3(.138,.052,.017)*close;
  if(kind==22.){
    // A dark inverted image at the centre and a thin bright contact line
    // read as air even when this bubble is only four pixels across.
    vec3 v=reflect(ray,n);
    float rim=smoothstep(.341,.819,grazing);
    float sparkle=pow(max(dot(light,v),0.),18.);
    c=mix(deepTint(ray.y,h),C,.089+.76*rim);
    c+=vec3(.849,.941,.982)*(.26+.74*day)*(sparkle+.14*max(v.y,0.));
  }
  // Preserve the ribs on a pale shell and the light patterns in sand.
  // The shoulder is continuous in both value and slope at the knee.
  if((kind>=11.&&kind<=21.)||kind==28.||kind==29.){
    float high=max(c.r,max(c.g,c.b));
    if(high>.728)c*=(.728+.272*(1.-exp((.728-high)/.272)))/high;
  }
  gl_FragColor=vec4(waterPath(c,ray,range),1.);
}
`
