import {surface} from './render.js'
import {patch,WHITE,C,S} from './geo.js'
import {products,showProduct} from './catalog.js'

// Six-pixel guards prevent the neighbouring package bleeding into a distant mip.
const sheets=[]
function material(item){
 const slot=item.sheet
 if(sheets[slot]===undefined)sheets[slot]=surface(1024,1024,g=>{
  g.imageSmoothingQuality='high'
  for(const it of products)if(it.sheet===slot)
   showProduct(g,it,(it.id%4)*256+6,((it.id>>2)%4)*256+6,244,244)
 },2,5)
 return sheets[slot]
}
function texture(item){
 const x=(item.id%4)*256+7,y=((item.id>>2)%4)*256+7
 return [material(item),(x)/1024,y/1024,242/1024]
}
// Width/depth fractions are measured from the centre/front of a single SKU.
// The front of a pouch bulges, cans curve, bottles have a shoulder and cap.
function shape(item){
 const i=item.id
 if(i>=16&&item.w){
  const can=[22,23,28,29,69,70].includes(i),tub=i===19
  const cap=i===30||i===77?.31:i===31||i===79?.40:i===27?.30:i>=64?.24:.275
  const neck=i<19?.10:i===30||i===76||i===78?.21:.13
  return {
   silhouette:can?[[0,.40],[.09,.5],[.91,.5],[1,.415]]:
      tub?[[0,.40],[.17,.405],[.26,.5],[1,.475]]:
      [[0,cap*.94],[neck,cap],[i<19?.27:.32,.496],[.96,.50],[1,.43]],
   columns:[[-1,.46,.64],[-.65,.09,.88],[.65,.09,1],[1,.46,.79]]
  }
 }
 const box=[2,4,10,11,13,15].includes(i)
 return {
  silhouette:box?[[0,.5],[1,.5]]:[[0,.49],[.51,.46],[1,.49]],
  columns:box?[[-1,0,1],[1,0,1]]:[[-1,.45,.75],[-.73,.09,.92],[.73,.025,1],[1,.45,.84]]
 }
}
const profiles=products.map(it=>it.w&&shape(it))
export function shelfRow(item,x,y,z,angle,width,space,depth){
 const [tex,U,V,D]=texture(item),ca=C(angle),sa=S(angle)
 const scale=Math.min(1,(space-.012)/item.h,width/item.w)
 const w=scale*item.w,h=scale*item.h,d=item.d*scale
 const count=Math.max(1,Math.floor(width/(w+.006)))
 const stacks=Math.min(2,Math.floor((space+.001)/h))
 const {silhouette,columns}=profiles[item.id]
 const uv=(cx,cy,cz,u,v)=>[x+cx*ca-cz*sa,y+cy,z+cx*sa+cz*ca,U+u*D,V+v*D]
 for(let n=0;n<count;n++){
  const center=width*((n+.5)/count-.5)
  for(let stack=0;stack<stacks;stack++){
   const y0=h*stack
   const p=(u,v,b,a=u)=>uv(center+u*w,y0+(1-v)*h,-d*b,a+.5,v)
   // A second facing behind the first row, visible between packs and shoulders.
   if(depth>1.9*d)patch(p(-.5,0,1.35),p(.5,0,1.35),p(.5,1,1.35),p(-.5,1,1.35),tex,WHITE,.69)
   let previous
   for(const [v,radius] of silhouette){
    const ring=columns.map(([u,back])=>p(u*radius,v,.5+(back-.5)*radius*2))
    if(previous){
     for(let i=1;i<ring.length;i++)
      patch(previous[i-1],previous[i],ring[i],ring[i-1],tex,WHITE,columns[i][2])
    }
    previous=ring
   }
   // Close both edges and the top so the package retains depth from the aisle.
   const top=silhouette[0][1],bottom=silhouette.at(-1)[1],edge=columns[0][1]
   for(const k of [-1,1]){
    const a=.40*k,b=.25*k
    const shoulder=item.id>=16&&!([19,22,23,28,29,69,70].includes(item.id))
    const upper=shoulder?.32:0
    patch(p(k*.49,upper,edge,a),p(k*.455,upper,.97,b),p(k*bottom,1,.97,b),p(k*bottom,1,edge,a),tex,WHITE,k>0?.7:.78)
   }
   const span=columns.length===2?top:top*.72
   patch(p(-span,0,.90,-span),p(span,0,.90,span),p(span,0,.07,span),p(-span,0,.07,-span),tex,WHITE,.94)
  }
 }
 return h*stacks
}

