import {expect,it} from 'vitest';
import * as THREE from 'three';
import {pillowCover,coverCord,tuckedFlap} from '../src/villaPillowCasing.js';
import {bearing,deepMattress} from '../src/villaDeepMattress.js';

for(const guest of [false,true])for(const fine of [false,true]){
  it('pins the '+(guest?'guest':'principal')+' pillowcase and closes its cord at '+fine,()=>{
    const width=guest?1.05:1.15;
    const pattern=pillowCover(width,guest,fine),caseCut=pattern.piece;
    const cord=coverCord(pattern,fine),fold=tuckedFlap(pattern,width);
    for(const [k,g] of [['skin',caseCut],['piping',cord],['flap',fold]] as const){
      const p=g.getAttribute('position'),n=g.getAttribute('normal'),index=g.index!;
      const u=new THREE.Vector3(),v=u.clone(),w=u.clone(),a=u.clone(),b=u.clone(),c=u.clone();
      const faults:number[][]=[];
      let smallest=Infinity,inside=0;
      for(let i=0;i<index.count;i+=3){
        const f=index.getX(i),l=index.getX(i+1),m=index.getX(i+2);
        const read=(i:number,x:THREE.Vector3)=>x.fromBufferAttribute(p,i);
        read(f,u);read(l,v);read(m,w);
        const normal=v.sub(u).cross(w.sub(u));
        smallest=Math.min(smallest,normal.length());
        const smooth=a.fromBufferAttribute(n,f).add(b.fromBufferAttribute(n,l)).add(c.fromBufferAttribute(n,m));
        const angle=smooth.normalize().dot(normal.normalize());
        if(!(angle>0))faults.push([f,l,m,+angle.toFixed(4)]);
        if(k==='skin'&&Math.max(f,l,m)<pattern.columns.length*pattern.rows.length&&normal.y<0)inside++;
      }
      if(process.env.DUVET_STUDY)console.log('casing',guest,fine,k,index.count/3,smallest,inside,faults.length,JSON.stringify(faults.slice(0,3)));
      expect.soft(inside).toBe(0);
      expect.soft(smallest).toBeGreaterThan(1e-10);
      expect.soft(faults.length).toBe(0);
    }
    const {columns,rows}=pattern;
    const start=columns.indexOf(.603),widthCols=columns.length-start;
    const xyz=fold.getAttribute('position'),main=caseCut.getAttribute('position');
    let minimum=1,bias=0,lo=1,hi=0;
    for(let j=0;j<rows.length;j++)for(let i=start;i<columns.length;i++){
      const idx=j*widthCols+i-start,k=j*columns.length+i;
      const back=idx+widthCols*rows.length;
      minimum=Math.min(minimum,xyz.getY(idx)-xyz.getY(back));
      bias=Math.max(bias,Math.abs(xyz.getX(back)-main.getX(k)),Math.abs(xyz.getZ(back)-main.getZ(k)));
      lo=Math.min(lo,xyz.getY(back)-main.getY(k));
      hi=Math.max(hi,xyz.getY(back)-main.getY(k));
    }
    expect(bias).toBe(0);
    expect(minimum).toBeGreaterThan(.0008);
    expect(lo).toBeGreaterThan(.00051);expect(hi).toBeLessThan(.00053);
    const cp=cord.getAttribute('position'),rims=fine?15:8;
    const p=new THREE.Vector3(),q=p.clone();
    let seamJoin=0;
    for(let i=0;i<rims;i++){
      p.fromBufferAttribute(cp,i);q.fromBufferAttribute(cp,cp.count-rims+i);
      seamJoin=Math.max(seamJoin,p.distanceTo(q));
    }
    expect(seamJoin).toBeLessThan(1e-8);
    const mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
    const shell=new THREE.Mesh(caseCut,mat);
    const down=new THREE.Raycaster();
    const mattress=deepMattress(guest?2.1:2.55,guest,fine);
    const deck=new THREE.Mesh(mattress,mat);
    const gaps:number[]=[];
    for(const x of [-.165,-.082,.007,.083,.161])for(const z of [1.177,1.264,1.321]){
      down.set(new THREE.Vector3(x,.748,z),new THREE.Vector3(0,1,0));
      const hits=down.intersectObject(shell);
      expect(hits.length).toBeGreaterThanOrEqual(2);
      const surface=down.intersectObject(deck)[0];
      expect(surface).toBeDefined();
      gaps.push(hits[0].point.y-surface.point.y);
      const gap=hits[0].point.y-bearing(x,z,guest?2.1:2.55,guest);
      expect(gap).toBeGreaterThan(.00010);expect(gap).toBeLessThan(.00083);
      expect(hits.at(-1)!.point.y).toBeGreaterThan(.997);
    }
    expect(Math.min(...gaps)).toBeGreaterThan(.00006);
    expect(Math.max(...gaps)).toBeLessThan(.001);
    if(process.env.DUVET_STUDY)console.log('support',guest,fine,Math.min(...gaps),Math.max(...gaps));
    const bed=guest?1.05:1.275;
    for(const side of [1,-1]){
      const dips:number[]=[];
      for(let i=-5;i<=5;i++){
        const x=side*(bed-.168+i*.012),z=1.775-.168-i*.012;
        down.set(new THREE.Vector3(x,1,z),new THREE.Vector3(0,-1,0));
        dips.push(bearing(x,z,2*bed,guest)-down.intersectObject(deck)[0].point.y);
      }
      const depth=Math.max(...dips)-Math.min(...dips);
      if(process.env.DUVET_STUDY)console.log('turn-in',guest,fine,side,depth);
      expect(depth).toBeGreaterThan(.001);
      expect(depth).toBeLessThan(.0068);
    }
    for(const g of [mattress,cord,fold,caseCut])g.dispose();
    mat.dispose();
  });
}
