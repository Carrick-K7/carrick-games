import { VILLA_EXECUTIVE_JET as jet, executiveJetSkinX } from './villaExecutiveJetModelDatums.js';
import { EXECUTIVE_CLUB_ROWS, EXECUTIVE_CLUB_SEAT_X } from './villaExecutiveCabinLayout.js';
import { CabinBatch, type CabinShop, type P3, TAU, ellipseInPlan, mix, mount, palette as C, plan, trimPlate } from './villaExecutiveCabinStock.js';
import { ovalLoop, roundedLoop } from './villaVehicleSections.js';

// Shape references only (no downloaded pixels in the model):
// https://cessna.txtav.com/en/citation/latitude — 6 ft flat floor, club plan, seat and flight-deck photographs.
// https://www.gulfstream.com/en/aircraft/gulfstream-g700/ — window light, continuous cornice and forward galley.
// This smaller salon, fittings, marquetry and both upholstery patterns are original.
const F = jet.floorY, WAL = jet.windows;
const first = -3.10, last = 3.90, capY = 2.96;
const cheek = (y:number,z:number) => executiveJetSkinX(y,z) - .084;
const yOfRoof = (s:number) => capY + (jet.finishedCeilingY - capY) * (1 - s*s);
const wall = (sg:number,y:number,z:number,inset=.084):P3 => [sg*(executiveJetSkinX(y,z)-inset),y-F,z];
const oval = (z:number,rz:number,ry:number,a:number) => [z+Math.cos(a)*rz, WAL.y+Math.sin(a)*ry];

/** Mirror-moulded shell liners. Each window bay is an actual pierced annulus;
 * the cream flare returns to the exterior gasket without duplicating its glazing. */
