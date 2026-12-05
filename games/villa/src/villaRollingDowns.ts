import * as THREE from 'three';
import { villaApproachOffset, villaApproachStationAt } from './villaAirportApproachLayout.js';
import { easeDowns as ease, villaFlightGroundHeight, villaGrassTriangleHeight, villaHomeDownsSurvey, villaRegionalGrassSurvey, type VillaGrassSurvey } from './villaDownlandRelief.js';
import { VILLA_ESTATE_BOUNDS } from './villaEstateLayout.js';
import { villaBrookTurfHeight } from './villaBrookLandscape.js';

const b=VILLA_ESTATE_BOUNDS,cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2;
const toe=new THREE.Color(0x536b44).multiply(new THREE.Color(0xaaad8c));
const coolGrass=new THREE.Color(0x627959),ripeGrass=new THREE.Color(0x959f74),straw=new THREE.Color(0xb4ad79);
function seed(i:number,j:number){let n=Math.imul(i,374761393)^Math.imul(j,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;}
function pasture(x:number,z:number){
  const ix=Math.floor(x),iz=Math.floor(z),u=ease(0,1,x-ix),v=ease(0,1,z-iz);
  return (1-v)*((1-u)*seed(ix,iz)+u*seed(ix+1,iz))+v*((1-u)*seed(ix,iz+1)+u*seed(ix+1,iz+1));
}
function pigment(x:number,y:number,z:number,dx:number,dz:number,out:THREE.Color){
  const moisture=pasture((x-.41*z)/38+.14*Math.sin(z/57),(z+.26*x)/31),heads=pasture((x+.58*z)/17-5.8,(z-.48*x)/13+3.1);
  const dry=.16+.43*moisture+.16*heads+.19*ease(3,21,y)+.10*dx-.05*dz;
  return out.copy(coolGrass).lerp(ripeGrass,Math.max(0,Math.min(1,dry)));
}
let regionalRGB:VillaGrassSurvey[]|undefined;
function countyPigments(){
  if(regionalRGB)return regionalRGB;
  const {xs,zs,heights:h}=villaRegionalGrassSurvey(),nx=xs.length,nz=zs.length,ink=new THREE.Color();
  regionalRGB=Array.from({length:3},()=>({xs,zs,heights:new Float32Array(h.length)}));
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const x=xs[i]!,z=zs[j]!,k=j*nx+i,y=h[k]!,l=Math.max(0,i-1),r=Math.min(nx-1,i+1),u=Math.max(0,j-1),d=Math.min(nz-1,j+1);
    const dx=(h[j*nx+r]!-h[j*nx+l]!)/(xs[r]!-xs[l]!),dz=(h[d*nx+i]!-h[u*nx+i]!)/(zs[d]!-zs[u]!);
    // Larger, irregular grazed and hay-cut parcels legible from the air.
    const paddock=seed(Math.floor((x+.24*z+11*Math.sin(z/135))/107),Math.floor((z-.16*x+16*Math.sin(x/183))/74));
    pigment(x,y,z,dx,dz,ink).lerp(straw,(.08+.44*paddock**2)*(1-ease(17,42,y))).lerp(toe,1-ease(326,420,Math.max(Math.abs(x-cx),Math.abs(z-cz))));
    regionalRGB[0]!.heights[k]=ink.r;regionalRGB[1]!.heights[k]=ink.g;regionalRGB[2]!.heights[k]=ink.b;
  }
  return regionalRGB;
}
/** Exact linear vertex pigment interpolated on the native regional triangles.
 * The mountain builder can meet these pastures without a mismatched apron. */
export function villaRegionalGrassColor(x:number,z:number,out:THREE.Color):THREE.Color{
  const c=countyPigments();return out.setRGB(villaGrassTriangleHeight(c[0]!,x,z),villaGrassTriangleHeight(c[1]!,x,z),villaGrassTriangleHeight(c[2]!,x,z));
}
function grassMaterial(){const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.99});m.name='downs / rough meadow grass';return m;}
let valleyNormals:Float32Array|undefined;
/** Finite differences across a whole grid node miss an oblique cut-bank crest
 * on the alternating triangles. Fit each shared grass normal to the actual
 * one-ring of unit faces, including the neighbouring sector at a tile seam. */
