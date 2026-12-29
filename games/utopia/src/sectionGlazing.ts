import type { Kind, Lot } from './city.ts'
import { elevation as e } from './facadeSurface.ts'
import { finish } from './finishes.ts'
import { type Kit, cream, gold, ink } from './kit.ts'

const view: Partial<Record<Kind,number>> = {
  tower:1, spire:1, twin:1, lab:1,
  lake:2, market:2, marina:3, hotel:3, needle:3,
  campus:4, school:4, depot:5, fire:5,
}

// Use the whole wall as one picture plane. Leave the masonry and the
// opening between two adjacent panes in that coordinate system.
export function glazing(k:Kit,l:Lot,side:number,span:number,height:number){
  const style=view[l.kind] ?? 0, metal=style===1 || style===5
  const frame=metal ? 0x34515a : 0x794731, trim=metal ? 0xadbcc0 : cream
  const rail=metal ? e.dark : finish.rail, upright=metal ? e.steel : finish.stile
  const n=Math.max(1,Math.floor(span/2.12)),step=(span-.45)/n
  const h=height*.62, y=.25+height*.54, w=step-.226
  const offset=(l.seed%157)*.143+side*3.14159
  for(let j=0;j<n;j++){
    const x=step*(j-(n-1)*.5)
    k.box(x,y,.098,step-.13,h,.082,frame,rail)
    k.box(x,y,.145,w,h-.096,.036,0xd8efee,[51,x+offset,w,style])
    k.box(x,y,.18,.046,h,.052,trim,upright)
    k.box(x,y+h*.19,.181,step-.16,.043,.047,trim,rail)
    k.box(x,y-h*.499,.174,step-.041,.081,.272,metal?0xd4cec2:0xc38352,metal?e.stone(step-.041,.081,.272):finish.rail)
    k.box(x,y-h*.499-.052,.139,step-.13,.029,.12,frame,rail)
    for(const a of [-1,1]){
      k.box(x+a*(w/2+.013),y,.164,.026,h-.07,.036,trim,upright)
      k.box(x,y+a*(h/2-.033),.164,w,.03,.036,trim,rail)
    }
    // Glazing bead, latch keeper and curved end of the lever. Keep clear of
    // shelves and counters. Even the tip is shallower than the sill.
    k.add('round',x,y-h*.084,.214,.047,.138,.019,ink,e.dark)
    k.rod(x,y-h*.059,.22,x,y-h*.059,.251,.028,gold,e.bronze,'pole')
    k.add('round',x+.044,y-h*.059,.252,.112,.024,.026,gold,e.bronze)
  }
}

