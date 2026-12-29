import {fallState} from './fallen.js?v=2.22.32'
import {deckAt} from './layout.js?v=2.22.32'
import {bind,characterPose,hanging} from './motion.js?v=2.22.32'
import {mannequin} from './skin.js?v=2.22.32'
export {characterPose}
import * as T from './vendor/three.core.js';
import {texImage,texture} from './geo.js?v=2.22.32';
import {carryFor} from './carry.js?v=2.22.32'
import {kits,clamp,trace} from './world.js?v=2.22.32';
const linearColor=Float32Array.from({length:256},(_,i)=>(i/127)**2.14)
// Undo tools/packing.mjs' byte planes before passing the original interleaved
// rows to the shared decoder. Original archives take no extra copy.
export function restoreGeometry(raw){
 const src=new Uint8Array(raw)
 if(!(src[3]&128))return raw
 const colourDelta=src[3]&0x40,zigzag=src[3]&0x20,predicted=src[3]&0x10
 if(predicted&&(!colourDelta||!zigzag))throw Error('Invalid mesh flags')
 const size=new DataView(raw).getUint32(0,true)&0x0fffffff
 const rows=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,4,size)))
 const header=4+size
 let end=header,blocks=0
 const spans=rows.map(([,,,vertices,indices,chunks])=>{
  const start=end,faces=start+vertices*16,bounds=faces+indices*4
  end=bounds+chunks*4
  if(![vertices,indices,chunks].every(n=>Number.isSafeInteger(n)&&n>=0)||chunks%8)throw Error('Invalid mesh span')
  if(predicted)blocks+=chunks/8
  if(end-blocks*12>src.length)throw Error('Invalid mesh span')
  return [start,faces,bounds,end]
 })
 if(end-blocks*12!==src.length)throw Error('Incomplete mesh archive')
 const dst=new Uint8Array(end)
 dst.set(src.subarray(0,header))
 dst[3]&=0x0f
 let offset=header
 for(const [column,stride] of [[0,16],[1,4]]){
  for(let b=0;b<stride;b++){
   let value=0
   const absolute=zigzag&&(stride===4||b<6||(predicted&&b===8)||b>=12)
   for(const span of spans){
    for(let i=span[column]+b;i<span[column+1];i+=stride){
     value=absolute?src[offset++]:(value+src[offset++])&255
     dst[i]=value
    }
   }
  }
 }
 if(zigzag){
  const view=new DataView(dst.buffer)
  for(const component of [0,2,4,12,14]){
   let previous=0
   for(const [start,faces] of spans)for(let i=start+component;i<faces;i+=16){
    const code=view.getUint16(i,true)
    previous=(previous+((code>>>1)^-(code&1)))&65535
    view.setUint16(i,previous,true)
   }
  }
  let previous=0
  for(const [,faces,bounds] of spans)for(let i=faces;i<bounds;i+=4){
   const code=view.getUint32(i,true)
   previous=(previous+((code>>>1)^-(code&1)))>>>0
   view.setUint32(i,previous,true)
  }
 }
 // The earlier byte-plane format stored absolute RGB channels.
 if(colourDelta)for(const [start,faces] of spans){
  for(let i=start+9;i<faces;i+=16){
   if(predicted){
    const x=dst[i-3]<<24>>24,y=dst[i-2]<<24>>24,code=dst[i-1]
    const q=Math.round(Math.sqrt(Math.max(0,127*127-x*x-y*y)))
    const mag=((code>>>1)+q)&127
    dst[i-1]=code&1?~mag:mag
   }
   dst[i]+=dst[i+1]
   dst[i+2]+=dst[i+1]
  }
 }
 if(predicted){
  const view=new DataView(dst.buffer)
  let block=0
  for(const [start,faces,bounds,stop] of spans){
   let v=0,f=0
   for(let i=bounds;i<stop;i+=32,block++){
    const j=offset+block
    for(let b=0;b<16;b++)dst[i+b]=src[j+b*blocks]
    const count=src[j+16*blocks]|(src[j+17*blocks]<<8)
    const n=src[j+18*blocks]|(src[j+19*blocks]<<8)
    if(!count||!n)throw Error('Empty mesh chunk')
    view.setFloat32(i+16,v,true);view.setFloat32(i+20,count,true)
    view.setFloat32(i+24,f,true);view.setFloat32(i+28,n,true)
    v+=count;f+=n
   }
   if(bounds<stop&&(v*16!==faces-start||f*4!==bounds-faces))throw Error('Invalid mesh chunks')
  }
 }else for(const [,,start,stop] of spans){
  dst.set(src.subarray(offset,offset+stop-start),start)
  offset+=stop-start
 }
 return dst.buffer
}
// The bake keeps each original material in whole software culling chunks.
// Expand the optional run lengths once. No extra batches or texture slots.
function finishBands(g,count,runs){
 const spans=g.userData.chunks
 if(!Array.isArray(runs)||!runs.length||runs.length%2||spans.length%8)throw Error('Invalid surface runs')
 const values=new Uint8Array(count*3)
 let k=0,start=0
 for(let j=0;j<runs.length;j+=2){
  const chunks=runs[j],tag=runs[j+1]
  k+=chunks*8
  if(!Number.isSafeInteger(chunks)||chunks<1||k>spans.length||
     !Number.isInteger(tag)||tag<0||tag>0xffffff)throw Error('Invalid surface span')
  const end=spans[k-4]+spans[k-3],a=tag>>>16,b=tag>>8&255,c=tag&255
  if(!Number.isInteger(end)||end<=start||end>count||a>b||b>c||(!b&&c))throw Error('Invalid finish band')
  for(let i=start*3;i<end*3;i+=3){values[i]=a;values[i+1]=b;values[i+2]=c}
  start=end
 }
 if(k!==spans.length||start!==count)throw Error('Incomplete finish bands')
 g.setAttribute('finishBand',new T.BufferAttribute(values,3,true))
}
// Charts are split at the seams by the offline sculptor. Derive the two
// coordinates from quantized positions, with the same tie break as Sculpt.
// Division by 8192 is exact, so the dominant axis survives decoding.
export function boxUV(pos,indices,density,uv){
 if(!Number.isInteger(density)||density<=0||density>512||density%2)throw Error('Invalid chart scale')
 for(let t=0;t<indices.length;t+=3){
  const a=indices[t]*3,b=indices[t+1]*3,c=indices[t+2]*3
  const u=pos[b]-pos[a],v=pos[b+1]-pos[a+1],w=pos[b+2]-pos[a+2]
  const r=pos[c]-pos[a],s=pos[c+1]-pos[a+1],l=pos[c+2]-pos[a+2]
  const x=Math.abs(v*l-w*s),y=Math.abs(w*r-u*l),z=Math.abs(u*s-v*r)
  const axis=x>y&&x>z?0:y>z?1:2
  for(let k=t;k<t+3;k++){
   const i=indices[k]
   uv[i*2]=pos[i*3+(axis+1)%3]*density
   uv[i*2+1]=pos[i*3+(axis+2)%3]*density
  }
 }
}
// Separate a seam only when two faces sharing the very same packed vertex
// need different projections. Choose the plane on the final position grid,
// never from a smoothed normal. Every retained face has stretch <= sqrt(3).
// Keep longitudinal lines along +Z on both a side wall and the top surface.
export function axialCharts(view,base,count,index,chunks){
 if(index.length%3||chunks.length%8)throw Error('Invalid chart spans')
 const planes=new Uint8Array(index.length/3),bits=new Uint8Array(count)
 for(let j=0;j<index.length;j+=3){
  const a=index[j],b=index[j+1],c=index[j+2]
  if(a>=count||b>=count||c>=count)throw Error('Invalid chart vertex')
  const i=base+a*16,k=base+b*16,t=base+c*16
  const x=view.getInt16(i,true),y=view.getInt16(i+2,true),z=view.getInt16(i+4,true)
  const u=view.getInt16(k,true)-x,v=view.getInt16(k+2,true)-y,w=view.getInt16(k+4,true)-z
  const r=view.getInt16(t,true)-x,s=view.getInt16(t+2,true)-y,l=view.getInt16(t+4,true)-z
  const nx=Math.abs(v*l-w*s),ny=Math.abs(w*r-u*l),nz=Math.abs(u*s-v*r)
  if(!nx&&!ny&&!nz)throw Error('Empty chart face')
  const axis=nx>ny&&nx>nz?0:ny>nz?1:2
  const bit=1<<axis
  planes[j/3]=axis
  bits[a]|=bit;bits[b]|=bit;bits[c]|=bit
 }
 const codes=new Uint32Array(count*3),remap=new Uint32Array(count*3)
 let old=0,n=0,cursor=0
 for(let k=0;k<chunks.length;k+=8){
  const first=chunks[k+4],end=first+chunks[k+5],last=cursor+chunks[k+7],start=n
  if(first!==old||cursor!==chunks[k+6]||end>count||last>index.length||
     !Number.isInteger(end)||end<=old||last<=cursor||last%3)throw Error('Invalid chart chunk')
  for(let i=old;i<end;i++){
   const mask=bits[i]
   if(!mask)throw Error('Orphan chart vertex')
   for(let axis=0;axis<3;axis++)if(mask&(1<<axis)){
    codes[n]=i*4+axis
    remap[i*3+axis]=n++
   }
  }
  chunks[k+4]=start;chunks[k+5]=n-start
  for(let i=cursor;i<last;i++){
   const v=index[i]
   if(v<first||v>=end)throw Error('Chart crosses chunk')
   index[i]=remap[v*3+planes[Math.floor(i/3)]]
  }
  old=end;cursor=last
 }
 if(old!==count||cursor!==index.length)throw Error('Incomplete chart chunks')
 return codes.subarray(0,n)
}
function chartScale(name,material){
 if(name.startsWith('gear'))return 5
 if(material==='uniform')return 4
 // Flight positions use a quarter-scale grid in the archive.
 return (name.startsWith('kestrel')?4:1)*(material==='rubber'?3:2)
}
export function unpack(raw){
 raw=restoreGeometry(raw)
 const view=new DataView(raw);
 const size=view.getUint32(0,true);
 let offset=4+size;
 const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,4,size))),out={};
 for(const [name,part,material,count,n,cl,runs,density] of meta){
  const tile=/^(AK|MN)_/.test(material)?16384:4096
  const projected=!density&&tile===4096&&/^(gear|addon_).*_1$/.test(name)
  const base=offset
  offset+=count*16
  let index=new Uint32Array(raw,offset,n);offset+=n*4
  let chunks=new Float32Array(raw,offset,cl);offset+=cl*4
  const overlay=density==='overlay',axial=density==='axial'||overlay
  const scorch=axial&&material==='painted'&&(part==='hulk'||part==='twisted')&&name.startsWith('salvage')
  let codes
  if(axial){
   index=index.slice();chunks=chunks.slice()
   codes=axialCharts(view,base,count,index,chunks)
  }
  const total=axial?codes.length:count,g=new T.BufferGeometry()
  const pos=new Float32Array(total*3),uv=new Float32Array(total*2),norm=new Float32Array(total*3),color=new Float32Array(total*3)
  const detail=overlay||scorch?new Float32Array(total*2):uv
  const scale=axial?chartScale(name,material):0
  // Ease out the grain along the stock. Even on a three-way bevel the
  // projection stays within sqrt(3) * 8/7 of the transverse density.
  const along=material==='walnut'?scale*7/8:scale
  // Studio guns with generated planar charts use a spare byte for
  // sixteen wear levels. Old archives have zero in this slot.
  const brushed=density==='axial'&&/^gear\d+_2$/.test(name)
  let wear
  for(let i=0;i<total;i++){
   const at=base+16*(axial?codes[i]>>>2:i)
   for(let j=0;j<3;j++){
    pos[i*3+j]=view.getInt16(at+j*2,true)/8192
    norm[i*3+j]=view.getInt8(at+6+j)/127
    color[i*3+j]=linearColor[view.getUint8(at+9+j)]
   }
   if(brushed){
    const exposed=view.getUint8(at+12)
    if(exposed>15)throw Error('Invalid studio wear channel')
    if(exposed)(wear??=new Uint8Array(total))[i]=17*exposed
   }
   if(axial){
    const axis=codes[i]&3
    detail[i*2]=pos[3*i+(axis===2?0:2)]*along
    detail[i*2+1]=(axis===1?-pos[3*i]:pos[3*i+1])*scale
   }
   if(scorch){
    // The smoke and oxidised enamel use the same projection planes as
    // the relief. Derive UV0 in metres before crumpling a particular van.
    const axis=codes[i]&3
    uv[i*2]=.5+pos[i*3+(axis===2?0:2)]/5.4
    uv[i*2+1]=axis===1?.5+pos[i*3]/2.54:pos[i*3+1]/2.54
   }else if(projected){
    const x=pos[i*3],y=pos[i*3+1],z=pos[i*3+2],wood=material==='walnut'
    uv[i*2]=(z+.14*x)*(wood?1.85:3)
    uv[i*2+1]=(y+.4*x)*(wood?4:5)
   }else if(!axial||overlay)for(let j=0;j<2;j++)uv[i*2+j]=view.getInt16(at+12+j*2,true)/tile
  }
  for(const [key,data,stride] of [['position',pos,3],['normal',norm,3],['color',color,3],['uv',uv,2]])g.setAttribute(key,new T.BufferAttribute(data,stride))
  if(overlay||scorch)g.setAttribute('uv1',new T.BufferAttribute(detail,2))
  g.setIndex(new T.BufferAttribute(index,1))
  g.userData.chunks=chunks;g.userData.forge=true
  if(wear)g.setAttribute('wear',new T.BufferAttribute(wear,1,true))
  if(runs!=null)finishBands(g,total,runs)
  if(density!==undefined&&!axial)boxUV(pos,index,density,uv)
  if(name.startsWith('kestrel')){
   for(let i=0;i<pos.length;i++)pos[i]*=4;
   for(let i=0;i<cl;i+=8)for(let j=0;j<4;j++)g.userData.chunks[i+j]*=4
  }
  (out[name]??=[]).push({part,material,g})
 }
 if(offset!==raw.byteLength)throw Error('Incomplete mesh archive');
 return out
}
export async function decodeModels(buffer){
 if(new Uint8Array(buffer)[0]===31)buffer=await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 return unpack(buffer)
}
// The existing sky probe supplies both the sharp coating and a much
// softer secondary reflection. Normal.xy follows the curvature of the
// baked cap. No additional maps or passes on the sight picture.
function lensFilm(mat){
 mat.customProgramCacheKey=()=>'port-lens-film-2'
 mat.onBeforeCompile=shader=>{
  const channel='varying vec2 lensRadius;\n'
  shader.vertexShader=channel+shader.vertexShader.replace('#include <beginnormal_vertex>',`
   #include <beginnormal_vertex>
   lensRadius=normal.xy*4.38;`)
  shader.fragmentShader=channel+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 filmRay=reflect(-normalize(vViewPosition),normal);
   vec3 filmTone=sqrt(max(vec3(.0),diffuseColor.rgb));
   float d=length(lensRadius);
   float edge=smoothstep(.70,.995,d);
   float seal=smoothstep(.83,.95,d)*(1.0-smoothstep(.951,1.04,d));
   float band=filmRay.y+.18*filmRay.x+.055*d*d;
   float arc=1.0-smoothstep(.017,.166,abs(band-.19));
   float warm=smoothstep(.0,.28,-band-.26)*smoothstep(.24,.8,d);
   vec3 skyLight=reflectedLight.indirectSpecular;
   #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
    vec3 wing=normalize(vec3(filmRay.xy*1.36,filmRay.z));
    vec3 sampleRay=envMapRotation*inverseTransformDirection(wing,viewMatrix);
    skyLight=textureCubeUV(envMap,sampleRay,.056).rgb;
   #endif
   outgoingLight*=.42+.34*arc;
   outgoingLight+=(.033+1.23*filmTone*filmTone)*(.65+.54*arc)*skyLight;
   outgoingLight+=(.015+.31*filmTone)*vec3(.62,.87,1.15)*arc*arc;
   outgoingLight+=vec3(.038,.017,.009)*warm*warm;
   outgoingLight*=1.-.67*edge;
   float skySheen=1.-smoothstep(.0,.158,length((filmRay.xy-vec2(.22,.131))*vec2(.7,2.4)));
   outgoingLight+=vec3(.55,.80,1.)*(.033*seal*seal+.15*skySheen*skySheen*(1.-edge));
   #include <opaque_fragment>`)
 }
}
export function dress(m,art){
 // Separate finishes can share one decoded map and one GPU allocation.
 // Scope this cache to the material set, including its full-size callbacks.
 const maps=Object.create(null)
 const create=(name,map,roughness=.75,metalness=0,detail=0,color=0xffffff)=>{
  const params={vertexColors:true,roughness,metalness,color};
  if(map){
   params.map=maps[map]??=texImage(art[map]);
   if(detail){params.bumpMap=params.map;params.bumpScale=detail}
  }
  const obj=m[name]=new T.MeshStandardMaterial(params);obj.name=name;
  obj.userData.hd=map==='operator'||map==='recovery'||map==='airframe';return obj
 }
 create('uniform','operator',.83,0,.045)
 create('rescue','recovery',.6,.09,.046,0xa4a486)
 create('airframe','airframe',.51,.23,.042)
 create('airGlass','airframe',.24,.31,0,0x9da2a8)
 create('cloth','ripstop',.88,0,.09)
 // Closely packed diagonal twill on the gloves and cuff tabs. Keep
 // the colour contrast below the raking-light response from the fibres.
 const twill=texture(1024,1024,(c,w,h)=>{
  const image=c.createImageData(w,h),buf=image.data
  const sine=Float32Array.from({length:1024},(_,i)=>Math.sin(i*Math.PI*2/1024))
  let rng=4816
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const j=(y*w+x)*4
   rng=(Math.imul(rng,1664525)+1013904223)>>>0
   const jitter=(rng>>>24)/255
   const face=sine[((x+y)*64)&1023]
   const warp=sine[(x*256+16*y%64)&1023],fill=sine[(y*256+16*x%64)&1023]
   const dye=2.8*sine[(x*8+y)&1023]+2.1*sine[(y*24-x*3)&1023]+1.6*sine[(x*4-y*9)&1023]
   const i=116+dye+(jitter-.5)*15+4*face+3*((1+face)*warp+(1-face)*fill)
   buf[j]=i;buf[j+1]=i*.963;buf[j+2]=i*.87;buf[j+3]=255
  }
  c.putImageData(image,0,0)
 })
 twill.wrapS=twill.wrapT=T.RepeatWrapping;twill.anisotropy=4
 const weave=create('weave',null,.95,0,0,0xb0b3af)
 weave.bumpMap=weave.map=twill;weave.bumpScale=.022
 create('rubber',null,.78)
 create('soft','hide',.64,.03,.08)
 create('metal','oxide',.45,.48,.048)
 create('silver','alloy',.52,.43,.028)
 const walnut=create('walnut',art.grain?'grain':null,.48,.017,.012)
 walnut.userData.long=true
 const burnish=create('blued',art.patina?'patina':null,.348,.59,.011)
 burnish.userData.long=true
 // Tinted moulding has short mottled flecks. Keep the scratches from
 // the blued parts off the composite, including in the software renderer.
 const polymer=texture(512,512,(c,w,h)=>{
  const image=c.createImageData(w,h),buf=image.data
  let seed=39121
  const grain=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
  const sine=Float32Array.from({length:w},(_,i)=>Math.sin(i*Math.PI*2/w))
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=4*(y*w+x)
   const hue=4.3*sine[(x*7+y*3)&511]*sine[(x*2-y*9)&511]+2.65*sine[(y*13+x*17)&511]
   const value=196+hue+23*grain()+13*grain()
   buf[i]=value-1;buf[i+1]=value;buf[i+2]=value+1;buf[i+3]=255
  }
  c.putImageData(image,0,0)
 })
 polymer.wrapS=polymer.wrapT=T.RepeatWrapping;polymer.anisotropy=4
 const lacquer=create('shellac',null,.585,.017)
 lacquer.map=polymer
 create('edge',null,.34,.64)
 const crystal=create('coating',null,.133,.65)
 crystal.userData.sky=art.sky;crystal.envMapIntensity=1.86
 const lens=create('lensFilm',null,.105,.79)
 lens.name='coating';lens.userData.sky=art.sky;lens.envMapIntensity=1.71
 lensFilm(lens)
 burnish.envMapIntensity=1.22;walnut.envMapIntensity=.89
 create('glass',null,.19,.48)
 create('visor',null,.115,.81);m.visor.envMapIntensity=2.1;m.visor.userData.sky=art.sky
 create('unit',null,.56,.09)
 create('lume',null,.28,.2);m.lume.emissive.set(0x40b6d6);m.lume.emissiveIntensity=.97;
 create('painted',null,.56,.18)
 m.assets=art.meshes;
 for(const [prefix,tag] of [['AK_','ak47'],['MN_','mosin']]){
  const base=art[tag+'-base']
  if(!base)continue
  const atlas=texImage(base);atlas.anisotropy=8
  for(const part of m.assets[prefix==='AK_'?'gear0_1':'gear5_1']||[]){
   const name=part.material
   if(!name.startsWith(prefix)||m[name])continue
   const wood=name.includes('_Wood_'),dark=name.endsWith('_Dark')||name.endsWith('Gap')
   const polished=name.endsWith('Bright')||name.endsWith('Brass')||name.endsWith('Copper')
   const metal=!wood&&!dark
   const mat=m[name]=new T.MeshStandardMaterial({
    map:atlas,vertexColors:true,metalness:metal?.74:.02,roughness:dark?.76:wood?.41:polished?.328:.46,side:T.DoubleSide
   })
   mat.name=name;mat.userData.atlas=tag;mat.userData.finish=wood?'wood':metal?'steel':'dark'
   mat.envMapIntensity=metal?1.06:.9
  }
 }
 return m
}
export function finishProp(m,art,tag){
 if(!art||!art[tag+'-orm']||!art[tag+'-n'])return
 const data=key=>{
  const tex=texImage(art[tag+'-'+key])
  tex.colorSpace=T.NoColorSpace;tex.anisotropy=4
  return tex
 }
 const orm=data('orm'),normal=data('n')
 for(const mat of Object.values(m)){
  if(mat?.userData?.atlas!==tag)continue
  mat.normalMap=normal;mat.normalScale.setScalar(.88)
  mat.aoMap=mat.metalnessMap=mat.roughnessMap=orm
  mat.roughness=mat.metalness=1
  mat.aoMapIntensity=.5
  mat.needsUpdate=true
 }
}
// Isolate the open sight from the long brushed projection on gun bodies.
// The stipple follows local UV charts and shares only the fine grain normal.
const powderTile='VJNVN2M0IjFTNTQjY1WFh1VHNUaFRGQkMiZCViV3VWU3ZXVVM1dVI0dVZXRWVFU3U1aEOlU0RFM2RFJnJIZlVVdWaFSFR1Y0WFJll3h0REZldIR1RCMWRWVTJDM0Y1h3VTRVtmiEZUIzRENGVVRFVERkVHZoNVI0RkZmJDRDM0Y0RUOlaFOoRHRUIzdVMzJEM0MTg3ZERTRXVzRTRWUzNTNnZSR0ZndHZjRENkIiU0MzFDVjNSZSdXY0U3hndkYjZiRTR2OFumdYQ0ZVIlM2VXRTWEMyVGM5NGRkSEVVNkVTIyRjQlRneEhWRTNDR1NmdEZWFRNEVnZGWTRFNJZFVDIzNHNGaKh4aGhVJFU1RVNCNRIRQjOUd1czVHVTeEYzQmdnZDRVdYlnM3VDRjRGRUFVM0IzRVJmRjRTWFSFVEVDRGaWUzV0WVVjZGUzIyKWUmhVcxNFIoRoRTM2RlUlQ1FGZIRIhWYkhWh3NHVDMmQnNlJDU2VFQEZkNzJFQRQlY0REM3VmRnWFVFhDhmVEhGkjMyJkU2RkJVQ0NIVUI1NnZUBFVUhFVlWFKHZWRnZ1VlQnZUMWZolGRoUUh2ZWVUR0ZVR2U0hDNXVVVjVWg1YzQ3QldyVyRkZWZyUiYlVGdGR0RWlFRkRkZ0M0RmSGRXdCVkV2ZENFYlUzdENkV1KVMzJUV0ZjMzSWRENUNWlWhyV1RYZlNWFTJDdWcppmYVSGVSM0Zzk1MVRjVURjtHVoZzVlRUQyVTQzM3N0VDVSJFZHJlRIWHczVUNGM0JlR3VINFZGVjNUJkFVQkZ2NEM0g1RCdDZUNXU2UjVDIkN2eWVTVGNnYzQyJGdXRGVVQzWTWFZlM4RGY2lWNENiWJZVRTZUlGhEUzUTVmU0VnZ1MyJ1VIdHYmdVRGZFMlZVhnQmZGVmaRRhRyOEUiZEVXU0UXR0V0VDVFYiMVZjNDN0Y3SXdnpXUyVVmGhWVURDQjM0RXRqRjZlNiNUUnMiVFhlhmVoZUQ1Mmd2Rnc1IkJnI2QycniHR0QlISZDaHJGZ0VIY4c3M1EhhlUzZ1YkI0VzVlFlVSFlJiRDNSNkIzWFZmpHRIhlRkSFZHWFd0aENGM1QUczRWcmNCNkOWQkM2NUSFVClGRWRVdkY0VFNnZGdVUzUhRGVVJVFJNXUiNEQjQ0NCRThUllRSQjETR0hWJGVlVVN2ZUY1YTMkRCMkY0V2RVISJmZzVDQ0gzQnVlhiQzVDNTRoNGmCM0NSNDdlQ1ZUg1EmR1RGU1NSJSVmVXI1QmREU2ZGeGVlU0EVVDZjZUR1QTQ1YyUlQTFGRHREJFI0M0RGZnZ6tyhUYydUJWeChlIxVTRWNjRyQlZUVDNTNDNjMzVFVWpjKWRiF1ZHVnRTIjQlI2RFNJNEUxI1NCSDRGJ0JlQ2hDVkNFNHVmdyV1ImNVdFYzRYQxZTNGh3VVNDM2cmQzUyVCJVZUNkZTNFRDY2F2M2NkViNDRHg1ZRQoJERSNmRyNVVHUmZkd1RkJlM0UzMjRFRlJkJCaURjZlVXJDMjZBRlVEVUZUdEZmQ0VkdUJmQ1RDQnUmWHRTVmNFdVRTVXVkRWNlODR0J2dyNmRlMkVShUJEVERFI2RVYydnpkc0ZUSEUzhYQ3g0Q2c4kyJDNGQ0QzdkRFREJINFMyZDZ0RVZSNEV3RVZ0ZFN3RVN2d2dHUjQ1VHR3VUcjM1OGVHZlZ1REU2c2RUVUVWRmZFZYhUhTNUI0c0WGVkNFQ3Q3VVR4RCNFdWRSdWdVdVllRGdEWVVWJDJCRTJUQzNFU0VUdoVFeEZ3VVR2VlRUZjUlY1ZkZWaGZ0JXVmVlRGNUYnc0hFhIZXdFREZENENYdiSid1RUYzQ0QmRnRHlDZSQTIiaDaFVlVjRFNiNZc1VWVFU2YlI0JhQjRYRnJFdUNCEzQzZlM2ZDQzNTVjNVVGZnWENnhFZWRUFEQmUmVVNTM1RCNIQkRSVTNVQ3MjUjZWmrI3qHWVZkRGQ1VSMmIxNzhVUlQyRUZVWVeUhVRGQjhVV1ZkNVRlRZMyM1NkNnNERkRTYzImJmZ0U0RXZiNFNmRHVUVFVFZ2VEQ1RYU1VFVYhDNlV3MnZFVBJFdlc0U1UVIWJmVSJzl1RGlFNFNjZFQlN2hjQnQyRhRjN2RzNCeCVTQUVSRxRDNXSIRVJWMzNFM0ZjZTZGNEVDQlVUI1U1RWRVKFIkI4g2ZVlHYyUxU0M2MzVUc0dENVMyU1ZFY0MnY2ZXRSUxZEV1hlSHZUU0VWY2YiVVI2VFZTVjNFVVdCREVDZyVTNmVVVXg0Y0hxVDNGW0N0MjdWVmU2M0Z2dEUzNDR2J0NUVkRFRlQjRUIpVGVJVGhRNjVJV0djJjZ0ZmRjNSNDRSNjd0ZVRWE1NFZUJ0ZUZFN0glUjU1ZVZ0JGQ0MkQ1U2RoRUJVVTZDQlQ2UWWFRVVoJHVUQyRmhjcjU1UTYzNlVDRkY0gUMlUyRCVCQ0dFVFYSg0dlJlVVRWRkUxFmMnY1VDVDJEc0VERlV0VWQzVWRiNUdTZDU2Q2ZUREJCQ0R1UzY1VVNlRWNFRERUdyU4czIzNCJjREdhZ2NmUjF1JTV0RldkZkQ1NTZlmFZZQjRlM1JSM0QXRGNlRShGNTREN0R1NEVEh0N0N3VmNnhVdodVZENINzZnZEZlRVYkMzQ2RFRENSV6NWVEYkMlVFZlRmVlVGRYVHJkSIVEQkUiJCJFN0RIQ='
const coatings=new WeakMap()
function powderCoat(source,grain){
 if(coatings.has(source))return coatings.get(source)
 const coating=source.clone(),src=atob(powderTile)
 const data=new Uint8Array(64*64*4)
 for(let i=0;i<4096;i++){
  const sample=src.charCodeAt(i>>1)>>(4*(i&1))&15
  data[4*i+1]=167+sample*5
 }
 const tile=new T.DataTexture(data,64,64)
 tile.wrapS=tile.wrapT=T.RepeatWrapping
 tile.minFilter=T.LinearMipmapLinearFilter;tile.magFilter=T.LinearFilter
 tile.generateMipmaps=true;tile.anisotropy=4;tile.needsUpdate=true
 coating.map=null;coating.bumpMap=null
 coating.normalMap=grain||null
 coating.normalScale.setScalar(.25)
 coating.color.setRGB(.74,.76,.78)
 coating.roughnessMap=tile;coating.roughness=.63
 coating.metalness=.46;coating.envMapIntensity=1.12
 coating.userData.polish=.43;coating.userData.powder=true
 coatings.set(source,coating)
 return coating
}
// The painted cast shell uses the same fine speckled dye as the
// composite stock, with a stronger surface relief below its enamel.
const enamels=new WeakMap()
function castEnamel(source){
 if(!enamels.has(source)){
  const mat=source.clone()
  mat.normalScale.setScalar(1.08)
  mat.metalness=.125
  mat.userData.enamel=true
  enamels.set(source,mat)
 }
 return enamels.get(source)
}