function homeMeadowNormals({xs,zs,heights:h}:VillaGrassSurvey){
  if(valleyNormals)return valleyNormals;
  const nx=xs.length,n=new Float32Array(3*h.length);
  for(let j=1;j<zs.length;j++)for(let i=1;i<nx;i++){
    const a=(j-1)*nx+i-1,b=a+1,c=a+nx,d=c+1,w=xs[i]!-xs[i-1]!,l=zs[j]!-zs[j-1]!;
    const face=(u:number,v:number,k:number,dyx:number,dyz:number)=>{const x=-dyx/w,z=-dyz/l,inv=1/Math.hypot(x,1,z);for(const p of [u,v,k]){n[3*p]!+=x*inv;n[3*p+1]!+=inv;n[3*p+2]!+=z*inv;}};
    if((i+j)%2){face(a,c,b,h[b]!-h[a]!,h[c]!-h[a]!);face(b,c,d,h[d]!-h[c]!,h[d]!-h[b]!);}
    else {face(a,d,b,h[b]!-h[a]!,h[d]!-h[b]!);face(a,c,d,h[d]!-h[c]!,h[c]!-h[a]!);}
  }
  for(let k=0;k<n.length;k+=3){const s=1/Math.hypot(n[k]!,n[k+1]!,n[k+2]!);n[k]!*=s;n[k+1]!*=s;n[k+2]!*=s;}return valleyNormals=n;
}
/** Sample the pasture that is actually EXPOSED here (county, home downs, or
 * photographed turf), including its native triangulation and shading normal.
 * A valley toe must not use the dark underlay pigment on a sunlit hillside.
 * Called only when building the fixed alluvial margins. */
export function villaExposedMeadowFinish(x:number,z:number,color:THREE.Color,normal:THREE.Vector3){
  const home=villaHomeDownsSurvey(),region=villaRegionalGrassSurvey(),hy=villaGrassTriangleHeight(home,x,z),ry=villaGrassTriangleHeight(region,x,z),ty=villaBrookTurfHeight(x,z);
  if(ty>=Math.max(hy,ry)){
    const step=.025, gx=villaBrookTurfHeight(x+step,z,true)-villaBrookTurfHeight(x-step,z,true),gz=villaBrookTurfHeight(x,z+step,true)-villaBrookTurfHeight(x,z-step,true);
    color.copy(toe);normal.set(Number.isFinite(gx)?-gx:0,2*step,Number.isFinite(gz)?-gz:0).normalize();return ty;
  }
  const local=hy>ry,{xs,zs,heights:h}=local?home:region,nx=xs.length;
  const bracket=(s:number[],v:number)=>{let lo=0,hi=s.length-1;while(lo+1<hi){const m=(lo+hi)>>>1;if(v<s[m]!)hi=m;else lo=m;}return lo;};
  const i=bracket(xs,x),j=bracket(zs,z),u=(x-xs[i]!)/(xs[i+1]!-xs[i]!),v=(z-zs[j]!)/(zs[j+1]!-zs[j]!);
  const ink=new THREE.Color(),homeN=local?homeMeadowNormals(home):null,county=local?null:countyPigments();color.setRGB(0,0,0);normal.set(0,0,0);
  const point=(i:number,j:number,w:number)=>{
    const k=j*nx+i,l=Math.max(0,i-1),r=Math.min(xs.length-1,i+1),a=Math.max(0,j-1),b=Math.min(zs.length-1,j+1),
      dx=(h[j*nx+r]!-h[j*nx+l]!)/(xs[r]!-xs[l]!),dz=(h[b*nx+i]!-h[a*nx+i]!)/(zs[b]!-zs[a]!);
    if(homeN){pigment(xs[i]!,h[k]!,zs[j]!,dx,dz,ink).lerp(toe,1-ease(-.92,4.9,h[k]!));normal.x+=w*homeN[3*k]!;normal.y+=w*homeN[3*k+1]!;normal.z+=w*homeN[3*k+2]!;}
    else {ink.setRGB(county![0]!.heights[k]!,county![1]!.heights[k]!,county![2]!.heights[k]!);const gain=w/Math.hypot(dx,1,dz);normal.x-=dx*gain;normal.y+=gain;normal.z-=dz*gain;}
    color.r+=w*ink.r;color.g+=w*ink.g;color.b+=w*ink.b;
  };
  if((i+j)%2){if(u+v<=1){point(i,j,1-u-v);point(i+1,j,u);point(i,j+1,v);}else {point(i+1,j+1,u+v-1);point(i+1,j,1-v);point(i,j+1,1-u);}}
  else if(u>=v){point(i,j,1-u);point(i+1,j,u-v);point(i+1,j+1,v);}else {point(i,j,1-v);point(i,j+1,v-u);point(i+1,j+1,u);}
  normal.normalize();return Math.max(hy,ry);
}
/** One indexed opaque mesh per sector. Adjacent sectors evaluate normals from
 * neighbours on BOTH sides, preserving exactly the same lighting at the seam. */
