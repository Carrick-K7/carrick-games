// Open-sky precipitation. A covered vehicle can have a dry windscreen
// while the open street outside is still wet. This is a player setting,
// independent of the Singapore clock and the service calendar.
export const weather={rain:0}
export const rainOptions={clear:0,light:.33,heavy:.9}
export const validRain=r=>Object.values(rainOptions).includes(r)?r:0

// Return from reflective sheeting increases in the headlamp cone and
// falls off towards the edges. A timetable case has its own backlight.
export function signLight(s,[x,,z,h,,mode],lamps){
 if(s.bus||s.info||!mode&&!weather.rain)return 1
 const d=Math.max(.01,Math.hypot(s.x-x,s.z-z))
 const facing=Math.abs(((s.x-x)*Math.sin(s.h)-(s.z-z)*Math.cos(s.h))/d)
 const beam=lamps?Math.max(0,Math.min(1,(((s.x-x)*Math.sin(h)-(s.z-z)*Math.cos(h))/d-.75)*4)):0
 const base=(mode===2?.51:mode===1?.73:.83)-weather.rain*.07
 const bounce=beam*facing*Math.min(1,100/d)
 return Math.round((base+(1-base)*bounce)*12)/12
}
