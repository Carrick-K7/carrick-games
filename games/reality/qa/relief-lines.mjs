// Export the game's horizontal alignments for comparison with SLA contours.
// Surface heights or timetables must not affect these coordinates.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import {indexData,busTrip} from '../dist/sg-net.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {busPose}=await import('../dist/sg-service.js')
const {masks}=await import('../dist/sg-world.js')
const load=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(load),masks,load('streets'),load('volumes'))
db.links=load('links')
const tracks={}
for(const id of ['179','199','95','123']){
 const b=busTrip(db.lines.find(l=>l[0]===id&&!l[1]))
 const coords=[]
 for(let m=0;m<=b.total;m++){
  const p=busPose(b,m)
  coords.push([p.x,p.z])
 }
 tracks[id]=coords
}
writeFileSync(process.argv[2],JSON.stringify(tracks)+'\n')
