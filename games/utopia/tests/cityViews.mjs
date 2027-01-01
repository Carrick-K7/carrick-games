// Keep IDs stable. Eye and aim are only for art inspection close-ups, in lot
// coordinates when "lot" is present. Flight, visitor and section shots use
// the game's camera. Do not copy these sampling overrides into the app.
export const cityViews = [
  { id: 'S01-porch', lot: 2057, eye: [3.93, 1.185, 4.18], aim: [2.668, 1.179, 2.44], fov: 39 },
  { id: 'S02-home', lot: 2057, cut: [1, 0] },
  { id: 'S03-cafe', view: 'counter', time: 572 },
  { id: 'S04-noodles', lot: 2092, cut: [0, 0], time: 700 },
  { id: 'S05-bed', lot: 2057, follow: '马雨桐', time: 1365 },
  { id: 'S06-walk', eye: [44.39, 1.23, 19], aim: [43.65, 1.85, 29], fov: 50 },
  { id: 'S07-lobby', lot: 8, eye: [-1.9, 1.18, 6.51], aim: [-.28, 1.58, 3.11], fov: 41 },
  { id: 'S08-meeting', lot: 8, cut: [0, 2] },
  { id: 'S09-skyline', fly: 9, time: 1066 },
  { id: 'S10-bay', fly: 10 },
  { id: 'S11-interchange', fly: 6 },
  { id: 'S12-cockpit', drive: true, time: 1066 },
  { id: 'S13-rail', fly: 20 },
  { id: 'S14-airport', fly: 5 },
  { id: 'S15-academy', fly: 8 },
  { id: 'S16-ridge', fly: 17, time: 484 },
  { id: 'S17-farm', fly: 21 },
  { id: 'S18-beach', fly: 4 },
  { id: 'S19-rides', fly: 19, time: 1150 },
  { id: 'S20-works', goal: { x: 424, y: 2, z: -327, d: 204, pitch: .846, yaw: -.4 } },
  { id: 'S21-port', fly: 23 },
  { id: 'S22-rain', eye: [-110.69, 1.24, -73.7], aim: [-102, .91, -73.62], fov: 55, time: 1210, weather: 3 },
  { id: 'S23-atlas', fly: 22 },
  { id: 'S24-welcome', welcome: true },
].map(v => ({ time: 680, weather: 0, ...v }))