function cabinLining({soft:b, satin, light}:CabinShop) {
  const lower = WAL.y-.36, upper=capY;
  for(const sg of [-1,1]) {
    const sidePatch=(z0:number,z1:number,h0:number,h1:number,col:number,rows=5)=>
      b.patch(Math.max(2,Math.ceil((z1-z0)*2)),rows,(u,v)=>wall(sg,mix(h0,h1,v),mix(z0,z1,u)),col,[-sg,0,0],(u,v)=>.90+.10*v);
    const door=jet.door;
    if(sg<0){sidePatch(-4.56,door.z-door.width/2-.015,F,upper,C.mould);sidePatch(door.z+door.width/2+.015,first,F,upper,C.ivory);}
    else sidePatch(-4.56,first,F,upper,C.mould);
    sidePatch(first,last,F,lower,C.mould,8);
    WAL.z.forEach((z,j)=>{
      const z0=j===0?first:(WAL.z[j-1]+z)/2, z1=j===WAL.z.length-1?last:(z+WAL.z[j+1])/2;
      const contour=(kind:number,a:number):P3=>{
        const c=Math.cos(a),s=Math.sin(a);
        if(kind===0){const t=1/Math.max(Math.abs(c),Math.abs(s));return wall(sg,WAL.y+(s>0?upper-WAL.y:WAL.y-lower)*s*t,z+(c>0?z1-z:z-z0)*c*t);}
        // The thinnest part stays 22 mm inside the exterior skin. The interior
        // mould opens OUT towards the visitor; its aperture never caps the sky.
        const [rz,ry,offset]=kind===1?[.408,.318,.084]:kind===2?[.380,.294,.092]:kind===3?[.345,.267,.063]:[WAL.width*.487,WAL.height*.482,.022];
        const [zz,yy]=oval(z,rz,ry,a);return wall(sg,yy,zz,offset);
      };
      b.part(`window-${sg<0?'port':'starboard'}-${j}`,()=>{
        // Winding towards the aisle, both in the annular bay and on its flare.
        const rings=Array.from({length:5},(_,k)=>Array.from({length:32},(_,i)=>contour(k,i*TAU/32)));
        for(let k=0;k<4;k++) b.loft([rings[k],rings[k+1]],k===0?C.ivory:k===1?C.chalk:k===2?C.parchment:C.mould,[-sg,0,0],false,false);
      });
      // A slim spliced joint in the mould is visible between windows, not across a pane.
      if(j) b.patch(1,7,(u,v)=>wall(sg,mix(lower+.004,upper-.016,v),z0+.003*(u-.5),.085),C.mould,[-sg,0,0]);
    });
    // The buckled ceiling is three trimmed fabric fields. Stop short of the
    // upper corner of the door: the head lining must not bridge the aperture.
    const roof=(u:number,z:number,drop=0):P3=>[sg*u*cheek(capY,z),yOfRoof(u)-F-drop,z];
    const roofPatch=(a:number,d:number,z0:number,z1:number,drop:number,col:number)=>
      b.patch(6,7,(u,v)=>roof(mix(a,d,u),mix(z0,z1,v),drop),col,[0,-1,0],(u,v)=>1-.09*u);
    roofPatch(0,.51,-4.56,last,.015,C.ivory);
    roofPatch(.51,.555,-4.56,last,.006,C.mould);
    roofPatch(.555,.84,-4.56,last,.001,C.chalk);
    if(sg===1)roofPatch(.84,1,-4.56,last,0,C.chalk);
    else {roofPatch(.84,1,-4.56,door.z-door.width/2-.015,0,C.chalk);roofPatch(.84,1,door.z+door.width/2+.015,last,0,C.chalk);}
    // Shielded linear source, not a freestanding lamp or world-scale glow.
    light.patch(1,9,(u,v)=>roof(.520+.019*u,mix(-4.49,3.82,v),.009),C.pool,[0,-1,0]);
    // Escutcheons sit on the actual arched ceiling mould. Eyeball lamp + air nozzle
    // per seating station; concentric turned lips have a dark recessed throat.
    for(const [j,row] of EXECUTIVE_CLUB_ROWS.entries())for(const vent of [false,true]) {
      const z=row.z+(vent?.105:-.062),u=.82,x=sg*u*cheek(capY,z),cy=yOfRoof(u)-F-.002;
      const dir:P3=[-sg*.47,-.882,0],across:P3=[.882,-sg*.47,0];
      const ring=(r:number,p:number)=>ovalLoop(r,r,16).map(([a,d]):P3=>[x+across[0]*a+dir[0]*p,cy+across[1]*a+dir[1]*p,z+d]);
      satin.part(`reading-head-${sg}-${j}`,()=>satin.loft([ring(.043,.001),ring(.044,.008),ring(.036,.015),ring(.029,.013),ring(.027,.003)],C.silver,dir,false,false));
      if(vent){b.face(ring(.028,.003),C.ink,dir);for(const d of [-.009,.007]) satin.tube([[x-.019,cy+.007,z+d],[x+.019,cy-.013,z+d]],.0023,C.slate,5);}
      else {light.face(ring(.026,.004),C.pool,dir);}
    }
  }
  // The pressure bulkhead has a real bottom, cheeks and curved top. A closed
  // wardrobe terminates the tour without a false passage into the tail cone.
  const aft=3.925, half=cheek(capY,aft);
  const rim:P3[]=[[-cheek(F,aft),0,aft],[cheek(F,aft),0,aft],wall(1,1.65,aft),wall(1,2.15,aft),wall(1,2.58,aft),wall(1,capY,aft)];
  for(let i=1;i<16;i++){const u=1-2*i/16;rim.push([u*half,yOfRoof(u)-F,aft]);}
  rim.push(wall(-1,capY,aft),wall(-1,2.58,aft),wall(-1,2.15,aft),wall(-1,1.65,aft));
  b.face(rim,C.mould,[0,0,-1]);
  // Level cut-pile carpet; slight warp and bounded pile variation (no external map).
  const floorStart=-6.28;
  b.patch(28,72,(u,v)=>{const z=mix(floorStart,aft,v);return [(2*u-1)*Math.max(.2,cheek(F,z)),0,z];},C.wool,[0,1,0],(u,v)=>{
    const z=mix(floorStart,aft,v),x=Math.abs(2*u-1),shade=Math.min(1,EXECUTIVE_CLUB_ROWS.reduce((t,s)=>Math.min(t,Math.abs(s.z-z)*1.7),1));
    return .73+.105*Math.sin(u*43+1.5*Math.cos(v*63))**2+.035*Math.sin(v*153)**2+.12*(1-Math.min(1,x)*(.44+.56*(1-shade)));
  });
  for(const sg of [-1,1]) for(const [off,w] of [[.263,.009],[.282,.004]])
    b.patch(1,1,(u,v)=>[sg*(off+w*u),.0009,mix(-3.29,3.72,v)],C.border,[0,1,0]);
  // The structural floor finishes just inside the shell; bridge the last few
  // cm only in the door, to the shared sill datum (not a plate through closed skin).
  b.patch(1,1,(u,v)=>[mix(jet.door.sill.x,-cheek(F,jet.door.z),u),0,jet.door.z+(v-.5)*.79],C.wool,[0,1,0]);
}

