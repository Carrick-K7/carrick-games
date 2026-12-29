// Villa's short-range textile visibility. stdio contains triangle records
// (world XYZ, shading normal, dedicated UV for each of three vertices)
// and a part number. No cameras, display colours, or cached test pictures.
#include "atelier-bvh.h"
constexpr int width=4096, tile=512, samples=256;
constexpr float range=.208f;
static std::vector<Texel> field(width*width);
static std::vector<unsigned char> pixels(width*width,255);
static std::array<int,64> chart{};

static bool raster(const Record &t){
  if(t.a.u<0)return true;
  const auto &a=t.a,&b=t.b,&c=t.c;
  const float k=b.u-a.u,l=b.v-a.v,m=c.u-a.u,n=c.v-a.v;
  const float area=k*n-l*m;
  if(std::abs(area)<1e-14f)return true;
  const int x0=int(width*min(a.u,min(b.u,c.u))),x1=int(width*max(a.u,max(b.u,c.u)));
  const int y0=int(width*min(a.v,min(b.v,c.v))),y1=int(width*max(a.v,max(b.v,c.v)));
  if(x0<0||y0<0||x1>=width||y1>=width||x0/tile!=x1/tile||y0/tile!=y1/tile)return false;
  for(int j=y0;j<=y1;j++)for(int i=x0;i<=x1;i++){
    const float x=(i+.5f)/width-a.u,y=(j+.5f)/width-a.v;
    const float u=(x*n-y*m)/area, v=(k*y-l*x)/area,w=1-u-v;
    if(min(u,min(v,w))<-.000001f)continue;
    auto &p=field[j*width+i];
    if(p.part==0)chart[(j/tile)*8+i/tile]++;
    p={a.p*w+b.p*u+c.p*v,unit(a.n*w+b.n*u+c.n*v),int(t.part)};
  }
  return true;
}
int main(){
  Tree bvh;
  Record t;
  while(std::fread(&t,sizeof(t),1,stdin)==1){
    if(t.part<1||!raster(t))return 2;
    bvh.stock.push_back({t.a.p,t.b.p,t.c.p,int(t.part)});
  }
  if(std::ferror(stdin)||bvh.stock.empty())return 3;
  for(int i=0;i<64;++i)if((i==63&&chart[i]!=0)||(i<63&&chart[i]<200000)){
    std::fprintf(stderr,"Incomplete card %d (%d texels)\n",i,chart[i]);return 4;
  }
  // Cull by physical patch before building the acceleration structures.
  // This also removes self hits on the long faces of low-angle folds.
  std::array<Box,63> bounds;
  std::array<Tree,63> trees;
  for(const auto &p:field)if(p.part>0)bounds[p.part-1].add(p.p);
  #pragma omp parallel for schedule(dynamic)
  for(int i=0;i<63;i++){
    auto &tree=trees[i];
    const auto &b=bounds[i];
    for(const Surface &s:bvh.stock){
      if(s.part==i+1)continue;
      const P a=hi(s.a,hi(s.b,s.c)),c=lo(s.a,lo(s.b,s.c));
      if(a.x<b.bot.x-range||a.y<b.bot.y-range||a.z<b.bot.z-range||
         c.x>b.top.x+range||c.y>b.top.y+range||c.z>b.top.z+range)continue;
      tree.stock.push_back(s);
    }
    if(tree.stock.empty())std::abort();
    tree.split(0,int(tree.stock.size()));
  }
  std::fprintf(stderr,"Surveying %zu faces across 63 panels with %d rays per covered texel\n",bvh.stock.size(),samples);
  std::array<P,samples> rays;
  for(int i=0;i<samples;++i){
    const float z=(i+.5f)/samples,s=std::sqrt(z),a=2.39996323f*i;
    rays[i]={s*std::cos(a),s*std::sin(a),std::sqrt(1-z)};
  }
  // Cosine-weighted, spun once per pixel. 0.208 metres is the support
  // radius; larger-scale loss already belongs to the room light field.
  #pragma omp parallel for schedule(dynamic,256)
  for(int k=0;k<width*width;k++){
    const Texel &p=field[k];
    if(!p.part)continue;
    const P n=p.n,x=unit(cross(n,std::abs(n.y)<.85f?P{0,1,0}:P{0,0,1})),y=cross(n,x);
    const float angle=6.283185307f*(mix(k)&65535)/65536.f;
    const P u=x*std::cos(angle)+y*std::sin(angle), v=cross(n,u);
    float loss=0;
    for(auto q:rays){
      const P d=u*q.x+v*q.y+n*q.z;
      const Ray r{p.p+n*.00010f,d,{inv(d.x),inv(d.y),inv(d.z)}};
      const float hit=trees[p.part-1].distance(0,r,p.part,range);
      const float f=max(0.f,(hit-.003f)/(range-.003f));
      loss+=1.f-f*f*(3.f-2.f*f);
    }
    pixels[k]=static_cast<unsigned char>(std::lround(255.f*(1.f-loss/samples)));
  }
  // Extend the boundary to each tile's edge, then apply a sub-texel
  // reconstruction kernel without admitting any neighbouring panel.
  #pragma omp parallel for schedule(static)
  for(int tileId=0;tileId<63;tileId++){
    const int left=(tileId%8)*tile,top=(tileId/8)*tile;
    std::vector<int> tmp(tile*tile);
    int y0=tile,y1=-1;
    for(int j=0;j<tile;j++){
      int i0=tile,i1=-1;
      auto start=(top+j)*width+left;
      for(int i=0;i<tile;i++)if(field[start+i].part){
        i0=min(i,i0);i1=max(i,i1);
      }
      if(i1<0)continue;
      y0=min(j,y0);y1=j;
      for(int i=0;i<tile;i++){
        int a=std::clamp(i,i0,i1);
        if(!field[start+a].part)std::abort();
        tmp[j*tile+i]=pixels[start+a];
      }
    }
    for(int j=0;j<tile;j++)for(int i=0;i<tile;i++){
      int c=0;
      for(int dy=-1;dy<=1;dy++)for(int dx=-1;dx<=1;dx++)
        c+=(dy?1:2)*(dx?1:2)*tmp[std::clamp(j+dy,y0,y1)*tile+std::clamp(i+dx,0,tile-1)];
      pixels[(top+j)*width+left+i]=static_cast<unsigned char>((c+8)/16);
    }
  }
  return std::fwrite(pixels.data(),1,pixels.size(),stdout)==pixels.size()?0:5;
}
