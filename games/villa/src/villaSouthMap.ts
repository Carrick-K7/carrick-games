import type { VillaMapDrawOptions } from './villaMapUi.js';
import { DATA_FONT, UI_FONT } from './villaTypography.js';
import { GOLF_FIELDS, golfPoint, golfStripe, type GolfOval } from './villaGolfCourse.js';
import { SOUTH_DRIVE, VILLA_CIRCUITS, VILLA_GOLF, type SurveyPoint } from './villaSouth.js';

/** At the junction show both circuits. After entering the grounds fit
 * the selected loop, including its entrance and the driver's position. */
export function drawSouthMap(ctx: CanvasRenderingContext2D, opts: VillaMapDrawOptions) {
  const { position: p, panel, scale: s, compact, zh, dark, yaw } = opts;
  const golf = p.x > 100 && p.z > 500;
  const track = p.x < -1670 ? VILLA_CIRCUITS[0] : p.x < 0 && p.z > 540 ? VILLA_CIRCUITS[1] : undefined;
  const sample = track
    ? [...track.route, track.entry]
    : golf
      ? VILLA_GOLF.flatMap((h) => [h.tee, h.green])
      : [...SOUTH_DRIVE, ...VILLA_CIRCUITS.flatMap((c) => c.route), ...VILLA_GOLF.map((h) => h.green)];
  sample.push(p);
  const x = sample.map((q) => q.x),
    z = sample.map((q) => q.z);
  const west = Math.min(...x) - 100,
    north = Math.min(...z) - 120;
  const width = Math.max(...x) - west + 100,
    depth = Math.max(...z) - north + 90;
  const top = panel.y + (compact ? 59 * s : 131),
    h = Math.max(36, panel.y + panel.h - top - 39 * s),
    w = panel.w - 40 * s;
  const k = Math.min(w / width, h / depth);
  const mx = (q: SurveyPoint) => panel.x + panel.w / 2 + (q.x - west - width / 2) * k;
  const mz = (q: SurveyPoint) => top + h / 2 + (q.z - north - depth / 2) * k;
  const ink = dark ? '#fff1d0' : '#183b33',
    paper = dark ? '#213c32' : '#d8e1ce';
  const line = (path: SurveyPoint[], colour: string, size: number) => {
    ctx.beginPath();
    for (const [i, q] of path.entries())
      if (i === 0) ctx.moveTo(mx(q), mz(q));
      else ctx.lineTo(mx(q), mz(q));
    ctx.strokeStyle = colour;
    ctx.lineWidth = size;
    ctx.stroke();
  };
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(panel.x + 20 * s, top, w, h, 9);
  ctx.clip();
  ctx.fillStyle = paper;
  ctx.fillRect(panel.x, top, panel.w, h);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  line(SOUTH_DRIVE, ink, 1.7 * s);
  for (const c of VILLA_CIRCUITS) {
    line(c.approach, ink, 1.7 * s);
    line(c.route, ink, Math.max(2, c.width * k + 2));
    line(c.route, dark ? '#11281c' : '#faf8e6', Math.max(1, c.width * k));
    ctx.fillStyle = '#b26738';
    const first = c.route[0];
    ctx.fillRect(mx(first) - 3, mz(first) - 3, 6, 6);
  }
  const oval=(o:GolfOval,colour:string)=>{
    ctx.fillStyle=colour;ctx.beginPath();
    ctx.ellipse(mx(o),mz(o),Math.max(1,o.rx*k),Math.max(1,o.rz*k),0,0,2*Math.PI);
    ctx.fill();
  };
  for(const f of GOLF_FIELDS){
    const a=f.tee,b=f.green;
    if(!golf){
      line([a,b],dark?'#62925e':'#89a877',Math.max(1,32*k));
      continue;
    }
    const edge:SurveyPoint[]=[];
    for(const side of [-1,1])for(let i=0;i<=24;i++){
      const t=.07+.92*(side===1?i:24-i)/24,cut=golfStripe(t);
      edge.push(golfPoint(f.hole,cut.x+side*cut.width,t*f.hole.metres));
    }
    ctx.beginPath();
    for(const [i,q] of edge.entries())if(!i)ctx.moveTo(mx(q),mz(q));else ctx.lineTo(mx(q),mz(q));
    ctx.closePath();ctx.fillStyle=dark?'#62925e':'#89a877';ctx.fill();
    if(f.water)oval(f.water,dark?'#68b6cf':'#3d899e');
    for(const sand of f.sand)oval(sand,dark?'#d9bb84':'#f0d49a');
    oval(b,'#48724c');
    ctx.font='500 '+Math.max(10,11*s)+'px '+DATA_FONT;
    ctx.textAlign='center';ctx.fillStyle=ink;
    ctx.fillText(String(f.hole.number),mx(a),mz(a));
  }
  ctx.save();
  ctx.translate(mx(p), mz(p));
  ctx.rotate(-yaw);
  ctx.beginPath();
  ctx.moveTo(0, -11 * s);
  ctx.lineTo(-7 * s, 8 * s);
  ctx.lineTo(0, 5 * s);
  ctx.lineTo(7 * s, 8 * s);
  ctx.closePath();
  ctx.fillStyle = '#d16130';
  ctx.fill();
  ctx.strokeStyle = '#fff7e7';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.save();
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 ' + Math.max(12, 14 * s) + 'px ' + UI_FONT;
  const label = track
    ? (zh ? track.zh : track.name) + '   /   ' + (track.metres / 1000).toFixed(3) + ' km'
    : golf
      ? zh
        ? '南苑高尔夫 · 18 洞    /    标准杆 72    /    6492 m'
        : 'South golf    /    18 holes    /    Par 72    /    6492 m'
      : zh
        ? '西南    纽北 20.832 km    ·    上海 5.451 km            东南    高尔夫 18 洞'
        : 'SW   Nordschleife 20.832 km    ·    Shanghai 5.451 km         SE   Golf 18';
  ctx.fillText(label, panel.x + panel.w / 2, top + h + 18 * s, w);
  ctx.restore();
}