export function cityView(s) {
  const { game: g, ui } = window
  const w = g.world, d = g.display, c = g.camera
  const lot = s.lot && w.lots.find(l => l.id === s.lot)
  if (s.lot && !lot) throw Error('Missing building ' + s.lot)
  g.closeSection()
  c.stop()
  g.mode('browse')
  if (!ui.hidden) ui.action('hide')
  c.keys.clear()
  w.locked = true
  // A work pose advances the live island schedule for 29 seconds. Select
  // fixed weather even when the opening sky already matches the shot.
  if (s.work || w.weather !== s.weather) w.supply.setWeather(w, s.weather)
  w.setTime(s.time)
  const works = typeof s.progress === 'number'
  const progress = works ? lot.growth.progress : undefined
  if (works) {
    lot.growth.progress = s.progress
    g.rebuildGrowth()
  }
  if(s.work){
    // Walk to the end of the row using the real island routine. Do not set
    // the pose or override the actor's coordinates for a comparison frame.
    w.t=s.elapsed-29
    w.step(29/w.speed)
    const farmer=w.people.find(p=>p.farm===0)
    if(farmer?.action!=='松土除草'||farmer.speed||Math.abs(w.t-s.elapsed)>.00001)
      throw Error('Missing working pose '+s.id)
  }
  w.t = s.elapsed ?? 3.31
  if(s.dive)c.startActivity('dive',w)
  d.cam.userData.closedRoom = undefined
  const car = w.coupe
  const snapshot = s.drive && { ...car }
  let staged,saved
  if(s.train){
    staged=w.trains[s.train.id]
    saved={...staged}
    Object.assign(staged,s.train)
  }
  const cold=s.coldAt===undefined?undefined:{phase:w.breakfast.phase,elapsed:w.breakfast.elapsed}
  if(cold){
    staged=w.breakfast.truck
    saved={...staged}
    Object.assign(staged,{x:384,y:.157,z:-263.32,a:Math.PI,slope:0,speed:0})
    Object.assign(w.breakfast,{phase:'crate',elapsed:s.coldAt})
  }
  if(s.vehicle){
    const v=s.vehicle
    staged=v.model===-1?car:w.cars.find(q=>q.kind===v.model&&!q.response&&!q.ev&&
      (v.model!==10||q.delivery))
    if(!staged)throw Error('Missing vehicle '+v.model)
    const [x,y,z]=v.origin
    saved={...staged}
    Object.assign(staged,{x,y,z,a:0,slope:0,speed:2.42})
    if(v.model===-1)
      Object.assign(staged,{owned:true,active:!!v.pilot,cockpit:!!v.pilot,bay:-1,
        distance:v.distance??0,steer:v.steer??0,braking:!!v.braking})
    else Object.assign(staged,{parking:undefined,response:v.response})
  }
  const unit = s.cut?.[0] ?? s.enter ?? 0
  const dog = s.pet && w.pets.at(lot,unit)
  const before = dog && dog.snapshot()
  if (s.pet) {
    if (!dog) throw Error('Missing resident dog ' + s.id)
    const [phase,x,back,a,age] = s.pet
    dog.restore({...before,phase,x,back,a,age,gait:2.29})
  }
  if (typeof s.lamp === 'boolean' && w.rooms.light(lot, unit, w.minutes) !== s.lamp) w.rooms.switch(lot, unit, w.minutes)
  if(s.supper){
    const ma=w.people.find(p=>p.name==='马雨桐')
    w.rooms.reset()
    Object.assign(ma,{at:lot,hidden:true,speed:0,work:null,visit:undefined})
    c.focus(ma)
    w.rooms.enter(ma,1095)
    let reached=false
    const [meal,t]=s.supper
    for(let i=0;i<1320;i++){
      w.rooms.advance(ma,.05,1095)
      c.update(.05,w)
      const v=ma.visit
      if(v?.l===lot && v.still && v.furniture && v.seated && !v.rise &&
         (meal ? v.phase==='在家用餐' && v.seat===0 : v.seat>0) &&
         v.time>=t-.0001 && v.time<t+.0501) {
        reached=true
        break
      }
    }
    if(!reached)throw Error('Missing real seat pose '+s.id+' '+ma.visit?.phase+' '+ma.visit?.time)
  } else if (s.enter !== undefined) {
    const visitor = c.explore(w)
    visitor.arrive(lot,unit)
    if (visitor.building !== lot || visitor.unit !== unit) throw Error('Could not enter selected unit')
  } else if (s.cut) {
    g.openSection(lot, ...s.cut)
    if (g.section?.unit !== s.cut[0] || g.section.floor !== s.cut[1]) throw Error('Incorrect room ' + s.id)
    g.section.zoom = g.section.scale = s.zone?.[0]??1.09
    if (s.quarter !== undefined) {
      g.section.roll(s.quarter)
      g.section.prepare(w,0,innerWidth,innerHeight,true)
      if (g.section.turn !== s.quarter) throw Error('Incorrect angle ' + s.id)
    }
  } else if (s.follow) {
    const ma = w.people.find(a => a.name === s.follow)
    w.rooms.reset()
    Object.assign(ma, { at: lot, hidden: true, speed: 0, work: null, visit: undefined })
    c.focus(ma)
    w.rooms.enter(ma, 1095)
    for (let i = 0; i < 1480; i++) {
      const dt=s.tuck && ma.visit?.phase==='就寝休息' && ma.visit.still ? .01 : .05
      w.rooms.advance(ma, dt, i < 740 ? 1095 : 1365)
      c.update(dt, w)
      if (s.tuck && ma.visit?.phase==='就寝休息' && ma.visit.motion?.time>=s.tuck-.00001) break
    }
    if (ma.visit?.l !== lot || ma.visit.phase !== '就寝休息' || !ma.visit.still || (s.tuck ? Math.abs((ma.visit.motion?.time??-1)-s.tuck)>.011 : ma.visit.motion)) throw Error('Unexpected sleeper pose '+s.id)
    if(s.bedRig) {
      const [side,h,front,aim,along,fov]=s.bedRig, a=ma.a-ma.visit.a
      const co=Math.cos(a),si=Math.sin(a)
      const dx=ma.visit.furniture.x-ma.visit.x, dz=ma.visit.furniture.z-ma.visit.z
      const anchorX=ma.x+co*dx+si*dz, anchorZ=ma.z+co*dz-si*dx
      if (s.bedLamp!==w.rooms.light(lot,ma.visit.unit,w.minutes)) w.rooms.switch(lot,ma.visit.unit,w.minutes)
      c.update=()=>{
        const cam=d.cam
        cam.position.set(anchorX+side*co+front*si,ma.y+h,anchorZ+front*co-side*si)
        cam.lookAt(anchorX+along*si,ma.y+aim,anchorZ+along*co)
        cam.fov=fov
        cam.near=.027
        cam.updateProjectionMatrix()
        cam.updateMatrixWorld()
        c.now.d=Math.hypot(side,h-aim,front-along)
      }
    }
  } else if (s.drive) {
    Object.assign(car, { owned: true, active: true, cockpit: true, bay: -1, steer: s.steer??.14, braking: !!s.braking, x: -106, y: .108, z: -74.56, a: 0, slope: 0, speed: 5.47 })
    c.explore(w).pilot()
    ui.refresh()
  }
  if(s.eye) {
    const a = lot ? (lot.axis ?? 0) + lot.turn * Math.PI / 2 : 0
    const cs = Math.cos(a), sn = Math.sin(a)
    const point = ([x, y, z]) => lot ? [lot.x + x * cs + z * sn, y, lot.z + z * cs - x * sn] : [x, y, z]
    const p = point(s.eye), q = point(s.aim)
    c.update = () => {
      const cam = d.cam
      cam.position.set(...p)
      cam.lookAt(...q)
      cam.near = .052
      cam.fov = s.fov
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      c.now.d = Math.hypot(...p.map((x, i) => x - q[i]))
    }
  } else if (s.goal) Object.assign(c.goal, s.goal)
  else if(s.fly!==undefined) c.fly(s.fly)
  d.dirty = true
  d.lastReflection = -1
  if (!s.follow) c.update(0, w, true)
  const surfaceSky = d.sky.material, previousOverride = d.scene.overrideMaterial
  g.frame(0)
  if (s.dive && (surfaceSky !== d.sky.material || previousOverride !== d.scene.overrideMaterial))
    throw Error('Submerged material leaked into the next view '+s.id)
  ui.tick(true)
  if (s.eye || s.bedRig) delete c.update
  if(s.dive&&(!g.reef?.root.visible||d.cam.position.y>=-1||w.rides.mode!=='dive'))throw Error('Failed descent '+s.id)
  const cam = g.section?.cam ?? c.cam
  if(s.zone && g.section){
    // Pan the live cutaway within its normal zoom and pan limits.
    const [,x,y,z]=s.zone
    const anchor=cam.position.clone().set(x,y,z).project(cam)
    g.section.pan(-anchor.x/2,anchor.y/2)
    g.frame(0)
  }
  const row = {
    lamp: s.bedRig ? w.rooms.light(lot,c.following.visit.unit,w.minutes) : typeof s.lamp === 'boolean' ? w.rooms.light(lot,unit,w.minutes) : undefined,
    lot: lot?.id, time: w.minutes, weather: w.weather, t: w.t,
    u: s.supper ? c.following.visit.time : s.tuck ? c.following.visit.motion.time : undefined, stage: c.following?.visit?.phase, room: g.section && [g.section.unit, g.section.floor],
    eye: cam.position.toArray(), rotation: cam.quaternion.toArray(), projection: cam.projectionMatrix.toArray(),
    size: [g.canvas.width, g.canvas.height], quality: d.level, calls: d.calls, triangles: d.triangles,
  }
  if (s.drive) {
    c.stop()
    Object.assign(car, snapshot)
    ui.refresh()
  }
  if(cold)Object.assign(w.breakfast,cold)
  if(saved){
    for(const key of Object.keys(staged))if(!Object.hasOwn(saved,key))delete staged[key]
    Object.assign(staged,saved)
  }
  if (dog) dog.restore(before)
  if (works) {
    lot.growth.progress = progress
    g.rebuildGrowth()
  }
  return row
}

