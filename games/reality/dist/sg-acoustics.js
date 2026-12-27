// Early wall reflections and a filtered diffuse tail. Times are the extra
// metres travelled at ~343 m/s, independent of the listener's frame rate.
// These are designed spaces, not measured impulse responses at the sites.
export const acoustics={
 street:{first:23,late:38,cutoff:5100,send:.055,decay:.09},
 tunnel:{first:9,late:26,cutoff:2680,send:.37,decay:.58},
 hall:{first:17,late:33,cutoff:3960,send:.26,decay:.43},
 garage:{first:5,late:14,cutoff:3220,send:.32,decay:.39}
}

export function reflections(ctx,out){
 const source=ctx.createGain(),channels=[]
 source.connect(out)
 // Keep fixed delay lines. Changing the delay time while driving through
 // a portal would bend the pitch of the engine and the indicators.
 for(const [name,room] of Object.entries(acoustics)){
  const send=ctx.createGain()
  send.gain.value=0
  source.connect(send)
  for(const far of [false,true]){
   const path=ctx.createDelay(.16),colour=ctx.createBiquadFilter()
   const repeat=ctx.createGain(),side=ctx.createStereoPanner()
   path.delayTime.value=(far?room.late:room.first)/343
   colour.type='lowpass';colour.frequency.value=room.cutoff*(far?.72:1);colour.Q.value=.5
   repeat.gain.value=room.decay*(far?1:.76)
   side.pan.value=far?.54:-.51
   send.connect(path);path.connect(colour)
   colour.connect(repeat);repeat.connect(path)
   colour.connect(side);side.connect(out)
  }
  channels.push({name,send,room})
 }
 let prior
 return {
  source,
  move(space,inside){
   const key=space+':'+!!inside
   if(key===prior)return
   for(const {send,name,room} of channels){
    const value=name===space?room.send*(inside?.64:1):0
    if(prior)send.gain.setTargetAtTime(value,ctx.currentTime,.037)
    else send.gain.value=value
   }
   prior=key
  }
 }
}
