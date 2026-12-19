import assert from 'node:assert/strict'
import {profile,readProfile} from '../dist/profile.js?v=2.9.0'
const settings={volume:68,music:45,previousMusic:82,feedback:80,brightness:75,mute:false,sens:45,quality:1,shake:1,fps:0,fov:66,format:2,team:1,level:1,kit:0,sidearm:3,alternate:5,blade:10}
const career={played:6,wins:3,downs:12,assists:2,deaths:4,points:5200,seconds:100,byMode:[0,1,2].map(()=>({played:2,wins:1,downs:4}))}
const base=profile(settings,career)
const copy=p=>readProfile(JSON.stringify(p))
const legacy=structuredClone(base)
legacy.version=1;delete legacy.settings.alternate;delete legacy.settings.blade
assert.deepEqual(copy(legacy),base)
assert.throws(()=>copy({...legacy,version:2}))
assert.deepEqual(copy({...base,version:2,career}),base)
assert(!('points' in base.career));delete career.points
assert.deepEqual(base.career.byMode[3],{played:0,wins:0,downs:0})
career.byMode.push({played:0,wins:0,downs:0})
assert.equal(copy({...base,settings:{...settings,format:3}}).settings.format,3)
assert.deepEqual(copy(base),{type:'carrick-fps',version:3,settings,career})
for(const item of [{kit:4},{sidearm:1},{blade:3},{alternate:0},{volume:'50'},{fps:true},{mute:'false'},{format:4},{fov:89}]){
 assert.throws(()=>copy({...base,settings:{...settings,...item}}))
}
for(const item of [{deaths:-1},{wins:7},{byMode:[]},{byMode:[...career.byMode.slice(1),{played:0,wins:3,downs:1}]}]){
 assert.throws(()=>copy({...base,career:{...career,...item}}))
}
assert.throws(()=>copy({...base,type:'other'}))
assert.throws(()=>readProfile(' '.repeat(32770)))
assert.deepEqual(copy({...base,settings:{...settings,unknown:'ignored'}}),base)
console.log('Profile portability and invalid inputs OK')
