// Per-vertex diffuse occlusion baker. Records arrive in mesh-local positions and radians.
#include <vector>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <algorithm>
#include <cstdlib>
using namespace std;
struct V{
 float a[3];
 float& operator[](int i){return a[i];}
 V operator+(V q) const{return {a[0]+q[0],a[1]+q[1],a[2]+q[2]};}
 V operator-(V q) const{return {a[0]-q[0],a[1]-q[1],a[2]-q[2]};}
 V operator*(float x) const{return {a[0]*x,a[1]*x,a[2]*x};}
 float dot(V q) const{return a[0]*q[0]+a[1]*q[1]+a[2]*q[2];}
 V cross(V q) const{return {a[1]*q[2]-a[2]*q[1],a[2]*q[0]-a[0]*q[2],a[0]*q[1]-a[1]*q[0]};}
 V unit(){return *this*(1.f/max(1.e-12f,sqrtf(dot(*this))));}
};
struct Vert{V p,n;float uv[2],rgb[3];};
struct Face{V a,u,v,center;};
struct Node{V lo,hi;int a,b,l=-1,r=-1;};
vector<Node> nodes;
vector<Face> triangles;
vector<Vert> verts;
int make(int a,int b){
 int j=nodes.size();
 Node n{{1e4,1e4,1e4},{-1e4,-1e4,-1e4},a,b};
 nodes.push_back(n);
 for(int i=a;i<b;i++){
  auto &t=triangles[i];for(int k=0;k<3;k++){n.lo[k]=min(n.lo[k],t.a[k]+min(0.f,min(t.u[k],t.v[k])));n.hi[k]=max(n.hi[k],t.a[k]+max(0.f,max(t.u[k],t.v[k])));}
 }
 if(b-a>6){
  V size=n.hi-n.lo;
  int dim=size[0]>size[1]?0:1;if(size[2]>size[dim])dim=2;
  int mid=(a+b)/2;
  nth_element(triangles.begin()+a,triangles.begin()+mid,triangles.begin()+b,[=](Face x,Face y){return x.center[dim]<y.center[dim];});
  n.l=make(a,mid);n.r=make(mid,b);
 }
 nodes[j]=n;return j;
}
bool blocked(int idx,V from,V d,V inv,float dist){
 const Node &n=nodes[idx];float end=dist,start=0;
 for(int i=0;i<3;i++){
  float a=(n.lo.a[i]-from[i])*inv[i],b=(n.hi.a[i]-from[i])*inv[i];
  end=min(end,max(a,b));start=max(start,min(a,b));
 }
 if(end<start)return false;
 if(n.l>=0)return blocked(n.l,from,d,inv,dist)||blocked(n.r,from,d,inv,dist);
 for(int k=n.a;k<n.b;k++){
  const auto &t=triangles[k];
  V h=d.cross(t.v);float det=t.u.dot(h);
  if(fabsf(det)<1e-12)continue;
  float invd=1.f/det;V s=from-t.a;
  float u=invd*s.dot(h);if(u<0||u>1)continue;
  V q=s.cross(t.u);float v=invd*q.dot(d);
  if(v<0||u+v>1)continue;
  float hit=invd*t.v.dot(q);
  if(hit>0.00012f&&hit<dist)return true;
 }
 return false;
}
int main(int argc,char** argv){
 int n=atoi(argv[1]);float rad=atof(argv[2]);
 unsigned count,nindex;
 while(fread(&count,4,1,stdin)){
  if(!fread(&nindex,4,1,stdin))return 1;
  auto offset=verts.size();verts.resize(offset+count);
  if(fread(&verts[offset],sizeof(Vert),count,stdin)!=count)return 2;
  vector<unsigned> idx(nindex);
  if(fread(idx.data(),4,nindex,stdin)!=nindex)return 3;
  for(int i=0;i<nindex;i+=3){V a=verts[offset+idx[i]].p,b=verts[offset+idx[i+1]].p,c=verts[offset+idx[i+2]].p;triangles.push_back({a,b-a,c-a,(a+b+c)*(1.f/3)});}
 }
 make(0,triangles.size());
 vector<float> out(verts.size());
 vector<V> samples;
 for(int k=0;k<n;k++){float t=(k+.5f)/n,u=k*2.39996f;samples.push_back({cosf(u)*sqrtf(t),sinf(u)*sqrtf(t),sqrtf(1-t)});}
 #pragma omp parallel for schedule(dynamic,128)
 for(size_t i=0;i<verts.size();i++){
  auto &p=verts[i];V from=p.p+p.n*(rad*.008f),z=p.n,x=z.cross(fabsf(z[0])<.8f?V{1,0,0}:V{0,0,1}).unit(),y=z.cross(x);
  int hit=0;
  for(auto s:samples){
   V dir=x*s[0]+y*s[1]+z*s[2],inv={1/(dir[0]+1e-15f),1/(dir[1]+1e-15f),1/(dir[2]+1e-15f)};
   if(blocked(0,from,dir,inv,rad))hit++;
  }
  out[i]=clamp(1.05f-.68f*hit/n,.38f,1.f);
 }
 fwrite(out.data(),4,out.size(),stdout);
}
