import * as THREE from 'three';
import { ovalLoop, sectionLoft } from './villaVehicleSections.js';
import { floatHeight, type VillaLeisureState } from './villaLeisure.js';
import { LeisureCraft, turn, type Point } from './villaLeisureCraft.js';

/** Heat-sealed air chambers. Keep the middle cylindrical up to the rounded
 * welded end, rather than scaling an ellipsoid into a pointed hull. */
function chamber(length: number, width: number, height: number) {
  const shoulder = length - width;
  const stations = [[-shoulder*.54,1.01],[0,1.016],[shoulder*.54,1.01]];
  for(let i=0;i<6;i++){
    const a = 1.551*i/5, r=Math.cos(a), z=shoulder + width*Math.sin(a);
    stations.unshift([-z,r]);stations.push([z,r]);
  }
  return sectionLoft(stations.map(([z,r])=>ovalLoop(width*r,height*r,20)
    .map(([x,y]): Point=>[x,y,z])));
}

// Wavelets crest in broken arcs, thinning and fading towards the sides.
function crest(seed:number) {
  const g=new THREE.RingGeometry(.974,1,80), p=g.getAttribute('position');
  for(let i=0;i<p.count;i++){
    const a=turn*(i%81)/80;
    const delta=.009*Math.cos(a*5+seed)+.015*Math.sin(3*a-seed*2)+.004*Math.cos(13*a+seed);
    const thickness=.018*(.57+.43*Math.cos(11*a))*(1+.52*Math.cos(7*a+seed));
    const r=1+delta-(i<81 ? thickness : 0);
    p.setXY(i,r*Math.cos(a),r*Math.sin(a));
  }
  return g;
}

/** A flared silicone well, orange soda, ice and a slice of blood orange.
 * Keep everything in the single raft batch. Cup bottom seats on the shelf. */
function cooler(b: LeisureCraft) {
  const cx=.415, cz=-.53, white=0xfff6d9;
  b.turned([cx,.17,cz],[[0,0],[.081,0],[.089,.009],[.088,.029],[.079,.041],[.062,.041],
    [.057,.035],[.051,.011],[0,.011]],0x12383c,0x265e5e,24);
  b.ring([cx,.211,cz],.071,.0023,0xe4bd7c,undefined,28);
  b.turned([cx,.181,cz],[[0,0],[.041,0],[.044,.004],[.042,.015],[.054,.119],
    [.058,.136],[.057,.144],[.051,.144],[.047,.129],[0,.129]],0xb84824,0xffcc6b,28);
  b.ring([cx,.325,cz],.054,.004,white,undefined,28);
  for(let i=0;i<16;i++){
    const a=i*turn/16, x=Math.cos(a), z=Math.sin(a);
    b.rod([cx+x*.044,.215,cz+z*.044],[cx+x*.055,.301,cz+z*.055],.0017,0xffdc95,.0021,5);
  }
  b.turned([cx,0,cz],[[.052,.318],[.05,.32],[.043,.318],[0,.317]],0xee7822,0xffad37,24);
  for(const [x,z,tilt] of [[-.025,.011,.6],[.006,.025,-.45],[.018,-.017,.9],[-.02,-.02,.32]])
    b.shape(new THREE.BoxGeometry(.022,.016,.023),[cx+x,.318,cz+z],0xa9ccbc,
      [tilt*.43,tilt,.19],0xfffae4);
  const straw=(v:number):Point=>[cx-.061*v,.307+.158*v,cz-.02-.012*v];
  b.rod(straw(0),straw(1),.0052,white,.0052,10);
  for(let i=0;i<6;i++)b.rod(straw(.18+.14*i),straw(.235+.14*i),.0056,0xb04c35,.0056,10);
  b.rod(straw(.996),straw(1.002),.0037,0x652d26,.0037,10);
  // The exposed cut side faces the near end of the float.
  const fruit=(x:number,y:number,z:number):Point=>[cx+.042+x*.91+z*.414,.342+y,cz+.025+z*.91-x*.414];
  b.rod(fruit(0,0,-.005),fruit(0,0,.005),.034,0xf28c29,.034,32);
  b.rod(fruit(0,0,.004),fruit(0,0,.0056),.031,0xffedba,.031,28);
  const arc=(a:number,r:number)=>fruit(Math.cos(a)*r,Math.sin(a)*r,.0061);
  for(let i=0;i<9;i++){
    const a=i*turn/9;
    const v=[arc(a+.32,.002),arc(a+.052,.027),arc(a+.337,.0275),arc(a+.63,.027)];
    const wedge = new THREE.BufferGeometry().setFromPoints(v.map(p=>new THREE.Vector3(...p)));
    wedge.setIndex([0,1,2,0,2,3]);wedge.computeVertexNormals();
    b.shape(wedge,[0,0,0],i%2?0xe96a2a:0xfa9630);
  }
  for (const sign of [-1,1]) {
    b.oval([cx-.035,.338,cz+sign*.016],[.026,.004,.013],0x447939,
      [sign*.47,sign*.59,-.54],0x8eb74b,9);
    b.rod([cx-.01,.316,cz],[cx-.05,.348,cz+sign*.021],.0015,0x91ad47,.0008,5);
  }
}

