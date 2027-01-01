// 24 consecutive frames per second. The second descent contains an
// immediate turn back to shore before the first sweep has settled.
export function immersionFrames(lights){
  const frames=[]
  for(const sky of ['morning','rain'])for(let i=0;i<72;i++){
    const [time,weather]=lights[sky]
    frames.push({id:sky+'-'+String(i).padStart(2,'0'),time,weather,under:i})
  }
  return frames
}

export function enterAndReturn({time,weather,under:i}){
  const g=window.game,c=g.camera,w=g.world,d=g.display
  if(!i){
    g.closeSection()
    c.stop()
    g.mode('browse')
    if(!window.ui.hidden)window.ui.action('hide')
    c.keys.clear()
    w.locked=true
    if(w.weather!==weather)w.supply.setWeather(w,weather)
    w.setTime(time)
    w.t=1.6
    w.speed=0
    Object.assign(c.goal,{x:77,y:.1,z:233,yaw:2.93,pitch:.414,d:7.3})
    c.update(0,w,true)
    const canvas=document.createElement('canvas')
    canvas.width=192
    canvas.height=108
    window.diveTrace={ctx:canvas.getContext('2d',{willReadFrequently:true}),
      sky:d.sky.material,wet:false,source:null,switches:0}
  }
  if(i===2||i===34||i===44)c.startActivity('dive',w)
  if(i===19||i===41||i===59)c.stop()
  g.frame(i?1/24:0)
  const trace=window.diveTrace
  trace.ctx.drawImage(g.canvas,0,0,192,108)
  const pix=trace.ctx.getImageData(0,0,192,108).data
  let sum=0,variation=0,change=0,hot=0,dark=0
  const count=pix.length/4
  for(let j=0;j<pix.length;j+=4){
    const v=(pix[j]*.2126+pix[j+1]*.7152+pix[j+2]*.0722)/255
    sum+=v
    variation+=v*v
    if(v>.974)hot++
    if(v<.012)dark++
    if(trace.last)for(let k=0;k<3;k++)change+=Math.abs(pix[j+k]-trace.last[j+k])
  }
  trace.last=pix
  const luma=sum/count,contrast=Math.sqrt(Math.max(0,variation/count-luma*luma))
  const wet=d.cam.position.y< -1
  if(wet!==!!g.reef?.root.visible||d.scene.overrideMaterial!==null||!d.water.visible||
     !d.weather.visible||!d.sky.visible||!d.staticKits.every(k=>k===g.reef||k.root.visible))
    throw Error('Visible layer mismatch at '+i)
  if(!(luma>.012&&luma<.967&&contrast>.004&&hot/count<.8&&dark/count<.8))
    throw Error('Waterline frame '+[i,luma,contrast,hot,dark])
  const phase=d.waterline?.phase.value.toArray()
  if(d.waterline&&!!phase[1]!==!!d.waterline.source.value)throw Error('Leaked surface capture')
  const gl=d.r.getContext()
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR||d.r.getRenderTarget()!==null||
      d.sky.material!==trace.sky)throw Error('Unrestored scene at '+i)
  // The base build supplies actual camera poses but has no transition.
  // On the new build a reversal must keep the preceding *composite*,
  // not reveal an older capture or snap to the other side of the water.
  if(d.waterline){
    const source=d.waterline.source.value
    if(wet!==trace.wet){
      trace.switches++
      if(!source||source===trace.source||phase[0]!==0||phase[1]!== (wet?1:-1))
        throw Error('Incorrect waterline handoff at '+i)
      if(change/(count*3)>2)throw Error('Discontinuity on reversal at '+i)
    }else if(source){
      if(source!==trace.source||phase[1]!==trace.direction||
          !(phase[0]>trace.progress&&phase[0]<1))throw Error('Non-monotone sweep at '+i)
    }
    if(i===71&&(trace.switches!==6||source||phase[0]||phase[1]))
      throw Error('Incomplete return to the beach')
    Object.assign(trace,{source,wet,progress:phase[0],direction:phase[1]})
  }
  return {time:w.minutes,weather:w.weather,t:w.t,
    eye:d.cam.position.toArray(),rotation:d.cam.quaternion.toArray(),projection:d.cam.projectionMatrix.toArray(),
    size:[g.canvas.width,g.canvas.height],quality:d.level,calls:d.calls,triangles:d.triangles,
    immersion:{luma,contrast,hot:hot/count,dark:dark/count,change:change/(count*3*255),wet,phase}}
}
