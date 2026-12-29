// One 8 m strip. Separate the scale of wheel wear (one lane) from
// mineral chips (a little under 2 m). Both fields repeat across the apron.
import {aggregate} from './sg-chip.js'
import {asphaltGrain} from './sg-asphalt.js'
import {surface,materials} from './render.js'

const W=1024,H=2048
export function exposedLane(){
 const grain=atob(asphaltGrain),chips=atob(aggregate)
 const lane=new Uint8Array(256*512)
 for(let i=0;i<lane.length;i++)lane[i]=52+5*(grain.charCodeAt(i>>1)>>(4*(i&1))&15)
 const worn=new Float32Array(lane.length),film=new Float32Array(lane.length)
 // Keep the old wheel paths. Low-pass only fine grain which
 // would otherwise appear twice when superimposed with the sharp chips.
 for(let y=0;y<512;y++)for(let x=0;x<256;x++){
  const k=x+y*256
  const m=chips.charCodeAt(512*512+k)
  let sum=0
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)
   sum+=lane[((y+j&511)<<8)+(x+i&255)]*(i?1:2)*(j?1:2)
  const rough=(m&15)/15,pocket=(m>>4)/15
  worn[k]=sum/16+(rough-.59)*10
  film[k]=.21+(pocket-.33)*.67+(1-rough)*.36
 }
 const dry=new Uint8ClampedArray(W*H*4),rain=new Uint8ClampedArray(dry.length)
 const interp=(src,k,l,m,n,t,f)=>(src[k]*(1-t)+src[l]*t)*(1-f)+(src[m]*(1-t)+src[n]*t)*f
 for(let y=0;y<H;y++){
  const v=(y+.5)/4-.5,u=Math.floor(v),y0=(u&511)*256,y1=(u+1&511)*256
  for(let x=0;x<W;x++){
   const a=(x+.5)/4-.5,b=Math.floor(a),p=b&255,r=b+1&255
   const l=interp(worn,y0+p,y0+r,y1+p,y1+r,a-b,v-u)
   const moisture=interp(film,y0+p,y0+r,y1+p,y1+r,a-b,v-u)
   // A second, differently oriented sample breaks the stamp pattern.
   // Integer lattice vectors keep both ends exactly periodic.
   const base=chips.charCodeAt(x%512+(y%512<<9))
   const shear=chips.charCodeAt((x+y&511)+((y-x&511)<<9))
   const chip=(base-121)*.158+(shear-121)*.081
   const tone=l+chip,index=(y*W+x)*4
   dry[index]=tone;dry[index+1]=dry[index]+4;dry[index+2]=dry[index]+8;dry[index+3]=255
   // Water fills pockets before it covers the raised aggregate. The
   // brightness is also the wet fallback in the software renderer.
   const cover=Math.max(0,Math.min(1,moisture-chip*.005))
   const diffuse=l*.575+chip*(.72-.39*cover)+cover*(3+9*cover)
   rain[index]=diffuse;rain[index+1]=diffuse+4+cover*3;rain[index+2]=diffuse+9+cover*5
   // This is an opaque road. Store wetness above both alpha-test limits.
   rain[index+3]=148+107*cover
  }
 }
 const texture=pixels=>surface(W,H,g=>{
  const im=g.createImageData(W,H)
  im.data.set(pixels)
  g.putImageData(im,0,0)
 },1,8)
 const road=texture(dry),wet=texture(rain)
 materials[road].mineral=materials[wet].mineral=true
 materials[road].wet=wet
 materials[wet].wetRoad=true
 return road
}

// Match the stationing across simple OSM way breaks. Never change points,
// shoulders or travel rights. Crossings and changes of paving start afresh.
export function laneOffsets(roads,joints,key){
 const links=new Map(),incoming=new Set(),phase=new Float64Array(roads.length),widths=new Map()
 const hard=new Set(['paving_stones','sett','cobblestone','concrete'])
 for(const [k,ids] of joints){
  if(ids.length!==2||ids[0]===ids[1])continue
  let a=roads[ids[0]],b=roads[ids[1]]
  if(!a[4]||a[4]!==b[4]||Math.abs(a[2]-b[2])>1)continue
  if(Math.abs(a[1]/a[2]-b[1]/b[2])>1.2)continue
  if(a[0]===7||b[0]===7||a.tunnel||b.tunnel||a.duplicateOf!=null||b.duplicateOf!=null)continue
  if(hard.has(a.sg?.[9])||hard.has(b.sg?.[9]))continue
  if(key(a,0)===k)[a,b]=[b,a]
  if(key(b,0)!==k||key(a,a[5].length-2)!==k)continue
  const p=a[5],q=b[5]
  const x=p.at(-2)-p.at(-4),z=p.at(-1)-p.at(-3),u=q[2]-q[0],v=q[3]-q[1]
  if(x*u+z*v<=.96*Math.hypot(x,z)*Math.hypot(u,v))continue
  links.set(a[8],b[8]);incoming.add(b[8])
 }
 // Closed circuits retain their native mapping.
 for(let id of links.keys())if(!incoming.has(id))while(links.has(id)){
  const next=links.get(id)
  phase[next]=(phase[id]+roads[id][7])%8
  const a=roads[id],b=roads[next]
  if(a[1]!==b[1]||a[2]!==b[2]){
   widths.set(next,{edge:a[1]*.05,lane:a[1]*.1/a[2],metres:Math.min(b[7],18)})
  }
  id=next
 }
 return {phase,widths}
}
