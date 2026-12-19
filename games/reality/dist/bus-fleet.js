// Millimetres in specification records, metres in physics and geometry.
// Each route uses a documented example, not a live vehicle or timetable.
function make(code,brand,name,model,dim,fore,options){
 const [l,w,h,wb]=dim,L=l/2000,W=w/2000,H=h/1000,front=fore/1000-L,base=wb/1000
 const coach=options.coach||false,mini=l<7200,mid=l<9000&&!mini
 const dz=L-5.25,lift=coach?.20:mini?-.065:0
 const eye=1.938+lift,seat=-(W-.495),seatZ=-L+1.74
 const ratio=coach?18.2:mini?14.5:mid?15.8:17.2
 const spec={id:5,short:brand+' '+name,title:brand+' '+model,model,brand,name,code,dim,fore,L,W,H,base,over:fore/1000,front,rear:front+base,eye,seat,seatZ,lift,dz,ratio,coach,mini,mid,
  track:w/1000-(mini?.40:mid?.42:.47),radius:mini?.378:mid?.423:.48,angle:mini?.70:coach?.64:.67,acc:mini?2.05:mid?1.82:coach?1.41:1.55,mirror:W+.19,rubber:.284,rim:.293,...options}
 spec.doors=spec.doors.map(([z,width,type='fold'])=>({z,width,type,count:type==='swing'?1:2}))
 spec.single=spec.doors.length===1
 spec.edition=(l/1000)+' 米 · '+(spec.single?'单组塞拉门':coach?'高地板双门':mini?'轴间双门':'前中双门')
 return spec
}
const K8=make('K8','比亚迪','K8','CK6100LGEV2',[10490,2500,3250,5000],2330,{mass:13950,power:180,doors:[[-4.169,1.148],[.55,1.18]],seats:29})
const K7=make('K7','比亚迪','K7','BYD6850HZEV5',[8490,2420,3200,4440],1945,{mass:9780,power:145,doors:[[-3.37,.924],[.54,1.136]],seats:22})
const B8=make('B8','比亚迪','B8','BYD6871B2EV1',[8700,2420,3250,4600],1950,{mass:9670,power:150,doors:[[-3.47,.948],[.58,1.16]],seats:18})
const B7=make('B7','比亚迪','B7','BYD6700B2EV1',[6990,2310,3060,4760],800,{mass:7340,power:135,doors:[[-1.49,1.02,'slide'],[.91,1.02,'slide']],seats:12})
const S7=make('S7','创维','NJL6700EVD','NJL6700EVD',[6990,2350,3140,5100],1095,{mass:7180,power:120,doors:[[-.94,1.23,'slide']],seats:14})
// Low floor variants. The S8 envelope and S10 body are based on sister
// vehicles. The S10 5800 mm wheelbase and 340 mm entrance are published.
const S8=make('S8','创维','NJL6856EVF3','NJL6856EVF3',[8545,2500,3270,4370],2070,{mass:10250,power:150,radius:.473,doors:[[-3.416,1.021],[.556,1.165]],seats:18,estimated:true,relative:true})
const S10=make('S10','创维','NJL6108EVF','NJL6108EVF',[10490,2550,3320,5800],2160,{mass:12210,power:180,radius:.473,doors:[[-4.286,1.061],[.827,1.251]],seats:29,relative:true})
const C8=make('C8','比亚迪','C8','BYD6100LLEV',[10490,2500,3520,5000],2540,{coach:true,mass:14100,power:180,doors:[[-4.31,.88,'swing'],[.43,.86,'swing']],seats:42})
const C8B=make('C8B','比亚迪','C8B','BYD6110LLEV',[10690,2500,3580,5250],2290,{coach:true,mass:14400,power:180,doors:[[-4.4,.87,'swing'],[.40,.88,'swing']],seats:44})
// 11 m Skyworth: wheelbase and overhangs estimated from the related NJL6117 family.
const S11=make('S11','创维','NJL6117EVG10','NJL6117EVG10',[10995,2480,3540,5600],2245,{coach:true,mass:14800,power:200,doors:[[-4.60,.86,'swing'],[.50,.89,'swing']],seats:47,estimated:true})
const groups=[['深圳巴士集团','SHENZHEN BUS GROUP'],['西部公汽','WESTERN BUS'],['东部公交','EASTERN BUS']]
const skins={
 trunk:['干线蓝',0x065cb2,0x5ebee7,0xf0f6fb],sky:['城市剪影',0x116dc7,0x247bc3,0xf7fcff],
 apple:['绿色剪影',0x459e57,0x8cc853,0xf8fcf1],east:['东部公交',0xffc62a,0x076cb0,0x2eb987],
 express:['快线橙',0xf57016,0xffb834,0xfffdf5]
}
function bus(spec,op,skin,batch=''){
 const [paint,primary,secondary,stripe]=skins[skin]
 return {...spec,op:groups[op][0],english:groups[op][1],skin,paint,primary,secondary,stripe,batch,key:[spec.code,op,skin,batch].join('/')}
}
const a=bus(K8,0,'trunk','第三批'),w=bus(K8,1,'trunk','第二批'),e=bus(K8,2,'trunk','第二批')
const eastC=bus(C8,2,'express'),mini=bus(B7,2,'sky')
export const assignments={
 M198:[a,bus(S8,0,'sky'),bus(S10,0,'sky'),bus(C8,0,'express'),bus(C8B,0,'express')],
 M288:[w],高峰221:[bus(K7,0,'sky'),a,bus(S8,0,'sky')],
 M584:[bus(C8,1,'express'),w],M572:[mini,bus(B8,2,'sky')],M309:[e],M568:[mini],
 M547:[e,eastC,bus(C8B,2,'east')],E27:[bus(S11,2,'east'),eastC,bus(C8B,2,'east')],982:[bus(S7,2,'east','第二批')],
 M453:[bus(K8,1,'sky','第三批'),bus(B7,1,'sky')],M505:[w,bus(S7,1,'sky')],
 M300:[bus(B7,0,'apple'),a,bus(S8,0,'sky')],M156:[bus(B8,1,'trunk')],
 高快32:[bus(C8B,2,'east'),eastC],M385:[e,mini]
}
export const busSpec=a
export function busFor(no,code){
 const choices=assignments[no]
 if(!choices)throw Error('No vehicle on route '+no)
 return choices.find(o=>o.code===code)||choices[0]
}
export function vehicleLabel(m){return m.brand+' '+(m.name===m.model?m.name:m.name+' · '+m.model)}

