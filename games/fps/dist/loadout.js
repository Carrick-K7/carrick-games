// Stable inventory IDs keep earlier profiles and recorded matches usable.
export const marksmen=[5,2,18,19]
export const longarms=[0,13,14,15,6,1,8,16,17,7,20]
export const sidearms=[3,9]
export const blades=[10,11]
export const secondaries=[...marksmen,...sidearms]
export const groups=[longarms,secondaries,blades]
export const slotNames=['步枪 / 冲锋枪 / 机枪','狙击枪 / 射手步枪 / 手枪','刀']
export const slotShort=['主武器','副武器','近战']
export const primaries=[5,0,2,6,1,7,8,13,14,15,16,17,18,19,20]
// Keep gallery and equipment selections separate from the vehicle and RPG.
export const galleryItems=[...primaries,...sidearms]
export const equipment=[...galleryItems,...blades]
export const groupIndex=id=>groups.findIndex(list=>list.includes(id))
export const kitSlot=id=>slotShort[groupIndex(id)]
export const orderFor=()=>[0,1,2]
export function loadout(c={}){
 // Older saves stored the last selected rifle or sniper in kit and its
 // counterpart in alternate. Keep both preferences when pairing with a pistol.
 const swap=marksmen.includes(c.kit)
 const primary=swap?c.alternate:c.kit,sniper=swap?c.kit:c.alternate
 const kit=longarms.includes(primary)?primary:longarms[0]
 const pistol=sidearms.includes(c.sidearm)?c.sidearm:sidearms[0]
 const secondary=secondaries.includes(c.secondary)?c.secondary:swap?sniper:pistol
 const alternate=marksmen.includes(secondary)?secondary:marksmen.includes(sniper)?sniper:marksmen[0]
 const sidearm=sidearms.includes(secondary)?secondary:pistol
 return {kit,secondary,alternate,sidearm,blade:blades.includes(c.blade)?c.blade:blades[0]}
}
export function equipped(c){
 const {kit,secondary,blade}=loadout(c)
 return [kit,secondary,blade]
}
export function choose(c,id){
 const group=groupIndex(id)
 if(group<0)return false
 const selection=loadout(c)
 if(group===0)selection.kit=id
 else if(group===1){
  selection.secondary=id
  if(marksmen.includes(id))selection.alternate=id
  else selection.sidearm=id
 }else selection.blade=id
 Object.assign(c,selection)
 return true
}
export function cycleChoice(c,group,step=1){
 const items=groups[group]
 return items[(items.indexOf(equipped(c)[group])+Math.sign(step)+items.length)%items.length]
}
export const hotKey=['slot1','slot2','slot3']
export const nextKey=(r,dir)=>hotKey[(r.slotOrder.indexOf(r.slot)+Math.sign(dir)+hotKey.length)%hotKey.length]
export const knifeTime={duration:.53,contact:.19,inspect:2.24,drawCatch:.63,drawEnd:.79}
