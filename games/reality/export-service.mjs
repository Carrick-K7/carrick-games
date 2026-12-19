import './load-groceries.mjs'
// Standalone model exporter. Coordinates are metres, positive X east and negative Z north.
import fs from 'node:fs';
import {createCanvas,GlobalFonts} from '@napi-rs/canvas';
import validator from 'gltf-validator';
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans CJK SC');
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','Microsoft YaHei');
globalThis.document={getElementById(){return null},createElement(){return createCanvas(1,1)}};
const {materials,setCollector}=await import('./dist/render.js');
const {initPaint}=await import('./dist/paint.js');
const {finalize}=await import('./dist/geo.js');

const {prepareNetwork,platforms,markets}=await import('./dist/network.js');
const {makeStreetscape}=await import('./dist/streetscape.js');
const {prepareBusModel,busParts,doorPose}=await import('./dist/bus-model.js');
const {prepareShops,shopParts,shopLayout}=await import('./dist/shop-model.js');
const {busFor,vehicleLabel}=await import('./dist/bus-fleet.js')
const {courses}=await import('./dist/transit-data.js')
const route=courses.find(r=>!r.rev&&r.no===(process.argv[4]||'M198'))
if(!route)throw Error('Unknown line')
const B=busFor(route.no,process.argv[5])
if(process.argv[5]&&B.code!==process.argv[5])throw Error('Not assigned to this route')
const models={bus:route.no+' · '+vehicleLabel(B),platform:'珠江旭景佳园 · 候车亭',huachuangli:'沃尔玛华创里社区店 · 内景模拟',haida:'沃尔玛海达和成店 · 内景模拟'};
const which=process.argv[3],name=models[which];
if(!name)throw Error('Choose '+Object.keys(models).join(', '));
setCollector(map=>{for(let [k,v] of map)map.set(k,new Float32Array(v));return map});
initPaint();
let doc={asset:{version:'2.0',generator:'Carrick Reality v9',extras:{units:'m',forward:'-Z',up:'+Y',note:'Artistic reconstruction. Approximate dimensions and schematic layout.'}},scene:0,scenes:[{name,nodes:[0]}],nodes:[{name,children:[]}],meshes:[],materials:[],textures:[],images:[],buffers:[{}],bufferViews:[],accessors:[],extensionsUsed:['KHR_materials_unlit']};
let size=0,data=[],faces=0;
function append(b,attrs={}){
 let v={buffer:0,byteOffset:size,byteLength:b.byteLength,...attrs},pad=(4-b.byteLength%4)%4;
 data.push(b);if(pad)data.push(Buffer.alloc(pad));size+=b.length+pad;return doc.bufferViews.push(v)-1
}
let keys=new Map();
function getmat(i){
 if(keys.has(i))return keys.get(i);
 let mat=materials[i],pbr={metallicFactor:0,roughnessFactor:.87},d={name:'Material '+i,pbrMetallicRoughness:pbr,doubleSided:true,extensions:{KHR_materials_unlit:{}}};
 if(mat.c){
  const tex=mat.c.toBuffer('image/png');
  let view=append(tex);
  pbr.baseColorTexture={index:doc.textures.push({source:doc.images.push({bufferView:view,mimeType:'image/png'})-1})-1};
  if(mat.flags&4)d.alphaMode='BLEND';else{d.alphaMode='MASK';d.alphaCutoff=.37}
 }
 let j=doc.materials.push(d)-1;keys.set(i,j);return j
}
const toLinear=c=>c<.04045?c/12.92:Math.pow((Math.min(1,c)+.055)/1.055,2.4);
function mesh(group,name,parent,translation=[0,0,0],extras=undefined,localize=false){
 let primitives=[];
 for(let [id,batch] of group){
  if(!batch.length)continue;
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],count=batch.length/8;
  const dest=new Float32Array(batch.length);faces+=count/3;
  for(let i=0;i<batch.length;i+=8){
    for(let j=0;j<3;j++){dest[i+j]=batch[i+j]-(localize?translation[j]:0);min[j]=Math.min(min[j],dest[i+j]);max[j]=Math.max(max[j],dest[i+j]);dest[i+5+j]=toLinear(batch[i+5+j])}
    dest[i+3]=batch[i+3];dest[i+4]=batch[i+4]
  }
  const bufferView=append(Buffer.from(dest.buffer),{target:34962,byteStride:32});
  const access=(byteOffset,type='VEC3',extra={})=>doc.accessors.push({bufferView,byteOffset,componentType:5126,count,type,...extra})-1;
  primitives.push({attributes:{POSITION:access(0,'VEC3',{min,max}),TEXCOORD_0:access(12,'VEC2'),COLOR_0:access(20)},material:getmat(id)})
 }
 if(primitives.length)doc.nodes[parent].children.push(doc.nodes.push({name,extras,mesh:doc.meshes.push({name,primitives})-1,translation})-1)
}

