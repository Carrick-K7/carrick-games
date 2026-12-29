import * as THREE from 'three';
import { loft,rectRing,turn,stock,sheet,type Profile,type FurnitureKit } from './villaFurnitureForms.js';
import { formedTube } from './villaFittingGeometry.js';

/** A shallow, coved walnut tray made to the width of its three-legged
 * stand. Dimensions are local to the finished top. Two open loops face
 * the short ends. Each item has its own contact ring or full bearing. */
export function treatmentSupplies(k:FurnitureKit,fine=false){
  const {put,m}=k,level=.7,bed=level+.009;
  const edge:Profile=[
    [.194,0],[.200,.0006],[.209,.0024],[.221,.0074],[.228,.0143],
    [.23,.023],[.2298,.025],[.2284,.0266],[.226,.027],
    [.2235,.0264],[.222,.0251],[.220,.0182],[.217,.014],[.211,.0106],
    [.207,.0094],[.203,.009]
  ];
  const contour=fine?edge:edge.filter((_,i)=>[0,2,4,6,8,10,12,15].includes(i));
  put(loft(contour.map(([x,y])=>rectRing(2*x,2*(x-.074),.042-(.23-x)*.72,y,0,0,fine?7:3))),m.walnut,0,level,0);
  for(const s of [-1,1]){
    // Sockets run down into the rim. The handle bores taper back under
    // the grip, leaving a clear opening between it and the timber.
    const x=s*.226;
    for(const sign of [-1,1])put(turn([[.006,.019],[.007,.027],[.0066,.029],[.0052,.030],[0,.030]],fine?20:8),
      m.brass,x,level,sign*.065);
    put(stock([[x,.027,-.065,.0047],[x,.047,-.065,.0048],[x,.052,-.063,.0048],
      [x,.055,-.059,.0045],[x,.056,-.055,.0044],[x,.056,.055,.0044],
      [x,.055,.059,.0045],[x,.052,.063,.0048],[x,.047,.065,.0048],[x,.027,.065,.0047]],fine?14:6),
      m.brass,0,level,0);
    put(stock([[x,.056,-.047,.005],[x,.056,-.045,.0067],[x,.056,.045,.0067],[x,.056,.047,.005]],fine?18:12),
      m.walnut,0,level,0);
  }
  const bx=-.119,bz=-.027,seat=bed+.0042;
  put(turn([[0,0],[.054,0],[.057,.001],[.057,.0033],[.056,.0048],[.054,.0054],[.052,.0042],[0,.0042]],fine?56:24),m.oak,bx,bed,bz);
  const pump:Profile=[[0,.001],[.031,0],[.036,0],[.040,.003],[.042,.007],[.043,.024],[.043,.11],[.041,.123],
    [.037,.132],[.031,.139],[.021,.144],[.018,.147],[.017,.149],[.017,.164],[0,.164]];
  put(turn(fine?pump:pump.filter((_,i)=>[0,2,4,6,8,10,12,13,14].includes(i)),fine?48:24),m.white,bx,seat,bz);
  put(turn([[.0429,.042],[.0435,.0427],[.0435,.088],[.0429,.0886]],fine?48:24),m.sage,bx,seat,bz);
  for(const y of [.046,.084])put(turn([[.0435,0],[.0438,.0005],[.0435,.0013]],fine?48:24),m.brass,bx,seat+y,bz);
  put(turn([[.0165,.156],[.021,.156],[.021,.171],[.019,.173],[.009,.174],[.008,.185],[0,.185]],fine?36:10),
    m.steel,bx,seat,bz);
  put(formedTube([[0,0,0,.008],[0,.006,0,.010],[.001,.010,0,.011],[.005,.013,0,.010],[.01,.013,0,.009],
    [.038,.012,0,.008],[.044,.011,0,.008],[.047,.009,0,.007],[.047,.006,0,.007]],fine?16:6,.002,[0,0,1]),
    m.dark,bx,seat+.181,bz);

  if(fine)sprig(put,m.brass,bx,seat,bz);
  const ox=.026,oz=.012;
  const jar:Profile=[[0,.0004],[.057,0],[.061,.001],[.063,.003],[.064,.006],[.064,.049],
    [.0638,.051],[.0626,.053],[.060,.054],[.058,.053],[.057,.051],[.057,.012],[.054,.009],[0,.009]];
  put(turn(fine?jar:jar.filter((_,i)=>[0,2,4,5,8,10,11,13].includes(i)),fine?56:24),
    m.steel,ox,bed,oz);
  // Both profiles share this exact pressing. Keep it in the common,
  // unswitched linen so the living lamp still selects its own circuit.
  if(!fine)put(cottonRounds(),m.linen,ox,bed,oz);
  const cover:Profile=[[.060,0],[.064,0],[.065,.003],[.065,.012],[.064,.016],[.061,.018],[.047,.018],
    [.046,.0168],[.044,.0172],[.043,.018],[0,.018]];
  put(turn(fine?cover:cover.filter((_,i)=>[0,2,4,5,6,7,9,10].includes(i)),fine?56:24),m.dark,.137,bed,-.063);
  put(turn([[.046,.0168],[.0464,.0179],[.045,.0181],[.044,.0172]],fine?56:24),m.brass,.137,bed,-.063);
  put(spatula(fine),m.oak,.112,bed,.088,0,.16);
}

