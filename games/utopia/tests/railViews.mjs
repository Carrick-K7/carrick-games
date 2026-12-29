// Locked camera samples. Track coordinates are checked against trainPoint.
// An open and a shut pair share the same stop and side of the same car.
const pi=Math.PI
export const calls=[
  [0,38,-75,60,0],[1,197,84,60,0],[2,444.84513020910305,264,-16,pi/2],
  [3,-514,60,-514,-pi/2],[3,-421,61.52,-421,-pi/2],[3,-324,61.52,-324,-pi/2],
  [3,-156,31.795301135964728,-156,-pi/2],[3,-16,20.6,-16,pi/2],
].map(([id,d,x,z,a],i)=>({id,d,x,z,a,station:i<3?i:i-3,y:i<3?5.36:11.4,
  hold:2,speed:0,...(i<3?{}:{north:i===7?-1:1})}))
export const span={...calls[0],station:1,d:142,x:29,hold:0,speed:8}
export const coast={...span,d:79,x:-34}
export const bend={...calls[2],station:2,d:372,x:257.7670984011989,z:55.071289863196775,
  a:.7368421052631579,hold:0,speed:8}
export function railViews(suite,lights) {
  const all=[]
  for(const slot of ['morning','rain']){
    const [time,weather]=lights[slot]
    const view=(train,name,eye,aim,fov)=>{
      const {a}=train, c=Math.cos(a),s=Math.sin(a)
      const local=([x,y,z])=>[train.x+c*x+s*z,train.y+y,train.z-s*x+c*z]
      all.push({time,weather,id:slot+'-'+name,train,eye:local(eye),aim:local(aim),fov})
    }
    if(suite==='commuter'){
      view(span,'bridge',[15,3.58,7.827],[6.51,.984,0],43)
      view(coast,'nose',[12.945,1.126,1.701],[10.984,.983,.049],52)
      view(coast,'lamps',[11.717,.685,.938],[11.086,.689,.329],37)
      view(coast,'board',[11.869,1.661,.367],[10.84,1.393,0],43)
      view(coast,'wing',[9.55,2.072,3.189],[8.019,.941,.267],46)
      view(coast,'panel',[2.482,1.264,3.411],[.071,1.084,.81],49)
      view(coast,'bellows',[2.611,1.23,2.279],[2.212,.906,.628],51)
      view(coast,'bearing',[1.502,.127,1.192],[1.36,.13,.762],39)
      view(coast,'tread',[1.074,.099,.982],[1.336,.108,.674],48)
      view(coast,'fans',[.807,2.887,1.694],[-.255,1.92,.262],44)
      view(coast,'window',[.181,1.225,1.667],[-.207,.821,-.666],53)
      view(coast,'carriage',[1.621,1.142,.14],[-1.729,1.035,-.184],65)
      view(coast,'seat',[1.341,1.064,-.11],[.023,.733,.785],48)
      view(calls[0],'step',[.945,.865,1.522],[.603,.829,.326],58)
      view(calls[0],'grab',[.778,1.078,1.273],[.204,1.279,.387],48)
      view(bend,'corner',[14.72,6.31,8.344],[4.434,.974,0],46)
      view(bend,'trainset',[-10.78,14.9,14.73],[1,0,0],49)
      view(calls[0],'doors',[.941,.902,2.691],[.87,.921,1.012],47)
      view({...calls[0],hold:0},'shut',[.941,.902,2.691],[.87,.921,1.012],47)
      view({...calls[0],hold:.31},'ajar',[1.255,.793,1.964],[.83,.776,1.007],47)
      view({...calls[0],hold:0},'button',[1.164,.971,1.371],[1.036,.85,1.038],42)
    }else{
      for(const [i,train] of calls.entries()){
        const side=i<3 ? 1 : -1
        view(train,'wait'+i,[8.458,1.251,3.124*side],[5.632,1.208,1.445*side],59)
        view(train,'cab'+i,[14.083,1.669,2.627*side],[10.067,1.133,.038],47)
        view(train,'roof'+i,[16.79,10.819,16.97*side],[0,1.268,0],46)
      }
      view(calls[3],'platform',[6.875,.998,-2.28],[3.865,.971,-2.55],49)
      view(calls[5],'column',[4.085,1.1,-1.884],[2.47,1.665,-3.196],51)
      view(calls[5],'shelter',[4.063,1.435,-2.205],[.334,2.718,-2.995],49)
      view(calls[5],'edge',[5.435,.712,-2.069],[4.516,.394,-1.543],52)
      view(calls[5],'floor',[4.217,.844,-2.537],[4.536,.3,-1.941],46)
      view(calls[5],'strip',[4.217,.56,-1.768],[4.38,.37,-1.516],42)
      view(calls[0],'studs',[4.217,.663,2.072],[4.441,.398,1.8],45)
      const still=(name,eye,aim,fov,elapsed=3.31)=>all.push({time,weather,id:slot+'-'+name,eye,aim,fov,elapsed})
      still('letters',[62.108,13.582,-328.483],[64.972,13.63,-328.42],59)
      still('truss',[-73.711,6.766,62.685],[-72.219,8.789,62.604],61)
      still('rail',[-44.694,5.54,61.023],[-44.451,5.309,60.68],43)
      still('arc',[255.47,7.325,56.226],[260.26,5.365,51.69],52)
      still('stay',[2.401,5.982,60.126],[3.832,5.29,60.411],49)
      still('moving',[66.816,10.861,-328.391],[66.824,9.573,-329.748],45)
      still('landing',[66.793,12.32,-333.33],[66.701,11.451,-332.149],46)
      still('lobby',[66.307,8.274,-323.917],[66.338,8.338,-321.661],43,3.412)
      still('rise',[68.437,10.671,-322.832],[66.378,10.32,-321.11],46,1.986)
      still('lift',[66.704,12.592,-323.334],[66.281,12.352,-321.629],52,6.489)
      view(calls[7],'concourse',[17.354,4.21,-9.8],[1.17,1.732,-1.2],43)
    }
  }
  return all
}
