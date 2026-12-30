// Keep the original trail's horizontal stations for the before/after pairs.
export function slopeViews(suite,lights) {
  const rows=[]
  for(const slot of ['morning','rain']){
    const [time,weather]=lights[slot]
    const add=(key,eye,aim,fov,lot,elapsed=1.713)=>rows.push({id:slot+'-'+key,eye,aim,fov,time,weather,elapsed,lot})
    if(suite==='granite'){
      add('foot',[-128.044,3.481,-94.33],[-139.534,2.003,-98.866],56)
      add('arrival',[-135.574,1.219,-96.539],[-138.151,.779,-97.584],51)
      add('boards',[-137.238,1.278,-97.119],[-139.109,.351,-98.116],56)
      add('rise',[-139.641,1.268,-98.291],[-141.077,1.271,-98.981],53)
      add('bend',[-164.064,15.996,-89.201],[-161.945,15.472,-92.43],53)
      add('shoulder',[-153.62,19.234,-85.435],[-162.036,15.673,-91.771],47)
      add('arc',[-165.959,22.882,-123.215],[-165.558,22.132,-120.188],56)
      add('turn',[-175.758,23.515,-98.324],[-179.286,24.943,-97.134],54)
      add('climb',[-175.445,35.372,-121.131],[-178.794,35.111,-124.806],52)
      add('last',[-189.667,40.937,-125.612],[-187.098,41.893,-124.06],50)
      add('transition',[-184.141,45.634,-120.248],[-187.907,45.378,-118.795],55)
      add('landing',[-182.342,47.081,-114.55],[-188.766,45.21,-119.15],51)
      add('compass',[-189.189,46.271,-118.182],[-189.986,45.024,-118.994],45)
      add('summit',[-190,45.989,-119],[-178.113,41.65,-131.683],56)
      add('trail',[-154.78,62.802,-51.639],[-175.348,21.684,-112.815],54)
      add('ridge',[-243.074,61.685,-178.106],[-182.71,31.826,-118.385],59)
      add('bay',[-96.898,20.727,-57.371],[-188.628,22.19,-116.193],49)
    }
    if(suite==='snowfall'){
      add('front',[-86.793,35.553,-503.088],[-116,39,-698],53)
      add('skyline',[-113.521,53.738,-347.426],[-99.44,49,-730],47)
      add('snowline',[6.33,14.265,-531.227],[-17.101,46,-729],34)
      add('western',[-211.169,36.95,-568.714],[-253.321,33,-730.85],46)
      add('eastern',[192.581,36.334,-558.007],[189.5,38,-711.47],41)
      add('fold',[-20.119,64.834,-684.11],[-16.271,59.742,-724.125],47)
      add('pocket',[120.64,79.738,-701.341],[151.18,62.759,-737.886],39)
      add('needle',[14.326,94.714,-752.109],[12.577,106.889,-844.085],32)
      add('gully',[-221.511,84.344,-776.801],[-185.764,80.431,-834.219],39)
      add('crest',[121.579,93.643,-799.121],[182.792,96.392,-848.885],38)
      add('layers',[-53.674,93.621,-614.554],[15.128,79.748,-781.921],49)
      add('flow',[243.469,85.046,-684.114],[125.726,56.601,-756.122],47)
      add('shelf',[33.426,15.891,-538.67],[57.941,19.871,-615.415],46)
    }
    if(suite==='rushes'){
      add('profile',[91.412,4.293,-382.315],[68.8,-.128,-394.11],41)
      add('stream',[76.512,1.827,-393.222],[68.9,-.255,-396.468],54)
      add('worn',[69.769,.312,-392.413],[67.852,-.451,-392.922],48)
      add('joint',[68.411,.183,-388.763],[66.798,-.458,-389.397],49)
      add('shale',[70.768,.276,-395.989],[68.907,-.368,-396.448],43)
      add('fluted',[73.388,.118,-404.29],[71.542,-.374,-405.262],45)
      // The original four views look from the lawn down the slope.
      // Check each exposed face from the river as well, without the turf
      // edge, the hedgerow or the reed heads between lens and subject.
      add('rounded',[44.694,.424,-395.987],[41.841,-.166,-396.603],39)
      add('block',[67.066,.317,-400.345],[69.961,-.203,-399.974],43)
      add('slate',[66.011,.318,-396.819],[68.907,-.117,-396.448],40)
      add('fan',[60.74,.322,-379.19],[63.635,-.122,-378.819],42)
      add('flower',[64.369,.257,-393.469],[67.264,-.072,-393.098],49)
      add('reach',[59.175,1.194,-399.472],[68.912,-.328,-395.524],44)
      add('grass',[64.973,.721,-374.295],[63.36,-.09,-374.811],49)
      add('inlet',[55.681,.235,-439.29],[53.984,-.131,-439.47],47)
      add('bendwater',[77.143,1.488,-419.082],[72.369,-.116,-409.295],36)
      add('pond',[10.628,7.144,14.771],[.139,.406,.639],52,64004)
      add('pier',[.3,1.371,12.852],[-2.09,.513,4.371],58,64004)
      add('jetty',[-6.329,1.429,2.673],[.13,.622,6.991],54,64004)
      add('shore',[-10.856,1.308,8.48],[-10.558,.451,5.618],51,64004)
      add('gravel',[-12.211,.711,3.328],[-12.889,.317,3.32],47,64004)
      add('typha',[-9.091,.879,5.742],[-9.908,.606,6.131],42,64004)
      for(const [i,t] of [0,.24,.53,.839,1.325].entries())
        add('stalk'+i,[-9.465,.891,5.954],[-9.913,.682,6.13],43,64004,t)
    }
  }
  return rows
}

