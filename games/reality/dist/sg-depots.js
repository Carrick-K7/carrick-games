// Default public access near depots. The published trip keeps its empty
// endpoints for dispatch. A specific route takes priority over the default
// (services 32 and 145 board at 11189 instead of 11381).
export const depotAccess={'44989':'44069','22609':'22191','84299':'84431','11379':'11381'}
export const depot=id=>Object.hasOwn(depotAccess,id)
export function lastPublic(stop,next){
 return stop&&next&&depot(next.id)&&!depot(stop.id)
}
export function depotGate(t){
 const from=t?.list[0],to=t?.list.at(-1)
 if(!from||!to)return null
 return (depot(from.id)&&t.at<t.list[1].d-.1||depot(to.id)&&t.at>t.list.at(-2).d+.1)?
  '车场不办理上下客，请在沿街车站下车':null
}
