// Always use the regular four-site civic plan. These IDs come after the
// six district lots in a fresh sample, before the game clock starts.
import assert from 'node:assert/strict'
const civic=[[64007,'hospital'],[64008,'fire'],[64009,'police'],[64010,'school']]
export async function prepareServices(page){
  await page.keyboard.press('u')
  await page.locator('[data-nav="sos-build"]:visible').first().click()
  await page.waitForFunction(()=>game.world.lots.some(l=>l.id===64010))
  assert.deepEqual(await page.evaluate(()=>game.world.lots.filter(l=>l.id>=64007)
    .map(l=>[l.id,l.kind]).sort()),civic)
  await page.keyboard.press('Escape')
}
export function serviceViews(suite,lights){
  const samples=[]
  if(suite==='civicLights'){
    // Rear glazing has matching window pairs on both floors, including
    // the fire station whose front windows sit behind the garage shutters.
    const [time,weather]=lights.rain
    for(const [lot,kind] of civic)for(const state of ['off','on','restored']){
      samples.push({id:kind+'-'+state,lot,time,weather,lamp:state==='on',
        eye:[-2.52,2.35,-5.61],aim:[-2.52,2.35,-3.53],fov:84})
    }
    return samples
  }
  for(const moment of ['morning','rain']){
    const [time,weather]=lights[moment]
    if(suite==='civicBeds'){
      for(const [lot,kind] of civic){
        if(kind==='fire') continue
        const front=kind==='school'
        const views=[
          ['garden',[3.35,1.172,4.358],[2.565,.621,3.117],46],
          ['bloom',[-2.094,1.043,3.599],[-2.41,.757,3.132],37],
          ['wall',[-1.816,1.814,4.922],[-2.249,2.108,2.327],46],
          ['gate',front?[3.562,2.514,10.186]:[kind==='police'?-.318:.318,2.931,5.684],[.042,2.962,1.772],front?49:94],
        ]
        for(const [suffix,eye,aim,fov] of views)
          samples.push({id:moment+'-'+kind+'-'+suffix,lot,time,weather,eye,aim,fov})
      }
    }
    if(suite==='services')for(const [lot,kind] of civic){
      const base={lot,time,weather}, prefix=moment+'-'+kind+'-'
      for(const [suffix,eye,aim,fov] of [
        ['front',kind==='police'||kind==='hospital'?[kind==='police'?-.318:.318,2.931,5.684]:[3.562,2.514,10.186],[.042,2.962,1.772],kind==='police'||kind==='hospital'?94:49],
        ['entry',[-1.852,1.372,5.956],[.258,1.972,1.463],56],
        ['roof',[-4.931,9.398,5.509],[.17,3.526,-.122],58],
        ['room',[-.25,1.431,1.983],[-.564,.921,-.699],67],
        ['station',[.658,1.47,.283],[-.754,1.071,-.948],66],
        ['table',[-1.201,1.247,1.787],[-1.799,.612,1.067],49],
      ])samples.push({...base,id:prefix+suffix,eye,aim,fov,...(['room','station','table'].includes(suffix)?{enter:0}:{})})
      samples.push({...base,id:prefix+'section',cut:[0,0]})
    }
    if(suite==='instruments')for(const [name,lot,enter,eye,aim,fov] of [
      ['dial',64010,false,[.518,4.627,4.837],[-.036,4.6,2.928],47],
      ['bezel',64010,false,[.895,5.106,3.316],[.435,5.049,2.954],39],
      ['globe',64010,true,[-1.752,1.432,-.126],[-2.082,1.223,-.842],55],
      ['blackboard',64010,true,[-.548,1.399,-.269],[-1.104,1.369,-1.941],49],
      ['books',64010,true,[2.132,1.194,-.196],[2.835,.994,-1.568],48],
      ['ward',64007,true,[1.936,1.245,.617],[2.944,.946,-.764],56],
      ['wheels',64007,true,[2.132,.413,.07],[2.571,.415,-.47],37],
      ['monitor',64007,true,[2.271,1.538,-.873],[2.964,1.462,-1.947],46],
      ['pump',64007,true,[-1.986,1.26,-.119],[-2.195,1.046,-.869],39],
      ['turbines',64007,false,[3.733,6.315,1.278],[2.709,5.102,-.971],46],
      ['shutters',64008,false,[4.465,1.442,5.597],[2.523,1.396,2.467],53],
      ['jackets',64008,true,[2.108,1.275,.194],[2.823,1.163,-1.565],52],
      ['visor',64008,true,[2.649,1.567,-.885],[2.861,1.44,-1.535],43],
      ['wireless',64009,true,[-1.354,1.228,-.103],[-1.914,1.099,-.869],42],
      ['notice',64009,true,[-1.192,1.245,.138],[-.915,1.502,-1.912],59],
      ['badge',64009,false,[.829,4.433,5.368],[-.015,4.152,2.817],47],
    ])samples.push({id:moment+'-'+name,time,weather,lot,eye,aim,fov,...(enter?{enter:0}:{})})
    if(suite==='reading')for(const [lot,kind] of [[575,'library'],[582,'clinic']]){
      const library=lot===575, prefix=moment+'-'+kind+'-',base={lot,time,weather}
      const positions=library?[
        ['front',[6.887,2.691,16.802],[.04,4.031,2.353],55],
        ['room',[-.632,1.628,3.394],[-.27,.943,-1.834],66],
        ['tray',[.836,1.272,-.966],[.714,.838,-1.811],48],
        ['spines',[-.265,1.383,-1.831],[-2.71,1.123,-1.352],43],
        ['table',[1.236,1.219,5.513],[2.212,.764,4.815],47],
      ]:[
        ['front',[3.39,1.93,10.744],[.071,2.612,1.68],52],
        ['room',[-.172,1.462,1.872],[.186,1.162,-.754],71],
        ['shelf',[1.452,1.373,-.619],[1.936,1.325,-1.695],47],
        ['bench',[.876,1.163,.356],[1.907,.574,.891],47],
        ['cot',[-1.563,1.099,.827],[-2.513,.635,-.566],51],
      ]
      for(const [name,eye,aim,fov] of positions)
        samples.push({...base,id:prefix+name,eye,aim,fov,...(name==='front'?{}:{enter:0})})
      samples.push({...base,id:prefix+'section',cut:[0,0]})
    }
  }
  return samples
}
