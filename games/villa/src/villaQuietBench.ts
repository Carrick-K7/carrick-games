import { settleDie } from './villaSettleDie.js';
import { VILLA_BEDROOM_LAYOUT } from './villaBedroomLayout.js';
import { type Point, loft, rectRing,turn } from './villaFurnitureForms.js';
import { steamCut } from './villaBentTimber.js';
import type { Upright } from './villaChairFrame.js';
import { benchBoxing, coveredButton, benchButtons } from './villaBenchBoxing.js';

export type Bench = keyof typeof settleDie;

/** Each ring lives in the normal plane of the bend. Use the true length
 * on the neutral axis and a separate unwrapped chart around the section.
 * The last face has a split UV seam but shares the first edge normal. */
export function bentOak(which:Bench,fine:boolean,seed:number) {
  const section=rectRing(.076,.042,.007,0,0,0,fine?9:3);
  const stations=settleDie[which].stations.filter(p=>fine||p[5]);
  const n=section.length,girth=[0];
  for(const [i,p] of section.entries()){
    const q=section[(i+1)%n];
    girth.push(girth[i]+Math.hypot(q[0]-p[0],q[2]-p[2]));
  }
  const bent=loft(stations.map(([y,z,c,s])=>section.map(([u,,v]):Point=>
    [u,y*.001-s*v,z*.001+c*v])));
  const cut=bent.toNonIndexed(),uv=cut.getAttribute('uv');
  const body=(stations.length-1)*n*6;
  for(let j=0;j<body;j++){
    const i=bent.index!.getX(j),v=i%n;
    const seam=v===0&&Math.floor(j/6)%n===n-1;
    uv.setXY(j,seed+stations[Math.floor(i/n)][4]/1800,.23*seed+girth[seam?n:v]/.18);
  }
  for(let i=body;i<uv.count;i++){
    uv.setXY(i,seed+(uv.getX(i)-.5)/.36,.23*seed+(uv.getY(i)-.5)/.18);
  }
  bent.dispose();
  return cut;
}

/** Two oak bents with a pinned walnut stretcher. Measured from the floor
 * to the top of the bent, both assemblies are 338 mm high. Brass shoes sit
 * between the flat saw cut and the replaceable 5 mm felt. */
export function footBench(put:Upright,which:Bench,fine:boolean,seed:number){
  const {width:w,depth:d}=VILLA_BEDROOM_LAYOUT[which].bench;
  const offset=settleDie[which].stations[0][0]*.001-.012;
  const gauge=w*.37, steps=fine?7:3;
  for(const side of [-1,1]){
    const x=side*gauge;
    put('oak',bentOak(which,fine,seed+side*.23).translate(x,0,0),'bent');
    for(const z of [-.202,.202]){
      put('felt',steamCut('y',[
        [x,offset,z,.063,.029,.004],[x,offset+.0006,z,.066,.032,.004],
        [x,offset+.0045,z,.067,.033,.004],[x,offset+.005,z,.066,.032,.004]
      ],steps,seed),'glide');
      put('ferrule',steamCut('y',[
        [x,offset+.005,z,.070,.036,.005],[x,offset+.0055,z,.074,.040,.006],
        [x,offset+.0066,z,.076,.042,.007],[x,offset+.0109,z,.076,.042,.007],
        [x,offset+.0118,z,.075,.041,.0068],[x,offset+.012,z,.074,.040,.0065]
      ],steps,seed),'shoe');
    }
    const end=x+side*.065;
    put('ferrule',turn([[0,0],[.011,0],[.011,.0006],[.0107,.0013],
      [.0097,.002],[.0089,.0022],[.0086,.00166],[0,.00166]],fine?44:14)
      .rotateZ(-side*Math.PI/2).translate(end,.274,0),'pin');
    put('oak',turn([[0,0],[.0067,0],[.0069,.0019],[.0064,.00245],[.004,.00291],[0,.003]],
      fine?36:12).rotateZ(-side*Math.PI/2).translate(end+side*.00166,.274,0),'plug');
  }
  const reach=gauge+.065;
  put('walnut',steamCut('x',[
    [-reach,.274,0,.038,.042,.005],[-reach+.002,.274,0,.043,.047,.006],
    [-reach+.004,.274,0,.044,.048,.006],[-gauge+.05,.274,0,.044,.048,.006],
    [-gauge+.17,.276,0,.037,.046,.006],[0,.276,0,.034,.044,.006],
    [gauge-.17,.276,0,.037,.046,.006],[gauge-.05,.274,0,.044,.048,.006],
    [reach-.004,.274,0,.044,.048,.006],[reach-.002,.274,0,.043,.047,.006],
    [reach,.274,0,.038,.042,.005]
  ],steps,seed+.51),'stretcher');
  put('walnut',steamCut('y',[
    [0,.338,0,w-.113,d-.096,.048],[0,.339,0,w-.106,d-.089,.048],
    [0,.341,0,w-.100,d-.083,.05],[0,.357,0,w-.048,d-.039,.056],
    [0,.361,0,w-.042,d-.035,.057],[0,.363,0,w-.041,d-.034,.058],
    [0,.376,0,w-.041,d-.034,.058],[0,.379,0,w-.043,d-.036,.058],
    [0,.381,0,w-.048,d-.041,.056],[0,.382,0,w-.052,d-.045,.055]
  ],fine?19:6,seed+.64),'dish');
  // Recessed dark slip between the removable cover and the dish.
  put('felt',steamCut('y',[
    [0,.382,0,w-.086,d-.084,.048],[0,.383,0,w-.084,d-.082,.048],
    [0,.388,0,w-.083,d-.080,.048],[0,.389,0,w-.084,d-.081,.048]
  ],fine?12:4,seed),'slip');
  for(const x of benchButtons(w,which==='guest'))put('cover',coveredButton(fine,x),'button');
  put('cover',benchBoxing(w,d,fine,which==='guest',seed),'cushion');
}
