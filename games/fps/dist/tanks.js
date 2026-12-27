// The port keeps a single broad-phase cell entry per storage tank. The
// concrete footing fills that square, the steel shell above it does not.
export const plinth=2
export const radiusOf=b=>b.w*.5-.27
export const onShell=(b,x,z,pad=0)=>(x-b.x)**2+(z-b.z)**2<(radiusOf(b)+pad)**2
export function coverTop(b,x,z,pad=0){
 return b.type==='tank'&&!onShell(b,x,z,pad)?b.y+plinth:b.top
}

// Clip a ray already bounded to the full box. A downward ray across the
// corner can meet the footing before the wall or miss the wall altogether.
// Directions are not necessarily unit vectors (sight lines end at t=1).
export function tankEntry(b,x,y,z,dx,dy,dz,near,far,pad=0){
 const base=b.y+plinth+pad
 if(y+near*dy<=base)return near
 let t=dy<0?(base-y)/dy:Infinity
 if(t>far)t=Infinity
 const rx=x-b.x,rz=z-b.z,r=radiusOf(b)+pad
 const a=dx*dx+dz*dz,h=rx*dx+rz*dz,c=rx*rx+rz*rz-r*r
 if(!a)return c<=0?near:t
 const det=h*h-a*c
 if(det<0)return t
 const s=Math.sqrt(det),entry=Math.max(near,(-h-s)/a)
 return entry<=far&&entry<=(-h+s)/a?Math.min(entry,t):t
}

// Clip only the moving axis to the inflated circle. Leaving the tangent
// free lets a player slide along a curved wall without snapping to the box.
export function tankSlide(b,axis,other,origin,side,r){
 const d=(radiusOf(b)+r)**2-(other-side)**2
 if(d<=0||(axis-origin)**2>=d-1e-9)return axis
 return origin+(axis>=origin?1:-1)*Math.sqrt(d)
}
