import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { VillaCloseStock } from './villaCloseStock.js';
import { stock, type Point } from './villaFurnitureForms.js';

const PI=Math.PI, tau=2*PI;
const radial=(angle:number)=>new THREE.Vector3(Math.cos(angle),0,Math.sin(angle));
const vertical=new THREE.Vector3(0,1,0);
type V=THREE.Vector3;
type Station=[...Point,number];
const stalk=(p:V,r:number):Station=>[p.x,p.y,p.z,r];
const coral=new THREE.Color(0xe1aa83);

/** A cut sprig is continuous from its submerged heel to the terminal bud.
 * Work in millimetres on the wheel datum, then scale the entire bundle once.
 * The same knots, swells, blossom azimuths and leaf tips survive reduction. */
export function quince(id:number,size:number,near:boolean) {
  const xyz:number[]=[],rgb:number[]=[],tri:number[]=[];
  const petal=new THREE.Color([0xff9372,0xffe9c6,0xe8796a][id]);
  const blush=new THREE.Color([0xbf382d,0xde8574,0xa83a4e][id]);
  const pale=new THREE.Color(0xffecce);
  const bark=new THREE.Color(0x513227),sun=new THREE.Color(0x89583a);
  const pollen=new THREE.Color(0xffbb45),stem=new THREE.Color(0xffdc8b);
  const green=new THREE.Color(0x3e612b),jade=new THREE.Color(0x92aa52);
  const scale=size*.001;
  function vertex(p:V,c:THREE.Color) {
    xyz.push(p.x*scale,p.y*scale,p.z*scale);
    rgb.push(c.r/coral.r,c.g/coral.g,c.b/coral.b);
  }
  function cane(s:Station[],sides:number,base:THREE.Color,tip=base) {
    const off=xyz.length/3,g=stock(s,sides);
    const p=g.getAttribute('position'),index=g.getIndex()!;
    const v=new THREE.Vector3(),c=new THREE.Color();
    for(let j=0;j<p.count;j++) {
      const t=j<s.length*sides?Math.floor(j/sides)/(s.length-1):+(j>=(s.length+1)*sides+1);
      vertex(v.fromBufferAttribute(p,j),c.copy(base).lerp(tip,t).multiplyScalar(.93+.07*Math.sin(j*tau/sides)));
    }
    for(let j=0;j<index.count;j++)tri.push(off+index.getX(j));
    g.dispose();
  }

  // Both faces share an outline but keep independent normals and dye.
  // The back of the cupped petal stays visible as the sprig turns away.
  function lamina(cols:number,rows:number,sample:(u:number,t:number)=>[V,THREE.Color]){
    const stride=cols+1;
    for(let face=0;face<2;face++){
      const off=xyz.length/3;
      for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const [v,c]=sample(2*i/cols-1,j/rows);
        vertex(v,c.multiplyScalar(face?.75:1));
        if(!j||!i)continue;
        const d=off+j*stride+i,a=d-stride-1;
        if(face)tri.push(a,a+1,d,a,d,d-1);
        else tri.push(a,d,a+1,a,d-1,d);
      }
    }
  }

  function leaf(p:V,angle:number,seed:number,young:boolean) {
    const along=radial(angle),side=vertical.clone().cross(along);
    const length=(young?29:43)+6*Math.cos(seed),width=.229*length;
    const curl=.26+.18*Math.cos(seed*2),tilt=.31*Math.sin(seed*5);
    const blade=(u:number,t:number)=>{
      const saw=near?1+.047*Math.sin(23*t+.7*u):1;
      const vein=near?Math.cos(6*PI*t-3*Math.abs(u)+.3*seed):0;
      const x=length*t,w=width*(.018+Math.sin(t*PI)**.85)*saw;
      return p.clone().addScaledVector(along,x)
        .addScaledVector(side,u*w+.046*x*t*Math.sin(seed))
        .addScaledVector(vertical,x*(.25+curl*(1-t)-.26*t)+(tilt*u+.21*Math.abs(u)+.023*vein*u*u)*w);
    };
    lamina(near?6:2,near?10:3,(u,t)=>{
      const c=green.clone().lerp(jade,.14+.32*+young+.17*t+.17*(1-Math.abs(u)));
      const lateral=near?.5+.5*Math.cos(6*PI*t-3*Math.abs(u)+.3*seed):0;
      c.lerp(jade,.28*lateral**4+.20*(1-Math.abs(u))**8);
      return [blade(u,t),c.multiplyScalar(.58+.48*Math.min(1,4.8*t))];
    });
    if(near)cane([0,.25,.5,.7,.94].map(t=>stalk(blade(0,t),.42-.37*t)),5,green,jade);
  }

  function blossom(p:V,a:number,seed:number,opening:number) {
    const dir=radial(a).multiplyScalar(.89).addScaledVector(vertical,.38+.39*Math.sin(seed)).normalize();
    const base=p.clone().addScaledVector(dir,3.4),s=dir.clone().cross(vertical).normalize(),t=dir.clone().cross(s);
    const ray=(angle:number)=>s.clone().multiplyScalar(Math.cos(angle)).addScaledVector(t,Math.sin(angle));
    const anther=(r:number)=>base.clone().addScaledVector(dir,r);
    if(opening===0){
      cane([stalk(p,1.02),stalk(anther(.8),3.5),stalk(anther(4.55),4.2),stalk(anther(8),1.34)],
        near?11:4,green,petal);
      if(near)for(let i=0;i<4;i++){
        const e=ray(seed+i*PI*.5);
        cane([stalk(anther(.1).addScaledVector(e,3.15),.51),stalk(anther(4.61).addScaledVector(e,4.04),.46),
          stalk(anther(8.3).addScaledVector(e,.84),.31)],4,blush,petal);
      }
      return;
    }
    cane([stalk(p,1.1),stalk(base,3.22),stalk(anther(3.27),2.26)],near?10:4,green,pollen);
    for(let k=0;k<5;k++){
      const turn=seed+.087*Math.sin(k*4.31+seed)+k*tau/5,e=ray(turn),f=dir.clone().cross(e);
      const r=(13.35+1.76*Math.sin(k*2.1+seed))*opening;
      lamina(near?8:2,near?7:3,(u,v)=>{
        const u2=u*u;
        const scallop=.62*Math.cos(u*6+seed+k)*v*v;
        const length=r*(.076+v*(1-.162*v*u2))+.43*scallop;
        const width=r*(.056+.54*Math.sin(v*2.65)**.91+.071*v*v);
        const height=(3.02+(1-opening)*13)*v+4.36*v*v+.94*scallop+
          (1.29*u2+1.04*u)*Math.sin(v*2.3)+.56*Math.sin(k+seed);
        const b=base.clone().addScaledVector(e,length).addScaledVector(f,width*u).addScaledVector(dir,height);
        const c=blush.clone().lerp(petal,.14+.85*v**.66).lerp(pale,(.06+.27*v*v)*(.9+.1*Math.cos(u*9)));
        if(near)c.multiplyScalar(.946+.054*Math.cos(16*u+1.63*v));
        return [b,c];
      });
    }
    if(near)for(let n=0;n<13;n++) {
      const e=ray(seed+n*2.39996),r=2.57+.78*Math.sin(n*17+seed);
      const tip=anther(8.4+1.6*Math.cos(n*4.08)).addScaledVector(e,r);
      cane([stalk(anther(2.7).addScaledVector(e,r*.48),.189),stalk(tip,.18),
        stalk(tip.clone().addScaledVector(dir,.4),.55),stalk(tip.clone().addScaledVector(dir,1.28),.28)],4,stem,pollen);
    }
  }

  // Three sockets on the same weighted kenzan. The stem ends sit on its
  // upper face. The foot rests on the flat bottom of the well.
  const bronze=new THREE.Color(0x374437);
  const centre=(y:number,r:number):Station=>[0,y,0,r];
  cane([centre(15,22.8),centre(15.45,23.7),centre(18.31,23.7),centre(18.8,23.17)],
    near?48:12,bronze,bronze);
  const turn=[.08,1.73,3.54][id];
  const stems=[[-2.31,98,311,.38],[.02,182,236,-.21],[1.85,116,277,.32]];
  for(const [i,[angle,reach,high,bend]]of stems.entries()) {
    const a=angle+turn+.089*id*i,axis=radial(a),side=vertical.clone().cross(axis);
    const height=high+3.65*Math.cos(a+id);
    const point=(x:number,y:number,z:number)=>axis.clone().multiplyScalar(x)
      .addScaledVector(vertical,y).addScaledVector(side,z);
    const nodes=[point(13,18.8,0),point(13,20.3,0),point(12,71,4),point(21,127,3),point(26,151,0)];
    if(near)for(let pin=0;pin<6;pin++){
      const e=radial(a+pin*tau/6).multiplyScalar(4.23).add(nodes[0]);
      cane([stalk(e,.69),stalk(e.clone().addScaledVector(vertical,7),.53),
        stalk(e.clone().addScaledVector(vertical,9),.11)],6,bronze,sun);
    }
    for(let j=1;j<=5;j++) {
      const t=j/5;
      nodes.push(point(26+(reach-26)*t*(1-bend*(1-t)),
        151+(height-151)*t+4*Math.sin(j*3.6+a),9*Math.sin(j*1.84+a)+15*t*bend));
    }
    // Interpolate through every real fork. A short cut straight across
    // an elbow would leave the small branches detached from the stem.
    const spline=new THREE.CatmullRomCurve3(nodes,false,'centripetal');
    const cut:Station[]=[];
    for(let j=0;j<nodes.length;j++){
      const spans=j===4?4:j===3?3:j>=5&&j<=8?2:1;
      const count=near?spans:j===4?2:1;
      for(let k=0;k<count;k++){
        const u=j+k/count;
        const centre=k?spline.getPoint(u/(nodes.length-1)):nodes[j];
        const collar=.26*Math.cos(j*3.2)*(1-k/count)+.26*Math.cos((j+1)*3.2)*k/count;
        cut.push(stalk(centre,3.18-u*.227+collar));
      }
    }
    cane(cut,near?10:5,bark,sun);
    for(let j=5;j<=8;j++){
      const seed=a+j*17.3,spin=a+(j%2?1:-1)*(1.08+.25*Math.cos(seed));
      const node=nodes[j],e=radial(spin),len=23+12*Math.sin(seed*2);
      const fork=node.clone().addScaledVector(e,len*.45).addScaledVector(vertical,3.14);
      const tip=node.clone().addScaledVector(e,len).addScaledVector(vertical,11.47+7*Math.cos(seed));
      cane([stalk(node,1.74),stalk(fork,1.29),stalk(tip,.78)],near?8:4,bark,sun);
      leaf(fork,spin+.65,seed,j>6);
      if(j===6||j===8)leaf(node,spin-2.54,seed+2,j===8);
      blossom(tip,spin-.22,seed,j===5?0:j===7?.78:1);
      if(near){
        const scar=radial(spin+1.45);
        cane([stalk(node,1.34),stalk(node.clone().addScaledVector(scar,2.39),1.68),
          stalk(node.clone().addScaledVector(scar,3.94),.97)],8,bark,sun);
      }
    }
    blossom(nodes[9],a,turn+i,i===1?1:0);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(tri);
  g.computeVertexNormals();
  return g;
}

