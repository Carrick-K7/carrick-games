/** An original travel print on the endpaper of the flight book.
 * It has no dependency on the 3D scene or network. */
export function paintGrandCover(canvas:HTMLCanvasElement,dark:boolean){
  canvas.width=1080;canvas.height=428;
  const c=canvas.getContext('2d');if(!c)return;
  c.scale(2,2);
  const path=(d:string,fill:string|CanvasGradient)=>{c.fillStyle=fill;c.fill(new Path2D(d));};
  const ramp=(y:number,h:number,stops:string[])=>{
    const g=c.createLinearGradient(0,y,0,y+h);
    stops.forEach((colour,i)=>g.addColorStop(i/(stops.length-1),colour));return g;
  };
  c.fillStyle=ramp(0,204,dark?['#0b1a30','#2b4964','#b48382']:['#537f92','#ebbc92','#ffdda7']);
  c.fillRect(0,0,540,214);
  const glow=c.createRadialGradient(126,77,8,126,77,115);
  glow.addColorStop(0,dark?'#ffecb339':'#fff6c991');glow.addColorStop(1,'#fffbd000');
  c.fillStyle=glow;c.fillRect(0,0,245,200);
  c.fillStyle=dark?'#fcf4dc':'#fff1cc';c.beginPath();c.arc(126,77,dark?18:30,0,Math.PI*2);c.fill();
  if(dark)for(let i=0;i<63;i++){
    const x=11+(137*i)%532,y=7+(243*i)%115;
    c.fillStyle=i%7?'#f6eedc91':'#ffedcf';c.fillRect(x,y,.75+i%2*.55,1.1);
  }
  path('M0 90L88 85 159 88 195 88 94 92 0 93ZM240 52L339 48 420 49 377 51Z','#fff4df46');
  path('M0 126L63 100 90 106 121 96 195 111 319 76 363 86 396 76 498 109 540 88V214H0Z',dark?'#405168':'#be8e75');
  path('M0 129L87 112 193 133 302 111 416 135 457 131 540 113V214H0Z',dark?'#2a4258':'#866b61');
  path('M0 143L85 152 151 168 234 163 323 172 422 148 484 162 540 147V214H0Z',dark?'#172f45':'#425c5c');
  path('M0 161 Q88 169 174 194L327 167 391 186 540 162V214H0Z',dark?'#102434':'#253e47');
  for(let i=0;i<70;i++){
    const x=(13+i*43)%540,y=184+13*Math.sin(x*.022)+Math.sin(i)*1.4;
    c.fillStyle=i%4?'#fdd89c99':'#ffeaac';c.fillRect(x,y,1.9,1.25);
  }
  c.save();c.translate(0,3);c.rotate(-.044);
  path('M195 133L334 78 358 77 300 131ZM334 78L341 69 343 69 350 78Z','#7f8f98');
  path('M330 79L355 76 300 126 259 129Z','#c9cbc6');
  path('M367 131L461 56 481 54 452 130Z',ramp(50,86,['#fff4ce','#e8e6d7','#768895']));
  path('M414 105L465 64 474 63 460 91Z','#314657');
  path('M448 84L474 67 471 72Z','#c28e63');
  path('M428 57L510 50 521 52 486 58 457 61Z','#fff1d7');
  path('M429 57L481 55 502 72 491 73Z','#a1adb1');
  path('M369 107Q356 87 341 91L339 115Z','#d8dcd8');
  path('M58 136Q63 131 82 128L119 112Q136 105 164 105L361 105Q383 105 415 111L478 112Q489 115 480 118L398 138Q364 147 313 147H127Q83 147 59 140Q55 138 58 136Z',
    ramp(104,43,['#fffcf3','#fff3d9','#cbccc4','#758493']));
  path('M57 138Q131 137 269 131L388 116 431 114 375 122Q256 139 58 139Z','#9e734e');
  path('M84 128L113 115 123 114 117 124Z M120 124L126 113 138 112 134 123Z M137 122L141 112 149 113 146 121Z','#203449');
  c.lineWidth=1;c.strokeStyle='#bdada0';c.beginPath();c.roundRect(157,111,13,29,4);c.stroke();
  for(let i=0;i<10;i++){
    const x=185+15.85*i;
    c.fillStyle='#b5b1a4';c.beginPath();c.ellipse(x,121,5.9,4.5,-.05,0,Math.PI*2);c.fill();
    c.fillStyle=ramp(117,7,['#2b374c','#638598']);c.beginPath();c.ellipse(x,121,4.7,3.4,-.05,0,Math.PI*2);c.fill();
  }
  path('M252 136L308 131 391 190 363 191 200 142Z',ramp(133,60,['#85949d','#fff3d6','#939ca2']));
  path('M200 142L268 145 363 191Z','#d2d3ca');
  path('M363 191L394 165 396 165 389 190Z','#f4e4cf');
  path('M356 96L383 95 427 107 426 119 387 124 356 124Z',ramp(96,28,['#fffde8','#d9d9d0','#586979']));
  path('M422 107L436 111 435 117 422 120Z','#445a6b');
  c.fillStyle='#aea994';c.beginPath();c.ellipse(356,110,10,14.1,0,0,Math.PI*2);c.fill();
  c.fillStyle='#25374a';c.beginPath();c.ellipse(355,110,7.8,12.1,0,0,Math.PI*2);c.fill();
  c.fillStyle='#93a2ac';c.beginPath();c.arc(355,110,2.5,0,Math.PI*2);c.fill();
  c.restore();
}
