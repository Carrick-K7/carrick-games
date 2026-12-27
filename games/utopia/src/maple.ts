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

// Continue the grain down the edges by the thickness/depth ratio (0.052/0.637).
// Blend front and back offsets across the end faces to avoid a central seam.
export const mapleShader = `
uniform sampler2D maple;
vec3 counterMaple(vec3 p, float normalY, float strength){
  float across=p.z+.5;
  if(abs(normalY)<.5) across+=clamp(p.z*2.54,-1.,1.)*(.5-p.y)*.08163;
  float grain=texture2D(maple,vec2(p.x*2.53+.44,across*1.25)).r-${board.average};
  return vec3(1.)+clamp(grain*strength,-.32,.22)*vec3(.76,1.,1.08);
}
`