// Two uninterrupted walking passes. Keep the street clock fixed while the
// game advances the actual route, gait, shadow cache and traffic at 30 Hz.
export function walkView(s) {
  const g=window.game, w=g.world, c=g.camera, d=g.display, cam=d.cam
  const p=w.people.find(a=>s.person!==undefined ? a.id===s.person : a.name==='马雨桐')
  if (s.step===0) {
    c.stop()
    g.mode('browse')
    if (!window.ui.hidden) window.ui.action('hide')
    w.locked=true
    w.speed=1
    if(w.weather!==s.weather) w.supply.setWeather(w,s.weather)
    w.setTime(s.time)
    w.t=3.31
    d.lastReflection=-1
    d.dirty=true
  }
  const original=c.update
  c.update=()=>{
    const x=p.x+p.ox,z=p.z+p.oz
    const co=Math.cos(p.a),si=Math.sin(p.a)
    const [front,side,h,aim]=s.rig
    cam.position.set(x+co*front+si*side,p.y+h,z-si*front+co*side)
    cam.lookAt(x,p.y+aim,z)
    cam.near=.046
    cam.fov=s.fov??38
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    c.now.d=Math.hypot(front,side,h-aim)
  }
  try {
    for(let j=0;j<(s.step?6:1);j++) g.frame(1/30)
  } finally {
    c.update=original
  }
  if(p.hidden || p.speed<=0)throw Error('Expected a walking resident at '+s.id)
  window.ui.tick(true)
  return {
    time:w.minutes,weather:w.weather,t:w.t,worker:p.id,stage:p.action,
    workerPose:[p.x+p.ox,p.y,p.z+p.oz,p.a,p.walk],
    eye:cam.position.toArray(),rotation:cam.quaternion.toArray(),projection:cam.projectionMatrix.toArray(),
    size:[g.canvas.width,g.canvas.height],quality:d.level,calls:d.calls,triangles:d.triangles,
    staticPasses:d.localShade?.staticPasses,
  }
}
