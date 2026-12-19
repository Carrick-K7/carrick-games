// Standalone model exporter. Coordinates are metres, positive X east and negative Z north.
import fs from 'node:fs';
import {createCanvas,GlobalFonts} from '@napi-rs/canvas';
import validator from 'gltf-validator';
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans CJK SC');
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','Microsoft YaHei');
globalThis.document={getElementById(){return null},createElement(){return createCanvas(1,1)}};
const {materials,setCollector}=await import('./dist/render.js');
const {initPaint}=await import('./dist/paint.js');
const {finalize,separateFeatures}=await import('./dist/geo.js');
const {makeCity,footprints,road,pois}=await import('./dist/city.js');
const {fleet,makeFleet}=await import('./dist/motors.js')
const single=process.argv.length>=4,carId=single?Number(process.argv[3]):0,car=fleet[carId];
const {makeActors,vehicleParts}=await import('./dist/actors.js');
const {createCabins,cabParts}=await import('./dist/cabin.js')
setCollector(map=>{for(let [k,v] of map)map.set(k,new Float32Array(v));return map});separateFeatures();
let tiles=[];
if(!single){initPaint();makeCity();tiles=finalize();makeActors()}
else makeFleet();
createCabins();
for(let p of pois)if(!road(p[3],p[4]))throw Error('Invalid arrival location '+p[0]);
let doc={asset:{version:'2.0',generator:'Carrick Reality v7',copyright:'© OpenStreetMap contributors (ODbL) · 3D-GloBFP, Che et al. 2024 (grid 2265) · CMAB V5, Zhang, Zhao & Long (CC BY 4.0) · Longgang public planning notice G03309-0037',extras:{units:'m',east:'+X',north:'-Z',projection:'WGS84 local Transverse Mercator, k 1, 114.0656 E 22.6302 N',notes:'Schematic facades, estimated heights and lane widths. Estimates are identified in node extras. Urban ground level is flattened.',sources:['https://doi.org/10.17632/b4t2wxhn2y.5','https://www.openstreetmap.org/copyright','https://doi.org/10.6084/m9.figshare.28904453.v4','https://www.lg.gov.cn/lgcsgxj/attachment/1/1433/1433561/11221335.pdf']}},scene:0,scenes:[{name:'深圳 · 坂田',nodes:[0,1]}],nodes:[{name:'坂田街区',children:[]},{name:'车辆',translation:[pois[0][3],0,pois[0][4]],rotation:[0,-Math.sin(pois[0][5]/2),0,Math.cos(pois[0][5]/2)],children:[]}],meshes:[],materials:[],textures:[],images:[],buffers:[{}],bufferViews:[],accessors:[],extensionsUsed:['KHR_materials_unlit']};
const sourceCar={model:car.title,trim:car.edition,nominalDimensionsMm:car.dim.slice(0,3),wheelbaseMm:car.dim[3],source:car.url,note:'Approximate visual reconstruction. Body width excludes door mirrors. Height excludes the taxi roof sign. 3D cabin and separate wheel, with static display textures. Not a manufacturer CAD asset.'};
doc.nodes[1].name=car.title;doc.nodes[1].extras=sourceCar;
if(single){
 doc.asset={version:'2.0',generator:'Carrick Reality v7',extras:{units:'m',forward:'-Z',up:'+Y',...sourceCar}};
 doc.scenes[0]={name:car.title,nodes:[0]};
 doc.nodes=[{name:car.title,extras:sourceCar,children:[]}];
}else{
 let a=pois[1];doc.nodes[1].translation=[a[3],0,a[4]];doc.nodes[1].rotation=[0,-Math.sin(a[5]/2),0,Math.cos(a[5]/2)];
}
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
if(!single){
const sectors=new Map();
const structure=doc.nodes.push({name:'建筑轮廓',children:[]})-1;
const asphalt=doc.nodes.push({name:'道路',children:[]})-1;
doc.nodes[0].children.push(structure,asphalt);
for(let t of tiles){
 if(t.feature){
  const d=t.feature.data,block=t.feature.kind==='building';
  const ref=d.id>0?'OSM way '+d.id:'3D-GloBFP 2265 row '+(-d.id);
  const extra=block?{source:ref,source_h:d.s,height_m:d.h||null,levels:d.f||null,passage:!!d.basePolys,match:d.ref||null}:{source:ref,road:d.k,lanes:d.l,lanesTagged:!!d.tag,deck:d.deck||0,estimatedWidth:2*d.w,oneway:!!d.o};
  const title=(d.n?d.n+' · ':'')+ref+(block&&!d.h?' · 仅轮廓':d.id===1450163520?' · '+d.h+'m':'');
  mesh(t.mesh,title,block?structure:asphalt,[t.x,0,t.z],extra,true);t.mesh.clear();continue
 }
 const key=Math.floor((t.x+1100)/240)+'-'+Math.floor((t.z+780)/240);
 if(!sectors.has(key))sectors.set(key,new Map());
 let sector=sectors.get(key);
 for(let [id,vals]of t.mesh){if(!sector.has(id))sector.set(id,[]);sector.get(id).push(vals)}
 t.mesh.clear()
}
for(let [key,group]of sectors){
 for(let [id,parts] of group){const dst=new Float32Array(parts.reduce((n,q)=>n+q.length,0));let i=0;for(let part of parts){dst.set(part,i);i+=part.length}group.set(id,dst)}
 mesh(group,'街区 '+key,0);group.clear()}
}
for(let p of [...vehicleParts(carId).slice(0,-1),...cabParts(carId)])mesh(p.mesh,p.name,single?0:1,[p.x,p.y||0,p.z]);
if(single&&carId===3){
 const door=doc.nodes.findIndex(n=>n.name.startsWith('右后门'))
 const times=new Float32Array([0,.15,.27,.45,.6,.72,.85,2.36,2.51,2.66,2.8,2.95,3.07,3.4])
 const q=new Float32Array(times.length*4)
 for(let i=0;i<times.length;i++){
  const t=Math.max(0,Math.min(1,(times[i]-.15)/.7,(3.07-times[i])/.71)),a=1.181*t*t*(3-2*t)/2
  q[i*4+1]=Math.sin(a);q[i*4+3]=Math.cos(a)
 }
 const input=doc.accessors.push({bufferView:append(Buffer.from(times.buffer)),type:'SCALAR',count:times.length,componentType:5126,min:[0],max:[times.at(-1)]})-1
 const output=doc.accessors.push({bufferView:append(Buffer.from(q.buffer)),type:'VEC4',count:times.length,componentType:5126})-1
 doc.animations=[{name:'右后门开合',channels:[{sampler:0,target:{node:door,path:'rotation'}}],samplers:[{input,output,interpolation:'LINEAR'}]}]
}
doc.buffers[0]={byteLength:size};const json=Buffer.from(JSON.stringify(doc),'utf8');let pad=Buffer.alloc((4-json.length%4)%4,32);
const header=Buffer.alloc(20),bin=Buffer.alloc(8);
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+pad.length+size,8);header.writeUInt32LE(json.length+pad.length,12);header.write('JSON',16);
bin.writeUInt32LE(size);bin.write('BIN',4);
const out=Buffer.concat([header,json,pad,bin,...data]);
const validation=await validator.validateBytes(new Uint8Array(out.buffer,out.byteOffset,out.byteLength),{maxIssues:5,ignoredIssues:['UNUSED_OBJECT']});
console.log(JSON.stringify({bytes:out.length,faces,tiles:tiles.length,buildings:footprints.length,materials:doc.materials.length,issues:validation.issues,pois:pois.length}));
if(validation.issues.numErrors)process.exit(1);
fs.writeFileSync(process.argv[2],out)
