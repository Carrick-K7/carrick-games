// Sample-city lots. Four civic lots use the ordinary services UI in artCapture.
// Keep the catalogue independent of roomsOf so missing storeys fail the audit.
export const floors = [
  ['villa',22,2], ['flats',21,2], ['library',575,1], ['clinic',582,1],
  ['hospital',64007,1], ['fire',64008,1], ['police',64009,1], ['school',64010,1],
  ['shop',19,1], ['tower',11,3], ['twin',2,3], ['spire',1,3],
  ['hotel',10,2], ['mall',7,2], ['shell',5,1], ['needle',6,1],
  ['campus',64001,2], ['market',64002,1], ['lab',64003,2],
  ['lake',64004,1], ['marina',64005,1], ['depot',64006,2],
]

export function floorViews(suite, lights) {
  const views = []
  for (const moment of ['morning','rain']) {
    const [time,weather] = lights[moment]
    const push = (name,lot,f,quarter,zone) => views.push({
      id:moment+'-'+name, lot, time, weather, cut:[0,f], quarter, zone,
    })
    if (suite === (moment==='morning'?'floorSun':'floorRain'))
      for (const [kind,lot,count] of floors)
        for (let f=0; f<count; ++f)
          for (let r=0; r<4; ++r) push([kind,f,r].join('-'),lot,f,r)

    if (suite !== 'floorDetail') continue
    // Anchor on the normal maximum zoom. Pan still obeys the player's bounds.
    for (const [d,lot] of [11,8,12,15,13,9].entries())
      push('tower-'+d,lot,0,0,[2.02,0,1.4,-2.48])
    for (const [name,lot,f,q,x,y,z] of [
      ['turnstile',1,0,0,3.16,.78,-1.36],
      ['desk',2,1,0,-2.03,.78,1.46],
      ['briefing',1,2,3,-.26,.99,.15],
      ['suite',10,1,3,-2.32,.94,-.91],
      ['lecture',64001,0,0,1.75,.99,1.78],
      ['teacher',64001,0,3,-1.15,1.33,-2.76],
      ['seminar',64001,1,0,-1.18,.84,-.32],
      ['service',64002,0,3,1.69,.86,-1.03],
      ['ceramics',64002,0,0,-1.75,1.16,-2.35],
      ['optics',64003,0,0,-2.02,1.15,-1.22],
      ['instruments',64003,0,3,1.84,1.16,1.47],
      ['prototype',64003,1,0,-.11,1.11,-.14],
      ['window',64004,0,0,-2.75,1.45,-.16],
      ['boathouse',64005,0,0,-.12,1.37,-2.59],
      ['rig',64005,0,3,-1.06,1.33,-2.59],
      ['freight',64006,0,3,3.55,1.26,1.83],
      ['control',64006,1,0,0,1.6,-3.51],
      ['iv',64007,0,3,3.29,1.21,-.85],
      ['basin',582,0,0,-2.15,.981,-.757],
      ['kit',64008,0,3,2.138,.942,-1.56],
      ['screen',64009,0,0,.123,1.04,-.58],
    ]) push(name,lot,f,q,[3.8,x,y,z])
  }
  return views
}
