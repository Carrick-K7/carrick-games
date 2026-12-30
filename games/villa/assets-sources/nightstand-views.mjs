/** Both bent leaves and their stand, in each bedroom. Side signs are
 * in bed-local space, with the drawer fronts towards the foot. */
export const nightstandViews={};
for(const [tag,cx,cz,d,r] of [['rose',-18.3,2.1,-1,1.275],['mist',-21.3,-11.1,1,1.05]]){
  const world=(x,y,z)=>[cx+d*x,3.6+y,cz+d*z];
  const eye=(k,a,b,c,x,y,z,fov)=>{
    const name='bedside-'+tag+'-'+k;
    if(Object.hasOwn(nightstandViews,name))throw Error(name);
    nightstandViews[name]={name,position:world(a,b,c),target:world(x,y,z),fov};
  };
  const s=tag==='rose'?1:-1,x=s*(r+.55);
  eye('room',s*(r+.36),1.53,-2.28,s*.264,.831,.942,54);
  eye('bed',0,1.12,1.15,x,.85,1.189,48);
  eye('near',x+s*.545,1.291,.247,x,.689,1.214,51);
  eye('front',x,.423,.095,x,.346,1.037,38);
  eye('three',x-s*.274,.686,.186,x,.331,1.194,34);
  eye('opposite',-x+s*.39,.603,.245,-x,.425,1.214,38);
  eye('lip',x+s*.541,.777,.572,x+.112*s,.564,1.162,23);
  eye('pull',x+s*.145,.497,.497,x,.443,.962,23);
  eye('button',x-.149*s,.501,.749,x-.079*s,.443,.981,24);
  eye('corner',x-.46*s,.494,.74,x-.247*s,.437,.988,32);
  eye('seam',x+.219*s,.325,.508,x+.188*s,.347,.966,32);
  eye('feet',x-.232*s,.205,.544,x-.192*s,.098,1.031,33);
  eye('side',x-.46*s,.335,.642,x-.317*s,.343,1.14,28);
  eye('veneer',x,.413,.392,x,.368,.993,37);
  eye('shelf',x-.304*s,1.115,.791,x,.631,1.262,42);
  eye('glass',x-.317*s,.738,.822,x-.219*s,.651,1.082,27);
  eye('crown',x-.119*s,.833,1.013,x-.219*s,.691,1.082,32);
  eye('turn',x-.208*s,.652,.89,x-.219*s,.63,1.082,23);
  eye('rings',-x+.246*s,.783,.925,-x+.196*s,.618,1.103,32);
  eye('valet',-x+.376*s,.786,.796,-x+.196*s,.626,1.103,28);
}
