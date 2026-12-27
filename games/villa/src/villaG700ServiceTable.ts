import { type CabinBatch, type P3, ellipseInPlan, palette as C, plan, TAU, trimPlate } from './villaExecutiveCabinStock.js';

const up:P3=[0,1,0];
const china=0xfff5df,fern=0x255448,gold=0xc89d53,linen=0xede3ce,leaf=0x62994d;
const cupX=.098,cupZ=-.137;
const disc=(b:CabinBatch,x:number,y:number,z:number,w:number,d:number,c:number,n=16)=>
  b.face(ellipseInPlan(x,y,z,w,d,n),c,up);
const turned=(b:CabinBatch,x:number,z:number,rows:number[][],tint:number,n=18,closed=true)=>
  b.loft(rows.map(([y,d])=>ellipseInPlan(x,y,z,d,d,n)),tint,up,closed,closed,rows.map(([, ,s])=>s??1));

/** Radius and height in mm, sampled by assets-sources/prepare_g700_coupe.py.
 * The gold lip and fern band share the porcelain silhouette. Split their
 * vertices for colour boundaries without floating a second skin above it. */
function porcelainCoupe(b:CabinBatch){
  const profile=[[65,15.2],[67,10.2],[72,10.2],[76,16],[110.51,21.61],
    [128,32.8],[125.5,35.3],[117.95,30.6],[108.86,25.92],[86,22]];
  const rings=profile.map(([r,h])=>ellipseInPlan(0,h/1000,.045,r/500,r/500,28));
  b.loft(rings.slice(0,6),china,up,true,false,[.54,.46,.52,.57,.72,.96]);
  b.loft(rings.slice(5,7),gold,up,false,false,[.72,1.55]);
  b.loft(rings.slice(6,8),china,up,false,false,[1.18,.95]);
  b.loft(rings.slice(7,9),fern,up,false,false,[1.62,.66]);
  b.loft(rings.slice(8),china,up,false,true,[.69,1.04]);
}

/** All small pieces are cut in tray space and instanced by transforming
 * their vertex ranges. One tray, one seating place, no extra materials. */
function tableware(b:CabinBatch){
  b.part('service-board',()=>{
    // Both sliding leaves share the same size, with side runners riding
    // on top of the cinema / bedroom credenzas.
    trimPlate(b,0,-.015,0,.427,.03,.47,.028,C.walnut);
    for(const side of [-1,1])b.box(.17*side,-.028,-.124,.012,.006,.204,C.champagne);
    b.box(0,-.016,.235,.35,.005,.002,C.champagne);
  });
  b.part('service-setting',()=>{
    b.loft([plan(0,0,0,.357,.418,.029),plan(0,.006,0,.378,.443,.031),
      plan(0,.018,0,.379,.446,.031),plan(0,.019,0,.362,.43,.028),
      plan(0,.009,0,.355,.422,.026)],C.root,up,true,true,[.63,.86,1,.93,.75]);
    b.loft([plan(0,.013,0,.38,.446,.031),plan(0,.015,0,.38,.446,.031)],gold,up,false,false);
    // The liner and plate travel as one fitting. Fade the occlusion of
    // the overhang into the existing linen vertices, clear of the cutlery.
    b.patch(14,14,(u,v)=>[(u-.5)*.346,.0102,(v-.5)*.395],linen,up,(u,v)=>{
      const radius=Math.hypot((u-.5)*.346,(v-.5)*.395-.045);
      const shadow=Math.max(0,Math.min(1,(.145-radius)/.047));
      return (.922+.072*Math.cos((u-v)*Math.PI*14))*(1-.48*shadow);
    });
    for(const side of [-1,1])b.box(.165*side,.011,0,.002,.0009,.39,fern);
    porcelainCoupe(b);
    for(const side of [-1,1]){
      const x=.145*side;
      b.tube([[x,.016,.158],[x,.016,.126],[x,.018,.05],[x,.025,.005]],.0045,C.silver,7);
      b.tube([[x,.016,.153],[x,.016,.077]],.0062,0x285346,8);
      b.tube([[x,.016,.073],[x,.016,.08]],.0066,gold,8);
      if(side>0){
        b.loft([ellipseInPlan(x,.019,-.032,.019,.104,9),
          ellipseInPlan(x-.004,.026,-.032,.013,.101,9)],C.silver,up);
      }else{
        b.box(x,.024,0,.021,.004,.026,C.silver);
        for(const offset of [-.009,-.003,.003,.009])b.tube([[x+offset,.024,-.01],[x+offset,.028,-.051]],.0016,C.silver,5);
      }
    }
    // Turned napkin and a folded end beneath a brass band.
    b.tube([[-.154,.031,-.142],[.019,.031,-.142]],.02,fern,12);
    b.tube([[-.081,.031,-.142],[-.055,.031,-.142]],.0218,gold,12);
    b.tube([[-.152,.045,-.157],[-.086,.045,-.157]],.0016,C.thread,5);
    for(const d of [-.001,.005])b.box(-.068,.052,-.147+d,.018,.001,.002,C.root);
    turned(b,cupX,cupZ,[[.011,.101],[.014,.12],[.019,.121],[.0195,.11],[.016,.08]],china,18);
    turned(b,cupX,cupZ,[[.020,.121],[.020,.114]],gold,18,false);
  });
  b.part('service-cover',()=>{
    turned(b,0,.045,[[.033,.245,.55],[.045,.243,.67],[.071,.231,.73],[.093,.194],
      [.111,.132],[.12,.06,1.2]],C.silver,24);
    turned(b,0,.045,[[.041,.247],[.045,.247]],gold,24,false);
    b.tube([[-.021,.118,.045],[-.019,.139,.045],[.019,.139,.045],[.021,.118,.045]],.0048,gold);
  });
}

