// Links alternate x and z in decimetres. A branch may supply a different
// alignment from the shared link (notably 232 at Toa Payoh). Never split
// an odd-length prefix or at a z value that happens to equal the x value.
export function upTo(link,x,z){
 if(!link)return
 for(let i=0;i<link.length;i+=2)if(link[i]===x&&link[i+1]===z)return link.slice(0,i+2)
}
export function fromPoint(link,x,z){
 if(!link)return
 for(let i=link.length-2;i>=0;i-=2)if(link[i]===x&&link[i+1]===z)return link.slice(i)
}
// The outer corners of two curved corridors need to overlap at an angle.
// Keep the corridor width independent of the bend being approximated.
export function concourse(points,width,top=6.16){
 return points.slice(1).map(([a,b],i)=>{
  const [x,z]=points[i]
  return [x+(x-a)*.16,z+(z-b)*.16,a,b,width,top]
 })
}
