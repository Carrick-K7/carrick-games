// Build the day's route overlay on fresh copies of the archived 2.8 data.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {bindFronts} from '../dist/sg-property.js'
import {indexData,indexGuidance} from '../dist/sg-net.js'
import {activateBiology} from '../dist/sg-biology.js'
import {prepareDispatch} from '../dist/sg-dispatch.js'

const raw=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
export function campusDay(masks,day){
 const data=['roads','blocks','land','transit','places'].map(raw),links=raw('links')
 if(day!=null)activateBiology(data[3],links,day)
 data[4]=bindFronts(data[1],data[4],raw('fronts'))
 const db=indexData(...data,masks,raw('streets'),raw('volumes'))
 db.links=links
 if(day!=null){indexGuidance(null,raw('markings'));prepareDispatch(db)}
 return db
}