function grassTile(root:THREE.Object3D,material:THREE.MeshStandardMaterial,survey:VillaGrassSurvey,name:string,left:number,right:number,top:number,bottom:number,regional=false){
  const {xs,zs,heights}=survey,nx=xs.length,nz=zs.length;
  const stride=right-left+1,ids=new Int32Array(stride*(bottom-top+1)).fill(-1),cells:number[]=[];
  let count=0;const mark=(k:number)=>{if(ids[k]!<0)ids[k]=count++;};
  for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
    const k=j*nx+i;
    // Only the historical hill overlay is clipped into its matching turf plane.
    // The regional base has every cell, including under the road and runway.
    if(!regional&&Math.max(heights[k]!,heights[k+1]!,heights[k+nx]!,heights[k+nx+1]!)< -1.20)continue;
    const a=(j-top)*stride+i-left;cells.push(a);mark(a);mark(a+1);mark(a+stride);mark(a+stride+1);
  }
  const pos=new THREE.Float32BufferAttribute(3*count,3),norm=new THREE.Float32BufferAttribute(3*count,3),rgb=new THREE.Float32BufferAttribute(3*count,3);
  const indices=new Uint16Array(cells.length*6),ink=new THREE.Color(),county=regional?countyPigments():null;
  for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
    const id=ids[(j-top)*stride+i-left]!;if(id<0)continue;
    const x=xs[i]!,z=zs[j]!,y=heights[j*nx+i]!,l=Math.max(0,i-1),r=Math.min(nx-1,i+1),u=Math.max(0,j-1),d=Math.min(nz-1,j+1);
    const dx=(heights[j*nx+r]!-heights[j*nx+l]!)/(xs[r]!-xs[l]!),dz=(heights[d*nx+i]!-heights[u*nx+i]!)/(zs[d]!-zs[u]!);
    pos.setXYZ(id,x,y,z);
    if(regional){const inv=1/Math.hypot(dx,1,dz);norm.setXYZ(id,-dx*inv,inv,-dz*inv);}
    else {const field=homeMeadowNormals(survey),k=3*(j*nx+i);norm.setXYZ(id,field[k]!,field[k+1]!,field[k+2]!);}
    if(county){const k=j*nx+i;ink.setRGB(county[0]!.heights[k]!,county[1]!.heights[k]!,county[2]!.heights[k]!);}
    else pigment(x,y,z,dx,dz,ink).lerp(toe,1-ease(-.92,4.9,y));
    rgb.setXYZ(id,ink.r,ink.g,ink.b);
  }
  for(let n=0;n<cells.length;n++){
    const k=cells[n]!,a=ids[k]!,b=ids[k+1]!,c=ids[k+stride]!,d=ids[k+stride+1]!,flip=(left+k%stride+top+Math.floor(k/stride))%2,t=6*n;
    indices[t]=a;indices[t+1]=flip?c:d;indices[t+2]=b;indices[t+3]=flip?b:a;indices[t+4]=c;indices[t+5]=d;
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',pos);g.setAttribute('normal',norm);g.setAttribute('color',rgb);g.setIndex(new THREE.BufferAttribute(indices,1));g.computeBoundingBox();g.computeBoundingSphere();
  const mesh=new THREE.Mesh(g,material);mesh.name=name;mesh.matrixAutoUpdate=false;mesh.renderOrder=9000;root.add(mesh);
}
export function addVillaRollingDowns(parent:THREE.Object3D):THREE.Group {
  const root=new THREE.Group();root.name='villa-rolling-downs';parent.add(root);
  const survey=villaHomeDownsSurvey(),{xs,zs}=survey,xm=xs.indexOf(cx),zm=zs.indexOf(cz),lastX=xs.length-1,lastZ=zs.length-1,m=grassMaterial();
  grassTile(root,m,survey,'downs/north-west',0,xm,0,zm);grassTile(root,m,survey,'downs/north-east',xm,lastX,0,zm);
  grassTile(root,m,survey,'downs/south-west',0,xm,zm,lastZ);grassTile(root,m,survey,'downs/south-east',xm,lastX,zm,lastZ);return root;
}
/** Small field-edge coppices give the drive parallax, the farm parcels scale and
 * the pilot a line to follow. Not a wall of billboards or a second forest at home. */