// Smooth dyed leather on slings and cases. Keep the hide's relief and
// roughness, with the existing fine noise for the dye. The larger grain
// in the glove photo would overwhelm a small strap, especially in Raster.
const straps=new WeakMap()
function binding(soft,dye){
 if(!straps.has(soft)){
  const mat=soft.clone()
  mat.map=dye
  mat.color.setRGB(.068,.06,.054)
  mat.normalScale.multiplyScalar(.79)
  mat.userData.binding=true
  straps.set(soft,mat)
 }
 return straps.get(soft)
}
export function collect(m,key,rig=false){
 const root=new T.Group();root.name=key;
 const parts={};
 for(const {part,material,g} of m.assets[key]){
  if(!rig&&part==='ring'&&key.startsWith('tideBall'))continue
  const shell=material==='blued'&&key.startsWith('addon_vmx_')
  const enamel=material==='shellac'&&key.startsWith('tideBall')
  const crown=material==='coating'&&/^addon_(compact|prism|precision|variable)_/.test(key)
  const strap=material==='soft'&&key.startsWith('addon_')&&m.shellac?.map
  const mat=strap?binding(m.soft,m.shellac.map):crown&&m.lensFilm?m.lensFilm:shell?powderCoat(m[material],m.rubber?.normalMap):enamel?castEnamel(m[material]):m[material]
  const mesh=new T.Mesh(g,mat)
  if(crown)mesh.userData.curvedLens=true
  if(rig&&!parts[part]){const grp=parts[part]=new T.Group();grp.name=part;root.add(grp)}
  const parent=rig?parts[part]:root;parent.add(mesh);mesh.name=part
 }
 root.userData.parts=parts;return root
}
const M=()=>new T.Matrix4();
// Woven tape is part of the uniform at every viewing distance. The same
// joint transforms, depth test, fog and shadows apply to it as to the wearer.
function tape(part,at,radius,width,axis,near,stretch=1){
 const g=new T.CylinderGeometry(radius,radius,width,near?12:8,near?3:1,true)
 const {position,uv}=g.attributes,n=position.count
 const color=new T.BufferAttribute(new Float32Array(n*3),3)
 for(let i=0;i<n;i++){
  const y=uv.getY(i)-.5,hem=near&&Math.abs(y)>.4
  // Hem the near mesh. Farther away, use a single strip to avoid subpixel seams.
  if(near&&!hem)position.setY(i,Math.sign(y)*width*.39)
  const thread=hem?.21:.84
  color.setXYZ(i,thread,thread,thread)
 }
 g.setAttribute('color',color)
 g.scale(1,1,stretch)
 g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()))
 g.translate(at.x,at.y,at.z)
 g.userData.chunks=new Float32Array([at.x,at.y,at.z,radius*1.3,0,n,0,g.index.count])
 g.userData.forge=true
 return {part,material:'unit',g}
}
function uniforms(m){
 const assets={...m.assets}
 for(const key of ['patrol','recon0','recon1','recon2']){
  const distant=key==='patrol',near=!distant&&key!=='recon0'
  const sleeves=[-1,1].map(s=>{
   const a=bind['upper'+s],b=bind['elbow'+s]
   const center=a.clone().lerp(b,.46)
   if(distant){center.x=.228*s;center.y=1.36}
   return tape('upper'+s,center,.088,near?.048:.067,a.clone().sub(b),near)
  })
  assets[key]=[...assets[key],...sleeves]
 }
 return {...m,assets}
}
const palette=(m,side)=>{
 const dict={...m}
 const colors=side
  ?{uniform:0xd1b797,cloth:0xc8ae90,rubber:0xc0b59f,weave:0xb4ab99,unit:0xe45531}
  :{uniform:0x8fa7c2,cloth:0x91afc6,rubber:0xa8b2af,weave:0x9ba89f,unit:0x45c1df}
 for(const [key,tint] of Object.entries(colors)){
  const mat=dict[key]=m[key].clone()
  mat.color.set(tint)
  if(key==='unit'){mat.emissiveIntensity=0;mat.roughness=.88;mat.metalness=0}
 }
 return dict
}
const {sin,cos}=Math;
export function infantry(world,m,software,arms){
 m=uniforms(m)
 const teams=[palette(m,0),palette(m,1)],batches=[];
 for(let i=0;i<2;i++)for(let l=0;l<2;l++){
  const parts=m.assets[l===0?'patrol':'recon'+(l-1)].map(({g,part,material})=>{
   const mesh=new T.InstancedMesh(g,teams[i][material],16);mesh.frustumCulled=false;
   mesh.count=0;mesh.receiveShadow=true;mesh.userData.soldier=true;world.add(mesh)
   return {part,mesh}
  });batches.push(parts)
 }
 const pools=Array.from({length:4},()=>[]),used=new Uint8Array(4)
 function applySkin(team,lod,joints,who){
  const k=team*2+lod-2,n=used[k]++
  let actor=pools[k][n]
  if(!actor){actor=mannequin(teams[team],'recon'+(lod-1),software);pools[k].push(actor);world.add(actor)}
  actor.visible=true;actor.updatePose(joints,who)
 }
 // Keep settled models separate from the live 16-player instance buffers.
 // A still figure is skinned only once. Reuse its meshes after cleanup.
 const resting=new Map(),freeBodies=Array.from({length:8},()=>[])
 function borrow(team,lod){
  const key=team*4+lod,pool=freeBodies[key]
  if(pool.length)return pool.pop()
  const skin=lod>=2,m=teams[team]
  const model=skin?mannequin(m,'recon'+(lod-1),software):collect(m,lod?'recon0':'patrol',true)
  const materials=new Map(),objects=[]
  model.traverse(o=>{
   if(!o.isMesh)return
   if(!materials.has(o.material)){
    const mat=o.material.clone()
    mat.userData={...o.material.userData}
    // Hash coverage against depth. The front of a fading body still
    // occludes its back, and nearby cover still occludes the entire body.
    if(!software)mat.alphaHash=true
    materials.set(o.material,mat)
   }
   o.material=materials.get(o.material)
   o.castShadow=false;o.receiveShadow=true;o.userData.soldier=true;objects.push(o)
  })
  model.name='Fallen';world.add(model)
  return {model,lod,key,skin,materials:[...materials.values()],objects}
 }
 function release(body,entry){
  entry.model.visible=false;entry.still=null
  freeBodies[entry.key].push(entry);resting.delete(body)
 }
 function drawFallen(r,cam,field,low){
  const distScale=Math.tan(cam.fov*Math.PI/360)/.65
  for(const entry of resting.values())entry.seen=false
  for(const body of r.fallen||[]){
   const a=fallState(body,r.time),x=a.x-cam.position.x,z=a.z-cam.position.z,d=Math.hypot(x,z)
   if(d>118||body.opacity<=0)continue
   pos.set(a.x,a.y+.86-.63*a.fall,a.z).applyMatrix4(screen)
   if(d>2.4&&(pos.z< -1||pos.z>=1||Math.abs(pos.x)>1.05+3/d||Math.abs(pos.y)>1.12+3.1/d))continue
   const rel=d*distScale
   let entry=resting.get(body)
   const limit=(d,tier)=>d*((entry?.lod||0)>=tier?1.11:.95)
   const lod=rel<limit(software?(low?0:3.7):12,3)?3:rel<limit(software?(low?5:8):31,2)?2:rel<limit(software?24:72,1)?1:0
   if(entry&&entry.lod!==lod){release(body,entry);entry=null}
   if(!entry){entry=borrow(+(body.team!==r.team),lod);resting.set(body,entry)}
   entry.seen=true;entry.model.visible=true
   if(!entry.still){
    const joints=characterPose(a,a.time,a.angle,a.pitch,a.fall,a.step)
    if(entry.skin)entry.model.updatePose(joints,body.i)
    else for(const [key,o] of Object.entries(entry.model.userData.parts)){
     o.matrixAutoUpdate=false;o.matrix.copy(joints[key]);o.matrixWorldNeedsUpdate=true
    }
    if(field&&d<28)field.person(a,joints,body.opacity)
    if(a.fall>=1)entry.still=Object.fromEntries(Object.entries(joints).map(([k,v])=>[k,v.clone()]))
   }else if(field&&d<28)field.person(a,entry.still,body.opacity)
   if(software)for(const o of entry.objects)o.userData.coverage=body.opacity
   else for(const mat of entry.materials)mat.opacity=body.opacity
  }
  for(const [body,entry] of resting)if(!entry.seen)release(body,entry)
 }
 const seen=new WeakMap(),pos=new T.Vector3(),screen=M();
 function draw(r,cam,dt=1/60,field,lightweight=false){
  for(const batch of batches)for(const {mesh} of batch)mesh.count=0;
  screen.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
  used.fill(0);arms?.begin()
  for(const a of r.units){
   if(!a.i||a.hp<=0)continue;
   const d=Math.hypot(cam.position.x-a.x,cam.position.z-a.z);
   // Avoid putting the inside of a friendly mesh over the player's camera.
   if((a.team===r.team&&d<.94)||d<.38)continue
   pos.set(a.x,a.y+1,a.z).applyMatrix4(screen)
   if(pos.z< -1||pos.z>=1||d>132||Math.abs(pos.x)>1.04+1.8/d||Math.abs(pos.y)>1.12+2.6/d)continue;
   if(d>10){
    const start=cam.position,dx=a.x-start.x,dz=a.z-start.z,wx=dz/d*.41,wz=-dx/d*.41;
    const dy=a.y+1.835-start.y;
    if(trace(r.boxes,start.x,start.y,start.z,dx,dy,dz,.995)<.995&&
       trace(r.boxes,start.x,start.y,start.z,dx+wx,dy-.06,dz+wz,.995)<.995&&
       trace(r.boxes,start.x,start.y,start.z,dx-wx,dy-.06,dz-wz,.995)<.995&&
       trace(r.boxes,start.x,start.y,start.z,dx,-start.y+.3,dz,.995)<.995)continue
   }
   let state=seen.get(a);
   if(!state||r.time-state.t>.45)state={yaw:a.yaw,move:clamp(a.moving*.71),speed:a.moving,turn:0,moveDir:0,pitch:0,t:r.time,fall:0};
   state.t=r.time;seen.set(a,state)
   const gain=1-Math.exp(-dt*14)
   state.yaw+=Math.atan2(sin(a.yaw-state.yaw),cos(a.yaw-state.yaw))*gain;
   const diff=Math.atan2(sin(a.yaw-state.yaw),cos(a.yaw-state.yaw))
   const travel=a.travelYaw-state.yaw+(a.backStep?Math.PI:0)
   const dir=a.moving>.14?Math.atan2(sin(travel),cos(travel)):0
   state.turn+=(clamp(diff*1.25,-1,1)-state.turn)*gain
   state.moveDir+=(clamp(dir||0,-1.52,1.52)-state.moveDir)*gain;
   state.move+=(clamp(a.moving*1.1)-state.move)*gain;
   state.speed+=(a.moving-state.speed)*gain;
   state.i=a.i;state.x=a.x;state.y=a.y;state.z=a.z;state.walk=a.walk;state.target=a.target;state.flash=a.flash;state.phase=a.phase;
   state.pitch+=(clamp(a.pitch,-.5,.5)-state.pitch)*gain;
   const elapsed=Math.max(0,r.time-a.lastDamage)
   state.impact=elapsed<.34?Math.min(1,(elapsed+.012)*42)*Math.exp(-elapsed*12.5)*(a.impactPower||0):0
   state.impactSide=a.impactSide||0
   // Estimate the supporting plane locally. Reject the cliff side of a ledge.
   let sx=0,sz=0
   if(a.y>.001){
    const {x,y,z}=a
    const l=deckAt(x-.2,z,y),r=deckAt(x+.2,z,y),b=deckAt(x,z-.2,y),f=deckAt(x,z+.2,y)
    if(Math.abs(l-r)<.16&&Math.abs(l-y)<.12)sx=(r-l)*2.5
    if(Math.abs(b-f)<.16&&Math.abs(b-y)<.12)sz=(f-b)*2.5
   }
   state.slopeX=(state.slopeX??sx)*(1-gain)+sx*gain
   state.slopeZ=(state.slopeZ??sz)*(1-gain)+sz*gain
   state.duck=a.duck||0
   state.operating=r.operator===a
   if(state.operating){
    state.yaw=a.yaw
    state.progress=r.channel/(r.sent?7:4)
   }
   state.fall=0;
   const rel=d*Math.tan(cam.fov*Math.PI/360)/.65;
   const keep=state.lod??0
   const limit=(d,tier)=>d*(keep>=tier?1.08:.94)
   // At low CPU resolutions reserve skinning for the people nearest
   // the camera. A scope still buys more detail through relative distance.
   const lod=software&&lightweight
    ?rel<limit(5.8,2)?2:rel<limit(21,1)?1:0
    :rel<limit(software?4.45:20,3)?3:rel<limit(software?10.1:45,2)?2:rel<limit(software?27:88,1)?1:0
   state.lod=lod
   state.near=d<18
   state.close=rel<4.45
   state.hold=carryFor(a.tracking?12:a.voice)
   state.feed=!a.tracking&&!state.operating&&a.ammo===0&&a.spare>0&&a.fire>0
    ?clamp(1-a.fire/kits[a.voice].reload):0
   if(lod>1)hanging(state,dt,a.phase||0,state.move,state.turn,r.time)
   const joints=characterPose(state,r.time,state.yaw,state.pitch,state.fall,state.move);
   const head=joints.head.elements
   a.markerY=head[5]*1.837-head[9]*.026+head[13]
   // Match the flags and scoreboard after changing factions or replaying.
   const opponent=+(a.team!==r.team)
   arms?.attach(a,state,joints)
   if(lod>1)applySkin(opponent,lod,joints,a.i)
   else for(const {part,mesh} of batches[opponent*2+lod])mesh.setMatrixAt(mesh.count++,joints[part])
   if(field&&d<28)field.person(a,joints)
  }
  arms?.end()
  if(resting.size||r.fallen?.length)drawFallen(r,cam,field,lightweight)
  for(const batch of batches)for(const {mesh} of batch){mesh.visible=mesh.count>0;mesh.instanceMatrix.needsUpdate=true}
  for(let k=0;k<4;k++)for(let n=used[k];n<pools[k].length;n++)pools[k][n].visible=false

 }
 // A fading uniform needs different shaders from a living soldier. One real
 // pooled rig of each kind covers the rigid and skinned variants on both teams.
 draw.reserveFallen=function*(){
  for(const lod of [1,2]){
   const entry=borrow(0,lod)
   entry.model.visible=false
   freeBodies[entry.key].push(entry)
   const seen=new Set()
   for(const mesh of entry.objects)if(!seen.has(mesh.material)){
    seen.add(mesh.material)
    yield mesh
   }
  }
 }
 return draw
}
