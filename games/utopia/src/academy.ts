import { CylinderGeometry, TorusGeometry } from 'three'
import { type Kit, cream, gold, ink, paper, iron, glass, custom } from './kit.ts'
import { clockCase, enamel } from './schoolArtifacts.ts'
import { civicPair, shell, stem, thin, turned } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'
import { furnishing as m } from './houseSurface.ts'

const pair=[-1,1]
const granite=0xe9d5ad, bronze=0xbd7741
const column=turned([[0,0],[.288,0],[.288,.045],[.275,.063],[.243,.063],
 [.243,.098],[.239,.117],[.214,.136],[.194,.139],[.18,.163],[.179,.191],
 [.164,.214],[.148,2.179],[.153,2.204],[.187,2.226],[.188,2.244],
 [.157,2.269],[.157,2.308],[.189,2.336],[.236,2.364],[.248,2.391],[.248,2.424],[0,2.424]],48)
const rim=custom(new TorusGeometry(.5,.008,8,88))
const pads=civicPair(custom(new CylinderGeometry(.5,.5,1,216)),custom(new CylinderGeometry(.5,.5,1,80)))

export function collegeColumn(k:Kit,x:number){
  const z=-4.32
  k.add(thin,x,.48,z,.617,.08,.617,granite,e.stone(.617,.08,.617))
  k.add(column,x,.52,z,1,1,1,paper,[42,0])
  k.add(thin,x,2.96,z,.588,.126,.588,cream,e.stone(.588,.126,.588))
  k.rod(x,2.799,z,x,2.832,z,.358,granite,0,stem)
}

// A separate campus timepiece preserves the hands on the original dial.
// It shares the wet-cast housing of the school clock and has its own size.
export function collegeClock(k:Kit){
  const y=9.72,s=1.885,z=-4.13
  k.add(clockCase,0,y,z,1.392*s,1.392*s,.076*s,bronze,e.bronze)
  k.add(enamel,0,y,z+.04*s,1.214*s,.052*s,1.214*s,cream,[39,0],0,Math.PI/2)
  const front=z+.066*s
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    k.add(thin,Math.sin(a)*.979,y+Math.cos(a)*.979,front+.014,
      i%3?.042:.084,i%3?.122:.165,.028,ink,e.dark,0,0,-a)
  }
  for(const a of pair)for(const b of pair){
    const offset=.654*s/Math.SQRT2,x=a*offset,v=y+b*offset
    k.rod(x,v,z,x,v,z+.056*s,.053,ink,e.dark,stem)
    k.rod(x,v,z+.055*s,x,v,z+.074*s,.087,gold,e.bronze,stem)
    k.add(thin,x,v,z+.074*s,.057,.012,.01,ink,e.dark,0,0,.68*a*b)
  }
  k.add(rim,0,y,front+.002,1.581,1.581,1,gold,e.bronze)
  k.rod(0,y,front+.067,-.54,y+.43,front+.067,.096,ink,e.dark,stem)
  k.rod(0,y,front+.155,.71,y+.36,front+.155,.063,ink,e.dark,stem)
  k.rod(0,y,front,0,y,front+.206,.158,bronze,e.bronze,stem)
  k.ball(0,y,front+.207,.112,.112,.026,gold,e.bronze)
}

export function collegeDoor(k:Kit){
  const z=-4.125
  k.add(thin,0,1.41,z+.036,2.78,2.442,.127,ink,e.dark)
  for(const a of pair){
    const x=a*.626
    k.add(thin,x,1.389,z+.139,1.223,2.366,.134,0x904027,m.upright)
    for(const [h,y] of [[.573,.662],[1.147,1.679]]){
      k.add(thin,x,y,z+.218,1.009,h,.066,0x713026,m.upright)
      k.add(thin,x,y,z+.255,.935,h-.069,.036,h>1?glass:0xb75d30,
        h>1?[31,2,2,24+a]:m.upright)
      if(h>1){
        k.box(x,y,z+.284,.039,h-.049,.035,0xbb6a45,m.upright)
        k.box(x,y,z+.284,.948,.038,.035,0xbb6a45,m.oak)
      }
    }
    k.add(thin,x,1.063,z+.226,1.179,.081,.018,0xc28148,e.bronze)
    k.rod(a*.286,1.06,z+.235,a*.286,1.06,z+.336,.058,bronze,e.bronze,stem)
    k.add(shell,a*.293,1.061,z+.34,.156,.039,.044,gold,e.bronze)
    k.add(thin,1.402*a,1.465,z+.078,.243,2.522,.292,granite,e.stone(.243,2.522,.292))
  }
  k.add(thin,0,2.686,z+.133,3.317,.231,.372,cream,e.stone(3.317,.231,.372))
  k.add(thin,0,.192,z+.23,3.327,.026,.623,granite,e.stone(3.327,.026,.623))
}