// Map a front photograph to a closed, shaded volume. Mirroring the projection
// on the far hemisphere keeps the skin continuous around the silhouette.
export function roundedFood(item,x,y,z,w,height,depth,angle=0,pitch=.22,exposure=1){
 const [tex,U,V,D]=texture(item),c=C(angle),s=S(angle),p=S(pitch),q=C(pitch)
 const bread=item.id<48,n=bread?10:8,r=bread?5:4
 const trim=item.id===34?.33:item.id===52?.354:.421
 const mid=[48,51,52,55,58,59].includes(item.id)?.552:.506
 let previous
 for(let j=0;j<=r;j++){
  const lat=(j/r-.5)*Math.PI,v=S(lat),rad=C(lat)
  const row=[]
  for(let k=0;k<=n;k++){
   const a=k/n*Math.PI*2,u=C(a)*rad,t=S(a)*rad
   const dx=(u*c-t*s),dz=(u*s+t*c)
   row.push([x+dx*w,y+v*height,z+dz*depth,U+(.50+u*trim)*D,V+(mid-(v*q-t*p)*trim)*D])
  }
  if(previous)for(let k=0;k<n;k++){
   const light=exposure*(.81+.22*v+.084*C((k+.5)*Math.PI*2/n+angle))
   patch(row[k],row[k+1],previous[k+1],previous[k],tex,WHITE,light)
  }
  previous=row
 }
}
// Food on the counter sits on a pitched, three-panel surface facing the aisle.
// The folds and rounded crest show from above and from shopper eye height.
export function counterItem(item,x,y,z,w,depth,height,angle=0){
 if(item.id===32||item.id===33||item.id===36||item.id===35||item.id===40){
  const hh=height*(item.id===35?.39:.56)
  roundedFood(item,x,y+hh,z,w*.48,hh,depth*.47,angle,.60)
  return
 }
 const [tex,U,V,D]=texture(item),c=C(angle),s=S(angle)
 const p=(u,v,up,front)=>[x+(u-.5)*w*c-front*depth*s,y+height*up,z+(u-.5)*w*s+front*depth*c,U+u*D,V+v*D]
 let prev
 const flat=item.id>=42
 for(const [v,up,front] of [[0,.86,-.48],[.36,.97,-.18],[.72,flat?.84:.62,.21],[1,.01,.44]]){
  const row=[p(0,v,up,front),p(1,v,up,front)]
  if(prev)patch(prev[0],prev[1],row[1],row[0],tex,WHITE,v===1?.88:1)
  prev=row
 }
}
export function foodFace(item,x,y,z,w,h,angle=0){
 const [tex,U,V,D]=texture(item),c=C(angle),s=S(angle)
 const p=(u,v)=>[x+(u-.5)*w*c,y+(1-v)*h,z+(u-.5)*w*s,U+u*D,V+v*D]
 patch(p(0,0),p(1,0),p(1,1),p(0,1),tex)
}

// Tests an oriented display rectangle, including the printed rail under the food.
export function register(room,item,x,y,z,w,h,angle){
 room.displays.push({item,x,y,z,w,h,c:C(angle),s:S(angle)})
}
export function registerTop(room,item,x,y,z,w,depth,angle=0){
 room.displays.push({item,x,y,z,w,h:depth,c:C(angle),s:S(angle),top:true})
}
export function pickProduct(room,cam,nx,ny,aspect){
 const [x,y,z,yaw,tilt]=cam
 const f=Math.tan(cam[6]/2),right=nx*f*aspect,up=ny*f
 const forward=C(tilt)+up*S(tilt)
 const dx=right*C(yaw)+forward*S(yaw),dz=right*S(yaw)-forward*C(yaw),dy=up*C(tilt)-S(tilt)
 let best=6.5/Math.hypot(dx,dy,dz),result
 for(const slot of room.displays){
  const {x:u,y:v,z:r,c,s,w,h}=slot
  if(slot.top){
   if(dy>=-.01)continue
   const t=(v-y)/dy
   if(t<.08||t>best)continue
   const rx=x+dx*t-u,rz=z+dz*t-r
   if(Math.abs(rx*c+rz*s)<=w*.5&&Math.abs(rz*c-rx*s)<=h*.5){best=t;result=slot.item}
   continue
  }
  const div=dz*c-dx*s
  if(div>-.055)continue
  const t=((r-z)*c-(u-x)*s)/div
  if(t<.08||t>best||Math.abs(y+dy*t-v)>h*.5)continue
  if(Math.abs((x+dx*t-u)*c+(z+dz*t-r)*s)>w*.5)continue
  best=t;result=slot.item
 }
 return result
}
