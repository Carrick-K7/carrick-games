import assert from 'node:assert/strict'
import {profile,readProfile} from '../dist/profile.js?v=2.22.25'
const settings={volume:68,music:45,previousMusic:82,feedback:80,brightness:75,mute:false,sens:45,quality:1,shake:1,fps:0,fov:66,format:2,team:1,level:1,kit:0,sidearm:3,alternate:5,blade:10}
const career={played:6,wins:3,downs:12,assists:2,deaths:4,points:5200,seconds:100,byMode:[0,1,2].map(()=>({played:2,wins:1,downs:4}))}
const base=profile(settings,career)
const copy=p=>readProfile(JSON.stringify(p))
const legacy=structuredClone(base)
legacy.version=1;delete legacy.settings.alternate;delete legacy.settings.blade;delete legacy.settings.secondary
assert.deepEqual(copy(legacy),base)
assert.throws(()=>copy({...legacy,version:2}))
assert.deepEqual(copy({...base,version:2,career}),base)
assert(!('points' in base.career));delete career.points
assert.deepEqual(base.career.byMode[3],{played:0,wins:0,downs:0})
career.byMode.push({played:0,wins:0,downs:0})
assert.equal(copy({...base,settings:{...base.settings,format:3}}).settings.format,3)
assert.deepEqual(copy(base),{type:'carrick-fps',version:4,settings:{...settings,secondary:3},career})
for(const version of [1,2,3]){
 const old={...settings,kit:2,alternate:8,sidearm:9,blade:11,mods:{2:1,9:1}}
 if(version===1){delete old.alternate;delete old.blade}
 const migrated=copy({...base,version,settings:old})
 assert.deepEqual(migrated.settings,{...old,kit:version===1?0:8,alternate:2,secondary:2,blade:version===1?10:11})
 assert.deepEqual(copy(migrated),migrated)
 const pistol=copy({...base,version,settings:{...old,kit:6,alternate:5}})
 assert.equal(pistol.settings.secondary,9)
 assert.equal(pistol.settings.alternate,5)
 assert.throws(()=>copy({...base,version,settings:{...old,alternate:5}}))
}
for(const item of [{kit:4},{kit:2},{sidearm:1},{blade:3},{alternate:0},{secondary:undefined},{secondary:0},{secondary:10},{secondary:'5'},{volume:'50'},{fps:true},{mute:'false'},{format:4},{fov:89}]){
 assert.throws(()=>copy({...base,settings:{...base.settings,...item}}))
}
for(const item of [{deaths:-1},{wins:7},{byMode:[]},{byMode:[...career.byMode.slice(1),{played:0,wins:3,downs:1}]}]){
 assert.throws(()=>copy({...base,career:{...career,...item}}))
}
assert.throws(()=>copy({...base,type:'other'}))
assert.throws(()=>readProfile(' '.repeat(32770)))
assert.deepEqual(copy({...base,settings:{...base.settings,unknown:'ignored'}}),base)
console.log('Profile portability and invalid inputs OK')
