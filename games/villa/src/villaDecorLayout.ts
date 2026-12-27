import type { VillaPosition } from './villaWorld.js';

export interface DecorSupport extends VillaPosition {
  id:string;
  zh:string;
  name:string;
  mount:'table'|'wall';
  /** Width and depth on a table, width and height on a picture rail. */
  width:number;
  span:number;
  yaw:number;
  clearance:number;
  /** Visitor's eye in local coordinates, measured from the patch's centre. */
  eye:readonly [number,number,number];
}

const table=(id:string,zh:string,name:string,x:number,y:number,z:number,yaw:number,
  width:number,span:number,eye:DecorSupport['eye'],clearance=.5):DecorSupport=>({
  id,zh,name,mount:'table',x,y,z,yaw,width,span,clearance,eye
});
const wall=(id:string,zh:string,name:string,x:number,y:number,z:number,yaw:number,width:number,distance=2.28):DecorSupport=>({
  id,zh,name,mount:'wall',x,y,z,yaw,width,span:1.49,clearance:.075,eye:[0,-.11,distance]
});

// Each patch is a measured free part of a real, solid piece of furniture.
// Exclude the existing book stacks, trays, lamps, taps and curtain tracks.
// Offsets stay in that surface's frame, so moving the camera never moves art.
export const DECOR_SUPPORTS:readonly DecorSupport[]=[
  table('mantel-west','客厅 · 炉台左','Lounge · left mantel',-10.998,1.591,.444,0,.658,.342,[.05,.37,1.09]),
  table('mantel-east','客厅 · 炉台右','Lounge · right mantel',-9.003,1.591,.444,0,.658,.342,[-.05,.37,1.09]),
  table('coffee','客厅 · 茶几','Lounge · coffee table',-6.996,.44,3.252,.24,.46,.32,[.06,.725,1.05]),
  table('leaf','茶室 · 茶器架','Tea room · elm ledge',-21.778,.826,-9.394,Math.PI,.471,.306,[0,.255,1.04],.446),
  table('dining','餐厅 · 长桌','Dining · oak table',-9.28,.76,-2.8,-Math.PI/2,.30,.748,[0,.74,1.18]),
  table('primary','主卧 · 隔断矮柜','Main bedroom · console',-13.7,4.504,4.303,-Math.PI/2,.57,.309,[0,.61,1.23]),
  table('guest','次卧 · 写字台','Guest room · desk',-8.77,4.36,-17.48,0,.315,.414,[-.18,.6,1.18]),
  table('ensuite','主卫 · 台盆左','En suite · vanity',-9.75,4.48,-8.4,0,.444,.441,[0,.52,1.31]),
  table('east-bath','东卫 · 盥洗台','East bath · counter',13.06,4.54,.4,Math.PI,.42,.44,[0,.54,1.22]),
  table('linen','主卫 · 毛巾柜','En suite · linen chest',-7.8,4.3415,-.6,Math.PI,.262,.263,[0,.65,1.24]),
  table('roof','露台 · 会客茶几','Roof garden · low table',-7.03,7.63,3.695,0,1.42,.231,[.05,.79,1.07]),
  table('patio','露台 · 户外圆桌','Roof garden · round table',-6,8.0205,-4.068,0,.934,.31,[.38,.61,1.08]),
  wall('gallery-w','采光走廊 · 西','Gallery · west',-1.535,5.625,-18.082,0,2.61,2.83),
  wall('gallery-mid','采光走廊 · 中','Gallery · centre',2.5,5.625,-18.082,0,2.82,2.83),
  wall('gallery-e','采光走廊 · 东','Gallery · east',6.525,5.625,-18.082,0,2.60,2.83),
  wall('living','客厅 · 窗间墙','Lounge · window pier',-13.1,2.014,8.882,Math.PI,1.65),
  wall('guest-wall','次卧 · 北墙','Guest room · north wall',-12.5,5.63,-18.082,0,2.09),
];
export const decorSupport=(id:string)=>DECOR_SUPPORTS.find(s=>s.id===id);

/** U runs right as seen from the desk chair, V towards the chair or up a wall. */
export function decorWorldPoint(site:DecorSupport,u:number,v:number,normal=0):VillaPosition {
  const x=Math.sin(site.yaw), z=Math.cos(site.yaw);
  const forward=site.mount==='wall'?normal:v;
  return {x:site.x+z*u+x*forward, z:site.z-x*u+z*forward, y:site.y+(site.mount==='wall'?v:normal)};
}
export function nearestDecorSupport(p:VillaPosition){
  let best=DECOR_SUPPORTS[0], distance=Infinity;
  for(const s of DECOR_SUPPORTS){
    const d=Math.hypot(p.x-s.x,p.z-s.z)+Math.abs(Math.floor(s.y/3.6)-Math.round(p.y/3.6))*14;
    if(d<distance){best=s;distance=d;}
  }
  return best;
}
