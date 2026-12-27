// Opaque cosmetic silhouettes, sculpted in the hand rig's arbitrary local space.
// The shapes have no internals. The joint groups are animation handles only.
import {Sculpt,PI,TAU,cos,sin,abs} from './mesh.mjs'
import {mark} from './marking.mjs'
export function portrait(id,l){
 const g=new Sculpt('gear'+id+'_'+l,l),hi=l===2,S=[-1,1],N=hi?24:10
 const seed=id*.451
 const project=([x,y,z],n)=>abs(n[2])>.85?[x*.003+seed,y*.005]:[z*.0025+seed,(y+x*.43)*.0047+seed*.17]
 const ink=(k=1)=>g.use('blued',[.302*k,.339*k,.367*k],project)
 const black=(k=1)=>g.use('blued',[.144*k,.16*k,.17*k],project)
 const edge=(c=0x747673)=>g.use('edge',c)
 const wood=(k=1)=>{
  const [r,b,c]=({0:[.702,.457,.31],1:[.525,.421,.323],3:[.564,.387,.229],5:[.585,.356,.237],6:[.479,.334,.256],7:[.553,.361,.249]})[id]||[.68,.404,.23]
  return g.use('walnut',[r*k,b*k,c*k],([x,y,z],n)=>abs(n[2])>.85?[x*.0033+seed,y*.0041+seed*.4]:[z*.00161+seed*.72+x*.0009,(y+.17*x)*.0037+z*.00016+seed*.234])
 }
 const matt=(c=0x686947)=>g.use('shellac',c,project)
 const bright=(k=1)=>g.use('blued',[.773*k,.817*k,.82*k],project)
 // A full two-step bevel costs 300 faces. Thin stamped lines should
 // read as lines at field distance, not hundreds of subpixel highlights.
 const shaped=[2,7,8,9].includes(id)
 const cub=(x,y,z,w,h,d,r=2,tilt=0)=>g.box(x,y,z,w,h,d,shaped&&!hi&&r<2?0:r,[tilt,0,0],hi&&(!shaped||r>2)?2:1)
 const rib=(x,y,z,w,h,d,r,tilt=0)=>g.box(x,y,z,w,h,d,hi?r:0,[tilt,0,0],1)
 const film=(a,w,x=0,e=2)=>g.panel(0,x,w,a.map(([z,y])=>[y,z]),e)
 const wire=(a,r,n=hi?10:6)=>g.tube(a,r,n)
 const dot=(x,y,z,r,h=2.1)=>g.pod(x,y,z,h,r,r,hi?14:8,hi?8:4,.8)
 const trim=(a,end=0)=>{if(hi)for(const side of S)for(const [x,y,z,r=4]of a){
  ink(.73);dot(x*side,y,z,r+.9)
  edge(end||0x797c79);dot((x+1.23)*side,y,z,r*.83,1.3)
  black();cub((x+2.42)*side,y,z,.56,1,r*1.23,.13,sin(z)*1.52)
 }}
 // A sequence of painted cross-sections, interpolated along the screen silhouette.
 function sculpt(rows,p=.66,x=0,smooth=false){
  const a=[]
  rows.forEach((v,i)=>{
   const [z,top,low,w,e=p]=v
   if(smooth&&i){
    const prev=rows[i-1],h=z-prev[0]
    // Shape-preserving Hermite tangents prevent flat spots on long curves
    // and overshoot around tight transitions.
    const slope=(a,b,j)=>((b[j]??p)-(a[j]??p))/(b[0]-a[0]||1)
    const tangent=(k,j)=>{
     if(!k)return slope(rows[0],rows[1],j)
     if(k===rows.length-1)return slope(rows[k-1],rows[k],j)
     const m=slope(rows[k-1],rows[k],j),n=slope(rows[k],rows[k+1],j)
     return m*n<=0?0:2*m*n/(m+n)
    }
    for(const t of hi?[.25,.5,.75]:[.5]){
     const b=prev.map((u,j)=>!j?u+h*t:u+((v[j]??p)-u)*t*t*(3-2*t)+h*t*(1-t)*((1-t)*tangent(i-1,j)-t*tangent(i,j)))
     a.push([b[0],x,-(b[1]+b[2])/2,b[3],(b[1]-b[2])/2,b[4]??p])
    }
   }
   a.push([z,x,-(top+low)/2,w,(top-low)/2,e])
  })
  g.loft(a,N,p,(_,i)=>[1,0,.989+.011*cos(i*.85)],([x,z,y])=>[x,-y,z])
 }
 const sweep=(y,outline,x=0,n=N)=>g.tube(outline.map(([z])=>[x,y,z]),outline.map(a=>a[1]),n)
 const band=(y,z,r,v=5,x=0)=>sweep(y,[[z-v*.5,r-1.45],[z-v*.5+.9,r],[z+v*.5-.9,r],[z+v*.5,r-1.45]],x)
 const arch=(z,y,r,from=0,to=TAU,w=2.3,x=0)=>wire(Array.from({length:hi?29:15},(_,i)=>{
  const a=from+(to-from)*i/(hi?28:14)
  return [x+cos(a)*r,y+sin(a)*r,z]
 }),w)
 const line=(x,a,w=1.5)=>wire(a.map(([z,y])=>[x,y,z]),w)
 function scroll(z,y,w,h){
  ink(.72)
  line(0,[[z,y],[z-3,y-h*.62],[z-10,y-h*.91],[z-21,y-h],[z-w*.8,y-h],[z-w+3,y-h*.82],[z-w,y-h*.47],[z-w,y]],4.1)
  ink(1.25);line(0,[[z-w*.41,y+3],[z-w*.29,y-h*.29],[z-w*.31,y-h*.55],[z-w*.42,y-h*.7]],3)
 }
 function ridge(z,y,size=1,halo=false){
  ink(.87)
  film([[z-11,38],[z-8,y-13],[z+4,y-10],[z+19,35]],15*size)
  cub(0,y-15,z,22*size,9,12,2)
  if(halo)arch(z,y-3,12*size,0,TAU,2.1*size)
  else for(const s of S)wire([[8*s*size,y-17,z],[11*s*size,y-9,z],[14*s*size,y+1,z]],3*size)
  const tip=id===5||id===7?4.15:id===6||id===2?3.7:3.25
  black(1.3);cub(0,y-9,z,tip,14,4,.68)
  edge(0x948f84);cub(0,y-2.5,z,tip-.12,1.6,3.9,.32)
 }
 function crown(z,y,w=33,h=9){
  const gap=({0:5,1:4.2,7:6.1,8:3.6,3:4.65,9:5})[id]
  const ledge=id===3?7:id===8?8:10
  ink(.82);cub(0,y-ledge-5,z,w,10,22,2)
  const radius=id===1?2.1:id===7?1.7:.8
  for(const s of S){
   const x=(w/2+gap)*.5*s
   ink(id===9?.65:.94);cub(x,y-h*.5-.25,z,w*.5-gap,h,10,radius)
   if(id===7||id===0){
    black(1.58);wire([[s*gap,y-1,z+4],[s*(w*.5-2),y-1,z+4]],.88)
    if(hi)for(let j=0;j<3;j++)wire([[s*(gap+.3),y-3-j*1.65,z+5],[s*(w*.5-2),y-3-j*1.65,z+5]],.32)
   }
   if(id===1||id===8){
    ink(.86);cub(s*w*.5,y-11,z-2,3,14,16,1)
    ink(1.12);dot(s*(w*.5+1),y-12,z-2,4,2.4)
   }
  }
  trim([[w*.5,y-16,z,4]])
 }
 function finishFace(y,z,r){
  ink(.85);band(y,z+4,r+1,7)
  black(.22);band(y,z,r*.75,2.9)
 }
 function ribbon(x,a){
  if(!hi)return
  for(const s of S){
   edge(0x574638);line(s*x,a,1.6)
   black(1.1);line(s*(x+.77),a.map(([z,y])=>[z,y-1.7]),1.4)
  }
 }
 function lens(h,large){
  const x=large?0:-7,scale=large?1:.72
  const ring=(z,r,n)=>band(h,z,r,n,x)
  ink(.72)
  sweep(h,large?[[-318,30],[-313,32],[-252,32],[-244,30],[-199,17],[-189,16],[4,16],[19,22],[34,23],[87,23],[93,21]]:
   [[-205,15],[-201,16],[-186,16],[-185,13],[21,13],[24,15],[51,15],[57,13]],x)
  for(const [z,r,n]of(large?[[-309,33,9],[-264,33,12],[-117,19,31],[27,25,21],[64,24,28],[90,24,8]]:[[-192,16,8],[-81,16,22],[38,15.5,7],[53,16,7]])){
   black(1.42);ring(z,r,n);if(hi||!large){ink(1.21);ring(z-n*.5+1,r+.25,2.1)}
  }
  const z=large?-105:-81,R=large?18:13
  ink(.72);cub(x,h,z,R*2.3,R*2.15,R*2.16,5)
  for(const s of [0,1,-1]){
   const point=d=>[x+s*d,h+(1-abs(s))*d,z]
   black(1.48);wire([point(R-4),point(R+3),point(R+5),point(R+16),point(R+18)],[R*.76,R*.76,R,R,R*.85],N)
   if(hi)for(let i=0;i<32;i++){
    const A=TAU*i/32,off=cos(A)*R
    ink(i%3===0?1.19:.84)
    const b=point(R+6);b[0]+=off*(1-abs(s));b[1]+=off*s;b[2]+=sin(A)*R
    wire([b,[b[0]+s*8,b[1]+(1-abs(s))*8,b[2]]],.84,5)
   }
  }
  for(const at of large?[-171,-34]:[-149,-20]){
   ink(.85);cub(x,h-31,at,34,35,27,4)
   ring(at,large?21:17,19)
   edge(0x595f60);ring(at+8,large?21.4:17.5,2.5)
   if(large){
    // Separate saddle, raised cheeks and clamp silhouette. Everything
    // belongs to the stock optic so the whole cradle leaves together.
    black(1.05);film([[at-23,69],[at-18,78],[at-10,81],[at+11,81],[at+22,74],[at+22,68]],42,0,1.4)
    for(const s of S){
     ink(.92);rib(s*18,h-12,at,10,22,19,2.2)
     ink(1.24);rib(s*19,h-1,at,13,5,21,1)
     if(hi){
      black(1.31);rib(s*19,h-4.6,at,11,2,21,.4)
      for(const j of S)wire([[s*22,h-1,at+j*6],[s*22,h+3,at+j*6]],2,8)
     }
    }
    trim([[21,h-34,at,4]])
   }
  }
  const end=large?94:57,r=large?19:11
  black();ring(end,r+2,4)
  // A shallow curved surface reflects the same horizon as the harbour.
  // A separate dark surround gives the tinted glass a recessed appearance.
  ink(.77);ring(end+2.75,r+.6,2.1)
  black(.84);ring(end+3.38,r-.42,1.1)
  g.use('coating',large?0x164861:0x423937)
  g.pod(x,h,end+3.91,r-1.21,r-1.21,r*.215,hi?36:18,hi?18:10)
  if(hi){
   // Fine alternating paint and unpainted ridges break up a smooth outline.
   for(let i=0;i<(large?38:29);i++){
    const a=i*TAU/(large?38:29)
    const R=large?24.16:15.61,Z=large?64:38
    ink(i%2?.59:.83);wire([[x+R*cos(a),h+R*sin(a),Z-(large?10:2)],[x+R*cos(a),h+R*sin(a),Z+(large?10:2)]],large?.63:.49,5)
   }
   for(const s of [1,-1]){
    edge(0x8a877c);wire([[x+s*(r+.84),h+.5,end-2],[x+s*(r+.84),h+.5,end+3]],.51,5)
   }
   if(large)for(let i=0;i<48;i++){
    const a=i*TAU/48
    ink(i%2?1.09:.78);wire([[25*cos(a),h+25*sin(a),20],[25*cos(a),h+25*sin(a),35]],1,5)
   }
  }
 }
 function accent(y,z){
  g.joint('slide')
  ink(1.26);sweep(y,[[z-110,10],[z-39,11],[z+5,11],[z+11,13],[z+17,12]])
  ink(.84);band(y,z+8,13,6)
  ink(1.16);wire([[8,y,z],[33,y+1,z+9],[47,y-14,z+14],[55,y-23,z+23]],6)
  ink(.82);g.pod(56,y-24,z+23,12,11,15,N,hi?14:7)
  g.joint('body')
 }
 function meshInlay(x,y,z,cols,rows,dy,dz){
  if(!hi)return
  for(const s of S)for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const a=y+j*dy,b=z+i*dz+j*dy*.3
   ink(.62);g.pod(x*s,a,b,.88,dy*.32,dz*.4,9,5,.89)
  }
 }
 function stripe(x,marks,col=0x656663){
  if(!hi)return
  edge(col)
  for(const s of S)for(const [z,y,dy=0,d=12] of marks)line(x*s,[[z,y],[z+d,y+dy]],.61)
 }
 function sidePaint(x,y,z,w,h,c=.74){
  ink(c)
  for(const s of S)cub(x*s,y,z,2,h,w,1)
 }
 function lines(z,y,d,sz=1){
  if(!hi)return
  for(const s of S)for(let i=0;i<8;i++){
   edge(i%4?0x78766d:0xa5a496)
   cub(s*sz*(i%4?8:6.5),y,z+i*d,(i%4?4:7)*sz,.74,1,.19)
  }
 }
 function upright(z,y,r=11){
  ink(.89);sweep(y,[[z-18,r],[z-16,r+2],[z+8,r+2],[z+14,r]],0)
  trim([[r+2,y,z,3]])
 }
 function fins(z,y,w,h,step,n){
  for(let i=0;i<n;i++){
   ink(.53);cub(0,y,z+i*step,w,h,step*.4,1.2)
  }
 }

 if(id===5||id===6){
  const red=id===5
  wood();sculpt(red?[
   [-609,24,1,12],[-595,27,-5,16],[-463,26,-14,21],[-273,25,-22,25],[-214,26,-27,26],[-116,26,-28,26],[-32,20,-26,23],[12,12,-32,21],[46,4,-45,20],[79,6,-62,21],[112,10,-71,23],[183,6,-88,25],[296,-5,-122,26],[306,-9,-120,23]]:
   [[-676,21,2,12],[-646,25,-9,17],[-538,23,-10,18],[-503,26,-15,22],[-369,28,-24,24],[-242,27,-30,29],[-139,24,-31,29],[-39,21,-25,25],[3,17,-27,24],[31,7,-59,23],[58,2,-69,26],[77,6,-63,25],[113,19,-68,25],[197,14,-81,27],[294,4,-109,28],[303,0,-109,25]],.71,0,true)
  wood(red?.91:1.22)
  sculpt(red?[[-606,32,19,12],[-594,39,19,16],[-347,44,18,21],[-283,47,16,22],[-261,43,13,21]]:[[-670,33,15,15],[-657,46,15,17],[-521,49,15,20],[-498,48,14,21],[-366,48,16,23],[-219,49,19,24]],.79)
  ink(.78);sweep(28,[[-773,10],[-766,11],[-643,12],[-578,12]])
  if(!red){ink();sweep(6,[[-731,11],[-715,14],[-670,14],[-653,12]]);cub(0,16,-713,27,40,28,9)}
  finishFace(28,-773,10)
  for(const [z,w,y,h] of red?[[-575,18,15,23],[-347,22,15,28]]:[[-649,21,16,30],[-505,24,15,36],[-245,27,9,40]]){
   ink(.94);sculpt([[z-6,y+h-2,y-h+2,w-1],[z-5,y+h,y-h,w],[z+6,y+h,y-h,w],[z+7,y+h-2,y-h+3,w-1]],.73)
   trim([[w,y-6,z,3]])
  }
  if(red){
   ink(.93);sweep(29,[[-296,16],[-270,17],[-255,20],[-210,20],[-193,18],[-72,18],[-65,20],[-28,20],[-21,16],[4,12]])
   cub(0,36,-266,36,34,65,5)
   ink(1.12);cub(0,54,-268,25,6,58,1.9);lines(-291,57,6)
   edge(0x898c87);sweep(30,[[-176,16],[-91,16],[-82,17],[-54,17]])
   ink();film([[-196,25],[-180,61],[-33,55],[-11,4],[-116,-4],[-183,4]],11,-23,2)
   black(1.3);cub(-29,24,-104,4,22,116,6)
   ink(1.16);cub(-31,18,-115,4,8,111,3)
   for(const z of [-155,-67]){ink(1.08);dot(-31,24,z,6,3);black(1.61);cub(-34,24,z,1,1.4,8,.55,z)}
   accent(30,-23);g.joint('factoryLens');lens(84,false);g.joint('body')
   // Tangent rear leaf and relieved notch, visible with the original optic removed.
   ink(.76);cub(0,57,-246,27,5,16,1.2)
   for(const s of S){
    black(1.62);cub(s*9.2,61,-243,9.5,9,8,.95)
    ink(1.08);wire([[s*3,58,-241],[s*6.5,64.4,-241],[s*13,64.4,-241]],1.1)
   }
   ridge(-731,67,.97,true)
   ribbon(23,[[-421,11],[-337,10],[-246,6]])
   for(const s of S){black(1.24);cub(24*s,-35,230,4,11,42,2);ink(.73);cub(26*s,-35,229,2,6,32,2)}
  }else{
   ink(.84);sculpt([[-225,40,12,20],[-201,48,11,25],[-173,45,9,27],[-71,42,11,27],[-56,49,11,27],[-19,48,11,24],[18,36,10,19],[27,24,5,14]],.58)
   black();cub(0,44,-138,32,6,99,3)
   ink(1.15);cub(0,47,-115,26,7,57,3)
   // Open sight picture in both meshes. Keep the bridge below the aperture
   // and the crown of the post a fraction under the optical axis.
   for(const s of S){ink(.88);cub(19*s,48,-146,7,7,125,3);cub(21*s,54,-29,9,32,46,4)}
   ink(.81);wire([[-32,43,-31],[32,43,-31]],11,N)
   ink(.78);cub(0,53,-31,17,10,10,2)
   black(1.48);arch(-31,69,13,0,TAU,2.55)
   ink(1.15);arch(-29.3,69,13.45,0,TAU,.84)
   for(const s of S){ink(.82);dot(33*s,48,-31,16,5);ink(1.14);dot(37*s,48,-31,9,2)}
   trim([[38,48,-31,4],[27,3,-183,4],[25,-4,-69,3]])
   ridge(-713,70.45,1.04);ribbon(23,[[-480,3],[-384,1],[-292,-1]])
  }
  ink(.75);sculpt(red?[[301,-6,-121,24],[309,-6,-122,24],[312,-8,-120,20]]:[[297,5,-111,29],[305,4,-112,27],[308,1,-109,24]],.59)
  scroll(-10,-22,80,45)
  g.joint('pack')
  ink(.74);film(red?[[-97,-16],[-94,-38],[-116,-62],[-159,-69],[-181,-34],[-190,-16]]:[[-86,-20],[-86,-35],[-157,-42],[-201,-37],[-209,-20]],red?33:42,0,4)
  ink(1.08);cub(0,red?-65:-39,red?-137:-147,red?36:44,6,red?49:105,2.6,red?-.11:0)
  g.joint('body')
 }
 if(id===0){
  wood();sculpt([[4,38,-19,22],[47,29,-25,23],[78,21,-29,22],[99,15,-32,22],[118,20,-38,24],[239,9,-91,25],[295,6,-108,26],[304,2,-106,25]],.64,0,true)
  ink(.7);sculpt([[295,6,-109,27],[302,6,-109,27],[308,3,-106,24]],.51)
  wood(.74);film([[-49,-18],[3,-14],[44,-123],[43,-134],[-6,-134],[-12,-115],[-28,-74]],42,0,5)
  ink();cub(0,-130,17,43,9,55,3,-.06)
  scroll(-34,-14,72,35)
  ink(.9);sculpt([[-260,36,-11,21],[-243,40,-20,25],[-83,40,-21,25],[12,40,-17,25],[39,38,-11,23]],.18)
  black(1.43);cub(0,28,-111,54,7,243,2)
  ink();sculpt([[-214,48,29,21],[-203,59,27,23],[-56,60,28,23],[11,54,25,23],[39,40,27,22]],.73)
  for(const z of [-158,-134,-104]){ink(.84);sculpt([[z,62,40,22],[z+3,62,40,22]],.68)}
  sidePaint(25.4,3,-170,58,14,.63);sidePaint(26,4,-169,51,10,.94)
  ink(1.14);cub(0,24,-78,54,5,68,2);cub(0,34,25,53,11,35,3)
  trim([[25,8,12,4],[25,-6,-33,4],[25,12,-84,3],[25,18,-209,4],[25,-6,-208,4],[25,9,-229,4],[22,-118,12,4]])
  stripe(25.1,[[-170,19,0,75],[-174,-14,1,87],[4,16,1,26]])
  ink(.85);sweep(20,[[-595,11],[-574,13],[-561,13],[-559,10],[-366,11],[-287,15]])
  sweep(44,[[-471,10],[-418,13],[-201,17]]);finishFace(20,-595,11)
  ink(.81);film([[-504,16],[-479,52],[-433,52],[-434,14]],25,0,4);band(20,-475,17,25)
  film([[-237,19],[-261,61],[-200,73],[-162,34]],43,0,4)
  wood(1.02);sculpt([[-419,30,-10,19],[-404,31,-22,25],[-367,32,-27,27],[-305,32,-26,27],[-255,33,-21,25],[-239,30,-15,23]],.61)
  wood(.91);sculpt([[-414,51,30,17],[-399,59,30,20],[-293,57,30,21],[-260,54,30,19]],.71)
  for(const s of S){
   ink(.79);cub(20*s,32,-337,4,6,152,2)
   for(let i=0;i<3;i++){black();cub(21*s,35,-299-40*i,4,7,23,2.8)}
  }
  ribbon(26,[[-382,1],[-351,0],[-293,0]])
  for(const z of [-418,-251]){ink();sculpt([[z,53,-15,24],[z+9,53,-15,24]],.56)}
  ink();cub(0,66,-199,31,13,69,4,-.079)
  lines(-224,72,5);crown(-172,81,32,9);ridge(-550,82.4,.89)
  ink(.69);band(20,-548,14,22);trim([[13,25,-549,3],[22,46,-213,4],[24,-5,-411,4]])
  g.joint('pack')
  const crescent=[[-104,-14],[-184,-14],[-194,-58],[-214,-100],[-245,-139],[-270,-160],[-203,-211],[-169,-173],[-137,-125],[-117,-78]]
  ink(.84);film(crescent,41,0,4)
  for(const s of S){
   for(let i=0;i<4;i++){
    let z=-122-i*15
    const a=[[z,-41],[z-10,-78],[z-31+i*2,-121+i*2],[z-50+i*4,-148+i*4],[z-80+i*4.8,-182+i*10.5]]
    black(1.48);line(s*20,a,3);ink(1.08);line(s*21.6,a,1.9)
   }
  }
  ink(.54);cub(0,-186,-237,45,11,89,2,.652)
 }
 if(id===1){
  wood();sculpt([[-163,15,-19,24],[-102,15,-23,25],[-54,16,-26,24],[-15,16,-31,22],[21,10,-42,21],[62,-4,-64,22],[81,-6,-72,24],[122,4,-82,26],[230,-6,-105,26],[298,-13,-124,28],[316,-19,-122,24]],.72,0,true)
  ink(.85);sculpt([[303,-14,-125,28],[315,-16,-125,28],[321,-18,-122,23]],.78)
  scroll(-6,-25,68,42)
  black();sweep(28,[[-431,14],[-348,14],[-166,19]])
  ink(.92);sweep(29,[[-248,24],[-241,27],[-128,27],[-23,26],[1,24],[17,20],[25,15]])
  sidePaint(23,21,-112,179,8,.69)
  ink(1.13);cub(0,8,-94,51,10,172,3)
  black(1.37);sculpt([[-437,52,3,20],[-423,57,0,24],[-227,57,0,25]],.48)
  ink(1.34);film([[-453,55],[-425,54],[-417,3],[-429,4]],49,0,3)
  for(const s of S){
   ink(.9);cub(22*s,48,-333,7,9,193,3);cub(22*s,10,-332,7,14,190,3)
   for(let i=0;i<7;i++){
    const z=-410+i*26
    ink(1.05);cub(s*22,30,z,7,36,11,3);cub(0,52,z,39,7,12,3)
    black(.4);cub(s*24.6,30,z+12.5,1,21,14,1)
   }
  }
  ink();band(29,-227,29,12)
  ridge(-412,80.4,.93,true);crown(-79,79,32,12)
  ink(.96);cub(0,58,-86,30,10,45,2)
  trim([[25,26,-217,5],[26,32,-79,3],[23,8,-33,5],[24,-26,156,3]])
  for(const s of S){black(1.1);cub(26*s,-43,225,3,14,45,5);ink(.89);cub(27*s,-43,226,4,8,38,3)}
  g.joint('pack');ink(.87);cub(0,-19,-177,47,48,54,4)
  // Curved box magazine. The optional drum replaces this entire group.
  ink(.91);film([[-201,-16],[-154,-16],[-154,-55],[-162,-124],[-181,-187],[-235,-166],[-211,-102]],37,0,3)
  for(const s of S)for(let j=0;j<3;j++){
   const z=-162-j*13
   black(1.43);line(s*18,[[z,-35],[z-4,-89],[z-13,-136],[z-24,-175+j*4]],2.25)
  }
  ink(.62);cub(0,-177,-208,41,10,59,2,.364)
 }
 if(id===8){
  for(const s of S){
   ink(.82);line(s*20,[[5,7],[59,-3],[256,-14],[288,-21],[289,-86],[294,-93]],6)
   ink(1.21);line(s*20,[[101,-2],[273,-12],[292,-21]],3)
   ink(.69);dot(s*24,4,41,17,6);ink(1.29);dot(s*30,4,41,10)
  }
  // Two folding arms end in a rolled shoe with a contrasting ribbed heel.
  ink();sculpt([[282,-19,-90,17],[287,-12,-102,24],[296,-18,-104,26],[302,-27,-96,24]],.53)
  black(1.39);rib(0,-60,302,44,72,5,1,.046)
  for(const s of S){
   ink(.73);film([[24,8],[34,21],[50,19],[64,2],[59,-12],[38,-14]],8,21*s,2)
   ink(1.22);line(s*22,[[55,-8],[76,-12],[184,-16],[271,-23],[284,-32]],3.35)
   if(hi){
    black(1.45);dot(s*30.5,4,41,8.2,2.4)
    ink(1.48);dot(s*32,4,41,6.5,2)
    ink(.87);wire([[s*18,-20,291],[s*18,-84,294],[s*17,-97,294]],5)
   }
  }
  if(hi)for(let j=0;j<7;j++){ink(1.13);rib(0,-30-10*j,305,36,3,2,.6)}
  black();film([[-47,2],[16,3],[51,-118],[42,-127],[1,-129],[-11,-108]],43,0,5)
  matt(0x493128);for(const s of S)film([[-34,-21],[8,-19],[39,-109],[4,-117]],7,s*21,3)
  if(hi)for(let i=0;i<8;i++){ink(.67);for(const s of S)line(s*24,[[-26+4*i,-30],[2+4*i,-102]],1.12)}
  scroll(-38,-10,72,40)
  matt(0x583b2c);sculpt([[-214,12,-17,20],[-192,18,-25,26],[-39,16,-20,25],[53,14,-17,23],[75,10,-7,18]],.46)
  ink(.83);sweep(31,[[-226,19],[-205,24],[35,24],[73,24],[83,19]])
  for(const z of [-206,-196,35,45,73,77]){ink(.98);band(31,z,25.5,5)}
  black();sidePaint(23,32,-103,154,9,.32)
  for(const s of S){
   matt(0x39251e);film([[-146,-6],[-41,-4],[-34,-11],[-41,-16],[-145,-19]],4,24*s,1)
   if(hi){
    matt(0x75503a);line(s*26,[[-139,-9],[-116,-8],[-45,-7]],1.31)
    ink(1.16);line(s*23,[[-190,22],[-161,23],[-51,23],[-30,20]],1.38)
    black(1.45);rib(s*26,-7,-175,5,52,48,3)
   }
  }
  g.joint('action');ink(1.17);wire([[-16,28,-75],[-42,31,-76]],7,N);dot(-42,31,-76,10,8);g.joint('body')
  ink(.92);sweep(32,[[-430,11],[-371,11],[-238,15],[-216,17]])
  for(const [z,r,w]of [[-424,13,12],[-396,15,12],[-250,18,11],[-229,21,19]]){ink(.75);band(32,z,r,w)}
  black(1.33);cub(0,15,-319,15,9,154,3)
  finishFace(32,-432,10);ridge(-393,77.4,.825,true);crown(-12,76)
  ink();cub(0,54,-14,34,12,49,3)
  trim([[27,-58,6,4],[32,4,41,4],[25,-1,-112,3],[26,7,-177,5],[23,35,-124,3]])
  ink();cub(0,-9,-175,54,79,57,4);fins(-193,-10,57,62,9,5)
  g.joint('pack')
  ink(.78);cub(0,-125,-170,34,167,43,2.9,-.037)
  for(const i of S){ink(.53);cub(i*17,-126,-166,2,149,8,1,-.037);ink(1.09);cub(i*17,-126,-184,3,149,4,1,-.037)}
  ink(.61);cub(0,-206,-167,39,9,50,2)
 }
 if(id===2){
  matt();film([[-558,35],[-508,39],[-269,38],[-199,25],[-42,23],[-13,12],[32,16],[44,31],[266,36],[283,12],[276,-76],[95,-73],[81,-43],[85,-16],[57,-14],[34,-37],[38,-109],[-25,-112],[-34,-29],[-147,-30],[-210,-32],[-285,-24],[-544,-16]],61,0,6)
  matt(0x596345);sculpt([[-555,24,-15,29],[-532,27,-23,32],[-296,25,-30,34],[-224,24,-32,32]],.42)
  matt(0x6c7550);sculpt([[88,34,-70,31],[118,39,-76,32],[267,41,-80,31]],.4)
  // A floating cheek cushion with an undercut and inset side panels.
  black(1.14);sculpt([[79,31,24,20],[98,48,28,27],[239,48,30,26],[261,39,30,21]],.52)
  matt(0x393e39);sculpt([[84,45,38,22],[110,57,36,31],[216,58,37,33],[247,54,38,32],[264,46,39,19]],.46)
  for(const s of S){
   matt(0x535e43);film([[105,15],[124,23],[239,20],[262,3],[256,-45],[240,-54],[119,-45],[103,-28]],4,31*s,1.5)
   matt(0x606b4c);film([[115,10],[130,15],[237,13],[253,0],[250,-38],[237,-46],[125,-39],[114,-26]],3,33*s,1)
   if(hi){
    black(1.46);line(s*31,[[119,37],[198,37],[245,39]],1.45)
    for(const z of [126,233]){
     black(1.14);dot(s*34,-15,z,10,2)
     ink(1.44);dot(s*35,-15,z,6,1.4)
    }
   }
  }
  for(let i=0;i<3;i++){black(1.72);cub(0,-17,276+i*11,64,127,9,3)}
  black();cub(0,-17,311,61,130,18,7)
  ink(.76);sweep(35,[[-779,16],[-772,18],[-738,18],[-735,13],[-562,19],[-513,22]])
  finishFace(35,-779,15)
  for(const z of [-768,-752]){black(.72);band(35,z,19,6)}
  ink(.88);sculpt([[-289,55,24,23],[-249,62,17,26],[-53,62,17,26],[3,51,18,25],[32,41,11,23]],.49)
  black(1.43);cub(0,65,-125,34,9,267,2);ink();fins(-247,69,36,6,11,22)
  accent(40,-20);g.joint('factoryLens');lens(108,true)
  // Deployable back-up unit for the unscoped game loadout.
  g.joint('backup')
  ink(.82);cub(0,73,-22,36,9,27,2)
  for(const s of S){
   cub(s*15,81,-22,6,15,18,2)
   ink(1.2);dot(s*18,82,-22,6)
  }
  ink(.91);cub(0,79,-22,17,10,9,2)
  black(1.38);arch(-22,94,12.5,0,TAU,2.45)
  ink(1.44);arch(-20,94,12.3,0,TAU,.85)
  black(1.75);band(35,-704,18,26);cub(0,57,-704,15,21,16,3)
  ridge(-704,95.4,.96)
  g.joint('body');scroll(-24,-25,85,41)
  trim([[32,-8,-515,5],[33,7,-389,4],[32,-5,-268,4],[32,-9,-67,4],[31,-59,203,5],[31,-48,114,5],[31,9,112,4],[31,-69,0,4]])
  black(1.2);cub(0,-111,6,60,9,71,4)
  for(const s of S){black(1.36);line(s*32,[[-501,-21],[-463,-17],[-292,-16]],2.3)}
  meshInlay(30,-91,-21,4,6,9,11)
  g.joint('folded')
  ink(.77);for(const s of S){line(s*27,[[-523,-23],[-498,-52],[-286,-68]],6.6);ink(1.05);dot(s*33,-25,-514,13,5)}
  g.joint('pack');ink(.88);cub(0,-61,-166,49,87,90,4,.038);black(1.3);cub(0,-99,-168,53,12,95,4)
  sidePaint(25,-64,-165,66,48,.64)
 }

 if(id===7){
  wood();sculpt([[54,49,1,21],[91,52,-5,22],[119,52,-17,21],[151,61,-29,23],[183,65,-37,26],[222,61,-46,28],[234,54,-39,26]],.74,0,true)
  ink(.78);sculpt([[221,63,-47,28],[229,63,-47,29],[234,60,-43,26]],.69)
  ink(.91);sculpt([[-297,56,-3,26],[-257,59,-13,32],[-72,56,-14,31],[51,56,-5,28],[71,53,-3,25]],.33)
  ink(1.2);sweep(25,[[47,29],[53,32],[76,31],[80,28]]);band(25,61,33,6)
  black(1.12);cub(0,33,-146,69,11,309,3)
  g.joint('lid')
  ink(1.04);sculpt([[-288,60,39,32],[-259,73,39,37],[-138,71,39,38],[-103,60,39,33],[9,59,39,31]],.47)
  // Stamped lid. Keep the rolled edges, spine and catch on the hinge,
  // including when the stock view is replaced by a rail.
  ink(.78);sculpt([[-260,69,63,17],[-237,77,68,21],[-154,76,68,21],[-125,67,61,19]],.44)
  ink(.72);rib(0,60,-53,37,8,107,3)
  for(const s of S){
   ink(1.17);line(s*23,[[-270,67],[-246,72],[-160,72],[-133,68],[-107,59],[-34,58]],3.6)
   if(hi){
    black(1.55);line(s*13,[[-240,74],[-160,74]],2.1)
    ink(1.22);line(s*36,[[-253,50],[-144,50],[-126,46]],2.9)
    ink(.94);rib(s*27,49,-6,14,19,27,2)
   }
  }
  ink(.93);film([[-36,62],[-26,69],[-11,69],[6,60],[7,52],[-27,53]],32,0,2.4)
  if(hi)for(let i=0;i<4;i++){ink(1.35);rib(0,69,-26+i*5,26,2,2,.7)}
  g.joint('body')
  ink(.67);cub(0,30,-468,44,45,416,16)
  finishFace(29,-766,14);ink(.96);sweep(29,[[-763,21],[-747,16],[-736,12],[-720,13],[-712,22],[-683,22],[-674,18]])
  for(const s of S){
   ink(1.12);cub(s*23,45,-478,9,12,398,3);cub(s*23,9,-478,10,12,398,3)
   for(let i=0;i<11;i++){
    let z=-657+i*35
    ink(1.04);rib(s*23,27,z,9,31,12,4)
    black(.44);cub(s*22,28,z+17,3,24,24,1.4)
    if(s<0){ink();rib(0,49,z,44,7,13,3);black(.53);cub(0,52,z+17,30,3,20,1)}
   }
   g.joint('folded')
   ink(.76);line(s*27,[[-633,6],[-635,-16],[-590,-33],[-365,-51],[-298,-53]],6.4)
   ink(1.24);line(s*27,[[-591,-33],[-376,-50]],3.6)
   ink(.97);dot(s*26,3,-629,15,6)
   cub(s*27,-53,-314,14,13,46,3)
   g.joint('body')
  }
  for(const z of [-686,-641,-284]){ink();sculpt([[z,54,0,28],[z+11,54,0,28]],.44)}
  ink();cub(0,62,-309,33,22,53,4);crown(-307,89,32,16)
  ink(.86);cub(0,63,-576,28,35,10,3);ridge(-577,90.4,.92)
  for(const s of S){ink(1.13);cub(32*s,7,-75,5,12,154,4)}
  trim([[32,7,-35,4],[33,28,-101,4],[32,8,-133,4],[35,57,-173,4],[32,7,-264,5],[32,6,-630,4]])
  black();film([[-41,4],[1,5],[46,-101],[44,-121],[8,-132],[-12,-106],[-21,-63]],42,0,6)
  matt(0x463731)
  for(const s of S)film([[-30,-18],[-5,-12],[34,-106],[9,-113]],8,s*21,3)
  trim([[24,-60,0,4]]);scroll(-43,-10,68,39)
  g.joint('pack')
  // Compact side carrier for the short belt.
  matt(0x535b4f);sweep(-45,[[-263,49],[-258,62],[-152,62],[-147,49]],-75)
  for(const z of [-254,-236,-174,-155]){ink(.82);band(-45,z,64,6,-75)}
  matt(0x485744);band(-45,-146,53,5,-75);ink(1.05);band(-45,-142,35,3,-75)
  cub(-75,-46,-138,12,47,7,3);matt(0x53604c);cub(-82,8,-205,40,31,78,6)
  matt(0x414c41);film([[-250,7],[-239,25],[-170,25],[-159,7],[-180,-4],[-232,-4]],24,-110,4)
  if(hi){
   for(const z of [-227,-181]){
    ink(1.12);rib(-136,-44,z,6,28,19,2)
    black(1.36);rib(-139,-44,z,4,15,10,1)
    ink(1.44);rib(-141,-41,z,3,6,12,1)
   }
   ink(.98);wire([[-87,14,-243],[-102,21,-238],[-102,21,-175],[-87,14,-167]],3.1)
  }
 }
 if(id===3){

  black(1.2);film([[-12,-32],[14,-11],[46,-78],[61,-124],[53,-142],[5,-146],[-7,-118]],32,0,4)
  wood(1.04);g.loft([[-141,0,28,20,24],[-137,0,28,25,31],[-125,0,26,26,31],[-96,0,13,24,25],[-64,0,3,23,22],[-36,0,-5,23,22],[-21,0,-7,21,19]],N,.7)
  if(hi)for(const s of S)for(let i=0;i<17;i++){
   const y=-132+i*5.6,z=-.38*y-22,w=15+(i<4?3:0)
   wood(.48);wire([[s*20.2,y,z-w],[s*(i<3?25:23.6),y,z],[s*20.2,y,z+w]],1.02)
  }
  ink(.92);film([[-156,18],[-135,31],[-18,29],[31,9],[20,-26],[-43,-25],[-57,-11],[-152,-11]],36,0,3)
  for(const s of S){ink(.55);film([[-94,8],[-35,10],[-16,-10],[-46,-16],[-63,-5],[-94,-5]],2,18*s,1)}
  scroll(-27,-10,58,40)
  ink(.89);sweep(28,[[-265,9],[-254,9],[-153,12],[-134,14]])
  ink(1.14);sculpt([[-153,41,12,15],[-141,44,12,17],[-20,44,12,17],[20,40,12,15],[35,36,12,11]],.35)
  ink(.8);cub(0,46,-43,22,9,82,2,-.054);lines(-76,51,6,.8)
  g.joint('action');ink(1.11);cub(0,33,5,22,19,54,3);ink(.67);wire([[-13,34,27],[13,34,27]],11,N)
  for(const s of S){ink(1.05);dot(13*s,34,29,10,4);black();dot(16*s,34,29,5)}
  g.joint('body');ink();film([[-257,35],[-249,57.7],[-244,57.7],[-238,34]],5)
  crown(-11,58,25,7);trim([[19,0,-18,4],[24,-92,14,4],[18,9,-114,3]])
  g.joint('pack')
  ink(.82);film([[-149,11],[-87,11],[-91,-57],[-143,-56]],35,0,4)
  sidePaint(17,-27,-117,37,39,.61)
  ink(.64);cub(0,-57,-117,38,7,57,2)
 }
 if(id===9){
  bright(.93);film([[-219,19],[-201,36],[25,31],[42,1],[12,-23],[-28,-20],[-84,-7],[-184,-6],[-201,6]],43,0,5)
  bright(.8);film([[-48,-11],[13,-5],[52,-122],[-8,-129],[-29,-87]],47,0,4)
  black();sculpt([[-229,29,17,21],[-26,28,17,22],[32,28,18,19]],.26)
  g.joint('action');bright();sculpt([[-229,52,19,18],[-215,55,18,22],[-160,55,18,22],[-144,50,18,22],[-91,50,18,22],[-79,54,18,23],[12,54,18,23],[30,44,18,17]],.32)
  bright(.87);cub(0,53,-162,24,7,129,2)
  for(const s of S){
   // Long, broken bevel catches the key light on the silver slide.
   bright(.78);film([[-221,36],[-209,45],[-157,45],[-142,42],[-88,42],[-76,46],[-45,46],[-49,40],[-153,39]],3,20.2*s,.68)
   bright(1.06);line(s*21.8,[[-210,39],[-164,39],[-139,38],[-57,38]],1.24)
   if(hi){
    ink(.93);rib(s*22,22,-110,2,1.9,197,.44)
    for(let j=0;j<4;j++){bright(.68);rib(s*22,31,-203+j*6,2.1,14,2,.56,-.22)}
   }
  }
  black(1.03);cub(0,48,-105,28,8,35,3);ink(1.31);cub(0,49,-106,22,8,30,3)
  for(const s of S){
   bright(.73);cub(s*22,18,-99,1.5,4,236,.6)
   g.joint('body');ink(.83);cub(s*23,11,-44,4,8,55,2)
   g.joint('action');for(let j=0;j<9;j++){
    ink(.97);cub(s*22.4,33,-53+j*6,3,24,2,1,-.25)
   }
   ink(.82);cub(s*23,41,1,7,10,36,4,-.21)
   g.joint('body');matt(0x272829);film([[-42,-22],[12,-18],[48,-110],[-6,-118],[-26,-61]],9,24*s,4)
  }
  for(const s of S)for(let j=0;j<4;j++){black(1.45);dot(s*25,-42-j*19,-35+j*6,10,4)}
  for(const s of S){
   matt(0x37383a);film([[-34,-28],[7,-24],[41,-102],[0,-107],[-24,-55]],4,28*s,1.25)
   if(hi){
    black(1.05);line(s*30,[[-34,-26],[8,-22],[43,-104],[0,-110]],1.3)
    bright(.83);dot(s*30.5,-42,-8,6.4,1.3)
    ink(.64);dot(s*31.4,-42,-8,4,1.25)
    for(let j=0;j<7;j++)line(s*30.1,[[-18+4*j,-55],[-2+4*j,-96]],.84)
   }
  }
  meshInlay(30,-91,-7,6,9,6,5)
  g.joint('action');ink(.79);cub(0,50,22,22,17,12,5,-.47)
  crown(-4,68,34,10)
  g.joint('body');black();cub(0,60,-211,7,15.4,11,1)
  edge(0xe5d8b6)
  g.joint('action');for(const s of S)wire([[s*9,63,.9],[s*9,63,1.35]],1.85,12)
  g.joint('body');wire([[0,61,-206],[0,61,-205.2]],2.25,12)
  bright(.82);band(35,-229,15,6);black(.28);band(35,-233,11,3)
  scroll(-41,-6,61,44);trim([[29,-67,-1,4],[23,8,-37,4],[25,41,-6,5]])
  g.joint('pack')
  ink(.73);cub(0,-75,9,33,111,46,4,-.33)
  black(1.47);cub(0,-125,25,57,15,69,5,-.142)
  ink(.84);cub(0,-133,27,52,8,64,3,-.142)
 }
 g.joint('body')
 if(id===0||id===1){
  const y=id===0?35:33,z=id===0?-136:-91
  black(1.04);cub(25,y,z+22,4,11,112,2)
  g.joint('action');ink(1.17);wire([[22,y,z],[39,y+4,z],[47,y+4,z-3]],4.8)
  ink(.74);dot(47,y+4,z-3,6,4)
 }
 if(id===5||id===6||id===3||id===2){
  const y=({5:49,6:51,3:44,2:61})[id],z=({5:-128,6:-126,3:-116,2:-130})[id],span=id===3?44:77
  black(.57);cub(0,y,z,28,4,span,2)
  for(const side of S){ink(1.09);cub(15*side,y+1,z,3,6,span+2,1)}
  g.joint(id===2||id===5?'slide':'action');ink(1.38);cub(0,y+2,z,24,6,span-3,2)
  if(id===6){ink(.92);cub(23,40,-132,9,12,136,3);wire([[24,43,-88],[34,48,-90],[40,54,-93]],5.6)}
 }
 if(id===7){g.joint('body');ink(.86);cub(0,43,-201,94,6,91,1.5);ink(1.24);wire([[-42,55,-289],[42,55,-289]],6)}
 g.joint('body')
 if(hi)mark(g,id)
 // Rubbed highlights follow exposed chamfers. AO is baked over them.
 for(const part of g.parts.values()){
  if(!['blued','walnut','shellac'].includes(part.m))continue
  const v=part.v
  for(let j=0;j<v.length;j+=11){
   const x=v[j],y=v[j+1],z=v[j+2],nx=abs(v[j+3]),ny=abs(v[j+4])
   const nz=abs(v[j+5]),t=.5+.25*sin(.081*z+.134*y)+.15*cos(.16*z-.05*y)+.1*sin(2*y+x)
   const turn=Math.max(nx*ny,nx*nz,ny*nz)
   const halo=Math.pow(2*turn,4)*(.29+.71*sin(.035*z+.056*y+.309*x)**2)
   const wood=part.m==='walnut'
   const lift=(wood?.051:part.m==='shellac'?.048:.164)*(.28+.72*t)*halo
   for(let n=8;n<11;n++)v[j+n]=v[j+n]*(.94+.115*t)+lift
  }
 }
 return g
}
