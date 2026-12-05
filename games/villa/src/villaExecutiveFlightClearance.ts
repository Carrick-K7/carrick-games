import { VILLA_AIRFIELD as field, villaAirfieldX as east } from './villaAirfieldLayout.js';
import { VILLA_EXECUTIVE_JET as jet } from './villaExecutiveJetModelDatums.js';

// World solids at the old airfield. The runway remains 450 m: its painted
// lines and low reflectors are not aerial obstacles. The fabric windsock and
// its mast are separate — a level wing can roll BELOW the former, not through
// the latter. The only movable neighbour can be unoccupied only at its stand.
// [centre X, centre Z, half width, half depth, bottom, top] (verticals above slab).
const solids = [
  [east(102), -54, 10.51, 6.52, 0, 6.63], [east(122), -54.9, 7.62, 6.12, 0, 5.63],
  [field.terminal.x, 59, 13.15, 7.99, 0, 4.18], [east(122.4), 55.1, 3.43, 3.43, 0, 13.17],
  [east(127.75), 43.2, .115, .115, 0, 5.66], [east(129.01), 43.59, 1.54, .76, 4.86, 5.84],
  [field.terminal.x+20.2, 61, .79, .06, 0, 1.78], [field.terminal.x+13.4, 78.55, .09, 1.06, 0, 1.81],
  [east(101.4), 9.4, 14.8, 14.8, 0, 7.65], [east(105.4), -20.2, 13.9, 13.9, 0, 6.39], [east(92.8), 33.6, 6.95, 6.95, 0, 3.11],
  [field.privateStand.x, field.privateStand.z, 5.6, 6.0, 0, 3.59],
] as const;
// Local boxes around the shell and swept/turned-up wing sections. Do not use
// a 21-m wide, 6-m tall ground-height box: it would seal even the centreline
// by the terminal signs. Geometry-based CPU tests independently enclose the
// rendered wing loft, then intersect that envelope with the submitted scenery.
const part=(x0:number,x1:number,y0:number,y1:number,z0:number,z1:number)=>({x:(x0+x1)/2,y:(y0+y1)/2,z:(z0+z1)/2,
  hx:(x1-x0)/2,hy:(y1-y0)/2,hz:(z1-z0)/2});
const hull=[part(-1.26,1.26,.92,3.38,jet.noseZ-.04,jet.tailZ+.04),part(-2.55,2.55,2.05,3.39,3.89,6.9),
  part(-3.67,3.67,5.48,5.91,6.99,9.38),part(-.24,.24,2.49,5.86,4.77,9.22),
  // Deployed tyre/oleo volumes also keep a steep approach over roofs honest.
  ...jet.gear.map(w=>part(w.x-.19,w.x+.19,0,1.34,w.z-w.r,w.z+w.r))];
for (const side of [-1,1]) for (const [l,r,b,t,n,a] of [
  [.80,5.42,1.05,1.79,-1.84,3.23], [5.38,9.56,1.23,1.95,.19,3.34],
  [9.53,9.75,1.77,2.03,2.04,3.35], [9.75,jet.halfSpan+.04,1.80,2.73,2.10,3.43],
]) hull.push(part(Math.min(l*side,r*side),Math.max(l*side,r*side),b,t,n,a));

/** Required absolute tyre-datum altitude for this projected airframe. Nothing
 * here changes the pose. Outside the campus or well above its tallest mast no
 * work is needed. A tilted wing and aft T-plane have different clearances. */
export function villaExecutiveObstacleFloor(x:number,z:number,heading:number,pitch:number,bank:number,y:number):number {
  if (x<966 || x>1044 || z< -76 || z>93 || y>28) return -Infinity;
  const c=Math.cos(heading),s=Math.sin(heading),ac=Math.abs(c),as=Math.abs(s);
  const cb=Math.cos(bank),sb=Math.sin(bank),cp=Math.cos(pitch),sp=Math.sin(pitch);
  let floor=-Infinity;
  for(const [ox,oz,aw,al,bottom,top] of solids){
    if(Math.abs(x-ox)>aw+13 || Math.abs(z-oz)>al+13)continue;
    for(const v of hull){
      // First tilt each part in the yaw frame, then use the four separating
      // axes of its horizontal rectangle and the obstacle's world footprint.
      const u=cb*v.x+sb*v.y,b=-sb*v.x+cb*v.y,w=sp*b+cp*v.z,cy=cp*b-sp*v.z;
      const hw=Math.abs(cb)*v.hx+Math.abs(sb)*v.hy,hb=Math.abs(sb)*v.hx+Math.abs(cb)*v.hy;
      const hl=Math.abs(sp)*hb+Math.abs(cp)*v.hz,hy=Math.abs(cp)*hb+Math.abs(sp)*v.hz;
      const dx=ox-(x+c*u-s*w),dz=oz-(z+s*u+c*w);
      if(Math.abs(dx)>aw+ac*hw+as*hl || Math.abs(dz)>al+as*hw+ac*hl ||
          Math.abs(c*dx+s*dz)>hw+ac*aw+as*al || Math.abs(c*dz-s*dx)>hl+ac*al+as*aw)continue;
      if(y+cy+hy<field.pavementY+bottom-.025)continue;
      floor=Math.max(floor,field.pavementY+top-cy+hy+.014);
    }
  }
  return floor;
}
