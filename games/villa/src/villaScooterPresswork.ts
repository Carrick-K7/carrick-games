import * as THREE from 'three';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { coachSheet } from './villaCoachwork.js';
import { bentRail, ovalLoop, sectionLoft, type P3 } from './villaVehicleSections.js';

export function motorcycleFinishes() {
  const pearl = new THREE.MeshPhysicalMaterial({color:0xe5eaf2, metalness:.22, roughness:.25, clearcoat:1, clearcoatRoughness:.14});
  pearl.name = '820RR/pearl';
  const carbon = villaMaterial(0x191d25, .42, .16), inset = villaMaterial(0x0c1016, .8);
  const frame = villaMaterial(0x343b43, .32, .45), nickel = villaMaterial(0xa8adb6, .31, .69);
  const anodised = villaMaterial(0xc78825, .24, .58), bronze = villaMaterial(0x786356, .51, .37);
  const lens = new THREE.MeshStandardMaterial({color:0xecfaff,emissive:0xc2ecff,emissiveIntensity:1.04,roughness:.18});
  const red = villaMaterial(0xb61a24,.34,.17);
  const tail = new THREE.MeshStandardMaterial({color:0xa41825,emissive:0xb40614,emissiveIntensity:.32,roughness:.22});
  const mirror = villaMaterial(0x8299a6,.2,.45);
  const screen = new THREE.MeshPhysicalMaterial({ color:0x485467, opacity:.32, transparent:true, depthWrite:false,
    roughness:.2, metalness:.04, clearcoat:.82, side:THREE.DoubleSide });
  screen.name = '820RR/screen';
  for (const [id,mat] of Object.entries({carbon,inset,frame,nickel,anodised,bronze,lens,red,tail,mirror})) mat.name = '820RR/' + id;
  return {pearl,carbon,inset,frame,nickel,anodised,bronze,lens,red,tail,mirror,screen};
}
export type MotorcycleFinish = ReturnType<typeof motorcycleFinishes>;

// Stations follow the wheelbase in the bike's local +Z direction. Shape the
// edges with a superellipse so the broad faces keep continuous highlights.
type Station = [z:number, bottom:number, top:number, halfWidth:number];
function shell(profile:Station[], round=.72) {
  return sectionLoft(profile.map(([z,lo,hi,w])=>
    ovalLoop(w,(hi-lo)/2,20,round).map(([x,y]):P3=>[x,(lo+hi)/2+y,z])),true,true,[0,0,1]);
}

/** Each point is (longitudinal, height, distance from centre). Give curved
 * fairing blades a folded rim, including at the free edges of the cooling slots. */
export function sideBlade(b:VillaModelBuilder,side:number,outline:P3[],thickness:number,m:THREE.Material){
  const row=(d:number)=>outline.map(([z,y,w]):P3=>[side*(w-d),y,z]);
  b.geometry(sectionLoft([row(thickness),row(0)],true,true,[side,0,0]),m);
}

/** Cast vinyl grain is shallower and less directional than vulcanised tread.
 * The 36 mm swatch repeats across the seat, including the upholstered roll. */
function saddleVinyl(g: THREE.BufferGeometry) {
  const n=48, pixels=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
    const ox=x+.79*Math.sin(y*Math.PI/6),oy=y+.71*Math.cos(x*Math.PI/8);
    const pebble=.5+.5*Math.sin(ox*Math.PI*.5)*Math.sin(oy*Math.PI*.5);
    const h=Math.round(185+pebble*51+8*((x*37+y*11+x*y*7)%17)/17);
    pixels.set([h,h,h,255],4*(y*n+x));
  }
  const map=new THREE.DataTexture(pixels,n,n);map.name='saddle/embossed-vinyl';map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true;map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;map.needsUpdate=true;
  const mat=new THREE.MeshStandardMaterial({color:0x24252a,roughness:.71,bumpMap:map,bumpScale:.00043,roughnessMap:map});
  mat.name='saddle/grained-vinyl';
  saddleUV(g);return mat;
}


