import * as THREE from 'three';
import { villaTerrainHeight } from './villaEstateLayout.js';
import { sectionLoft } from './villaVehicleSections.js';
import { LeisureCraft, turn, type Point } from './villaLeisureCraft.js';
import { leisureSpots } from './villaLeisure.js';

// The broad meadow has a soft grade. Drape the cloth and its tassels over
// the same ground as the player's feet, before fitting the basket and cup.
const spot = leisureSpots.find(s => s.kind === 'meadow')!;
export const clothY = (x: number, z: number) =>
  villaTerrainHeight(spot.x + x, spot.z + z) - spot.y + .009 +
  .003 * Math.sin(x * 29 + z * 5) + .002 * Math.sin(x * 15 - z * 21);

function gingham() {
  const width = 128, pixels = new Uint8Array(width * width * 4);
  for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) {
    const i = 4 * (y * width + x);
    const weave = (x + y) % 2 ? 1.035 : .946;
    const stripe = (v: number) => v < 59 ? .97 : v > 65 && v < 72 ? .52 : v > 76 && v < 79 ? .43 : 0;
    const amount = .5 * (stripe(x) + stripe(y));
    pixels[i] = Math.min(255, (249 - 81 * amount) * weave);
    pixels[i + 1] = (230 - 161 * amount) * weave;
    pixels[i + 2] = (194 - 133 * amount) * weave;
    pixels[i + 3] = 255;
  }
  const map = new THREE.DataTexture(pixels, width, width, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 5);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipMapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function basket(b: LeisureCraft) {
  const x = -.408, z = -1.317, y = clothY(x, z);
  const straw = 0xb77842, rim = 0xe4a756;
  const path = (a: number, rise: number, scale = 1): Point =>
    [x + Math.sin(a) * .27 * scale, y + rise, z + Math.cos(a) * .176 * scale];
  const bowl = new THREE.LatheGeometry([[0, 0], [.88, 0], [1, .229], [.935, .233], [.808, .026], [0, .026]]
    .map(v => new THREE.Vector2(...v)), 32).scale(.27, 1, .176);
  b.shape(bowl, [x, y, z], 0x6d4126, undefined, straw);
  for (let i = 0; i < 32; i++) {
    const a = i * turn / 32;
    b.rod(path(a, .014, .89), path(a, .233, 1.008), .0065, i % 2 ? rim : straw, .007, 5);
  }
  for (let j = 0; j < 10; j++) {
    const count = 64;
    const points = Array.from({ length: count + 1 }, (_, i) => path(turn * i / count, .018 + .024 * j,
      .889 + .014 * j + .021 * Math.cos(Math.PI * (i * .5 + j))));
    b.tube(points, j === 9 ? .012 : .008, j % 2 ? 0xd7954d : 0xbe7e3d, count);
  }
  for (const side of [-1, 1]) {
    const h = side * .021;
    const handle = Array.from({ length: 17 }, (_, i): Point =>
      [x + .269 * Math.cos(i * Math.PI / 16), y + .209 + .301 * Math.sin(i * Math.PI / 16), z + h]);
    b.tube(handle, .014, rim, 20);
    b.rod(handle[0], handle[1], .018, 0x834524);
    b.rod(handle[15], handle[16], .018, 0x834524);
  }
  // A folded cotton lining turns over the inner rim, with a stitched red welt.
  const edge = (r: number, level: number, folds: number) => Array.from({length:64}, (_,i) => {
    const a = i*turn/64;
    return path(a, level+folds*Math.sin(.34-9*a),r+.016*Math.cos(9*a));
  });
  b.shape(sectionLoft([edge(.979,.208,.005),edge(.986,.244,.006),edge(.95,.248,.006),
    edge(.889,.223,.005),edge(.806,.104,.009),edge(.756,.039,.006)],false,true,[0,1,0]),
    [0,0,0],0xa15640,undefined,0xffecd0);
  // Folded fabric cushions the contents against the narrow base.
  b.oval([x-.105,y+.101,z+.023],[.111,.071,.096],0xa55640,undefined,0xedc39b,12);
  b.oval([x+.082,y+.122,z-.066],[.132,.086,.077],0x874131,undefined,0xe79169,14);
  b.oval([x,y+.072,z+.038],[.143,.045,.102],0xa76953,undefined,0xf2cb9c,10);
  const welt=edge(.942,.248,.006);
  b.tube([...welt,welt[0]],.003,0x9e4830,64);
  for (const side of [-1,1]) {
    const px=x+side*.263;
    b.oval([px,y+.233,z],[.022,.062,.044],0x72462b,[0,0,side*.097],0x995637,10);
    b.rod([px,y+.223,z],[px+side*.026,y+.223,z],.012,0xeac480,.009,10);
  }
  const handle=(u:number):Point=>[x+u,y+.209+.301*Math.sqrt(1-(u/.269)**2),z];
  b.tube([-.099,-.066,0,.066,.099].map(handle),.037,0x824323,12);
  for(const u of [-.099,-.084,.084,.099])
    b.ring(handle(u),.036,.004,0xdb9852,[0,Math.PI/2,0],12);
  // A baked loaf, an apple and a cluster of grapes under the carry handle.
  const loaf = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(.6,.12,.665));
  loaf.setPosition(x+.047,y+.19,z+.062);
  b.shape(new THREE.SphereGeometry(1,20,12).scale(.17,.104,.083).applyMatrix4(loaf),
    [0,0,0],0x824321,undefined,0xfabc66);
  for(let i=-2;i<=2;i++){
    const u=i*.044, h=Math.sqrt(1-(u/.17)**2);
    const cut=[-.67,-.36,0,.36,.67].map(a=>
      new THREE.Vector3(u+.018*a,.103*h*Math.cos(a),.083*h*Math.sin(a)).applyMatrix4(loaf).toArray());
    b.tube(cut,.0055,0xffdd90,6);
  }
  b.turned([x-.119,y+.217,z+.05],[[0,-.044],[.033,-.05],[.049,-.032],[.061,.011],
    [.058,.038],[.042,.059],[.021,.063],[0,.048]],0x8b3024,0xe4642a,16);
  b.rod([x-.119,y+.26,z+.05],[x-.125,y+.303,z+.051],.004,0x58331f,.003,6);
  b.oval([x-.099,y+.294,z+.052],[.034,.005,.015],0x5f7931,[.3,0,-.22],0x98a448,8);
  for(let j=0;j<16;j++){
    const a=j*2.41,r=.056*Math.sqrt(j/16);
    b.oval([x+.109+r*Math.sin(a),y+.262-j*.0035,z-.071+r*Math.cos(a)],
      [.021,.022,.019],0x42192a,undefined,j%2?0x9f5065:0x7d4570,7);
  }
  b.rod([x+.118,y+.248,z-.082],[x+.081,y+.291,z-.069],.003,0x765438,.002,6);
  b.oval([x+.087,y+.28,z-.07],[.03,.005,.016],0x628239,[.2,-.52,-.15],0x91a858,7);
  // Stemmed meadow daisies behind the folded linen.
  for (let j = 0; j < 5; j++) {
    const a = 2.41 * j;
    const end: Point = [x - .157 + .107 * Math.sin(a), y + .313 + (j % 3) * .053, z - .07 + .054 * Math.cos(a)];
    b.rod([x - .09, y + .125, z - .07], end, .0035, 0x769250, .002, 5);
    const [px, py, pz] = end;
    for (let k = 0; k < 7; k++) {
      const q = turn * k / 7 + a;
      b.oval([px + .019 * Math.cos(q), py + .016 * Math.sin(q), pz - .009 * Math.sin(q)],
        [.017, .008, .006], j % 2 ? 0xfff7d1 : 0xffbd42, [-.5, 0, q], undefined, 6);
    }
    b.oval(end, [.012, .012, .012], 0xca7519, undefined, undefined, 7);
  }
}

