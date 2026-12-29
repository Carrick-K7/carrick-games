// Shared only by Villa's offline irradiance and contact bakes.
// Position coordinates are metres. The first 3 mm share full weight.
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <cstdlib>
#include <vector>

using std::max;
using std::min;
struct P {
  float x,y,z;
  P operator+(P b) const {return {x+b.x,y+b.y,z+b.z};}
  P operator-(P b) const {return {x-b.x,y-b.y,z-b.z};}
  P operator*(float b) const {return {x*b,y*b,z*b};}
  float axis(int i) const {return i==0?x:i==1?y:z;}
};
static float dot(P a,P b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static P cross(P a,P b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static P unit(P a){return a*(1.f/std::sqrt(max(dot(a,a),1e-28f)));}
static P lo(P a,P b){return {min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}
static P hi(P a,P b){return {max(a.x,b.x),max(a.y,b.y),max(a.z,b.z)};}
struct Surface {P a,b,c;int part;};
struct Ray {P p,d,r;};
struct Box {
  P bot{1e15,1e15,1e15},top{-1e15,-1e15,-1e15};
  void add(P a){bot=lo(bot,a);top=hi(top,a);}
  bool hit(const Ray &r,float cutoff) const {
    float near=0,far=cutoff;
    for(int i=0;i<3;++i){
      float a=(bot.axis(i)-r.p.axis(i))*r.r.axis(i);
      float b=(top.axis(i)-r.p.axis(i))*r.r.axis(i);
      near=max(near,min(a,b)); far=min(far,max(a,b));
    }
    return far>=near;
  }
};
struct Node {
  Box box;
  int start=0,end=0,left=-1,right=-1,axis=0,owner=0;
};
struct Tree {
  std::vector<Surface> stock;
  std::vector<Node> nodes;
  int split(int a,int b){
    const int id=int(nodes.size());
    nodes.emplace_back();
    Node n;
    n.start=a;n.end=b;n.owner=stock[a].part;
    for(int j=a;j<b;++j){
      const auto &t=stock[j];
      n.box.add(t.a); n.box.add(t.b); n.box.add(t.c);
      if(n.owner!=t.part)n.owner=-1;
    }
    if(b-a>7){
      const int mid=(a+b)/2;
      const auto size=n.box.top-n.box.bot;
      n.axis=size.x>size.z?(size.x>size.y?0:1):(size.z>size.y?2:1);
      std::nth_element(stock.begin()+a,stock.begin()+mid,stock.begin()+b,[&](auto &u,auto &v){
        return (u.a+u.b+u.c).axis(n.axis)<(v.a+v.b+v.c).axis(n.axis);
      });
      n.left=split(a,mid);n.right=split(mid,b);
    }else{
      for(int j=a;j<b;++j){
        auto &t=stock[j];t.b=t.b-t.a;t.c=t.c-t.a;
      }
    }
    nodes[id]=n;
    return id;
  }
  float distance(int id,const Ray &r,int part,float d,int *owner=nullptr) const {
    const auto &n=nodes[id];
    if(n.owner==part||!n.box.hit(r,d))return d;
    if(n.left>=0){
      const bool plus=r.d.axis(n.axis)>0;
      d=distance(plus?n.left:n.right,r,part,d,owner);
      if(d>.003f)d=distance(plus?n.right:n.left,r,part,d,owner);
      return d;
    }
    for(int i=n.start;i<n.end;i++){
      const Surface &t=stock[i];
      if(t.part==part)continue;
      const P e=r.p-t.a,p=cross(r.d,t.c);
      const float det=dot(t.b,p);
      if(std::abs(det)<1e-12f)continue;
      const float u=dot(e,p)/det;
      if(u<0||u>1)continue;
      const P q=cross(e,t.b);
      const float v=dot(r.d,q)/det;
      if(v<0||u+v>1)continue;
      const float s=dot(t.c,q)/det;
      if(s>0 && s<d){d=s; if(owner)*owner=t.part;}
    }
    return d;
  }
};
struct Texel {P p,n;int part;};
struct Vertex {P p,n;float u,v;};
struct Record {Vertex a,b,c;float part;};
static_assert(sizeof(Record)==25*4);
static float inv(float x){return std::abs(x)>1e-20f?1.f/x:1e20f;}
static uint32_t mix(uint32_t x){
  x^=x>>16;x*=0x7feb352d;x^=x>>15;x*=0x846ca68b;x^=x>>16;return x;
}
