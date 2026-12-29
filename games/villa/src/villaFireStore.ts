import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HOUSE_PRINT, inkUV } from './villaDomesticArt.js';

// The slot inside the two existing footprints is 410 mm wide. The iron
// is inset behind the tea counter, well clear of its face and the hearth.
const centre = 1.642;
const course = .114;
const bed = .062;
const tau = Math.PI * 2;
const sides = 64, stations = 32;
const splits = [
  // x, row, front, length, horizontal radius, vertical radius, pith angle
  [-.081, 0, .398, .455, .076, .081,  .18],
  [ .079, 0, .365, .412, .074, .079, 1.76],
  [-.076, 1, .352, .388, .072, .071, -.63],
  [ .081, 1, .379, .427, .073, .087, 2.51],
  [ .004, 2, .349, .392, .119, .092, 3.19],
] as const;
export const storedCount = splits.length;

export function storeCuts(id:number) {
  const left = 2048*(id%2), top = 1360*Math.floor(id/2);
  return [[left,top,1360,1360], [left+1360,top,688,680], [left+1360,top+680,688,680]];
}

/** The long cut planes provide the real horizontal bearings. The intervening
 * bark, checks and freshly severed fibres follow the same outline at each end. */
export function seasonedSplit(id:number) {
  const [offset,row,front,length,w,h,twist] = splits[id];
  const ox = centre+offset, oy = bed+(row+.5)*course;
  const pos:number[]=[], rgb:number[]=[], grain:number[]=[], uv:number[]=[], ao:number[]=[], idx:number[]=[];
  const cards=storeCuts(id);
  function add(x:number,y:number,z:number,part:number,u:number,v:number) {
    const index=pos.length/3;
    const [cx,cy,cw,ch]=cards[part];
    ao.push((cx+24+(cw-48)*u)/4096,(cy+24+(ch-48)*v)/4096);
    pos.push(ox+x,oy+y,z);
    const tone = .90+.092*Math.cos(1.35*id)+.042*Math.sin(42*x+8*z+2*id);
    if(part===0) {
      // Let the two pale cleft faces continue straight down the bolt.
      const light = Math.abs(y)>.05695 ? .82 : .128+.08*Math.sin(tau*v*9+id+u*.9);
      grain.push(z/.35+.33*id,16+v*2+.12*id);
      uv.push(...inkUV(HOUSE_PRINT.figBark,v,u));
      rgb.push(tone,.55+light,.62+.05*id);
    } else {
      const angle=twist+.033*part;
      const c=Math.cos(angle),s=Math.sin(angle);
      // Shift the pith off the axis of the cut. Preserve the blade's angle on
      // both ends, without moving the join between growth rings and bark.
      const a=[.445,.617,.368,.504,.583][id]+(x*c+y*s)/(.275+id*.018);
      const b=[.572,.415,.531,.628,.479][id]+(y*c-x*s)/(.275+id*.018);
      grain.push(a,20+b);
      uv.push(...inkUV(HOUSE_PRINT.endGrain,a,b));
      rgb.push(tone*1.22,1.13+.075*Math.sin(id),.945);
    }
    return index;
  }
  for(let j=0;j<=stations;j++) {
    const t=j/stations;
    for(let i=0;i<=sides;i++) {
      const a=(i%sides)*tau/sides;
      const key=twist+.71+.03*Math.sin(9*t);
      const check=Math.max(0,1-Math.abs(Math.sin((a-key)/2))*10);
      const dust = Math.sin(21*a+2.2*t+twist)+.63*Math.sin(13*a-7*t+id);
      const r=1+.05*Math.sin(3*a+twist)+.032*Math.sin(7*a+twist+1.1*t)+.018*dust
        -.156*check*(.74+.26*Math.cos(10*t))-.055*Number(j===0||j===stations);
      const dx=w*Math.cos(a),dy=h*Math.sin(a);
      const cx=.002*Math.cos(4*t+id),cy=.002*Math.sin(2*t+twist);
      // Intersect a ray with the three split planes. Clamping x and y
      // independently folds the bark at a raised knot on a flat face.
      const span=Math.min(r,(w*.979-cx*Math.sign(dx))/Math.max(1e-8,Math.abs(dx)),
        ((dy>0&&id===4?.091:.057)-cy*Math.sign(dy))/Math.max(1e-8,Math.abs(dy)));
      const x=cx+dx*span,y=cy+dy*span;
      // Rounded arrises fall just inside the two split faces.
      const bevel=j===0||j===stations?.965:1;
      const z=front+(t-1)*length+(j===0||j===stations?.0025*dust:0);
      const k=add(x,bevel*y,z,0,t,i/sides);
      if(i&&j)idx.push(k-sides-2,k-sides-1,k,k-sides-2,k,k-1);
    }
  }
  for(const end of [0,1]){
    const at=end*stations*(sides+1);
    const mid=add(0,0,front+(end-1)*length,end+1,.5,.5);
    for(let i=0;i<sides;i++){
      const t=(at+i)*3;
      const x=pos[t]-ox,y=pos[t+1]-oy;
      const k=add(x,y,pos[t+2],end+1,.5+.478*x/w,.5+.478*y/h);
      const next=mid+1+(i+1)%sides;
      if(end)idx.push(mid,k,next);else idx.push(mid,next,k);
    }
  }
  const g=new THREE.BufferGeometry();
  for(const [key,values,n] of [['position',pos,3],['color',rgb,3],['uv',uv,2],['uv1',grain,2],['uv2',ao,2]] as const)
    g.setAttribute(key,new THREE.Float32BufferAttribute(values,n));
  g.setIndex(idx);
  g.computeVertexNormals();
  const normal=g.getAttribute('normal'),v=new THREE.Vector3(),b=v.clone();
  for(let j=0;j<=stations;j++){
    const a=j*(sides+1),last=a+sides;
    v.fromBufferAttribute(normal,a).add(b.fromBufferAttribute(normal,last)).normalize();
    for(const k of [a,last])normal.setXYZ(k,v.x,v.y,v.z);
  }
  const nonIndexed=g.toNonIndexed();
  g.dispose();
  return nonIndexed;
}

