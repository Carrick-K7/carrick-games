/** Measure each sample to the nearest point on a triangle. Partition
 * on face centroids and prune with boxes enclosing the entire triangle.
 * This is a sampled maximum, not a continuous Hausdorff bound. */
import assert from 'node:assert/strict';
import { Box3, Triangle, Vector3 } from 'three';

export function makeSurface(g) {
  const p = g.getAttribute('position'), ix = g.index;
  const points = Array.from({length:p.count}, (_,i)=>new Vector3().fromBufferAttribute(p,i));
  const read = i=>points[ix ? ix.getX(i) : i];
  const faces = [];
  for (let i=0; i<(ix?.count ?? points.length); i+=3) {
    const tri = new Triangle(read(i),read(i+1),read(i+2));
    faces.push({tri, mid:tri.getMidpoint(new Vector3())});
  }
  assert(faces.length);
  // Tube tooling can retain a path centre inside every ring. Only
  // the indexed surface is submitted, so sample its referenced vertices.
  if(!ix)return {points,faces};
  const used=new Uint8Array(points.length);
  for(let i=0;i<ix.count;i++)used[ix.getX(i)]=1;
  return {points:points.filter((_,i)=>used[i]),faces};
}

function partition(faces) {
  const box=new Box3();
  for(const {tri} of faces)box.expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c);
  if(faces.length<=12)return {box,faces};
  const extent=box.getSize(new Vector3());
  const axis=extent.x>extent.z?(extent.x>extent.y?'x':'y'):(extent.z>extent.y?'z':'y');
  faces.sort((a,b)=>a.mid[axis]-b.mid[axis]);
  const half=faces.length>>1;
  return {box,left:partition(faces.slice(0,half)),right:partition(faces.slice(half))};
}

export function measure(a,b) {
  const tree=partition(b.faces),projection=new Vector3(),closest=new Vector3(),middle=new Vector3();
  let best,peak=0,count=0,witness;
  function visit(node,x){
    if(node.faces){
      for(const {tri} of node.faces){
        const d=tri.closestPointToPoint(x,projection).distanceTo(x);
        if(d<best){best=d;closest.copy(projection)}
      }
      return;
    }
    const {left,right}=node,l=left.box.distanceToPoint(x),r=right.box.distanceToPoint(x);
    if(l<=r){
      if(l<best)visit(left,x);
      if(r<best)visit(right,x);
    }else{
      if(r<best)visit(right,x);
      if(l<best)visit(left,x);
    }
  }
  function check(x) {
    best=Infinity;
    visit(tree,x);
    assert(Number.isFinite(best));
    count++;
    if(best>peak){peak=best;witness=[x.toArray(),closest.toArray()];}
  }
  for(const x of a.points)check(x);
  for(const {tri,mid} of a.faces){
    check(mid);
    check(middle.lerpVectors(tri.a,tri.b,.5));
    check(middle.lerpVectors(tri.b,tri.c,.5));
    check(middle.lerpVectors(tri.c,tri.a,.5));
  }
  return {samples:count,peak,at:witness};
}
