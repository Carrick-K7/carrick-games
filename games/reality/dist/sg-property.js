// Entrance points, conserved frontages and verified addresses. See DATA.md
// and qa/sg-addresses.py. Keep source POIs unchanged on disk for review.
const {isSafeInteger:integer}=Number
const block=n=>integer(n)&&n>=0&&n<124293
const place=n=>integer(n)&&n>=0&&n<26210
const label=s=>typeof s==='string'&&s.length<=180
const coord=x=>integer(x)&&Math.abs(x)<320000
const bit=n=>n===0||n===1
const rows=(data,n,check)=>data.every(t=>Array.isArray(t)&&t.length===n&&check(...t))
export function validFronts(data){
 if(!Array.isArray(data)||data.length!==6||!data.every(a=>Array.isArray(a)&&a.length))return false
 const [estates,conserved,doors,shops,omitted,markets]=data
 return rows(estates,4,(i,y,n,f)=>block(i)&&integer(y)&&y>=1900&&y<=2100&&integer(n)&&n>=0&&n<150&&integer(f)&&f>=0&&f<32)&&
  rows(conserved,2,(i,a)=>block(i)&&Array.isArray(a)&&a.every(p=>Array.isArray(p)&&p.length>=6&&p.length%2===0&&p.every(coord)))&&
  rows(doors,4,(i,x,z,m)=>block(i)&&coord(x)&&coord(z)&&bit(m))&&
  rows(shops,6,(j,i,n,s,u,w)=>place(j)&&block(i)&&label(n)&&label(s)&&label(u)&&bit(w))&&
  omitted.every(place)&&rows(markets,7,(i,n,no,s,x,z,p)=>(i===-1||block(i))&&label(n)&&label(no)&&label(s)&&coord(x)&&coord(z)&&label(p))
}
// Called before indexing tiles so the map and the signs agree. An address
// inside a mall describes a directory entry, not an exterior shop sign.
export function bindFronts(blocks,places,data){
 const [estates,conserved,doors,shops,omitted,markets]=data
 for(const [i,year,floors,flags]of estates)blocks[i].hdb={year,floors,flags}
 for(const [i,units]of conserved)blocks[i].conserved=units.map(p=>p.map(x=>x*.1))
 for(const [i,x,z,main]of doors)(blocks[i].streetDoors??=[]).push({x:x*.1,z:z*.1,main})
 for(const [j,i,number,street,unit,wall]of shops){
  const p=places[j]
  p.site={j,i,number,street,unit,wall}
  ;(blocks[i].tenants??=[]).push(p)
 }
 for(const j of omitted)places[j].omitted=true
 const visible=places.filter(p=>!p.omitted)
 for(const [i,name,number,street,x,z,postal]of markets){
  const p=[name,'','hawker_centre',x*.1,z*.1]
  p.site={i,street,number,postal,hall:true}
  if(i>=0)blocks[i].market=p
  visible.push(p)
 }
 return visible
}
export function streetLabel(db,site){
 const sg=db.blocks[site.i]?.sg||{}
 const number=site.number||sg.number,road=site.street||sg.street
 const unit=site.unit?' · #'+site.unit.replace(/^#/,''):''
 return [number,road,site.postal].filter(Boolean).join(' ')+unit
}
