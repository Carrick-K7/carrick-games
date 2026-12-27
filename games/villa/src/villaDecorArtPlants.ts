import * as THREE from 'three';
import { tint } from './villaCoatSurface.js';
import { turn as lathe, type Profile } from './villaFurnitureForms.js';
import { add3, margin, mix3, polar, turn, type Collar, type NatureMesh, type P3 } from './villaNatureGeometry.js';
import type { DecorBench } from './villaDecorArtBench.js';

function vase(b: DecorBench, tall: boolean) {
  // Fired foot, pulled shoulder, folded-over lip, visible inner return and a
  // recessed water line. The little white vase has sixteen shallow flutes.
  const profile: Profile = tall ? [
    [0,.003],[.029,.003],[.031,0],[.036,0],[.038,.005],[.037,.009],[.040,.011],
    [.050,.019],[.058,.036],[.061,.054],[.059,.073],[.052,.086],[.038,.101],
    [.026,.112],[.020,.124],[.018,.148],[.019,.154],[.022,.157],[.022,.16],
    [.020,.162],[.017,.161],[.015,.156],[.015,.143],[0,.143],
  ] : [
    [0,.002],[.028,.002],[.030,0],[.035,0],[.037,.005],[.037,.007],
    [.044,.009],[.057,.021],[.062,.037],[.061,.052],[.056,.064],
    [.046,.074],[.032,.080],[.027,.086],[.027,.089],[.026,.091],[.023,.091],
    [.022,.088],[.022,.079],[0,.079],
  ];
  if (tall) {
    b.put(lathe(profile, 28), (x,y,z) => {
      if (y < .008) return 0x936d48;
      if (y > .16) return 0x925e33;
      if (y > .14 && Math.hypot(x,z) < .016) return 0x264540;
      return tint(0x346560, 0xa6c8b8, .18 + 4 * y + .12 * Math.sin(y*76) + .036 * Math.cos(x*235 + z*169));
    }, 'glaze');
  } else {
    b.shape((x,y,z) => {
      if (y > .088) return 0xbe8754;
      if (y > .076 && Math.hypot(x,z) < .0226) return 0x71593a;
      return tint(0xc8af8c, 0xfff6dc, .48 + .2 * Math.cos(16 * Math.atan2(z,x)) + y*2);
    }, 'glaze', m => m.round(profile.map(([r,y]) => [y,r]), 48, (x,y,z,a) => {
      const w = 1 + .029 * Math.sin(Math.max(0, y-.009)*41) * Math.cos(16*a);
      return [x*w,y,z*w];
    }));
  }
  b.contact(.146,.143);
}

function bud(m: NatureMesh, at: P3, r: number, tall = 1) {
  m.round([[-.84*r,0],[-.46*r,.84*r],[.19*r,r],[.8*r,.66*r],[r,0]], 6,
    (x,y,z) => add3(at,[x,y*tall,z]));
}

function flower(b: DecorBench, at: P3, normal: P3, radius: number, key: number, quince: boolean) {
  // Each open flower has its own tilted receptacle. A petal folds toward
  // the light at the rim, with the darkest pigment down inside its throat.
  const n = new THREE.Vector3(...normal).normalize();
  const u = new THREE.Vector3(0,1,0).cross(n).normalize(), v = n.clone().cross(u);
  const petal = quince ? [0xe54e3e,0xff9181,0xd73b33] : [0xffbfbe,0xf8f1d8,0xe9778d,0xf89999];
  const count = quince ? 5 : 8, center = n.clone().multiplyScalar(radius * .14).add(new THREE.Vector3(...at));
  b.shape((x,y,z) => {
    const t = Math.hypot(x-at[0],y-at[1],z-at[2])/radius;
    return tint(quince ? 0x9a1826 : 0xae405a, petal[key % petal.length], .08 + 1.28*t);
  }, 'leaf', m => {
    for (let j = 0; j < count; j++) {
      const a = j*turn/count + key*1.71, r = radius * (.94 + .06*Math.sin(j*9 + key));
      const ray = u.clone().multiplyScalar(r * Math.cos(a)).addScaledVector(v, r * Math.sin(a))
        .addScaledVector(n, r * ((quince ? .39 : .16) + .13*Math.cos(j*1.7)));
      m.tone = 1 + .087*Math.cos(j*2.7);
      m.blade(at,ray.toArray(),radius*(quince ? .44 : .272),margin.petal,-radius*.09,.14,.19,.001,n.toArray());
    }
  });
  b.shape(quince ? 0xffc951 : 0xeaa02e, 'clay', m => {
    bud(m,center.toArray(),radius*(quince ? .19 : .225));
    if (quince) for (let i=0;i<5;i++) {
      const tip = center.clone().addScaledVector(u, .0045*Math.cos(i*turn/5))
        .addScaledVector(v, .0045*Math.sin(i*turn/5)).addScaledVector(n, .0035);
      m.stem([[...at,.0008],[...tip.toArray(),.00061]],4);
    }
  });
}

