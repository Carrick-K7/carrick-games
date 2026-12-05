import * as THREE from 'three';
import { millSection, type Section } from './villaArchitecturalStock.js';
import { easedInteriorBlank } from './villaEasedPanel.js';
import { casting, turn } from './villaFurnitureForms.js';
import { chartMillStock, tagMillMaterial } from './villaMillFinish.js';
import { VillaModelBuilder } from './villaModel.js';
import { PLAYER_RADIUS, setVillaColliderNarrowPhase } from './villaWorld.js';
import { blockPrintedBookmark, boundEdition, landingPressMap, shelfBindings, ticketFace, ticketTile, type Binding } from './villaLandingLibraryBindings.js';
import { LANDING_LIBRARY_FLOOR, VILLA_LANDING_SHELVES, type LandingShelf } from './villaLandingLibraryData.js';

type V = [number,number,number];
const TILT = -.128;
/** Each workpiece is charted in the joiner's local axes before it is turned into the room.
 * The ordinary interior finish pass will fit its existing scanned oak to this same material;
 * progressively darkened end grain and the mill's indoor flags never touch the letterpress. */
export function createVillaLandingLibrary(parent: THREE.Object3D) {
  const b=new VillaModelBuilder(parent,'villa-landing-library');
  const oak=tagMillMaterial(new THREE.MeshStandardMaterial({color:0xb48e65,roughness:.71,vertexColors:true}),'oak');
  oak.name='landing-library/oiled-timber';
  const jackets=new THREE.MeshStandardMaterial({map:landingPressMap(),roughness:.88});jackets.name='landing-library/printed-cloth';
  let cut=0;
  const wood=(g:THREE.BufferGeometry, p:V, tint:V=[1,1,1], r:V=[0,0,0]) => {
    chartMillStock(g,'oak',true,81+cut++);
    const colors=new Float32Array(g.getAttribute('position').count*3);
    for(let i=0;i<colors.length;i+=3)colors.set(tint,i);
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));b.geometry(g,oak,p,r);
  };
  const honey:V=[1,.96,.89], fumed:V=[.59,.48,.38], dark:V=[.35,.27,.20], maple:V=[1,1,.97];
  const blank=(x:number,y:number,z:number,w:number,h:number,d:number,col:V=honey,arris=.0024) =>
    wood(arris?easedInteriorBlank(w,h,d,arris):new THREE.BoxGeometry(w,h,d),[x,y,z],col);
  function foot(x:number,z:number,h:number) {
    const section:Section=[[-.027,-.021],[-.021,-.027],[.021,-.027],[.027,-.021],[.027,.021],[.021,.027],[-.021,.027],[-.027,.021]];
    const g=millSection('y',h,section), p=g.getAttribute('position');
    for(let i=0;i<p.count;i++){
      const u=p.getY(i)/h+.5, taper=.71+.29*u;
      p.setXYZ(i,p.getX(i)*taper+Math.sign(x)*.015*(1-u),p.getY(i),p.getZ(i)*taper+Math.sign(z)*.010*(1-u));
    }
    g.computeVertexNormals();wood(g,[x,h/2,z],fumed);
  }
  function casework(s:LandingShelf) {
    const {width:w,depth:d,height:h}=s, side=.030, cap=.036, base=.141, post=.054;
    const sideX=w/2-post/2-.016, inner=w-.034-2*side;
    for(const x of [-sideX,sideX])for(const z of [-d/2+.049,d/2-.049])foot(x,z,base+.032);
    // The lower stretchers are housed between the legs; the shallow apron has an actual underside.
    for(const z of [-d/2+.049,d/2-.049])blank(0,.110,z,2*sideX-.035,.060,.022,fumed,0);
    for(const x of [-sideX,sideX])blank(x,.113,0,.023,.055,d-.106,fumed,0);
    // The short case's lowest shelf already bears on the feet. Only the letter drawer needs a separate floor.
    if(s.id==='landing-shelf-verse')blank(0,base+.018,0,inner+.006,.028,d-.036);
    for(const x of [-w/2+.017+side/2,w/2-.017-side/2])blank(x,(base+h-cap)/2,0,side,h-cap-base,d-.035,honey);
    // Slender, stopped tongues on the backs. Daylight cannot leak through the decorative V on either face.
    const count=s.id==='landing-shelf-verse'?7:6, bw=(inner+.006)/count, a=-bw/2, e=bw/2;
    const seam:Section=[[a+.0015,.009],[e-.0015,.009],[e,.007],[e,.003],[e+.004,.003],[e+.004,-.003],[e,-.003],[e,-.007],
      [e-.0015,-.009],[a+.0015,-.009],[a,-.007],[a,-.0034],[a+.0045,-.0034],[a+.0045,.0034],[a,.0034],[a,.007]];
    const back=-d/2+.033;
    for(let i=0;i<count;i++)wood(millSection('y',h-cap-base-.013,seam),[(i-(count-1)/2)*bw,(base+.015+h-cap)/2,back],maple);
    for(const y of [base+.059,h-.108])blank(0,y,back-.015,inner,.058,.014,fumed);
    // Badges are inset paper tickets on real wooden lips. No screen-facing sprites.
    for(const y of s.decks){
      const first=y===s.decks[0], thickness=first?.031:.029;
      const rear=back+.009+.0006, front=d/2-.017; // shoulder of the lipping, not six mm under its own exposed top
      blank(0,y-thickness/2,(front+rear)/2,inner+.009,thickness,front-rear,honey,0); // the separate front lip carries the visible bevel
      blank(0,y-.020,d/2-.010,inner+.006,.040,.014,honey,.002);
      // Two ends of real transverse shelf pegs remain proud of each cheek.
      for(const sideSign of [-1,1])for(const v of [-.093,.090]){
        // The plug is let into its socket. Model its gently proud head, not a sealed cylinder buried inside the timber.
        const peg=new THREE.ConeGeometry(.006,.0012,8,1,true).rotateZ(-sideSign*Math.PI/2);
        wood(peg,[sideSign*(w/2-.0166),y-.015,v],fumed);
      }
    }
    // A bevel below the cap catches window light. The cap is the full collision envelope, not the stepped sides.
    wood(millSection('x',w,[[-d/2+.004,-cap], [d/2-.010,-cap],[d/2,-.024],[d/2,-.003],[d/2-.003,0],[-d/2+.003,0],[-d/2,-.003],[-d/2,-.027]]),[0,h,0],honey);
    const ticketY=s.decks[2]!-.020;
    blank(s.faceX,ticketY,d/2-.004,.111,.032,.004,fumed,.001);
    b.geometry(ticketFace(.095,.024,ticketTile(s.id==='landing-shelf-verse'?0:1)),jackets,[s.faceX,ticketY,d/2-.0018]);
    if(s.id==='landing-shelf-verse'){
      // A closed, shallow letter drawer. The scooped upper edge is sawn out of the actual front.
      const bottom=base+.032, top=s.decks[0]!-.045, half=(inner-.007)/2;
      const cutout=[[-half,bottom],[half,bottom],[half,top],[.085,top],[.073,top-.003],[.057,top-.019],[.046,top-.026],
        [-.046,top-.026],[-.057,top-.019],[-.073,top-.003],[-.085,top],[-half,top]];
      wood(casting(cutout,.019),[0,0,d/2-.032],fumed);
      // The cavity behind the notch is real; a contrasting lining sits 55 mm behind, not in its plane.
      blank(0,top-.057,d/2-.104,inner-.040,.112,.012,dark);
      blank(0,bottom+.010,-.010,inner-.026,.018,d-.095,fumed);
    }
  }
  function bookEnds(row:Binding[],y:number) {
    const books=row.filter(v=>!v.face && v.stack===undefined);if(!books.length)return;
    for(const hand of [-1,1]){
      const at=hand<0?books[0]!:books[books.length-1]!,x=at.x+hand*(at.t/2+.0006);
      // Planed solid wedge bookend; an upright inner face bears on the last book, its broad foot outside the run.
      const shape=[[0,0],[.067,0],[.067,.013],[.057,.022],[.037,.050],[.025,.095],[.018,.130],[0,.130]].map(([u,h])=>[hand*u!,h!]);
      wood(casting(shape,.127),[x,y,.040+jitter(hand)],fumed);
    }
  }
  const jitter=(hand:number)=>hand*.002;
  function easel(book:Binding,y:number) {
    const base=Math.abs(Math.sin(TILT))*book.t/2, z=book.z;
    const bearing=(h:number)=>z+(h-base)*Math.tan(TILT)-book.t/(2*Math.cos(TILT));
    for(const x of [-book.w*.345,book.w*.345]){
      const high=.69*book.h;
      const cheek:Section=[[z-.148,0],[bearing(0),0],[bearing(high),high],[bearing(high)-.011,high],[z-.145,.023]];
      wood(millSection('x',.014,cheek),[book.x+x,y,0],fumed);
    }
    blank(book.x,y+.011,z-.117,book.w*.72,.021,.018,fumed);
    // Foot of the book itself bears on the shelf, not on an invisible mount.
    blank(book.x,y+.009,z+book.t/2+.006,book.w+.010,.018,.010,honey,.0018);
  }
  function folioBox(x:number,y:number,z:number,w:number,d:number,h:number){
    // A lidded box for household letters, its lifting rim overhangs the field and two skids sit on the deck.
    for(const dx of [-w*.37,w*.37])blank(x+dx,y+.004,z,.033,.008,d-.017,dark,.001);
    blank(x,y+.008+(h-.022)/2,z,w,h-.022,d,fumed);
    blank(x,y+h-.007,z,w+.008,.014,d+.008,honey);
    blank(x,y+h-.028,z+d/2+.002,.066,.013,.006,maple,.001);
  }
  function turnBowl(x:number,y:number,z:number){
    // A single low end-grain catchall with a foot, rolled rim and an empty, hollow inside.
    const g=turn([[0,0],[.040,0],[.045,.003],[.045,.007],[.052,.010],[.077,.021],[.092,.039],[.095,.047],
      [.093,.050],[.088,.050],[.084,.046],[.078,.036],[.063,.024],[.040,.017],[0,.016]],18);
    wood(g,[x,y,z],fumed);
  }
  for(const s of Object.values(VILLA_LANDING_SHELVES)){
    b.at(s.x,LANDING_LIBRARY_FLOOR,s.z,s.yaw,()=>{
      casework(s);const bindings=shelfBindings(s);
      for(const book of bindings){
        const y=s.decks[book.deck]!,g=boundEdition(book);
        if(book.face){easel(book,y);g.rotateX(TILT).translate(book.x,y+Math.abs(Math.sin(TILT))*book.t/2,book.z);}
        else if(book.stack!==undefined)g.rotateX(-Math.PI/2).rotateY(Math.PI/2).translate(book.h/2,0,0)
          .rotateY(book.stack===0?0:.073).translate(book.x,y+book.stack+book.t/2,book.z);
        else g.rotateY(Math.PI/2).translate(book.x,y,book.z);
        b.geometry(g,jackets);
      }
      for(const [i,y] of s.decks.entries())bookEnds(bindings.filter(v=>v.deck===i),y);
      if(s.id==='landing-shelf-verse'){
        folioBox(-.266,s.decks[0]!,-.012,.340,.213,.112);turnBowl(-.305,s.decks[1]!,-.016);
        const top=bindings.find(v=>v.spine===14)!; // a leaf-printed bookmark left across the lower Primer, not signage
        b.geometry(blockPrintedBookmark(),jackets,[top.x-.024,s.decks[top.deck]!+top.stack!+top.t+.00045,top.z+.059],[0,-.13,0]);
      }else{
        // Two real compartments in the bottom bay; unlike a fake grille you can see between and behind them.
        const lo=s.decks[0]!,hi=s.decks[1]!-.029;
        blank(.083,(lo+hi)/2,-.011,.022,hi-lo,s.depth-.100,honey);
        folioBox(.279,lo,-.010,.246,.204,.118);
      }
      b.collide(0,0,0,s.width,s.height,s.depth);
      // A reader at the oblique cabinet can approach its actual front (not the corner of a padded AABB).
      if(s.yaw!==Math.PI){
        const c=Math.cos(s.yaw),n=Math.sin(s.yaw);
        setVillaColliderNarrowPhase(b.colliders[b.colliders.length-1]!,p=>{
          const dx=p.x-s.x,dz=p.z-s.z,u=Math.max(0,Math.abs(c*dx-n*dz)-s.width/2),v=Math.max(0,Math.abs(n*dx+c*dz)-s.depth/2);
          return u*u+v*v<PLAYER_RADIUS*PLAYER_RADIUS;
        });
      }
    });
  }
  const root=b.finish();for(const o of root.children)if(o instanceof THREE.Mesh)o.name=o.material===oak?'landing-library/joinery':'landing-library/editions';
  return {root,colliders:b.colliders};
}
