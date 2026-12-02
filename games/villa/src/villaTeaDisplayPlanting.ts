import * as THREE from 'three';
import { board, sheet, stock } from './villaFurnitureForms.js';
import { vessel } from './villaFittingGeometry.js';
import { NatureMesh, add3, collar, mix3, polar, type P3 } from './villaNatureGeometry.js';
import type { TeaGalleryWriter } from './villaTeaDisplay.js';

/** Warm maidenhair stand in the tea-salon sightline. Black stipes branch into
 * sprays bearing fan-shaped pinnules with uneven, scalloped outer margins. */
export function fernStand(w:TeaGalleryWriter) {
  const {b,put}=w;
  // A live-edged tray, two broad end shoes and a keyed stretcher. The warm
  // ceramic bowl sits to the right rather than dead-centre on a square stand.
  for(const s of [-1,1]) {
    put(board(.094,.382,.042,.028,.007),'wood',0x72523e,[s*.287,.0295,0]); // 8.5 mm rug bearing
    for(const z of [-.126,.126])put(stock([[s*.287,.038,z,.022],[s*.270,.174,z*.85,.023],[s*.244,.427,z*.79,.030]],7),'wood',0x805e43);
  }
  put(board(.652,.062,.036,.012,.006),'wood',0x987349,[0,.162,0]);
  put(board(.831,.477,.055,.066,.023),'wood',0x9b7657,[0,.437,0]);
  b.at(.083,.4645,.006,2.31,()=>{ // Turn the longest fronds along the stand, away from the crouched front approach.
    put(vessel([[0,.006],[.124,.006,.076],[.129,0,.082],[.155,0,.096],[.170,.013,.106],[.206,.056,.143],
      [.216,.118,.151],[.207,.156,.145],[.215,.163,.150],[.214,.173,.150],[.194,.174,.136],[.184,.153,.13]],18),'unglazed',0xc2815e);
    put(vessel([[.194,.154,.135],[.122,.166,.093],[0,.168]],16),'unglazed',0x614937);
    const stems=new NatureMesh(),leaves=new NatureMesh();const rgb=new THREE.Color();
    function fan(p:P3,a:number,size:number,hang:number,tone:number) {
      // Wedge-shaped waist, rayed face with two paired outer notches; NOT
      // narrow generic pointed leaves. Each lowest vertex is the stalk socket.
      const side=polar(a+Math.PI/2,size,0),forward=polar(a,size*.81,-hang*size*.37),normalUp=size*.12;
      const pts:[[number,number],...Array<[number,number]>]=[[0,0],[-.53,.43],[-.76,.74],[-.57,.97],[-.33,.89],[-.17,1.02],[.06,.95],[.22,1.03],[.48,.88],[.62,.91],[.78,.70],[.50,.43]];
      const color=tone<.18?0xb7945d:tone<.52?0x839650:tone<.84?0x627e49:0x9aab64;
      const make=(u:number,v:number,h:number,light:number)=>{rgb.setHex(color).multiplyScalar(light);return leaves.point([
        p[0]+side[0]*u+forward[0]*v,p[1]+forward[1]*v+h,p[2]+side[2]*u+forward[2]*v],1,undefined,[rgb.r,rgb.g,rgb.b]);};
      const center=make(0,.57,normalUp,1.12),ring=pts.map(([u,v])=>make(u,v,-u*u*size*.07,.91+v*.12));
      for(let i=0;i<ring.length;i++)leaves.tri(center,ring[(i+1)%ring.length],ring[i]);
    }
    for(let f=0;f<7;f++) {
      const a=f*2.399+.32,reach=.245+.067*(f%4),h=.24+.044*((f+1)%4),origin=polar(a,.036,.162);
      const path=[0,.21,.45,.66,.83,1].map(t=>add3(origin,polar(a+.19*t,reach*t**1.31,h*(Math.sin(t*1.99)+.03*t))));
      stems.stem(path.map((p,i)=>collar(p,.0048-.00068*i)),5,0,a,true);
      for(let j=2;j<path.length;j++)for(const hand of [-1,1]){
        const start=path[j],az=a+hand*(.77+.11*(j%2)),len=.129-.013*(j-2),end=add3(start,polar(az,len,.015-.015*(j-2)));
        stems.stem([collar(start,.0027),collar(mix3(start,end,.52),.0019),collar(end,0)],4,0,0,true);
        for(let q=0;q<2;q++)for(const sign of [-1,1]){
          const socket=mix3(start,end,.34+.54*q),dir=az+sign*.85,petiole=add3(socket,polar(dir,.013,.002));
          stems.stem([collar(socket,.0014),collar(petiole,0)],3,0,0,true);
          fan(petiole,dir,.035+.008*((f+q+j)%3),.5+.16*j,((f*31+j*11+q*7+(sign+1)*3)%37)/37);
        }
      }
    }
    put(stems.geometry(),'unglazed',0x4e4332);put(leaves.geometry(true),'foliage',0xffffff);
  });
  b.collide(0,0,0,.836,.635,.481);
}