function seats(b:VillaModelBuilder,m:MotorcycleFinish){
  const rows:Station[]=[[-.574,.797,.912,.124],[-.528,.77,.882,.156],[-.469,.752,.857,.171],
    [-.376,.734,.835,.168],[-.272,.736,.825,.14],[-.207,.751,.83,.113],[-.150,.767,.843,.09]];
  const seat=shell(rows,.56);
  const vinyl=saddleVinyl(seat);
  b.geometry(seat,vinyl);
  const pillion=shell([[-.807,.993,1.005,.048],[-.765,.986,1.015,.083],[-.657,.963,1.013,.115],[-.575,.908,.988,.124],[-.554,.889,.927,.116]],.52);
  saddleUV(pillion);b.geometry(pillion,vinyl);
  for(const side of [-1,1]){
    b.geometry(bentRail(rows.map(([z,lo,hi,w])=>[w*side*.83,hi-(hi-lo)*.085,z]),.0028, 6),m.frame);
    b.geometry(bentRail([[side*.055,1.007,-.774],[side*.092,1.005,-.68],[side*.108,.981,-.584]],.0025,5),m.red);
  }
}
function saddleUV(g:THREE.BufferGeometry){
  const p=g.getAttribute('position'),uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){uv[2*i]=(p.getX(i)+.64*p.getY(i))/.036;uv[2*i+1]=p.getZ(i)/.036;}
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
}

/** Tiny raised italic lettering in the body batches. No network textures. */
function badge(b:VillaModelBuilder,side:number,z:number,y:number,x:number,chars:string,m:MotorcycleFinish,slope:number) {
  const strokes: Record<string,string>={
    '8':'0424200004 0222','2':'042422020020','0':'0424200004',
    R:'0004242202 1220',Z:'04240020',X:'0420 0024',M:'0004122420',O:'0004242000',T:'0424 1410',
  };
  const unit=chars==='820RR'?.0058:.0045;
  for(const [i,ch] of [...chars].entries())for(const run of strokes[ch].split(' ')){
    const path:P3[]=[];
    for(let k=0;k<run.length;k+=2){
      const a=Number(run[k]),v=Number(run[k+1]),u=-side*(i*3.1+a+.32*v-chars.length*1.55)*unit;
      path.push([side*x,y+v*unit+slope*u,z+u]);
    }
    for(let j=1;j<path.length;j++)b.beam(path[j-1],path[j],unit*.29,ch==='R'?m.red:m.carbon,4);
  }
}