/** Six compressed rounds in the well. The top one opens away from
 * the lower pile. The stitching, rim relief and pressed rings follow
 * the bend of the cotton, in the non-emitting part of the linen draw. */
export function cottonRounds(){
  const rows:Profile=[[0,.009],[.051,.009]];
  for(let i=0;i<5;i++){
    const y=.009+i*.0086;
    rows.push([.0548,y+.0016],[.0548,y+.007],[.051,y+.0086]);
  }
  rows.push([.0535,.0525],[.055,.0535],[.055,.0577],[.0542,.0588],
    [.051,.0596],[.0498,.0591],[.0488,.0589],[.048,.0592],[.047,.0605],
    [.044,.0612],[.037,.0614],[.029,.0616],[.021,.0617],[.013,.0618],[.006,.0619],[0,.062]);
  const pads=turn(rows,52),p=pads.getAttribute('position'),tint=new Float32Array(3*p.count);
  const uv=pads.getAttribute('uv'),ease=THREE.MathUtils.smoothstep;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i),r=Math.hypot(x,z),a=Math.atan2(z,x);
    const ripple=.0028*Math.sin(x*82+z*69)+.0017*Math.sin(124*z-32*x);
    const crimp=ease(y,.057,.059)*ease(r,.044,.048)*(1-ease(r,.051,.053));
    const seam=crimp*(.6+.4*Math.cos(a*23));
    const peel=.0062*ease(y,.052,.058)*ease(z-.37*x,.008,.056);
    const lift=ease(y,.040,.052)*ripple+peel-.00036*seam;
    p.setY(i,y+lift);
    uv.setXY(i,x*19+.37,y<.0577?y*19+.27:z*19+.62);
    const shade=(.87+.185*ease(y,.053,.061)+.075*Math.cos(489*z+273*x)-.28*seam)*
      (1-.33*(1-ease(y,.05,.055))*(1-ease(r,.051,.0548)));
    tint.set([shade,shade*1.067,shade*1.193],3*i);
  }
  pads.setAttribute('color',new THREE.BufferAttribute(tint,3));
  pads.computeVertexNormals();
  const n=pads.getAttribute('normal'),a=new THREE.Vector3(),b=a.clone();
  for(let i=1;i<p.count-1;i+=53){
    a.fromBufferAttribute(n,i).add(b.fromBufferAttribute(n,i+52)).normalize();
    n.setXYZ(i,a.x,a.y,a.z);n.setXYZ(i+52,a.x,a.y,a.z);
  }
  return pads;
}

/** A bent lip and shallow scoop, with the two bearing lengths down on
 * the tray. The wall thins from six to two millimetres through the bowl. */
export function spatula(fine=true){
  const cuts=[
    [-75.5,3,1.5,4.5],[-75,5.8,.7,5.3],[-73,8.7,0,6],[-69,10.5,0,6],
    [-62,10.7,0,6],[-38,9.3,0,6],[0,7.4,0,6],[17,6.3,1.1,6.5],
    [24,7.3,2.5,7],[31,10.8,2.3,6.2],[39,14.34,.8,3.9],[47,15.42,0,2.6],
    [55,15.22,0,2.5],[61,14.7,.27,2.65],[67,12.67,1.13,3.68],[71,10.25,2.03,4.48],
    [74,6.36,3.92,5.96],[75.5,2.63,5.4,7.24]
  ];
  const steps=fine?cuts.map((_,i)=>i):[0,2,4,6,8,11,13,15,17];
  return sheet(steps,fine?[-1,-.92,-.79,-.47,0,.47,.79,.92,1]:[-1,-.72,0,.72,1],(i,u,under)=>{
    const [x,r,low,high]=cuts[i];
    const depth=THREE.MathUtils.smoothstep(x,18,45)*(1-THREE.MathUtils.smoothstep(x,62,76));
    const bevel=Math.abs(u)**12*(under?.62:-.62);
    return [x*.001,((under?low:high)+(under?4.6:4.17)*u*u*depth+bevel)*.001,r*u*.001];
  });
}

// A foil leaf on the two label faces. Arc positions are laid out on
// the cylinder itself, leaving an even return below both gilt rules.
function sprig(put:FurnitureKit['put'],foil:THREE.Material,bx:number,y:number,bz:number) {
  for(const side of [0,Math.PI])for(let i=-2;i<=2;i++){
    const hinge=i*.498;
    const face=sheet([0,.15,.3,.46,.61,.77,.92,1],[-1,0,1],(t,u)=>{
      const h=.00084+t*(.0224-.0018*Math.abs(i));
      const w=u*Math.min(.21*h,.00015+.00337*Math.sin(Math.PI*t)**.85);
      const line=Math.sin(hinge)*h+Math.cos(hinge)*w;
      const angle=side+.53+line/.04365;
      const radius=.04368+.00013*(1-Math.abs(u));
      return [radius*Math.sin(angle),.0555+Math.cos(hinge)*h-Math.sin(hinge)*w,radius*Math.cos(angle)];
    },true);
    put(face,foil,bx,y,bz);
  }
}
