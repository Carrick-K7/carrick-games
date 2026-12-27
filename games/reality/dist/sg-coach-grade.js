// Long coaches straddle adjacent grades at the beginning and end of a
// ramp. Follow the supporting axle line, staying on the same deck even
// where an unrelated road crosses directly above or below the vehicle.
import {coachAxles} from './sg-coaches.js'
import {db,drivingDeck} from './sg-net.js'
const {abs,sin,cos,atan2,max,min}=Math
export function supportCoach(c,x,z,h,deck,model=c.model,automatic=false){
 const s=deck?.s
 if(!s||!db.roads[s[0]].deck)return
 const u=sin(h),v=-cos(h),along=u*s[3]+v*s[4],grade=(s[7]-s[6])*along/s[5]
 // An automatic service may intentionally follow an interpolated profile
 // between two diverging ramps. Do not switch to the other ramp at a fork.
 const blend=automatic?min(1,2-max(abs(c.pitch-grade)/.04,abs(c.elev-.072-deck.elev)/.08)):1
 if(blend<=0)return
 const pos=(x-s[1])*s[3]+(z-s[2])*s[4]
 function contact(d){
  const y=deck.elev+d*grade
  if(pos+d*along>=0&&pos+d*along<=s[5])return y
  const q=drivingDeck(x+d*u,z+d*v,y,h,s)
  if(!q||abs(q.elev-y)>.3||abs(q.s[3]*u+q.s[4]*v)<.9)return y
  return q.elev
 }
 const axles=coachAxles(model??'B9TL'),f=-axles[0],r=axles.at(-1)
 const front=contact(f),rear=contact(-r)
 let rise=(front-rear)/(f+r)
 // Let the two springs of a rear bogie share the deflection over a crest.
 if(axles.length>2)rise=(2*front-rear-contact(-axles[1]))/(2*f+r+axles[1])
 c.pitch+=(atan2(rise,1)-c.pitch)*blend
 c.elev+=(.073+front-rise*f-c.elev)*blend
}