/** Folded straps, with four returns carrying the stack. The little caps
 * lie outside the iron. All parts share the grate's metal finish. */
export function logBasket() {
  const parts:THREE.BufferGeometry[]=[];
  function mount(g:THREE.BufferGeometry,brass=false) {
    const raw=g.index?g.toNonIndexed():g;
    const clean=toCreasedNormals(raw,.83);
    clean.deleteAttribute('uv');
    if(clean!==raw)raw.dispose();
    if(raw!==g)g.dispose();
    const n=clean.getAttribute('normal'),color:number[]=[];
    for(let i=0;i<n.count;i++){
      const f=.65+.23*Math.abs(n.getY(i))+.16*Math.abs(n.getX(i));
      if(brass)color.push(.55*f,.254*f,.068*f);
      else color.push(.072*f,.059*f,.051*f);
    }
    clean.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
    parts.push(clean);
  }
  function strap(outline:number[][],width:number) {
    const shape=new THREE.Shape(outline.map(([x,y])=>new THREE.Vector2(x,y)));
    const g=new THREE.ExtrudeGeometry(shape,{depth:width-2,steps:1,bevelSegments:3,
      bevelSize:1,bevelThickness:1,bevelOffset:-1});
    return g.translate(0,0,1-width/2);
  }
  const y=bed*1000;
  const strapSection=[[-185,447],[-185,69],[-181,57],[-173,53],[173,53],[181,57],[185,69],
    [185,447],[176,447],[176,72],[173,65],[168,y],[-168,y],[-173,65],[-176,72],[-176,447]];
  for(const z of [23,301]) {
    mount(strap(strapSection,32).translate(0,0,z));
    for(const d of [-1,1]){
      mount(strap([[-17,0],[17,0],[17,6],[10,12],[10,50],[13,53],[-13,53],[-10,50],[-10,12],[-17,6]],30).translate(d*147,0,z));
      const rivet=new THREE.CylinderGeometry(7,7.6,3.5,24);
      mount(rivet.rotateZ(-d*Math.PI/2).translate(d*186.75,429,z),true);
    }
  }
  for(const d of [-1,1]) {
    mount(strap([[-2,422],[326,422],[331,427],[331,444],[327,451],[-3,451],[-7,444],[-7,427]],8)
      .rotateY(-Math.PI/2).translate(d*172,0,0));
    // Smooth bronze rolled handle between the two standing straps.
    mount(new THREE.CylinderGeometry(6.5,6.5,246,24).rotateX(Math.PI/2).translate(d*180.5,439,162),true);
  }
  const g=mergeGeometries(parts,false);
  for(const part of parts)part.dispose();
  return g.scale(.001,.001,.001).translate(centre,0,0);
}
