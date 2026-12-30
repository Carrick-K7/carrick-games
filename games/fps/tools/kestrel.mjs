import {Sculpt,PI,TAU,cos,sin} from './mesh.mjs'
// Fuselage stations, separated rotor pivot frames and nacelles.
export function aircraft(l=2){
 const g=new Sculpt('kestrel'+l,l),hi=l===2;
 function paintUV([x,y,z],n){
  const u=z< -2.4?24+(z+4.34)*149:z<2?313+(z+2.4)*120:z<4.2?841+(z-2)*126:z<8.36?1118+85*(z-4.2):1472+(z-8.36)*127;
  let v=y>1.28?282-(y-1.28)*235:439-y*115;
  if(z>2.7)v+=Math.min(1,(z-2.7)*.64)*25;
  if(z>7.5)v=447-y*96;
  if(z< -2.4&&n[2]<-.58)return [(1950-x*114)/2172,1-(464-y*61)/724]
  return [u/2172,1-v/724]
 }
 const skin=(v=1)=>g.use('airframe',[1.1*v,1.08*v,1.045*v],paintUV)
 const black=()=>g.use('rubber',0x191e1f)
 const silver=()=>g.use('silver',0x928d80,null,.64)
 const rim=()=>g.use('edge',0x404640)
 function fuselage(rows,n=hi?32:12,p=.75){
  g.setPivot(0,0,0,PI/2)
  g.loft(rows.map(([z,y,w,h,x=0])=>[z,x,-y,w,h]),n,p);g.restore()
 }
 function rod(a,b,r=.021,n=hi?8:5){g.pin(a,b,r,n)}
 function box(x,y,z,w,h,d,r=.025,rot){g.box(x,y,z,w,h,d,hi?r:0,rot)}
 function panel(x,w,o,e=.02){g.panel(0,x,w,o,hi?e:0)}
 function wheel(x,y,z,r,s){
  g.setPivot(x,y,z,0,0,-s*PI/2)
  black();g.loft([[-.43,.76],[-.34,.95],[-.16,1],[.16,1],[.34,.95],[.43,.75],[.44,.57],[.33,.5]].map(([u,t])=>[u*r,0,0,t*r,t*r]),hi?32:10)
  silver();rod([0,0,0],[0,.41*r,0],r*.52,hi?18:8)
  rim();rod([0,.33*r,0],[0,.48*r,0],r*.23)
  if(hi){
   g.use('painted',0x8c8873)
   g.loft([[.296,.54],[.393,.626],[.462,.579],[.464,.543],[.372,.518],[.341,.34],[.395,.273]]
    .map(([u,t])=>[u*r,0,0,t*r,t*r]),32)
   black()
   rod([0,.396*r,0],[0,.411*r,0],r*.485,24)
   g.use('metal',0x787260)
   rod([0,.411*r,0],[0,.437*r,0],r*.282,18)
   g.use('painted',0xc3baa4)
   for(let i=0;i<10;i++){
    const a=i*TAU/10,c=r*cos(a)*.371,d=r*sin(a)*.371
    rod([c,.406*r,d],[c,.449*r,d],r*.048,6)
   }
   g.use('rubber',0x151917)
   for(const u of [-.134,.134]){
    g.loft([[u-.027,.996],[u-.014,1.007],[u+.014,1.007],[u+.027,.996]]
     .map(([a,t])=>[a*r,0,0,t*r,t*r]),32,1,null,null,false)
   }
  }
  g.restore()
 }
 const stations=[[-4.16,-.40,.26,.21],[-4.02,-.32,.66,.42],[-3.82,-.24,.91,.63],[-3.35,-.14,1.09,.86],[-2.66,0,1.24,1.1],[-2.16,.01,1.31,1.23],[-1.77,.02,1.32,1.26],[.34,.01,1.34,1.29],[1.88,.04,1.32,1.25],[2.45,.13,1.22,1.13],[2.98,.24,1.05,.91],[3.48,.38,.73,.68],[4.27,.57,.51,.47],[5.37,.72,.39,.365],[8.76,1.14,.23,.24],[9.25,1.28,.179,.15]]
 // A pressure shell with a different radius at each station. Glass,
 // seals and wiper shoes use the same section curve as the airframe.
 function face(s){
  function pane(project,columns,rows,drop){
   const points=[],tex=[],faces=[],ring=[]
   for(let y=0;y<=rows;y++)for(let x=0;x<=columns;x++){
    const u=x/columns,v=y/rows,i=points.length,k=i+columns+1
    points.push(project(u,v))
    tex.push([.5+s*(.015+u*.463),.253+.704*v])
    if(x<columns&&y<rows)faces.push([i,k,k+1],[i,k+1,i+1])
   }
   if(s<0)for(const f of faces)[f[1],f[2]]=[f[2],f[1]]
   g.use('glass',0x3f4a4d,{chart:()=>((_,j)=>tex[j])})
   g.poly(points,faces)
   const n=columns+1
   for(let x=0;x<columns;x++)ring.push(x)
   for(let y=0;y<rows;y++)ring.push(y*n+columns)
   for(let x=columns;x>0;x--)ring.push(rows*n+x)
   for(let y=rows;y>0;y--)ring.push(n*y)
   // Return the shell into the recess to seal the tangent-view gap.
   const lip=ring.map(i=>points[i])
   const edge=lip.map(([x,y,z])=>[x*(1-drop),y*(1-drop),z+Math.max(0,-z-2)*drop*.46])
   const count=lip.length
   g.use('rubber',0x151917)
   g.poly([...lip,...edge],ring.flatMap((_,i)=>{
    const j=(i+1)%count
    return s>0?[[i,j,j+count],[i,j+count,i+count]]:[[j,i,j+count],[j+count,i,i+count]]
   }))
   if(hi){
    g.tube([...lip,lip[0]],.025,9)
    g.use('painted',0x615f54)
    const path=lip.slice(columns,2*columns+rows+1)
    g.tube(path,.029,9)
   }
  }
  const mix=(a,b,t)=>a+(b-a)*t
  function joint(z,angle,raise){
   const i=stations.findIndex(k=>k[0]>=z),p=stations[i-1],q=stations[i]
   const at=k=>mix(p[k],q[k],(z-p[0])/(q[0]-p[0]))
   const shape=t=>Math.sign(t)*Math.abs(t)**.75
   return [s*(at(2)+raise)*shape(cos(angle)),at(1)+(at(3)+raise)*shape(sin(angle)),z]
  }
  // Both sheets share a raked pillar. Keep the pilot's feet covered
  // by the existing rounded radome in the lower forward quarter.
  function front(u,v,d=.043){
   const rail=mix(-3.525,-2.764,v)
   const z=mix(mix(-3.924,-2.85,v),rail,u*u)
   return joint(z,mix(1.555,.166+v*.758,u),d)
  }
  function quarter(u,v,d=.043){
   return joint(mix(-3.475+v*.763,-2.162+.053*v,u),mix(.119+v*.8,-.126+.852*v,u),d)
  }
  pane(front,hi?14:5,hi?12:4,.145)
  pane(quarter,hi?12:4,hi?10:3,.13)
  if(!hi)return
  g.use('painted',0x585849)
  g.tube(Array.from({length:11},(_,i)=>front(.003,i/10,.059)),.026,10)
  g.tube(Array.from({length:13},(_,i)=>front(1,i/12,.06)),.043,10)
  const shoe=front(.195,.109,.083)
  g.use('metal',0x6d7067)
  rod(front(.195,.109,.03),shoe,.035)
  black()
  g.tube([shoe,front(.37,.249,.126),front(.588,.425,.106)],.013,6)
  g.tube(Array.from({length:10},(_,i)=>front(.718-.027*i,.125+.074*i,.067)),.016,7)
  g.use('painted',0x45463b)
  g.tube([front(.527,.568,.077),front(.588,.425,.106),front(.632,.298,.078)],.011,7)
 }
 function bay(s,z,i){
  // Recess the glass inside a rounded seal. The crew door has a
  // smaller light than the paired sliding panels behind it.
  const span=i?.467:.365,height=i?.354:.409,y0=i?.338:.371
  const n=hi?24:8
  const outline=(r)=>Array.from({length:n},(_,j)=>{
   const a=TAU*(j+.5)/n,u=cos(a),v=sin(a)
   const round=t=>Math.sign(t)*Math.abs(t)**.38
   return [y0+(height+r)*round(u),z+(span+r)*round(v)-(!i?.091*u:0)]
  })
  skin(.91)
  box(s*1.155,-.035,z,.389,1.817,1.353,.078)
  black()
  panel(s*1.355,.088,outline(.062),.017)
  const glass=outline(0)
  const frame=glass.map(([y,z])=>[s*1.403,y,z])
  const points=[[s*1.417,y0,z],...frame]
  const triangles=frame.map((_,j)=>s>0?[0,j+1,1+(j+1)%n]:[0,1+(j+1)%n,j+1])
  g.use('glass',0x374144,([,y,k])=>[.5+(k-z)*.84,.615+(y-y0)*.816])
  g.poly(points,triangles)
  if(!hi)return
  black()
  g.tube([...frame,frame[0]],.018,7)
  g.use('painted',0x706b5e)
  const bead=outline(.045).map(([y,z])=>[s*1.387,y,z])
  g.tube([...bead,bead[0]],.019,7)
  const h=i?-.167:-.25
  black()
  box(s*1.353,h,z+.297,.019,.134,.417,.012)
  g.use('painted',0x766f5c)
  g.tube([[s*1.34,h,z+.161],[s*1.398,h+.028,z+.174],
   [s*1.404,h+.03,z+.401],[s*1.34,h,z+.43]],.024,9)
  for(const q of [-1,1]){
   rim()
   const k=z+q*.637
   rod([s*1.34,-.808,k],[s*1.34,.744,k],.019)
   for(let j=0;j<12;j++){
    const a=z-.561+j*.102
    rod([s*1.34,-.827,a],[s*1.356,-.827,a],.013,6)
   }
   for(const v of [-.686,.033,.618]){
    g.use('metal',0x776f61)
    box(s*1.36,v,k,.031,.077,.105,.01)
    rod([s*1.393,v-.059,k],[s*1.393,v+.059,k],.016)
   }
  }
 }
 function pressureShell(){
  skin(.92)
  // The side elevation carries a single readable "28". On the reverse
  // side flip just that bay, including both boundary rings; sharing a
  // vertex with the adjoining UV islands stretched the number forward.
  g.project={chart(points,faces){
   const info=faces.map(ids=>{
    const [[x,y,z],[u,v,w],[a,b,d]]=ids.map(i=>points[i])
    const nose=(z+w+d)/3< -3.18&&(u-x)*(b-y)-(v-y)*(a-x)<0&&Math.abs(x)<.71
    const reverse=ids.every(i=>points[i][2]>=2.449&&points[i][2]<=4.271)
     &&ids.reduce((sum,i)=>sum+points[i][0],0)>0
    // Select whole faces. Splitting the corner coordinates between
    // projection planes would stretch the sheet across the join.
    const belly=(y+v+b)/3<-.73&&(z+w+d)/3<2.46
    return [nose,reverse,belly]
   })
   return (face,i)=>{
    const p=points[i],[nose,reverse,belly]=info[face]
    if(belly)return [(593+p[2]*51)/2172,1-(491+32*p[0])/724]
    if(nose)return [(1950-p[0]*106)/2172,1-(459-p[1]*76)/724]
    const [u,v]=paintUV(p,[0,0,0])
    if(!reverse)return [u,v]
    const px=2021.65-u*2172
    const drop=Math.min(1,Math.max(0,(px-1029)/81))
    return [px/2172,v+drop*.62*(.451-v)]
   }
  }}
  fuselage(stations,hi?40:14)
  // Recessed belly doors with folded edges. The keel and the two short
  // tie-down runs use a clean area of the aircraft's own sheet metal.
  const pan=(v)=>g.use('airframe',[v,v,.94*v],([x,,z])=>[(579+z*59)/2172,1-(491+53*x)/724])
  pan(.87)
  if(!hi){
   // Keep the lowest line of the access doors and tie-down runners.
   box(0,-1.18,0,1.55,.297,3.58)
   return
  }
  box(0,-1.171,0,1.65,.264,3.806,.116)
  for(const side of [-1,1]){
   for(const [i,z] of [-1.198,-.005,1.195].entries()){
    black()
    box(side*.371,-1.298,z,.703,.028,1.158,.009)
    pan(i===1?1.05:.95)
    box(side*.371,-1.307,z,.656,.044,1.111,.014)
    rim()
    for(let j=0;j<5;j++)rod([side*.641,-1.312,z+.202*(j-2)],[side*.641,-1.339,z+.202*(j-2)],.019,7)
   }
   g.use('metal',0x535447)
   rod([side*.768,-1.243,-1.81],[side*.768,-1.243,1.81],.047)
   for(const z of [-1.647,.295,1.627]){
    g.tube([[.769*side,-1.243,z-.098],[.769*side,-1.321,z-.064],
     [.769*side,-1.331,z+.064],[.769*side,-1.243,z+.098]],.016,7)
   }
  }
  black()
  box(0,-1.303,-.42,.169,.079,1.669,.026)
  rim()
  for(let j=0;j<8;j++)box(0,-1.344,-.037*j-.761,.15,.011,.018,.004)
 }
 function oleo(s){
  const a=[s*.938,-.56,1.161],b=[s*1.407,-1.685,1.56],c=[s*1.134,-.76,2.153]
  const along=t=>a.map((v,i)=>v+t*(b[i]-v))
  rim()
  rod(a,b,.069)
  rod(c,b,.057)
  if(hi){
   g.use('painted',0x595b4f)
   rod(a,along(.556),.113,20)
   silver()
   rod(along(.492),b,.074,16)
   for(const t of [.35,.471,.547]){
    rim()
    rod(along(t-.021),along(t+.016),.132,16)
   }
   g.use('metal',0x514e43)
   const link=along(.691)
   link[2]-=.256
   rod(along(.415),link,.038)
   rod(link,along(.928),.037)
   for(const t of [along(.415),link,along(.928)]){
    rod([t[0]-.069,t[1],t[2]],[t[0]+.069,t[1],t[2]],.052)
   }
   black()
   g.tube([[s*1.069,-.706,1.296],[s*1.264,-1.096,1.579],
    [s*1.292,-1.309,1.759],[s*1.318,-1.536,1.618],[s*1.342,-1.684,1.558]],.016,7)
  }
  wheel(1.48*s,-1.685,1.56,.365,s)
  rim()
  rod([0,-.866,-2.81],[s*.067,-1.784,-2.714],.052)
  if(hi){
   if(s>0){
    g.use('painted',0x595b4f)
    rod([0,-.84,-2.81],[0,-1.35,-2.765],.111,16)
    silver()
    rod([0,-1.333,-2.765],[0,-1.784,-2.701],.064,14)
    rim()
    rod([-.12,-1.784,-2.701],[.12,-1.784,-2.701],.08)
   }
   g.use('metal',0x575247)
   rod([s*.258,-1.013,-2.348],[0,-1.356,-2.774],.034)
  }
  wheel(s*.12,-1.784,-2.7,.266,s)
 }
 function nacelle(s){
  if(!hi)return
  // Reinforce the case around its split lines. Both halves of the
  // shroud follow the same squared-ellipse sections as the housing.
  for(const z of [-.394,.312,.938,1.537]){
   const t=Math.max(0,(z-1)/1.1)
   const x=.88-.14*t
   const y=1.23+.06*Math.min(1,(z+.52)/1.52)
   const w=.438+.036*Math.min(1,(z+.52)/1.52)-.061*t
   const h=.449-.109*t
   const sp=a=>Math.sign(a)*Math.abs(a)**.75
   g.use('painted',0x625e50)
   const seam=Array.from({length:29},(_,i)=>{
    const a=TAU*i/28
    return [s*x+(w+.001)*sp(cos(a)),y+(h+.001)*sp(sin(a)),z]
   })
   g.tube(seam,.013,6)
   for(const i of [3,6,9,11]){
    const [a,b]=seam[i]
    g.use('metal',0x857b66)
    rod([a,b,z-.036],[a,b,z+.036],.017,6)
   }
  }
  // Rolled shroud and a recessed intake. The screen sits forward of
  // the compressor face, ahead of the flat cap of the casing.
  g.setPivot(s*.88,1.14,-.851,PI/2)
  g.use('painted',0x615d51)
  g.loft([[-.032,0,0,.27,.27],[-.088,0,0,.282,.282],[-.091,0,0,.301,.301],
   [-.064,0,0,.329,.329],[.055,0,0,.351,.351],[.16,0,0,.357,.36]],32,1,null,null,false)
  g.use('rubber',0x1b1c18)
  g.loft([[-.034,0,0,.27,.27],[.02,0,0,.262,.262]],28,1,null,null,false)
  g.use('painted',0x837c67)
  for(let i=-4;i<=4;i++){
   const x=i*.056,w=Math.sqrt(.282**2-x*x)
   g.box(0,-.056,x,2*w,.044,.022,0,[.48,0,0])
  }
  rim()
  for(const x of [-.123,.123])rod([x,-.036,-.257],[x,-.036,.257],.011)
  g.restore()
  // Separate oxidised nozzle and cooler collar of each exhaust.
  g.setPivot(s*.75,1.409,2.9,PI/2+.118)
  g.use('metal',0x756854)
  g.loft([[-.38,0,0,.284,.284],[-.294,0,0,.311,.311],[-.253,0,0,.307,.307],
   [-.245,0,0,.284,.284],[.119,0,0,.278,.278],[.132,0,0,.257,.257]],32,1,null,null,false)
  g.use('rubber',0x181710)
  g.loft([[.125,0,0,.263,.263],[.114,0,0,.241,.241],[-.028,0,0,.237,.237]],28,1,null,null,false)
  g.use('silver',0x8a7863)
  for(let j=0;j<16;j++){
   const a=j*TAU/16,x=cos(a),v=sin(a)
   rod([.29*x,-.278,.29*v],[.327*x,-.278,.327*v],.013,6)
  }
  g.restore()
 }
 function mast(){
  g.use('painted',0x656158)
  g.loft([[1.521,0,0,.507,.528],[1.747,0,0,.461,.492],[1.812,0,0,.298,.321],
   [1.831,0,0,.275,.302]],32)
  black()
  rod([0,1.784,0],[0,1.985,0],.164,18)
  g.use('metal',0x645e52)
  rod([0,1.834,0],[0,1.866,0],.252,20)
  for(let j=0;j<10;j++){
   const a=TAU*j/10,x=cos(a),z=sin(a)
   g.use('painted',0x999279)
   rod([x*.219,1.851,z*.219],[x*.219,1.885,z*.219],.024,6)
  }
  for(let j=0;j<3;j++){
   const a=TAU*j/3,x=cos(a),z=sin(a)
   g.use('metal',0x635649)
   rod([.375*x,1.67,.375*z],[.215*x,1.975,.215*z],.035,8)
  }
  // Keep the rotating ends of the pitch rods inside the fixed plate.
  rim();rod([0,1.943,0],[0,2.006,0],.324,32)
  g.use('silver',0xbdb29e)
  rod([0,1.991,0],[0,2.031,0],.308,32)
  g.use('metal',0x756954)
  rod([.108,3.15,9.24],[.179,3.15,9.24],.226,24)
  rod([.173,3.15,9.24],[.215,3.15,9.24],.143,20)
 }
 function coupling(f){
  const p=(x,y,z)=>[x*f,y*f,z*f]
  g.use('metal',0x78776a)
  rod(p(.09,.015,.072),p(.714,.015,.061),.043*f)
  rod(p(.09,.015,-.072),p(.714,.015,-.061),.043*f)
  rim()
  rod(p(.58,0,0),p(.758,0,0),.113*f,12)
  rod(p(.798,0,0),p(.998,0,0),.094*f,12)
  g.use('painted',0x83745c)
  for(const t of [.608,.713,.825,.955])rod(p(t,0,0),p(t+.023,0,0),.116*f,12)
  g.use('metal',0x5b5d55)
  g.box(...p(1.081,0,0),.326*f,.114*f,.192*f)
  for(const t of [.982,1.154]){
   silver()
   rod(p(t,-.071,.008),p(t,.083,.008),.037*f,8)
  }
  if(f<1)return
  g.use('painted',0x635f55)
  rod(p(.561,-.024,.013),p(.462,-.034,.231),.034,7)
  silver()
  rod(p(.204,-.185,.16),p(.462,-.034,.231),.021,6)
  g.use('painted',0x98907e)
  rod(p(1.325,0,-.146),p(6.876,0,-.141),.013,5)
 }
 pressureShell()
 g.use('airframe',[.861,.829,.781],([x,y,z])=>[(555+z*62)/2172,1-(261+24*x)/724])
 fuselage([[-1.49,1.07,.48,.20],[-1.12,1.24,.86,.34],[.59,1.31,.81,.42],[2.24,1.26,.64,.29],[3.65,1.05,.4,.16]])
 function fin(){
  // Use the clean band between the painted serial and the bevel of
  // the fin. The tail gearbox is physical and stays on its own axis.
  g.use('airframe',[1.23,1.21,1.16],([x,y,z])=>[
   (1304+61*(z-8.26)+17*x)/2172,1-(391-22*(y-.9))/724
  ])
  panel(0,.28,[[.9,8.46],[1.4,8.26],[3.67,9.01],[3.9,9.54],[3.89,9.87],[1.04,9.32]],.08)
  if(!hi)return
  for(const s of [-1,1]){
   const x=.137*s
   g.use('painted',0x615d4e)
   g.tube([[x,1.337,8.445],[x,3.543,9.154],[x,3.793,9.523],[x,3.748,9.724],[x,1.396,9.212]],.021,6)
   g.use('metal',0x90876e)
   for(let i=0;i<12;i++){
    const y=1.486+i*.179,z=9.06+i*.037
    rod([x,y,z],[s*.156,y,z],.012,6)
   }
   rim()
   rod([x,3.15,9.24],[s*.169,3.15,9.24],.317,20)
   g.use('painted',0x747368)
   rod([s*.153,3.15,9.24],[s*.181,3.15,9.24],.261,20)
   for(let i=0;i<10;i++){
    const a=i*TAU/10,y=3.15+cos(a)*.291,z=9.24+sin(a)*.291
    rod([s*.155,y,z],[s*.184,y,z],.018,6)
   }
  }
  black();box(0,3.892,9.614,.154,.033,.194)
  g.use('lume',0xae311e)
  g.pod(0,3.912,9.613,.055,.049,.084,10,5)
 }
 fin()
 // The end caps and the stabilizer share the same rounded contour in both packs.
 rim();g.box(0,1.17,7.31,4.18,.11,.81,.04,[-.053,0,0]);
 g.use('airframe',[.906,.893,.864],([x,y,z],n)=>n[2]<-.45?[(1950-x*115)/2172,1-(452-y*86)/724]:[(102+(z+4.34)*132)/2172,1-(450-81*y)/724])
 fuselage([[-4.34,-.49,.19,.16],[-4.28,-.46,.53,.26],[-4.03,-.37,.78,.34],[-3.59,-.39,1.06,.4],[-3.31,-.42,1.07,.37]])
 for(const s of [-1,1]){
  g.use('airframe',[.89,.863,.83],([x,y,z],n)=>n[1]>.53
   ?[(574+z*62)/2172,1-(519+45*(s*x-.8))/724]
   :[(574+z*92)/2172,1-(260-104*(y-1.29)+9*(s*x-.8))/724])
  fuselage([[-.8,1.14,.31,.31,s*.88],[-.52,1.23,.438,.449,s*.88],[1,1.29,.474,.449,s*.88],[2.1,1.29,.413,.34,s*.74],[2.46,1.31,.32,.29,s*.74]],hi?24:9)
  black();rod([s*.88,1.14,-.85],[s*.88,1.14,-.76],.285,hi?24:9)
  rim();rod([s*.75,1.33,2.32],[s*.75,1.4,2.89],.271,hi?24:9)
  black();rod([s*.75,1.4,2.86],[s*.75,1.408,2.902],.241,hi?24:9)
  nacelle(s)
  face(s)
  for(const [i,z] of [-1.578,-.205,1.168].entries())bay(s,z,i)
  if(hi){
   skin(.92);rod([s*1.307,.847,-2.18],[s*1.292,.943,1.97],.039)
   rim();rod([s*1.325,-.922,-1.94],[s*1.278,-.912,1.924],.023)
   for(let j=0;j<10;j++){black();box(s*1.32,1.29,.655+j*.085,.042,.268,.043,.014,[.29,0,0])}
   g.use('painted',0x514f43);rod([s*1.32,-1.14,-1.92],[s*1.32,-1.14,1.69],.054)
   for(const z of [-1.89,-.62,1.67])rod([s*1,-.77,z],[s*1.32,-1.14,z],.028)
   g.use('painted',0xc5ad78);for(let j=-1;j<=1;j++)box(s*1.36,-.46,-.24+j*.18,.017,.38,.084,0,[-.4,0,0])
   skin(.96);box(s*1.15,-.51,1.7,.67,.67,1.54,.26)
   g.use('lume',0x78978a);box(s*1.46,-.51,1.75,.05,.11,.14)
  }
  else{
   skin(.96);box(s*1.15,-.51,1.7,.58,.58,1.43)
   // Keep the outboard step and the three struts connecting it to the shell.
   g.use('painted',0x514f43);rod([s*1.32,-1.14,-1.92],[s*1.32,-1.14,1.69],.054,4)
   for(const z of [-1.89,-.62,1.67])rod([s*1,-.77,z],[s*1.32,-1.14,z],.028,4)
  }
  oleo(s)
  g.use('painted',0xcb8b3e);g.box(s*2.034,1.2,7.31,.12,.11,.82,.025)
 }
 rim();rod([0,1.63,0],[0,2.22,0],.147)
 silver();rod([0,1.9,0],[0,2.04,0],.29)
 // The fixed tail gearbox reaches through the starboard fin face into
 // the rotating hub. Its outboard cap remains behind the blade plane.
 rim();rod([.104,3.15,9.24],[.215,3.15,9.24],.104,hi?16:8)
 silver();rod([.194,3.15,9.24],[.282,3.15,9.24],.034,hi?12:6)
 if(hi)mast()
 // Local hubs rotate separately.
 for(const tail of [false,true]){
  g.joint(tail?'tail':'blades')
  const f=tail?.16:1;
  rim();rod([0,-.11*f,0],[0,.123*f,0],.28*f,12)
  if(hi){
   g.use('painted',0x48463c)
   g.loft([[.067,0,0,.288,.288],[.147,0,0,.269,.269],[.207,0,0,.191,.191],
    [.231,0,0,.036,.036]].map(row=>row.map(a=>a*f)),20)
  }
  for(let i=0;i<5;i++){
   g.setPivot(0,0,0,0,i*TAU/5,0)
   rim();rod([0,0,0],[1.22*f,0,0],.072*f)
   if(hi)coupling(f)
   black();g.panel(1,0,.047*f,[[-.08,1.08],[-.156,1.36],[-.15,6.88],[.04,7.43],[.23,7.43],[.203,1.47],[.096,1.05]].map(([a,b])=>[a*f,b*f]),0)
   g.use('painted',0xbd9d5b);box(7.29*f,0,.127*f,.11*f,.053*f,.199*f,0)
   g.restore()
  }
 }
 // Use a quarter-size grid for the large airframe. This is inverted on decode.
 for(const p of g.parts.values()){
  for(let i=0;i<p.v.length;i+=11)for(let j=0;j<3;j++)p.v[i+j]/=4
  for(let i=0;i<p.pieces.length;i+=8)for(let j=0;j<4;j++)p.pieces[i+j]/=4
 }
 return g
}
