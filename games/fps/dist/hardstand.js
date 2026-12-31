// Loading aprons are part of the ground, underneath the existing lane
// paint and wheel marks. A shared 3 m saw-cut grid aligns neighbouring
// pours. A workshop's outside flights and its ladder use the same landing.
export function loadingBays(boxes,halls){
 const out=[]
 for(const {x,z,w,d,roof,type,y,dead} of boxes){
  if(dead||type!=='depot'||y!==0)continue
  for(const side of [-1,1]){
   const reach=roof?4.5:Math.min(5.4,2.6+w*.14)
   out.push({x,z:z+side*(.5*d+.5*reach-.09),w:roof?16:w-.28,d:reach+.18,nx:0,nz:side})
  }
 }
 for(const {x,z,w,d,gap} of halls)for(const side of [-1,1]){
  out.push({x,z:z+side*(.5*d+2.36),w:gap+2.8,d:4.8,nx:0,nz:side})
  out.push({x:x+side*(.5*w+1.46),z,w:3,d:5.4,nx:side,nz:0})
 }
 return out
}

// Use a single path so adjacent bays cannot darken or erase each other.
// RGB still carries ambient occlusion, the interior stencil and sunlight.
// A partial alpha change limits the canvas premultiplication error to
// one code step on the occlusion and sunlight channels.
export function stampBays(ctx,boxes,halls){
 ctx.save()
 ctx.beginPath()
 for(const {x,z,w,d} of loadingBays(boxes,halls))ctx.rect(x-w/2,z-d/2,w,d)
 ctx.clip()
 ctx.resetTransform()
 ctx.globalCompositeOperation='destination-out'
 // Use constant stops. A solid translucent fill gets alpha applied
 // twice by some offline Canvas backends with destination-out.
 const mask=ctx.createLinearGradient(0,0,1,0)
 for(const t of [0,1])mask.addColorStop(t,'rgba(0,0,0,0.36)')
 ctx.fillStyle=mask
 ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height)
 ctx.restore()
}
