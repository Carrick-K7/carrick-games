/** Offline supplementary fitting study, NOT a Villa/WebGL frame. Rasterize the two actual mesh
 * buffers/UVs with neutral clay lighting, normal 64° optics and the real software target sizes.
 * node --experimental-transform-types games/villa/tests/villaLandingLibraryStudy.mjs <ignored-output-dir>
 * Game art acceptance still uses a frozen release, room lighting, walked cameras and native E/Use. */
import { registerHooks } from 'node:module';
import { mkdir,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { crc32,deflateSync } from 'node:zlib';
import * as THREE from 'three';
if(!process.argv[2])throw Error('Supply a study output directory');
registerHooks({resolve(id,ctx,next){try{return next(id,ctx);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&id.startsWith('.')&&id.endsWith('.js'))return next(id.slice(0,-3)+'.ts',ctx);throw e;}}});
const {createVillaLandingLibrary}=await import('../src/villaLandingLibrary.ts');
const {VILLA_LANDING_SHELVES:catalog,landingShelfPoint}=await import('../src/villaLandingLibraryData.ts');
const scene=new THREE.Scene(),{root}=createVillaLandingLibrary(scene), output=process.argv[2];await mkdir(output,{recursive:true});
const photo=(s,u,y,v)=>Object.values(landingShelfPoint(s,u,y,v));
const p=catalog['landing-shelf-verse'],f=catalog['landing-shelf-field'];
const shots=[['presses-from-stair',[2.06,5.25,.83],[6.82,4.77,3.42],640,360],
  ['verse-standing',photo(p,0,1.65,.82),photo(p,.0,1.30,.145),640,360],
  ['field-standing',photo(f,0,1.65,.89),photo(f,.0,1.00,.145),640,360],
  ['verse-spines-320-phone',photo(p,-.35,1.65,.55),photo(p,-.35,1.31,.164),176,312],
  ['field-spines-320-phone',photo(f,.205,.90,.57),photo(f,.205,.968,.175),176,312]];
function png(data,w,h){
  const chunk=(name,body)=>{const hdr=Buffer.alloc(8),tag=Buffer.from(name);hdr.writeUInt32BE(body.length);tag.copy(hdr,4);const c=Buffer.alloc(4);c.writeUInt32BE(crc32(body,crc32(tag)));return Buffer.concat([hdr,body,c]);};
  const hdr=Buffer.alloc(13);hdr.writeUInt32BE(w);hdr.writeUInt32BE(h,4);hdr[8]=8;hdr[9]=2;
  const raw=Buffer.alloc(h*(1+3*w));for(let i=0;i<h;i++)raw.set(data.subarray(i*w*3,(i+1)*w*3),i*(1+w*3)+1);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
function raster(eye,at,w,h){
  const scale=2,W=w*scale,H=h*scale,depth=new Float64Array(W*H),image=new Uint8Array(W*H*3);image.fill(215);
  const camera=new THREE.PerspectiveCamera(64,w/h,.065,1020);camera.position.set(...eye);camera.lookAt(...at);camera.updateMatrixWorld();
  const view=camera.matrixWorldInverse, m=camera.projectionMatrix.elements,v=new THREE.Vector3(),sun=new THREE.Vector3(-.43,.82,-.38).normalize();
  for(const mesh of root.children){
    const g=mesh.geometry,pos=g.getAttribute('position'),uv=g.getAttribute('uv'),norm=g.getAttribute('normal'),grain=g.getAttribute('color'),tex=mesh.material.map?.image;
    for(let i=0;i<pos.count;i+=3){
      v.fromBufferAttribute(norm,i);const nx=v.x,ny=v.y,nz=v.z,N=v.dot(sun);v.fromBufferAttribute(pos,i);
      if((eye[0]-v.x)*nx+(eye[1]-v.y)*ny+(eye[2]-v.z)*nz<=0)continue;
      const q=[];for(let j=0;j<3;j++){
        v.fromBufferAttribute(pos,i+j).applyMatrix4(view);const z=-1/v.z;
        if(z<=0||z>1/.065)break;q.push([(v.x*m[0]*z+1)*W/2,(1-v.y*m[5]*z)*H/2,z,uv.getX(i+j)*z,uv.getY(i+j)*z]);
      }
      if(q.length!==3)continue;const [a,b,c]=q,det=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);if(Math.abs(det)<.0001)continue;
      const colour=grain?[176*grain.getX(i)**.45,141*grain.getY(i)**.45,106*grain.getZ(i)**.45]:null;
      const left=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),right=Math.min(W-1,Math.ceil(Math.max(a[0],b[0],c[0])));
      const top=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),bottom=Math.min(H-1,Math.ceil(Math.max(a[1],b[1],c[1])));
      const light=.80+.20*Math.max(0,N);
      for(let sy=top;sy<=bottom;sy++)for(let sx=left;sx<=right;sx++){
        const x=sx+.5-a[0],y=sy+.5-a[1],s=(x*(c[1]-a[1])-y*(c[0]-a[0]))/det,t=((b[0]-a[0])*y-(b[1]-a[1])*x)/det,r=1-s-t;
        if(Math.min(r,s,t)<0)continue;const z=a[2]*r+b[2]*s+c[2]*t,n=sy*W+sx;if(z<=depth[n])continue;depth[n]=z;
        if(colour){for(let k=0;k<3;k++)image[n*3+k]=colour[k]*light;continue;}
        const u=Math.max(0,Math.min(tex.width-1.001,(a[3]*r+b[3]*s+c[3]*t)*tex.width/z-.5)),v=Math.max(0,Math.min(tex.height-1.001,(a[4]*r+b[4]*s+c[4]*t)*tex.height/z-.5));
        const ix=Math.floor(u),iy=Math.floor(v),dx=u-ix,dy=v-iy,j=4*(iy*tex.width+ix),row=4*tex.width;
        for(let k=0;k<3;k++)image[n*3+k]=light*((1-dy)*(tex.data[j+k]*(1-dx)+tex.data[j+4+k]*dx)+dy*(tex.data[j+row+k]*(1-dx)+tex.data[j+row+4+k]*dx));
      }
    }
  }
  const out=new Uint8Array(3*w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let k=0;k<3;k++){
    const j=3*((y*2)*W+x*2)+k;out[3*(y*w+x)+k]=(image[j]+image[j+3]+image[j+3*W]+image[j+3*W+3]+2)/4;
  }
  return png(out,w,h);
}
for(const [id,eye,at,w,h] of shots){await writeFile(join(output,id+'.png'),raster(eye,at,w,h));console.log(id,w,h,JSON.stringify({eye,at}));}
