/** Keep the first-person rest eye. More oblique studies are labelled
 * separately to make the cuff and lower fringes comparable at both scales. */
export const casingViews={};
for(const [tag,cx,cz,d,r] of [['rose',-18.3,2.1,-1,1.275],['mist',-21.3,-11.1,1,1.05]]){
  const world=(x,y,z)=>[cx+d*x,3.6+y,cz+d*z];
  const eye=(k,a,b,c,x,y,z,fov)=>{
    const name='tuck-'+tag+'-'+k;
    if(Object.hasOwn(casingViews,name))throw Error(name);
    casingViews[name]={name,position:world(a,b,c),target:world(x,y,z),fov};
  };
  const end=tag==='rose'?.575:.525;
  eye('door',d*(r+1.883),1.53,-2.278,.055,.914,.392,49);
  eye('bed',0,1.12,1.15,.43,.96,1.235,66);
  eye('chair',d*(r+1.213),1.04,.503,.167,.95,1.219,32);
  eye('sit',d*.878,1.679,.268,.055,.92,1.272,41);
  eye('fill',.023,1.899,.463,.024,.959,1.272,46);
  eye('down',.182,1.288,.335,.093,1,1.217,29);
  eye('pan',.917,1.089,.502,.196,.966,1.239,34);
  eye('turn',end+.352,1.334,1.036,end*.619,.984,1.199,26);
  eye('facing',.148,1.278,1.116,end*.666,.99,1.278,29);
  eye('pipe',-.416,1.066,.657,-.341,.869,.913,31);
  eye('ear',-.876,.981,.65,-end+.053,.894,.911,27);
  eye('footing',.432,.853,.59,.209,.824,.92,26);
  eye('darts',d*(r+.24),1.198,1.291,d*(r-.16),.787,1.59,29);
  eye('cotton',-d*(r-.608),1.061,.956,-d*(r-.159),.771,1.575,29);
  eye('runner',-.393,1.718,-2.077,.01,.932,-1.31,53);
  eye('fold',-.749,1.259,-1.685,-.271,.897,-1.279,25);
  for(const side of [-1,1]){
    const e=side>0?'right':'left',x=side*(r+.088);
    const target=(tag==='rose'?(side>0?.48:.42):(side>0?.542:.479));
    eye(e+'-hem',x+side*.825,.585,-1.847,x,target+.098,-1.296,34);
    eye(e+'-knot',x+side*.395,target+.053,-1.423,x,target,-1.25,29);
    eye(e+'-toe',x+side*.475,.372,-.766,x,target+.018,-1.268,34);
  }
}
