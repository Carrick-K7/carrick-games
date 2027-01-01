import {glovePad,gloveFinger,gripRib} from './glove-shape.mjs'
import {relaxPanel} from './panel-uv.mjs'
import {imported} from './props/import.mjs'
import {studio,supplied} from './props/studio.mjs'
import {portrait} from './portrait.mjs'
import {Sculpt,reliefChart,PI,TAU,cos,sin,abs,sp,min,max,mix} from './mesh.mjs'
// Carrick FPS kit: all dimensions are in local sculpt units.
// Variants share styling, while silhouettes and camera apertures are distinct.
const pair=[-1,1]
function finish(g){
 for(const p of g.parts.values()){
  for(let j=0;j<p.v.length;j+=11)for(let i=0;i<3;i++)p.v[j+i]*=.001
  for(let j=0;j<p.pieces.length;j+=8)for(let i=0;i<4;i++)p.pieces[j+i]*=.001
 }
 g.radius=.052;return g
}
export function buildProp(id,l=2){
 const original=()=>portrait(id,l)
 return finish(supplied(id)?studio(id,l,original):id===0||id===5?imported(id,l,original):original())
}
export function hands(stance,l=2){
 const hi=l===2,small=stance===1,g=new Sculpt('hands'+stance+'_'+l,l)
 const canvas=reliefChart(1000,2)
 const fabric=(m=.82)=>g.use('weave',[m,m*.98,m*.925],canvas)
 // Project the moulded rubber onto each face's dominant plane. Using the
 // same local scale across cuffs, knuckles and fingers anchors the grain
 // to the glove when the individual joints move.
 const rubber=reliefChart(1000,12)
 const solid=(color=0x2d2d28)=>g.use('rubber',color,rubber)
 // Sweep a continuous five-sided thread chart along the stitch. There
 // is one seam on the inside, not a new pair of UV islands on every bend.
 const seam=(points,r=.82,tint=0x857761)=>{
  const scale=.012,step=2*r*sin(PI/5)*scale,along=[0]
  let previous
  for(let i=1;i<points.length;i++){
   const delta=points[i].map((x,axis)=>x-points[i-1][axis])
   const span=Math.hypot(...delta)
   const dir=delta.map(x=>x/span)
   // At a tight fold the inner edge shortens too much for a straight
   // strip. Keep box charts there, just as on the shaped pads.
   if(previous&&dir.reduce((s,x,k)=>s+x*previous[k],0)<.5){
    solid(tint);g.tube(points,r,5)
    return
   }
   previous=dir
   along.push(along[i-1]+span*scale)
  }
  g.use('rubber',tint,{chart(vertices,faces){
   const cap=rubber.chart(vertices,faces)
   return (face,j)=>{
    if(face>=10*(points.length-1))return cap(face,j)
    const around=j%5===0&&Math.floor(face/2)%5===4?5:j%5
    return [around*step,along[Math.floor(j/5)]]
   }
  }})
  g.tube(points,r,5)
 }
 const pad=(...args)=>glovePad(g,hi,...args)
 const digit=(p,r)=>gloveFinger(g,hi,p,r)
 // The deformable sleeve has a single continuous chart. Work in the same
 // wrist basis as the rigid glove, so it can bend without shifting the cuff.
 function sleeve(w,e){
  const D=e.map((x,k)=>x-w[k]),len=Math.hypot(...D)
  const pitch=Math.atan2(D[2],D[1]),roll=Math.atan2(-D[0],Math.hypot(D[1],D[2]))
  g.setPivot(...w,pitch,0,roll)
  const basis=g.matrix.elements
  const toWorld=(x,y,z)=>w.map((v,i)=>v+x*basis[i]+y*basis[i+4]+z*basis[i+8])
  // The two seams share the panel's vertices. Tailor their cross-section
  // into the cloth so the folded edges never float, even on a long reach.
  const K=hi?38:16,sides=hi?26:12
  const welt=hi?[[.025,.48,1.03],[.045,.99,1.16],[.067,.13,.82],[.112,0,.97]]:[]
  const section=[[0,hi?-.56:0,hi?.67:.91],...welt]
  for(let j=1;j<sides;j++)section.push([TAU*j/sides,0,1])
  for(const [a,r,l] of welt.slice().reverse())section.push([TAU-a,r,l])
  section.push([TAU,...section[0].slice(1)])
  const N=section.length-1
  const surface=(a,t,offset=0)=>{
   const h=35+t*(len-18)
   const q=sin(2*a+h*.172)+sin(3*a-h*.077),d=sin(a*6+h*.05)
   const r=(50+35*t**.54)*(1+.032*sin(h*.19)+.045*sin(h*.108))*(1+.038*q+.018*d)+offset
   const y=h+4.3*sin(a*3+t*8)+1.8*sin(a*2+t*27)
   const p=toWorld(1.4*cos(t*12)+r*sp(cos(a),.92),y,r*.92*sp(sin(a),.92))
   p.uv=[a/TAU,y*.00225]
   return [p,.99+.065*q+.045*d]
  }
  g.restore()
  g.use('cloth',[.989,.98,.925],p=>p.uv)
  const pts=[],tri=[],lights=[]
  for(let k=0;k<=K;k++)for(let j=0;j<=N;j++){
   const [angle,r,shade]=section[j]
   const [p,light]=surface(angle-2.155,k/K,r)
   const a=pts.length,b=a+N+1
   pts.push(p);lights.push(light*shade)
   if(k<K&&j<N)tri.push([a,b,a+1],[a+1,b,b+1])
  }
  const sheet=relaxPanel(pts,tri,undefined,N)
  pts.forEach((p,i)=>p.uv=sheet[i])
  g.poly(pts,tri,null,lights,N)
  g.setPivot(...w,pitch,0,roll)
  // Leather gusset, fabric overlap and a fastened wrist tab.
  solid(0x292923)
  g.loft([[-33,0,0,38,29],[-10,0,0,42,35],[34,0,0,46,43]],hi?19:10,.85)
  fabric(1.12)
  g.loft([[24,0,0,46,41],[30,0,0,56,54],[45,0,0,60,57],[50,0,0,53,49]],hi?24:12,.86)
  fabric(.72)
  g.loft([[-4,0,0,42,38],[1,0,0,48,43],[23,0,0,49,43],[26,0,0,46,40]],hi?24:10,.86)
  solid(0x30302b)
  g.box(0,12,-42,39,21,7,hi?3:0)
  solid(0x756f5f)
  for(let j=-1;j<=1;j++)g.box(5.6*j,12,-46,2.95,10,1.2,0,[0,0,.64])
  if(hi){
   for(const h of [2,22])seam(Array.from({length:29},(_,i)=>[49*sp(cos(TAU*i/28),.86),h,43.3*sp(sin(TAU*i/28),.86)]),.65)
   // Folded tab on the outer wrist, with bound edges.
   fabric(.98);g.box(-27,12,-36,23,21,6,2,[0,.61,0])
   seam([[-39,5,-32],[-31,5,-38],[-19,5,-44]],.69)
   seam([[-39,19,-32],[-31,19,-38],[-19,19,-44]],.69)
   solid(0x594f3d)
   g.box(21,12,-39,8,18,5,2,[0,-.3,0])
   solid(0x262720)
   g.box(22,12,-41,3.6,14,3,1,[0,-.3,0])
  }
  g.restore()
 }
 g.joint('sleeveR')
 sleeve([55,-122,57],[231,-286,256])
 // On a straight stock the hand wraps over the wood while the forearm
 // drops away from the sights. Keep the back of that glove on the palm.
 const palm=small?'sleeveR':'palmR'
 g.joint(palm)
 fabric()
 g.loft([[-153,43,16,15,29],[-143,43,12,23,40],[-127,43,8,27,45],[-96,43,8,27,49],[-70,42,6,24,44],[-55,38,0,18,32],[-50,34,0,11,25]],hi?19:10,.81)
 for(let i=0;i<4;i++){
  g.joint('grip'+i)
  const h=-64-i*23
  fabric(.9)
  digit([[47,h,-21],[30,h-3,-45+i*4],[16,h-2,-50+i*5],[3,h-2,-52+i*5],[-19,h,-38+i*5],[-29,h+1,-16+i*6],[-27,h+1,-12+i*6]],[13.2,12.4,11.4,12,11.2,10.6,6])
  if(hi){
   solid();pad(62,h,-20,9,9,17,10,5)
   seam([[54,h+9,-31],[63,h+9,-19],[64,h+9,-6]])
  }
 }
 if(hi){
  g.joint(palm)
  // Segmented, low-gloss knuckle reinforcement and a bound outer seam.
  solid(0x393930)
  for(let i=0;i<4;i++)pad(67-i,-70-17*i,0,8,8,19,10,5,.68)
  seam([[61,-68,14],[66,-86,17],[65,-102,16],[61,-120,17]],.92)
 }
 if(small){
  g.joint('sleeveR')
  fabric(.92);pad(50,-109,39,25,38,28)
 }
 // The near thumb has a separate opposition pose when wrapping a round prop.
 g.joint('thumbR')
 fabric(.94)
 const rightSkin=digit([[41,-89,34],[27,-73,40],[7,-59,32],[-12,-53,16],[-28,-57,-3],[-36,-51,-31]],[23,22,19,16,14,9])
 if(small){
  fabric(.9);pad(-33,-53,-27,11,12,13)
  solid(0x343633);pad(-27,-59,-12,13,10,17)
 }
 if(hi){
  // Wrap the binding along the thumb, including the dorsal surface
  // visible when the hand opens. End the piping inside the cuff.
  solid(0x393a32)
  g.tube([2,3.3,4.5,5.4].map(row=>rightSkin(row,3.44,-2.3)),[3,6,5.6,3],7)
  for(const row of [6.45,7.22])gripRib(g,rightSkin,row,3.39)
  for(const column of [1.77,5.02])
   seam(Array.from({length:9},(_,i)=>rightSkin(i+1,column,.12)),.55,0x5e574c)
 }
 g.joint('sleeveL')
 if(small){
  sleeve([-52,-136,37],[-255,-303,248])
  fabric()
  g.loft([[-155,-54,-5,16,32],[-142,-56,-9,21,42],[-108,-59,-12,24,49],[-86,-58,-10,25,44],[-71,-58,-8,21,34],[-64,-53,-10,14,25]],hi?19:10,.77)
  fabric(.92);pad(-55,-116,29,26,34,27)
  g.joint('thumbL')
  fabric(.92)
  const pinch=digit([[-57,-102,20],[-55,-78,24],[-54,-61,10],[-47,-51,-14],[-43,-52,-36],[-40,-54,-44]],[23,22,17,15,13,8])
  fabric(.9);pad(-41,-53,-40,11,12,13)
  solid(0x343633);pad(-38,-55,-26,10,12,17)
  if(hi){
   solid();pad(-67,-74,27,9,16,13)
   solid(0x373832)
   for(const row of [5.1,5.85,6.6])gripRib(g,pinch,row,4.29)
   for(const column of [2.82,5.84])
    seam(Array.from({length:9},(_,i)=>pinch(i+1,column,.12)),.54,0x675e4f)
  }
  for(let j=0;j<4;j++){
   g.joint('digit'+j)
   const h=-78-j*21
   fabric(.94)
   digit([[-59,h,-38],[-42,h,-58],[3,h,-60],[38,h,-50],[48,h,-22]],[13,12,11,10,8])
   solid();pad(-75,h,-34,10,9,19)
  }
 }else{
  sleeve([-100,-87,48],[-378,-261,442])
  fabric()
  g.loft([[-91,-48,4,22,40],[-84,-50,0,37,56],[-74,-54,-2,43,59],[-54,-49,0,43,58],[-34,-46,3,35,50],[-21,-38,-2,22,38],[-16,-34,-2,18,28]],hi?20:11,.74)
  for(let j=0;j<4;j++){
   g.joint('digit'+j)
   const z=-45+j*25,t=j*.33
   fabric(.95)
   digit([[-60,-65,z],[-21,-69,z],[-3,-59,z-1],[15,-52,z-2],[29,-38,z-3],[33,-21-4*t,z-5],[31,-10-6*t,z-7],[26,-6-6*t,z-9]],[13,12.3,12,12,11,11,10,7.9])
   solid();pad(-51,-83,z,17,8,10.6,hi?11:7,hi?5:4)
   if(hi){
    solid(0x393a33);pad(-20,-78,z,11,4.8,9,10,5)
    seam([[-67,-84,z+10],[-43,-87,z+11],[-21,-84,z+10]])
   }
  }
  g.joint('thumbL');fabric(.91)
  const skin=digit([[-80,-65,43],[-77,-48,22],[-67,-24,-1],[-53,-9,-30],[-42,-2,-50],[-32,3,-72],[-26,3,-84],[-22,0,-90]],[28,27,24,20,17,15,12,7])
  solid();pad(-76,-18,-20,8,13,19)
  if(hi){
   solid(0x393a32)
   // Reinforcement, three flex ribs and the two edges of the panel all
   // follow the same glove mesh. Set the stitch away from the rib ends.
   g.tube([1.2,2,3,4,5,5.55].map(row=>skin(row,3.85,-3.2)),[5,7,7.7,7,5.8,4],8)
   for(const row of [6.3,7,7.7])gripRib(g,skin,row,3.78)
   for(const column of [2.34,5.21])
    seam(Array.from({length:11},(_,i)=>skin(i+1,column,.12)),.61,0x665f50)
  }
  g.joint('sleeveL')
  fabric(.57)
  g.tube([[-74,-61,43],[-56,-52,48],[-40,-47,44],[-21,-53,35]],[19,18,16,8],hi?12:7)
  if(hi){
   solid(0x393930)
   for(let i=0;i<4;i++)pad(-88,-59,-39+i*22,10,15,10,10,5,.72)
   seam([[-86,-71,-43],[-95,-74,-18],[-95,-74,14],[-86,-74,32]],1.02)
   seam([[-83,-45,54],[-68,-39,61],[-48,-34,53],[-33,-37,48],[-22,-47,42]])
   seam([[-81,-52,60],[-67,-51,66],[-48,-49,64],[-31,-52,54],[-21,-60,42]])
  }
 }
 return finish(g)
}

