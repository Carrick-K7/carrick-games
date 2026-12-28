// The original Villa woven cartoons, sampled in [0,1] square coordinates.
const frac=x=>x-Math.floor(x), tri=x=>Math.abs(2*frac(x)-1), s=Math.sin,c=Math.cos,TAU=Math.PI*2;
const flower=(x,y)=>{const t=Math.atan2(y,x);return Math.hypot(x,y)/(.79+.20*c(6*t));};
export function ink(n,x,y){
  const ax=Math.abs(x-.5)*2,ay=Math.abs(y-.5)*2,side=Math.min(x,1-x),end=Math.min(y,1-y),e=Math.min(side,end),along=side<end?y:x;
  if(e<.013)return 1;if(e<.018)return 3;if(e<.023)return 2;
  if(n===3){ // Natural undyed rush-wool: an irregularly grouped stripe and little comb teeth.
    if(side<.034)return 1;
    const a=Math.abs(ay-.735),b=Math.abs(ay-.568);
    if(a<.042)return a<.018?3:2;if(b<.013||Math.abs(ay-.89)<.014)return 4;
    if(ay>.78&&ay<.875)return Math.abs(ay-.797-.046*tri(x*32))<.012?4:2;
    return Math.abs(frac(y*22+.008*s(TAU*x))-.5)<.032?1:0;
  }
  if(e<.034)return 2;
  if(e<.079){ // Sinuous leafy running border between paired hairline guards.
    const p=frac(along*(side<end?30:36)),t=(e-.034)/.045,stem=.5+.25*s(TAU*p);
    if(Math.abs(stem-t)<.065)return 2;
    if(((p-.29)/.14)**2+((t-.30-(p-.29)*.82)/.14)**2<1 || ((p-.75)/.13)**2+((t-.68+(p-.75)*.81)/.14)**2<1)return 4;
    return 3;
  }
  if(e<.087)return 2;if(e<.093)return 1;
  if(n===0){ // The medallion, pendent finials and corner spandrels share slim almond-leaf profiles.
    const theta=Math.atan2((y-.5)*1.09,x-.5),rad=Math.hypot(ax,ay*1.09);
    const med=rad/(.309+.026*c(8*theta)+.019*c(4*theta)+.028*c(2*theta));
    if(med<1.04){
      if(med>.988)return 5;if(med>.915)return 1;if(med>.872)return 2;
      if(med<.45){const f=flower(ax,ay*1.1);return f<.045?3:f<.112?5:4;}
      const fr=med-(.64+.13*c(8*theta));if(Math.abs(fr)<.037)return 2;
      return med>.80?4:3;
    }
    const fin=((ax)/.057)**2+((ay-.405)/.084)**2;
    if(fin<1)return fin<.57?3:2;
    if(ax+ay>1.26+.041*c(20*ax)){const edge=ax+ay-.041*c(20*ax);if(edge<1.285)return 2;if(edge<1.315)return 1;if(edge<1.36)return 4;}
    // Small sprays grow TO the medallion; quiet, many-knot filler, not 40cm square pixel-flowers.
    const row=Math.floor(y*11),u=frac(x*12+(row&1)*.5)-.5,v=frac(y*11)-.5;
    if(flower(u,v*1.22)<.142)return (row&1)?2:4;
    if(Math.abs(u+.055+.22*v)<.024&&v<.04&&v>-.32)return 1;
    if(((u+.135)/.105)**2+((v+.20+.46*(u+.135))/.048)**2<1)return 4;
    return Math.abs(v-.35-.065*s(TAU*u))<.02?1:0;
  }
  if(n===1){ // Paired little buds on a meandering stem, spaced off a staggered loom repeat.
    const row=Math.floor(y*9),u=frac(x*11+(row&1)*.50),v=frac(y*9),stem=.44+.13*s(2.7*v-.3);
    if(v>.09&&v<.77&&Math.abs(u-stem)<.022)return 1;
    if(((u-stem+.080)/.100)**2+((v-.35+.64*(u-stem))/.065)**2<1 || ((u-stem-.103)/.115)**2+((v-.56-.68*(u-stem))/.074)**2<1)return 3;
    const bud=flower(u-stem,(v-.73)*1.05);if(bud<.065)return 4;if(bud<.14)return 5;
    return flower(u-.12,(v-.20)*1.27)<.057?2:0;
  }
  const row=Math.floor((y-.09)*6.2),u=frac((x-.5)*6.1+.5+.5*(row&1))-.5,v=frac((y-.09)*6.2)-.5;
  const dist=Math.abs(u)+Math.abs(v)*.81+.014*c(18*u);if(dist<.062)return 3;if(dist<.215)return row&1?4:2;
  if(dist<.258)return 3;if(dist<.30)return 5;if(Math.abs(Math.abs(v)-.404)<.013)return 1;
  return Math.abs(v)>.422&&Math.abs(u)>.30?2:0;
}
