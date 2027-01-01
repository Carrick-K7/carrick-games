// Measurements are in device pixels, with the same FoV and walk in both paths.
import assert from 'node:assert/strict'
import {cameras} from './cameras.mjs'

export function auditFoyer({w,h,hashes,tracks,travel,signs},scale){
 assert.deepEqual([w,h,hashes.length],[1280*scale,720*scale,84])
 assert.deepEqual(signs.map(q=>q.id),['directory0','directory2'])
 for(const {panels}of signs){
  assert.equal(panels.length,2)
  for(const {x,y,w:dx,h:dy,ink,dark,range}of panels){
   assert(x>0&&x+dx<w&&y>0&&y+dy<h)
   const area=dx*dy
   assert(ink>area*.075&&ink<area*.24&&dark>area*.66&&ink+dark<=area)
   assert(range>150&&range<=255)
  }
 }
 assert.deepEqual(Object.keys(tracks),['0','2'])
 assert.equal(travel.length,2)
 const path=Object.values(cameras('portico'))
 for(const [index,rows]of Object.values(tracks).entries()){
  assert.deepEqual(rows.map(q=>q.frame),Array.from({length:25},(_,i)=>i))
  const movements=[]
  for(const door of [false,true]){
   const line=door?rows.map(q=>q.seam):rows
   const plane=door?-.011:-5.4245,x=door?0:-1.196
   const actual=line[24].px-line[0].px,expected=line[24].cx-line[0].cx
   const t=travel[index]
   assert(Math.abs(actual-(door?t.door:t.actual))<.011)
   assert(Math.abs(expected-(door?t.glassPlane:t.expected))<.011)
   assert(Math.abs(actual-expected)<(door?3.1:2)*scale)
   movements.push(actual)
   for(const [j,p]of line.entries()){
    const cam=path[2*j+index],offset=(j-12)*.07-.544
    const factor=h*.5/Math.tan(cam[6]*.5)
    assert(Math.abs(p.cx-(w*.5+(x-offset)*factor/(4.8-plane)))<.011)
    assert(Math.abs(p.px-p.cx-p.error)<.015)
    assert(Math.abs(p.error)<(door?2.4:1.65)*scale)
    assert(p.contrast>=70&&p.contrast<=255)
    assert(p.span>=(door?9:4)*scale&&p.span<=(door?22:10)*scale)
    assert(p.count>=(door?78:36)*scale**2&&p.count<=(door?195:83)*scale**2)
    if(j)assert(line[j-1].px-p.px>(door?4:1)*scale)
   }
  }
  const [address,seam]=movements
  assert(address< -95*scale&&address> -100*scale)
  assert(seam< -202*scale&&seam> -212*scale)
  assert(seam/address>2.01)
 }
 console.log('Bantian 3B',w,h,'84 pairs. B and door seam, px',travel.map(t=>[t.actual,t.door]))
}