function handhold(b: LeisureCraft,x:number){
  const dark=0x245e5e;
  for(const z of [-.25,.16]){
    b.oval([x,.189,z],[.056,.011,.049],dark,undefined,0x387f7c);
    b.turned([x,.19,z],[[.031,0],[.032,.012],[.028,.017],[.018,.02]],0x305a54,0xe2cd97,14);
  }
  b.tube([[x,.191,-.25],[x,.228,-.237],[x,.256,-.184],[x,.265,-.125],
    [x,.265,.043],[x,.256,.094],[x,.227,.148],[x,.191,.16]],.014,0xffe6b3,18);
  b.rod([x,.264,-.146],[x,.264,.056],.019,dark,.019,16);
  for (let i=-5; i<=5; i++)
    b.ring([x,.264,-.045+.018*i],.019,.002,i===-5||i===5?0xdcb67b:0x40847b,[0,0,0],12);
}

export function floatModel(host: THREE.Group, stock: THREE.MeshStandardMaterial) {
  const b = new LeisureCraft(host, 'leisure-pool-raft', stock);
  const cream = 0xffefc5, spa = 0x63bdaa, seam = 0x236665;
  for (let i = 0; i < 5; i++) {
    b.shape(chamber(.932, .087, .089), [(i - 2) * .164, .044, 0], seam, undefined, i % 2 ? spa : cream);
  }
  for (const side of [-1, 1]) {
    const x = .44 * side;
    b.shape(chamber(.985, .112, .116), [x, .077, 0], seam, undefined, 0x53b6ad);
    for (const z of [-.81, -.775, .43, .467]) {
      // Follow the oval, including its centre bulge, with the same
      // angular stations as the air chamber. A circular ring disappears
      // beneath the taller crown of the side tube.
      const r=1+.01*(1-Math.abs(z)/.873)/.46;
      b.shape(new THREE.TorusGeometry(.112*r,.0035,5,20).scale(1,.116/.112,1),
        [x,.077,z],cream);
    }
    const offset=side*.078;
    b.tube([[x+offset*.6,.146,-.951],[x+offset,.162,-.85],[x+offset,.165,-.44],
      [x+offset,.166,0],[x+offset,.165,.44],[x+offset,.162,.85],[x+offset*.6,.146,.951]],.0046,0xe6dbb5,22);
    for (const dx of [.082,.246]) b.rod([dx*side,.075,-.893],[dx*side,.075,.786],.006,0x3c8578,.006,7);
    handhold(b,x);
  }
  const bolster = chamber(.413, .146, .133).rotateY(Math.PI / 2);
  b.shape(bolster, [0, .189, .823], 0xe7aa6c, undefined, cream);
  for(const side of [-1,1])for(const u of [.208,.235]){
    const welt=new THREE.TorusGeometry(.147,.0035,5,20).scale(1,.91,1);
    b.shape(welt,[side*u,.189,.823],u>.21?0xd0a056:0x4a968a,[0,Math.PI/2,0]);
  }
  b.shape(chamber(.41, .089, .081).rotateY(Math.PI / 2), [0, .081, -.912], 0x27716f, undefined, spa);
  // Brass inflation valve and two colour bands on the toe roll.
  b.turned([-.337,0,-.907],[[.047,.136],[.051,.153],[.044,.166],[.03,.168],[.027,.176],[0,.176]],0x214c45,0x58998c,20);
  b.ring([-.337,.173,-.907],.027,.004,0xffd48e);
  b.rod([-.337,.17,-.907],[-.337,.19,-.907],.022,0xb37b41,.022,16);
  b.rod([-.353,.191,-.907],[-.321,.191,-.907],.003,0x603a21,.003,6);
  b.tube([[-.337,.18,-.884],[-.358,.182,-.872],[-.384,.159,-.88],[-.375,.141,-.888]],.0036,0x79512e,10);
  for (const x of [-.228,-.197,.197,.228]) {
    const weld=new THREE.TorusGeometry(.09,.004,5,20).scale(1,.91,1);
    b.shape(weld,[x,.081,-.912],cream,[0,Math.PI/2,0]);
  }
  cooler(b);
  const raft = b.finish();

  const wakes = [0, 1].map(seed => {
    const wake = new THREE.Mesh(crest(seed),
      new THREE.MeshBasicMaterial({ color: 0xf8ffeb, transparent: true, depthWrite: false }));
    wake.name = 'leisure-raft-wake';
    wake.rotation.x = -Math.PI / 2;
    host.add(wake);
    return wake;
  });
  return (s: VillaLeisureState) => {
    const r = s.raft, h = floatHeight(s), t = s.clock;
    host.position.set(r.x, h, r.z);
    host.rotation.y = r.yaw;
    raft.rotation.x = Math.sin(t * 1.68) * .011;
    raft.rotation.z = .009 * Math.sin(t * 1.47);
    const speed = Math.min(1, Math.hypot(r.vx, r.vz));
    for (let i = 0; i < 2; i++) {
      const wake = wakes[i], k = (t * .77 + i / 2) % 1;
      wake.visible = speed > .07;
      wake.position.y = .024 - .009 * Math.sin(t * 1.68);
      wake.scale.set(.62 + .096 * k, 1.045 + .079 * k, 1);
      wake.material.opacity = .59 * Math.sin(turn * .5 * k) * speed;
    }
  };
}
