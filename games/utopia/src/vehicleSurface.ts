// 48 body clearcoat, 49 cast wheel and hardware, 50 rubber and leather, 51 discs,
// 52 smoked glass. The local coordinates travel with the car. The broad
// reflected sky band, on the other hand, moves with the observer.
export const enamelPaint=48, smokedGlass=52
export const trafficShader=`
vec3 autoFinish(inout vec3 a,vec3 p,vec3 q,vec3 n,vec3 eye,vec3 key,
                vec4 id,float daylight,float wetness){
  vec3 reflected=reflect(-eye,n);
  float horizon=smoothstep(-.138,.093,reflected.y);
  float band=exp(-28.*pow(abs(reflected.y-.284),2.));
  float rim=pow(1.-clamp(dot(eye,n),0.,1.),4.);
  float close=1.-smoothstep(3.5,17.,distance(cameraPosition,p));
  float light=.168+.832*daylight;
  vec3 sky=mix(vec3(.091,.113,.146),vec3(.45,.676,.89),horizon);
  vec3 shine=vec3(0.),f0=vec3(.054);
  float rough=.415;
  if(id.x==48.){
    // Millimetre particles use scaled coordinates even on a flat door.
    // A pair of oblique projections keeps each panel free of square cells.
    vec2 tc=vec2(dot(q,vec3(.841,.117,-.528)),dot(q,vec3(.309,-.772,.555)))*1472.;
    float footprint=max(length(dFdx(q)),length(dFdy(q)))*1472.;
    float resolve=1.-smoothstep(.284,1.231,footprint);
    float grains=(hash(floor(tc))-.5)*resolve;
    vec2 relief=vec2(q.x-.612*q.z,q.y+.472*q.z);
    float peel=(noise(relief*2.346)-.5)*(1.-smoothstep(2.037,5.69,footprint));
    a*=.941+.068*horizon+close*(.046*grains+.014*peel);
    rough=.328-.068*wetness+.033*grains+.011*peel;
    f0=mix(vec3(.047),a,.068);
    shine=sky*(.047+.115*rim)+band*(.063+.137*rim)*vec3(.81,.903,1.);
  }else if(id.x==49.){
    rough=.35-.057*wetness;
    if(id.y<-.5){
      float r=length(q.xy);
      float cap=1.-smoothstep(.111,.117,r);
      float fastener=smoothstep(.521,.545,q.z)*smoothstep(.315,.326,r);
      a*=.64+.21*smoothstep(.25,.52,q.z)+.15*smoothstep(.41,.491,r);
      a=mix(a,vec3(.915,.762,.495),max(fastener,cap*smoothstep(.98,1.03,q.z)));
      rough-=.08*fastener;
    }else if(id.y>.5){
      float r=length(q.xy);
      // Recessed spokes, machined rim and a small enamel centre cap.
      float lip=smoothstep(.451,.488,r);
      float tip=smoothstep(.869,1.,q.z);
      float cap=1.-smoothstep(.057,.061,r);
      float stud=1.-smoothstep(.155,.176,r);
      a*=mix(vec3(.17,.223,.276),vec3(.88,.94,.99),.53*tip+.355*lip+.115);
      if(id.y>1.5)a*=.69+.31*lip;
      a=mix(a,vec3(.214,.256,.311),stud*(1.-tip));
      a=mix(a,vec3(.953,.777,.492),stud*smoothstep(1.005,1.017,q.z));
      float body=id.z;
      vec3 color=mod(floor(body/vec3(1024.,32.,1.)),32.)/31.;
      a=mix(a,mix(vec3(.128,.205,.275),color,.762),cap);
      rough-=.062*lip+.046*tip;
      if(r>.429 && q.z>1.001)a*=.174;
    }
    f0=mix(vec3(.146),a,.24);
    shine=sky*(.045+.13*band+.109*rim);
  }else if(id.x==50.&&id.z>=0.){
    // Only pneumatic tyres carry a negative marker. A stationary rubber
    // seal or headrest also has zero angle, even when the wheels roll.
    // Stitches follow the inside of the steering wheel torus. Both
    // stitches and grain fade to leather before the pattern aliases.
    float grain=hash(floor((q.xy+q.zy*vec2(.81,.62))*752.))-.5;
    vec2 density=fwidth(q.xy)*752.;
    a*=1.+.191*grain*(1.-smoothstep(.56,1.83,max(density.x,density.y)));
    if(id.z==1.){
      float tau=6.28318530718;
      float u=atan(q.y,q.x)*132./tau;
      float r=length(q.xy);
      float w=clamp(fwidth(r),.00017,.0025);
      float seam=1.-smoothstep(.00037,.00065+w,abs(r-.095));
      float stitch=(1.-smoothstep(.24,.39,abs(fract(u)-.5)))*(1.-smoothstep(.37,.86,fwidth(u)));
      a=mix(a,vec3(.748,.563,.342),.89*seam*stitch*(1.-step(0.,q.z)));
      a*=1.-.24*(1.-smoothstep(.00039,.00077+w,abs(r-.092)));
    }
    if(id.z==3.||id.z==4.){
      vec2 panel=q.yz;
      float w=max(.00064,length(fwidth(panel)));
      float seam=abs(panel.y)-.356;
      float edge=1.-smoothstep(.006,.014+w,abs(seam));
      float thread=1.-smoothstep(.003,.007+w,abs(seam+.031));
      float along=panel.x*23.5;
      float cut=1.-smoothstep(.268,.391,abs(fract(along)-.5));
      float line=thread*cut*(1.-smoothstep(.011,.029,w));
      a*=1.-.54*edge;
      a=mix(a,vec3(.847,.657,.397),line*.854);
      if(id.z==3.){
        vec2 grid=panel*vec2(38.,30.);
        grid.x+=.5*mod(floor(grid.y),2.);
        float perforation=1.-smoothstep(.092,.193+w*16.,length(fract(grid)-.5));
        float interior=1.-smoothstep(.294,.313,abs(panel.y));
        a*=1.-.511*interior*perforation*(1.-smoothstep(.009,.028,w));
        a*=.961+.048*cos(25.*panel.x+.714*cos(8.*panel.y));
      }
    }
    rough=.583;
    f0=vec3(.038);
    shine=.028*sky*rim;
  }else if(id.x==50.){
    float angle=atan(-q.z,q.x)-id.y;
    float radius=length(q.xz);
    float side=smoothstep(.375,.48,abs(q.y));
    float groove=1.-smoothstep(.471,.493,radius);
    float wave=angle*6.6845076+abs(q.y)*1.41;
    float tread=1.-smoothstep(.035,.155,abs(fract(wave)-.5));
    float visibility=1.-smoothstep(.25,.93,fwidth(wave));
    float piping=1.-smoothstep(.002,.009+fwidth(radius),abs(radius-.392));
    a*=.94+close*side*(.17+.337*piping)-.308*close*(1.-side)*(groove+.98*tread*visibility);
    rough=.757-.175*wetness-.118*side;
    f0=vec3(.027);
    shine=sky*(.01+.052*rim)*side;
  }else if(id.x==51.){
    float r=length(q.xz);
    float arc=atan(-q.z,q.x)-id.y;
    float cut=abs(fract(arc*3.81971863)-.5);
    float holes=(1.-smoothstep(.032,.079,cut))*(1.-smoothstep(.006,.023,abs(r-.346)));
    float visible=1.-smoothstep(.183,.716,fwidth(arc)*3.82);
    float track=smoothstep(.201,.277,r)*(1.-smoothstep(.393,.431,r));
    a*=.422+track*(1.347-.968*visible*holes);
    f0=vec3(.272);
    rough=.551-.147*track;
  }else{
    a*=.789+.24*horizon;
    f0=vec3(.05);
    rough=.253;
    shine=mix(sky,vec3(.87,.937,.949),.64*band)*(.158+.271*rim);
  }
  return light*(shine+finishLobe(n,eye,key,rough,f0,.132));
}
`
