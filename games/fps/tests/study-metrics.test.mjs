import assert from 'node:assert/strict'
import {comparePixels,matchViews,panelContrast} from '../tools/compare-study.mjs'

const original={device:'a',browser:'b',soft:false,compact:false,large:false,lens:true,
 frames:[{name:'sight-14',t:.97,action:'aim',size:[2,2],camera:[-20,1.61,54],pose:[-20,54,-20,44,.048],
  hands:2,level:2,mask:129,gun:14,optic:'vmx',draws:268,triangles:640000,sha256:'test'}]}
const revision=structuredClone(original)
revision.frames[0].triangles+=733
revision.frames[0].sha256='new'
assert.deepEqual(matchViews(original,revision),[{name:'sight-14',same:false,drawDelta:0,triangleDelta:733}])
for(const key of ['lens','browser','device','soft','compact','large']){
 const mismatch={...revision,[key]:!revision[key]}
 assert.throws(()=>matchViews(original,mismatch))
}
for(const key of ['name','size','pose','settle','cook','action','gun','optic','camera','t','hands','level','mask']){
 const mismatch=structuredClone(revision)
 mismatch.frames[0][key]=null
 assert.throws(()=>matchViews(original,mismatch))
}
assert.throws(()=>matchViews(original,{...revision,quality:0}))
assert.throws(()=>matchViews(original,{...revision,brightness:80}))
const live={...original,atlas:[{id:0,tag:'ak47',opacity:[0,.44,.88]}]}
assert.throws(()=>matchViews(original,live),/Rifle finish/)
assert.equal(matchViews(live,structuredClone(live)).length,1)
const late=structuredClone(live)
late.atlas[0].opacity[1]=0
assert.throws(()=>matchViews(live,late),/Rifle finish/)
const x=Uint8Array.of(255,30,127,255,18,23,26,255,10,2,0,255,0,0,0,255),y=x.slice()
y[0]=245;y[5]=24;y[14]=254
const stats=comparePixels(x,y,2,2)
assert.deepEqual(stats,{changed:3,visible:2,maximum:254,clipped:1,recovered:1,mean:265/9,bounds:[0,0,1,1]})
assert.equal(comparePixels(x,x,2,2).bounds,null)
assert.throws(()=>comparePixels(x,y,4,4))
const empty=new Uint8Array(x.length)
assert.throws(()=>comparePixels(empty,empty,2,2),/Transparent frame/)
const cut=x.slice()
cut[15]=0
assert.throws(()=>comparePixels(x,cut,2,2),/Transparent frame at 1,1/)
assert.throws(()=>comparePixels(cut,x,2,2),/Transparent frame at 1,1/)
// One sleeve vanishes into the background, another emerges. Both
// changes must count against the same denominator, ignoring alpha.
const wall=new Uint8Array(16),left=wall.slice(),right=wall.slice()
left.set([50,50,50,255,7,7,7,255])
right.set([0,0,0,255,7,7,7,255,9,9,9,255])
const score=panelContrast([wall,left],[wall,right],[2,2],[0,0,2,2])
assert.equal(score.n,2)
assert.equal(score.before.clear,1)
assert.equal(score.after.clear,0)
assert.equal(score.after.different,1)
assert(Math.abs(score.before.delta-50)<.001)
assert(Math.abs(score.after.delta-9)<.001)
assert.throws(()=>panelContrast([wall,left],[wall,right],[2,2],[1,0,2,1]))
assert.throws(()=>panelContrast([wall,left],[wall,right],[2,2],[0,0,3,1]))
console.log('Fixed-view pairs reject camera, rig, browser, lens and LOD drift. Pixel and clipping metrics passed.')