function drinks(b:CabinBatch){
  b.at(cupX,0,cupZ,0,()=>{
    b.part('service-glass',()=>{
      turned(b,0,0,[[.016,.053,.64],[.025,.066],[.124,.078],[.126,.077],[.126,.07],
        [.029,.055,.55]],0xcfe5e6,20);
      turned(b,0,0,[[.122,.0786],[.125,.0786]],gold,20,false);
      turned(b,0,0,[[.025,.067],[.031,.0679]],0x597f83,20,false);
      for(let i=0;i<12;i++){
        const a=TAU*i/12,c=Math.cos(a),s=Math.sin(a);
        b.tube([[.0338*c,.031,.0338*s],[.038*c,.096,.038*s]],.001,0xeaf4f4,4);
      }
    });
    b.part('service-cup',()=>{
      turned(b,0,0,[[.016,.044,.75],[.025,.061],[.048,.081],[.081,.093],[.082,.086],[.041,.068,.76],
        [.026,.043,.72]],china);
      turned(b,0,0,[[.075,.0925],[.081,.094]],fern,18,false);
      turned(b,0,0,[[.081,.094],[.082,.086]],gold,18,false);
      b.tube([[.04,.071,0],[.062,.071,0],[.07,.06,0],[.065,.046,0],[.051,.037,0],[.035,.04,0]],.0048,china);
    });
    b.part('service-liquid-0',()=>{
      turned(b,0,0,[[.033,.068],[.111,.0775]],0xf1a337,20,false);
      disc(b,0,.116,0,.07,.07,0xffab28,20);
      disc(b,.009,.117,-.018,.03,.009,0xffdb87,12);
      for(let i=0;i<5;i++)disc(b,-.024,.117,-.008+.004*i,.003,.003,0xffefbb,6);
    });
    b.part('service-liquid-1',()=>{
      disc(b,0,.114,0,.07,.07,0x72b7bf,20);
      for(const x of [-.014,.008])b.box(x,.115,.007,.017,.009,.014,0xbbe3e9);
      for(let i=0;i<7;i++)disc(b,-.019+.005*i,.116,-.012-.007*Math.cos(i),.0035,.0035,0xf3fdff,6);
      const slice=(r:number,z:number,tint:number)=>{
        const p:P3[]=Array.from({length:14},(_,i)=>[.031+r*Math.sin(i*TAU/14),.131+r*Math.cos(i*TAU/14),z]);
        b.face(p,tint,[0,0,1]);b.face(p,tint,[0,0,-1]);
      };
      slice(.023,0,0xf1c14a);
      for(const side of [-1,1])slice(.018,.001*side,0xffe6a1);
      for(let i=0;i<3;i++){
        const x=.018*Math.cos(i*Math.PI/3),y=.018*Math.sin(i*Math.PI/3);
        b.tube([[.031-x,.131-y,0],[.031+x,.131+y,0]],.0014,0xfff8d7,5);
      }
    });
    b.part('service-liquid-2',()=>{
      disc(b,0,.073,0,.084,.084,0x843c17,18);
      disc(b,.003,.074,-.003,.072,.068,0x5c2e16,18);
      b.tube([[-.027,.073,-.006],[-.046,.083,0],[-.049,.063,.011]],.0011,linen,4);
      b.box(-.049,.056,.012,.002,.014,.013,fern);
    });
  });
}

