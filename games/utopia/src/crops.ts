import { type Kit, distantCanopies, horizonCanopies, mapCanopies } from './kit.ts'
import { cos,sin,TAU } from './math.ts'
import { homesteads,cropPhase } from './islanders.ts'
import { Shoot, point, polar } from './shoot.ts'
import type { Vector3 } from 'three'

// All seasonal forms of one plant share its base and its lateral shoots.
// A head or fruit can develop without moving the root to a different row.
function wheat(g:Shoot,stage:number){
  const count=[3,5,7][g.detail]
  for(let i=0;i<count;i++){
    const a=i*2.4+.21,u=i===0?0:.131+.022*(i%4)
    const root=polar(point(0,-.041,0),a,u*.371,0)
    const joint=polar(root,a,u*.664,.417+.094*cos(i*6.73))
    const tip=polar(joint,a,.062,.337+.092*sin(i*3.87))
    g.stem(root,joint,.0153)
    g.stem(joint,tip,.0117)
    if(g.detail||i===0){
      g.blade(joint,a+.458,.201,.132,.021,.063)
      g.blade(root.clone().lerp(joint,.614),a+2.741,.246,.061,.024,.128)
      if(g.detail)g.blade(root.clone().lerp(joint,.226),a+1.44,.232,.078,.025,.09)
    }
    if(!stage)continue
    const h=stage===1?.131:.198
    const end=polar(tip,a,.062,h)
    g.bud(tip,end,g.detail===2?.012:g.detail===1?.019:.0275,4)
    if(g.detail===0)continue
    const grains=g.detail===2?10:5
    for(let j=0;j<grains;j++){
      const branch=tip.clone().lerp(end,.043+.855*j/grains)
      const angle=a+2.932*j+.274*sin(j*3.8)
      const awn=polar(branch,angle,.027+.003*sin(4.7*i+j),.052)
      g.bud(branch,awn,.0147,5)
      if(g.detail===2)g.stem(awn,polar(awn,angle,.019,.065+.027*cos(j)),.0024,5)
    }
  }
}

function tomato(g:Shoot,stage:number){
  const root=point(0,-.052,0),turns=10
  const joint=(i:number)=>polar(root,i*.88,.044,.118*i)
  const cane=point(0,1.213,0)
  g.stem(root,cane,.014,9)
  for(let j=0;j<turns;j++){
    const n=joint(j+1)
    g.stem(joint(j),n,.0143)
    const a=j*2.399+.3
    if(j%3===0&&g.detail){
      // The short tie bridges the stem and the stake at the same height.
      g.stem(n,point(0,n.y,0),.018,10)
    }
    if(j<1 || !g.detail && j%2===0)continue
    const o=polar(n,a,.239+.072*cos(j*1.97),.066)
    g.stem(n,o,.009)
    g.blade(o,a,.068,-.043,.052,.029)
    if(g.detail)for(const side of [-1,1]){
      for(let k=0;k<g.detail+1;k++){
        const axil=n.clone().lerp(o,.392+.542*k/(g.detail+1))
        g.blade(axil,a+side*(1.339-.215*k),.135-.019*k,-.035+.014*k,.039,.023)
      }
    }
  }
  for(let j=0;j<4;j++){
    // Alternate the trusses through the gaps between compound leaves.
    // The fruit hangs below its own node, level with the previous leaf.
    const i=j*2+3,o=joint(i),angle=[.576,6.178,4.241,Math.PI][j]
    const center=polar(o,angle,.198,.053)
    if(!stage)continue
    g.stem(o,center,.0095)
    if(stage===1){
      blossom(g,center,angle,.045,5,8)
      continue
    }
    const radius=stage===2?.047:.074
    const end=polar(center,angle,.028,-.061)
    g.stem(center,end,.007)
    const foot=polar(end,angle,.012,-1.731*radius)
    g.bud(end,foot,radius,7,true)
    if(g.detail)for(let b=0;b<5;b++)g.blade(end,angle+TAU*b/5,.797*radius,-.013,.012,.009,3)
    if(j===3)blossom(g,center,angle,.044,5,8)
  }
}
function blossom(g:Shoot,o:Vector3,angle:number,size:number,petals:number,kind:number){
  if(g.detail===0){
    g.bud(o,polar(o,angle,0,size*1.53),size*1.11,kind)
    return
  }
  for(let i=0;i<petals;i++){
    const a=angle+i*TAU/petals
    g.blade(o,a,size,size*.49,size*(petals>4?.302:.543),.004,kind)
  }
  g.bud(o,polar(o,angle,.003,size*.68),.272*size,12)
}
function mustard(g:Shoot,stage:number){
  const base=point(0,-.058,0),end=point(.034,.933,.019)
  g.stem(base,end,.018)
  const branches=g.detail===0?3:6
  for(let i=0;i<branches;i++){
    const a=i*2.4,r=.21+.095*sin(i*4.3)
    const joint=base.clone().lerp(end,.32+i*.087)
    const tip=polar(joint,a,r,.368+.093*cos(i))
    g.stem(joint,tip,.009)
    g.blade(joint,a+1.24,.236,.098,.058,.04,1,.242)
    if(g.detail)g.blade(base.clone().lerp(end,.136+i*.035),a,.286,.033,.094,.109,1,.271)
    if(!stage)continue
    blossom(g,tip,a,.058,4,6)
    if(g.detail)for(let j=0;j<(g.detail===2?4:2);j++){
      const origin=joint.clone().lerp(tip,.617+.079*j)
      const side=polar(origin,a+2.4*j,.083,.08)
      g.stem(origin,side,.0048)
      blossom(g,side,a+j,.043,4,6)
    }
  }
  if(stage)blossom(g,end,.142,.069,4,6)
}