/** Cut hides pulled round a sculpted composite bucket. Both faces matter: the
 * entrance view sees the pockets/backs first; the aft view sees the cushions. */
export function upholsteredSeat({soft:b,satin}:CabinShop,crew=false) {
  const k=crew?.84:1, w=.566*k, d=.676*(crew?.90:1), height=crew?.96:1.09;
  const main=crew?C.slate:C.oatmeal, insert=crew?0x89908d:0xe5d4b9, edging=crew?C.basalt:C.hide, stitch=crew?C.silver:C.thread;
  for(const sg of [-1,1]) trimPlate(satin,sg*.145*k,.027,-.005,.048,.048,d*.90,.015,C.slate);
  const foot=plan(0,.093,.015,w*.72,d*.78,.060);
  b.loft([plan(0,.03,.012,w*.63,d*.70,.046),foot],C.seal,[0,1,0],true,false);
  b.loft([foot,plan(0,.113,.015,w*.75,d*.80,.060),plan(0,.246,.026,w*.81,d*.86,.072),
    plan(0,.331,.023,w*.94,d*.91,.073)],crew?C.basalt:0xa18d77,[0,1,0],false,true,[.77,.94,1,.94]);
  const pan=(y:number,wf:number,df:number)=>ellipseInPlan(0,y,-.018,w*wf,d*df,24,.51);
  b.loft([pan(.276,.92,.89),pan(.332,1.03,.99),pan(.416,1.04,1.01),pan(.444,.96,.97)],edging,[0,1,0]);
  b.loft([pan(.374,.95,.95),pan(.403,1.015,1.018),pan(.470,1,.99),pan(.489,.94,.92),pan(.503,.75,.82)],main,[0,1,0],true,true,[.85,1,1,.99,1]);
  // Two main stitch runs return around the waterfall lip, never floating at knee height.
  for(const sg of [-1,1]) {
    b.tube([[sg*w*.235,.479,-d*.478],[sg*w*.239,.502,-d*.390],[sg*w*.233,.505,-.021],[sg*w*.219,.504,.162]],.0023,edging,5);
    for(let j=0;j<9;j++) {const a=-d*.365+j*.043;
      b.quad([sg*w*.234+.005,.506,a],[sg*w*.234+.0072,.506,a],[sg*w*.234+.0072,.506,a+.017],[sg*w*.234+.005,.506,a+.017],stitch,[0,1,0]);}
  }
  const back=(y:number,wf:number,dep:number,z:number)=>ellipseInPlan(0,y,z,w*wf,dep,24,.53);
  const top=height+.022;
  b.loft([back(.401,.85,.14,.200),back(.515,1.01,.19,.228),back(.744,1.035,.173,.272),
    back(top-.145,.990,.164,.327),back(top-.041,.91,.154,.351),back(top,.76,.130,.350)],main,[0,1,0],true,true,[.85,1,1,.97,.98,.93]);
  // Gently convex inset pads sewn independently of the harder outer shell.
  const pad=(cy:number,cz:number,width:number,h:number,depth:number,tilt:number,colour:number,sew=false)=>{
    const shape=(k:number,v:number)=>ovalLoop(width*k/2,h*k/2,20,.54).map(([x,y]):P3=>[x,cy+y,cz+y*tilt+v]);
    b.loft([shape(.93,.018),shape(1,0),shape(.96,-depth*.59),shape(.81,-depth),shape(.50,-depth*1.17),
      shape(.045,-depth*1.22)],colour,[0,0,-1],true,true,[.78,.92,.98,1,1.015,1.02]);
    if(sew)for(const sign of [-1,1]){
      // Two curving princess seams follow the crown, rather than a graphic
      // on a flat rectangular back. They taper towards the head and lumbar.
      const seam=(t:number,offset=0):P3=>{
        const y=h*(t-.5)*.77,x=sign*width*(.235+.042*Math.sin(Math.PI*t))+offset;
        const k=(Math.abs(x*2/width)**3.70+Math.abs(y*2/h)**3.70)**(1/3.70);
        const v=k>.81?mix(1,.59,(k-.81)/.15):k>.50?mix(1.17,1,(k-.50)/.31):mix(1.22,1.17,k/.50);
        return [x,cy+y,cz+y*tilt-depth*v-.0009];
      };
      b.tube(Array.from({length:8},(_,i)=>seam(i/7)),.0019,edging,5);
      for(let i=0;i<10;i++){const t=i/10;b.quad(seam(t,.0031),seam(t,.0052),seam(t+.048,.0052),seam(t+.048,.0031),stitch,[0,0,-1]);}
    }
  };
  pad(.612,.151,w*.823,.224,.034,.17,insert);
  pad((top+.718)/2,.204,w*.861,top-.681,.036,.18,insert,true);
  // The shoulder welt defines the inset front; a spaced twin needle line tracks it.
  for(const sg of [-1,1]) {
    const path:P3[]=[[sg*w*.376,.537,.133],[sg*w*.424,.703,.168],[sg*w*.419,top-.140,.211],[sg*w*.363,top-.057,.238]];
    b.tube(path,.003,edging,6);
    for(let i=0;i<11;i++) {const t=i/11,yy=mix(.573,top-.083,t),zz=.135+(yy-.55)*.217,xx=sg*w*(.36+.040*Math.sin(t*Math.PI));
      b.quad([xx,yy,zz],[xx+.0028,yy,zz],[xx+.0028,yy+.014,zz+.003],[xx,yy+.014,zz+.003],stitch,[0,0,-1]);}
    // Both captive pegs pass into the padded, separately upholstered head roll.
    satin.tube([[sg*.079*k,top-.02,.339],[sg*.079*k,top+.065,.330]],.010,C.silver,7);
  }
  pad(top+.102,.336,w*.78,.187,.077,.10,insert);
  // Pocket body stands off the rear skin and folds back at the stitched lip.
  const pocket=(y:number,wf:number,z:number)=>ellipseInPlan(0,y,z,w*wf,.042,16,.49);
  b.loft([pocket(.512,.58,.326),pocket(.557,.70,.340),pocket(.735,.68,.355),pocket(.748,.66,.354)],edging,[0,1,0]);
  b.tube([[-w*.314,.741,.366],[0,.735,.379],[w*.314,.741,.366]],.005,stitch,6);
  // Wide arms are bolstered mouldings, NOT sticks. The flight crew have only
  // the outboard arm (which side is selected by the caller's separate fitting).
  if(!crew)for(const sg of [-1,1]) {
    const arm=(y:number,w0:number,d0:number,cz:number)=>plan(sg*(w/2+.021),y,cz,w0,d0,.039);
    b.loft([arm(.352,.053,.36,.047),arm(.425,.085,.48,.010),arm(.644,.090,.56,-.001),arm(.68,.082,.534,-.013)],edging,[0,1,0]);
    b.loft([arm(.658,.090,.546,-.011),arm(.690,.098,.552,-.012),arm(.715,.088,.511,-.009),arm(.721,.070,.455,-.003)],main,[0,1,0]);
    trimPlate(satin,sg*(w/2+.020),.726,-.191,.049,.010,.067,.012,C.champagne);
  }
  // Captive webbing and a metal tongue give scale without a mannequin in the seat.
  b.quad([-w*.455,.466,.169],[-w*.410,.481,.198],[-w*.130,.514,.110],[-w*.164,.514,.083],C.seal,[0,1,0]);
  trimPlate(satin,-w*.149,.516,.096,.042,.010,.054,.006,C.silver);
}

