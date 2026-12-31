import * as T from 'three'
import { custom, distantCanopies, fineFoliage, groundCover, shapes, type Kit } from './kit.ts'
import { sin, cos, pi, TAU, rand } from './math.ts'
import { strand } from './shoreline.ts'

type V=T.Vector3
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
const Y=v(0,1,0),X=v(1,0,0)
const tones=[
  [0xe8ab78,0xda8455,0xf2c89b,0xe7b496],
  [0xcf7861,0xf2beaa,0xd7ae85,0xe8ccba],
  [0x646d71,0x706876,0x808d8b,0xa98268],
  [0xae805b,0xd3a37e,0xc3a37e,0x946747],
  [0x607145,0x828341,0x516a44,0x8a6930],
  [0xd7c7aa,0xe3c8a9,0xe7d9c8,0xf2e1cd],
]
const length=[.061,.125,.093,.268,.211,.078]
export const names=['whelk','coral','pebble','driftwood','kelp','sandDollar']

// All six pieces use one local space. X runs along the tide line. UV.x
// follows the length of a branch or whorl and UV.y describes the lip.
function specimen(type:number,simple:boolean){
  const vertices:number[]=[],uv:number[]=[],tri:number[]=[]
  const add=(p:V,u:number,t:number)=>{
    vertices.push(p.x,p.y,p.z)
    uv.push(u,t)
    return vertices.length/3-1
  }
  type Row=[V,number,number?,number?]
  function sweep(data:Row[],n:number,axis=Y,recess=0){
    const start=vertices.length/3
    let top=axis
    for(let i=0;i<data.length;i++){
      const [center,r,width=r,tint=0]=data[i]
      const dir=data[Math.min(data.length-1,i+1)][0].clone().sub(data[Math.max(i-1,0)][0]).normalize()
      const right=dir.clone().cross(top).normalize()
      top=right.clone().cross(dir)
      for(let j=0;j<n;j++){
        const a=TAU*j/n
        // Bleached wood loses its bark in strands. Branch ends have a
        // fractured contour and longitudinal splits, including the rim.
        const rough=type===3?1+.082*cos(5*a+.43*i)+.044*sin(3*a+.26*i)
          :type===1?1+.059*cos(6*a)+.043*sin(3*a+i):1
        const p=center.clone().addScaledVector(top,r*cos(a)*rough).addScaledVector(right,width*sin(a)*rough)
        if(type===3&&(i===0||i===data.length-1))
          p.addScaledVector(dir,r*(.174*cos(3*a)+.087*sin(7*a)))
        if(type===4)
          p.addScaledVector(top,.217*width*sin(a)*sin(i*.74+center.z*53))
        const id=add(p,i/(data.length-1),tint)
        if(i){
          const next=id+(j===n-1?1-n:1)
          tri.push(id-n,next-n,id,next-n,next,id)
        }
      }
    }
    const last=start+n*(data.length-1)
    const end=data.at(-1)!,tangent=end[0].clone().sub(data.at(-2)![0]).normalize()
    const a=add(data[0][0],0,type===3?1:data[0][3]??0)
    const b=add(end[0].clone().addScaledVector(tangent,-recess),1,recess?-1:end[3]??0)
    for(let j=0;j<n;j++){
      const next=(j+1)%n
      tri.push(a,start+next,start+j,b,last+j,last+next)
    }
  }
  if(type===0){
    // Three turns around an elevated spire. Leave a shadowed recess
    // inside the flared last whorl, visible from the shore.
    const turns=simple?36:96,rows:Row[]=[]
    for(let j=0;j<=turns;j++){
      const t=j/turns,a=t*TAU*3.08+.4,r=Math.exp(3.21*(t-1))
      const g=(.006+.18*r)*(1+(simple?0:.034*sin(t*TAU*32)))
      rows.push([v(.304*r*cos(a),.384-.222*r,.304*r*sin(a)),g,g*.972,t>.977?.87:0])
    }
    sweep(rows,simple?7:16,Y,.105)
  }else if(type===1){
    function fork(a:V,b:V,r:number){
      const at=(f:number)=>a.clone().lerp(b,f)
      const rows:Row[]=[[a,r],[at(.613),.738*r],[at(.859),.921*r]]
      if(!simple)rows.push([at(.961),.886*r,.886*r,.58])
      rows.push([b,.681*r,.681*r,.89],[at(1.012),.467*r,.467*r,.34])
      sweep(rows,simple?7:16,Y,r*.364)
    }
    const a=v(-.413,.05,-.088),b=v(-.124,.038,-.018),c=v(.188,.069,.004)
    fork(a,b,.084)
    fork(b,c,.089)
    fork(c,v(.458,.139,.073),.073)
    fork(b,v(-.025,.179,-.234),.068)
    fork(b,v(-.189,.209,.222),.068)
    fork(c,v(.34,.246,-.177),.069)
    fork(v(-.263,.048,-.052),v(-.354,.171,.104),.061)
  }else if(type===2){
    const geo=new T.IcosahedronGeometry(1,simple?1:7)
    const shared=new Map<string,number>()
    const p=geo.attributes.position
    for(let j=0;j<p.count;j++){
      const a=new T.Vector3().fromBufferAttribute(p,j)
      const r=1+.055*sin(a.x*6+a.z*7)+.063*cos(a.y*7-a.x*3)
      const tag=[a.x,a.y,a.z].map(x=>Math.round(x*100000)).join(',')
      if(!shared.has(tag))
        shared.set(tag,add(v(.462*a.x*r+.074*a.z,.093+.167*a.y*r,.326*a.z*r),a.x,a.z))
      tri.push(shared.get(tag)!)
    }
    geo.dispose()
  }else if(type===3){
    const a=v(-.48,.055,.034),b=v(-.17,.047,-.029),c=v(.132,.063,.016)
    sweep([[a,.059,.053,1],[v(-.463,.052,.038),.076,.067,.74],[v(-.419,.041,.04),.084],
      [v(-.284,.056,.007),.059],[b,.067],[v(-.133,.051,-.024),.073],[v(-.027,.039,-.008),.049],
      [c,.053],[v(.188,.067,.009),.061],[v(.263,.062,-.011),.036],
      [v(.458,.093,-.052),.033],[v(.494,.089,-.041),.018,.017,1]],simple?7:22)
    sweep([[b,.049],[v(-.079,.119,-.105),.033],[v(.059,.171,-.172),.018,.016,1]],simple?6:11)
    sweep([[c,.043],[v(.22,.072,.108),.027],[v(.445,.109,.173),.012,.016,1]],simple?6:11)
  }else if(type===4){
    // Flexible stipes and blades with a conspicuous midrib. The upper
    // and lower surfaces are both modelled, including the curled tips.
    const root=v(-.413,.011,.014)
    for(let b=-2;b<=2;b++){
      const extent=[.579,.682,.851,.626,.466][b+2]
      const angle=[-.317,-.087,.064,.179,.267][b+2]
      const rows:Row[]=[],steps=simple?6:16
      for(let j=0;j<=steps;j++){
        const t=j/steps,w=Math.sin(t*pi)
        const p=v(extent*t+.035*w*sin(6*t+2*b),
          .017+.024*sin(8*t+1.37*b)*w+(.038+.027*cos(6*t+b))*t*t,
          angle*t+.031*sin(8*t+1.2*b)*w).add(root)
        const r=.004+w*(.044+.011*sin(11*t+b)+.007*cos(27*t-b))
        rows.push([p,.004+.007*w,r,.48*w])
      }
      sweep(rows,simple?4:8)
    }
    sweep([[v(-.497,.014,.011),.011],[root,.035],[v(-.337,.022,.058),.023]],simple?6:12)
    for(let i=0;i<4;i++){
      const x=-.389+i*.03
      const y=.044+.013*sin(i*2)
      const z=.012+.045*cos(i*3)
      sweep([[v(x-.029,y-.021,z),.003],[v(x-.006,y,z),.024],
        [v(x+.014,y,z),.021],[v(x+.029,y-.002,z),.006]],simple?6:10)
    }
  }else{
    // Low pentaradial test with a rolled edge. The petaloid pores use
    // the same object coordinates on the close and middle meshes.
    const bands:Row[]=[
      [v(0,-.043,0),.237],[v(0,-.006,0),.452],[v(0,.044,0),.489],
      [v(0,.071,0),.426],[v(0,.118,0),.256],[v(0,.14,0),.066],
    ]
    sweep(bands,simple?15:50,X)
    for(let i=0;i<vertices.length;i+=3){
      const a=Math.atan2(vertices[i+2],vertices[i])
      const r=1+.032*cos(5*a)-.039*Math.pow(Math.max(0,-cos(5*a)),12)
      vertices[i]*=r
      vertices[i+2]*=r*.896
    }
  }
  const g=new T.BufferGeometry().setIndex(tri)
    .setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    .setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
  return g
}
export const pieces=names.map((_,type)=>{
  const fine=specimen(type,false),mid=specimen(type,true)
  const id=custom(fine)
  distantCanopies.set(id,custom(mid))
  fineFoliage.add(id)
  groundCover.add(id)
  return id
})

