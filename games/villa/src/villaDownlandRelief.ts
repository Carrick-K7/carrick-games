/** A plan of grass-covered folds. Each stroke surveys one long *open* crest:
 * [across-valley coordinate, transverse breadth, relief in metres] at equally
 * spaced stations along X or Z. Strokes lean into one another at the corners;
 * their shoulders and the saddles between them are parts of ONE height field. */
type Section = readonly [across: number, breadth: number, lift: number];
interface Fold { along: 'x' | 'z'; first: number; step: number; lean: number; sections: Section[] }
const folds: Fold[] = [
  // The west foreground shoulder opens into a combe opposite the terrace,
  // reaches back towards the fence further south, then turns away again.
  { along:'z', first:-150, step:48, lean:-.21, sections:[
    [-112,27,0],[-77,25,5],[-83,24,11],[-85,22,7.5],[-65,20,3.8],[-82,25,6],[-68,24,10],[-97,25,8],[-84,29,5],[-118,30,0],
  ] },
  { along:'z', first:-190, step:51, lean:.17, sections:[
    [-182,40,0],[-153,39,12],[-160,40,22],[-141,38,24],[-150,36,21],[-162,35,10],[-125,39,18],[-138,40,23],[-161,45,11],[-150,47,8],[-161,50,0],
  ] },
  { along:'z', first:-194, step:66, lean:-.15, sections:[
    [-229,46,0],[-220,44,21],[-210,39,18],[-229,41,29],[-204,39,15],[-213,43,24],[-175,42,15],[-191,48,0],
  ] },
  // The north shoulder runs obliquely behind the stream, low in its middle;
  // a much broader, skewed divide comes through the opening, not on top of it.
  { along:'x', first:-224, step:43, lean:-.18, sections:[
    [-112,27,0],[-130,28,4],[-108,28,6],[-80,27,9],[-91,24,7],[-105,21,5.8],[-90,24,9],[-116,29,11],[-112,24,6],[-125,29,4],[-119,30,7],[-136,32,0],
  ] },
  { along:'x', first:-250, step:50, lean:.20, sections:[
    [-159,44,0],[-177,41,14],[-153,37,20],[-163,37,26],[-185,44,17],[-153,35,14],[-157,38,24],[-181,47,21],[-160,42,12],[-144,38,14],[-166,42,0],
  ] },
  // On the east the nearest backslopes are BEHIND the airfield. Their long
  // southern limb sweeps west towards the outside of the airport road's bend.
  { along:'z', first:-173, step:47, lean:-.22, sections:[
    [204,32,0],[199,27,8],[197,24,6],[188,21,11],[200,23,8],[189,25,13],[202,27,8],[151,29,7],[144,27,10],[178,33,6],[161,39,0],
  ] },
  { along:'z', first:-207, step:56, lean:.22, sections:[
    [259,45,0],[230,42,13],[242,38,22],[262,40,20],[246,35,19],[257,40,24],[226,37,15],[247,45,21],[218,39,17],[235,45,10],[226,49,0],
  ] },
  // The south view looks across the grain. A low finger projects from the
  // south-west; the high ground behind it moves further away to the east.
  { along:'x', first:-193, step:46, lean:.19, sections:[
    [218,28,0],[229,29,5],[216,25,7],[192,27,11],[219,21,5],[247,22,7],[256,22,9],[219,27,12],[207,29,8],[226,31,5],[238,35,0],
  ] },
  { along:'x', first:-230, step:50, lean:-.19, sections:[
    [272,40,0],[251,40,12],[267,38,17],[279,44,22],[270,34,13],[292,36,19],[309,39,23],[298,45,13],[257,39,16],[275,42,19],[299,46,0],
  ] },
  { along:'x', first:-234, step:70, lean:.13, sections:[
    [333,51,0],[324,49,15],[314,46,22],[345,49,29],[350,46,19],[344,49,25],[318,46,13],[349,52,0],
  ] },
];

/** Uniform cubic B-splines give both the plan and section a continuous tangent
 * and curvature. Evaluate each longitudinal station just once, not again for
 * every vertex across the same fold. The survey is discarded after meshing. */
function section(f: Fold, along: number): Section | undefined {
  const u = (along-f.first)/f.step, last = f.sections.length-1;
  if (u<=-1 || u>=last+1) return;
  const i=Math.floor(u), t=u-i, v=1-t;
  const a=f.sections[Math.max(0,i-1)]!, b=f.sections[Math.max(0,i)]!;
  const c=f.sections[Math.min(last,i+1)]!, d=f.sections[Math.min(last,i+2)]!;
  const wa=v*v*v/6, wb=(4-6*t*t+3*t*t*t)/6, wc=(4-6*v*v+3*v*v*v)/6, wd=t*t*t/6;
  return [wa*a[0]+wb*b[0]+wc*c[0]+wd*d[0], wa*a[1]+wb*b[1]+wc*c[1]+wd*d[1], wa*a[2]+wb*b[2]+wc*c[2]+wd*d[2]];
}
export function downlandSurvey(xs: readonly number[], zs: readonly number[]) {
  const cuts=folds.map(f=>({east:f.along==='x', lean:f.lean, rows:(f.along==='x' ? xs : zs).map(s=>section(f,s))}));
  return (i: number, j: number) => {
    const x=xs[i]!, z=zs[j]!, foot=1.8+.83*Math.sin(x/43+z/57+.84*Math.sin(z/68))+.56*Math.cos(z/33-x/59);
    let relief=0;
    for (const f of cuts) {
      const row=f.rows[f.east ? i : j]; if (!row) continue;
      let s=((f.east ? z : x)-row[0])/row[1];
      if (Math.abs(s)>4.6) continue; // Sub-millimetric tails do not contribute to the skyline.
      s *= 1+f.lean*s/Math.sqrt(1+s*s);
      const h=row[2]*Math.exp(-s*s); relief+=h*h*h;
    }
    // Soft union, not addition: intersecting toes do not fill up their valley
    // or produce a pointed summit. Two shallow sheltered vales bend BETWEEN
    // the longer crests where the road and airfield open onto the downs.
    const east=(x-(222+.035*z+6*Math.sin(z/51-.6)))/17, eastRun=(z-22)/153;
    const south=(z-(263+.094*x+7*Math.sin(x/56-.72)))/19, southRun=(x-32)/147;
    const swale=.54*Math.exp(-east*east-eastRun**4)+.48*Math.exp(-south*south-southRun**4);
    return foot+Math.cbrt(relief)*(1-Math.min(.72,swale));
  };
}