function tankAndTail(b:VillaModelBuilder,m:MotorcycleFinish) {
  b.geometry(shell([[-.221,.797,.836,.099],[-.164,.731,.901,.164],[-.072,.72,.965,.201],
    [.041,.721,.986,.202],[.097,.741,.986,.193],[.185,.765,.966,.17],[.293,.790,.925,.123],
    [.386,.825,.879,.072]],.82),m.pearl);
  b.cylinder(0,.984,.077,.066,.073,.01,m.nickel,[0,0,0],28);
  b.cylinder(0,.990,.077,.052,.053,.005,m.frame,[0,0,0],24);
  b.box(0,.994,.076,.042,.006,.063,m.nickel,.003);
  for(let i=0;i<6;i++)b.cylinder(.06*Math.cos(i*Math.PI/3),.991,.077+.06*Math.sin(i*Math.PI/3),.003,.003,.004,m.carbon,[0,0,0],6);
  // Rising tail on a separate, dark underseat carrier.
  b.geometry(shell([[-.86,.982,.993,.03],[-.798,.929,1.005,.09],[-.649,.854,.984,.143],
    [-.591,.807,.97,.155],[-.492,.759,.851,.16],[-.381,.731,.789,.142]],.55),m.pearl);
  b.geometry(shell([[-.836,.953,.976,.05],[-.672,.813,.901,.116],[-.571,.709,.834,.137],
    [-.238,.565,.786,.152],[-.10,.672,.783,.142]],.61),m.carbon);
  b.geometry(shell([[-.862,.977,.987,.04],[-.835,.961,.975,.057],[-.778,.925,.962,.097]],.58),m.tail);
  seats(b,m);
  for(const side of [-1,1]){
    sideBlade(b,side,[[-.773,.979,.111],[-.686,.963,.15],[-.604,.931,.161],[-.687,.955,.152]],.012,m.tail);
    sideBlade(b,side,[[-.408,.777,.156],[-.228,.771,.163],[-.116,.795,.176],[.069,.784,.202],
      [-.104,.683,.169],[-.275,.688,.15]],.046,m.frame);
    sideBlade(b,side,[[-.558,.772,.154],[-.143,.61,.165],[.391,.839,.16],[.395,.91,.127],[-.123,.699,.183]],.052,m.carbon);
    b.cylinder(side*.193,.651,-.126,.017,.017,.021,m.nickel,[0,0,Math.PI/2],10);
    b.cylinder(side*.204,.651,-.126,.009,.009,.004,m.frame,[0,0,Math.PI/2],6);
    // Split tail tidy, indicators and small oblique plate bracket.
    b.beam([side*.039,.903,-.69],[side*.022,.826,-.932],.012,m.carbon,6);
    b.beam([0,.826,-.931],[side*.102,.822,-.931],.007,m.carbon,6);
    b.box(side*.105,.821,-.943,.045,.016,.018,m.mirror,.005);
  }
  b.geometry(new THREE.BoxGeometry(.148,.083,.011),m.carbon,[0,.774,-.956],[.47,0,0]);
  b.geometry(new THREE.BoxGeometry(.122,.047,.003),m.frame,[0,.774,-.964],[.47,0,0]);
}

