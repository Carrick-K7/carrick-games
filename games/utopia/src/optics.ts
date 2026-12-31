import { seaLevel, coastSpan, coastNorth, coastWest } from './bathymetry.ts'
import { spectrumShader, swellShader } from './waterSpectrum.ts'
import { wakeShader } from './wake.ts'

export const surfaceVertex=`
varying vec3 P;
uniform float time;
${swellShader}
void main(){
 P=(modelMatrix*vec4(position,1.)).xyz;
 P.xz+=.375*floor(cameraPosition.xz/.375+.5);
 float range=length(P.xz-cameraPosition.xz);
 P.y+=(1.-smoothstep(42.,112.,range))*elevation(P.xz);
 gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`

export const surfaceFragment=`
varying vec3 P;
uniform mat4 mirrorPV;
uniform vec2 mirrorClip;
uniform vec4 mirrorStep;
uniform sampler2D reflection,mirrorDepth,coast,bedDepth,bedColour;
uniform vec4 field,bedParams;
uniform float refl;
const float seaY=${seaLevel};
${spectrumShader}
${wakeShader}

vec3 impact(vec2 p,float t,float scatter,float blur){
 vec2 id=floor(p);
 float seed=hash(id);
 float age=fract(t*1.42+31.68*seed);
 vec2 delta=fract(p)-.334-.332*vec2(seed,hash(id+13.31));
 float r=length(delta),radius=.292*sqrt(age);
 float on=smoothstep(seed,seed+.135,scatter)*(1.-age);
 float first=band(r-radius,.021+blur);
 float echo=.51*band(r-radius*.64,.016+blur);
 vec2 normal=delta/max(.012,r)*(first-echo);
 return vec3(normal,first+echo)*on;
}
// Use the measured depth of the reflected object to shorten the optical
// lever near its contact point. All warping is in world space. Turning the
// camera rotates the ripples with the surface, not the screen.
vec3 skyline(vec3 ray,vec3 e,float d,float rough){
 vec4 clip=mirrorPV*vec4(P.x,seaY,P.z,1.);
 vec3 sky=skyColor(ray);
 if(refl<.5||clip.w<.02)return sky;
 vec2 base=clip.xy/clip.w*.5+.5;
 float a=mirrorClip.x,b=mirrorClip.y;
 float hit=texture2D(mirrorDepth,clamp(base,.001,.999)).r;
 float depth=a*b/max(a,b-hit*(b-a));
 float lever=clamp((depth-clip.w)*d/clip.w,0.,.684*d);
 vec3 planar=vec3(e.x,-e.y,e.z);
 vec3 excursion=(ray-planar)*lever*.66;
 vec4 warp=clip+mirrorPV*vec4(excursion,0.);
 // Intersect the new eye ray with the cached object's depth plane.
 // At the waterline the two rays meet. Far objects need the full shift.
 vec2 shift=((base-.5)*mirrorStep.w-.5*mirrorStep.xy)/max(.02,clip.w-mirrorStep.w);
 vec2 q=warp.xy/max(.02,warp.w)*.5+.5+shift*max(0.,1.-clip.w/depth);
 vec2 bound=min(min(q,1.-q),min(base,1.-base));
 float weight=smoothstep(.001,.031,min(bound.x,bound.y));
 vec2 spread=vec2(.71,1.13)*(1.+rough*.72)/vec2(textureSize(reflection,0));
 vec3 colour=texture2D(reflection,q).rgb*.66+
    .17*(texture2D(reflection,q+spread).rgb+texture2D(reflection,q-spread).rgb);
 return mix(sky,colour,weight);
}
vec2 chart(vec2 p,float depth){
 return .5+(p-field.xy-depth*field.zw)*vec2(1.,-1.)*bedParams.x;
}
// Reproject the refracted ray through the oblique chart. Reject samples
// outside the chart or across a depth discontinuity instead of copying
// foreground pixels from above the surface onto the seaward side of a wall.
// Follow a sand bevel across a pixel using the four depth and colour
// taps from the same chart. At silhouettes, keep the fractional weight
// of the front surface but never borrow light from the layer behind it.
vec4 wetEdge(vec2 uv,bool quay,out float weight){
  vec2 pixel=uv*vec2(textureSize(bedDepth,0))-.5;
  ivec2 a=ivec2(floor(pixel));
  vec2 f=fract(pixel);
  ivec2 b=a+ivec2(1,0),c=a+ivec2(0,1),d=a+ivec2(1);
  vec4 z=vec4(texelFetch(bedDepth,a,0).r,texelFetch(bedDepth,b,0).r,
              texelFetch(bedDepth,c,0).r,texelFetch(bedDepth,d,0).r);
  vec4 A=texelFetch(bedColour,a,0),B=texelFetch(bedColour,b,0);
  vec4 C=texelFetch(bedColour,c,0),D=texelFetch(bedColour,d,0);
  vec4 w=vec4(1.-f.x,f.x,1.-f.x,f.x)*vec4(1.-f.y,1.-f.y,f.y,f.y);
  w*=vec4(A.a,B.a,C.a,D.a)*(1.-step(vec4(.9999),z));
  vec4 layer=mix(vec4(1.),z,step(vec4(.00001),w));
  float front=min(min(layer.x,layer.y),min(layer.z,layer.w));
  // Near a vertical face the measured depth of adjacent samples
  // can differ by over two chart texels even on one continuous plane.
  float pitch=1./(bedParams.x*float(textureSize(bedDepth,0).x));
  float rise=quay?max(.064,2.4*pitch):.064;
  w*=1.-smoothstep(vec4(rise),vec4(rise+.092),(z-front)*bedParams.z);
  weight=dot(w,vec4(1.));
  vec3 rgb=A.rgb*w.x+B.rgb*w.y+C.rgb*w.z+D.rgb*w.w;
  return vec4(rgb,dot(z,w))/max(weight,.00001);
}
vec4 seabed(vec2 p,vec2 tilt,float sand,bool quay,out float coverage){
 coverage=0.;
 if(bedParams.w<=0.)return vec4(0.);
 vec2 origin=p+(P.y-seaY)*tilt;
 vec2 uv=chart(origin,0.);
 float depth=0.,border=1.;
 for(int j=0;j<4;j++){
   vec2 rim=min(uv,1.-uv);
   float edge=smoothstep(.004,.118,min(rim.x,rim.y));
   if(edge<=0.)return vec4(0.);
   float raw,valid=1.;
   bool shallows=sand>.52||quay;
   vec3 colour;
   if(shallows){
     vec4 bevel=wetEdge(uv,quay,valid);
     if(valid<.0001)return vec4(0.);
     // Reprojection must not resurrect an isolated fragment at the
     // footprint boundary when the next sample moves back onto land.
     if(quay)border=min(border,smoothstep(0.,.22,valid));
     raw=bevel.a;
     colour=bevel.rgb;
   }else{
     raw=texture2D(bedDepth,uv).r;
     if(raw>=.9999)return vec4(0.);
     colour=texture2D(bedColour,uv).rgb;
   }
   depth=max(sand>.52?-.063:0.,raw*bedParams.z-bedParams.y);
   vec2 next=chart(origin+tilt*depth,depth);
   float residual=length(next-uv)/bedParams.x;
   // A slanted ray crossing a vertical wall can jump back and forth
   // between two depths. Keep the correction inside that interval.
   if(quay && j<3){
     uv=mix(uv,next,.55);
     continue;
   }
   if(residual<.119){
     coverage=bedParams.w*edge*border*valid*(1.-smoothstep(.039,.119,residual));
     // Match the footprint to the nearest depth texel. Bilinear alpha
     // alone would borrow coverage across a rock silhouette.
     if(!shallows){
       coverage*=texelFetch(bedColour,ivec2(uv*vec2(textureSize(bedColour,0))),0).a;
     }
     // Merge with the open-water profile before reaching the far cut.
     coverage*=1.-smoothstep(7.,12.75,depth);
     return vec4(colour,1.+depth);
   }
   uv=next;
 }
 return vec4(0.);
}
// Trace from the apparent bottom back to the sun through the mean
// surface, using the same water/air ratio as the viewing ray. Lateral
// sun travel is bounded even when the sun is low.
vec2 sunlightEntry(vec2 p,vec2 tilt,float depth,float height){
 vec2 floorPoint=p+tilt*max(0.,depth+height);
 vec2 horizontal=.751*sun.xz;
 return floorPoint+depth*horizontal*inversesqrt(1.-dot(horizontal,horizontal));
}
float refractedLight(vec2 q,float pixel){
 // Crests compress the sun image into narrow, intersecting filaments.
 vec3 w=vec3(dot(q,vec2(2.81,4.7)),dot(q,vec2(-4.39,2.54)),dot(q,vec2(7.54,-.97)));
 w+=time*vec3(-1.46,1.237,-1.855);
 vec3 curve=sin(w+1.23*sin(w.yzx*.64)+.54*cos(w.zxy*.79));
 vec3 lens=abs(curve-curve.yzx);
 float line=min(lens.x,min(lens.y,lens.z));
 return exp(-line*line*117.)*(1.-smoothstep(.036,.227,pixel));
}
void main(){
 vec2 p=P.xz;
 vec3 toSea=P-cameraPosition;
 float d=max(.001,length(toSea));
 vec3 e=toSea/d;
 float pixel=max(length(dFdx(p)),length(dFdy(p)));
 float nearW=1.-smoothstep(69.,272.,d);
 vec4 bath=texture2D(coast,(p-vec2(${coastWest}.0,${coastNorth}.0))/${coastSpan}.0);
 float bank=bath.r*25.5,sand=bath.g,rock=bath.b;
 float depth=bath.a*12.75;
 float wall=max(0.,1.-max(sand,rock));
 float stream=wall*smoothstep(.8,4.,bank)*(1.-smoothstep(2.2,4.6,depth));
 float swell=noise(p*vec2(.00141,.00213)+vec2(.00057,-.00031)*time)-.5;
 float ripple=noise(p*vec2(.007,.021)+vec2(-.0011,.0032)*time)-.5;
 float chop=noise(p.yx*vec2(.016,.047)-vec2(.003,.002)*time)-.5;
 float scattered=noise((p+vec2(chop,ripple)*.83)*.014+vec2(.002,.003)*time);
 float fizz=noise((p+vec2(swell,ripple))*.068+vec2(-.0114,.0041)*time);
 float rough=.89+.54*rain+.13*swell;
 vec2 slope=waveGradient(p,pixel,rough*nearW);
 slope+=rough*vec2(.036*chop-.033*ripple+.018*swell,.081*ripple+.043*chop+.026*swell)*(.47+.53*nearW);
 vec3 drops=vec3(0.);
 // The sky also darkens for cloud (.36) and clearing skies (.18).
 // Only falling rain should generate new impacts on the sea surface.
 float falling=smoothstep(.38,1.,rain);
 if(falling>0.&&pixel<.107&&d<106.){
   drops=(impact(p*1.37,time,falling*1.165,pixel*.622)+.71*impact(p.yx*1.83+12.4,time*.89,falling,pixel*.86).yxz)
     *(1.-smoothstep(.014,.102,pixel))*(1.-smoothstep(45.,106.,d));
   slope+=drops.xy*.082;
 }
 vec3 wash=vec3(0.);
 for(int j=0;j<5;j++)wash+=shipWaves(p,j,chop,pixel);
 wash*=1.-max(smoothstep(304.,495.,p.y),smoothstep(462.,687.,-p.x));
 slope+=wash.yz*.061+vec2(chop,ripple)*wash.x*.079;
 vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
 vec3 ray=reflect(e,n);
 float facing=clamp(dot(n,-e),0.,1.);
 float fres=.021+.979*pow(1.-facing,5.);
 vec3 beam=refract(e,n,.751);
 vec2 tilt=beam.xz/max(.1,-beam.y);
 float sh=shadows(P,.56);
 float sunlit=(day+.28*dusk)*(1.-rain*.96)*sh;
 float reef=1.-smoothstep(0.,11.,depth+.343*swell);
 float tidal=1.-smoothstep(0.,8.63,bank+swell);
 vec3 pelagic=mix(vec3(.012,.075,.132),vec3(.024,.275,.418),day);
 vec3 shelf=mix(vec3(.029,.201,.248),mix(vec3(.128,.609,.636),vec3(.349,.819,.716),sand),day);
 shelf=mix(shelf,vec3(.089,.491,.525)*(.31+.69*day),rock*.57);
 shelf=mix(shelf,vec3(.123,.469,.446)*(.31+.69*day),stream*.58);
 vec3 water=mix(pelagic,shelf,.074+.858*reef+.067*tidal);
 water*=1.+swell*.123+nearW*(ripple*.121+chop*.048);
 water=mix(water,haze*.412,rain*.44+.118*dusk);
 float coverage;
 vec4 object=seabed(p,tilt,sand,wall>.84&&bank<1.4,coverage);
 if(object.w>0.){
   depth=mix(depth,max(0.,object.w-1.),coverage);
   float path=max(0.,object.w-1.+P.y-seaY)/max(.35,-beam.y);
   vec3 dye=exp(-path*vec3(.823,.383,.305));
   water=mix(water,object.rgb,.88*dye*coverage);
 }
 // P is where the viewer sees the surface. A pier can shade the sun's
 // entry point on the other side of the ray, or the converse.
 if(pixel<.227&&nearW>0.&&day+.28*dusk>0.){
   vec2 entry=sunlightEntry(p,tilt,depth,P.y-seaY);
   float direct=(day+.28*dusk)*(1.-rain*.96)*shadows(vec3(entry.x,seaY,entry.y),.56);
   float light=refractedLight(entry,pixel);
   water+=vec3(.189,.207,.128)*light*direct*exp(-.37*depth)*nearW*(.51+.49*sand);
 }
 float visibility=clamp(.094+.828*fres+.093*(1.-day)+.04*rain,.052,.94);
 vec3 c=mix(water*(.64+.36*sh),skyline(ray,e,d,rough),visibility);
 float glint=max(0.,dot(ray,sun));
 float gloss=mix(972.,153.,clamp(.78*rain+.57*pixel,0.,1.));
 vec3 gold=mix(vec3(1.,.969,.838),vec3(1.,.605,.284),dusk);
 // Keep narrow glints bright without cutting a flat white patch out of
 // the wave train. Leave dim reflections exact, then roll each channel
 // into the headroom of the display-referred render target.
 vec3 gleam=gold*(pow(glint,gloss)*gloss*.00246+pow(glint,112.)*.397+pow(glint,18.)*.214*dusk)*sunlit;
 vec3 room=max(vec3(.0001),1.-c);
 vec3 knee=min(vec3(.178),room*.39);
 vec3 peak=max(gleam-knee,vec3(0.));
 vec3 span=room-knee;
 c+=min(gleam,knee)+peak*span*inversesqrt(span*span+peak*peak);
 float shore=bank+.341*ripple+.289*swell;
 float phase=dot(p,vec2(.42,.169))-1.87*time+1.43*swell;
 float line=shore+.118*sin(phase);
 float splash=1.-smoothstep(.032,.718+.339*sin(phase),line);
 float surge=band(line-(1.67+1.04*sin(phase*.72)+1.52*swell),.67);
 float sandwash=sand*(.33*splash+.76*surge+.39*band(line-3.71-.64*sin(phase*.62),.46));
 float rockwash=rock*(.9*splash+.41*surge*scattered)*(.71+.32*sin(phase));
 float quays=wall*splash*(.25+.12*sin(phase))*(1.-.54*stream);
 float bubble=smoothstep(.219,.75,.44*fizz+.56*scattered+.11*chop);
 float froth=(sandwash+rockwash+quays+.91*wash.x)*(.143+1.27*bubble)+.216*drops.z;
 c=mix(c,mix(vec3(.142,.303,.39),vec3(.865,.976,.938),day)*(.64+.36*sh),clamp(froth,0.,.952));
 // At the contact line the optical path vanishes. Retain the actual
 // wet sand colour between broken flecks of surface foam. This also
 // prevents a pure cyan stripe at the advancing edge of a crest.
 if(object.w>0.&&sand>.52){
   float film=max(0.,object.w-1.+P.y-seaY)/max(.35,-beam.y);
   // A receding film has no room for a column of bubbles at its
   // advancing edge. Bring back the water response across the run-up.
   float body=smoothstep(.004,.089,film);
   float ground=smoothstep(.52,.95,sand)*coverage*(1.-smoothstep(.012,.124,film));
   c=mix(c,object.rgb,ground*(1.-body*clamp(froth,0.,.952))*(1.-mix(.28,1.,body)*fres));
 }
 float horizon=max(smoothstep(650.,1320.,length(P.xz)),smoothstep(575.,1360.,d-max(abs(cameraPosition.y),vista*.92)*.95));
 gl_FragColor=vec4(mix(mist(c,P),haze,horizon),1.);
}`