export function picnicModel(host: THREE.Group, stock: THREE.MeshStandardMaterial) {
  const cloth = new THREE.PlaneGeometry(2.08, 1.736, 46, 39).rotateX(-Math.PI / 2);
  const p = cloth.getAttribute('position'), rgb = new Float32Array(3 * p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i) - .862;
    p.setXYZ(i, x, clothY(x, z), z);
    // The sun map ends near the house. Integrate soft grounding into the
    // weave itself so cups and wicker do not hover above the meadow.
    const shade = (cx: number, cz: number, w: number, d: number) =>
      Math.exp(-(((x - cx) / w) ** 2 + ((z - cz) / d) ** 2));
    const light = 1 - .69 * shade(-.392, -1.336, .282, .182)
      - .66 * shade(.009, -.832, .199, .214) - .75 * shade(.36, -.921, .091, .089)
      - .79 * shade(.251, -1.412, .095, .112) - .29 * shade(.285, -1.535, .111, .183);
    rgb.set([light, light, light], i * 3);
  }
  cloth.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  cloth.computeVertexNormals();
  const rug = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ map: gingham(), vertexColors: true, roughness: .93, side: THREE.DoubleSide }));
  rug.name = 'leisure-gingham';
  rug.receiveShadow = true;
  host.add(rug);
  const b = new LeisureCraft(host, 'leisure-picnic-hamper', stock);
  // Each fringe is one twisted flat tape, with a narrow raised spine
  // above the meadow. The underside is already against the grass.
  const fringe:number[]=[], colours:number[]=[], indices:number[]=[];
  const warm=new THREE.Color(0xffecb8), red=new THREE.Color(0xaa4739);
  for (const z of [-1.724, 0]) for (let i = 0; i < 65; i++) {
    const x = (i - 32) * .032, end = z + (z ? -.043 : .043) * (1 + .17 * Math.sin(i * 24));
    const start=fringe.length/3;
    for(let j=0;j<3;j++) {
      const u=j*.5, tz=z+(end-z)*u, tx=x+.011*Math.cos(3.1*i)*u;
      for(const s of [-1,0,1]){
        const px=tx+s*(.0049-u*.0014)*(z?-1:1);
        fringe.push(px,clothY(px,tz)+(s===0?.0032:.0006),tz);
        colours.push(...(i%4?warm:red).toArray());
      }
      if(j>0)for(let k=0;k<2;k++){
        const a=start+(j-1)*3+k;
        indices.push(a,a+3,a+1,a+1,a+3,a+4);
      }
    }
  }
  const tassels=new THREE.BufferGeometry();
  tassels.setAttribute('position',new THREE.Float32BufferAttribute(fringe,3));
  tassels.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  tassels.setIndex(indices);tassels.computeVertexNormals();
  b.shape(tassels,[0,0,0],0xffffff);
  basket(b);
  // The foot, rolled lip and liner are separate returns of the same cup.
  const enamel=0x285d52, lip=0xffedca, brass=0xc79c60;
  const x=.356, z=-.91, h=clothY(x,z);
  b.turned([x,h,z],[[0,.003],[.047,.003],[.05,0],[.059,0],[.062,.006],[.062,.02],
    [.067,.043],[.071,.108],[.071,.115],[.065,.116]],0x153b36,0x568275,24);
  b.turned([x,h,z],[[.071,.113],[.073,.116],[.073,.12],[.07,.122],[.064,.12],[.062,.106],
    [.06,.076],[0,.074]],0xb78854,lip,24);
  b.ring([x,h+.019,z],.062,.0016,brass);
  b.ring([x,h+.106,z],.071,.0021,brass);
  b.turned([x,h,z],[[.062,.092],[.061,.097],[.056,.0945],[.049,.094],[0,.094]],0x4c2719,0xa66632,24);
  for(const y of [.029,.097])
    b.rod([x+.06,h+y,z],[x+.077,h+y,z],.015,enamel,.011,10);
  b.tube([[x+.074,h+.097,z],[x+.103,h+.103,z],[x+.13,h+.093,z],[x+.134,h+.067,z],
    [x+.117,h+.046,z],[x+.074,h+.029,z]],.0095,enamel,14);
  // Screw collar, shallow knurl and a leather carry loop returning to the neck.
  const fx=.24, fz=-1.39, fy=clothY(fx,fz);
  b.turned([fx,fy,fz],[[0,0],[.056,0],[.068,.006],[.072,.018],[.072,.255],[.071,.274],
    [.065,.286],[.053,.295],[.044,.301],[.044,.321],[0,.321]],0x1a3831,0x557c6b,24);
  b.turned([fx,fy,fz],[[.046,.299],[.048,.301],[.047,.313],[.051,.318],[.05,.325],
    [.045,.33]],0x8d795e,0xffefcc,24);
  b.turned([fx,fy,fz],[[.05,.321],[.053,.326],[.053,.362],[.051,.369],[.04,.373],
    [0,.373]],0x895631,0xe3b579,24);
  b.ring([fx,fy+.335,fz],.053,.002,0x7c4329);
  b.ring([fx,fy+.368,fz],.051,.002,brass);
  for(let i=0;i<20;i++){
    const a=i*turn/20, ux=fx+.053*Math.cos(a), uz=fz+.053*Math.sin(a);
    b.rod([ux,fy+.341,uz],[ux,fy+.359,uz],.0021,0xc19053,.0021,4);
  }
  for(const v of [.026,.036,.247,.257]) b.ring([fx,fy+v,fz],.072,.0018,brass);
  b.tube([[fx+.044,fy+.312,fz],[fx+.081,fy+.276,fz],[fx+.131,fy+.18,fz],
    [fx+.149,fy+.219,fz],[fx+.119,fy+.29,fz],[fx+.043,fy+.312,fz]],.006,0x995335,16);
  b.rod([fx+.046,fy+.31,fz-.01],[fx+.046,fy+.31,fz+.01],.009,brass,.009,8);
  b.finish();
}