// QA for the actual climb activity. Advance to the same distance before
// the screenshot. Default follows the real game camera, including its pitch.
export function hikeViews(){
 const frames=[]
 for (const [id,station] of Object.entries({
   first:.18,grove:9.14,leaves:18.86,cut:22.79,turn:35.74,tower:46.56,step:55.03,rock:89.02,
   crest:122.03,thicket:110.24,pylon:131.01,overhang:139.52,wood:158.14,branch:160.13,screen:169.04,bend:181.59,brow:191.17,final:195.75,steep:198.29,
   shoulder:198.52,up:202.96,narrow:209.36,lane:212.28,entry:215.74,view:218.27735275615305,
 })){
   frames.push({id:'follow-'+id,station,time:572,weather:0,hike:true})
 }
 for(const [id,station] of Object.entries({start:4.7,cliff:198.44,turn:209.36,go:212.82})){
   for(const dir of [1,-1])frames.push({id:(dir<0?'down-':'up-')+id,station,time:572,weather:0,dir,hike:true,close:true})
 }
 for(const [id,station] of Object.entries({steep:198.29,narrow:209.36,view:218.27735275615305}))
   frames.push({id:'storm-'+id,station,time:1215,weather:3,hike:true})
 return frames
}
export function hikerView(s) {
 const g=window.game,w=g.world,c=g.camera,d=g.display,cam=d.cam,r=w.rides,ui=window.ui
 g.closeSection()
 c.stop()
 g.mode('browse')
 if(!ui.hidden)ui.action('hide')
 w.locked=true
 if(w.weather!==s.weather)w.supply.setWeather(w,s.weather)
 w.setTime(s.time)
 w.t=2.17
 ui.action('play-climb')
 if(c.activity!==r||!document.querySelector('[data-do="autowalk"]'))throw Error('Missing hiking controls')
 w.speed=0
 const dir=s.dir??1
 r.control((s.station+(dir===-1 ? .081 : 0))/2.12,new Set(['KeyW']))
 if(dir<0)r.control(.081/2.12,new Set(['KeyS']))
 if(Math.abs(r.distance-s.station)>.000001||dir!==r.climbDirection)throw Error('Wrong station or direction')
 c.update(0,w,true)
 const p=r.hike, def=cam.position.toArray(),normal=cam.near,lens=cam.fov
 if(s.close){
   const bend=s.id.endsWith('-turn')
   const cs=Math.cos(p.a),sn=Math.sin(p.a),side=(bend ? .323 : .887)*dir
   const ahead=bend ? .247 : .281
   c.update=()=>{
     cam.position.set(p.x+ahead*cs+side*sn,p.y+(bend ? .387 : .234),p.z-ahead*sn+side*cs)
     cam.lookAt(p.x,p.y+.135,p.z)
     cam.near=.028
     cam.fov=bend ? 62 : 34
     cam.updateProjectionMatrix()
     cam.updateMatrixWorld()
     c.now.d=cam.position.distanceTo(cam.position.clone().set(p.x,p.y+.135,p.z))
   }
 }
 try{
   d.dirty=true
   d.lastReflection=-1
   g.frame(0)
   ui.tick(true)
   if(r.mode!=='climb'||r.climbDirection!==dir)throw Error('Lost activity')
   if(!s.close&&cam.position.toArray().some((v,i)=>Math.abs(v-def[i])>.000001))throw Error('Default camera moved')
   return {time:w.minutes,weather:w.weather,t:w.t,stage:r.mode,distance:r.distance,dir,hiker:p,
     eye:cam.position.toArray(),rotation:cam.quaternion.toArray(),projection:cam.projectionMatrix.toArray(),
     size:[g.canvas.width,g.canvas.height],quality:d.level,calls:d.calls,triangles:d.triangles}
 }finally{
  if(s.close){
   delete c.update
   cam.near=normal;cam.fov=lens;cam.updateProjectionMatrix()
  }
 }
}
