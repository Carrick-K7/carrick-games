// Shared moulded dimensions for the hull loft and the two banks of the wake.
export type Hull={length:number,beam:number,draft:number,bulwark:number,bow:number,stern:number}
export const passenger={length:5.21,beam:1.982,draft:.341,bulwark:.49,bow:.249,stern:.812}
export const ferry={length:6.541,beam:.609,draft:.367,bulwark:.476,bow:.163,stern:.794}
export const freighter={length:10.34,beam:3.584,draft:.586,bulwark:.724,bow:.168,stern:.891}
export const barge={length:5.476,beam:2.136,draft:.325,bulwark:.421,bow:.121,stern:.936}
export const sections=[passenger,passenger,passenger,ferry,freighter,barge]

export const serviceTypes=[2,0,4,3,5]
export const wakeSeconds=[0,.49,1.24,2.32,3.74,5.6,7.81]
export const tunnel=.94
export const hullOffsets=(style:number)=>style===3?[-tunnel,tunnel]:[0]