export function sash(k:Kit,x:number,y:number,z:number,w:number,h:number,seed:number,turn=0){
  const dx=Math.sin(turn),dz=Math.cos(turn)
  const layer=(d:number,rise:number,W:number,H:number,D:number,tint:number,f:number|number[],offset=0)=>{
    k.add('b',x+d*dx+offset*dz,y+rise,z+d*dz-offset*dx,W,H,D,tint,f,turn)
  }
  layer(.036,0,w,h,.082,granite,e.stone(w,h,.082))
  layer(.079,0,w-.128,h-.134,.032,ink,e.dark)
  layer(.098,0,w-.193,h-.196,.027,glass,[31,2,2,seed])
  layer(.118,.029,w-.129,.052,.038,cream,0)
  layer(.118,0,.048,h-.136,.038,cream,0)
  layer(.088,-h*.5-.024,w+.184,.096,.245,cream,e.stone(w+.184,.096,.245))
  layer(.076,h*.5+.015,w+.089,.089,.187,granite,e.stone(w+.089,.089,.187))
}

export function racecourse(k:Kit){
  // One physical running surface. The centre circle, touch lines and the
  // concentric lanes are evaluated in metres in the material.
  k.add(pads,0,.245,5.66,22,.106,12.8,0xb75a3d,41)
  for(const a of pair){
    const x=7.35*a
    for(const b of pair){
      const z=5.66+b*1.43
      k.rod(x,.298,z,x,1.608,z,.085,paper,e.steel,stem)
      k.rod(x,.298,z,x+a*.619,.298+.019,z,.055,iron,e.steel,stem)
      k.rod(x+a*.619,.317,z,x+a*.285,1.543,z,.039,iron,e.steel,stem)
      k.rod(x+a*.285,1.543,z,x,1.589,z,.039,iron,e.steel,stem)
    }
    k.rod(x,1.594,4.19,x,1.594,7.13,.093,cream,e.steel,stem)
    k.rod(x+a*.619,.317,4.21,x+a*.619,.317,7.11,.038,iron,e.steel,stem)
    k.rod(x+a*.285,1.543,4.21,x+a*.285,1.543,7.11,.038,iron,e.steel,stem)
    // Woven nets sag towards the stands between the two uprights.
    for(let j=0;j<=20;j++){
      const z=4.23+j*.143
      const sag=.087*Math.sin(j*Math.PI/20)
      k.rod(x+a*.619,.317,z,x+a*(.482+sag),.914,z,.011,paper,0,'pole')
      k.rod(x+a*(.482+sag),.914,z,x+a*.285,1.543,z,.011,paper,0,'pole')
    }
    for(let r=1;r<=9;r++){
      const t=r/10,y=.317+1.226*t,d=t<.5?.619-.274*t:.679-.394*t
      let x1=x+a*d,z1=4.23
      for(let j=1;j<=6;j++){
        const x2=x+a*(d+.087*Math.sin(j*Math.PI/6)*(1-2*Math.abs(.5-t))),z2=4.23+2.86*j/6
        k.rod(x1,y,z1,x2,y,z2,.011,paper,0,'pole')
        x1=x2;z1=z2
      }
    }
    for(const b of pair)for(const d of pair)
      k.add(thin,6.6*a+b*2.567,.312,13.92+d*.338,.185,.35,.123,iron,e.steel)
    for(let j=-2;j<=2;j++)
      k.add(thin,6.6*a,.538,13.92+j*.193,6.68,.102,.176,0xb17949,m.oak)
  }
}
