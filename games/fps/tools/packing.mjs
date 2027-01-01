import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'

export function header(meta){
 const text=Buffer.from(JSON.stringify(meta))
 const result=Buffer.alloc(4+((text.length+3)&~3),32)
 result.writeUInt32LE(result.length-4)
 text.copy(result,4)
 return result
}
// An edge reused by the next triangle usually references one of the last
// few distinct vertices. Index zero is the next new vertex. Codes 1..n
// select the recent window. All other codes are offsets from the previous index.
// Reset at each part because indices are local to that draw.
function localFaces(block,count){
 assert(count<=0xfffffff,'Mesh part too large')
 const recent=[],codes=Buffer.allocUnsafe(block.length)
 let next=0
 for(let i=0;i<block.length;i+=4){
  const index=block.readUInt32LE(i)
  assert(index<count,'Invalid mesh index')
  const hit=recent.indexOf(index),offset=index-(recent[0]??0)
  const code=index===next?0:hit>=0?hit+1:recent.length+((offset<<1)^(offset>>31))
  codes.writeUInt32LE(code,i)
  if(hit>=0)recent.splice(hit,1)
  recent.unshift(index)
  if(recent.length>10)recent.pop()
  next=Math.max(next,index+1)
 }
 return codes
}
// Keep every bit of the selected meshes. Adjacent positions, colours and
// indices tend to be close, so gzip their byte-wise differences in planes.
function planes(blocks,stride,literal=0,local=false,repeatNormals=false,shared=false){
 const src=Buffer.concat(blocks),out=Buffer.alloc(src.length)
 // The baked lighting varies across a surface but usually tints RGB together.
 // Store R−G, G, B−G modulo 256 so all three channels round-trip exactly.
 const pigment=local&&stride===16?new Uint8Array(512):null
 if(stride===16)for(let i=9;i<src.length;i+=stride){
  // A unit vector predicts the magnitude of its third component. Save
  // the sign separately and wrap the remaining seven bits, so even zero
  // vectors or endpoints that round past the unit sphere are lossless.
  const x=src.readInt8(i-3),y=src.readInt8(i-2),z=src.readInt8(i-1)
  const predicted=Math.round(Math.sqrt(Math.max(0,127*127-x*x-y*y)))
  src[i-1]=(((z<0?~z:z)-predicted)<<1)|(z<0?1:0)
  src[i]-=src[i+1]
  src[i+2]-=src[i+1]
  if(pigment){
   const k=2*src[i+1],r=src[i],b=src[i+2]
   src[i]-=pigment[k];src[i+2]-=pigment[k+1]
   pigment[k]=r;pigment[k+1]=b
  }
 }
 // Predict complete signed deltas for coordinates and UVs before
 // splitting into low/high planes. ZigZag keeps small negative steps cheap.
 const dst=new DataView(src.buffer,src.byteOffset,src.byteLength)
 if(stride===16){
  for(const component of [0,2,4,12,14]){
   let previous=0
   for(let i=component;i<src.length;i+=stride){
    const value=dst.getUint16(i,true)
    const delta=(value-previous)<<16>>16
    dst.setUint16(i,(delta<<1)^(delta>>15),true)
    previous=value
   }
  }
 }else if(stride===4&&!local){
  let previous=0
  for(let i=0;i<src.length;i+=stride){
   const value=dst.getUint32(i,true),delta=(value-previous)|0
   dst.setUint32(i,(delta<<1)^(delta>>31),true)
   previous=value
  }
 }
 // Revisit a position without welding its UV, colour, normal or joint.
 // The distance byte replaces the old position bit mask. Zero means
 // the three deltas follow. Never reference a different mesh part.
 const bytes=Math.ceil(src.length/128),head=shared?src.length/16:bytes
 const keep=local&&stride===16?Buffer.alloc(head+(repeatNormals?bytes:0)):null
 if(shared){
  let j=0
  for(const block of blocks){
   const recent=new Map()
   for(let i=0;i<block.length;i+=16,j++){
    const xyz=block.readUIntLE(i,6),last=recent.get(xyz)
    if(last!==undefined&&j-last<=255)keep[j]=j-last
    recent.set(xyz,j)
   }
  }
 }else if(keep)for(let i=0,j=0;i<src.length;i+=16,j++)
  if(src.readUInt32LE(i)||src.readUInt16LE(i+4))keep[j>>3]|=1<<(j&7)
 if(repeatNormals)for(let i=6,j=0,previous=0;i<src.length;i+=16,j++){
  const normal=src.readUIntLE(i,3)
  if(normal!==previous)keep[head+(j>>3)]|=1<<(j&7)
  previous=normal
 }
 let offset=0
 for(let b=0;b<stride;b++){
  const absolute=stride!==16||b<6||b===8||b>=12||(literal&(b<8?2:1))
  let previous=0
  for(let i=b;i<src.length;i+=stride){
   if(keep&&b<6&&(shared?keep[i>>4]:!((keep[i>>7]>>((i>>4)&7))&1)))continue
   if(repeatNormals&&b>=6&&b<9&&!((keep[head+(i>>7)]>>((i>>4)&7))&1))continue
   out[offset++]=src[i]-previous
   previous=absolute?0:src[i]
  }
 }
 return keep?Buffer.concat([keep,out.subarray(0,offset)]):out
}
// The first four floats are artist-space bounds. Preserve their IEEE bits.
// Starts are cumulative within a row. Verify them before dropping them.
function ranges(src,vertices,indices){
 assert.equal(src.length%32,0,'Invalid culling row')
 const out=Buffer.allocUnsafe(src.length/32*20)
 let v=0,f=0
 for(let i=0,k=0;i<src.length;i+=32,k+=20){
  assert.equal(src.readFloatLE(i+16),v,'Vertex gap')
  assert.equal(src.readFloatLE(i+24),f,'Index gap')
  const count=src.readFloatLE(i+20),n=src.readFloatLE(i+28)
  for(const size of [count,n])assert(Number.isInteger(size)&&size>0&&size<65536,'Invalid chunk size')
  src.copy(out,k,i,i+16)
  out.writeUInt16LE(count,k+16);out.writeUInt16LE(n,k+18)
  v+=count;f+=n
 }
 if(src.length){assert.equal(v,vertices);assert.equal(f,indices)}
 return out
}
export function packMeshes(archives,accept){
 return gzipSync(meshPayload(archives,accept),{level:9,memLevel:6})
}
export function meshPayload(archives,accept=()=>true,literal=0,local=false,repeatNormals=false,{shared=false}={}){
 assert(!repeatNormals||local)
 assert(!shared||repeatNormals,'Shared positions require local normals')
 assert(Number.isInteger(literal)&&literal>=0&&literal<4)
 const rows=[],points=[],faces=[],bounds=[]
 for(const src of archives){
  let offset=4+src.readUInt32LE()
  for(const row of JSON.parse(src.subarray(4,offset))){
   const [model,,,vertices,indices,chunks]=row
   const end=offset+vertices*16+(indices+chunks)*4
   if(accept(model)){
    rows.push(row)
    const start=offset+vertices*16
    points.push(src.subarray(offset,start))
    const block=src.subarray(start,start+indices*4)
    faces.push(local?localFaces(block,vertices):block)
    bounds.push(ranges(src.subarray(start+indices*4,end),vertices,indices))
   }
   offset=end
  }
  assert.equal(src.length,offset)
 }
 const meta=header(rows)
 // Planes, colour differences, ZigZag deltas, normal and chunk predictors.
 assert.equal(meta[3]&(repeatNormals?0xfe:0xfc),0)
 meta[3]|=shared?0xfe:repeatNormals?0xfc:local?0xf8:0xf0
 // Metadata is padded to a 4-byte boundary. Use the two low zero bits
 // for literal colour (bit 0) and normal (bit 1) planes, respectively.
 assert.equal(meta[0]&3,0)
 meta[0]|=literal
 // These planes alternate between dense normals and long zero runs on
 // either side of a UV seam. Smaller deflate blocks adapt to each field.
 return Buffer.concat([meta,planes(points,16,literal,local,repeatNormals,shared),planes(faces,4,0,local),planes(bounds,20)])
}
