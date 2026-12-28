/** Metres, Y up. A centre that is in free space and a projection box inside
 * the wall returns. Keep consecutive pairs adjacent when blending a long room. */
export const VILLA_RADIANCE_SITES = [
  ['living', [-8.7,1.52,3.91],  [-24.2,0,0],    [-2,3.36,9]],
  ['living', [-18,1.57,4.3],    [-24.2,0,0],    [-2,3.36,9]],
  ['kitchen',[-8.45,1.54,-4.67],[-24.2,0,-9],   [-2,3.36,0]],
  ['kitchen',[-17,1.61,-4.16],  [-24.2,0,-9],   [-2,3.36,0]],
  ['tea-room',[-18.5,1.42,-13.4],[-24.2,0,-18.2], [-13,3.36,-9]],
  ['utility',[-7.75,1.4,-14.25],[-13,0,-18.2],  [-2,3.36,-9]],
  ['gallery-0',[0,1.64,4.63],   [-2,0,-18.2],    [2,3.36,9]],
  ['gaming',[8.95,1.61,4.38],   [2,0,3],       [17,3.36,9]],
  ['master',[-16.2,5.13,4.27],  [-24.2,3.6,0],  [-4,6.96,9]],
  ['guest',[-14.5,5.18,-13.1],  [-24.2,3.6,-18.2],[-4,6.96,-9]],
  ['ensuite',[-8.1,5.17,-4.32], [-13,3.6,-9], [-4,6.96,0]],
  ['bath',[11.9,5.18,-4.75],    [8,3.6,-9],    [17,6.96,1]],
  ['reading-hall',[20.78,5.16,-4.24],[17,3.6,-9],[28.2,6.96,9]],
  ['garage',[34.7,1.72,-5.17],  [28.2,0,-26],  [62,7.55,2]],
  ['garage',[45.2,1.72,-5.17],  [28.2,0,-26],  [62,7.55,2]],
  ['garage',[56.15,1.72,-5.17], [28.2,0,-26],  [62,7.55,2]],
  ['gym',[10.8,1.55,-12.4],  [5.65,0,-18.2], [17,3.36,-9]],
  ['cinema',[22.58,1.63,-12.4], [17,0,-18.2], [28.2,3.36,-9]],
  ['snooker',[10.35,1.66,-4.51], [5.65,0,-9], [17,3.36,1]],
  ['wardrobe',[-17,5.12,-3.9], [-24.2,3.6,-9], [-13,6.96,0]],
  ['east-lounge',[21.76,1.62,1.32], [17,0,-9],[28.2,3.36,9]],
  ['massage',[21.76,5.15,-12.6], [17,3.6,-18.2],[28.2,6.96,-9]],
  ['study',[13.1,5.13,-13.14], [8,3.6,-18.2], [17,6.96,-9]],
  ['gallery-1',[.87,5.24,-8.72], [-4,3.6,-18.2], [8,6.96,9]],
] as const;

// Outside the envelope, on the garden side of the sun-control ply.
// The south and north walls have four stations, the west has three and
// the remaining east-facing bedroom bay has one. Repeat on the upper floor.
export const VILLA_FACADE_STATIONS = [
  ['south', -19,9.44],['south',-8.42,9.44],['south',8.83,9.44],['south',22.48,9.44],
  ['north',-18.55,-18.7],['north',-7.42,-18.7],['north',11.36,-18.7],['north',22.48,-18.7],
  ['west',-24.65,-13.22],['west',-24.65,-4.48],['west',-24.65,4.41],['east',28.65,5.7],
] as const;
export const VILLA_FACADE_SITES = [1.69,5.29].flatMap(y=>VILLA_FACADE_STATIONS.map(
  ([name,x,z])=>[name,[x,y,z]] as const));
