import type { GachaItem } from './gachaData';

type Point = [number, number];
const outlines: Record<GachaItem['cut'], Point[]> = {
  brilliant: [[-56,-58],[56,-58],[99,-14],[0,77],[-99,-14]],
  octagon: [[-54,-80],[54,-80],[76,-56],[76,56],[54,80],[-54,80],[-76,56],[-76,-56]],
  kite: [[0,-93],[74,-9],[0,91],[-74,-9]],
  oval: Array.from({length:16}, (_,i) => [Math.cos(i*Math.PI/8)*69,Math.sin(i*Math.PI/8)*86]),
  pear: [[0,-98],[47,-33],[67,6],[66,41],[42,73],[0,85],[-42,73],[-66,41],[-67,6],[-47,-33]],
};

// The same faceted stone is painted into the reel sprite and result canvas.
export function drawGem(c: CanvasRenderingContext2D, item: GachaItem, x: number, y: number, w: number, h: number) {
  c.save();
  c.translate(x, y);
  const scale = Math.max(.01, Math.min(w / 212, h / 200));
  c.scale(scale, scale);
  const hue = item.hue;
  const tint = (l: number, shift = 0) => `hsl(${hue + shift} 86% ${l}%)`;
  const polygon = (points: Point[], fill: string | CanvasGradient, edge = '#ffffff44') => {
    c.beginPath();
    points.forEach(([px,py],i) => i ? c.lineTo(px,py) : c.moveTo(px,py));
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    c.strokeStyle = edge;
    c.lineWidth = .85;
    c.stroke();
  };
  const rim = outlines[item.cut];
  const table: Point[] = rim.map(([px,py]) => [px*.53,py*.51-6]);
  c.shadowBlur = 20;
  c.shadowColor = tint(50);
  polygon(rim,tint(28));
  c.shadowBlur = 0;
  let glint: Point = [0,0];
  for (let i=0;i<rim.length;i++) {
    const next = (i+1)%rim.length;
    const a=rim[i], b=rim[next], p=table[i], q=table[next];
    const middle: Point = [(a[0]+b[0])*.5,(a[1]+b[1])*.5];
    if (p[0]+p[1]<glint[0]+glint[1]) glint=p;
    const strength = a[0]+a[1]<0 ? 18 : 0;
    polygon([a,middle,p],tint(27+strength+(i%3)*10,9));
    polygon([middle,b,q],tint(66+strength-(i%3)*12,-12));
    polygon([middle,q,p],tint(i%2 ? 18+strength : 78+strength,5));
    polygon([p,q,[8,11]],tint(i%2 ? 63+strength : 23+strength,-8));
  }
  const glow = c.createLinearGradient(-10,-44,12,45);
  glow.addColorStop(0,'#ffffffc4');
  glow.addColorStop(.47,'#ffffff18');
  glow.addColorStop(.48,'#08082644');
  glow.addColorStop(1,'#ffffff8c');
  polygon(table,glow,'#ffffffbb');
  c.translate(...glint);
  c.shadowBlur = 9;
  c.shadowColor = '#fff';
  polygon([[0,-26],[3,-3],[19,0],[3,3],[0,26],[-3,3],[-19,0],[-3,-3]],'#fff');
  c.restore();
}
