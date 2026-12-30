import * as T from 'three'
import { custom, horizonCanopies, mapCanopies, type Kit } from './kit.ts'
import { terrain } from './terrainLOD.ts'
import { cos, sin, rand, smooth, pi } from './math.ts'

type Peak={ x:number; z:number; h:number; skew:number; spur:number; shoulder:number; bend:number }

// Each watershed is a continuous height field. The major spines slope
// asymmetrically and the same incised fans cross the subsidiary spurs.
function fold(x:number,z:number,layer:number,peaks:Peak[]){
  const u=x+7*sin(.079*z+.032*x)+4*cos(z*.147+x*.04)+1.38*sin(.188*z-.186*x)
  const v=z+10*sin(x*.059+layer)+4*cos(.161*x)+1.4*sin(.41*x-.23*z)
  let height=16+7*sin(.043*u)+7.84*cos(.061*v+.026*u)
  for(const peak of peaks){
    const a=v-peak.z
    if(peak.h<=height)continue
    const d=u-peak.x+peak.skew*a
    if(d*d+a*a>6.25*(peak.h-height)**2)continue
    const rib=d*cos(peak.bend)+a*sin(peak.bend)
    const across=a*cos(peak.bend)-d*sin(peak.bend)
    const pitch=rib>0?peak.spur:1.56-peak.spur
    const notch=1+.229*sin(.151*rib+peak.skew)+.178*cos(across*.077)
    const cone=Math.sqrt((rib*pitch)**2+(across*1.246)**2)
    const edge=Math.max(Math.abs(rib*pitch),Math.abs(across)*1.184)
    const slope=cone*(.71-.214*peak.shoulder)+edge*(.29+.214*peak.shoulder)
    height=Math.max(height,peak.h-slope-.16*Math.abs(across)*(notch-.83))
  }
  const chisel=sin(.19*u+.076*v+1.06*sin(.051*v))
  const channel=Math.abs(chisel+.236*sin(.271*u-.167*v))
  const minor=Math.abs(sin(.29*u-.18*v+.437*chisel))
  const cleft=(1-smooth(channel*4.48))*(1.106+1.921*smooth((height-24)/48))
  const sediment=cos(.36*v+.21*u)*sin(.357*u-.31*v)*.694+1.251*minor
  return height+4.197*channel+sediment-cleft
}
export function snowCover(y:number,ny:number,nz:number,pocket:number,layer:number){
  // Northerly aspects receive less sun; sheltered hollows intercept snow.
  const freeze=smooth((y-41+3.271*layer-6.451*nz+6.22*pocket+10*(ny-.59))/18)
  return freeze*(.052+.948*smooth((ny-.283+.094*pocket-.064*nz)/.454))
}