/** Pothos attaches to a hanging earthen pot at the end opposite the cups.
 * Two independent shoots drape over the front edge. Individual blades have a
 * basal notch, turned drip tip and a warm variegated flank, not a leaf card. */
export function trailingPothos(w:TeaGalleryWriter) {
  const {put}=w;
  put(vessel([[0,.006],[.066,.006],[.070,0],[.084,0],[.085,.021],[.116,.085],[.121,.136],[.115,.146],
    [.127,.149],[.128,.162],[.113,.169],[.107,.159],[.102,.137]],16),'unglazed',0xa86145);
  put(vessel([[.111,.146],[.081,.153],[0,.154]],14),'unglazed',0x564632);
  for(const hand of [-1,1]) {
    const points:P3[]=[[0,.153,0],[hand*.050,.207,.034],[hand*.110,.191,.095],[hand*.128,.156,.145],
      [hand*.144,.079,.205],[hand*.157,.004,.241],[hand*.151,-.087,.249],[hand*.160,-.164,.254],[hand*.132,-.219+.043*hand,.254]];
    put(stock(points.map((p,i)=>[...p,.0047-i*.00034]),6),'foliage',0x768751);
    for(let j=1;j<points.length;j++) {
      const s=j%2===0?-1:1,p=points[j],base=add3(p,[s*.032,.009,.022]);
      put(stock([[...p,.0033],[...base,.0025]],5),'foliage',0x7d8c51);
      const len=.103+.023*(j%3),wid=.038+.012*(j%2),g=sheet([-1,-.45,0,.43,1],[-1,-.78,-.47,.03,.48,.78,1],(u,v)=>{
        const t=(v+1)/2,belly=.012+Math.sin(t*Math.PI)**.60*(1.47-.83*t),lobe=u*u*Math.exp(-(((t-.14)/.20)**2));
        return [u*wid*belly,.021*Math.sin(Math.PI*t)-len*(.24*t+.48*t*t)-wid*.12*u*u,len*(.74*t-.245*lobe)];
      },true);
      const pos=g.getAttribute('position'),uv=g.getAttribute('uv'),color=new THREE.Color(),rgba:number[]=[];
      for(let i=0;i<pos.count;i++) {
        const u=uv.getX(i),v=uv.getY(i),gold=(j+hand)%3!==1&&u>.48+.33*Math.sin(v*4.4+j);
        color.setHex(gold?0xc1b879:u<.4?0x657e48:0x819453);rgba.push(color.r,color.g,color.b);
      }
      g.setAttribute('color',new THREE.Float32BufferAttribute(rgba,3));put(g,'foliage',0xffffff,base,[j<3?-.48:.12,s*(.64+j*.042),s*.22]);
    }
  }
}