/** Outer rim of a rectangular counter cut, sampled on the same 24 radials
 * as the rolled circular socket so both rings meet without T-junctions. */
function ringsAroundWell(x:number,y:number,z:number,halfWidth:number,halfDepth:number):P3[] {
  return Array.from({length:24},(_,i)=>{const a=i*TAU/24,c=Math.cos(a),s=Math.sin(a),t=1/Math.max(Math.abs(c),Math.abs(s));
    return [x+halfWidth*c*t,y,z+halfDepth*s*t];});
}
function furniture(shop:CabinShop) {
  const {soft:b,satin,light}=shop;
  const mould={soft:new CabinBatch(),satin:new CabinBatch(),light:new CabinBatch()};upholsteredSeat(mould);
  for(const [row,r] of EXECUTIVE_CLUB_ROWS.entries()) for(const sg of [-1,1])
    mount(shop,`club-${row}-${sg<0?'port':'starboard'}`,sg*EXECUTIVE_CLUB_SEAT_X,0,r.z,r.facing===1?Math.PI:0,()=>{
      b.stamp(mould.soft);satin.stamp(mould.satin);
    });
  for(const sg of [-1,1]) {
    const front=-3.07,end=3.74;
    // Front edge follows the wider fuselage at elbow height, then rolls under
    // towards the narrower foot of the ellipsoid. No base sticks through it.
    const inner=1.014,outer=1.136,cx=(inner+outer)/2;
    const ledge=(z:number):P3[]=>[[sg*.809,.064,z],[sg*.850,.126,z],[sg*1.016,.414,z],[sg*1.020,.562,z],
      [sg*1.016,.617,z],[sg*inner,.684,z],[sg*1.022,.692,z],[sg*1.024,.618,z],wall(sg,F+.618,z),wall(sg,F+.08,z)];
    b.loft([ledge(front),ledge(-1.4),ledge(1.65),ledge(end)],C.basalt,[0,0,1]);
    const plank=(a:number,d:number)=>satin.patch(5,Math.max(2,Math.ceil((d-a)*13)),(u,v)=>[sg*mix(inner,outer,u),.696,mix(a,d,v)],
      C.burl,[0,1,0],(u,v)=>grain(u,(mix(a,d,v)-front)*.62));
    satin.patch(1,3,(u,v)=>[sg*(inner-.001+u*.002),.684+u*.012,mix(front,end,v)],C.champagne,[-sg,.2,0]);
    let before=front;
    for(const z of [-2.65,sg<0?-.80:-.265,1.38,2.59,3.28]) {
      plank(before,z-.075);before=z+.075;
      const ring=(w:number,y:number)=>ellipseInPlan(sg*cx,y,z,w,w,24);
      // The crown itself is pierced. These are deep, socketed cupholders, not
      // black disks laid over uninterrupted timber. The deployed desk clears all of them.
      const outside=ringsAroundWell(sg*cx,.696,z,(outer-inner)/2,.075);
      satin.loft([outside,ring(.107,.696)],C.burl,[0,1,0],false,false);
      satin.loft([ring(.107,.696),ring(.105,.702),ring(.091,.706),ring(.082,.698),ring(.076,.640)],C.champagne,[0,1,0],false,false);
      b.face(ring(.076,.640),C.seal,[0,1,0]);
    }
    plank(before,end);
    for(const z of [-2.28,-.08,2.04])for(let i=0;i<4;i++)
      satin.box(sg*(1.017+.016*i),.699,z,.006,.003,.34,C.root);
    // Port counterpart: the other leaf is unmistakably stowed in its slot.
    if(sg<0){b.box(-.978,.572,-.80,.018,.082,.73,C.ink);satin.box(-.965,.585,-.80,.017,.043,.67,C.walnut);
      satin.tube([[-.962,.58,-.868],[-.947,.568,-.851],[-.947,.568,-.746],[-.962,.58,-.729]],.006,C.champagne);}
  }
  // Cantilevered starboard club desk: a framed walnut writing surface, buried
  // knuckle at the sidewall and two triangulated under-brackets, no aisle leg.
  const tx=.722,tz=-.81;
  trimPlate(satin,tx,.68,tz,.684,.048,.862,.092,C.walnut);
  const leaf=(u:number,v:number):P3=>[mix(.413,1.039,u),.706,mix(tz-.369,tz+.369,v)];
  satin.patch(20,24,leaf,C.burl,[0,1,0],(u,v)=>grain(Math.abs(2*u-1),v));
  for(const x of [.432,1.020])satin.box(x,.7072,tz,.003,.0015,.701,C.edge);
  for(const sg of [-1,1]){
    const zz=tz+sg*.244;
    satin.tube([[.994,.385,zz],[.780,.586,zz],[.518,.651,zz]],.013,C.silver);
    satin.box(1.011,.651,zz,.06,.044,.163,C.champagne);
  }
  // A slim closed folio (paper edges, stitched dark cover and a brass clip) gives
  // the desk a use without hiding its timber or putting objects into the aisle.
  mount(shop,'desk-folio',.782,.7041,tz+.025,-.16,()=>{
    trimPlate(b,0,.008,0,.20,.012,.276,.014,C.pool);trimPlate(b,0,.018,0,.208,.011,.283,.014,C.seal);
    satin.box(-.074,.026,-.020,.004,.004,.201,C.champagne);
  });
  // Forward refreshment centre opposite the door. Cabinet faces flank an OPEN
  // coffee niche with its own backsplash, counter, tap and lipped ceramic cup.
  const z0=-4.30,z1=-3.12,mid=(z0+z1)/2;
  const cabinet=(a:number,d:number,lo:number,hi:number)=>{
    const row=(z:number):P3[]=>[[.540,lo,z],[.521,lo+.026,z],[.523,hi-.015,z],[.552,hi,z],
      wall(1,F+hi,z,.096),wall(1,F+lo,z,.096)];
    satin.loft([row(a),row(d)],C.walnut,[0,0,1]);
    satin.patch(20,9,(u,v)=>[.518,mix(lo+.035,hi-.024,v),mix(a+.014,d-.014,u)],C.burl,[-1,0,0],(u,v)=>grain(u,v));
  };
  cabinet(z0,z1,.088,.69);
  b.loft([plan(.704,.015,mid,.264,z1-z0-.12,.035),plan(.726,.105,mid,.353,z1-z0-.05,.045)],C.seal,[0,1,0]);
  trimPlate(satin,.819,.710,mid,.616,.038,z1-z0,.06,C.parchment);
  for(const zz of [-4.03,-3.66,-3.32]) {
    satin.box(.515,.387,zz,.006,.54,.007,C.root);
    satin.tube([[.519,.613,zz+.033],[.495,.604,zz+.036],[.495,.604,zz+.120],[.519,.613,zz+.124]],.005,C.champagne);
  }
  // High cupboard ends curve IN below the shrinking crown, not through it.
  cabinet(z0,z0+.105,.727,1.438);cabinet(z1-.105,z1,.727,1.438);cabinet(z0+.102,z1-.102,1.222,1.438);
  b.patch(6,4,(u,v)=>wall(1,F+.728+v*.495,mix(z0+.10,z1-.10,u),.114),C.basalt,[-1,0,0]);
  light.box(.66,1.211,mid,.022,.011,.77,C.pool);
  // Espresso boiler, side handle, turned spout, open cup and saucer.
  const carafe=(x:number,y:number,z:number,stations:number[][],col:number,target:CabinBatch)=>
    target.loft(stations.map(([h,r])=>ellipseInPlan(x,y+h,z,r*2,r*2,20)),col,[0,1,0]);
  carafe(.855,.731,-4.005,[[0,.076],[.028,.092],[.168,.081],[.211,.064],[.224,.048]],C.silver,satin);
  carafe(.855,.944,-4.005,[[0,.067],[.019,.064],[.032,.028]],C.seal,b);
  b.tube([[.855,.923,-4.057],[.852,.927,-4.120],[.838,.906,-4.150],[.830,.809,-4.145],[.844,.789,-4.070]],.012,C.seal);
  satin.tube([[.844,.936,-3.960],[.835,.950,-3.919],[.825,.982,-3.891]],.013,C.silver);
  carafe(.741,.730,-3.571,[[0,.066],[.007,.077],[.011,.074]],C.chalk,b);
  const cup=(y:number,r:number)=>ellipseInPlan(.741,y,-3.571,r*2,r*2,20);
  b.loft([cup(.742,.033),cup(.756,.036),cup(.815,.044),cup(.819,.042),cup(.815,.0385),cup(.755,.031)],C.chalk,[0,1,0],true,false);
  b.face(cup(.756,.030),C.walnut,[0,1,0]); b.tube([[.744,.807,-3.532],[.741,.811,-3.509],[.740,.796,-3.497],[.741,.772,-3.506],[.742,.771,-3.534]],.0056,C.chalk);
  // Aft wall: bookmatched paired wardrobe and linen drawers. Purposeful storage
  // in front of the tail pressure wall, never a painted gateway.
  for(const sg of [-1,1]) {
    const ring=(z:number,k:number)=>roundedLoop(.690*k,1.33*k,.087,4).map(([x,y]):P3=>[sg*(.365+x),.80+y,z]);
    satin.loft([ring(3.917,.98),ring(3.852,1),ring(3.835,.966)],C.walnut,[0,0,-1]);
    satin.patch(19,14,(u,v)=>[sg*(.062+.60*u),.203+1.182*v,3.833],C.burl,[0,0,-1],(u,v)=>grain(u,v*.75));
    satin.tube([[sg*.117,.828,3.830],[sg*.109,.820,3.805],[sg*.109,.706,3.805],[sg*.117,.700,3.830]],.0065,C.champagne);
  }
}
function grain(u:number,v:number) {
  // Figure at veneer scale. Grain follows the cabinet's cut, not world axes.
  const s=u+.045*Math.sin(v*5+.8*Math.cos(u*4))+.028*Math.sin(v*2.7+u*6);
  return .94+.12*Math.sin(s*44)+.063*Math.sin(s*79+v*2)+.027*Math.cos(s*112);
}
export function fitExecutiveSaloon(shop: CabinShop) {
  mount(shop,'pierced saloon and carpet',0,F,0,0,()=>cabinLining(shop));
  mount(shop,'finished salon',0,F,0,0,()=>furniture(shop));
}
