// Fixture, aperture and sun coordinates are common to perspective and
// cutaway renderers. No texture or camera-dependent lighting lookup.
export const bulbLimit = 6
export const roomShader = `
uniform vec4 roomFrame, roomExtent, roomWindow, roomSun, roomBulbs[${bulbLimit}];

// Retain colour and a readable rim on emissive parts before the
// display-referred bloom pass. Keep ink on signs neutral.
vec3 fixtureColor(vec3 c,vec3 tint,float type){
 float peak=max(c.r,max(c.g,c.b));
 float shoulder=max(0.,peak-.692);
 float value=min(peak,.692)+shoulder/(1.+3.68*shoulder);
 vec3 hue=c/max(.001,peak);
 if(type==10.)hue=mix(hue,sqrt(clamp(tint,0.,1.)),.174);
 return value*hue;
}

// Compress only highlights on surfaces inside the current unit. Keep
// RGB ratios, avoiding clipped white tabletops and the orange halo on skin.
vec3 roomFinish(vec3 c,float coverage,float knee){
 float peak=max(c.r,max(c.g,c.b));
 float excess=max(0.,peak-knee);
 float shoulder=knee+excess/(1.+excess/(.987-knee));
 return c*(1.-coverage*max(0.,peak-shoulder)/max(.001,peak));
}

// Cross the sliding divider only through the same opening as the residents.
// Edge width grows with distance from the wall for a soft penumbra.
float passage(vec3 p,vec3 source){
 if(roomExtent.w>=0.)return 1.;
 if((source.y>2.04)!=(p.y>2.04))return 0.;
 if(p.y>2.04||(source.z>roomExtent.w)==(p.z>roomExtent.w))return 1.;
 float t=(roomExtent.w-p.z)/(source.z-p.z);
 float x=abs(mix(p.x,source.x,t));
 float edge=.011+.08*abs(roomExtent.w-p.z);
 return 1.-smoothstep(.403-edge,.403+edge,x);
}

// A single front opening is divided by actual sash locations and the
// lower-floor door. Sun direction is always relative to the lot, never the eye.
float roomAperture(vec3 p,vec3 sun,float level){
 if(sun.z<.035)return 0.;
 float d=max(0.,roomExtent.y-p.z);
 vec3 h=p+sun*(d/sun.z);
 float pen=min(.172,.012+.028*d/max(.27,sun.z));
 float low=level+.555,high=level+1.652;
 float x=abs(h.x);
 float trim=min(roomExtent.x-.143-x,min(h.y-low,high-h.y));
 trim=min(trim,abs(x-.536*roomExtent.x)-.029);
 bool ground=level<.5&&roomWindow.z<.5;
 if(ground&&h.y<1.811)trim=min(trim,abs(h.x-roomWindow.y)-.357);
 return smoothstep(-pen,pen,trim)*passage(p,h);
}

vec3 roomLighting(vec3 pos,vec3 normalAtPoint,vec3 tint,float daylight,float powered,out float roomMask){
 roomMask=0.;
 if(roomExtent.x<=0.)return vec3(0.);
 mat2 localBasis=mat2(roomFrame.z,roomFrame.w,-roomFrame.w,roomFrame.z);
 vec3 p=pos,n=normalAtPoint;
 p.xz=localBasis*(pos.xz-roomFrame.xy);
 n.xz=localBasis*n.xz;
 vec2 edge=roomExtent.xy-abs(p.xz);
 roomMask=smoothstep(-.14,-.005,min(edge.x,edge.y))*
                (1.-smoothstep(roomExtent.z,roomExtent.z+.13,p.y));
 if(roomMask<=0.)return vec3(0.);
 bool home=roomWindow.x==1.;
 float level=home&&p.y>=2.04&&roomWindow.z<0.?1.84:0.;
 float height=p.y-level;
 float floorShade=exp(-max(0.,height-.231)*8.7);
 float wallShade=exp(-max(0.,min(edge.x,edge.y)-.091)*6.24);
 float verticalFace=1.-abs(n.y);
 // Lateral daylight bounces from the front opening, and a smaller amount
 // of warm light returns from the timber floor onto downward-facing surfaces.
 float depth=max(0.,roomExtent.y-p.z);
 float windowLight=exp(-.421*depth)*(.573+.427*dot(n,vec3(0.,.436,.9)));
 if(home){
   windowLight*=mix(.102,1.,passage(p,vec3(p.x*.58,level+1.17,roomExtent.y)));
   if(level<.5&&roomWindow.z<.5)windowLight*=.52+.48*smoothstep(.22,.95,abs(p.x-roomWindow.y));
 }
 float skyLight=windowLight*(.22+.78*daylight);
 vec3 reflected=vec3(.152,.211,.259)*skyLight;
 reflected+=vec3(.106,.072,.033)*skyLight*(1.-n.y);
 if(home&&roomSun.w>.001){
   float beam=roomAperture(p,roomSun.xyz,level)*roomSun.w;
   float facing=max(dot(n,roomSun.xyz),0.);
   vec3 hue=mix(vec3(.53,.222,.079),vec3(.324,.283,.195),smoothstep(.21,.83,roomSun.y));
   reflected+=hue*beam*(.13+.87*facing);
 }
 float intensity=0., bounce=0.;
 if(powered>.5){
   for(int i=0;i<${bulbLimit};i++){
     vec4 bulb=roomBulbs[i];
     if(bulb.w==0.)break;
     float visible=passage(p,bulb.xyz);
     if(visible<.001)continue;
     vec3 toBulb=bulb.xyz-p;
     float d2=dot(toBulb,toBulb);
     float falloff=max(0.,1.-d2/(bulb.w*bulb.w));
     vec3 dir=toBulb*inversesqrt(d2+.002);
     float spread=bulb.w>0. ? .067+.933*smoothstep(.20,.938,dir.y) : .92;
     float direct=max(0.,(dot(dir,n)+.13)/1.13);
     intensity+=visible*falloff*falloff*spread*(.197+.803*direct);
     bounce+=visible*falloff*(.49+.51*max(-n.y,0.));
   }
 }
 float fill=intensity/(1.+.67*intensity);
 float indirect=bounce/(1.+.479*bounce);
 vec3 ambient=vec3(.203,.155,.101)*powered;
 ambient+=vec3(.142,.092,.047)*indirect;
 vec3 lamp=(ambient+vec3(.865,.671,.414)*fill)*(1.-.84*daylight);
 float occlusion=.138*wallShade*(1.-.67*verticalFace)+.177*floorShade*verticalFace;
 if(home)occlusion+=.075*exp(-max(0.,1.959-height)*5.)*verticalFace;
 vec3 pool=(reflected+lamp)*(1.-occlusion);
 return tint*roomMask*(pool-occlusion*(.325+.351*daylight));
}
`
