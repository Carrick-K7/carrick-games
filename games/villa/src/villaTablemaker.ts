import { fourWayPanel } from './villaSuiteVeneer.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { loft, rectRing, turn } from './villaFurnitureForms.js';
import { FINE_CUT, ROOM_CUT } from './villaTableCuts.js';
import { along } from './villaCabinetmaker.js';

export type Timber='walnut'|'oak';
export type Piece=Timber|'satin'|'pad';
export type Setter=(g:THREE.BufferGeometry,wood:Piece)=>void;
type Row=readonly [number,number];
const pi=Math.PI;
const other=(wood:Timber)=>wood==='walnut'?'oak':'walnut';
const depth=.046; // CAD master
const brass:Row[]=[[41.4,-2.8],[41.4,-.24],[41.17,0],[39.83,0],[39.6,-.24],[39.6,-2.8]];

/** Sweep one quarter of the moulding, from mitre to mitre. Each part
 * turns exactly 45 degrees before meeting its neighbour at every depth.
 * The cross-grain coordinate follows the actual length over the profile.
 * The cutter and brass both start at the same shoulder of the trench. */
export function mitredEdge(w:number,d:number,radius:number,profile:readonly Row[],segments:number,phase:number) {
  const p:number[]=[],n:number[]=[],uv:number[]=[],tri:number[]=[];
  const straight=w*.5-radius,depth=d*.5-radius;
  let distance=0;
  const slope=(i:number)=>{
    const a=profile[i],b=profile[i+1];
    return new THREE.Vector2(a[1]-b[1],a[0]-b[0]).normalize();
  };
  for(let j=1;j<profile.length;j++){
    const a=profile[j-1],b=profile[j];
    const l=Math.hypot(b[1]-a[1],b[0]-a[0])*.001;
    const off=p.length/3;
    for(const index of [j-1,j]){
      const [inset,y]=profile[index];
      const r=radius-inset*.001;
      const axis=slope(j-1),adj=index===j?j:j-2;
      if(adj>=0&&adj+1<profile.length&&axis.dot(slope(adj))>.762)axis.add(slope(adj)).normalize();
      for(const sign of [-1,1])for(let k=0;k<=segments;k++){
        const angle=pi*.25*(sign>0?k/segments:k/segments-1);
        const x=sign*straight+r*Math.sin(angle),z=depth+r*Math.cos(angle);
        p.push(x,y*.001,z);
        n.push(axis.x*Math.sin(angle),axis.y,axis.x*Math.cos(angle));
        uv.push(phase+(sign*straight+angle*radius)/1.8,(distance+(index===j?l:0))/.18+phase*.61);
      }
    }
    const width=2*(segments+1);
    for(let i=off;i<off+width-1;i++)tri.push(i,i+width,i+1,i+1,i+width,i+width+1);
    distance+=l;
  }
  const g=new THREE.BufferGeometry();
  for(const [key,values,s]of [['position',p,3],['normal',n,3],['uv',uv,2]] as const)
    g.setAttribute(key,new THREE.Float32BufferAttribute(values,s));
  g.setIndex(tri);
  return g;
}

/** A waxed, edge-joined field with an expansion rebate on all sides. */
function field(put:Setter,w:number,d:number,h:number,wood:Timber,fine:boolean,seed:number,matched:boolean) {
  const r=.066,steps=fine?10:3;
  for(let j=0;j<4;j++){
    const q=j%2;
    const wrap=(rows:readonly Row[])=>mitredEdge(q?d:w,q?w:d,r,rows,steps,seed+j*.37)
      .rotateY(j*pi/2).translate(0,h,0);
    put(wrap(fine?FINE_CUT:ROOM_CUT),wood);
    put(wrap(brass),'satin');
  }
  const panel=loft([
    rectRing(w-.112,d-.112,r-.056,h-depth,0,0,steps*2),
    rectRing(w-.112,d-.112,r-.056,h-.00095,0,0,steps*2),
    rectRing(w-.11336,d-.11336,r-.05668,h,0,0,steps*2),
  ],true,!matched);
  const base=along(panel,w>=d?'x':'z',seed);
  if(!matched){put(base,wood);return;}
  const slice=fourWayPanel(w-.11336,d-.11336,h,r-.05668,steps*2,seed);
  const veneer=slice.toNonIndexed();
  const book=mergeGeometries([base,veneer],false);
  if(!book)throw Error('Incompatible table surfaces');
  slice.dispose();veneer.dispose();base.dispose();
  put(book,wood);
}

/** A radiused rail with an eased end on the two bearing planes. */
function member(l:number,h:number,t:number,r:number,n:number) {
  const v=h/2,b=Math.min(.002,h*.18);
  return loft([[-v,b],[-v+b*.22,b*.35],[-v+b,0],[v-b,0],[v-b*.22,b*.35],[v,b]]
    .map(([y,e])=>rectRing(l-2*e,t-2*e,r-e*.52,y,0,0,n)));
}

