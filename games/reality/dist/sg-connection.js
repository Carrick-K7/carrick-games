import {assess} from './parking.js'
import {parkingSize,personalCar} from './sg-cars.js'
import {atBay} from './sg-kerbs.js'
import {doorProgress,doorMask} from './sg-doors.js'

// One parked car follows its owner across successive rides. A bad optional
// snapshot must not throw away an otherwise valid saved bus journey.
export function parkedCar(car){
 if(!car?.parked||car.released||car.hired||!personalCar(car.spec)&&car.spec!=='taxi')return
 if(![car.x,car.z,car.h,car.elev,car.v].every(Number.isFinite))return
 const q=assess('sg',car,parkingSize(car))
 if(q?.fits&&q.stopped&&q.code===car.parked)return car
}
// The roadside stop, level, direction, open front door and current call
// must all agree. The timetable alone cannot board a delayed service.
export function canEmbark(k,c,b){
 if(!k||!b?.auto||b.finished||b.empty||b.apron||b.index+1>=b.list.length)return false
 const call=b.list[b.index]
 return call?.id===k.id&&b.wait>.85&&Math.abs(c.v)<.045&&
  !!(doorMask(c)&1)&&doorProgress(c,0)>.93&&atBay(c,call)
}

// On reload a passenger may have only a fraction of a second before the
// doors close. Hold a real open stop, never a moving or manually driven bus.
export function holdOnReturn(c,b){
 return !!(b?.live&&b.parkedCar&&b.auto&&!b.finished&&b.wait>.85&&
  Math.abs(c.v)<.045&&c.open&&c.door>=.93&&atBay(c,b.list[b.index]))
}
