// Local transport inside the fireplace. Read records in kiln coordinates,
// write linear RGB8 (visible hemisphere, flame penumbra, ember bounce).
#include "atelier-bvh.h"
#include <string>
constexpr int width=4096, samples=256, direct=96;
constexpr float radius=.346f;
static std::vector<Texel> field(width*width);
using RGB=std::array<unsigned char,3>;
static std::vector<RGB> light(width*width,{255,255,0});
static_assert(sizeof(RGB)==3);

static bool raster(const Record &t){
  if(t.a.u<0)return true;
  const auto &a=t.a,&b=t.b,&c=t.c;
  const float k=b.u-a.u,l=b.v-a.v,m=c.u-a.u,n=c.v-a.v;
  const float area=k*n-l*m;
  if(std::abs(area)<1e-14f)return true;
  const int x0=int(width*min(a.u,min(b.u,c.u))),x1=int(width*max(a.u,max(b.u,c.u)));
  const int y0=int(width*min(a.v,min(b.v,c.v))),y1=int(width*max(a.v,max(b.v,c.v)));
  if(x0<0||y0<0||x1>=width||y1>=width)return false;
  for(int j=y0;j<=y1;j++)for(int i=x0;i<=x1;i++){
    const float x=(i+.5f)/width-a.u,y=(j+.5f)/width-a.v;
    const float u=(x*n-y*m)/area, v=(k*y-l*x)/area,w=1-u-v;
    if(min(u,min(v,w))<-.000001f)continue;
    auto &p=field[j*width+i];

    p={a.p*w+b.p*u+c.p*v,unit(a.n*w+b.n*u+c.n*v),int(t.part)};
  }
  return true;
}

static float clamp(float a){return min(1.f,max(0.f,a));}
static unsigned char encode(float f){return static_cast<unsigned char>(std::lround(255.f*clamp(f)));}

int main(int argc,char **argv){
  const bool store=argc==2&&std::string(argv[1])=="--store";
  Tree kiln;
  Record t;
  while(std::fread(&t,sizeof(t),1,stdin)==1){
    if(t.part<1||!raster(t))return 2;
    kiln.stock.push_back({t.a.p,t.b.p,t.c.p,int(t.part)});
  }
  if(std::ferror(stdin)||kiln.stock.empty())return 3;
  int receivers=0;
  for(const auto &p:field)receivers+=p.part>0;
  std::fprintf(stderr,"Kiln: %zu solids, %d receivers. Sampling %d + %d paths.\n",kiln.stock.size(),receivers,samples,store?0:direct);
  if(receivers<(store?10000000:11500000))return 4;
  kiln.split(0,int(kiln.stock.size()));

  std::array<P,samples> hemi;
  std::array<P,direct> disk;
  for(int i=0;i<samples;i++){
    const float z=(i+.5f)/samples,s=std::sqrt(z),a=2.39996323f*i;
    hemi[i]={s*std::cos(a),s*std::sin(a),std::sqrt(1-z)};
  }
  for(int i=0;i<direct;i++){
    const float z=(i+.5f)/direct,s=std::sqrt(z),a=2.39996323f*i;
    disk[i]={s*std::cos(a),s*std::sin(a),0};
  }

  #pragma omp parallel for schedule(dynamic,256)
  for(int k=0;k<width*width;k++){
    const Texel &p=field[k];
    if(!p.part)continue;
    const P n=p.n,x=unit(cross(n,std::abs(n.y)<.85f?P{0,1,0}:P{0,0,1})),y=cross(n,x);
    const float angle=6.283185307f*(mix(k)&65535)/65536.f;
    const float ca=std::cos(angle),sa=std::sin(angle);
    const P u=x*ca+y*sa,v=cross(n,u),start=p.p+n*.000125f;
    float loss=0,bounce=0;
    for(auto q:hemi){
      const P d=u*q.x+v*q.y+n*q.z;
      const Ray r{start,d,{inv(d.x),inv(d.y),inv(d.z)}};
      int material=0;
      const float hit=kiln.distance(0,r,p.part,radius,&material);
      const float f=max(0.f,(hit-.003f)/(radius-.003f));
      const float block=1.f-f*f*(3.f-2.f*f);
      loss+=block;
      if(material>0 && material<=3)bounce+=block;
      else if(material==10||(material>=15&&material<=94))bounce+=block*.30f;
    }
    // Sample an elliptical vertical emitter about the live point light.
    // Attenuation/BRDF are left to the renderer. Estimate the visible
    // fraction, including only front-facing directions in its denominator.
    float flux=0,pass=0;
    if(!store)for(auto q:disk){
      const P centre{.246f*(q.x*ca+q.y*sa),.69f+.119f*(q.y*ca-q.x*sa),.62f};
      const P step=centre-start;
      const float l=std::sqrt(max(1e-10f,dot(step,step)));
      const P d=step*(1.f/l);
      const float weight=dot(n,d);
      if(weight<=0)continue;
      flux+=weight;
      const Ray r{start,d,{inv(d.x),inv(d.y),inv(d.z)}};
      if(kiln.distance(0,r,p.part,l)>=l-.00001f)pass+=weight;
    }
    light[k]={encode(1.f-loss/samples),encode(flux<1e-6f?1.f:pass/flux),encode(bounce/samples)};
  }
  // Fill only the guards. Original samples keep their owner and coverage.
  // Periodic yarn charts use a different solver. These cuts are disjoint.
  std::vector<int> front;
  constexpr int hop[]={1,-1,width,-width};
  for(int k=width+1;k<width*(width-1)-1;k++)if(field[k].part)
    for(int d:hop)if(!field[k+d].part){front.push_back(k);break;}
  for(int i=0;i<28;i++){
    std::vector<int> next;
    for(int k:front)for(int d:hop){
      const int j=k+d;
      if(j<0||j>=width*width||field[j].part||std::abs(k%width-j%width)>1)continue;
      field[j].part=field[k].part;
      light[j]=light[k];
      next.push_back(j);
    }
    front.swap(next);
  }
  auto final=light;
  #pragma omp parallel for schedule(static)
  for(int k=width+1;k<width*(width-1)-1;k++){
    const int part=field[k].part;
    if(!part||k%width==0||k%width==width-1)continue;
    int sum[3]{},n=0;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      const int j=k+x+width*y;
      if(field[j].part!=part)continue;
      const int weight=(2-std::abs(x))*(2-std::abs(y));
      for(int ch=0;ch<3;ch++)sum[ch]+=weight*light[j][ch];
      n+=weight;
    }
    for(int ch=0;ch<3;ch++)final[k][ch]=static_cast<unsigned char>((sum[ch]+n/2)/n);
  }
  if(store){
    // One independent visibility layer for the unlit stack. Non-zero
    // coverage keeps the three shelter channels lossless even in dark slots.
    std::vector<unsigned char> a(final.size());
    for(size_t i=0;i<final.size();i++)a[i]=std::max<unsigned char>(1,final[i][0]);
    return std::fwrite(a.data(),1,a.size(),stdout)==a.size()?0:5;
  }
  return std::fwrite(final.data(),sizeof(RGB),final.size(),stdout)==final.size()?0:5;
}
