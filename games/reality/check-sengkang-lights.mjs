import {checkHeads} from './qa/hubs-lights.mjs'

// The smaller B4 bypass is exit-only. Both the southbound departures
// and arrivals from Sengkang Square meet the main signal.
const out=1.9,fromSouth=out-Math.PI/2
checkHeads('67009',{x:8528.6,z:-4573.4},[
 ['80',0,out],['86',0,out],['163',0,out],['371',0,out],
 ['80',1,fromSouth,true],['83',0,fromSouth,true],['159',1,fromSouth,true],['372',0,fromSouth,true]
])
