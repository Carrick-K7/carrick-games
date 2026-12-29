/** Compare the fitted-room reflection against the explicit two-eye projection.
 * Run with node tests/with-browser-lock.mjs node games/villa/assets-sources/audit-room-response.mjs
 * The light in the test atlas varies across both axes and every single layer.
 * No network, photography, storage or package changes. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const vite=await createServer({ configFile:false,server:{middlewareMode:true,watch:null,hmr:false,ws:false},
  appType:'custom',optimizeDeps:{noDiscovery:true,include:[]} });
let sites,actual;
try {
  ({ VILLA_RADIANCE_SITES:sites }=await vite.ssrLoadModule('/games/villa/src/villaRadianceSites.ts'));
  ({ VILLA_ROOM_RADIANCE:actual }=await vite.ssrLoadModule('/games/villa/src/villaRadianceShader.ts'));
} finally { await vite.close(); }
assert.equal(sites.length,24);

// Generate the direct reference independently of the runtime's lookup table.
const tuple = (p)=>'vec3('+p.map(x=>x.toFixed(5)).join(',')+')';
function projectionBlocks() {
  const blocks=[];
  for(let i=0;i<sites.length;) {
    const [room,origin,lo,hi]=sites[i];
    let j=i+1;
    while(sites[j]?.[0]===room)j++;
    const next=sites[i+1]?.[1], last=sites[i+2]?.[1];
    const blend=(a,x,b,y)=>`
          second = ${b}; first = ${a};
          alpha = smoothstep(0., 1., (p.x - (${x.toFixed(4)})) / (${(y-x).toFixed(4)}));`;
    const pairs=j-i===1 ? '' : j-i===2 ? blend(i,origin[0],i+1,next[0]) : `
        if (p.x < ${next[0].toFixed(4)}) { ${blend(i,origin[0],i+1,next[0])} }
        else { ${blend(i+1,next[0],i+2,last[0])} }`;
    blocks.push(`if (all(greaterThanEqual(p, ${tuple(lo)} - .012)) && all(lessThanEqual(p, ${tuple(hi)} + .012))) {
        lower = ${tuple(lo)}; upper = ${tuple(hi)};
        first = ${i};${pairs}
      }`);
    i=j;
  }
  return blocks.join(' else ');
}


function section(source,begin,end,replacement){
  const left=source.indexOf(begin),right=source.indexOf(end,left);
  assert(left>=0&&right>left,begin);
  return source.slice(0,left)+replacement+source.slice(right);
}
const eyes=`const vec3 villaViewpoints[${sites.length}] = vec3[${sites.length}](
  ${sites.map(row=>tuple(row[1])).join(',\n  ')}
  );
  `;
const sample=`vec3 villaRoomSample(int index,vec3 hit,vec3 cellA,vec3 cellB,float f) {
    vec2 uv=villaOctEncode(hit-villaViewpoints[index]);
    return mix(villaBandLight(index,villaBand(uv,cellA)),villaBandLight(index,villaBand(uv,cellB)),f);
  }
  `;
const pair=`vec3 light=villaRoomSample(first,hit,a,b,f);
    if(second>=0 && alpha>0.)light=mix(light,villaRoomSample(second,hit,a,b,f),alpha);
    `;
let reference=section(actual,'const vec4 villaViewpoints','vec2 villaOctEncode',eyes);
reference=section(reference,'for(int room=0;','if(first<0)',projectionBlocks()+'\n    ');
reference=section(reference,'int bands =','// Fade through',pair);
reference=reference.replace('vec3 villaReflectedRoom(',sample+'vec3 villaReflectedRoom(');
assert(!reference.includes('villaRoomCount')&&reference.includes('vec3 villaRoomSample('));
const vectors=[];
for(const [i,[room,origin,lo,hi]] of sites.entries()){
  const positions=[origin,lo.map((x,a)=>(x+hi[a])*.5)];
  for(const a of [0,1,2])for(const boundary of [lo,hi])for(const d of [-.013,-.011,0,.011,.013]){
    const p=origin.slice();p[a]=boundary[a]+d;positions.push(p);
  }
  if(sites[i+1]?.[0]===room){
    for(let f=0;f<=32;f++)positions.push([origin[0]+(sites[i+1][1][0]-origin[0])*f/32,...origin.slice(1)]);
  }
  for(const p of positions)for(const r of [0,.04,.1049,.105,.1051,.2249,.225,.29,.4199,.42,.53,.6199,.62,.70,.85,.8699,.87,.94]){
    const k=vectors.length/8;
    vectors.push(...p,r,Math.sin(k*.121),Math.cos(k*.079),Math.cos(k*.187),0);
  }
}
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage();
  const report=await page.evaluate(({actual,reference,sites,vectors})=>{
    const c=document.createElement('canvas'),w=c.width=256,h=c.height=Math.ceil(vectors.length/8/w);
    const gl=c.getContext('webgl2',{antialias:false,alpha:false});
    if(!gl)throw Error('WebGL2 required');
    gl.disable(gl.DITHER);
    function shader(kind,src){
      const s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
      return s;
    }
    function program(optics){
      const p=gl.createProgram();
      gl.attachShader(p,shader(gl.VERTEX_SHADER,`#version 300 es
        void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`));
      gl.attachShader(p,shader(gl.FRAGMENT_SHADER,`#version 300 es
        precision highp float;
        precision highp int;
        #define USE_ENVMAP
        #define STANDARD
        ${optics}
        uniform highp sampler2D samples;
        out vec4 color;
        void main(){
          ivec2 xy=ivec2(gl_FragCoord.xy)*ivec2(2,1);
          vec4 pose=texelFetch(samples,xy,0);
          vec3 ray=normalize(texelFetch(samples,xy+ivec2(1,0),0).xyz);
          vec3 v=villaReflectedRoom(vec3(.14,.08,.11),pose.xyz,ray,pose.w);
          color=vec4(v/(v+vec3(.2)),1.);
        }`));
      gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
      gl.useProgram(p);
      gl.uniform1i(gl.getUniformLocation(p,'samples'),1);
      gl.uniform1i(gl.getUniformLocation(p,'villaRoomAtlas'),0);
      gl.uniform4fv(gl.getUniformLocation(p,'villaLocalSources[0]'),
        new Float32Array(sites.flatMap((_,i)=>[.3+i*.03,1-i*.028,.7,(i%4)*.25])));
      return p;
    }
    const tex=(unit,target,filter)=>{
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(target,gl.createTexture());
      gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,filter);
      gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,filter);
      gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    };
    const input=new Float32Array(w*h*8);
    input.set(vectors);
    tex(1,gl.TEXTURE_2D,gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,2*w,h,0,gl.RGBA,gl.FLOAT,input);
    tex(0,gl.TEXTURE_2D_ARRAY,gl.LINEAR);
    const width=170,height=114,layers=3*sites.length;
    const chart=new Uint8Array(width*height*layers*4);
    for(let k=0;k<layers;k++)for(let v=0;v<height;v++)for(let u=0;u<width;u++){
      const offset=4*((k*height+v)*width+u);
      for(let j=0;j<3;j++)chart[offset+j]=24+(k*(13+2*j)+u*(1+j)+v*3)%77+Math.floor(k/48)*53;
      chart[offset+3]=255;
    }
    gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA8,width,height,layers,0,gl.RGBA,gl.UNSIGNED_BYTE,chart);
    const old=program(reference),next=program(actual);
    const draw=(p,climate)=>{
      gl.useProgram(p);
      gl.uniform4fv(gl.getUniformLocation(p,'villaLocalClimate'),climate);
      gl.drawArrays(gl.TRIANGLES,0,3);
      const pixels=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('GL readback failed');
      return pixels;
    };
    const empty=draw(old,[0,0,0,0]),rows=[];
    for(const climate of [[1,1,1,0],[0,0,0,1],[1,0,0,1],[.45,.8,.42,1],[.19,0,1,1]]){
      const a=draw(old,climate),b=draw(next,climate);
      let affected=0,different=0,peak=0;
      for(let i=0;i<vectors.length/8;i++){
        let delta=0,gain=0;
        for(let j=4*i;j<4*i+3;j++){
          delta=Math.max(delta,Math.abs(a[j]-b[j]));
          gain=Math.max(gain,Math.abs(a[j]-empty[j]));
        }
        if(gain)affected++;
        if(delta)different++;
        peak=Math.max(peak,delta);
      }
      rows.push({climate,affected,different,peak});
    }
    return {rays:vectors.length/8,rows};
  },{actual,reference,sites,vectors});
  console.log(JSON.stringify(report));
  for(const s of report.rows){
    assert.equal(s.different,0);
    if(s.climate[3])assert(s.affected>1000);
    else assert.equal(s.affected,0);
  }
} finally { await browser.close(); }