function nose(b:VillaModelBuilder,m:MotorcycleFinish) {
  // Ram air duct, inset projector lamps and a brow separated from the screen.
  b.geometry(shell([[.399,.747,.795,.158],[.542,.697,.917,.217],[.635,.701,.915,.203],
    [.708,.731,.865,.143],[.782,.765,.808,.088]],.71),m.pearl);
  const face=(x:number)=>.836-.159*(x/.226)**1.7;
  const hood=(u:number,v:number):P3=>{
    const x=(2*u-1)*.226;
    return [x*(1-.08*v),.748+.042*Math.abs(u*2-1)+(.135+.013*(2*u-1)**2)*v,
      face(Math.abs(x))-.018*v-.124*v*v];
  };
  b.geometry(coachSheet(24,8,hood,[0,1,1]),m.pearl);
  b.geometry(shell([[.542,.659,.768,.184],[.674,.673,.757,.194],[.77,.684,.753,.132],
    [.824,.687,.762,.073]],.58),m.carbon);
  b.geometry(shell([[.767,.69,.775,.057],[.839,.687,.764,.061]],.48),m.inset);
  for (let j=0;j<5;j++) b.beam([-.056,.699+j*.013,.840],[.056,.699+j*.013,.840],.002,m.frame,5);
  const wind=(u:number,v:number):P3=>{
    const a=2*u-1;
    return [a*(.171-.049*v),.854+.306*v-.087*a*a*(.44+.56*v),.744-.261*v-.108*a*a];
  };
  b.geometry(coachSheet(16,8,wind,[0,1,1]),m.screen);
  b.geometry(bentRail(Array.from({length:17},(_,i)=>wind(i/16,1)),.002,5),m.mirror);
  for(const side of [-1,1]){
    const edge=side>0?1:0;
    b.geometry(bentRail([wind(edge,0),wind(edge,.35),wind(edge,.72),wind(edge,1)],.005,6),m.frame);
    sideBlade(b,side,[[.364,.812,.205],[.49,.843,.212],[.413,1.036,.135],[.492,.999,.163],
      [.62,.938,.202],[.71,.841,.224],[.655,.735,.218],[.52,.751,.226]],.031,m.pearl);
    b.geometry(bentRail([[side*.177,.811,.399],[side*.183,.858,.487],[side*.144,.978,.443]],.009,6),m.carbon);
    // Outer lens faces sweep back towards the radiator exits.
    const glass=(u:number,v:number,depth=0):P3=>{
      const x=.052+.117*u+.013*v+.03*u*v;
      return [side*x,.697+.014*u+v*(.069+.026*u),face(x)+.003*v+depth];
    };
    b.geometry(coachSheet(6,3,glass,[side,.2,1]),m.carbon);
    b.geometry(coachSheet(6,2,(u,v)=>glass(.09+.79*u,.09+.74*v,.003),[side,0,1]),m.mirror);
    b.geometry(coachSheet(5,2,(u,v)=>glass(.12+.63*u,.18+.45*v,.006),[side,0,1]),m.inset);
    b.geometry(coachSheet(5,2,(u,v)=>glass(.21+.4*u,.22+.29*v,.008),[side,0,1]),m.lens);
    const brow=(u:number,v:number,d:number):P3=>{
      const x=.083+.114*u;
      return [side*x,.787+.041*u+(.009+.01*Math.sin(u*Math.PI))*v,face(x)+d];
    };
    b.geometry(coachSheet(10,2,(u,v)=>brow(u,v,.002),[side,0,1]),m.inset);
    b.geometry(coachSheet(10,1,(u,v)=>brow(.075+.84*u,.34+.31*v,.004),[side,0,1]),m.lens);
    // Bent, twin-plane winglet with an end plate and a clear air gap.
    const fin=(u:number,v:number):P3=>[side*(.047+.255*u),.678+.027*u-.015*v,.832-.169*u-(.084+.081*u)*v];
    b.geometry(coachSheet(4,2,fin,[0,1,0]),m.carbon);
    b.geometry(coachSheet(4,2,(u,v)=>{const p=fin(u,v);p[1]-=.012;return p;},[0,-1,0]),m.frame);
    b.geometry(bentRail([fin(0,0),fin(.5,0),fin(1,0)],.008,6),m.carbon);
    sideBlade(b,side,[[.663,.707,.302],[.497,.696,.302],[.429,.642,.243],[.563,.629,.275]],.015,m.carbon);
    // Stalk and mirror fixed to the fairing so the glass stays steady at full lock.
    b.beam([side*.164,.934,.534],[side*.329,1.035,.495],.013,m.carbon,8);
    const mirror=(z:number,w:number,h:number)=>ovalLoop(w,h,14,.75).map(([x,y]):P3=>[side*(.338+x),1.045+y+x*.32,z+x*.19]);
    b.geometry(sectionLoft([mirror(.465,.062,.033),mirror(.471,.07,.038),mirror(.506,.066,.035),mirror(.531,.024,.022)]),m.carbon);
    b.geometry(sectionLoft([mirror(.461,.056,.026),mirror(.465,.056,.026)]),m.mirror);
    b.geometry(bentRail([[side*.302,1.028,.531],[side*.36,1.044,.539],[side*.384,1.055,.532]],.004,5),m.lens);
  }
}

/** Form the racing stripe into the shoulder and the lower fairing. The two
 * free edges taper into the crease instead of crossing either cooling slot.
 * Frame, carbon and enamel share the existing opaque material batches. */