function camera(title,position,yaw,pitch,yfov){
 const a=-yaw*.5,b=-pitch*.5,x=Math.sin(b),y=Math.sin(a),c=Math.cos(a),d=Math.cos(b)
 doc.cameras??=[]
 const camera=doc.cameras.push({name:title,type:'perspective',perspective:{znear:.034,zfar:160,yfov}})-1
 doc.nodes[0].children.push(doc.nodes.push({name:title,camera,translation:position,rotation:[x*c,y*d,-x*y,c*d]})-1)
}
if(which==='bus'){
 doc.nodes[0].extras={route:route.no,vehicle:B.model,operator:B.op,envelopeMm:B.dim.slice(0,3),wheelbaseMm:B.dim[3],estimatedEnvelope:!!B.relative,estimatedWheelbase:!!B.estimated,artisticReconstruction:true}
 prepareBusModel(B,route.no,route.stops.at(-1)[0],route.stops[1][0])
 const {facets:f,wx,wy,wz,axle}=busParts(B)
 mesh(f.body,'车身',0)
 mesh(f.cabin,'客舱',0)
 mesh(f.cockpit,'驾驶台与后视镜',0)
 mesh(f.windows,'车窗',0)
 mesh(f.steering,'方向盘',0,[wx,wy,wz])
 doc.nodes.at(-1).rotation=[Math.sin(axle/2),0,0,Math.cos(axle/2)]
 for(let i=0;i<4;i++)mesh(f.wheels[i],['左前轮','左后轮','右前轮','右后轮'][i],0,[(i<2?-1:1)*B.track*.5,B.radius,i%2?B.rear:B.front])
 const t=Float32Array.from({length:91},(_,i)=>i/24)
 const input=doc.accessors.push({bufferView:append(Buffer.from(t.buffer)),type:'SCALAR',count:t.length,componentType:5126,min:[0],max:[t.at(-1)]})-1
 const anim={name:B.single?'塞拉门开合':'前后门开合',channels:[],samplers:[]}
 function channel(node,path,type,values){
  const output=doc.accessors.push({bufferView:append(Buffer.from(values.buffer)),type,count:t.length,componentType:5126})-1
  anim.channels.push({sampler:anim.samplers.push({input,output,interpolation:'LINEAR'})-1,target:{node,path}})
 }
 for(const [k,d] of B.doors.entries())for(let i=0;i<d.count;i++){
  const [x,z]=doorPose(B,d,i,0)
  mesh(f.leaves[k][i],(B.single?'车门':k?'后门':'前门')+(d.count===1?'':i?'前扇':'后扇'),0,[x,0,z])
  const q=new Float32Array(t.length*4),v=new Float32Array(t.length*3)
  for(let j=0;j<t.length;j++){
   const p=Math.max(0,Math.min(1,(t[j]-.12-.22*k)/.94,(3.58-.2*k-t[j])/.94))
   const [u,w,a]=doorPose(B,d,i,p)
   v.set([u,0,w],j*3);q.set([0,-Math.sin(a/2),0,Math.cos(a/2)],j*4)
  }
  if(d.type!=='fold')channel(doc.nodes.length-1,'translation','VEC3',v)
  if(d.type!=='slide')channel(doc.nodes.length-1,'rotation','VEC4',q)
 }
 doc.animations=[anim]
 // Use the same mounting angle and spin as the vehicle renderer (Rx * Rz).
 const steering=doc.nodes.findIndex(n=>n.name==='方向盘')
 const turn={name:'方向盘转动与回正',channels:[],samplers:[]}
 const spin=new Float32Array(t.length*4),c=Math.cos(axle/2),s=Math.sin(axle/2)
 for(let j=0;j<t.length;j++){
  const a=-Math.sin(2*Math.PI*j/(t.length-1))*1.84
  spin.set([s*Math.cos(a),-s*Math.sin(a),c*Math.sin(a),c*Math.cos(a)],j*4)
 }
 channel(steering,'rotation','VEC4',spin)
 turn.channels.push({...anim.channels.pop(),sampler:0});turn.samplers.push(anim.samplers.pop())
 doc.animations.push(turn)
 camera('驾驶位',[B.seat,B.eye,B.seatZ],.066,.304,1.244)
 camera('客舱',[0,2.01+(B.coach?.59:0),B.mini?.785:2.02],0,.126,1.147)
 camera('车身',[-6.37,2.43,-B.L-6.883],2.61,.083,.668)
}else if(which==='platform'){
 prepareNetwork()
 platforms.splice(1)
 Object.assign(platforms[0],{x:0,z:0,h:0})
 markets.length=0
 makeStreetscape(()=>{})
 for(const q of finalize())mesh(q.mesh,'站台与站牌',0)
}else{
 prepareShops()
 const k=which==='haida'?1:0,top=new Map,interior=new Map
 for(const [id,b] of shopParts(k)){
  const roof=[],contents=[]
  for(let j=0;j<b.length;j+=24){
   const to=Math.min(b[j+1],b[j+9],b[j+17])>3.65?roof:contents
   for(let o=j;o<j+24;o++)to.push(b[o])
  }
  if(roof.length)top.set(id,roof)
  if(contents.length)interior.set(id,contents)
 }
 mesh(interior,name,0)
 const [x,z]=shopLayout(k).spawn
 camera('店门口',[x,1.61,z],0,.06,1.035)
 camera('俯视平面',[0,26,0],0,Math.PI/2,1.033)
 const index=doc.nodes.push({name:'可隐藏的吊顶和灯带',children:[]})-1
 mesh(top,'吊顶',index)
 doc.scenes[0].name='敞顶全景'
 doc.scenes.push({name:'带吊顶的完整内景',nodes:[0,index]})
}
doc.buffers[0]={byteLength:size};const json=Buffer.from(JSON.stringify(doc),'utf8');let pad=Buffer.alloc((4-json.length%4)%4,32);
const header=Buffer.alloc(20),bin=Buffer.alloc(8);
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+pad.length+size,8);header.writeUInt32LE(json.length+pad.length,12);header.write('JSON',16);
bin.writeUInt32LE(size);bin.write('BIN',4);
const out=Buffer.concat([header,json,pad,bin,...data]);
const validation=await validator.validateBytes(new Uint8Array(out.buffer,out.byteOffset,out.byteLength),{maxIssues:5,ignoredIssues:['UNUSED_OBJECT']});
console.log(JSON.stringify({bytes:out.length,faces,materials:doc.materials.length,issues:validation.issues}));
if(validation.issues.numErrors)process.exit(1);
fs.writeFileSync(process.argv[2],out)
