import * as THREE from 'three';
import { TEA_COLLECTION, type TeaLeaf } from './villaTeaCollection.js';

/** One small indexed buffer, one draw. Each caddy has an authored dry-leaf
 * form, a different deterministic scatter, and its own tip/body pigmentation.
 * Selecting a new dose changes a range; it never allocates graphics resources. */
export function makeTeaDose() {
  const positions: number[]=[], colours: number[]=[], indices: number[]=[];
  const ranges=new Map<string,[number,number]>(), rgb=new THREE.Color();
  const make=(t:TeaLeaf,item:number)=>{
    let seed=(item+37)*2654435761;
    const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const point=(x:number,y:number,z:number,brightness:number)=>{
      const index=positions.length/3; positions.push(x,y,z);
      colours.push(rgb.r*brightness,rgb.g*brightness,rgb.b*brightness);return index;
    };
    rgb.setHex(t.dryColour);
    const shape=t.form, pieces=shape==='brick'?8:shape==='pearl'?18:shape==='flake'?13:24;
    for(let j=0;j<pieces;j++) {
      const a=rand()*Math.PI*2,spread=Math.sqrt(rand()),x=Math.cos(a)*spread*.066,z=Math.sin(a)*spread*.030;
      const y=.004+.006*(1-spread)+.002*rand(),yaw=rand()*Math.PI*2,c=Math.cos(yaw),s=Math.sin(yaw), light=.72+rand()*.46;
      const vertex=(lx:number,ly:number,lz:number,bright=1)=>point(x+c*lx+s*lz,y+ly,z-s*lx+c*lz,light*bright);
      if(shape==='brick'||shape==='pearl') {
        // Rolled Tieguanyin is a pleated knot, whereas a pry from a brick has
        // broken laminar edges and a wider, flat section with exposed flecks.
        const brick=shape==='brick',r=(brick?.014:.0055)*(.7+rand()*.54),h=brick?.0058:.0065;
        const center=vertex(-r*.12,h*1.1,0,1.34),n=brick?6:7;
        const rim:number[]=[],base:number[]=[];
        for(let i=0;i<n;i++){const p=Math.PI*2*i/n,ri=r*(.65+rand()*.47);const dx=Math.cos(p)*ri,dz=Math.sin(p)*ri*(brick?.7:.86);
          rim.push(vertex(dx,h*(.48+.44*rand()),dz,i%2?.86:1.26));base.push(vertex(dx*.87,-.001,dz*.90,.65));}
        for(let i=0;i<n;i++){const k=(i+1)%n;indices.push(center,rim[k],rim[i],rim[i],rim[k],base[k],rim[i],base[k],base[i]);}
        continue;
      }
      const strip=(angle:number,length:number,width:number,twist:number,shift=0)=>{
        const cx=Math.cos(angle),sx=Math.sin(angle),start=positions.length/3;
        for(let i=0;i<=5;i++) {
          const u=i/5, bend=shape==='curl'?Math.PI*1.48*u:twist*Math.sin(Math.PI*u);
          const bx=shape==='curl'?length*.23*Math.sin(bend):(u-.5)*length, bz=shape==='curl'?length*.19*Math.cos(bend):length*.10*Math.sin(u*3+angle);
          const half=width*(.075+.925*Math.sin(Math.PI*u)**.80),heave=Math.sin(Math.PI*u)*.002+shift;
          for(const k of [-1,0,1]){const tx=bx+half*k*Math.sin(bend),tz=bz+half*k*Math.cos(bend);
            vertex(tx*cx-tz*sx,heave+(1-Math.abs(k))*width*.32+half*k*Math.sin(twist*3*u)*.48,tz*cx+tx*sx,k===0?1.28:.87+u*.14);}
          if(i){const p=start+(i-1)*3;indices.push(p,p+1,p+4,p,p+4,p+3,p+1,p+2,p+5,p+1,p+5,p+4);}
        }
      };
      const len=(.026+.017*rand())*(shape==='sprig'||shape==='twist'?1.16:1),w=shape==='flake'?.009:shape==='blade'?.0045:shape==='sprig'?.004:shape==='bud'?.0024:.002;
      strip(0,len,w,shape==='twist'?1.5:shape==='flake'?.76:.27);
      if(shape==='sprig')strip(.69,len*.64,w*.7,.23,.002);
    }
  };
  TEA_COLLECTION.forEach((tea,i)=>{const start=indices.length;make(tea,i);ranges.set(tea.id,[start,indices.length-start]);});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();g.setDrawRange(0,0);
  const mat=new THREE.MeshStandardMaterial({name:'tea-room/dry-leaf',vertexColors:true,side:THREE.DoubleSide,roughness:.92});
  const mesh=new THREE.Mesh(g,mat);mesh.name='tea-room/leaf-dose';mesh.visible=false;mesh.receiveShadow=true;
  let selected:string|null=null;
  return {mesh, select(id:string|null){if(selected===id)return;selected=id;const [start,count]=ranges.get(id??'')??[0,0];g.setDrawRange(start,count);}};
}
