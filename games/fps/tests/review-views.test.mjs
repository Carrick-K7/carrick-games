import assert from 'node:assert/strict'
import {galleryItems} from '../dist/loadout.js'
import {sockets,variantsFor,fullMask,validMask,pickAttachment,customize} from '../dist/attachments.js'
import {inspectionKits,inspectionViews,partViews} from '../tools/review-views.mjs'
import {plates,studyFolder,reviewPair} from '../tools/review-sheets.mjs'

const kinds=new Set(),used=new Set()
const kits=inspectionKits(),viewsForAll=inspectionViews()
assert.equal(kits.size,17)
assert.deepEqual(inspectionKits(),kits)
for(const gun of galleryItems){
 const pair=kits.get(gun)
 assert.equal(pair.length,sockets[gun].length)
 let mask=0
 for(const [bit,key] of pair){
  for(const item of variantsFor(gun,bit)){
   if(!['factory','iron'].includes(item.key))kinds.add(item.key)
  }
  used.add(key)
  mask=pickAttachment(gun,mask,bit,key)
 }
 assert(validMask(gun,mask))
 assert.equal(mask&fullMask(gun),fullMask(gun))
 const group=viewsForAll.filter(v=>v.gun===gun)
 assert.equal(group.length,16)
 for(const key of ['stock','iron','vmx','kit']){
  const rows=group.filter(v=>v.name.startsWith('inspect-'+gun+'-'+key+'-'))
  assert.deepEqual(rows.map(v=>v.action),['','aim','load','turn'])
 }
 const iron=customize(gun,pickAttachment(gun,0,1,'iron'))
 assert(!iron.scope&&!iron.reticle)
}
assert.deepEqual(kinds,used)
assert.equal(used.size,33)
assert.equal(inspectionViews().length,272)
const parts=partViews()
assert.equal(parts.length,72)
assert.deepEqual(new Set(parts.filter(v=>v.name.startsWith('fit-')).map(v=>v.fitting)),used)
const extras=plates('parts').filter(p=>p.views.length===1).map(p=>p.name)
assert.deepEqual(extras.sort(),['cartridge','case','curve','enbloc','link','strip'].map(k=>'part-'+k))
for(const [name,n] of [['guns',68],['parts',39]]){
 const groups=plates(name),all=groups.flatMap(v=>v.views.map(p=>p.name))
 assert.equal(groups.length,n)
 assert.equal(new Set(all).size,name==='guns'?272:72)
 assert.deepEqual(groups,plates(name))
}
for(const path of ['','/other','..','dir/name','a.b','C:\\temp','../reference','éé','a'.repeat(81)])
 assert.throws(()=>studyFolder(path))
assert.throws(()=>plates('elsewhere'))

// Reject a mismatched scene or a substituted frame before any plate is made.
const frame=viewsForAll.find(v=>v.optic==='vmx'&&v.action==='aim'),views=[frame]
function capture(level){
 return {version:'fixture',browser:'one',device:'same',lens:true,large:true,quality:2,
  soft:false,brightness:75,compact:level===1,frames:[{...structuredClone(frame),
   size:[3840,2160],hands:level,level,mask:pickAttachment(frame.gun,0,1,frame.optic),
   camera:[0,0,1],lightPosition:[0,2,0],probeRotation:[0,0,0,'YXZ'],roofAmount:0,sunBlock:0,
   exposure:{near:6,port:12},sha256:'0'.repeat(64)}]}
}
const a=capture(1),b=capture(2)
assert.equal(reviewPair(a,b,views).length,1)
assert.throws(()=>reviewPair(b,a,views))
for(const edit of [
 {camera:[1,0,0]},{probeRotation:[1,0,0,'YXZ']},{lightPosition:[0,3,0]},
 {roofAmount:.1},{sunBlock:1},{t:0},{mask:0},{name:'other'},{level:1},
 {hands:1},{size:[2560,1440]},{exposure:{near:0,port:12}},{sha256:'bad'}
]){
 const copy=structuredClone(b)
 Object.assign(copy.frames[0],edit)
 assert.throws(()=>reviewPair(a,copy,views))
}
for(const edit of [{version:'other'},{lens:false},{soft:true},{large:false},{brightness:0},{frames:[]}]){
 assert.throws(()=>reviewPair(a,{...b,...edit},views))
}
console.log('17 rigs, 33 installed choices, 6 external props, 344 camera and loadout pairs.')
