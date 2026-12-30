// Validate the B3 travel against two possible physical depths, and
// separately require useful detail at every berth, not just the pilot.
import assert from 'node:assert/strict'
export function checkInterchange(measured,take){
 const {w,h,regions,bands,panels,travel}=measured,scale=w/1280
 const names=Object.keys(take)
 assert.deepEqual(regions.map(r=>r.id),names)
 assert.deepEqual(panels.map(r=>r.id),names.filter(s=>/-(sign|line|seat|high|bend|throat|paving)-/.test(s)))
 assert.deepEqual(bands.map(r=>r.id),names.filter(s=>s.startsWith('sweep')))
 assert.deepEqual([regions.length,panels.length,bands.length],[187,113,50])
 for(const {id,changed,clipped}of regions){
  assert(changed>w*h*.015&&changed<=w*h,id)
  assert(clipped>=0&&clipped<w*h*.006&&clipped<changed*.025,id)
 }
 for(const {id,samples}of panels){
  const [old,p]=samples
  assert(samples.length===2&&old.n===p.n&&p.n>w*h*.023,id)
  for(const {n,ink,light,mean,dev,edge}of samples){
   assert(ink+light<=n&&ink>=0&&light>=0&&mean>=0&&mean<=255&&dev>=0&&edge>=0,id)
  }
  if(id.includes('-sign-')){
   assert(p.ink>.25*p.n&&p.light>.014*p.n&&p.dev>32&&p.edge>.82,id)
  }else if(id.includes('-line-')){
   assert(p.ink>.25*p.n&&p.light>.022*p.n&&p.dev>42&&p.edge>2,id)
  }else if(id.includes('-seat-')){
   assert(p.dev>23&&p.edge>3.5,id)
  }else if(id.startsWith('from-paving-')){
   assert(p.mean>92&&p.dev>10&&p.edge>.9,id)
  }else{
   assert(p.light>.008*p.n&&p.ink>.09*p.n&&p.dev>19&&p.edge>.36,id)
  }
 }
 const f=h*.5/Math.tan(.868*.5),dist=1.79,step=.064*f/dist
 assert.deepEqual(travel.map(t=>t.mode),[0,2])
 for(const {mode,measured:shift,near,next}of travel){
  const path=bands.filter(r=>take[r.id][5]===mode)
  assert.equal(path.length,25)
  for(const [i,r]of path.entries()){
   const x=w/2+(12-i)*step,y=h/2
   assert.equal(r.mode,mode)
   assert.equal(take[r.id][6],.868)
   assert(r.n>135*scale*scale&&r.n<445*scale*scale,r.id)
   assert(Math.abs(r.px-x)<.006&&Math.abs(r.py-y)<.006,r.id)
   assert(Math.abs(r.x-x)<1.35*scale&&Math.abs(r.y-y)<.8*scale,r.id)
   if(i)assert(Math.abs(path[i-1].x-r.x-step)<1.75*scale,r.id)
  }
  assert(Math.abs(path[0].x-path.at(-1).x-shift)<.006)
  assert(Math.abs(near-24*step)<.006&&Math.abs(next-f*1.536/3.25)<.006)
  assert(Math.abs(shift-near)<1.5*scale&&shift>next*1.8)
 }
 console.log('Boon Lay',w,h,regions.length,'pairs',panels.length,'contrast checks',travel.map(t=>t.measured),'px')
}