// Sample the bevel in small patches, following its long edge. A proposed
// piece, including the middle-distance mesh, must fit on the same sandy
// face. Keep the original fan shells and approach routes untouched.
export function wrack(k:Kit,occupied:T.Sphere[]){
  const points=shapes[strand].getAttribute('position')
  const face=new T.Triangle(),p=new T.Vector3(),bary=p.clone()
  const up=new T.Quaternion(),along=new T.Quaternion(),turn=new T.Quaternion()
  const old=k.near
  k.near=true
  for(let i=0;i<points.count;i+=3){
    face.setFromAttributeAndIndices(points,i,i+1,i+2)
    const center=face.getMidpoint(new T.Vector3())
    // Seed per face and per attempt group. Refining one rim or leaf must
    // never reshuffle all the other coves on the beach.
    const patch=rand(387461+Math.imul(0x4923f771,i))
    if(center.z<97||center.y>-.013||center.y<-.554||patch()<.44)continue
    const normal=face.getNormal(new T.Vector3())
    up.setFromUnitVectors(Y,normal)
    const edges=[[face.a,face.b],[face.b,face.c],[face.c,face.a]]
      .sort(([a,b],[c,d])=>Math.abs(a.y-b.y)-Math.abs(c.y-d.y))
    const [a,b]=edges[0]
    const axis=b.clone().sub(a).normalize().applyQuaternion(up.clone().invert())
    const heading=Math.atan2(-axis.z,axis.x)
    const seed=patch()*TAU,count=1+Math.floor(8*patch()**2)
    const dominant=Math.floor(patch()*6)
    for(let j=0;j<count;j++){
      const r=rand((patch()*4294967296)>>>0)
      const type=j&&r()<.45?dominant:Math.floor(r()*6)
      const size=length[type]*(.75+.6*r())
      const c=tones[type][Math.floor(4*r())]
      const spread=type===3||type===4?.43:2.86
      const yaw=heading+(r()-.5)*spread+(r()<.5?pi:0)
      const id=pieces[type],radius=size*.576
      along.setFromAxisAngle(Y,yaw)
      turn.copy(up).multiply(along)
      const sphere=new T.Sphere(center.clone(),radius)
      const direction=b.clone().sub(a).normalize()
      for(let attempt=0;attempt<7;attempt++){
        const at=sphere.center
        at.copy(center).addScaledVector(direction,.78*sin(seed)+1.7*(r()-.5))
          .addScaledVector(direction.clone().cross(normal),.322*(r()-.5))
        if(!face.containsPoint(at)||occupied.some(s=>s.intersectsSphere(sphere)))continue
        let fits=true
        for(const shape of [id,distantCanopies.get(id)!]){
          const xyz=shapes[shape].getAttribute('position')
          for(let j=0;j<xyz.count;j++){
            p.fromBufferAttribute(xyz,j).multiplyScalar(size).applyQuaternion(turn).add(at)
            face.getBarycoord(p,bary)
            if(Math.min(bary.x,bary.y,bary.z)<.002){fits=false;break}
          }
          if(!fits)break
        }
        if(!fits)continue
        occupied.push(sphere)
        k.base.makeRotationFromQuaternion(up).setPosition(at.x+k.originX,at.y,at.z)
        k.add(id,0,0,0,size,size,size,c,[19,type+1,0,0],yaw)
        break
      }
    }
  }
  k.near=old
  k.at()
}

