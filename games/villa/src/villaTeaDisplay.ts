import * as THREE from 'three';
import { along } from './villaCabinetmaker.js';
import { board, casting, stock, turn } from './villaFurnitureForms.js';
import { IndexedFittingBuilder, formedTube, vessel, type XYZ } from './villaFittingGeometry.js';
import { teaPotBody, teaPotHandle, teaCupShell } from './villaTeaWare.js';
import { teaSlipUV } from './villaTeaLabels.js';
import { fernStand, trailingPothos } from './villaTeaDisplayPlanting.js';

export const TEA_DISPLAY = { x:-22.39,z:-9.37,width:3.08,yaw:Math.PI } as const;
export const TEA_FERN = { x:-21.42,z:-16.76 } as const;
type Finish='wood'|'unglazed'|'glaze'|'bronze'|'foliage';
export interface TeaGalleryWriter {
  b:IndexedFittingBuilder;
  put(g:THREE.BufferGeometry,finish:Finish,colour:number,at?:XYZ,rotation?:XYZ):void;
}
const saucer=(r:number,h:number,n=20)=>vessel([[0,.004],[r*.42,.004],[r*.44,0],[r*.59,0],[r*.61,h*.35],
  [r,h*.85],[r*.98,h],[r*.87,h*.87],[r*.57,h*.49],[r*.40,h*.43],[0,h*.43]],n);
/** A shallow asymmetrical duobaoge, facing north on the solid west end of
 * the z=-9 return. Three open ledges, not a cabinet pasted across the glazing.
 * The leaf case and its tool pegs remain a second, separately accessible fitting. */
