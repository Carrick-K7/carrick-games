import {Sculpt,PI,TAU,sin,cos,abs} from './mesh.mjs'
// Orthographic paint projections on separate plates. Dimensions in the side elevation.
export function buildTruck(l){
 const g=new Sculpt('atlas'+l,l),hi=l===2,mid=l>=1;
 const X=a=>a*.0111,Y=a=>(342.5-a)*.00915,Z=a=>(a-543.5)*.00915;
 const P=(x,y,z)=>[X(x),Y(y),Z(z)], side=p=>[(543.5+p[2]/.00915)/1086,1-(342.5-p[1]/.00915)/362];
 g.radius=.34;
 const auto=(p,n)=>n[1]>.50&&p[2]<-1.2?[(120-p[0]/.0111)/1086,1-(141-((p[2]+1.2)*28))/362]:abs(n[0])>.47?side(p):[(n[2]>0?971+p[0]/.0111:120-p[0]/.0111)/1086,side(p)[1]];
 const skin=(uv=auto,v=1.19)=>g.use('rescue',[v,v,v],uv)
 const armor=(v=1)=>g.use('metal',[1.28*v,1.24*v,1.07*v],null,.78);
 const cut=(x,w,a,r=1.5)=>g.panel(0,X(x),X(w),a.map(([z,y])=>[Y(y),Z(z)]),mid?r*.009:0);
 const slab=(x,y,z,w,h,d,r=0,rot)=>g.box(...P(x,y,z),X(w),.00915*h,.00915*d,hi?r*.009:0,rot)
 const bar=(a,b,r,n=hi?10:6)=>g.pin(P(...a),P(...b),.00915*r,n)
 const sides=[-1,1];
 armor(.68);slab(0,247,546,130,46,509)
 skin();cut(0,181,[[259,196],[290,162],[393,139],[446,87],[472,79],[797,79],[820,104],[820,238],[800,255],[767,199],[713,199],[693,235],[633,235],[620,202],[555,202],[527,235],[432,235],[412,201],[338,201],[302,245],[257,235]],4);
 // Roof follows the stepped crew capsule.
 armor();cut(0,158,[[437,90],[455,77],[790,77],[808,96]],2)
 skin();cut(0,178,[[252,237],[258,185],[304,185],[314,196],[294,259],[264,259]])
 skin();cut(0,180,[[805,229],[834,231],[826,264],[807,257]])
 if(mid){
  // Raised inspection covers on the sloping upper surface.
  for(const sign of sides){
   armor(1.07);slab(sign*37,150.1,342,25,4,27,1.8,[.22,0,0])
   if(hi)for(let i=-2;i<=2;i++){
    armor(.61);slab(sign*37,147.65-i*1.1,342+i*5,20,1.6,2.4,.3,[.22,0,0])
   }
  }
  for(const z of [488,559,744]){
   armor(.82);slab(0,75,z,92,7,57,1.5);skin();slab(0,71,z,80,6,43,1.3)
  }
  skin();cut(0,54,[[464,62],[469,55],[502,55],[526,73],[473,73]],2)
  for(const s of sides){
   armor(1.15);bar([s*65,78,611],[s*65,70,621],2.1);bar([s*65,70,621],[s*65,70,759],2.1);bar([s*65,70,759],[s*65,78,768],2.1)
   for(let z=638;z<766;z+=40)bar([s*65,70,z],[s*65,79,z],1.5)
   for(let z of [603,781]){
    armor(.74);slab(s*67,74,z,9,12,9,1.4);bar([s*67,73,z],[s*67,3,z],.86);
   }
   skin();slab(s*45,161,820,88,135,8,3);
   armor(.6);slab(s*5,174,825,3,19,3,.5)
   if(hi)for(let y of [132,198]){skin();slab(s*82,y,825,17,13,4,2)}
   // Front light cages, glazing rims and bumper.
   armor(.9);bar([s*4,102,427],[s*4,142,389],2);
   bar([s*87,98,435],[s*89,145,391],3.1)
   skin();slab(s*72,204,257,49,38,9,3)
   if(hi){
    armor(.8);for(let x=53;x<90;x+=6)bar([s*x,192,251],[s*x,215,251],.7)
    for(let y=192;y<=215;y+=6)bar([s*51,y,251],[s*92,y,251],.6)
    g.use('silver',0xad9784,null,.68);
    g.tube([[43*s,234,255],[43*s,257,250],[40*s,264,249],[32*s,265,249],[30*s,258,250],[30*s,234,255]].map(a=>P(...a)),.022,10)
   }
   armor();bar([s*65,249,256],[s*95,229,255],3)
   bar([s*44,238,245],[s*30,193,256],3.2);bar([s*42,240,245],[s*4,240,245],3.2)
  }
 }
 for(const s of sides){
  // Subframe, front and rear wheel arches have a modeled return.
  g.joint("body")
  const high=[[258,230],[294,222],[328,186],[407,182],[437,226],[447,235],[428,235],[402,197],[336,202],[306,238],[256,243]];
  const back=[[520,233],[552,179],[634,180],[662,215],[684,215],[707,180],[778,180],[810,230],[821,232],[821,240],[801,240],[772,196],[712,196],[691,225],[652,225],[627,196],[561,196],[534,238]];
  skin(side);cut(s*86,30,high,3);cut(s*86,30,back,2)
  if(mid){
   skin(side);cut(s*91,5,[[404,154],[446,99],[497,96],[502,190],[484,218],[437,218]],1);
   skin(side);cut(s*95,4,[[423,134],[446,101],[497,101],[497,136],[481,144],[427,152]],1)
   skin(side);cut(s*91,5,[[522,85],[598,85],[581,124],[519,124]],1)
   for(let [z,y,w,h] of [[653,156,68,46],[743,158,75,39],[696,111,139,34]]){
    skin(side);slab(s*96,y,z,13,h,w,4)
    if(hi)for(let j of sides){
     skin(side);slab(s*103,y,z+j*(w*.32),3,h+1,5,1)
    }
   }
   armor(.72);bar([s*86,104,430],[s*103,110,421],1.6);
   bar([s*87,150,420],[s*103,145,421],1.6);skin();slab(s*103,129,422,8,34,12,3)
   armor(.85);
   for(let z of [448,520])bar([s*90,224,z],[s*95,283,z],2.4);
   for(let y of [254,282]){skin(side);slab(s*89,y,485,22,9,66,1.9)}
   g.use('rubber',0x302f2a);slab(s*85,248,819,25,60,5)
   if(hi){
    for(let [z,y] of [[480,174],[591,147],[591,173],[773,112]]){
     armor(1.17);g.tube([[93*s,y,z-8],[98*s,y,z-7],[98*s,y,z+7],[93*s,y,z+8]].map(a=>P(...a)),.016,8)
    }
    for(let [y,z0,z1] of [[107,533,579],[112,533,579],[117,533,579]]){armor(.5);bar([s*94,y,z0],[s*94,y,z1],1.4)}
    for(const path of [high.slice(0,6),back.slice(0,10)]){
     armor(1.48);g.tube(path.map(([z,y])=>P(s*101,y+.8,z)),.011,7)
    }
    for(const [z,y] of [[471,212],[438,202],[489,190],[491,105],[773,187],[740,187],[782,207],[608,186],[575,186],[360,190]]){
     g.use('silver',0x918470,null,.8);bar([s*94,y,z],[s*102,y,z],1.6,6)
    }
   }
  }
  // Form the rubber cross-section, sidewall bead, recessed hubs, then staggered tread.
  for(let z of [373,593,739]){
   g.joint('wheel_'+(s<0?'L':'R')+'_'+[373,593,739].indexOf(z))
   const yc=279.2,n=hi?48:mid?24:14;
   g.setPivot(...P(76*s,yc,z),0,0,-s*PI/2);
   const tracks=(p,n)=>abs(n[0])>.68?side(p):[(34+((p[0]*s/.0111)-76)*.94)/1086,1-(280+(p[1]-.579)*59)/362]
   skin(tracks,1.02);
   let rows=mid?[[-24,53],[-21,59],[-17,62],[15,62],[20,60],[23,54],[24,42],[22,33],[19,29]]:[[-22,57],[-17,62],[17,62],[23,56],[23,28]];
   g.loft(rows.map(([x,r])=>[X(x),0,0,r*.00915,r*.00915]),n)
   if(mid){
    skin(side,1.25);g.loft([[18,30],[21,29],[22,24],[24,18],[26,14]].map(([x,r])=>[X(x),0,0,r*.00915,r*.00915]),n)
    for(let j=0;j<12;j++){
     const a=TAU*j/12;armor(.83)
     if(hi)g.pin([.192*cos(a),.23,.192*sin(a)],[.192*cos(a),.263,.192*sin(a)],.013,6)
    }
   }
   g.restore()
   if(hi){
    for(let i=0;i<42;i++)for(const band of [-1,1]){
     const a=TAU*(i+.25*band)/42,c=cos(a),u=sin(a)
     skin(tracks,.94)
     slab(s*(76+band*10),yc-61.7*c,z+61.7*u,20,4,6.3,0,[a,.31*band,0])
    }
   }
  }
 }
 return g
}
// Keep the actual six-wheel undercarriage on the ground when the Atlas is
// destroyed. The crew compartment buckles above the wheel arches.
export function stranded(){
 const g=buildTruck(0)
 g.name='stranded'
 const lower=y=>y<1.05?y:1.05+(y-1.05)*.318
 for(const part of g.parts.values()){
  const wheel=part.j.startsWith('wheel_')
  if(wheel)part.m='rubber'
  const a=part.v
  for(let i=0;i<a.length;i+=11){
   const y=a[i+1],z=a[i+2]
   if(!wheel&&y>1.05){
    a[i+1]=lower(y)
    // Inverse transpose of the compressed upper hull.
    a[i+4]/=.318
    const d=Math.hypot(a[i+3],a[i+4],a[i+5])||1
    for(let k=3;k<6;k++)a[i+k]/=d
   }
   const soot=wheel?.043:.26+.132*cos(7*z+3*y)
   a[i+8]*=soot*1.3;a[i+9]*=soot*.83;a[i+10]*=soot*.69
  }
  // The piece radius remains conservative under a vertical compression.
  if(!wheel)for(let i=1;i<part.pieces.length;i+=8)part.pieces[i]=lower(part.pieces[i])
 }
 g.joint('body')
 for(const s of [-1,1])for(const z of [373,593,739]){
  g.setPivot(.847*s,.579195,(z-543.5)*.00915,0,0,-s*PI/2)
  g.use('painted',0x42392f)
  g.loft([[.233,0,0,.335,.335],[.266,0,0,.31,.31],[.276,0,0,.256,.256],[.261,0,0,.221,.221]],14)
  g.use('rubber',0x12110f)
  g.loft([[.258,0,0,.208,.208],[.278,0,0,.17,.17]],10)
  g.use('painted',0x4a4238)
  g.loft([[.275,0,0,.101,.101],[.295,0,0,.083,.083]],8)
  for(let i=0;i<6;i++){
   const a=TAU*i/6,x=.215*cos(a),v=.215*sin(a)
   g.pin([x,.257,v],[x,.285,v],.025,5)
  }
  g.restore()
 }
 g.use('metal',0x3b3228,null,.67)
 g.panel(0,0,1.86,[[1.253,-1.63],[1.534,-1.085],[1.43,-.482],[1.583,.541],[1.46,1.463],[1.511,2.08],[1.262,2.399]],.041)
 g.use('rubber',0x0c0a08)
 g.box(0,1.491,-.338,.831,.063,.835)
 g.use('painted',0x362c22)
 g.box(.022,1.539,-.765,1.363,.056,.753,0,[.158,0,0])
 for(const s of [-1,1]){
  g.box(s*.954,1.212,.29,.056,.063,3.955,0,[-.062*s,0,0])
  for(let i=0;i<3;i++)g.box(s*1.021,1.099,.642*i-.275,.096,.235,.593,0,[s*.073,.043,.11*s])
 }
 return g
}
