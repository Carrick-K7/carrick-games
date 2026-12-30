import {Sculpt,PI,TAU,sin,cos,abs} from './mesh.mjs'
// Orthographic paint projections on separate plates. Dimensions in the side elevation.
export function buildTruck(l){
 const g=new Sculpt('atlas'+l,l),hi=l===2,mid=l>=1;
 const X=a=>a*.0111,Y=a=>(342.5-a)*.00915,Z=a=>(a-543.5)*.00915;
 const P=(x,y,z)=>[X(x),Y(y),Z(z)], side=p=>[(543.5+p[2]/.00915)/1086,1-(342.5-p[1]/.00915)/362];
 g.radius=.34;
 // The front elevation already accounts for the changing angle of the
 // armour. Projecting bonnet depth as a constant fraction of height both
 // stretched the upper bumper paint and moved the drawn vents uphill.
 const auto=(p,n)=>{
  const front=(120-p[0]/.0111)/1086
  if(n[1]>.93&&p[2]<-1.2)return [front,1-(162-(p[2]/.00915+253.5)*18.5/103)/362]
  if(n[1]>.50&&p[2]<-1.2)return [front,side(p)[1]]
  if(abs(n[0])>.47)return side(p)
  return [n[2]>0?(971+p[0]/.0111)/1086:front,side(p)[1]]
 }
 const skin=(uv=auto,v=1.19)=>g.use('rescue',[v,v,v],uv)
 const armor=(v=1)=>g.use('metal',[1.28*v,1.24*v,1.07*v],null,.78);
 const cut=(x,w,a,r=1.5)=>g.panel(0,X(x),X(w),a.map(([z,y])=>[Y(y),Z(z)]),mid?r*.009:0);
 const slab=(x,y,z,w,h,d,r=0,rot)=>g.box(...P(x,y,z),X(w),.00915*h,.00915*d,hi?r*.009:0,rot)
 const bar=(a,b,r,n=hi?10:6)=>g.pin(P(...a),P(...b),.00915*r,n)
 const sides=[-1,1];
 // Every lug sits on concentric arcs. The original yawed boxes ran
 // outside the rolling radius half-way round the wheel. Taper the return
 // into the shoulder and stagger the chevrons by half a pitch.
 function tread(s,yc,z,tracks){
  g.use('rescue',[.79,.84,.98],tracks)
  const ends=[[-.5,-.32],[-.36,-.5],[.5,-.5],[.5,.31],[.35,.5],[-.5,.5]]
  const triangles=[]
  for(let j=0;j<6;j++){
   const k=(j+1)%6
   triangles.push([j,6+j,k],[k,6+j,k+6])
  }
  for(let j=1;j<5;j++)triangles.push([6,7+j,6+j])
  for(let i=0;i<42;i++)for(const band of [-1,1]){
   const points=[],shade=[]
   for(const top of [0,1])for(const [u,v] of ends){
    const a=TAU*(i+.25*band)/42+band*.084*u+v*(top?.096:.119)
    const r=top?342.5-yc:59.7
    const x=76*s+band*9.4+u*(top?15.42:16.5)
    points.push(P(x,yc-r*cos(a),z+r*sin(a)))
    shade.push(top?1:.55)
   }
   g.poly(points,triangles,null,shade)
  }
 }
 // A formed bead and the hub face already share the wheel pivot. Build
 // the valve, lock-ring, vent lip and tapered nut seats around that same
 // axis. The inner tyre still carries the mud from the rescue sheet.
 function hub(n){
  const lathe=rows=>g.loft(rows.map(([y,r])=>[y,0,0,r,r]),n,1,null,null,false)
  g.use('rubber',0x292823)
  lathe([[.246,.387],[.261,.373],[.274,.349],[.271,.322],[.251,.297]])
  g.use('rubber',0x454039)
  lathe([[.266,.357],[.279,.35],[.28,.344],[.277,.337]])
  g.use('metal',0x646053)
  lathe([[.243,.291],[.266,.284],[.272,.272],[.265,.262],[.253,.251],[.249,.236]])
  // The side photograph already depicts a ring of fasteners. Leave
  // that on the distant proxy only. Turn the entire steel dish here,
  // including its back, so the old painted nuts never show through the
  // seats, the slit under the lip or the middle of the bearing cap.
  g.use('metal',0x827957,null,1.68)
  g.loft([
   [.192,.301],[.218,.307],[.241,.289],[.238,.267],
   [.23,.232],[.233,.222],[.239,.214],[.24,.167],
   [.236,.16],[.238,.148],[.252,.13],[.255,.12]
  ].map(([y,r])=>[y,0,0,r,r]),n)
  g.use('metal',0x5b5642)
  lathe([[.239,.167],[.252,.151],[.274,.141],[.278,.135],[.286,.131],
         [.295,.119],[.295,.091],[.282,.076],[.251,.072]])
  g.use('metal',0x92866a)
  lathe([[.281,.09],[.292,.084],[.3,.079],[.306,.07],[.304,.058]])
  g.use('metal',0x5f5a46)
  g.loft([[.251,.07],[.295,.066],[.306,.059],[.313,.048],[.314,.042]]
   .map(([y,r])=>[y,0,0,r,r]),n)
  for(let i=0;i<12;i++){
   const a=TAU*i/12,radial=(r,t,h)=>[r*cos(a)-t*sin(a),h,r*sin(a)+t*cos(a)]
   g.use('metal',0x736c58)
   g.pin(radial(.192,0,.235),radial(.192,0,.249),.024,12)
   g.use('metal',0xb2a081)
   g.pin(radial(.192,0,.248),radial(.192,0,.271),.018,6)
   g.use('rubber',0x302e24)
   g.pin(radial(.192,0,.27),radial(.192,0,.274),.008,8)
   if(i%2)continue
   g.use('metal',0x403d32)
   g.pin(radial(.098,0,.292),radial(.098,0,.302),.013,6)
  }
  g.use('rubber',0x25251e)
  g.pin([-.163,.252,.194],[-.166,.294,.201],.009,7)
 }
 // The shared profile keeps the cage over the reflectors. Flat strips
 // follow the projected widths of the rods. The lighter edge on a lens
 // reads through the openings even while the painted sheet is streaming.
 function strip(x,y,z,w,h,colour=0x423e34){
  g.use('painted',colour)
  const a=x-w/2,b=x+w/2,t=y-h/2,d=y+h/2
  const rear=z>543.5
  g.poly([P(a,t,z),P(a,d,z),P(b,d,z),P(b,t,z)],
   rear?[[0,1,2],[0,2,3]]:[[2,1,0],[3,2,0]],null,
   w>3&&h>3?[1.22,.61,.81,1.12]:[1.16,.82,.82,1.16])
 }
 // Four sealed reflectors behind the steel headlight cages.
 function lamps(s){
  g.use('rubber',0x272922)
  slab(s*70,204,252,40,23,2,.76)
  for(const x of [61,78]){
   const lamp=x===61
   g.use('painted',lamp?0x9d9681:0x877f69)
   slab(s*x,204,250.8,15.8,17,1.8,.58)
   g.use('glass',lamp?0xc4c5ac:0xc59c72,([u,v])=>[.5+(u-X(s*x))/X(15),.107+(v-Y(204))/.906])
   slab(s*x,204,249.71,13.9,14.6,1.4,.48)
   if(hi){
    for(let i=-2;i<=2;i++){
     g.use('painted',lamp?0x8c9183:0xab845d)
     slab(s*x+i*2.4,204,248.97,.58,13.32,.39)
    }
   }
  }
 }
 // Follow the two columns of hinges on the painted door seam. The
 // outboard lamp boxes sit against the rear face, clear of both pins.
 function tail(s){
  for(const y of [132,200]){
   skin();slab(s*60,y,825,18,13,4,1.2)
   if(hi){
    g.use('rubber',0x282a26)
    slab(s*65,y,827,6.5,10,1.5,.36)
    armor(1.2)
    for(const j of [-1,1])bar([s*65,y+4*j-3.7,828],[s*65,y+4*j+3.7,828],2)
    g.use('silver',0x92836f)
    bar([s*65,y-8.5,828],[s*65,y+8.5,828],1.16,6)
   }else{
    armor(.87);bar([s*65,y-7.5,828],[s*65,y+7.5,828],1.91,5)
   }
  }
  const x=s*86
  g.use('rubber',0x201e19)
  slab(x,209,823.5,23,36,9,1.5)
  for(const [y,h,colour] of [[201.5,12.5,0x92352b],[216.5,12,0xb3a896]]){
   if(hi){
    g.use('painted',colour)
    slab(x,y,828.4,17,h,2,.68)
   }else strip(x,y,829.4,17,h,colour)
  }
  if(!hi){
   strip(x,209,830,1.32,34)
   for(const y of [201,217])strip(x,y,830.35,19,1.3)
  }else{
   armor(.78)
   for(const k of [-1,0,1])bar([x+9*k,192,830],[x+9*k,226,830],.58,6)
   for(const y of [193,201,209,217,225])bar([x-10,y,830],[x+10,y,830],.56,6)
  }
 }
 // Work in the side-elevation coordinates of the original rescue sheet.
 // The front plate inclines from station (393,139) to (446,87). Project
 // split laminated panes directly onto it, keeping a rubber reveal.
 function observation(s){
  const slope=(x,y,d)=>P(s*x,y,393+(139-y)*53/52-d)
  const flank=(z,y,d)=>P(s*(97+d),y,z)
  const pane=(project,rim,depth)=>{
   const points=rim.map(([u,v])=>project(u,v,depth))
   const c=rim.reduce(([x,y],[u,v])=>[x+u/rim.length,y+v/rim.length],[0,0])
   const inside=rim.map(([u,v])=>[c[0]+(u-c[0])*.934,c[1]+(v-c[1])*.887])
   // Winding remains outward on the left and right.
   const face=(a,b,c)=>s>0?[a,b,c]:[a,c,b]
   const fan=inside.slice(2).map((_,i)=>face(0,i+1,i+2))
   const trim=inside.map(([u,v])=>project(u,v,depth-.73))
   const n=rim.length
   g.use('rubber',0x121919)
   g.poly([...points,...trim],rim.flatMap((_,i)=>{
    const j=(i+1)%n
    return [face(i,j,n+i),face(j,n+j,n+i)]
   }))
   const a=project===slope?0:2
   const u=trim.map(p=>p[a]),v=trim.map(p=>p[1])
   const lo=Math.min(...u),bottom=Math.min(...v)
   const width=Math.max(...u)-lo,height=Math.max(...v)-bottom
   g.use('glass',0x364544,p=>[
    project===slope?.5-p[0]/X(175):.018+.964*(p[a]-lo)/width,
    .24+.742*(p[1]-bottom)/height
   ])
   g.poly(trim,fan,null,inside.map(([,v])=>.69+.23*(v-96)/42))
   if(hi){
    // A narrow lower bead catches the sky below the seal.
    g.use('painted',0x595d55)
    g.tube([points[n-3],points[n-2],points[n-1]],.005,6)
   }
  }
  pane(slope,[[6,98],[74,98],[80,101],[85,133],[82,137],[6,137]],5.44)
  pane(flank,[[452,102],[492,102],[494,104],[494,131],[484,137],[427,148],[427,135]],1.76)
  if(!hi){
   // Carry the two exposed clamp feet on the outer pillar.
   g.use('rubber',0x20221e)
   for(const y of [123,137])g.pin(slope(86,y,2.9),slope(86,y,6.85),.018,5)
   return
  }
  // Rubber wiper blades follow the rake of the windscreen rather than
  // floating on a flat plane at the forward edge of the bonnet.
  g.use('rubber',0x131918)
  g.pin(slope(66,139,3),slope(66,139,9),.023,12)
  g.tube([slope(66,139,8),slope(58,132,9),slope(44,129,8)],.009,7)
  g.pin(slope(17,126,6),slope(70,132,6),.008,7)
  g.use('painted',0x565a52)
  g.tube([slope(52,130,7),slope(44,129,8),slope(35,128,7)],.009,7)
  // Counterbored clamp feet and transverse bolts on both pillars.
  for(const x of [4,86])for(const y of [102,123,137]){
   g.use('rubber',0x20221e)
   g.pin(slope(x,y,2.9),slope(x,y,6.2),.018,10)
   g.use('silver',0x877c64)
   g.pin(slope(x,y,6),slope(x,y,7.2),.011,6)
  }
 }
 // Hinge knuckles alternate along the fixed door edge. Put the lever
 // into its recess, with lugs and latch returning to the outer shell.
 function hatches(s){
  for(const y of [158,203]){
   g.use('painted',0x565850)
   slab(s*94,y,495,2,9,17,.64)
   armor(.9)
   for(let j=-1;j<=1;j++)bar([s*96,y+3*j-1.4,500],[s*96,y+3*j+1.4,500],2,9)
   g.use('silver',0x907f5c)
   bar([s*96,y-4.9,500],[s*96,y+4.9,500],.98,7)
   for(const z of [490,505])bar([s*94.6,y,z],[s*96,y,z],1.37,6)
  }
  g.use('rubber',0x191b19)
  slab(s*94,174,478,1,14,23,.4)
  g.use('painted',0x64645a)
  slab(s*94.62,174,478,1.1,11,20,.45)
  for(const z of [488,559,744]){
   armor(.87)
   for(const i of [-1,1])slab(s*39,69,z+i*17,8,6,6,.9)
   const handle=[[25,70,-9],[25,64,-9],[25,63,-7],[25,63,7],[25,64,9],[25,70,9]]
   g.tube(handle.map(([x,y,d])=>P(s*x,y,z+d)),.009,7)
  }
 }
 armor(.68);slab(0,247,546,130,46,509)
 skin();cut(0,181,[[259,196],[290,162],[393,139],[446,87],[472,79],[797,79],[820,104],[820,238],[800,255],[767,199],[713,199],[693,235],[633,235],[620,202],[555,202],[527,235],[432,235],[412,201],[338,201],[302,245],[257,235]],4);
 // Roof follows the stepped crew capsule.
 armor();cut(0,158,[[437,90],[455,77],[790,77],[808,96]],2)
 skin();cut(0,178,[[252,237],[258,185],[304,185],[314,196],[294,259],[264,259]])
 skin();cut(0,180,[[805,229],[834,231],[826,264],[807,257]])
 if(mid){
  // The two more distant bands share the same roof, aerials, glass
  // and side steps. Encode them only once in the middle archive.
  if(!hi)g.joint('profile')
  // A sealed intake sits on each side of the bonnet. Local +Z goes
  // uphill here. Build both frames on that plane and
  // pitch the seven blades independently to leave a shadow gap.
  const rake=Math.atan2(23,103)
  for(const sign of sides){
   const x=sign*41,z=355
   const height=(t,h=0)=>162-(z+t-290)*23/103-h
   const band=(u,t,h,w,d,b,r,slope=-rake)=>
    slab(x+u,height(t,h),z+t,w,b,d,r,[slope,0,0])
   if(!hi){
    armor(.9);band(0,0,.45,30.5,61.6,2.3,0)
    continue
   }
   g.use('silver',0x8f875d,null,1.45)
   band(0,0,.45,30.5,61.6,2.3,.76)
   g.use('rubber',0x161914)
   band(0,0,1.64,27,55.4,.54,.24)
   for(const s of sides){
    g.use('silver',0xa29774,null,1.25)
    band(s*13.84,0,1.85,1.27,55,.96,.34)
    band(0,s*26.58,1.85,27.25,2.34,.96,.34)
    for(const d of sides){
     g.use('metal',0xc4b38f)
     bar([x+s*13.67,height(25*d,1.55),z+25*d],
      [x+s*13.67,height(25*d,2.71),z+25*d],.92,6)
    }
   }
   g.use('silver',0x766f55,null,1.4)
   for(let j=-3;j<=3;j++)band(0,j*7.04,2.76,26.16,4.43,.87,.37,.112)
  }
  for(const z of [488,559,744]){
   armor(.82);slab(0,75,z,92,7,57,1.5);skin();slab(0,71,z,80,6,43,1.3)
  }
  skin();cut(0,54,[[464,62],[469,55],[502,55],[526,73],[473,73]],2)
  for(const s of sides){
   armor(1.15);bar([s*65,78,611],[s*65,70,621],2.1);bar([s*65,70,621],[s*65,70,759],2.1);bar([s*65,70,759],[s*65,78,768],2.1)
   for(let z=638;z<766;z+=40)bar([s*65,70,z],[s*65,79,z],1.5)
   for(let z of [603,781]){
    armor(.74);slab(s*67,74,z,9,12,9,1.4);bar([s*67,73,z],[s*67,3,z],.86,8);
   }
   skin();slab(s*(hi?45:44.6),161,820,hi?88:87,hi?135:133,8,3);
   armor(.6);slab(s*5,174,825,3,19,3,.5)
   tail(s)
   observation(s)
   if(hi)hatches(s)
   else{
    // Match the exposed roof handles on the shared profile.
    armor(.87)
    for(const z of [488,559,744]){
     for(const i of [-1,1])slab(s*39,69,z+i*17,8,6,6)
     g.tube([[25,70,-9],[25,63,-8],[25,63,8],[25,70,9]].map(([x,y,d])=>P(s*x,y,z+d)),.009,4)
    }
   }
   // Front light cages, glazing rims and bumper.
   armor(.9);bar([s*4,102,427],[s*4,142,389],2);
   bar([s*87,98,435],[s*89,145,391],3.1)
   skin();slab(s*72,204,257,49,38,9,3)
   if(hi)lamps(s)
   else{
    // Keep the return and both reflector colours behind the grille.
    g.use('rubber',0x272922)
    slab(s*71.5,204,249.8,41.2,23.8,7)
    strip(s*61,204,245.6,13.9,14.6,0xa4a392)
    strip(s*78,204,245.6,13.9,14.6,0xaf845c)
    for(const x of [59,65,71,77,83])strip(s*x,204,245,1.22,21)
    for(const y of [198,204,210])strip(s*71,y,244.6,37,1.22)
   }
   if(hi){
    armor(.8);for(let x=53;x<90;x+=6)bar([s*x,192,247],[s*x,215,247],.7)
    for(let y=192;y<=215;y+=6)bar([s*51,y,247],[s*92,y,247],.6)
   }
   g.use('silver',0xad9784,null,.68);
   g.tube([[43*s,234,255],[43*s,257,250],[40*s,264,249],[32*s,265,249],[30*s,258,250],[30*s,234,255]].map(a=>P(...a)),.022,hi?10:6)
   armor();bar([s*65,249,256],[s*95,229,255],3)
   bar([s*44,238,245],[s*30,193,256],3.2);bar([s*42,240,245],[s*4,240,245],3.2)
  }
 }
 for(const s of sides){
  // Subframe, front and rear wheel arches have a modeled return.
  g.joint("body")
  const high=[[258,230],[294,222],[328,186],[407,182],[437,226],[447,235],[428,235],[402,197],[336,202],[306,238],[256,243]];
  const back=[[520,233],[552,179],[634,180],[662,215],[684,215],[707,180],[778,180],[810,230],[821,232],[821,240],[801,240],[772,196],[712,196],[691,225],[652,225],[627,196],[561,196],[534,238]];
  // Include the rolled outer edge in both simplified wheel arches.
  const width=hi?30:31.4
  skin(side);cut(s*86,width,high,3);cut(s*86,width,back,2)
  if(mid){
   if(!hi)g.joint('profile')
   skin(side);cut(s*91,5,[[404,154],[446,99],[497,96],[502,190],[484,218],[437,218]],1);
   skin(side);cut(s*95,4,[[423,134],[446,101],[497,101],[497,136],[481,144],[427,152]],1)
   skin(side);cut(s*91,5,[[522,85],[598,85],[581,124],[519,124]],1)
   for(let [z,y,w,h] of [[653,156,68,46],[743,158,75,39],[696,111,139,34]]){
    skin(side);slab(s*96,y,z,hi?13:12.1,h,hi?w:w-1.8,4)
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
   const yc=279.2,n=hi?48:24;
   g.setPivot(...P(76*s,yc,z),0,0,-s*PI/2);
   const tracks=(p,n)=>abs(n[0])>.68?side(p):[(34+((p[0]*s/.0111)-76)*.94)/1086,1-(280+(p[1]-.579)*59)/362]
   g.use('rescue',[.832,.898,1.057],tracks)
   // The painted dish was far brighter than the recessed steel hub.
   // Match the lock ring and bearing cap without shading the tread.
   const rows=mid?[[-24,53],[-21,59],[-17,62],[15,62],[20,60],[23,54],[24,42],[22,33],[19,29]]:[[-22,57],[-17,62],[17,62],[23,56],[23,28]];
   g.loft(rows.map(([x,r])=>{
    const radius=(r===62?(hi?60.84:342.5-yc):r)*.00915
    return [X(x),0,0,radius,radius]
   }),n,1,hi?null:(_,i)=>[1,0,rows[i][1]<=33 ? .59 : 1])
   if(hi)hub(36)
   else if(mid){
    skin(side,.58)
    const dish=[[18,30,.73],[21,29,1.08],[22,24,.85],[24,18,.8],[26,14,1]]
    g.loft(dish.map(([x,r])=>[X(x),0,0,r*.00915,r*.00915]),n,1,(_,i)=>[1,0,dish[i][2]])
   }
   g.restore()
   if(hi)tread(s,yc,z,tracks)
  }
 }
 return g
}
// Keep the actual six-wheel undercarriage on the ground when the Atlas is
// destroyed. The crew compartment buckles above the wheel arches.
export function stranded(){
 const g=buildTruck(0)
 g.name='stranded'
 const bend=(x,z)=>.291+.038*x-.011*z
 // The roof gives way on the port side. Carry each crease into both the
 // panel and the lip of its wheel arch. Never move an axle or a tyre.
 for(const part of g.parts.values()){
  const wheel=part.j.startsWith('wheel_'),enamel=!wheel&&part.m==='rescue'
  if(wheel)part.m='rubber'
  if(enamel){part.j='buckled';part.m='painted'}
  const a=part.v
  for(let i=0;i<a.length;i+=11){
   const x=a[i],y=a[i+1],z=a[i+2]
   if(!wheel&&y>1.05){
    const r=bend(x,z),height=y-1.05
    a[i+1]=1.05+height*r
    // Inverse transpose of y' = 1.05 + (y-1.05)*bend(x,z).
    a[i+4]/=r
    a[i+3]-=a[i+4]*.038*height
    a[i+5]+=a[i+4]*.011*height
    const d=Math.hypot(a[i+3],a[i+4],a[i+5])||1
    for(let k=3;k<6;k++)a[i+k]/=d
   }
   const soot=wheel?.043:enamel?.69+.16*cos(2.54*z+4*y):.18+.12*cos(7*z+3*y)
   a[i+8]*=soot*1.14;a[i+9]*=soot*.96;a[i+10]*=soot*.83
  }
  if(!wheel)for(let i=0;i<part.pieces.length;i+=8){
   const p=part.pieces,h=p[i+1]-1.05
   if(h>0)p[i+1]=1.05+h*bend(p[i],p[i+2])
   p[i+3]*=1.04
  }
 }
 const shell=g.parts.get('body|rescue')
 g.parts.delete('body|rescue')
 g.parts.set('buckled|painted',shell)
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
 // A torn hatch edge, dark well and two lengths of the folded roof.
 // Offset the plates so the skin returns under the neighbouring sheet.
 g.joint('buckled')
 g.use('painted',0xd8d6ce)
 g.panel(0,.49,.93,[[1.32,-1.502],[1.56,-.918],[1.504,-.33],[1.628,.299],
  [1.553,.407],[1.488,.375],[1.432,-.373],[1.463,-.863],[1.218,-1.551]])
 g.panel(0,-.463,.923,[[1.21,-1.614],[1.507,-1.033],[1.568,-.72],[1.416,-.509],
  [1.467,-.033],[1.39,.175],[1.315,-.411],[1.442,-.832],[1.216,-1.262]])
 g.use('rubber',0x141311)
 g.box(-.11,1.485,.877,1.18,.106,1.115,0,[.025,0,.052])
 g.use('painted',0xbeb6ab)
 g.panel(0,.046,1.925,[[1.426,1.347],[1.523,1.305],[1.619,1.887],
  [1.472,2.309],[1.278,2.44],[1.373,2.25],[1.52,1.89]])
 g.box(.561,1.536,.813,.799,.049,1.265,0,[.046,-.037,-.076])
 for(const s of [-1,1]){
  g.use('painted',0xe3d4c2)
  g.panel(0,s*.987,.087,[[1.09,-1.885],[1.293,-1.618],[1.394,-1.109],
   [1.435,-.877],[1.18,-.223],[1.258,.19],[1.123,.365],[1.052,-.129],
   [1.332,-.933],[1.211,-1.511]])
  g.use('painted',0xb1aaa1)
  for(let i=0;i<3;i++)g.box(s*1.033,1.23-.083*i+.058*s,.642*i+.412,.114,.29,.6,0,[s*.074,.043,.17*s])
  g.use('metal',0x4e4339)
  g.box(s*1.02,1.242+.015*s,.873,.049,.069,2.442,0,[.137,.01,s*.256])
  // One bent lamp guard retains its upper hoop. The other has peeled
  // away from the bucket with only the socket and a single rib left.
  const x=s*.68
  g.use('metal',0x3d342d)
  g.box(x,1.022,-2.666,.391,.181,.094,0,[-.171,0,.05*s])
  g.use('rubber',0x171512)
  g.box(x,1.022,-2.711,.343,.135,.041,0,[-.171,0,.05*s])
  for(const u of [-.082,.082]){
   const depth=s<0?-.026:.004
   g.use('metal',u<0?0x655547:0x403b34)
   g.pin([x+u,1.023,-2.722],[x+u,1.023,-2.744+depth],.063,10)
   g.use('rubber',s<0?0x292421:0x100f0e)
   g.pin([x+u,1.023,-2.725],[x+u,1.023,-2.747+depth],.047,10)
  }
  g.use('metal',0x887562)
  if(s<0)for(const y of [.982,1.059])g.pin([x-.19,y,-2.78],[x+.19,y+.019,-2.783],.009,4)
  for(const u of [-.169,.165]){
   const k=s<0?.019:.114
   g.tube([[x+u,.931,-2.69],[x+u,.943,-2.782],
    [x+u+k,1.093,-2.781+k*.31],[x+u+k,1.1,-2.699]],.012,5)
  }
 }
 g.use('rubber',0x161517)
 g.box(0,1.047,-2.657,.935,.221,.117,0,[.062,0,.011])
 g.use('metal',0x655548)
 for(let j=0;j<4;j++){
  const y=.971+.049*j
  // Two torn halves expose the core below the hood instead of
  // extending a flat louver through the front plate.
  for(const s of [-1,1]){
   const a=(j===1?.205:.067)*s,b=.452*s
   g.box((a+b)*.5,y+s*j*.005,-2.729,abs(b-a),.021,.057,0,[.074,s*(j===1?.206:.051),.018*j*s])
  }
 }
 for(const s of [-1,1])g.box(s*.452,1.04,-2.7,.034,.216,.098)
 g.use('metal',0x463c34)
 g.pin([-.753,.825,-2.534],[-.391,.765,-2.732],.041,6)
 g.pin([-.391,.765,-2.732],[.79,.851,-2.624],.041,6)
 return g
}
