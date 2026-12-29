/** Chaise-centred metres, explicitly measured relative to the original
 * cushion and its first sprung rail. No clipping planes or hidden walls. */
const x=-9.3875,y=.559,z=5.14;
const site=(a,b,c)=>[x+a,y+b,z+c];
export const woolViews=Object.fromEntries([
  ['blanket-whole',-1.97,1.12,-2.15,.63,.17,.15,49],
  ['blanket-window',1.43,.235,-1.727,-.03,.102,-.677,49],
  ['blanket-end',-.591,.645,-2.05,.01,.051,-.794,44],
  ['blanket-row',.034,.717,-.612,.005,.065,-.739,52],
  ['blanket-trace',-.317,.293,-1.427,-.065,.031,-.863,42],
  ['blanket-drop',.05,-.009,-1.78,.006,-.009,-1.065,32],
  ['blanket-edge',-.644,.076,-1.361,-.301,.018,-1.047,35],
  ['blanket-turn',.515,.184,-1.204,.323,.039,-1.004,34],
  ['blanket-seam',-.17,-.117,-1.403,-.134,-.092,-1.098,30],
  ['blanket-tip',.515,-.144,-1.181,.394,-.076,-1.049,28],
  ['blanket-clear',-.624,-.241,-1.157,-.381,-.107,-1.005,32],
  ['blanket-cut',-.688,.061,-.478,-.371,.148,-.484,31],
  ['blanket-cheek',.723,.149,-.666,.352,.099,-.652,33],
  ['blanket-place',.691,.55,.027,-.085,.104,-.834,42],
  ['blanket-rolling',.043,.271,-.181,-.135,.156,-.517,32],
  ['blanket-nap',-.075,.419,-.62,-.161,.176,-.521,33],
  ['blanket-twill',-.054,.168,-1.235,-.089,.079,-1.006,30],
  ['blanket-fan',.633,-.048,-.946,.367,-.032,-1.001,39],
  ['blanket-ends',.443,.223,-.183,.229,.134,-.422,41],
  ['blanket-room',1.67,1.117,-2.37,-.27,.226,-.005,55],
].map(([name,a,b,c,u,v,w,fov])=>[name,{name,position:site(a,b,c),target:site(u,v,w),fov}]));
