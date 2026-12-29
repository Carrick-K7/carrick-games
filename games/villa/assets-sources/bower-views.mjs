/** Fixed eyes in installed rooms. Local +Z is the pillow end.
 * Keep original walk, lying and service views on both sides of the bed. */
export const bowerViews={};
for(const [id,cx,cz,dir,half] of [['sage',-18.3,2.1,-1,1.275],['flax',-21.3,-11.1,1,1.05]]){
  const at=(x,y,z)=>[cx+dir*x,3.6+y,cz+dir*z];
  const side=dir;
  const station=(k,a,b,c,x,y,z,fov)=>{
    const name='bower-'+id+'-'+k;
    if(Object.hasOwn(bowerViews,name))throw Error('Duplicate room eye '+name);
    bowerViews[name]={name,position:at(a,b,c),target:at(x,y,z),fov};
  };
  const pitch=(half+.089)*2/7;
  station('door',dir*(-4.17-cx),1.65,dir===1?-3.89:-.57,0,.95,.61,52);
  station('suite',side*(half+1.986),1.61,-3.175,-.22,.905,.28,47);
  station('foot',-.043,1.32,-4.656,0,1.05,.31,41);
  station('turn',side*(half+1.085),1.284,-.744,side*.302,1.169,1.514,42);
  station('cover',.04,1.229,-.858,0,1.315,1.764,31);
  station('rest',0,1.12,1.15,side*1.108,1.087,1.498,63);
  station('cornice',side*(half+.622),1.768,.812,side*(half-.085),1.559,1.828,35);
  station('arc',side*(half-.308),1.959,1.371,side*(half-.144),1.648,1.820,34);
  station('crown',-.214,1.675,1.247,.076,1.719,1.828,32);
  station('brass',.428,1.922,1.679,.254,1.752,1.847,35);
  station('tuck',side*(pitch+.224),1.429,1.411,side*pitch*.5,1.405,1.797,28);
  station('wire',.0008,1.301,1.492,.5*pitch,1.228,1.790,31);
  station('roll',.715,1.068,1.168,.34,1.265,1.746,35);
  station('slope',side*(half+.48),1.92,1.689,side*(half-.1),1.515,1.846,34);
  station('back',side*(half+.419),2.048,1.973,side*(half-.175),1.586,1.899,39);
  station('low',side*(half+.842),.475,-2.873,side*(half-.506),.321,-1.823,42);
  station('key',side*(half+.199),.356,-2.079,side*(half+.007),.304,-1.789,33);
  station('return',side*(half+.537),.284,-1.329,side*(half+.029),.362,-1.618,30);
  station('shoe',side*(half+.255),.149,-2.056,side*(half-.13),.122,-1.646,31);
  station('ankle',side*(half-.08),.094,-1.976,side*(half-.13),.106,-1.646,37);
  station('slats',side*(half-.53),.09,-2.234,side*(half-.614),.318,-1.012,42);
  station('rib',.496,.155,-1.437,.262,.382,-.527,51);
}
