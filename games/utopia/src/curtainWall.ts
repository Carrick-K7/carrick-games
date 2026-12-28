// Recessed office bays and bedroom curtains are reconstructed behind
// the glass in the coordinate frame of the actual glazed surface. The
// surface remains opaque in the depth, shadow and reflection passes.
export const curtainShader=`
float facadeBand(float x,float mid,float halfWidth,float aa){
  return 1.-smoothstep(halfWidth-aa*.47,halfWidth+aa*.63,abs(x-mid));
}
void curtainWall(inout vec3 pig,inout vec3 spec,inout vec3 glow,vec3 n,vec3 view,
                 vec2 g,vec2 win,float panel,float seed,float day,float signU,
                 bool guest,bool door){
  vec2 pixel=max(vec2(.0002),fwidth(g));
  float footprint=max(pixel.x,pixel.y);
  float detail=1.-smoothstep(.035,.176,footprint);
  vec2 uv=(fract(g)-.5)/win+.5;
  vec2 reveal=.5-abs(uv-.5);
  float edge=min(reveal.x,reveal.y);
  vec3 right=signU*normalize(vec3(n.z,0.,-n.x));
  float incidence=clamp(dot(n,view),0.,1.);
  vec2 slope=-vec2(dot(view,right),view.y)/max(.161,incidence);
  // Stop the ray at the back, the dividing wall or the dropped ceiling.
  vec2 limit=mix(uv,1.-uv,step(vec2(0.),slope))/max(abs(slope),vec2(.0001));
  float depth=guest?.43:.59;
  float plane=min(limit.x,limit.y);
  vec2 behind=uv+min(plane,depth)*slope;
  float back=smoothstep(depth-.024,depth+.024,plane);
  float upper=step(0.,slope.y)*step(limit.y,limit.x)*(1.-back);
  float divider=step(limit.x,limit.y)*(1.-back);
  float strip=facadeBand(behind.y,.792,.047,pixel.y+.006);
  float sill=facadeBand(behind.y,.214,.023,pixel.y+.009);
  vec3 pale=vec3(.793,.812,.754);
  vec3 recess=mix(vec3(.17,.235,.297),pale,.213+.142*seed);
  recess*=.57+.46*behind.y;
  recess+=.096*strip-.104*sill;
  recess=mix(recess,vec3(.103,.181,.235),.645*divider);
  recess=mix(recess,pale*.656,upper);
  // The inside of a bay stays still as the eye moves across its glass.
  // Use the back-wall coordinates for a headboard or a desk and screen.
  float blur=clamp(footprint*.58,.003,.041);
  float centre=.28+.44*seed;
  float desk=facadeBand(behind.y,.246,.018,blur);
  float rest=facadeBand(behind.x,centre,.287,blur)*facadeBand(behind.y,.29,.147,blur);
  float screen=facadeBand(behind.x,centre,.113,blur)*facadeBand(behind.y,.394,.084,blur);
  float stem=facadeBand(behind.x,centre,.013,blur)*facadeBand(behind.y,.284,.054,blur);
  float furniture=back*detail*(guest?.42*rest:.54*min(1.,desk+stem+screen));
  recess=mix(recess,guest?vec3(.341,.19,.104):vec3(.054,.097,.13),furniture);
  float cover,litPanel;
  if(guest){
    // Two sets of drapes: the sheer and the folded outer linen.
    vec2 sheet=uv+.054*slope;
    float part=abs(sheet.x-.51)+.049*(sheet.y-.29)*(sheet.y-.29);
    float gap=.106+.308*seed;
    cover=smoothstep(gap-.018,gap+.023,part);
    float fold=.88+.096*cos(78.*sheet.x+1.97*sheet.y)+.047*cos(145.*sheet.x);
    fold=mix(fold,.88,smoothstep(.009,.037,pixel.x));
    recess=mix(recess,vec3(.966,.804,.572)*fold,cover*.811);
    litPanel=1.-cover*(.61-.171*fold);
  }else{
    // A blind hangs from the head, consistently placed per bay.
    vec2 sheet=uv+.035*slope;
    float drop=door?1.29:mix(.45,.98,seed);
    cover=smoothstep(drop-.006-pixel.y,drop+.006+pixel.y,sheet.y);
    float slats=.5+.5*sin(138.*sheet.y+.8*seed);
    slats=mix(slats,.5,smoothstep(.006,.037,pixel.y));
    recess=mix(recess,pale*(.45+.28*slats),cover*.86);
    litPanel=1.-cover*(.337+.323*slats);
  }
  litPanel*=1.-(1.-cover)*furniture;
  float gasket=1.-smoothstep(.004,.023+pixel.x*.4,edge);
  float cap=facadeBand(uv.y,.816,.011,pixel.y+.002)*(door?0.:1.);
  float occlusion=(1.-gasket*.64)*(1.-cap*.71);
  float face=panel*detail;
  float fres=pow(1.-incidence,3.);
  float rim=facadeBand(edge,.029,.006,pixel.x+.003);
  pig=mix(pig,pig*.637+recess*.428,face*day);
  pig*=mix(1.,occlusion,face);
  glow*=mix(1.,occlusion*litPanel*(.86+.14*back),face);
  // The environment and sun come from the same sky used by the world.
  // This is a glazed reflection, not an emissive decal.
  vec3 r=reflect(-view,normalize(n+vec3(.0,.013*(seed-.5),.0)));
  vec3 sky=skyColor(r);
  vec3 reflected=mix(vec3(.096,.206,.254)*(.43+.57*day),sky,smoothstep(-.18,.16,r.y));
  float metal=.061*rim+.135*cap;
  float clear=.145+.267*fres;
  spec=mix(spec,spec*.358+reflected*clear*occlusion+vec3(metal)*(.31+.69*day),panel*(.647+.353*detail));
}
`
