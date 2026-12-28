// GGX / Smith, using perceptual roughness. The key represents a finite
// source. Integrate its width into alpha² before evaluating the lobe. Kit
// tints are display values, so return the reflection separately from diffuse.
export const surfaceShader = `
vec3 finishLobe(vec3 n,vec3 v,vec3 l,float roughness,vec3 f0,float width){
  float nv=max(.025,dot(n,v)), nl=max(0.,dot(n,l));
  vec3 sum=v+l;
  vec3 h=sum*inversesqrt(max(.0001,dot(sum,sum)));
  float nh=clamp(dot(n,h),0.,1.), vh=clamp(dot(v,h),0.,1.);
  float alpha=roughness*roughness, a2=min(1.,alpha*alpha+width*width);
  float den=1.+(a2-1.)*nh*nh;
  float distribution=a2/(3.14159265*den*den);
  float visibility=.5/max(.001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
  vec3 fresnel=f0+(1.-f0)*pow(1.-vh,5.);
  return distribution*visibility*fresnel*nl;
}

// Derivatives give the actual tangent frame after nonuniform instance scale
// and rotation. Degenerate UVs (e.g. the end grain) keep the geometric normal.
vec3 fibreNormal(vec3 p,vec2 uv,vec3 n,vec2 slope){
  vec3 dx=dFdx(p),dy=dFdy(p);
  vec2 u=dFdx(uv),v=dFdy(uv);
  vec3 t=dx*v.y-dy*u.y, b=dy*u.x-dx*v.x;
  float norm=min(dot(t,t),dot(b,b));
  float direction=sign(u.x*v.y-u.y*v.x);
  if(norm<1.e-18||abs(direction)<.5)return n;
  t=normalize(t);
  b=normalize(b);
  return normalize(n+direction*(t*slope.x+b*slope.y));
}
`