export const glazingShader = `
uniform vec2 skyCycle;
float glassBand(float v,float edge,float aa) {
  return smoothstep(-aa,aa,edge-v);
}
vec3 outsideGlass(vec2 q, vec3 params, vec3 eye, vec3 normal, float daylight){
  float x=params.x+q.x*params.y;
  float y=q.y+.5;
  float kind=params.z;
  float a=max(.0006,fwidth(y)*.76);
  float dx=max(.001,fwidth(x));
  float dusk=skyCycle.x;
  float wet=skyCycle.y;
  vec3 zenith=mix(vec3(.06,.117,.224),vec3(.32,.664,.841),daylight);
  vec3 horizon=mix(vec3(.226,.318,.422),vec3(.94,.926,.816),daylight);
  horizon=mix(horizon,vec3(1.,.665,.373),dusk*.87);
  vec3 sky=mix(horizon,zenith,smoothstep(.255,1.036,y));
  float band=sin(x*.91)+.38*sin(2.64*x)-.17*cos(4.74*x);
  float haze=smoothstep(.44,.75,y)*smoothstep(.24,.34,y+.037*band-.442);
  sky+=vec3(.104,.086,.056)*haze*daylight*(1.-wet);
  vec3 c=sky;
  // Two headlands. The near bank is lower and darker than the far ridge.
  float coast=kind==2.||kind==3.?1.:0.;
  float distant=.394+.081*sin(x*.69)+.065*sin(x*1.32)+.015*cos(4.2*x)+.008*sin(11.*x);
  float lip=.287+.067*sin(1.33*x+.708)+.024*cos(2.95*x)+.009*sin(13.21*x);
  if(kind==3.){distant-=.042;lip-=.067;}
  vec3 hill=mix(vec3(.115,.199,.301),vec3(.482,.695,.745),daylight);
  c=mix(c,hill,glassBand(y,distant,a));
  c=mix(c,hill*vec3(.671,.818,.792),glassBand(y,lip,a));
  // Silhouette and cornices are fixed in wall space. Anti-alias lit panes
  // with the actual pixel footprint rather than smearing a point sample.
  float scale=kind==1.?1.32:kind==5.?.714:2.214;
  float column=floor(x*scale);
  float r=rand21(vec2(column,6.738));
  float local=abs(fract(x*scale)-.5);
  float top=kind==1.?.31+.395*r:.134+.234*r;
  if(kind==4.)top=.18+.094*r;
  if(kind==5.)top=.168+.062*r;
  float side=glassBand(local,.41+r*.062,dx*scale);
  float tower=glassBand(y,top,a)*side;
  float crown=glassBand(local,.24,dx*scale)*glassBand(y,top+.034,a);
  float storey=floor((top-y)*21.);
  vec2 grid=vec2(x*scale*4.,(top-y)*21.);
  vec2 g=abs(fract(grid)-.5);
  float windows=glassBand(g.x,.261,dx*scale*3.)*glassBand(g.y,.258,17.*a);
  float lit=step(.48,rand21(floor(grid)+column*.419));
  float cover=1.-smoothstep(.018,.063,max(a,dx*.21));
  vec3 facade=mix(vec3(.058,.128,.187),vec3(.36,.532,.591),daylight);
  if(kind==4.) facade=mix(vec3(.178,.146,.161),vec3(.66,.417,.342),daylight);
  facade+=r*.061-.064*step(.268,fract(x*scale));
  vec3 steel=facade;
  if(storey>=0.) {
    facade+=windows*cover*mix(vec3(.811,.552,.211)*lit,vec3(.108,.167,.17),daylight);
    facade+=.057*(1.-cover)+.061*glassBand(abs(y-top),.007,a);
  }
  if(coast<.5)c=mix(mix(c,steel,crown),facade,tower);
  if(coast>.5){
    float surface=kind==2.?.253:.314;
    float distance=surface-y;
    float inlet=.015*sin(x*5.07)+.018*sin(x*2.92);
    float bank=glassBand(y,surface+.018+inlet,a);
    c=mix(c,hill*vec3(.427,.61,.574),bank);
    vec3 bay=mix(vec3(.031,.175,.243),vec3(.239,.637,.68),daylight);
    bay+=vec3(.157,.197,.176)*exp(-max(0.,distance)*9.);
    float stripe=sin(y*123.+.84*sin(6.71*x+6.73*y)+.62*cos(x*11.87));
    bay+=.091*cover*smoothstep(.477,.962,stripe);
    c=mix(c,bay,glassBand(y,surface,a));
  }
  if(kind==0.||kind==2.||kind==4.){
    float leafline=.113+.033*sin(8.9*x)+.041*cos(6.491*x)+.062*sin(2.04*x)+.016*sin(21.06*x);
    float leaf=glassBand(y,leafline,a*1.56);
    c=mix(c,mix(vec3(.054,.148,.155),vec3(.203,.475,.368),daylight),leaf);
  }
  c=mix(c,horizon,.094+.167*wet);
  // A broad, view-dependent reflection shared by all the panes plus a
  // fine bevel at the perimeter of this pane. No temporal noise.
  float sheen=fract(x*.397-.294*y+.26*dot(eye,vec3(normal.z,0.,-normal.x)));
  float reflected=smoothstep(.551,.607,sheen)*(1.-smoothstep(.79,.877,sheen));
  vec2 edge=.5-abs(q);
  float bead=1.-smoothstep(0.,max(.012,a*1.8),min(edge.x,edge.y));
  return c+vec3(.067,.081,.085)*reflected+vec3(.073,.1,.094)*bead;
}
`