function greens(b:CabinBatch,x:number,y:number,z:number){
  for(let j=0;j<3;j++)b.at(x,y+j*.001,z,j*2.14,()=>{
    b.patch(3,5,(u,v)=>[(u-.5)*.018*Math.sin(v*3.1),.008*v+.003*Math.sin(v*3)*Math.sin(u*3),.033*v],
      j===1?0x3e8247:leaf,up,(u,v)=>.68+.38*v+.08*Math.cos(u*6));
    b.tube([[0,.001,0],[0,.008,.021],[0,.009,.031]],.00085,0xafc459,4);
  });
}

function omelette(b:CabinBatch){
  b.at(-.018,.022,.055,.24,()=>{
    for(const side of [-1,0,1]){
      const z=.036*side;
      b.loft([ellipseInPlan(0,0,z,.136,.054,14,.69),ellipseInPlan(0,.02,z,.154,.052,14,.65),
        ellipseInPlan(0,.034,z,.138,.028,14,.69)],0xf6b94a,up,true,true,[.72,1,1.17]);
      for(const x of [-.043,-.014,.023,.051]){
        b.tube([[x,.035,z],[x+.008,.035,z+.003]],.0016,x>0?leaf:fern,4);
      }
    }
  });
  for(const [x,z] of [[.066,.005],[.081,.047],[.052,.105]]){
    turned(b,x,z,[[.023,.022],[.032,.036],[.04,.036]],0xc64322,10);
    disc(b,x,.0404,z,.027,.028,0xf4734a,10);
    for(let i=0;i<3;i++)disc(b,x+.007*Math.sin(i*2),.041,z+.007*Math.cos(i*2),.005,.006,0xfaba71,6);
  }
  greens(b,-.047,.04,-.012);
}

function salmon(b:CabinBatch){
  for(let i=0;i<4;i++){
    const x=-.079+i*.014;
    b.tube([[x,.031,.111],[x+.014,.035,-.006]],.006,0x769a43,7);
    turned(b,x+.014,-.006,[[.034,.012],[.04,.005]],0x4d702e,6);
    b.tube([[x+.014,.035,-.006],[x+.016,.038,-.033]],.0075,0x506b38,6);
  }
  b.at(.026,.022,.044,-.27,()=>{
    b.loft([plan(0,0,0,.091,.142,.013),plan(0,.022,0,.094,.153,.011),
      plan(-.006,.041,0,.073,.149,.01)],0xef8453,up,true,true,[.73,1,1]);
    for(let i=-3;i<=3;i++){
      const z=i*.018;
      b.tube([[-.041,.041,z-.008],[-.023,.042,z-.004],[.018,.042,z+.007],[.03,.041,z+.007]],
        .0021,i%2===0?0xffc285:0xa14b29,5);
    }
    greens(b,-.006,.045,-.029);
  });
  turned(b,.043,.111,[[.023,.055],[.03,.059]],0xe9b635,14);
  disc(b,.043,.031,.111,.05,.05,0xffeb9c,14);
  for(let i=0;i<6;i++){
    const a=TAU*i/6;
    b.tube([[.043,.032,.111],[.043+.023*Math.cos(a),.032,.111+.023*Math.sin(a)]],.0011,china,4);
  }
}

function tart(b:CabinBatch){
  const die=(h:number,r:number):P3[]=>Array.from({length:40},(_,i)=>{
    const radius=r+(i%2)*.004,a=TAU*i/40;
    return [radius*Math.sin(a),h,.045+radius*Math.cos(a)];
  });
  b.loft([die(.022,.062),die(.05,.074),die(.055,.072)],0xc78237,up,true,true,[.65,1,1.13]);
  turned(b,0,.045,[[.052,.136],[.062,.12]],0xffdfac,20);
  for(let i=0;i<14;i++){
    const r=i<10?.047:.019,a=TAU*(i<10?i/10:i/4);
    const x=r*Math.sin(a),z=.045+r*Math.cos(a),blue=i%3===0||i===11;
    turned(b,x,z,[[.059,.021,.72],[.07,.032],[.08,.02,1.22]],blue?0x395080:0xc33443,8);
    disc(b,x,.0805,z,.009,.009,blue?0x172942:0xff8872,7);
  }
  greens(b,.005,.081,.035);
}

export function fitServiceTable(b:CabinBatch){
  tableware(b);
  drinks(b);
  [omelette,salmon,tart].forEach((draw,i)=>b.part('service-food-'+i,()=>draw(b)));
}