function fairingInlays(b: VillaModelBuilder, side: number, m: MotorcycleFinish) {
  sideBlade(b, side, [
    [-.082,.605,.203],[.098,.625,.246],[.366,.731,.252],[.524,.766,.245],
    [.442,.711,.25],[.117,.587,.255],[.016,.571,.243],
  ], .023, m.carbon);
  sideBlade(b, side, [
    [.006,.642,.234],[.098,.646,.251],[.465,.763,.252],
    [.426,.739,.254],[.115,.622,.257],
  ], .013, m.red);
  sideBlade(b, side, [
    [-.34,.153,.149],[-.152,.233,.204],[.005,.348,.234],[.058,.415,.246],
    [.026,.308,.237],[-.113,.172,.217],[-.193,.151,.2],
  ], .019, m.carbon);
  sideBlade(b, side, [
    [-.218,.158,.198],[-.031,.267,.235],[.099,.404,.247],
    [.176,.425,.247],[.059,.317,.24],[-.068,.166,.226],
  ], .017, m.red);
  sideBlade(b, side, [
    [-.075,.151,.229],[.064,.268,.237],[.197,.326,.239],[.137,.273,.239],[.065,.153,.227],
  ], .022, m.frame);
  // Backing of the two punched louvres and their narrow polished returns.
  for (const z of [.16,.255]) {
    sideBlade(b, side, [[z+.005,.445,.251],[z+.085,.544,.254],[z+.091,.543,.254],[z+.016,.445,.252]], .009, m.nickel);
  }
  sideBlade(b, side, [
    [-.714,.949,.141],[-.586,.913,.161],[-.491,.852,.166],[-.6,.896,.158],
  ], .017, m.red);
}

export function motorcycleFairing(b:VillaModelBuilder,m:MotorcycleFinish) {
  tankAndTail(b,m);nose(b,m);
  // The two fairing panels fold round the radiator with an opening between
  // the main blade and the lower sump guard. The engine cases show through.
  b.geometry(shell([[-.361,.151,.202,.12],[-.239,.14,.258,.143],[.236,.14,.321,.213],[.396,.132,.152,.221]],.55),m.pearl);
  for(const side of [-1,1]){
    sideBlade(b,side,[[-.36,.15,.131],[-.275,.219,.164],[-.092,.302,.208],[.028,.505,.244],
      [.098,.383,.232],[.219,.333,.225],[.376,.148,.218],[.362,.135,.215]],.038,m.pearl);
    sideBlade(b,side,[[.007,.485,.241],[.088,.601,.25],[.439,.782,.233],[.606,.789,.232],
      [.493,.681,.236],[.408,.556,.231],[.379,.379,.226],[.406,.132,.221],
      [.328,.16,.218],[.256,.303,.232],[.116,.416,.235],[.07,.428,.238]],.049,m.pearl);
    sideBlade(b,side,[[-.11,.61,.161],[.332,.836,.209],[.456,.837,.232],[.59,.765,.223],
      [.344,.67,.248],[.108,.561,.245],[-.009,.555,.212]],.033,m.pearl);
    for(const z of [.16,.255]){
      sideBlade(b,side,[[z-.022,.458,.247],[z+.066,.561,.25],[z+.09,.555,.25],[z,.448,.247]],.018,m.inset);
      b.beam([side*.249,.454,z],[side*.252,.552,z+.088],.003,m.frame,5);
    }
    for(let i=0;i<3;i++){
      const z=.205+i*.041;
      sideBlade(b,side,[[z,.723+i*.011,.255],[z+.032,.733+i*.011,.256],[z+.054,.729+i*.011,.256],[z+.018,.721+i*.011,.255]],.013,m.carbon);
    }
    sideBlade(b,side,[[.24,.33,.233],[.306,.299,.232],[.334,.209,.229]],.018,m.carbon);
    fairingInlays(b, side, m);
    badge(b,side,.368,.622,.25,'820RR',m,-.22);
    badge(b,side,.126,.894,.19,'ZXMOTO',m,-.12);
    for(const [z,y,x] of [[-.206,.184,.164],[-.029,.609,.204],[.386,.156,.229]])
      b.cylinder(side*x,y,z,.008,.008,.006,m.nickel,[0,0,Math.PI/2],8);
  }
}
