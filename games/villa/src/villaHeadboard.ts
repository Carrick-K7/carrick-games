import * as THREE from 'three';
import { type Side,bedHalf,crestHeight } from './villaBowerProfile.js';
import { type PieceSink } from './villaBedRail.js';
import { measuredSheet,dress } from './villaUpholsteryFinish.js';
import { type Point,sheet,stock,loft } from './villaFurnitureForms.js';

const sq=(x:number)=>x*x;
const bell=(x:number,s:number)=>Math.exp(-sq(x/s));
const mix=THREE.MathUtils.lerp;
const ease=THREE.MathUtils.smoothstep;
const halves=(positive:number[])=>positive.slice(1).map(x=>-x).reverse().concat(positive);
const dye={master:'#80907e',guest:'#8a8376'};
/** The seven individual channels use one metric bolt. A front tuck
 * near the headboard gives the full pillow room above the mattress.
 * Narrowing each top corner exposes a little of the backing welt. */
export function headChannels(room:Side,fine:boolean,emit:PieceSink){
  const radius=bedHalf(room)-.061,arc=crestHeight(room,.061),width=2*radius/7;
  const cols=halves(fine?[0,.128,.242,.354,.47,.557,.635,.704,.771,.84,.89,.932,.961,.986,1]:
    [0,.254,.47,.696,.84,.961,1]);
  const rows=halves(fine?[0,.082,.175,.260,.34,.425,.48,.52,.59,.665,.74,.82,.887,.935,.964,.98,.99,.998,1]:
    [0,.217,.451,.6,.74,.887,.964,.995,1]);
  const phase=room==='master'?.355:1.787;
  const gather=(u:number)=>bell(u-.92,.067);
  const start=.484;
  for(let id=0;id<7;id++){
    const centre=(id-3)*width,seed=phase+id*14.116;
    const colors:number[]=[];
    const g=sheet(cols,rows,(u,v,back):Point=>{
      const outer=Math.abs(u),rim=Math.abs(v),end=ease(rim,.865,1);
      const x=centre+u*(width/2-.0026-.0082*end**2);
      const max=arc(x),height=max-start;
      const y=start+height*(v+1)/2-.014*v*outer**8;
      const pinch=Math.sin(9*u+seed+3*rim)*Math.sin(14*u-2.3*v+seed);
      const needle=ease(outer,.84,1);
      const crimp=.5+.5*Math.cos(42.3*v+1.23*seed);
      const seam=gather(outer)*(.0036+.0028*crimp);
      const cord=.0028*bell(outer-.971,.021);
      const tuft=.0032*pinch*bell(rim-.895,.091)-.0021*bell(outer-.673+.15*v,.098)*bell(rim-.74,.218);
      const c=1-.345*outer**5-.203*rim**10-.052*crimp*needle+.032*pinch*rim**7;
      colors.push(c,c,c);
      if(back)return [x,y,1.8586];
      const stuffed=.024+.087*ease(y,.720,1.02);
      const swell=stuffed*(.332+.668*(1-outer**2.11)**.66)*(.56+.44*(1-rim**15)**.55);
      const inset=ease(rim,.984,1)*.007;
      return [x,y,1.836-swell+seam-cord+inset+tuft];
    });
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    // Use measured developed metres. Both faces use the same fold
    // count so regular lighting and fine silhouettes coincide at ends.
    const p=g.getAttribute('position'),q=g.getAttribute('uv');
    const a=new THREE.Vector3(),b=a.clone();
    for(let j=0;j<rows.length;j++){
      let line=0;
      for(let i=0;i<cols.length;i++){
        const k=j*cols.length+i;
        if(i)line+=a.fromBufferAttribute(p,k).distanceTo(b.fromBufferAttribute(p,k-1));
        for(const f of [k,k+rows.length*cols.length])q.setXY(f,line/width,(p.getY(f)-start)/1.3);
      }
    }
    // On the curved shoulder neither UV axis stays constant. Unroll
    // the boxing by its travelled perimeter and the actual return
    // depth. Keep the planar dye chart on the front and back panels.
    const panel=measuredSheet(g,width,1.3).toNonIndexed();
    const cut=panel.getAttribute('uv'),verts=panel.getAttribute('position');
    const distance=(i:number,j:number)=>a.fromBufferAttribute(verts,i).distanceTo(b.fromBufferAttribute(verts,j));
    let perimeter=0;
    for(let i=12*(cols.length-1)*(rows.length-1);i<cut.count;i+=6){
      const next=perimeter+distance(i,i+1);
      cut.setXY(i,perimeter,0);cut.setXY(i+1,next,0);cut.setXY(i+2,next,distance(i+1,i+2));
      cut.setXY(i+3,perimeter,0);cut.setXY(i+4,next,cut.getY(i+2));cut.setXY(i+5,perimeter,distance(i,i+5));
      perimeter=next;
    }
    g.dispose();
    emit('cover',dress(panel,'velvet',dye[room]),'channel');
  }
  const trim=room==='master'?'#b2b9a0':'#c1ad91';
  // Eight vertical ribs finish under the head roll. The bed below
  // rests against only the shallow part, leaving the mattress clear.
  for(let i=0;i<8;i++){
    const x=-radius+width*i,end=arc(x);
    const stations:[number,number,number,number][]=[];
    const rows=fine?46:17;
    for(let k=0;k<=rows;k++){
      const t=k/rows,y=mix(start+.008,end-.006,t);
      const v=Math.abs(2*t-1),h=.024+.087*ease(y,.72,1.02);
      stations.push([x,y,1.838-.332*h*(.56+.44*(1-v**15)**.55)+.007*ease(v,.984,1),.00391]);
    }
    emit('cover',seamTape(stations,dye[room]),'welting-tail');
    emit('cover',braid(stations,fine?12:6,trim),'welting');
  }
  const upper:[number,number,number,number][]=[],foot:[number,number,number,number][]=[];
  // Uniform arc stations near the shoulders leave a continuous strip
  // of fabric between the bent cap and the radiused upper ends.
  const w=fine?136:66;
  for(let j=0;j<=w;j++){
    const x=radius*Math.sin((j/w-.5)*Math.PI);
    upper.push([x,arc(x)+.00015,1.829,.00336]);
    foot.push([x,start,1.834,.00336]);
  }
  // Upholster the support before setting the seven pads. The radius at
  // each corner leaves a reveal above the cording. This one continuous
  // 1.4 mm facing prevents the walnut panel flashing through that joint.
  const backing=loft(upper.map(([x,y])=>[
    [x,start,1.8586],[x,y+.001,1.8586],[x,y+.001,1.86],[x,start,1.86],
  ]));
  const map=backing.getAttribute('uv');
  for(const [j,[x,y]] of upper.entries()){
    const h=y+.001-start;
    const strip=[0,h,h+.0014,2*h+.0014];
    for(let k=0;k<4;k++)map.setXY(4*j+k,x,strip[k]);
  }
  const lining=backing.toNonIndexed();
  backing.dispose();
  lining.computeVertexNormals();
  emit('cover',dress(lining,'velvet',room==='master'?'#536650':'#675e51'),'lining');
  for(const path of [upper,foot])emit('cover',seamTape(path,dye[room]),'binding-tail');
  emit('cover',braid(upper,fine?12:6,trim),'upper-binding');
  emit('cover',braid(foot,fine?12:6,trim),'lower-binding');
}

