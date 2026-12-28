import { VILLA_CIRCUITS, southHeight } from '../src/villaSouth.ts';

// Metres. Inspect a pane from both sides, and at a grazing angle. On the two
// tracks take the actual road altitude, including the rise of the north loop.
export const rainStudies={};
function eye(name,position,target,fov=55){
  rainStudies[name]={name,position,target,fov};
}
eye('drops',[-11.75,1.574,8.60],[-11.73,1.52,9.24],42);
eye('reverse-drops',[-11.75,1.574,9.63],[-11.73,1.52,8.71],42);
eye('glance',[-11.75,1.42,8.55],[-13.15,1.58,9.27],57);
eye('seam',[-14.51,1.45,8.27],[-14.62,1.46,9.12],48);
eye('sheltered',[28.89,5.16,-6.3],[28.1,5.11,-6.3]);
eye('splash',[.64,.69,13.81],[.79,.11,10.70],51);
eye('driveway',[11,1.45,20.65],[2,.28,14.13],50);
eye('aggregate',[14,.75,69],[13.7,.02,74.4],53);
eye('south',[14,1.05,220],[14,.25,257]);
eye('turnoff',[13,1.29,252],[.25,.01,286],52);
for(const [n,segments] of [[0,[624,110]],[1,[146,24]]]){
  const {route,id}=VILLA_CIRCUITS[n];
  for(const [which,i] of segments.entries()){
    const a=route[i],b=route[i+1];
    const d=Math.hypot(b.x-a.x,b.z-a.z);
    const pos=(f,h)=>{
      const x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f;
      return [x,southHeight(x,z)+h,z];
    };
    eye(id+(which?'-curve':'-mile'),pos(.12,1.11),pos(Math.min(.9,.12+18/d),.04),63);
    if(!which)eye(id+'-close',pos(.12,.46),pos(.12+1.86/d,.01),45);
  }
}
