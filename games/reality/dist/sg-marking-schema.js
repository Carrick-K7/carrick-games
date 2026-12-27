// Quantities are in dm. Limit both format and extent before accepting
// downloaded or locally cached Singapore markings.
export const words=['SLOW','AHEAD','HUMP','HUMPS','BUS','X-ING','STRIPS','SCHOOL','STOP','TAXI','BAY','PICK-UP',
 'PIE','TPE','KPE','CTE','MCE','BKE','SLE','AYE','ECP','KJE','CITY','TUAS','CHANGI','JURONG','BEDOK',
 'SENTOSA','CLEMENTI',"A'PORT","S'GOON","P'GGOL",'YCK']
export const strokes=['N','Y','T','J','D','D1','K','S','A4','A1','A3','A6','A7','L','Q']
export const markLength=s=>s<8?4.3:s===12?3.6:3
export function validMarkings(data){
 if(!Array.isArray(data)||data.length!==4||data[0]!==1)return false
 const [,roads,tiles,bus]=data
 if(!Array.isArray(roads)||!roads.length||!Array.isArray(tiles)||!tiles.length)return false
 let prev=-1
 for(const a of roads){
  if(!Array.isArray(a)||a.length<4||a.length%3!==1||a[0]<=prev||a[0]>=143584||!a.every(Number.isSafeInteger))return false
  prev=a[0]
  for(let j=1;j<a.length;j+=3){
   if(a[j]<1||a[j]>100000||!a[j+1]||Math.abs(a[j+1])>12||a[j+2]<1||a[j+2]>=8+words.length)return false
  }
 }
 prev=-Infinity
 for(const a of tiles){
  if(!Array.isArray(a)||a.length<7||a[0]<=prev||!a.every(Number.isSafeInteger))return false
  prev=a[0]
  for(let j=1;j<a.length;){
   const type=a[j++],n=a[j++]
   if(type<0||type>=strokes.length||!(n>=2)||n>1500||j+n*2>a.length)return false
   for(let i=0;i<n*2;i++)if(Math.abs(a[j++])>(i<2?300000:1300))return false
  }
 }
 if(!Array.isArray(bus))return false
 prev=-Infinity
 for(const a of bus){
  if(!Array.isArray(a)||a.length<4||a.length%3!==1||a[0]<=prev||!a[0]||Math.abs(a[0])>143584||!a.every(Number.isSafeInteger))return false
  prev=a[0]
  for(let j=1;j<a.length;j+=3){
   if(a[j]<0||a[j+1]<=a[j]||a[j+1]>100000||a[j+2]<9||a[j+2]>=strokes.length)return false
  }
 }
 return true
}
