// Net launch acceleration and lift-off regeneration are simulation settings,
// not measured fleet telemetry. See qa/vehicles-driving.md for the test method.
export const coachLaunch={
 B9TL:1.63,A95:1.66,'A95-3':1.58,A22:1.77,Citaro:1.68,K230UB:1.51,BC12A04:1.91,LCK6126EVG:1.84
}
export const electricCoach=model=>model==='BC12A04'||model==='LCK6126EVG'
export function recovery(c){
 if(c.spec!=='bus'||!electricCoach(c.model)||c.gear===0||c.throttle&&!c.brake)return 0
 return Math.min(1,Math.abs(c.v)/3)*(c.brake?1:c.model==='BC12A04'?.65:.58)
}

// Longitudinal positions are signed local Z in metres, front negative.
// Wheel centres and door positions are photographic estimates. Height is
// the roof edge, with the separate equipment housing above it.
export const fleetSpecs={
 A22:{make:'MAN',width:2.5,height:3.04,axles:[-3.32,2.58],doors:[-4.94,.529],registration:'SG 1882 R'},
 B9TL:{make:'VOLVO',width:2.5,height:4.42,axles:[-3.31,2.00,3.42],doors:[-4.95,.06],registration:'SBS 3614 K'},
 A95:{make:'MAN',height:4.42,axles:[-3.46,1.94,3.41],doors:[-4.95,.11],registration:'SG 5929 B'},
 'A95-3':{make:'MAN',height:4.42,axles:[-3.71,1.69,3.16],doors:[-5.20,-.14,4.47],registration:'SG 6289 X'},
 LCK6126EVG:{make:'ZHONGTONG',height:3.06,axles:[-3.29,2.61],doors:[-4.97,-.22,4.31],registration:'SG 3456 L',electric:true},
 BC12A04:{make:'BYD',height:3.04,axles:[-3.31,2.69],doors:[-4.96,.18,4.42],registration:'SG 3106 X',electric:true},
 K230UB:{make:'SCANIA',height:3.04,axles:[-3.18,2.72],doors:[-4.96,.185],registration:'SBS 8196 G',sbs:true},
 Citaro:{make:'CITARO',height:2.95,axles:[-3.24,2.60],doors:[-4.95,.49],registration:'SG 1000 G'}
}

export const coachAxles=model=>(fleetSpecs[model]||fleetSpecs.A22).axles
// Shared outer panels use the 2.55 m nominal shell. The local Wright
// and NL323F bodies measure 2.50 m. Keep the larger collision envelope.
export const coachInset=model=>(2.55-((fleetSpecs[model]||fleetSpecs.A22).width??2.55))*.5
// Height of the centre of the registration plate above the road. MAN
// mounts its rear panel in the hatch, above the bumper.
export function coachPlateHeight(model,front){
 if(model==='A22'||!fleetSpecs[model])return front?.431:.708
 if(front)return .381
 return model.startsWith('A95')?.672:model==='K230UB'?.395:.351
}
export function coachWheelbase(model){
 if(!fleetSpecs[model])return 5.92
 const axles=coachAxles(model)
 // Steer about the tandem centre on tri-axle double deckers.
 return (axles[1]+axles.at(-1))*.5-axles[0]
}
// Synthetic registrations differentiate game runs. They must not be
// interpreted as the observed fleet roster or identifiers of actual trips.
export function coachPlate(model,runKey){
 const spec=fleetSpecs[model]||fleetSpecs.A22
 if(!runKey)return spec.registration
 let code=0
 for(const c of model+'/'+runKey)code=(Math.imul(code,31)+c.charCodeAt(0))>>>0
 const suffix='ABCDEFGHJKLMNPRSTUXYZ'
 return spec.registration.split(' ')[0]+' '+(1000+code%9000)+' '+suffix[Math.floor(code/9000)%suffix.length]
}
