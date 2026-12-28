import { materialImage } from './materialImage.ts'
import { surfaceShader } from './surface.ts'
import * as T from 'three'
import board from './maple.json' with { type: 'json' }

export function mapleTexture() {
  const pixels = Uint8Array.from(atob(board.red), c => c.charCodeAt(0))
  const map = new T.DataTexture(pixels, board.size, board.size, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// Preserve the previous albedo while the non-colour surface map loads.
// Use the same first row and channel order as the offline EGL material.
export function mapleSurfaceTexture() {
  const texture = materialImage(new URL('./mapleSurface.png', import.meta.url),1024)
  texture.name = 'cafe.019.maple.R-Nx-Ny'
  texture.flipY = false
  texture.colorSpace = T.NoColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.anisotropy = 8
  texture.minFilter = T.LinearMipmapLinearFilter
  return texture
}

// Continue the grain down the edges by the thickness/depth ratio (0.052/0.637).
// Blend front and back offsets across the end faces to avoid a central seam.
export const mapleShader = `
${surfaceShader}
uniform sampler2D maple, mapleSurface;
vec2 mapleUV(vec3 p, float normalY){
  float across=p.z+.5;
  if(abs(normalY)<.5) across+=clamp(p.z*2.54,-1.,1.)*(.5-p.y)*.08163;
  return vec2(p.x*2.53+.44,across*1.25);
}
vec3 counterMaple(vec3 p,float normalY,float strength){
  float grain=texture2D(maple,mapleUV(p,normalY)).r-${board.average};
  return vec3(1.)+clamp(grain*strength,-.32,.22)*vec3(.76,1.,1.08);
}

// Only the lacquered 019 worktop has this finish. The same base wood also
// appears on smaller uncoated furniture, with its own orientation and scale.
vec3 mapleCoat(vec3 positionAtPoint,vec3 q,inout vec3 n,vec3 view,vec2 axis,float daylight,float powered){
  vec2 st=mapleUV(q,n.y);
  vec3 surface=texture2D(mapleSurface,st).rgb;
  if(surface.r<.01)return vec3(0.);
  float detail=1.-smoothstep(.009,.046,length(fwidth(st)));
  vec2 slope=(surface.gb*255.-128.)/1024.;
  n=fibreNormal(positionAtPoint,st,n,slope*detail*1.35);
  float r=mix(.436,surface.r,detail);
  // A broad cool window, warm light from the back counter
  // and the grazing Fresnel rim describe the clear coat without tinting the wood.
  // Turn the two broad lights with the lot. Keep the output normal in
  // world space for the rest of the shading and for moving shadows.
  mat2 localBasis=mat2(axis.x,-axis.y,axis.y,axis.x);
  vec3 localNormal=n;
  localNormal.xz=localBasis*n.xz;
  view.xz=localBasis*view.xz;
  vec3 clear=vec3(.039);
  float rim=pow(1.-clamp(dot(localNormal,view),0.,1.),4.);
  vec3 window=finishLobe(localNormal,view,normalize(vec3(-.68,.48,-.87)),r,clear,.29);
  vec3 shelf=finishLobe(localNormal,view,normalize(vec3(.12,.52,-1.)),r,clear,.20);
  vec3 film=(.126*rim+.016)*vec3(.88,.96,1.)+window*vec3(.714,.87,1.03);
  vec3 light=(.058*rim+1.58*shelf)*vec3(1.,.685,.37);
  vec3 gloss=.405*film*daylight+.47*light*powered*(1.-.75*daylight);
  return detail*gloss/(1.+gloss*7.);
}
vec3 mapleHighlight(vec3 color,float daylight){
  // Compress only the upper shoulder before the display-referred bloom pass.
  // Keep the red channel in the grain at sunset, even under the warm pendants.
  float knee=mix(.636,.744,daylight);
  vec3 extra=max(color-knee,0.);
  return min(color,vec3(knee))+extra/(1.+extra*6.8);
}
`
