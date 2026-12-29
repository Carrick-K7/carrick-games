import * as T from 'three'
import { custom, type Kit, gold, ink, paper } from './kit.ts'
import { bulb, civicPair, shell, thin, stem, turned } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'

const stripe=0xf4da69, coat=0xd94628
const lid=turned([[0,0],[.155,0],[.176,.006],[.176,.015],[.167,.018],
  [.158,.026],[.156,.068],[.141,.101],[.108,.13],[.057,.147],[0,.151]])
const knob=turned([[0,0],[.022,0],[.023,.027],[.018,.037],[0,.037]],18)

function visor(glass:boolean){
  const curve=(n:number)=>{
    const p:number[]=[],indices:number[]=[]
    for(let i=0;i<=n;i++){
      const a=(i/n-.5)*(glass?2:2.41)
      for(const y of [0,1]){
        const r=glass?.18+y*.002:.168
        p.push(Math.sin(a)*r,glass?-.094+.091*y+.042*Math.pow(Math.sin(a),2):.056+.026*y,Math.cos(a)*r)
      }
      if(i){
        const j=i*2
        indices.push(j-2,j,j+1,j-2,j+1,j-1)
      }
    }
    const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(p,3)).setIndex(indices)
    g.computeVertexNormals()
    return custom(g)
  }
  return civicPair(curve(26),curve(8))
}
const screen=visor(true),tape=visor(false)
export function jackets(k:Kit){
  for (const x of [2.3,2.82,3.34]) {
    k.add(thin,x,.95,-1.862,.49,1.46,.42,0x25354a,e.dark)
    for(const y of [.246,1.343,1.657])k.add(thin,x,y,-1.56,.486,.045,.273,0x54697d,e.steel)
    for(const a of [-1,1])k.add(thin,x+a*.23,.941,-1.563,.029,1.431,.273,ink,e.dark)
    k.add(shell,x,.91,-1.601,.286,.669,.115,coat,[39,4])
    k.add(shell,x,1.197,-1.599,.343,.104,.131,ink,[39,4])
    for(const a of [-1,1]){
      const u=x+a*.16
      k.add(shell,u,.929,-1.573,.098,.573,.112,coat,[39,4],0,0,.039*a)
      k.add(thin,u,.728,-1.57,.104,.051,.121,stripe,[39,4])
      k.add(thin,x+a*.078,.815,-1.536,.104,.101,.021,0xae2516,[39,4])
      k.add(thin,x+a*.078,.852,-1.525,.104,.023,.008,0xf27555,[39,4])
      k.add(thin,x+a*.079,1.114,-1.538,.041,.138,.024,stripe,[39,4])
      k.add(shell,x+a*.081,.376,-1.554,.12,.218,.196,ink,e.dark)
    }
    for (const y of [.678,1.046])k.add(thin,x,y,-1.534,.292,.048,.02,stripe,[39,4])
    k.add(thin,x,.905,-1.524,.017,.618,.021,ink,e.steel)
    k.add(stem,x,1.411,-1.596,.203,.091,.203,ink,e.dark)
    k.add(lid,x,1.456,-1.583,1,1,1,x===2.82?paper:gold,e.bronze)
    k.add(tape,x,1.456,-1.583,1,1,1,stripe,e.bronze)
    k.add(screen,x,1.456,-1.583,1,1,1,0x3c6480,e.balustrade(.31,.071))
    k.add(shell,x,1.572,-1.583,.047,.092,.231,x===2.82?gold:paper,e.bronze)
    for(const a of [-1,1])k.rod(x+a*.163,1.456,-1.505,x+a*.189,1.456,-1.505,.032,ink,e.steel,stem)
  }
}

export function radios(k:Kit){
  for (const x of [-2.2,-1.72]) {
    k.add(shell,x,.876,-.853,.278,.042,.221,ink,e.dark)
    k.add(shell,x,1.05,-.863,.211,.321,.139,0x202d3d,e.dark)
    k.add(thin,x,1.114,-.791,.158,.076,.009,0x91ceac,3)
    k.add(thin,x,1.016,-.792,.16,.09,.01,0x707f8b,[39,3])
    for(let i=0;i<4;i++){
      k.add(thin,x-.057+i*.031,1.115,-.786,.016,.013+i*.009,.003,ink)
      k.add(shell,x-.062+.041*i,.94,-.791,.023,.015,.013,i===1?gold:paper)
    }
    k.add(knob,x+.061,1.207,-.875,1,1,1,ink,e.dark)
    k.add(knob,x-.061,1.207,-.875,1,1,1,ink,e.dark)
    k.add(stem,x-.061,1.315,-.875,.017,.153,.017,ink,e.dark)
    k.add(bulb,x-.061,1.391,-.875,.017,.017,.017,ink,e.dark)
    for(let i=0;i<3;i++)k.add(shell,x-.109,1.126-.057*i,-.848,.018,.032,.038,i?paper:0xc64a25,e.steel)
  }
}