// A fictional enamelled game prop. One silhouette for both camera layers.
export function tossedProp(l){
 const hi=l===2,n=hi?48:12,g=new Sculpt('tideBall'+l,l)
 g.flatEnds=true
 g.relief=12
 const project=reliefChart(1000,g.relief)
 const enamel=c=>g.use('shellac',c,project)
 const steel=c=>g.use('edge',c,project)
 const painted=c=>g.use('painted',c,project)
 // A continuous cast shell. The stepped seams follow its radius rather
 // than floating separate flat blocks above the silhouette.
 const curve=(rows,light)=>g.loft(rows.map(([y,r])=>[y,0,0,r,r]),n,1,light)
 // Lightly mottled enamel, rolled lip and two sand-coloured bands.
 // Keep the exterior radius on the palm side fixed through every pose.
 const profile=[[-52,13],[-51,20],[-46,29],[-40,34],[-31,39],[-17,42],[-5,43],[-1,42.5],
  [2,42.5],[7,43],[20,40.3],[28,37],[35,31.5],[41,23],[43,17]]
 enamel(0x727c50)
 curve(profile,(a,k)=>[1,0,.966+.036*cos(a*5+k*.49)+.029*sin(a*11-k)+.021*cos(13*a-k*.71)])
 painted(0x363e31);curve([[-3.3,42.76],[-2.5,43],[2,43],[2.9,42.7]])
 enamel(0x606947);curve([[-2.6,42.7],[-1.94,43.78],[-1.55,44],[.66,44],[1.18,43.78],[1.8,42.8]])
 painted(0xb29653);curve([[16,41.16],[16.33,41.39],[20,40.67],[20.42,40.21]])
 painted(0x454e38);curve([[40,22],[42,20],[44,20],[46,18]])
 steel(0x777969);curve([[45,17],[47,18],[50,17],[51,13]])
 if(hi){
  // Follow the curved body with thin stencilled paint. No extruded
  // letters casting little shadows or floating over the lower part.
  const radius=y=>{
   const j=profile.findIndex(row=>row[0]>y),[a,r]=profile[j-1],[b,s]=profile[j]
   return mix(r,s,(y-a)/(b-a))
  }
  painted(0xc0ae73);curve([[22.3,39.34],[22.58,39.53],[23.24,39.26],[23.56,38.98]])
  enamel(0x434b32);curve([[37,29.4],[37.54,28.5],[38.21,27.47]])
  steel(0x9b9475);curve([[.47,43.85],[.62,44.13],[.92,44.05],[1.24,43.65]])
  for(let i=0;i<12;i++){
   if(i%6===3)continue
   const a=TAU*i/12
   const row=y=>[(radius(y)-.25)*cos(a),y,(radius(y)-.25)*sin(a)]
   enamel(0x667248)
   g.tube([-42,-40,-31,-17,-6,-5].map(row),[.24,.6,.76,.76,.63,.23],7)
  }
  for(const s of [-1,1]){
   const ink=(cx,cy,w,h,shear=0)=>{
    const points=[],tris=[],n=Math.ceil(w/2),m=Math.ceil(h/2)
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
     const v=j/m-.5,y=cy+v*h,x=s*(cx+w*(i/n-.5)+v*shear),r=radius(y)+.089
     points.push([x,y,s*Math.sqrt(r*r-x*x)])
     if(i&&j){
      const k=points.length-1
      tris.push([k-n-2,k-n-1,k],[k-n-2,k,k-1])
     }
    }
    g.poly(points,tris)
   }
   painted(0xcabf8e)
   for(let j=-1;j<=1;j++)ink(j*5,-13,2.65,10,4)
   painted(0xaba47b)
   for(let j=0;j<3;j++)ink(1.5*j,-22-j*2.8,15-j*3,1.1)
   for(let j=0;j<5;j++)ink(j*2.25-4.5,9.7,1.34,j%2?2.2:3.6)
  }
 }
 // Folded strip and independent ring retain the authored pull animation.
 enamel(0x626852);g.box(0,55,0,32,14,24,3)
 steel(0x8b9087)
 g.panel(2,0,17,[[-17,62],[-15,67],[31,67],[43,50],[50,28],[49,-10],
  [45,-15],[44,26],[37,48],[28,61]],1.25)
 if(hi){
  steel(0x54564e)
  for(const s of [-1,1])g.tube([[-9,64,s*8],[29,64,s*8],[40,49,s*8],[47,28,s*8],[47,-8,s*8]],1.27,6)
  for(const z of [-4,4])g.pin([-8,67,z],[21,67,z],1,6)
 }
 painted(0x33362f)
 g.pin([3,56,-14],[3,56,14],5,hi?16:8)
 steel(0xb6a375);g.pin([3,56,-15],[3,56,15],2.6,hi?12:7)
 g.joint('ring')
 steel(0xb7b9ae)
 const steps=hi?48:14
 g.tube(Array.from({length:steps+1},(_,i)=>[-33+16*cos(TAU*i/steps),56+16*sin(TAU*i/steps),12]),2.35,hi?12:5)
 g.pin([-17,56,12],[0,56,12],1.8,6)
 if(hi){
  steel(0xa49c88)
  g.tube(Array.from({length:13},(_,i)=>[-33+15.7*cos(TAU*i/45),56+15.7*sin(TAU*i/45),14.3]),1.3,6)
 }
 return finish(g)
}