function cabbage(g:Shoot,stage:number){
  const maturity=stage/3,center=.176+.11*maturity,span=center-.031
  const core=[.51,.61,.636][g.detail]
  const seat=point(0,center-span*core,0)
  g.stem(point(0,-.046,0),seat,.045)
  for(let i=0;i<5;i++)g.wrapper(.36+TAU*i/5,i,5,-1,center,span,1,0)
  // Stagger the broad lower cups under the folded crown. At distance
  // remove whole inner whorls and keep the five-leaf ground rosette.
  const layers=g.detail===0?[[3,1,2.525]]:g.detail===1?
    [[3,1,1.91],[3,.818,2.873]]:
    [[4,1,1.837],[3,.903,2.237],[3,.816,2.623],[3,.74,2.964]]
  for(const [tier,[count,scale,maxArc]] of layers.entries()){
    for(let i=0;i<count;i++){
      const a=[.24,1.11,2.163,3.132][tier]+TAU*i/count
      const arc=(maxArc+.069*sin(3.7*a))*(.67+.33*maturity)
      g.wrapper(a,i,count,tier,center,span,scale,arc)
    }
  }
  if(stage){
    const segments=[3,5,10][g.detail]
    const rows=Array.from({length:segments-1},(_,i)=>{
      const angle=Math.PI*(i+1)/segments
      return [.5-.5*cos(angle),sin(angle),.68+.21*sin(angle)]
    })
    g.solid(seat,point(0,center+span*core,0),13,.283*core,rows,[5,9,18][g.detail])
  }
}

// Three cuts for each growth interval. Only the stem populations and
// secondary folds thin with distance. A plot never changes its planting grid.
export const cropShapes=[wheat,tomato,mustard,cabbage].map((form,species)=>
  Array.from({length:4},(_,stage)=>{
    const cut=[0,1,2].map(detail=>{
      const mesh=new Shoot(detail)
      form(mesh,stage)
      return mesh.finish(['wheat','tomato','mustard','cabbage'][species]+'-'+stage+'-'+detail)
    })
    distantCanopies.set(cut[2],cut[1])
    distantCanopies.set(cut[1],cut[0])
    for(const k of cut.slice(1)){
      horizonCanopies.set(k,cut[0])
      mapCanopies.set(k,cut[0])
    }
    return cut
  }))

export function fields(k:Kit,t:number,eye:{x:number;y:number;z:number}){
  for(const [i,{x,s}] of homesteads.entries()){
    const species=i%4,phase=cropPhase(t,i)
    const tone=[0x91a440,0x669441,0x7f9f31,0x7fac58][species]
    k.at(x,0,26.5*s)
    for(let row=-6;row<=6;row++){
      if(!row)continue
      for(let j=0;j<18;j++){
        const a=row*14.44+3.915*j+.34*i
        const jitter=.5+.5*sin(a*2.73)
        const value=phase+.107*(jitter-.5)*sin(phase*Math.PI)
        const stage=value<.27?0:value<.48?1:value<.71?2:3
        const z=(j-8.5)*.735+.038*cos(a*1.23)
        const dx=row+.044*sin(a)
        const d2=(eye.x-x-dx)**2+eye.y**2+(eye.z-26.5*s-z)**2
        const detail=d2<121?2:1
        const width=(.358+.625*value)*(.766+.181*jitter)
        const h=(.225+.735*value)*(.814+.221*jitter)
        k.add(cropShapes[species][stage][detail],dx,.201,z,width,h,width,
          tone,[4,6+species,value,jitter],a)
      }
    }
  }
}

