import * as T from './vendor/three.module.js'
// Independent surface relief and microsurface response. The diffuse atlas
// contains printed markings and lighting which must not emboss the material.
function micro(kind){
 const N=256,n=N*N,normal=new Uint8Array(n*4),rough=new Uint8Array(n*4),h=new Float32Array(n)
 let seed=91865
 const rng=()=>((seed=Math.imul(seed,1103515245)+12345>>>0)/4294967296)
 const tau=Math.PI*2/N
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const i=x+y*N,a=x*tau,b=y*tau
  const cloud=.5*Math.sin(4*a+3*b)+.3*Math.cos(7*b-6*a)+.2*Math.sin(13*a+7*b)
  h[i]=kind==='weave'?.48*Math.sin(64*a)*Math.sin(32*b)+.28*Math.cos(49*a+48*b)+.25*rng():
       kind==='walnut'?.115*rng()+.19*Math.sin(54*b+5*cloud)+.07*Math.sin(3*a+117*b+9*cloud)+.22*cloud:
       kind==='metal'?.17*rng()+.125*Math.sin(2*a+81*b)+.13*cloud:
       .36*rng()+.16*Math.sin(17*a+9*b)*Math.cos(16*b-14*a)+.19*cloud
  rough.set([255,Math.round(215+21*cloud+31*(rng()-.5)),255,255],i*4)
 }
 if(kind==='metal')for(let j=0;j<46;j++){
  const x=rng()*N,y=rng()*N,dx=rng()-.43,dy=rng()*.35-.16,L=12+130*rng()
  for(let k=0;k<L;k++){
   const i=((x+k*dx)&255)+((y+k*dy)&255)*N
   h[i]-=.28*Math.sin(Math.PI*k/L)
   rough[i*4+1]=138
  }
 }
 for(let i=0;i<n;i++){
  const x=i&255,row=i-x
  const a=h[row+((x-1)&255)]-h[row+((x+1)&255)],b=h[(i-N)&65535]-h[(i+N)&65535],f=127/Math.hypot(1,a,b)
  normal.set([128+f*a,128+f*b,128+f,255],i*4)
 }
 return [normal,rough].map(data=>{
  const tex=new T.DataTexture(data,N,N)
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter
  tex.generateMipmaps=true;tex.anisotropy=4;tex.needsUpdate=true;return tex
 })
}
export function finish(m){
 for(const [type,items] of [
  ['weave',{uniform:.27,cloth:.52,weave:.48}],
  ['metal',{rescue:.62,airframe:.34,metal:.78,blued:.273,silver:.51,painted:.34,edge:.211}],
  ['walnut',{walnut:.32}],
  ['grain',{soft:.54,rubber:.32,shellac:.34}]]){
  const [normal,rough]=micro(type)
  // Keep the painted atlas on UV0. A separate texture transform samples
  // textile and coat relief on the surface charts without re-uploading pixels.
  let relief,patina
  for(const [key,gain] of Object.entries(items)){
   const mat=m[key]
   mat.bumpMap=null;mat.normalMap=normal;mat.normalScale.setScalar(gain)
   mat.roughnessMap=rough;mat.roughness=Math.min(1,mat.roughness*1.07)
   if(key==='rescue'||key==='airframe'||key==='uniform'){
    relief??=normal.clone();patina??=rough.clone()
    relief.channel=patina.channel=1
    mat.normalMap=relief;mat.roughnessMap=patina
   }
   mat.needsUpdate=true
  }
 }
}
