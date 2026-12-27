// Inspect the actual vertices after the local transforms, before uploading
// them to either renderer. Checking only the footprint misses detached signs.
import assert from 'node:assert/strict'
import {db} from './qa/service-check.mjs'
const {prepareBusway}=await import('./dist/sg-busway.js')
const {model}=await import('./dist/geo.js')
const {materials,setCollector}=await import('./dist/render.js')
const {streetDetails,streetFacade,prepareStreets}=await import('./dist/sg-streets.js')
const {wallCoords}=await import('./dist/sg-frontage.js')
prepareBusway()
prepareStreets()
setCollector(batch=>batch)
const letters=materials.findIndex(m=>m.flags===2&&m.c.width===1024&&m.c.height===1024)
assert(letters>0)
let blocks=0,covered=0
const west=['659A','659B','659C','659D']
const homes=west.map(number=>db.blocks.find(b=>b.sg?.street==='Jurong West Street 65'&&b.sg.number===number))
assert.deepEqual(homes.map(b=>b.hdb.floors),[16,16,16,16])
for(const b of new Set([...homes,...db.blocks])){
 if(!b.hdb)continue
 const f=streetDetails(b)
 if(!f?.home||f.old||f.business.length)continue
 const {number,street}=b.sg
 const label=number+' '+street,e=f.edges[0]
 const mesh=model(()=>streetFacade(b))
 const {left,right,top,bottom}=b.bounds
 for(const a of mesh.values())for(let i=0;i<a.length;i+=8){
  const x=a[i],y=a[i+1],z=a[i+2]
  if(!(x>=left-4&&x<=right+4&&z>=top-4&&z<=bottom+4&&y>=-.1&&y<b[1]*.1+.5)){
   assert.fail(label+' detached mesh vertex at '+[x,y,z])
  }
 }
 const glyphs=mesh.get(letters)||[]
 let low=0,depth=0
 for(let i=0;i<glyphs.length;i+=48){
  const y=(glyphs[i+1]+glyphs[i+17])/2
  if(y<2.6||y>3.5)continue
  const [along,d]=wallCoords(e,(glyphs[i]+glyphs[i+16])/2,(glyphs[i+2]+glyphs[i+18])/2)
  assert(Math.abs(along)<e.w/2&&d>.1&&d<=e.d+.2,label)
  depth=d;low++
 }
 assert(low>=number.length,label)
 if(homes.includes(b))assert.equal(low,number.length+street.length,label)
 blocks++
 if(depth>2)covered++
}
console.log('Singapore HDB address meshes',{blocks,covered})
assert(blocks>9500&&covered>8000)

// Inspect the same cut and uncut elevations as the renderer. A block with
// street-facing ground-floor doors must have a sign attached to the slab,
// never an arrow invented for a short service stub.
const {parkingDeck,parkingWall,deckLayout}=await import('./dist/sg-mscp.js')
const {concreteGrain}=await import('./dist/sg-slab.js')
const {floorOf,inside}=await import('./dist/sg-net.js')
const {lowerWalls}=await import('./dist/sg-clearance.js')
const {createHash}=await import('node:crypto')
const {abs}=Math
const totals={buildings:0,cut:0,labels:0,driveways:0,doors:0,triangles:0}
const grain=Buffer.from(concreteGrain,'base64')
assert.equal(grain.length,8192)
const faces=new Set()
for(const b of db.blocks){
 if(!parkingDeck(b))continue
 const {left,right,top,bottom}=b.bounds
 const {edges,h,rise,cap}=deckLayout(b)
 assert(b.hdb&&b.sg.number&&b.sg.street)
 assert(b.sg.type==='garage'||b.sg.type==='parking')
 assert.equal(b.hdb.flags&9,8)
 assert(!b[2]&&!b.tiers&&h>cap&&rise>=2.7&&rise<=3.65)
 assert(abs(h/rise-b.hdb.floors)<1e-6)
 totals.buildings++
 const mesh=model(()=>streetFacade(b))
 for(const a of mesh.values()){
  assert.equal(a.length%24,0)
  totals.triangles+=a.length/24
  for(let i=0;i<a.length;i+=8){
   const x=a[i],y=a[i+1],z=a[i+2]
   assert(x>=left-1.5&&x<=right+1.5&&z>=top-1.5&&z<=bottom+1.5&&y>=-.02&&y<=h+.1,b.sg.number)
  }
 }
 for(const e of edges){
  for(const g of e.gates){
   assert(b.jm16)
   for(const [l,r]of e.solid)assert(g.x+g.width*.5<=l+.01||g.x-g.width*.5>=r-.01)
   totals.driveways++
  }
  for(const door of e.doors){
   if(e.solid.some(([l,r])=>door.along>l+1.24&&door.along<r-1.24))totals.doors++
  }
 }
 const glyphs=mesh.get(letters)||[]
 if(h>cap+3.44&&edges.some(e=>e.w>8)){
  assert(glyphs.length>=48*(b.sg.number.length+1))
  totals.labels++
 }
 const cut=floorOf(b)
 if(cut)totals.cut++
 const walls=cut?lowerWalls(b[3],cut,inside):[]
 const tiles=model(()=>{
  for(const [x,z,u,v,recess]of walls)if(!recess)parkingWall(b,x,z,u,v,0,cap)
  for(const e of edges)parkingWall(b,e.x-e.u*e.w/2,e.z-e.v*e.w/2,e.u*e.w,e.v*e.w,cap,h)
 })
 for(const [id,a]of tiles){
  faces.add(id)
  for(let i=0;i<a.length;i+=8){
   // V coordinates follow the mapped floors even across a partial cut.
   assert(abs(a[i+4]-(h-a[i+1])/rise/4)<1e-5)
  }
 }
}
assert.equal(faces.size,1)
const sheet=materials[[...faces][0]]
assert.equal(sheet.c.width,1024)
assert.equal(materials[sheet.night].c.width,512)
assert.equal(totals.driveways,3)
assert(totals.buildings>=700&&totals.labels>600&&totals.cut>100&&totals.doors>0)
console.log('Singapore car park elevations',totals,createHash('sha256').update(grain).digest('hex'))
