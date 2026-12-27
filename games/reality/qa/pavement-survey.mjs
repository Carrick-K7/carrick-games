import {routeOptions,wayOpen} from '../dist/sg-rights.js'

// Singapore civil time, consistent with sg-dispatch. This is a repeatable
// eligibility snapshot. It never implies that a gate is open on other days.
export const when=Date.UTC(2026,11,21,12)
const local=routeOptions({now:when,mode:'car',local:true})
const through=routeOptions({now:when,mode:'car'})
export function access(w){
 const sides=[1,-1].filter(d=>wayOpen(w,d,local))
 const publicWay=sides.some(d=>wayOpen(w,d,through))
 return {sides,publicWay}
}
export const proof=['sg-deck-data.js','sg-tunnel-data.js','sg-exits.js','sg-nodes.js','sg-net.js','sg-clearance.js','sg-jm16.js',
 'sg-access-data.js','sg-rights.js','sg-rule-data.js','sg-bus-openings.js','sg-priority.js','sg-airline.js','sg-coincident.js','sg-garages.js','sg-cars.js','sg-service.js']