// The growth value drives the palette directly even between bud,
// blossom and ripening. The raised ribs use the across-leaf coordinate.
export const cropShader=`
   // Organ codes are constant within each triangle, but the UVs are
   // perspective-interpolated. Round before selecting fruit or foliage.
   float pigment=floor(U.x+.5);
   float ripe=smoothstep(.503,.948,V.z+.058*(V.w-.5));
   float wax=smoothstep(.435,.89,U.y);
   float back=max(0.,dot(-sun,n));
   a=C;
   if(V.y==6.){
     vec3 straw=mix(vec3(.68,.427,.116),vec3(.994,.807,.389),U.y);
     a=mix(a,straw,ripe);
     if(pigment>3.5){
       vec3 husk=pigment==4.?straw*vec3(.812,.674,.539):straw*vec3(1.086,1.019,.91);
       a=mix(mix(vec3(.484,.598,.16),vec3(.788,.759,.306),V.z),husk,ripe);
     }
   }else if(V.y==7.){
     if(pigment==7.){
       // Lower trusses ripen first. The shoulder under the calyx retains
       // a cooler blush and an occlusion gradient even at full ripeness.
       float shoulder=smoothstep(.36,.93,n.y);
       float red=smoothstep(.556,.933,V.z+.18*(.623-Q.y)+.082*(V.w-.5)-.062*shoulder);
       float oil=noise(Q.xz*1.16+vec2(.741,-.47)*Q.y);
       vec3 carmine=mix(vec3(.751,.207,.113),vec3(.804,.241,.109),.69*V.w+.31*oil);
       a=mix(vec3(.619,.779,.108),vec3(.851,.518,.091),smoothstep(.06,.593,red));
       a=mix(a,carmine,smoothstep(.371,.908,red));
       a*=.966+.077*oil-.088*shoulder;
       float glint=max(0.,dot(eye,reflect(-sun,n)));
       float rim=1.-clamp(dot(n,eye),0.,1.);
       spec+=vec3(.223,.214,.193)*day*(.29*pow(glint,9.)+.71*pow(glint,47.))*(.83+.31*oil);
       spec+=vec3(.074,.084,.102)*day*rim*rim*clamp(n.y+.35,0.,1.);
     }else if(pigment==1.||pigment==3.){
       float midrib=smoothstep(.87,.985,U.y);
       float leaf=noise(vec2(Q.x-Q.z,Q.y+.31*Q.z)*.631);
       a=pigment==1.?mix(vec3(.241,.414,.146),vec3(.377,.588,.18),.639*V.w+.361*leaf):
         vec3(.204,.424,.126);
       a*=.88+.127*leaf+.127*U.y;
       a+=vec3(.104,.086,.049)*midrib;
     }else if(pigment==9.)a=vec3(.666,.512,.283);
     else if(pigment==10.)a=vec3(.729,.618,.448);
     else if(pigment==8.)a=vec3(.999,.816,.19);
   }else if(V.y==8.){
     if(pigment==6.){
       float sunny=.5+.5*sin(14.1*Q.x+17.53*Q.z);
       a=mix(vec3(.956,.676,.054),vec3(1.,.967,.283),.453*sunny+.431*U.y);
       a=mix(a,vec3(.91,.648,.161),.523*ripe);
       em+=a*day*.153;
     }else a=mix(a,vec3(.624,.554,.245),.69*ripe);
   }else{
     float across=1.-U.y;
     float age=smoothstep(-.028,.52,Q.y);
     float reach=length(Q.xz);
     vec3 green=mix(vec3(.148,.409,.211),vec3(.811,.907,.489),age);
     green=mix(green,vec3(.132,.356,.233),.54*smoothstep(.211,.398,reach));
     float branch=15.3*(Q.y+.61*reach-.076*across-.04*across*across);
     float width=max(.012,fwidth(branch));
     float rib=1.-smoothstep(.009,.024+width,abs(fract(branch+.5)-.5));
     rib*=(1.-smoothstep(.067,.34,width))*smoothstep(.02,.12,across)*(1.-across);
     float spine=1.-smoothstep(.002,.088+.092*(1.-age),across);
     a=mix(green,vec3(.839,.929,.614),.52*spine+.369*rib);
     if(pigment==13.)a=vec3(.695,.819,.469);
     spec+=vec3(.117,.122,.112)*day*pow(max(0.,dot(eye,reflect(-sun,n))),14.);
   }
   if(pigment==12.)a=vec3(.978,.453,.029);
   a*=.843+.218*U.y+.097*(speck-.5);
   amb=.647+.317*smoothstep(.016,.773,Q.y)+.13*V.w;
   if(pigment!=7.&&pigment!=9.)em+=a*day*back*(.066+.068*wax);
   soft=.184;
`