/** Unwrap once around the cord, with no interpolated seam. The two
 * end caps retain their original planar coordinates in metres. */
export function braid(stations:[number,number,number,number][],sides:number,color:string){
  const cut=stock(stations,sides),g=cut.toNonIndexed();
  const index=cut.index!,uv=g.getAttribute('uv'),run=[0];
  const a=new THREE.Vector3(),b=a.clone();
  for(let i=1;i<stations.length;i++){
    const step=a.fromArray(stations[i]).distanceTo(b.fromArray(stations[i-1]));
    run.push(run[i-1]+step);
  }
  for(let i=0;i<(stations.length-1)*sides*6;i++){
    const k=index.getX(i),j=Math.floor(k/sides),pt=k%sides;
    const wrap=pt===0&&Math.floor(i/6)%sides===sides-1;
    uv.setXY(i,run[j],(wrap?1:pt/sides)*2*Math.PI*stations[j][3]);
  }
  cut.dispose();
  return dress(g,'velvet',color);
}

/** A turned piping is sewn through the cover to the back board.
 * Form a flat folded tail inside the bead. Sweep its width in the
 * plane of the headboard so every cut terminates at the same rebate. */
export function seamTape(stations:[number,number,number,number][],color:string){
  let run=0;
  const lengths:number[]=[];
  const rings=stations.map(([x,y,z,r],j)=>{
    const p=stations[Math.max(0,j-1)],q=stations[Math.min(stations.length-1,j+1)];
    if(j)run+=Math.hypot(x-p[0],y-p[1],z-p[2]);
    lengths.push(run);
    const scale=.33*r/Math.hypot(q[0]-p[0],q[1]-p[1]);
    const nx=scale*(q[1]-p[1]),ny=scale*(p[0]-q[0]);
    return [[x+nx,y+ny,z+.0008],[x-nx,y-ny,z+.0008],
      [x-nx,y-ny,1.86032],[x+nx,y+ny,1.86032]] as Point[];
  });
  const raw=loft(rings),map=raw.getAttribute('uv');
  for(let i=0;i<rings.length;i++){
    const w=stations[i][3]*.66,l=rings[i][2][2]-rings[i][0][2];
    for(const [j,t] of [0,w,w+l,2*w+l].entries())map.setXY(4*i+j,lengths[i],t);
  }
  return dress(raw,'velvet',color);
}
