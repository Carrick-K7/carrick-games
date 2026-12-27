import { VILLA_AIRFIELD, VILLA_AIRFIELD_TOUCHDOWN_Z } from './villaAirfieldLayout.js';
import type { CabinBatch, P3 } from './villaExecutiveCabinStock.js';
import { GRAND_TOURS, grandTourRoute } from './villaGrandTour.js';
import { ovalLoop } from './villaVehicleSections.js';

const runway=VILLA_AIRFIELD.runway;
const front:P3=[0,0,1];
type Point={x:number;z:number};

/** North up, with the same metres per pixel on both axes. The runway and
 * all ground manoeuvres, scenery posts and the return fit inside the bezel.
 * These are per-route drawings. No camera, rendered texture or network. */
const charts=GRAND_TOURS.map(tour=>{
  const route=grandTourRoute({tour:tour.id});
  const xs=route.map(p=>p.x),zs=route.map(p=>p.z);
  const x0=Math.min(runway.minX,...xs),x1=Math.max(runway.maxX,...xs);
  const z0=Math.min(runway.minZ,...zs),z1=Math.max(runway.maxZ,...zs);
  const scale=Math.min(.852/(x1-x0),.409/(z1-z0));
  const u=(x:number)=>(x-(x0+x1)/2)*scale-.011;
  const v=(z:number)=>((z0+z1)/2-z)*scale+.006;
  return {tour,route,scale,u,v};
});

export function serviceChart(id?:string){
  return charts.find(c=>c.tour.id===id)??charts[0];
}

export function drawServiceChart(light:CabinBatch){
  const strip=(a:number,b:number,c:number,d:number,w:number,h:number,tint:number)=>{
    const length=Math.hypot(d-b,c-a);
    if(length<.00001)return;
    const s=w*(d-b)/length,t=w*(a-c)/length;
    light.quad([a+s,b+t,h],[a-s,b-t,h],[c-s,d-t,h],[c+s,d+t,h],tint,front);
  };
  const spot=(u:number,v:number,h:number,r:number,tint:number)=>
    light.face(ovalLoop(r,r,10).map(([a,b])=>[a+u,b+v,h]),tint,front);
  light.part('chart',()=>{
    light.box(0,0,.041,.997,.544,.005,0x102b36);
    // Tiny north arrow and 500 m scale bar repeated by the graticule.
    light.face([[.451,.237,.046],[.439,.197,.046],[.451,.205,.046]],0xffe2aa,front);
    light.face([[.451,.237,.046],[.463,.197,.046],[.451,.205,.046]],0xa5c9cb,front);
    strip(.443,.173,.443,.19,.0018,.046,0xd2e7e8);
    strip(.443,.19,.458,.173,.0018,.046,0xd2e7e8);
    strip(.458,.173,.458,.19,.0018,.046,0xd2e7e8);
    for(const {tour,route,u,v,scale} of charts)light.part('chart-route-'+tour.id,()=>{
      for(let i=-10;i<=10;i++){
        const x=u(500*i),y=v(500*i);
        if(Math.abs(x)<.484)strip(x,-.218,x,.253,.0008,.045,0x24434d);
        if(Math.abs(y-.016)<.231)strip(-.484,y,.484,y,.0008,.045,0x24434d);
      }
      const length=500*scale;
      for(let i=0;i<4;i++)strip(-.452+i*length/4,-.242,-.452+(i+1)*length/4,-.242,.003,.046,
        i%2===0?0xdef0ec:0x547a84);
      for(const end of [-.452,-.452+length])strip(end,-.248,end,-.236,.0012,.046,0xdef0ec);
      const a=u(runway.minX),b=u(runway.maxX),r=v(VILLA_AIRFIELD_TOUCHDOWN_Z);
      strip(a,r,b,r,.0068,.047,0x67848b);
      for(let j=0;j<19;j++)strip(a+(b-a)*j/19,r,a+(b-a)*(j+.55)/19,r,.0016,.048,0xf5f2d3);
      // A flat stroke copes with the tiny arcs and coincident points at
      // the stand. Thin amber discs mark only the scenic waypoints.
      let prev:Point=route[0];
      for(const p of route){
        strip(u(prev.x),v(prev.z),u(p.x),v(p.z),.0028,.051,0x60dac5);
        prev=p;
      }
      for(const p of tour.posts){
        spot(u(p.x),v(p.z),.053,.008,0x15313c);
        spot(u(p.x),v(p.z),.054,.0055,0xffd698);
      }
      spot(u(route[0].x),v(route[0].z),.055,.009,0xf2eee0);
    });
  });
  light.part('aircraft-marker',()=>{
    // Rotation about the exact aircraft reference, in front of the route.
    for(const halo of [true,false]){
      const h=halo?.061:.064,k=halo?1.4:1,tint=halo?0x192d39:0xffb959;
      light.face([[0,.025*k,h],[.0037*k,.012*k,h],[.0037*k,-.019*k,h],[-.0037*k,-.019*k,h],
        [-.0037*k,.012*k,h]],tint,front);
      for(const side of [-1,1]){
        light.quad([0,.01*k,h],[.022*k*side,-.004*k,h],[.022*k*side,-.008*k,h],[0,.002*k,h],tint,front);
        light.quad([0,-.011*k,h],[.01*k*side,-.017*k,h],[.01*k*side,-.02*k,h],[0,-.017*k,h],tint,front);
      }
    }
  });
}
