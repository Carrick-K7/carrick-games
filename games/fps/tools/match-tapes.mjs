// Repeatable combat inputs at 60 Hz. Nothing from a user's match or save.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {Round} from '../dist/sim.js'
import {Tape} from '../dist/tape.js'
import {stations} from '../dist/matches.js'
import {dist} from '../dist/world.js'

const root=new URL('../../../.ci/fps-matches/',import.meta.url)
const full=process.argv.includes('--full')
const actions={24:'side',69:'main',174:'inspect',436:'toss',530:'side',588:'main',767:'toss'}
// Both short probes predate the first art pass. Changing a probe breaks
// comparability, so flag drift before opening the browser.
const fixed={
 0:'633d67a1a408536ab729b442ba633b8a05ccff11fedb16c64102495a9f659d6c',
 3:'a6de78e9870166ede28010a773a7782d6550fc711efbe1ce4daf75949ad09167',
 apc:'c0a8e010dca1b244e6a3020543114abcab0961cb265ffb2954277b25fcf1e4c7'
}
const result=r=>[+!!r.over,+!!r.win,+!!r.draw,r.scores,r.phase,r.tickets,r.p.captures,
 r.p.deaths,r.p.kills,r.p.assists,r.shots,r.p.x,r.p.z,r.time,r.boxes.filter(b=>b.dead).length]

// This third, nine-second clip covers the transition to the disabled chassis.
// Use the ordinary input path. The two longer clips retain their original seeds.
function vehicle(r,tape,i){
 const {p,vehicle:v}=r
 p.yaw=i<90?0:Math.atan2(v.x-p.x,p.z-v.z)
 p.pitch=i<90?0:-.069
 if(i===96)tape.action(r,'launcher')
 return {right:i<82?1:0,tap:i===174||i===368}
}
function march(r,tape,i){
 const {p,format,team}=r
 const zone=format===2?(r.station||stations[r.set%2]):
  format===3&&i>2520?r.zones[Math.floor(i/2500)%3]:r.zone
 const [dx,dz]=r.nav.direction(p,zone)
 const d=dist(p,zone),heading=Math.atan2(dx,-dz)
 p.yaw=(d>8?Math.atan2(zone.x-p.x,p.z-zone.z):team?Math.PI:format?1.57:0)+Math.sin(i/60*.56)*.14
 p.pitch=d<30?-.012:.02
 r.aim=d<22&&i%171<64
 const k={forward:d<3?0:Math.cos(heading-p.yaw),right:d<3?0:Math.sin(heading-p.yaw),
  run:d>18,fire:d<24&&i%90<25,KeyQ:d<8&&i%170<56}
 if(actions[i%3600])tape.action(r,actions[i%3600])
 return k
}
function produce(id,team){
 const apc=id==='apc',format=apc?0:id,guide=apc?vehicle:march
 const tape=new Tape({format,team,level:1,kit:14,secondary:9,seed:2437+971*format})
 const r=new Round(tape.cfg),p=r.p
 for(let i=0;i<(full?7200:apc?9:42)*60&&!r.over;i++){
  const k=guide(r,tape,i)
  tape.capture(r,k)
  r.update(1/60,k)
  assert(Number.isFinite(p.x+p.y+p.z))
 }
 assert.equal(!!r.over,full)
 if(apc)assert(r.vehicle.wreck&&r.rounds===0)
 const replay=new Round(tape.cfg)
 for(let i=0;i<tape.frames.length;i++)replay.update(1/60,tape.read(replay,i))
 assert.deepEqual(result(replay),result(r))
 const body=JSON.stringify({cfg:tape.cfg,frames:tape.frames,result:full?result(r):undefined})
 const hash=createHash('sha256').update(body).digest('hex')
 if(!full)assert.equal(hash,fixed[id])
 const name=(full?'long'+team:'tape')+id+'.json'
 writeFileSync(new URL(name,root),body)
 console.log(name,tape.frames.length,'steps',hash)
}

mkdirSync(root,{recursive:true})
console.log(fileURLToPath(root))
for(const team of full?[0,1]:[0])for(const mode of full?[0,1,2,3]:[0,3,'apc'])produce(mode,team)