export const wrackFinish=`
   float gloss=.24;
   float grain=noise(Q.xz*.179+Q.y*.217);
   float detail=1.-smoothstep(.013,.086,length(fwidth(Q)));
   if(V.y==1.){
     float rib=pow(.5+.5*sin(U.x*201.1),4.);
     a*=1.+.19*U.y+.14*grain-.23*rib*detail;
     a=mix(a,vec3(.182,.054,.023),1.-smoothstep(-.814,.49,U.y));
     gloss=.75;
   }else if(V.y==2.){
     vec2 q=(Q.xz+vec2(.36,.71)*Q.y)*44.;
     float pin=length(fract(q)-.5);
     a*=.932+.176*grain-.191*detail*(1.-smoothstep(.107,.292,pin));
     a*=.87+.13*smoothstep(-.56,-.17,U.y);
     a=mix(a,vec3(.912,.821,.701),.74*smoothstep(.22,.85,U.y));
   }else if(V.y==3.){
     float stria=abs(Q.x+.381*Q.y+.45*Q.z+.087*(grain-.5)-.14);
     a*=.75+.41*grain;
     a=mix(a,vec3(.831,.768,.69),.62*detail*(1.-smoothstep(.01,.035,stria)));
     gloss=.61;
   }else if(V.y==4.){
     float grainLine=213.*Q.z+66.*Q.y+2.*sin(9.*Q.x)+5.*grain;
     float knot=noise(vec2(Q.x*.096,Q.z*1.24+Q.y*.633+.012*sin(Q.x*17.)));
     float crack=pow(.5+.5*cos(grainLine),8.)*smoothstep(.42,.915,knot);
     a*=.793+.28*grain+detail*(.31*(knot-.5)-.39*crack+.055*sin(grainLine*1.87));
     float core=length(Q.yz-vec2(.055,.034));
     float circle=.873+.124*sin(core*419.+grain*4.);
     a=mix(a,vec3(.713,.551,.392)*circle,smoothstep(.74,.992,U.y));
   }else if(V.y==5.){
     float blade=.5+.5*cos(U.x*83.+4.*grain);
     a*=.748+.304*U.y+.315*grain+.133*detail*blade;
     a=mix(a,vec3(.429,.382,.149),.59*(1.-smoothstep(-.411,-.268,Q.x)));
     gloss=.86;
   }else{
     vec2 p=Q.xz*vec2(1.,1.116);
     float radius=length(p);
     float rot=mod(atan(p.y,p.x+.00001)+.628319,1.256637)-.628319;
     vec2 pod=radius*vec2(cos(rot),sin(rot))-vec2(.178,0.);
     float rib=length(pod*vec2(6.72,18.));
     float petal=1.-smoothstep(.079,.352,abs(rib-.863));
     float pores=pow(.5+.5*cos(258.*pod.x),3.);
     float ridge=exp(-436.*abs(pod.y))*(1.-smoothstep(.91,1.093,rib));
     a*=.787+.245*grain-(.128+.344*pores)*petal*detail+.215*ridge;
     a*=1.-.115*pow(.5+.5*sin(281.*radius+3.*grain),4.)*detail;
   }
   float damp=max(wet,smoothstep(.039,.618,-P.y));
   a*=mix(1.,.729,damp)*(.605+.395*smoothstep(-.016,.108,Q.y));
   spec+=day*(.158+.523*damp)*gloss*pow(max(0.,dot(eye,reflect(-sun,n))),mix(25.,91.,gloss));
`
