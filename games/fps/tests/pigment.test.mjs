import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {colours} from '../tools/props/pigment.mjs'

const dir=mkdtempSync(join(tmpdir(),'fps-colour-'))
const rgb=Buffer.from([63,63,63,72,72,72,255,255,255])
const digest=buf=>createHash('sha256').update(buf).digest('hex')
const v1=Array(6).fill(0),v2=Array(12).fill(0)
const rows=[['insert','body','Demo_Lens',v1],['plate','body','Demo_Blue',v2]]
const mesh=JSON.stringify(rows),tint=[.23,.28,.33]
const profile={source:digest('demo'),geometry:digest(mesh),samples:digest(rgb),
 quantiles:{Demo_Blue:[[50,50,50],[72,72,72],[78,78,78]]}}
function report(override={}){
 writeFileSync(join(dir,'8-base.json'),JSON.stringify({...profile,...override}))
}
function read(level=2,data=mesh,parts=rows){return colours(8,level,parts,dir,profile.source,data)}
try{
 report()
 const field=read(1)
 const bare=field('Demo_Blue','blued','body',tint,v2)
 writeFileSync(join(dir,'8-base.rgb'),rgb)
 const kit=read(),full=kit('Demo_Blue','blued','body',tint,v2)
 assert.deepEqual(full(0),bare(0))
 assert.deepEqual(bare(0),bare(1))
 const spread=full(0)[2]-full(0)[0]
 assert(spread>0&&spread<(tint[2]-tint[0])*.4)
 assert(full(1).every((x,k)=>x>bare(0)[k]&&x-bare(0)[k]<=6/255))
 for(const mat of ['rubber','cloth','coating'])assert.equal(kit('Demo_Lens',mat,'body',tint,v1)(0),tint)
 for(const label of ['Demo_Mark_Red','P90_Mag_Smoke','AUG_Mag_Polymer'])
  assert.equal(kit(label,'shellac','body',tint,v2)(0),tint)
 for(const j of ['irons','drum','support','footL','footR','factoryLens'])
  assert.equal(kit('Demo_Blue','blued',j,tint,v2)(1),tint)
 assert.throws(()=>kit('Demo_Blue','blued','body',tint,[]),/offset/)
 assert.throws(()=>read(2,mesh,rows.slice(1)),/correspondence/)
 assert.throws(()=>read(2,mesh+' '),/correspondence/)
 report({samples:digest('changed')})
 assert.throws(()=>read(),/correspondence/)
 report({source:digest('other')})
 assert.throws(()=>read(1),/source/)
 for(const row of [[60,40,55],[71,72],[71,72,275],['2',73,73]]){
  report({quantiles:{Demo_Blue:[[50,50,50],row,[78,78,78]]}})
  assert.throws(()=>read()('Demo_Blue','blued','body',tint,v2),/profile/)
 }
 console.log('Studio colour. Verified source, corner order, LOD centre, local variation and protected finishes.')
}finally{rmSync(dir,{recursive:true,force:true})}
