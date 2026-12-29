// Minute divisions, coastlines and the stamped grille are in local
// coordinates. They follow the same tools in the street and the cutaway.
export const civicShader=`
float civicLine(float x,float thickness,float px){
  return 1.-smoothstep(thickness-.42*px,thickness+.53*px,abs(x));
}
vec3 civicFinish(inout vec3 c,vec3 n,vec3 q,vec3 eye,vec3 key,vec2 fx,float day){
 float part=fx.x;
 float hardness=43.;
 if(part<.5){
   // A turned ivory dial. The time comes from the two real moving hands.
   vec2 p=vec2(q.x,-q.z);
   float r=length(p),aa=max(.00015,fwidth(r));
   float a=atan(p.x,p.y+.000001)*9.549297;
   float division=civicLine(fract(a+.5)-.5,.061,clamp(fwidth(a),.001,.7));
   float minute=division*civicLine(r-.478,.011,aa);
   float s=civicLine(r-.458,.0027,aa)+civicLine(r-.057,.006,aa);
   c=mix(c,vec3(.604,.33,.089),clamp(s,0.,1.));
   c=mix(c,vec3(.103,.134,.163),minute);
   c*=.78+.22*smoothstep(.0,.046,.5-r);
 }else if(part<1.5){
   // A fictional maritime atlas with engraved latitude and longitude.
   vec3 u=normalize(q);
   float x=atan(u.x,u.z+.000001), y=asin(clamp(u.y,-1.,1.));
   vec2 grid=vec2(x,y)*3.819719;
   vec2 px=clamp(fwidth(grid),.0001,.5);
   vec2 st=fract(grid+.5)-.5;
   float meridian=civicLine(st.x,.014,px.x)*(1.-smoothstep(1.24,1.54,abs(y)));
   float parallel=civicLine(st.y,.014,px.y);
   vec3 h=u*vec3(6.36,6.06,7.629);
   float land=sin(h.x+h.z*.6+.4)*cos(h.y+.24)+.63*sin(h.y-h.z-.4);
   land+=.32*cos(2.86*h.x+h.y)*sin(1.83*h.z-h.y)+.15*cos(5.63*h.z-2.03*h.y);
   land+=.09*cos(9.47*h.x+7.86*h.y)*cos(7.34*h.z);
   float aa=max(.006,fwidth(land));
   c=mix(c,vec3(.171,.675,.734),smoothstep(-.41,.28,land));
   vec3 field=mix(vec3(.449,.666,.286),vec3(.886,.704,.326),smoothstep(.32,1.53,land));
   c=mix(c,field,smoothstep(.187-aa*.46,.187+aa*.46,land));
   c=mix(c,vec3(.973,.873,.587),.9*civicLine(land-.187,.063,aa));
   c=mix(c,vec3(.892,.934,.941),smoothstep(.888,.96,abs(u.y)-land*.047));
   c=mix(c,vec3(.756,.971,.952),.47*max(meridian,parallel));
   c=mix(c,vec3(.104,.238,.277),.74*civicLine(y,.013,px.y*.27));
   hardness=88.;
 }else if(part<2.5){
   float x=fract(q.y*3.);
   c*=.836+.164*smoothstep(.012,.154,x);
   c+=vec3(.087)*civicLine(x-.087,.016,max(.001,fwidth(q.y)*3.));
 }else if(part<3.5){
   vec2 p=q.xy*vec2(13.,7.);
   vec2 f=fract(p+.5)-.5;
   float h=civicLine(length(f),.289,min(.72,length(fwidth(p))));
   c*=1.-h*.84*(1.-smoothstep(.51,.97,length(fwidth(p))));
 }else if(part>=4.5){
   bool spine=part<5.5;
   vec2 px=clamp(fwidth(q.xy),.0001,.67);
   float cover=smoothstep(.414,.481,q.z);
   float row=fract(fx.y*.2312);
   float edge=civicLine(abs(q.y)-.391,.016,px.y);
   float width=civicLine(q.x,.253+.117*row,px.x);
   float bars=civicLine(q.y-.237,.013,px.y)+civicLine(q.y-.181,.019,px.y);
   float sticker=civicLine(q.y+.229,.083,px.y)*civicLine(q.x,.312,px.x);
   vec3 foil=spine?vec3(.923,.776,.421):vec3(.152,.389,.483);
   c=mix(c,foil,cover*clamp(edge*.764+bars*width,0.,1.));
   c=mix(c,vec3(.88,.83,.704),cover*sticker);
   c=mix(c,vec3(.263,.189,.107),sticker*cover*civicLine(q.y+.23,.014,px.y)*civicLine(q.x,.193,px.x));
   c*=.73+.27*smoothstep(-.501,-.352,q.y);
   hardness=23.;
 }else{
   float u=dot(q,vec3(16.,158.,-26.));
   c*=.97+.03*sin(u)*sin(2.26*u+q.x*131.)*(1.-smoothstep(.25,2.,fwidth(u)));
   hardness=12.;
 }
 float h=max(0.,dot(n,normalize(eye+key)));
 float f=pow(1.-clamp(dot(n,eye),0.,1.),4.);
 return vec3(.892,.939,1.)*(.42+.58*day)*(.117*f+.317*pow(h,hardness));
}
`
