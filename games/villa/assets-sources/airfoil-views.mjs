// Survey camera eyes, aims (metres) and vertical apertures (degrees).
export const airfoilViews=Object.fromEntries([
  ['parallax-tarmac',142,1.626,36.57,160,2.46,58,58],
  ['parallax-nose',154.9,1.58,41,160,2.17,51,54],
  ['parallax-hatch',154.53,1.27,50.34,159.12,2.18,50.96,47],
  ['parallax-leg',156.81,0.416,46.91,160,0.617,50.31,47],
  ['parallax-flaps',146.785,1.73,55.67,156.85,1.666,65.917,44],
  ['parallax-fans',154.53,2.891,60.74,158,2.891,71.2,49],
  ['parallax-tail',157.23,4.106,79.16,159.565,3.892,68.17,52],
  ['parallax-aisle',160,2.763,52.24,160,2.765,62.664,63],
  ['parallax-threshold',159.854,2.957,50.018,158.925,2.51,51.07,47],
  ['parallax-hangar',122.625,1.68,29.082,160,2.72,56,33],
  ['parallax-entry',-3.4,1.56,3.2,160,1.87,56,56],
  ['parallax-departure',-9.72,0.172,-6.252,-9.522,0,-5.96,41],
].map(([name,x,y,z,a,b,c,fov])=>[name,{name,position:[x,y,z],target:[a,b,c],fov}]));
