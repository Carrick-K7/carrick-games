/** Fixed eye positions in the fitted cotton. The needle views are
 * close studies, while the seated and room views keep the normal path. */
export const quiltViews={};
for(const [tag,cx,cz,direction,r] of [['rose',-18.3,2.1,-1,1.275],['mist',-21.3,-11.1,1,1.05]]){
  const world=(x,y,z)=>[cx+direction*x,3.6+y,cz+direction*z];
  const eye=(k,a,b,c,x,y,z,fov)=>{
    const name='wadding-'+tag+'-'+k;
    if(Object.hasOwn(quiltViews,name))throw Error(name);
    quiltViews[name]={name,position:world(a,b,c),target:world(x,y,z),fov};
  };
  const side=direction;
  eye('room',side*(r+1.95),1.57,-3.86,side*.046,.86,-.286,41);
  eye('edge',side*(r+.89),1.323,-.806,.27*side,.79,-.418,42);
  eye('sweep',side*(r+.82),1.689,.482,-.21*side,.899,-.434,44);
  eye('foot',.24,1.12,-3.168,-.116,.808,-.998,35);
  eye('spread',.03,2.933,-.58,0,.825,-.59,72);
  eye('from-bed',0,1.12,1.15,0,.812,-.783,63);
  eye('seam',-.75*side,1.123,.636,.294*side,.835,-.502,24);
  eye('row',side*(r+.402),1.029,-.741,side*.267,.803,-.446,32);
  eye('cord',side*(r-.474),1.244,-1.235,side*(r-.433),.928,-1.445,38);
  eye('light',-side*(r-.366),1.129,-.53,.409*side,.869,.095,32);
  eye('pin',-.37,1.163,-.678,-.153,.898,-.439,25);
  eye('cross',.15,1.124,-.284,.003,.892,-.597,37);
  eye('sateen',-.568,1.047,-.989,-.413,.863,-.799,28);
  eye('rise',.961,1.01,-.186,.457,.86,-.28,32);
  eye('corner',side*(r+.503),.849,-2.086,side*(r-.03),.682,-1.685,40);
  eye('return',side*(r+.804),.493,-1.846,side*(r-.146),.574,-1.483,31);
  eye('cover',side*(r+.608),.956,.854,side*(r-.033),.717,.844,32);
  eye('piping',side*(r+.32),.623,.862,side*r,.693,.86,33);
  eye('band',side*(r+.404),.638,.387,side*r,.554,.625,31);
  eye('pillow',side*(r-.277),1.102,1.028,side*.324,.822,1.259,34);
  eye('foot-fold',side*(r+.014),1.545,-1.693,side*(r-.157),.789,-1.346,28);
  eye('return-seam',-side*(r+.338),.621,.818,-side*(r-.002),.646,.401,29);
}