export function createTeaDisplayWall(parent:THREE.Object3D,press:THREE.Material,timberMap:THREE.Texture|null) {
  const b=new IndexedFittingBuilder(parent,'tea-room/display-wall');
  const surface=(name:Finish,roughness:number,metalness=0)=>new THREE.MeshStandardMaterial({name:`tea-room/gallery-${name}`,roughness,metalness,vertexColors:true});
  const mats={wood:surface('wood',.74),unglazed:surface('unglazed',.82),glaze:surface('glaze',.34),bronze:surface('bronze',.43,.65),foliage:surface('foliage',.79)};
  mats.wood.map=timberMap;mats.foliage.side=THREE.DoubleSide;
  const color=new THREE.Color();
  const put:TeaGalleryWriter['put']=(g,finish,hex,at,rotation)=>{
    if(!g.hasAttribute('color')){
      const p=g.getAttribute('position'),rgb=new Float32Array(p.count*3);color.setHex(hex);
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const t=finish==='glaze'?.94+.044*Math.cos(y*217-.5*Math.sin(20*x))+.019*Math.sin(16*z):finish==='unglazed'?.946+.046*Math.sin(x*71+y*89+z*42):.976+.022*Math.sin(x*41+11*y);
        rgb[i*3]=color.r*t;rgb[i*3+1]=color.g*t;rgb[i*3+2]=color.b*t;
      }
      g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    }
    b.geometry(g,mats[finish],at,rotation);
  };
  const w:TeaGalleryWriter={b,put},D=TEA_DISPLAY,dark=0x996f50,elm=0xd0aa7e,blue=0x4f7385,porcelain=0xf1e9ce;
  const plank=(width:number,depth:number,thick:number,x:number,y:number,z:number,c=dark)=>put(along(board(width,depth,thick,.028,.011),'x'),'wood',c,[x,y,z]);
  const baton=(dx:number,dy:number,dz:number,x:number,y:number,z:number,c=dark)=>put(along(new THREE.BoxGeometry(dx,dy,dz),dy>dx&&dy>dz?'y':dx>dz?'x':'z'),'wood',c,[x,y,z]);
  b.at(D.x,0,D.z,D.yaw,()=>{
    // Two tall spines and real through-pegged projecting brackets join each
    // ledge to the plaster-side cleats; the spaces between remain open wall.
    for(const x of [-1.473,-.287,1.473]){
      baton(.074,1.55,.067,x,1.47,-.188);baton(.111,.119,.083,x,.746,-.172,elm);
      for(const y of [.764,1.362,2.215]){
        baton(.067,.082,.052,x,y,-.237,elm); // packed back to the actual plaster face
        put(vessel([[.009,0],[.011,.003],[.008,.006],[0,.007]],8),'bronze',0xb49c70,[x,y,-.152],[Math.PI/2,0,0]);
      }
    }
    // Floor is clear beneath the shelves. Left ledge holds the large clay pot;
    // the step-down to the right accommodates the taller fairness pitcher.
    const ground=.826,left=1.656,right=1.356;
    plank(D.width,.474,.053,0,ground-.0265,-.005);plank(1.805,.452,.047,-.607,left-.0235,0);
    plank(1.784,.450,.047,.607,right-.0235,.002);baton(.047,left-ground,.307,-.286,(left+ground)/2,-.058);
    for(const [xs,height] of [[[-1.437,-.29,1.440],ground],[[-1.415,.207],left],[[-.19,1.397],right]] as const){
      for(const x of xs){const profile=[[-.026,0],[.029,0],[.032,.080],[.094,.156],[.218,.184],[.287,.191],[.290,.222],[-.020,.222]];
        put(along(casting(profile,.045),'x'),'wood',elm,[x,height-.269,-.17],[0,-Math.PI/2,0]);}
    }
    // Dado, keyline and hanging central tablet, with no large opaque backing.
    plank(3.04,.183,.061,0,2.225,-.135);baton(3.0,.024,.026,0,2.186,-.052,elm);
    const tablet=2.073; // Hung on the two straps, below the keyline rather than behind it.
    baton(.795,.192,.026,-.202,tablet,-.077);b.geometry(teaSlipUV(new THREE.PlaneGeometry(.744,.154),26),press,[-.202,tablet,-.062]);
    for(const s of [-1,1]){baton(.027,.107,.035,-.202+s*.310,2.204,-.095,elm);}
    // Clay shi-piao study with a hollow communicating spout and slip-joined
    // hand loop. Its arched cover knob differs from the copper-bailed kettle.
    const teaX=-.848;plank(.689,.326,.042,teaX,left+.021,.018,elm);
    b.at(teaX,left+.042,.032,-.26,()=>{
      const sx=1.14,sy=1.04,sz=1.19;
      put(teaPotBody().scale(sx,sy,sz),'unglazed',0xa25e42);put(teaPotHandle().scale(sx,sy,sz),'unglazed',0x9a593d);
      put(vessel([[.072,.169,.059],[.092,.174,.075],[.095,.182,.077],[.064,.195,.052],[.026,.201,.022],[0,.201]],24),'unglazed',0xaa6346);
      put(formedTube([[-.034,.196,0,.007,.009],[-.030,.214,0,.006,.008],[-.020,.223,0,.006,.009],[.018,.223,0,.006,.009],
        [.030,.214,0,.006,.008],[.034,.196,0,.007,.009]],8),'unglazed',0x934f36);
    });
    // Two fitted porcelain pieces; the witness can see a properly recessed
    // interior in the uncovered petite cup, and the gaiwan's removable cover.
    b.at(-.293,left,-.017,.1,()=>{
      put(saucer(.145,.032),'glaze',porcelain);
      const base=.0138;
      put(teaCupShell().scale(2.38,2.17,2.38),'glaze',porcelain,[0,base,0]);
      put(vessel([[.098,0],[.104,.003],[.101,.010],[.064,.023],[.023,.029],[.020,.036],[.031,.052],[.030,.055],
        [.023,.052],[.014,.040],[0,.039]],20),'glaze',0xd6ded4,[0,base+.119,0],[.075,0,-.06]);
      put(vessel([[.0902,.064],[.0915,.068]],28),'glaze',blue,[0,base,0]);
    });
    b.at(.463,right,-.028,.34,()=>{
      const pitcher=vessel([[0,.012],[.057,.012,.048],[.061,0,.052],[.077,0,.063],[.084,.016,.071],[.106,.066,.086],
        [.108,.147,.085],[.086,.201,.07],[.082,.224,.066],[.085,.237,.071],[.085,.244,.071],[.080,.243,.066],
        [.077,.223,.061],[.080,.203,.063],[.101,.144,.078],[.100,.075,.078],[.078,.028,.065],[0,.024]],22);
      const pos=pitcher.getAttribute('position');for(let i=0;i<pos.count;i++){
        const beak=Math.max(0,pos.getX(i)/.086)**5*Math.max(0,(pos.getY(i)-.177)/.067);
        pos.setX(i,pos.getX(i)+.058*beak);pos.setY(i,pos.getY(i)+.014*beak);
      }
      pitcher.computeVertexNormals();put(pitcher,'glaze',0xb8c9b2);
      put(formedTube([[-.076,.195,0,.011,.019],[-.114,.197,0,.012,.015],[-.139,.179,0,.010,.013],[-.144,.131,0,.010,.013],
        [-.137,.096,0,.010,.013],[-.101,.077,0,.014,.019]],9),'glaze',0xa0b29d);
    });
    // A pair of low tenmoku cups and a slim scent cup, each foot bearing
    // on its matching saucer/walnut deck, not on the side of the other cup.
    for(const [i,x] of [.777,1.001,1.242].entries()) {
      const z=i===1?-.011:.032;put(saucer(.086,.026,16),'glaze',i===1?blue:0xb89e71,[x,right,z]);
      if(i!==1)put(vessel([[0,.003],[.025,.003],[.026,0],[.032,0],[.035,.013],[.050,.043],[.060,.068],
        [.060,.071],[.055,.071],[.047,.047],[.031,.018],[.021,.013],[0,.013]],14),'glaze',i?0x646a52:0x745543,[x,right+.0112,z]);
      else put(vessel([[0,.006],[.022,.006],[.024,0],[.030,0],[.033,.007],[.046,.117],[.047,.124],[.042,.124],
        [.039,.116],[.026,.020],[0,.014]],18),'glaze',porcelain,[x,right+.0112,z]);
    }
    // Space a nesting bamboo tea sieve and leaf presentation boat on the low
    // ledge. A suspended whisk and scoop read at standing eye height on the
    // upper rail, apart from the five practical pegs by the caddy case.
    b.at(.449,ground,-.010,-.24,()=>{
      put(vessel([[0,.002],[.105,0,.065],[.173,.024,.092],[.177,.044,.096],[.171,.049,.091],[.149,.028,.080],[.092,.011,.047],[0,.008]],16),'wood',elm);
      for(const off of [-.085,-.045,-.005,.035,.075]) put(stock([[off,.017,-.052,.003],[off,.011,0,.003],[off,.018,.055,.003]],5),'wood',0xa58458);
    });
    b.at(.988,ground,.011,.31,()=>put(vessel([[0,.006],[.080,0,.032],[.153,.016,.053],[.181,.039,.056],[.179,.047,.056],[.153,.033,.050],[.113,.020,.039],[0,.010]],16),'glaze',0xded6b2));
    baton(.687,.066,.058,.894,1.99,-.145,elm);
    for(const x of [.753,1.03]){
      put(formedTube([[0,0,0,.008],[0,0,.055,.008],[0,.016,.065,.009]],7,0,[1,0,0]),'bronze',0xb09564,[x,1.99,-.12]);
      put(formedTube([[-.005,-.045,0,.003],[-.013,-.022,.002,.003],[0,.003,.002,.003],[.014,-.022,.002,.003],[.005,-.045,0,.003]],5),'unglazed',0xa3977b,[x,1.99,-.068]);
    }
    // Bamboo whisk: the hollow split culm flares into 20 individually curved
    // tines. The darker binding rings sit over the base of the split.
    put(turn([[.023,0],[.025,.011],[.022,.047],[.021,.113],[.017,.123],[0,.124]],12),'wood',0xc8aa76,[.753,1.827,-.068]);
    put(turn([[.023,0],[.026,.006],[.025,.015]],12),'unglazed',0x725136,[.753,1.831,-.068]);
    for(let j=0;j<20;j++){const a=j*Math.PI/10,dx=Math.cos(a),dz=Math.sin(a),r=j%2?.055:.038;
      put(stock([[dx*.021,0,dz*.021,.0026],[dx*.024,-.035,dz*.024,.0024],[dx*r,-.097,dz*r,.0021],
        [dx*(r-.008),-.123,dz*(r-.008),.0018],[dx*(r-.022),-.129,dz*(r-.022),.0013]],5),'wood',elm,[.753,1.832,-.068]);}
    put(stock([[0,0,0,.009],[0,-.090,.005,.010],[-.004,-.218,.014,.007]],7),'wood',elm,[1.03,1.951,-.068]);
    const spoon=vessel([[0,0],[.019,.003,.036],[.033,.012,.056],[.033,.017,.056],[.026,.014,.048],[.014,.007,.029],[0,.005]],12);
    put(spoon,'wood',0xc4a576,[1.026,1.704,-.05],[Math.PI/2,0,0]);
    b.at(-1.125,ground,.010,-.05,()=>trailingPothos(w));
    // Above-floor mounting; the occupant can approach to within their actual
    // radius but never stand with head/shoulders inside the real shelf.
    b.collide(0,.548,-.012,D.width,1.708,.502);
  });
  b.at(TEA_FERN.x,0,TEA_FERN.z,-.29,()=>fernStand(w));
  b.finish();return b.colliders;
}