function quince(b: DecorBench) {
  const twigs: P3[][] = [
    [[-.005,.140,0],[-.007,.171,0],[-.035,.217,.012],[-.047,.277,.007],[-.088,.333,-.015],[-.093,.379,-.009],[-.127,.421,-.024]],
    [[.004,.140,.003],[.004,.17,.006],[.031,.203,.002],[.071,.227,.024],[.120,.245,.051],[.146,.273,.061]],
    [[.004,.140,-.006],[.009,.164,-.009],[.045,.232,-.039],[.042,.283,-.048],[.057,.334,-.07]],
  ];
  const [high,low,back] = twigs;
  twigs.push([high[3],[-.092,.288,.022],[-.139,.315,.038]],
    [high[4],[-.051,.356,.008],[-.036,.394,.025]],
    [low[2],[.013,.227,.048],[-.018,.24,.071]],
    [low[3],[.092,.274,.018],[.091,.302,.027]]);
  b.shape((x,y) => tint(0x472821,0x8c5c38,.5+.24*Math.cos(x*101+y*42)), 'clay', m => {
    twigs.forEach((path,i) => m.stem(path.map((p,j) => [...p,.0011+(i<3?.0021:.0008)*(1-j/(path.length-1))]),6));
  });
  b.shape((_x,y,z)=>tint(0x33502c,0x879547,.32+y*.65+.16*Math.sin(68*z)), 'leaf', m => {
    twigs.forEach((line,i) => {
      const origin = line[line.length-2], side = i%2 ? 1 : -1;
      m.blade(origin,[side*.032,.019,.017],.009,margin.ovate,.004,.47);
      m.blade(origin,[-side*.021,.021,-.019],.0075,margin.lance,.002,-.25);
    });
  });
  const flowers: [P3,P3,number][] = [
    [high[3],[.27,.5,1],.023],[high[4],[.43,.39,.69],.019],[high[5],[-.82,.31,.68],.017],
    [low[3],[-.4,.84,.48],.021],[low[4],[.28,.4,.93],.021],[back[3],[.4,.33,-.94],.018],
    [twigs[3][2],[-.69,.36,.87],.018],[twigs[4][2],[.71,.53,.51],.018],
    [twigs[5][2],[-.13,.58,.94],.023],[twigs[6][2],[.52,.24,.83],.017],
  ];
  flowers.forEach(([p,n,r],i) => flower(b,p,n,r,i,true));
  b.shape(0xdd4943, 'leaf', m => {
    for (const line of [high,low,back]) bud(m,line[line.length-1],.0055,1.34);
    bud(m,twigs[4][1],.007);
  });
}

function cosmos(b: DecorBench) {
  const spray: [P3,P3,number][] = [
    [[-.086,.148,.025],[-.82,.63,.63],.027], [[.081,.18,-.008],[.87,.56,.27],.032],
    [[-.052,.193,-.045],[-.27,.49,-.92],.031], [[-.024,.227,.004],[-.27,.75,.77],.029],
    [[.045,.208,.026],[.13,.76,.79],.027], [[-.022,.152,.053],[-.41,.69,.8],.032],
    [[.048,.131,.047],[.85,.42,.48],.027],
  ];
  b.shape(0x5a7738, 'leaf', m => {
    spray.forEach(([tip],i) => {
      const root: P3 = [tip[0]*.18,.076,tip[2]*.21];
      const node = add3(mix3(root,tip,.55),[.008*Math.sin(i*13),.011,-.009]);
      m.stem([[...root,.0018],[...node,.00135],[...tip,.0012]],5);
      const a = 1.4*i;
      for (const side of [-1,1]) {
        const ray = polar(a+side*.6,.025,.021);
        m.blade(node,ray,.003,margin.lance,.006,.31);
        m.blade(mix3(node,add3(node,ray),.37),polar(a+side*.99,.021,.015),.0023,margin.lance,.002);
      }
    });
  });
  spray.forEach(([p,n,r],i) => flower(b,p,n,r,i,false));
}

export function flowerVase(b: DecorBench, id: 'quince'|'cosmos') {
  vase(b,id === 'quince');
  if (id === 'quince') quince(b);
  else cosmos(b);
}