function shelterbelts(root:THREE.Group,mat:THREE.Material){
  const positions:number[]=[],colors:number[]=[],index:number[]=[],tone=new THREE.Color();
  const ring=(x:number,y:number,z:number,rx:number,rz:number,phase:number,hex:number,n=6)=>{
    const first=positions.length/3;tone.setHex(hex);
    for(let j=0;j<n;j++){const a=phase+2*Math.PI*j/n;positions.push(x+rx*Math.cos(a),y,z+rz*Math.sin(a));colors.push(tone.r,tone.g,tone.b);}return first;
  };
  const join=(lo:number,hi:number,n=6)=>{for(let j=0;j<n;j++){const k=(j+1)%n;index.push(lo+j,hi+j,lo+k,lo+k,hi+j,hi+k);}};
  for(const [s,side,width,count] of [[103,-1,29,10],[205,1,41,11],[349,-1,36,8],[443,1,67,16],[577,-1,39,12],[691,1,46,10],[765,-1,53,16],[867,1,31,13],[944,-1,43,8]]){
    for(let j=0;j<count;j++){
      const h=seed(s,j),k=seed(j,s),station=villaApproachStationAt(s+j*(3+1.4*k)),{x,z}=villaApproachOffset(station,side*(width+3.5*Math.sin(j*.48)+4*h));
      const y=villaFlightGroundHeight(x,z),height=3.4+4.6*h,rad=height*(.26+.15*k),a=k*4;
      const foot=ring(x,y-.19,z,.13+.15*h,.14+.12*h,a,0x665d4d),shoulder=ring(x+.16*h,y+.57*height,z,.13,.12,a,0x82715a);join(foot,shoulder);
      for(const hand of [-1,1]){const ox=x+hand*.39*rad,oz=z+.26*hand*k*rad,cy=y+(.50+.12*k-hand*.05)*height,r=rad*(hand>0?.88:.76);
        const low=ring(ox,cy-.21*height,oz,.40*r,.37*r,a,0x455e43),mid=ring(ox,cy+.03*height,oz,r,.91*r,a+.17,hand>0?0x60744b:0x586f4b);
        const tip=ring(ox+.21*r,cy+.43*height,oz-.13*r,.14*r,.12*r,a+.30,hand>0?0x8d975f:0x788c5a);join(low,mid);join(mid,tip);
        for(let n=1;n<5;n++)index.push(tip,tip+n+1,tip+n);
      }
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(index);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  const mesh=new THREE.Mesh(g,mat);mesh.name='regional field-edge coppices';mesh.matrixAutoUpdate=false;root.add(mesh);
}
export function addVillaRegionalGround(parent:THREE.Object3D):THREE.Group {
  const root=new THREE.Group();root.name='villa-regional-ground';parent.add(root);
  const survey=villaRegionalGrassSurvey(),{xs,zs}=survey,m=grassMaterial();
  const xCuts=[0,xs.indexOf(275),xs.indexOf(1115),xs.length-1],zCuts=[0,zs.indexOf(100),zs.length-1];
  for(let j=1;j<zCuts.length;j++)for(let i=1;i<xCuts.length;i++)grassTile(root,m,survey,`region/pasture-${i}-${j}`,xCuts[i-1]!,xCuts[i]!,zCuts[j-1]!,zCuts[j]!,true);
  shelterbelts(root,m);return root;
}
