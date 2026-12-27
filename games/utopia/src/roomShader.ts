// The same fixture coordinates feed the walkable world and its cutaway.
// The shader stays independent of the game classes for offline shader checks.
export const bulbLimit = 6
export const roomShader = `
uniform vec4 roomFrame, roomExtent, roomBulbs[${bulbLimit}];
vec3 roomLighting(vec3 pos,vec3 normalAtPoint,vec3 tint,float daylight,float powered){
 if(roomExtent.x<=0.||powered<.5)return vec3(0.);
 mat2 localBasis=mat2(roomFrame.z,roomFrame.w,-roomFrame.w,roomFrame.z);
 vec3 p=pos,n=normalAtPoint;
 p.xz=localBasis*(pos.xz-roomFrame.xy);
 n.xz=localBasis*n.xz;
 // Fade at the room envelope, particularly in open shops looking out on the street.
 vec2 edge=roomExtent.xy-abs(p.xz);
 float roomMask=smoothstep(-.14,-.005,min(edge.x,edge.y))*
                (1.-smoothstep(roomExtent.z,roomExtent.z+.13,p.y));
 if(roomMask<=0.)return vec3(0.);
 float intensity=0.;
 for(int i=0;i<${bulbLimit};i++){
   vec4 bulb=roomBulbs[i];
   if(bulb.w==0.)break;
   // In a dwelling the landing splits the two lighting volumes. The short
   // sliding wall separates the bedroom, leaving the doorway open.
   if(roomExtent.w<0.){
     if((bulb.y>2.04)!=(p.y>2.04))continue;
     if(p.y<=2.04&&(bulb.z>roomExtent.w)!=(p.z>roomExtent.w)){
       float crossing=(roomExtent.w-p.z)/(bulb.z-p.z);
       if(abs(mix(p.x,bulb.x,crossing))>.403)continue;
     }
   }
   vec3 toBulb=bulb.xyz-p;
   float d2=dot(toBulb,toBulb);
   float falloff=max(0.,1.-d2/(bulb.w*bulb.w));
   vec3 dir=toBulb*inversesqrt(d2+.002);
   // A pendant casts a downward cone, a fabric shade also lights the wall.
   float spread=bulb.w>0. ? .12+.88*smoothstep(.14,.94,dir.y) : .91;
   intensity+=falloff*falloff*spread*(.26+.74*max(dot(dir,n),0.));
 }
 // Diffuse light from adjacent shades overlaps at the wall. Compress the
 // bright end before bloom so the shade and the wall stay distinct.
 float fill=intensity/(1.+.59*intensity);
 vec3 warm=vec3(.289,.192,.104)+vec3(.774,.556,.315)*fill;
 return tint*warm*roomMask*(1.-.83*daylight);
}
`
