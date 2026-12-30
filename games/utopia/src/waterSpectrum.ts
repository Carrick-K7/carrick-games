import { seaLevel } from './bathymetry.ts'

// Wave vectors are in radians per city unit (2 m). Use the same dispersion
// relation on the CPU and in GLSL. The long swells set the displacement AND
// the matching normal. Shorter waves only affect the microfacet distribution.
const waves=[
  [.183,.348,.026,.43],[-.408,.238,.016,3.16],[.536,.582,.009,1.27],
  [.893,1.437,.008,5.39],[-2.761,.516,.0056,2.53],
  [-1.82,5.273,.0029,.736],[6.348,6.579,.0024,3.724],
  [-8.471,16.422,.00153,1.242],[17.836,-22.745,.00083,5.31],
].map(([x,z,amplitude,offset])=>{
  const k=Math.hypot(x,z)
  return {x,z,k,amplitude,offset,omega:Math.sqrt(4.905*k)}
})
const gravity=waves.slice(0,3)
export function displacement(t:number,x:number,z:number){
  let height=0
  for(const w of gravity)
    height+=w.amplitude*Math.sin(w.x*x+w.z*z-w.omega*t+w.offset)
  return height
}
// Moulded waterline is 4 cm above mean sea level. Do not let the rain
// slider accelerate the clock or change the draft while berthed.
export const waterLine=(t:number,x:number,z:number)=>seaLevel+.02+displacement(t,x,z)
const phase=(w:typeof waves[number])=>
  '(dot(p,vec2('+w.x+','+w.z+'))-'+w.omega.toFixed(8)+'*time+'+w.offset+')'
export const swellShader='float elevation(vec2 p){return '+
  gravity.map(w=>w.amplitude+'*sin'+phase(w)).join('+')+';}'
export const spectrumShader='vec2 waveGradient(vec2 p,float footprint,float chop){vec2 g=vec2(0.);\n'+
  waves.map((w,i)=>{
    const derivative='vec2('+(w.x*w.amplitude).toFixed(9)+','+(w.z*w.amplitude).toFixed(9)+')'
    const filter=i<3?'':'*chop*(1.-smoothstep(.95,2.82,footprint*'+w.k.toFixed(6)+'))'
    return 'g+='+derivative+'*cos'+phase(w)+filter+';'
  }).join('\n')+'return g;}'