function planter(b: DecorBench, fern: boolean) {
  const profile: Profile = [[0,.003],[.033,.003],[.036,0],[.046,0],[.049,.004],[.048,.009],
    [.045,.010],[.047,.013],[.059,.042],[.060,.049],[.063,.051],[.063,.056],
    [.062,.059],[.058,.059],[.055,.056],[.054,.048],[0,.048]];
  const scale = fern ? 1.22 : 1, height = fern ? 1.56 : 1;
  const pot = lathe(profile,28).scale(scale,height,scale);
  b.put(pot,(x,y,z) => {
    const q = y/height, r = Math.hypot(x,z)/scale;
    if (q < .01) return fern ? 0x504432 : 0x65372b;
    if (q < .05 && r < .055) return 0x38271d;
    if (q > .056) return fern ? 0xc2aa79 : 0xc57952;
    return tint(fern ? 0x163c41 : 0x823826, fern ? 0x597e75 : 0xc1845a, .33+q*5+.14*Math.sin(Math.atan2(x,z)*14));
  },fern ? 'glaze' : 'clay');
  b.shape((x,_y,z) => tint(0x544033,0xb1a182,.46+.43*Math.sin(x*690+z*350)), 'clay', m => {
    for (let i=0;i<19;i++) bud(m,polar(i*2.4,(.022+.0053*(i%5))*scale,.048*height),.004+.003*(i%3)/2,.64);
  });
  b.contact(.15*scale,.15*scale);
}

function jade(b: DecorBench) {
  const branches: P3[][] = [
    [[0,.046,0],[.009,.077,.001],[-.006,.105,.005],[.012,.131,.007],[.014,.153,.005]],
    [[.009,.077,.001],[.041,.09,-.012],[.052,.113,-.018],[.058,.126,-.015]],
    [[-.006,.105,.005],[-.031,.112,-.006],[-.048,.130,-.012]],
    [[.009,.077,.001],[-.027,.08,.017],[-.05,.094,.036]],
    [[-.006,.105,.005],[.003,.124,.029],[.007,.134,.045]],
  ];
  b.shape((_x,y) => tint(0x754b2c,0x7a8546,(y-.06)*12), 'clay', m => {
    branches.forEach((line,i) => m.stem(line.map((p,j) => [...p,.0025+(i?.004:.007)*(1-j/(line.length-1))]),8));
  });
  b.shape((_x,y,_z,i) => {
    // Red margins on the sun-facing ends of the fleshy, opposing leaves.
    const row = i % 18;
    if (row === 17 || row === 13 || row === 15) return 0xb05e35;
    return tint(0x244b36,0x99b956,(y-.067)*7);
  },'leaf',m => {
    branches.forEach((line,i) => {
      for (let j=1;j<line.length;j++) {
        const reach = j===line.length-1?.026:.033;
        for (const side of [-1,1]) {
          const angle = i*1.1+j*Math.PI/2+.32;
          const ray = polar(angle,reach*side,j===line.length-1?.028:.014);
          ray[2] *= .76;
          m.blade(line[j],ray,.013,[[.2,.34],[.55,.91],[.77,1],[.92,.73]],-.003,.09,.016);
        }
      }
    });
  });
}

function fern(b: DecorBench) {
  // Bowed pinnae attach to sampling stations on the same tapered rachis.
  // The upper new fronds stand upright while older ones unfold over the rim.
  const stalks: Collar[][] = [];
  for (let i=0;i<8;i++) {
    const a = i*2.4+.22, spread = i<5?.137-.008*(i%2):.073-.012*(i-5);
    const rise = i<5?.087+.024*(i%3):.227-.017*(i-5);
    stalks.push(Array.from({length:9},(_,j): Collar => {
      const t = j/8, d = spread*(.067+.93*t**1.5);
      return [Math.cos(a+.15*t)*d,.075+rise*t+(i<5?.067:.027)*Math.sin(t*Math.PI),Math.sin(a+.15*t)*d*.61,.0027-.00183*t];
    }));
  }
  b.shape(0x88a447,'leaf',m=>stalks.forEach(line=>m.stem(line,5)));
  b.shape((x,y,z) => tint(0x184739,0x99bd58,(y-.105)*3+.13*Math.sin(x*55+z*13)+.09), 'leaf', m => {
    stalks.forEach((line,i)=>{
      for (let j=2;j<8;j++) {
        const [x,y,z]=line[j], a=i*2.4+.22+j*.02, length=(.040-.003*(j-2))*(i<5?1:.86);
        for (const side of [-1,1]) {
          const dir=a+side*(1.35-.045*j);
          m.tone=.91+.12*Math.sin(i*4+j);
          m.blade([x,y,z],[Math.cos(dir)*length,.018-.0019*j,Math.sin(dir)*length*.69],length*.205,margin.lance,.005,side*.29,.15);
        }
      }
      const p = line[7], tip = line[8];
      m.blade([p[0],p[1],p[2]],[tip[0]-p[0],tip[1]-p[1],tip[2]-p[2]],.006,margin.strap,.002);
    });
  });
}

export function pottedPlant(b: DecorBench, id: 'fern'|'jade') {
  planter(b,id === 'fern');
  if (id === 'fern') fern(b);
  else jade(b);
}