function peaks(layer:number){
  const width=layer?982:860,depth=layer?264:200
  const r=rand(layer?19284:742)
  const peaks:Peak[]=[]
  for(let j=-9;j<=9;j++)peaks.push({
    x:j*width/20+22*r(),z:49*(r()-.5),
    h:(layer?37:19)+(.5*r()+.25+.25*cos((j+9)*1.81+layer))*(layer?105:64),
    skew:(r()-.5)*.81,spur:.537+.472*r(),shoulder:r(),bend:(r()-.5)*1.36,
  })
  const fine=new T.PlaneGeometry(width,depth,636,176).rotateX(-pi/2)
  const {position:p,uv}=fine.attributes
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), z=p.getZ(i)
    const fade=smooth(Math.min((width*.5-Math.abs(x))/78,(depth*.5-Math.abs(z))/48))
    p.setXYZ(i,x+10*sin(z*.043),fold(x,z,layer,peaks)*fade-6,z+14*sin(x*.028)+9*cos(x*.011+layer))
  }
  fine.computeVertexNormals()
  const n=fine.attributes.normal
  // Signed curvature distinguishes ridgelines and snow trapped in gullies.
  for(let i=0;i<p.count;i++){
    const relief=i<637 || i+637>=p.count || i%637===0 || i%637===636 ? 0
      :(p.getY(i-1)+p.getY(i+1)+p.getY(i-637)+p.getY(i+637))*.25-p.getY(i)
    const pocket=Math.min(1,Math.max(-1,.721*relief))
    uv.setXY(i,snowCover(p.getY(i),n.getY(i),n.getZ(i),pocket,layer),pocket)
  }
  const mid=new T.PlaneGeometry(width,depth,318,88).rotateX(-pi/2)
  for(const name of ['position','normal','uv']){
    const attr=fine.attributes[name],to=mid.attributes[name]
    for(let j=0;j<=88;j++)for(let i=0;i<=318;i++){
      const key=2*(j*637+i)
      if(name==='uv')to.setXY(j*319+i,attr.getX(key),attr.getY(key))
      else to.setXYZ(j*319+i,attr.getX(key),attr.getY(key),attr.getZ(key))
    }
  }
  const id=custom(fine),reduced=terrain(mid)
  horizonCanopies.set(id,reduced)
  mapCanopies.set(id,mapCanopies.get(reduced)!)
  return id
}
const ranges:string[]=[]
export function alpine(k:Kit){
  for(let layer=0;layer<2;layer++){
    const id=ranges[layer]??(ranges[layer]=peaks(layer))
    k.at().add(id,-61,0,-724-137*layer,1,1,1,0xebf4ff,[18,layer])
  }
}

export const snowShader=`
  vec2 st=P.xz+vec2(.28,.41)*P.y;
  float chip=.63*noise(st*.00164)+.37*noise(st*.0079);
  float drift=.526*noise(st*.00037)+.474*chip;
  // Fracture beds dip into the ridge. Use Y in the bedding coordinates
  // so the exposed rock keeps its scale on near-vertical faces as well.
  float pixel=length(fwidth(P));
  float visible=1.-smoothstep(.071,.39,pixel);
  vec2 bed=vec2(.833*P.x+.551*P.z,P.y+.277*P.x-.216*P.z);
  float cut=noise(bed*vec2(.013,.005)+P.z*.0041);
  float talus=noise(vec2(bed.x+.45*bed.y,bed.y-.3*bed.x)*.023+P.z*.0073);
  float stratum=bed.y*.373+1.81*drift+.625*chip+.118*cut;
  float phase=fract(stratum);
  float aa=clamp(fwidth(stratum),.001,.33);
  float seam=1.-smoothstep(.009,.047+aa*.47,min(phase,1.-phase));
  float ledge=visible*(.56+.44*cut)*seam;
  float debris=(cut-.5)*.583+(talus-.5)*.375;
  float exposure=(chip-.47)*.526+.391*(drift-.529)+visible*(debris*.809-.186*ledge);
  float ice=smoothstep(.097,.893,U.x+exposure*sin(3.1415926*U.x));
  ice=mix(ice,smoothstep(.219,.782,ice),visible*.648);
  vec3 stone=mix(vec3(.247,.351,.327),vec3(.354,.401,.483),smoothstep(13.,48.,P.y));
  stone*=.733+.551*chip-.188*U.y;
  vec3 snow=mix(vec3(.757,.846,.939),vec3(.977,.982,1.),clamp(.671*drift+.238+.136*U.y,0.,1.));
  stone*=1.+visible*(.657*debris+.141*(phase-.5))-.393*ledge;
  snow*=1.+visible*(.066*debris-.059*ledge);
  // The upper lip of an eroded seam catches light on the rock while
  // powder fills the same depression at the tops of the gullies.
  vec3 dip=vec3(.277,1.,-.216);
  n=normalize(n+(dip-n*dot(n,dip))*(1.-ice)*(.35*ledge-.19*debris*visible));
  a=mix(stone,snow,ice);
  spec+=gneissFinish(a,n,P,eye,sun,day,wet,(1.-ice)*.5);
  a=mix(a,vec3(.617,.718,.847),.106*V.y);
  soft=mix(.407,.276,visible*(1.-ice));
`
