// Garment and shoe detail is attached to the part, never the screen.
// The shoe last uses ankle-space units, other pieces use normalized Kit space.
export const wear = { cotton:83, sole:84, upper:85, sock:86, jacket:87, twill:88, strap:89, webbing:90, canopy:91 } as const
export const wovenShader = `
float weave(vec2 uv){
 vec2 pitch=fwidth(uv);
 float valid=1.-smoothstep(.16,.48,max(pitch.x,pitch.y));
 vec2 p=uv*6.2831853;
 return valid*(cos(p.x+.699*sin(p.y))*.62+cos(p.y+.57*sin(p.x))*.38);
}
float binding(float u,float width){
 float a=max(.00012,fwidth(u));
 return (1.-smoothstep(width-a,width+a,abs(u)))*(1.-smoothstep(width,5.*width,a));
}
vec3 garmentFinish(inout vec3 base,vec3 q,vec2 uv,vec3 n,vec3 eye,vec3 sun,float style,float day,float lit){
 float rim=1.-max(0.,dot(eye,n));
 float light=clamp(.24+.53*day+.23*lit,0.,1.);
 vec3 key=normalize(sun*.665+vec3(.25,.718,.14));
 float shine=max(0.,dot(normalize(eye+key),n));
 if(style==91.){
   // Local coordinates run between adjacent ribs and out to the hem.
   // Keep the water fixed to the canopy as the walker turns.
   float side=min(uv.x,1.-uv.x)*uv.y;
   float tape=binding(side,.011), edge=binding(1.-uv.y,.017);
   float thread=binding(uv.y-.973,.0026);
   float tension=exp(-side*18.)*smoothstep(.12,.64,uv.y);
   base*=1.-.129*tape-.083*tension+.041*weave(uv*vec2(63.,142.));
   base=mix(base,vec3(.987,.874,.68),.84*edge+.47*thread);
   vec2 grid=q.xz*24.;
   float visible=1.-smoothstep(.084,.46,length(fwidth(grid)));
   vec2 cell=floor(grid);
   vec3 seed=fract(cell.xyx*vec3(.3791,.5371,.7763));
   seed+=dot(seed,seed.yzx+13.947);
   vec3 rnd=fract((seed.xxy+seed.yzz)*seed.zyx);
   vec2 drop=(fract(grid)-.166-.668*rnd.xy)/(.47+.89*rnd.z*rnd.z);
   float bead=(1.-smoothstep(.038,.106,length(drop)))*step(.606,rnd.z)*visible;
   bead*=smoothstep(.05,.34,n.y)*(1.-edge);
   base*=1.-.17*bead;
   float spark=bead*smoothstep(-.06,.066,drop.y-drop.x);
   return light*vec3(.869,.944,1.)*(.076*pow(shine,17.)+.079*rim*rim+.48*spark);
 }
 if(style==90.){
   float seam=binding(abs(uv.x-.5)-.333,.035);
   float pitch=fwidth(uv.y);
   float stitch=seam*smoothstep(-.52,.1,cos(uv.y*207.))*(1.-smoothstep(.003,.017,pitch));
   base*=1.-.19*seam+.064*weave(uv*vec2(11.,145.));
   base=mix(base,vec3(.946,.774,.529),.47*stitch);
   return light*vec3(.037,.033,.027)*pow(shine,16.);
 }
 if(style==84.){
   float bead=binding(q.y+.064,.0011);
   float tread=weave(vec2(q.x*83.,q.z*29.));
   base*=.966-.16*bead+.028*tread;
   base*=.884+.116*smoothstep(-.078,-.071,q.y);
   return light*vec3(.031)*pow(shine,28.);
 }
 if(style==85.){
   float heel=1.-smoothstep(-.024,-.007,q.x);
   float tip=smoothstep(.074,.096,q.x);
   float panel=.008+.124*q.x-.016*exp(-pow(22.*abs(q.x-.039),2.));
   float arc=q.y+.039+panel;
   float border=binding(arc,.0017);
   float dots=binding(arc-.0036,.00073)*smoothstep(-.27,.14,cos(q.x*987.));
   float inside=smoothstep(.007,.014,q.y);
   base*=.97-.184*heel+.1*tip-.176*border-.17*inside;
   base+=vec3(.106,.098,.078)*dots;
   base*=1.+.064*weave(vec2((q.x+.43*q.z)*281.,(q.y+q.z*.37)*354.));
   return light*(vec3(.061,.056,.049)*pow(shine,24.)+.038*rim*rim);
 }
 float thread=0.,hem=0.;
 if(style==86.){
   thread=weave(vec2(291.*(q.x+q.z),181.*q.y));
   hem=.067*binding(q.x-.081,.0014);
 }else if(style==87.){
   thread=weave(vec2(86.*(q.x+q.z),96.*q.y));
   hem=.146*binding(q.y+.331,.007);
   float seams=binding(abs(q.x)-.134,.005)*smoothstep(.309,.477,abs(q.z));
   base*=1.-seams*.143;
 }else if(style==88.){
   thread=weave(vec2(69.*(q.x+q.z)+21.*q.y,47.*q.y));
   hem=.105*binding(abs(q.y)-.413,.015);
 }else if(style==89.){
   thread=weave(vec2(q.y*61.,(q.x+q.z)*43.));
   base*=1.+.035*thread;
   return light*vec3(.058,.046,.039)*pow(shine,16.);
 }else thread=weave(vec2((q.x+q.z)*47.,62.*q.y));
 base*=1.+thread*.055-hem;
 return light*(.078*base+vec3(.032,.029,.025))*rim*rim;
}
`