/** The three cuts share a dyed botanical stock. Their rim and foot remain
 * on the same datum as the pot even when a nearby camera changes profile. */
export function arrangeQuince(root:THREE.Object3D,stock:VillaCloseStock) {
  const parts:THREE.BufferGeometry[][]=[[],[]],sites:THREE.Box3[]=[];
  function add(frame:THREE.Matrix4,size:number,id:number){
    for(const lod of [0,1]){
      const cut=quince(id,size,!!lod).applyMatrix4(frame);
      if(lod){cut.computeBoundingBox();sites.push(cut.boundingBox!.clone());}
      parts[lod].push(cut);
    }
  }
  function finish(){
    const material=new THREE.MeshStandardMaterial({name:'salon/apricot-and-ivory',
      color:coral,roughness:.654,vertexColors:true});
    const [a,b]=parts.map(set=>{
      const g=mergeGeometries(set,false);
      for(const cut of set)cut.dispose();
      set.length=0;
      g.userData.villaRigidBatch=true;
      g.computeBoundingBox();g.computeBoundingSphere();
      return g;
    });
    const blades=new VillaCloseStock(sites,.004);
    const mesh=new THREE.Mesh(a,material);
    mesh.name='salon/cut-quince';
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
    blades.variant(mesh,b);
    stock.include(blades);
  }
  return {add,finish};
}