function cradles(put:Setter,w:number,d:number,underside:number,floor:number,wood:Timber,fine:boolean,seed:number){
  const n=fine?4:1,side=fine?24:10;
  const yoke=w>1.6;
  const xx=yoke?w*.361:w/2-.103, zz=yoke?d*.337:d/2-.103;
  const cut=yoke?.073:.062;
  const draw=(x:number,y:number,z:number,l:number,h:number,t:number,yaw:number,axisWood=wood)=>{
    const g=along(member(l,h,t,Math.min(t*.19,.007),n),'x',seed+x*.5+y-z*.7);
    put(g.rotateY(yaw).translate(x,y,z),axisWood);
  };
  // A cross-grained round peg has an inset annulus and a domed end.
  const pin=(x:number,y:number,z:number,sign:number,r:number,style:Piece)=>{
    put(turn([[0,-.0035],[r*.87,-.0035],[r,0],[r*.76,.0016],[r*.58,.00157],[r*.35,.0021],[0,.0023]],side)
      .rotateZ(-sign*pi*.5).translate(x,y,z),style);
  };
  for(const sx of [-1,1]){
    const x=sx*xx;
    const head=yoke?.041:.065;
    const shoulder=underside-head;
    for(const sz of [-1,1]){
      const z=sz*zz;
      const footX=x+sx*(yoke?.038:.018),footZ=z*(yoke?1.19:1)+sz*(yoke?0:.018);
      const leg=sz*(yoke?zz*.77:zz);
      const shoe=yoke?.051:.038;
      const step=(cx:number,y:number,cz:number,b:number)=>rectRing(b,b,.17*b,y,cx,cz,n);
      // Wool runner and hard floor have different datums. The same
      // small dark glide remains below the ferrule on either support.
      put(member(shoe*.89,.004,shoe*.89,.006,n).translate(footX,floor+.002,footZ),'pad');
      put(loft([step(footX,floor+.004,footZ,shoe*.85),step(footX,floor+.006,footZ,shoe),
        step(footX,floor+.0165,footZ,shoe),step(footX,floor+.018,footZ,shoe*.96)]),'satin');
      const y=floor+.018;
      const knee=yoke?.19:shoulder*.54;
      const joints=[step(footX,y,footZ,shoe*.96),step(footX,y+.0016,footZ,shoe),
        step(footX-sx*.004,y+.035,footZ-(footZ-z)*.22,shoe+.006),
        step(x,knee,z,cut*.94),step(x,shoulder-.026,leg,cut),
        step(x,shoulder-.003,leg,cut),step(x,shoulder,leg,cut-.003)];
      put(along(loft(joints),'y',seed+sx*.13+sz*.69),wood);
      pin(x+sx*(cut*.5-.00017),shoulder-.016,leg,sx,.0059,'satin');
    }
    // The head is tenoned across both shoulders. The long aprons enter
    // its inner edge. Only the larger trestles receive a lower stretcher.
    draw(x,underside-head/2,0,zz*(yoke?1.78:2)+cut,head,cut,pi*.5);
    if(yoke){
      draw(x,.197,0,zz*2,.077,.063,pi*.5);
      pin(x+sx*.0315,.197,zz*.81,sx,.0064,'satin');
      pin(x+sx*.0315,.197,-zz*.81,sx,.0064,'satin');
      draw(x+sx*.061,.197,0,.022,.091,.031,0);
    }
  }
  for(const sz of [-1,1]){
    const length=xx*2-cut;
    draw(0,underside-.028,sz*zz*(yoke?.77:1),length,.056,.039,0);
    if(!yoke)
      draw(0,underside-.058,sz*zz,length-.006,.004,.033,0,other(wood));
  }
  if(yoke)draw(0,.197,0,xx*2+.198,.047,.052,0,other(wood));
}

function tripod(put:Setter,d:number,underside:number,floor:number,wood:Timber,fine:boolean,seed:number) {
  const n=fine?56:16, h=underside-floor,y=floor;
  const post=turn([[0,y+.072],[.038,y+.072],[.048,y+.082],[.052,y+.105],[.051,y+.168],
    [.047,y+.177],[.038,y+.202],[.029,y+.24],[.024,y+.68*h],[.031,underside-.079],
    [.046,underside-.055],[.051,underside-.049],[.058,underside-.036],
    [.083,underside-.029],[.091,underside-.024],[.091,underside-.006],[.084,underside],[0,underside]],n);
  put(along(post,'y',seed),wood);
  for(const offset of [.096,.161,h-.044]){
    const r=offset===h-.044?.0541:.052;
    put(turn([[r-.0024,-.003],[r+.001,-.0019],[r+.001,.0019],[r-.0024,.003]],n)
      .translate(0,y+offset,0),'satin');
  }
  const radius=d*.418;
  for(let j=0;j<3;j++){
    const a=j*pi*2/3,steps=fine?5:1;
    const cut=(x:number,elevation:number,b:number,l:number)=>
      rectRing(l,b,.009,y+elevation,x,0,steps);
    put(member(.035,.004,.03,.008,steps).translate(radius,y+.002,0).rotateY(a),'pad');
    put(loft([cut(radius,.004,.032,.038),cut(radius,.008,.039,.043),
      cut(radius,.018,.039,.043),cut(radius,.02,.038,.04)]).rotateY(a),'satin');
    const toe=loft([cut(radius,.02,.038,.040),cut(radius-.003,.026,.042,.048),
      cut(radius-.012,.041,.047,.068),cut(radius*.77,.061,.043,.076),
      cut(radius*.50,.088,.036,.072),cut(.071,.113,.035,.065),
      cut(.048,.145,.044,.043),cut(.04,.163,.046,.028)]);
    put(along(toe,'x',seed+j*.47).rotateY(a),wood);
  }
}

export function occasionalTable(put:Setter,w:number,d:number,h:number,floor:number,material:Timber,fine:boolean,seed:number,matched=false) {
  field(put,w,d,h,material,fine,seed,matched);
  if(w<.8)tripod(put,d,h-depth,floor,material,fine,seed);
  else cradles(put,w,d,h-depth,floor,material,fine,seed);
}
