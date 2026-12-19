// Stable inventory IDs keep earlier profiles and recorded matches usable.
export const marksmen=[5,2]
export const longarms=[0,6,1,8,7]
export const sidearms=[3,9]
export const blades=[10,11]
export const groups=[marksmen,longarms,sidearms,blades]
export const slotNames=['狙击枪','步枪 / 冲锋枪 / 机枪','手枪','刀']
export const slotShort=['狙击','长枪','手枪','近战']
export const primaries=[5,0,2,6,1,7,8]
// The recorded firearm catalog is also the manifest for the audio bank.
export const galleryItems=[...primaries,...sidearms]
export const equipment=[...galleryItems,...blades]
export const groupIndex=id=>groups.findIndex(list=>list.includes(id))
export const kitSlot=id=>slotShort[groupIndex(id)]
export const orderFor=kit=>marksmen.includes(kit)?[0,2,1,3]:[2,0,1,3]
export function loadout(c={}){
 const kit=primaries.includes(c.kit)?c.kit:0
 const opposite=marksmen.includes(kit)?longarms:marksmen
 return {kit,alternate:opposite.includes(c.alternate)?c.alternate:opposite[0],
  sidearm:sidearms.includes(c.sidearm)?c.sidearm:sidearms[0],
  blade:blades.includes(c.blade)?c.blade:blades[0]}
}
export function equipped(c){
 const {kit,alternate,sidearm,blade}=loadout(c)
 return marksmen.includes(kit)?[kit,alternate,sidearm,blade]:[alternate,kit,sidearm,blade]
}
// The last primary selected starts in hand. Changing either of the other
// two slots never displaces the selected pair.
export function choose(c,id){
 const group=groupIndex(id)
 if(group<0)return false
 if(group<2){
  c.alternate=equipped(c)[1-group]
  c.kit=id
 }else if(group===2)c.sidearm=id
 else c.blade=id
 return true
}
export function cycleChoice(c,group,step=1){
 const items=groups[group]
 return items[(items.indexOf(equipped(c)[group])+Math.sign(step)+items.length)%items.length]
}
export const hotKey=['slot1','slot2','slot3','slot4']
export const nextKey=(r,dir)=>hotKey[(r.slotOrder.indexOf(r.slot)+Math.sign(dir)+4)%4]
export const knifeTime={duration:.53,contact:.19,inspect:1.46}
