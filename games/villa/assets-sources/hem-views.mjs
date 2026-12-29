/** Two real camera positions twenty micrometres apart straddle each
 * bed's natural screen-space transition. Keep the axes parallel. */
export const hemViews={};
for(const [tag,cx,cz,d] of [['rose',-18.3,2.1,-1],['mist',-21.3,-11.1,1]]){
  for(const [end,fov,x,y] of [['foot',66,.14,1.59],['aisle',78,-.831,1.26]]){
    const distance=.0042*540/Math.tan(fov*Math.PI/360);
    for(const [level,delta] of [['regular',.00001],['fine',-.00001]]){
      const name='cross-'+tag+'-'+end+'-'+level;
      // VillaScene.drawWorld moves the optical centre 1 mm along the
      // view axis. Back the input position out by that exact vector.
      const dz=-d*(1.87+distance),dy=3.6+y-4.469;
      const factor=1+.001/Math.hypot(x,dy,dz);
      const origin=cz-d*delta;
      hemViews[name]={name,position:[cx+x*factor,4.469+dy*factor,origin+dz*factor],
        target:[cx,4.469,origin],fov};
    }
  }
}
