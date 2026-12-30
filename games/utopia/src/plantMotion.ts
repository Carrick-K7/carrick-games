// The sun's camera sees the very same branches and wind as the viewer.
export const plantMotion = `
void movePlant(inout vec4 p,vec4 fx,vec3 viewer){
   vec3 local=position;
   if(fx.y==0.&&fx.w==1.&&uv.x>0.){
     // Continuous radial contraction leaves real air between the sprays.
     float amount=1.-smoothstep(4.,23.,distance(viewer,instanceMatrix[3].xyz));
     vec3 inset=amount*uv.x*normal;
     local-=inset;
     p.xyz-=mat3(instanceMatrix)*inset;
   }
   float bend=local.y+.55;
   float gust=sin(time*.714+dot(p.xz,vec2(.292,-.246)));
   float flutter=0.;
   if(fx.y==1.){
     bend=max(0.,position.y)*(fx.w==2.?.36:.855);
     flutter=bend*.124*sin(5.17*time+p.x*2.9+p.z*1.17);
   }else if(fx.y>=6.){
     // Local branches move together while a rooted crown stays fixed.
     float strength=fx.y==6.?.772:fx.y==7.?.177:fx.y==8.?.896:.187;
     if(fx.y==7.)strength*=smoothstep(.051,.174,length(position.xz));
     bend=strength*max(0.,position.y)*(.702+.359*fx.z);
     flutter=.179*bend*sin(time*2.18+fx.w*1.371+instanceMatrix[3].x*.591);
   }else if(fx.y==5.){
     bend=.827*max(0.,position.y);
     flutter=.124*bend*sin(time*2.77+p.x*.815+p.z*.427);
   }else if(fx.y==3.)bend=.473*position.x*(1.+.416*sin(time*1.34+instanceMatrix[0].z));
   else if(fx.y==4.){
     bend=.447*max(0.,position.y);
     flutter=bend*.35*uv.y*sin(4.32*time+8.3*p.z+1.2*p.x);
   }else if(fx.w==1.||abs(fx.y)>.5){
     // All branches share one gust with the corresponding foliage.
     // Keep the trunk joint and the first vertex of each spray rigid.
     float reach=max(length(local.xz),max(0.,local.y)*.71);
     bend*=smoothstep(.069,.361,reach);
     if(fx.y==2.)flutter=bend*.113*smoothstep(.21,.975,uv.x)*sin(4.58*time+5.2*p.x+4.4*p.z);
   }
   float sway=.812+.074*gust;
   p.xz+=vec2(sin(time*1.55+p.z*.41+p.x*.17),cos(time+p.x*.24))*.062*(sway*bend+flutter);
}
`
