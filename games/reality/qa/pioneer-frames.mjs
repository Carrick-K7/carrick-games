// Extract review frames from an uninterrupted drive. Never update the
// gallery in place. Compare the candidate frames with the street sources.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const [folder,out]=process.argv.slice(2)
const drive=readFileSync(join(folder,'drive.json'))
const {name,fps,dt,run,frames,audio,model}=JSON.parse(drive)
assert.equal(name,'pioneer')
assert(!run.auto&&!run.night&&run.calls.length===24)
assert.deepEqual(run.calls.slice(1,4).map(c=>c.id),['22501','22511','22521'])
assert.equal(fps,20)
assert.equal(dt,.025)
assert.equal(model,'B9TL')
assert(Math.abs(frames.length/fps-audio.length*dt)<=dt+.0001)
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const digest=createHash('sha256')
const views=[
 ['p662',130,'22501',762],['p658',1455,'22511',1062],['pEW28',2769,'22521',1335],
 ['pFork',3305,'22451',1444],['pLanes',3368,'22451',1478],['pNorth',3462,'22451',1527]
]
const samples=[],doors=[]
mkdirSync(out,{recursive:true})
for(let i=0;i<frames.length;i++){
 const [ms,d,id,x,z,cam]=frames[i],jpg=readFileSync(join(folder,String(i).padStart(6,'0')+'.jpg'))
 assert(jpg.length>4096&&jpg[0]===255&&jpg[1]===216)
 digest.update(jpg)
 if(i)assert.equal(ms-frames[i-1][0],1000/fps)
 const [v,,open]=audio[i*2]
 if(open){
  assert.equal(v,0)
  if(doors.at(-1)?.id!==id)doors.push({id,frame:i,seconds:i/fps,metres:+d.toFixed(2)})
 }
 const pos=views.find(row=>row[1]===i)
 if(!pos)continue
 assert.equal(id,pos[2])
 assert(Math.abs(d-pos[3])<4)
 writeFileSync(join(out,pos[0]+'.jpg'),jpg)
 samples.push({key:pos[0],frame:i,seconds:i/fps,runMs:ms,metres:+d.toFixed(2),next:id,
  x:+x.toFixed(2),z:+z.toFixed(2),cam,sha256:sha(jpg)})
}
assert.equal(samples.length,views.length)
assert.deepEqual(doors.map(p=>p.id),['22501','22511','22521'])
const report={name,model,fps,dt,seconds:frames.length/fps,count:frames.length,
 timeline:sha(drive),images:digest.digest('hex'),doors,samples}
writeFileSync(join(out,'pioneer-film.json'),JSON.stringify(report,null,1)+'\n')
console.log(report.count,'frames',report.seconds,'seconds',doors,samples.map(s=>s.key))
