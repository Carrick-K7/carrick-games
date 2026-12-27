import type { Ink } from './villaDecorArtPrints.js';

function pine(p: Ink,x: number,y: number,s: number,color: string) {
  p.local(x,y,s,s,()=>{
    p.wash(color,'M-3 0L0 -101L3 -1Z');
    for(let j=0;j<16;j++){
      const h = j*4.75-104, w = 3+j*1.24;
      for (const side of [-1,1]) {
        const tip=side*w*(.58+.42*p.random());
        p.wash(color,'M0 '+h+'l'+tip+' '+(.32*w+6)+'l'+(-tip*.39)+' -1l'+(tip*.32)+' 4L0 '+(h+8)+'Z');
      }
    }
  });
}
function flock(p: Ink,x: number,y: number,s: number,ink: string) {
  for (const [dx,dy,r] of [[0,0,1],[37,-17,.66],[76,-25,.4],[-46,-11,.74],[-82,-28,.52]]) {
    p.local(x+dx*s,y+dy*s,s*r,s*r,()=>{
      p.wash(ink,'M-21 -6Q-10 -8 0 0Q8 -10 18 -9Q4 -6 0 4Q-12 -6 -21 -6');
    });
  }
}

export function lake(p: Ink) {
  p.box(p.fade(0,232,'#78a2a4','#d4d6bd','#f8d6a3'),0,0,700,400);
  p.spot('#d96742',476,116,58);
  p.wash('#f4e5be','M323 81L402 78L431 81L519 82L450 85Z M479 105L620 100L541 104Z');
  p.wash('#8aa6a1','M0 125L60 110L132 131L216 82L246 86L328 139L358 131L411 145L482 138L561 174L668 137L710 126V244H0Z');
  p.wash('#527d81','M0 133L80 144L120 137L187 151L256 138L316 167L374 171L485 206L700 162V230H0Z');
  p.wash('#365b60','M0 181L129 154L217 192L318 194L431 219H0Z');
  p.wash('#284849','M700 163L616 189L593 204L514 215H700Z');
  for(let i=0;i<49;i++){
    const u=p.random();
    pine(p,510+u*201,220-u*40,.08+u*(.11+p.random()*.36),'#284849');
  }
  p.box(p.fade(215,400,'#f8dbac','#8aadaa','#38666a'),0,215,700,185);
  for(let j=0;j<91;j++){
    const v=p.random(), y=216+v*176;
    p.box(j%3?'#edf0d6a0':'#315f6580',p.random()*670,y,(.13+p.random())*(46+v*73),.6+v*2.2);
    if(j<56) p.box(j%6?'#ffe7b5':'#e19b58',466+(p.random()-.65)*(29+v*122),y,6+p.random()*65*v,1+v*3);
  }
  p.wash('#203f3f','M0 179L116 193L134 227L206 235L215 241L114 246L0 261Z');
  for(const [x,y,s] of [[148,228,.37],[118,231,.64],[89,228,.9],[48,229,1.36],[17,239,1.22]])pine(p,x,y,s,'#213e40');
  // One small yawl with a raked mast cutting the opening between headlands.
  p.line('#41372b',2,'M375 183L371 274');
  p.wash('#fff3d2','M370 193L367 257L320 255Q351 232 370 193 M378 198L407 258L376 258Z');
  p.wash('#b64e32','M336 261L407 264L396 274L350 273Z');
  p.line('#342e25',3,'M335 261L408 263');
  p.wash('#426b6a','M342 278L392 278L384 281L350 281Z M365 286L373 285L368 303Z');
  flock(p,293,74,.72,'#355759');
  p.wash('#213b3b','M0 296L63 313L135 329L150 352L231 362L289 400H0Z');
  for(let i=0;i<50;i++){
    const x=6+p.random()*204,y=302+x*.37+13*p.random();
    p.line(i%3?'#243f3d':'#bd9b60',1.8,'M'+x+' '+y+'q-1 -24 -15 -34');
  }
}

export function grove(p: Ink) {
  p.box(p.fade(0,614,'#456858','#afae72','#e5bd79','#54664b'),0,0,400,614);
  p.spot('#f6d894',214,293,83);
  for(let i=0;i<47;i++){
    const x=p.random()*400;
    p.line(i%2?'#667753a3':'#f2d69c91',1+p.random()*6,'M'+x+' 0l'+(p.random()-.5)*47+' 390');
  }
  p.wash('#69764d','M0 313L103 351L206 373L291 362L400 296V614H0Z');
  p.wash('#e0b771','M221 373C201 388 326 405 260 430C84 484 229 490 257 520L342 615H22C26 561 212 546 143 507C7 436 266 444 262 411Q249 388 221 373');
  p.wash('#3a5445','M0 382L150 449L80 477L181 529L0 595Z M400 401L333 440L370 470L228 498L400 541Z');
  for(let i=0;i<344;i++) {
    const x=p.random()*400,y=p.random()*336-Math.sin(x*.008)*67;
    p.spot(['#26493f','#415d43','#6c8147','#ba8c36','#e8b14e'][i%5],x,y,5+16*p.random(),3+10*p.random(),x*.19);
  }
  const birch=(x: number,y: number,w: number,lean: number) => p.local(x,y,w/28,y/530,()=>{
    const t = lean*28/w;
    p.wash('#e9d5a7','M-15 0L-12 -160L'+(t-9)+' -550h19L15 0Z');
    p.wash('#8a8767','M6 0L7 -198L'+(t+3)+' -550h7L15 0Z');
    p.line('#d9cba1',5,'M-3 -222L-42 -300L-66 -321M0 -330L41 -370L57 -472');
    p.line('#444737',2,'M-13 -241L-41 -300L-88 -313M34 -364L59 -413');
    for(let j=0;j<27;j++){
      const q=j/27,k=-520*q,side=j%2?-1:1,dx=q*t+side*(13-4*q);
      p.wash('#373f35','M'+dx+' '+k+'l'+(-side*(4+p.random()*14))+' -4l'+(side*7)+' -2L'+dx+' '+(k-9)+'Z');
    }
    p.wash('#353f32','M-21 6L-10 -46L-8 -11L4 -27L2 -5L15 -20L21 7Z');
  });
  for(const args of [[178,376,9,15],[261,373,12,15],[132,402,14,-24],[345,404,15,-19],
    [83,447,21,-54],[287,461,20,-32],[120,510,23,-17],[41,562,44,33],[355,579,39,14]]) birch(args[0],args[1],args[2],args[3]);
  for(let i=0;i<184;i++){
    const x=p.random()*400, y=388+p.random()*225;
    p.spot(i%2?'#d7953a':'#f0c668',x,y,1.5+p.random()*4,1.5,.46*Math.sin(i*3));
  }
  p.wash('#25483b','M400 500L368 535L330 537L284 615H400Z');
  for(const side of [-1,1]) p.local(side===1?0:400,side===1?0:12,side,1,()=>{
    p.line('#333e30',5,'M-10 9Q59 72 128 56M84 57Q112 55 163 24');
    for (let j=0;j<36;j++) {
      const x=p.random()*154,y=53-(x-94)**2*.004+p.random()*35;
      p.spot(['#213e35','#425435','#ba8c36','#ddaa49'][j%4],x,y,8+p.random()*5,5+p.random()*2,x*.16);
    }
  });
}

export function hills(p: Ink) {
  p.box(p.fade(0,320,'#b1c6c7','#f1ead3','#b6cac5'),0,0,820,320);
  p.wash('#a0baba','M0 99L74 74L125 115L183 93L239 117L306 64L331 74L398 46L426 75L513 97L587 61L633 80L664 58L751 108L820 96V226H0Z');
  p.wash('#76979b','M0 51L40 75L63 57L137 128L194 102L256 182L313 133L357 146L381 123L423 149L492 134L526 141L550 110L622 123L700 94L780 149L820 113V227H0Z');
  p.wash('#d2dcd2','M0 112L52 119L137 146L280 152L184 166L92 172L0 159Z M369 119L461 126L513 120L616 130L503 142L355 131Z');
  p.wash(p.fade(77,250,'#406b74','#9db1ac'),'M0 130L56 117L78 148L115 134L166 180L211 155L238 162L268 187L303 181L363 225L391 201L415 197L464 142L490 157L559 125L588 143L659 77L720 87L820 3V285H0Z');
  p.wash('#345c64','M0 112L88 164L112 206L183 174L243 222L330 253L387 263L0 282Z M581 223L599 180L648 164L683 130L716 136L822 65V287H542Z');
  for(let i=0;i<84;i++) {
    const x=p.random()*814, y=180+p.random()*117;
    p.box(i%3?'#f4f0dca8':'#e9e7d586',x,y,26+p.random()*149,.6+p.random()*2);
  }
  p.wash('#d8ded0','M51 251L312 238L409 221L497 224L579 202L722 211L566 223L495 259L344 290Z');
  p.wash('#608383','M632 214L710 211L702 275L580 257L527 251L528 246L568 243L612 223Z');
  for(let i=0;i<36;i++){
    const x=p.random()*111;
    pine(p,599+x,242-x*.25,.09+p.random()*.26,'#527375');
    p.box('#8aaaa4',336+x,252+p.random()*27,12+p.random()*48,1.3);
  }
  p.wash('#284c4e','M820 172L732 202L686 250L627 254L501 320H820Z M0 171L98 221L147 227L176 265L285 283L382 320H0Z');
  for(let i=0;i<16;i++){
    const x=p.random()*209;
    pine(p,x,210+x*.41,.12+p.random()*.37,'#294a4c');
    pine(p,820-x,195+x*.38,.16+p.random()*.5,'#294a4c');
  }
  p.local(568,241,.56,.56,()=>{
    p.box('#fff0cd',-36,-25,77,30);
    p.box('#ba6942',-15,-21,36,26);
    p.wash('#303f3e','M-57 -20L-25 -49H26L56 -20Z M-73 5H57L32 11H-84Z');
  });
  flock(p,482,57,.47,'#4b7074');
}

export function moon(p: Ink) {
  p.box(p.fade(0,500,'#0e283d','#225165','#447980','#163e4a'),0,0,500,500);
  for(let j=0;j<48;j++) p.spot('#f5d29c',p.random()*500,p.random()*262,.5+p.random()*.9);
  p.spot('#f8dfac',311,148,92);
  p.wash('#376674','M0 196L72 217L102 207L153 221L196 216L273 244L368 212L443 238L500 219V288H0Z');
  p.wash('#1c414e','M0 211L110 241L178 274L267 278H0Z M500 221L416 246L377 279H500Z');
  for(let i=0;i<99;i++){
    const y=282+p.random()*212;
    p.box('#75a4a2',p.random()*467,y,10+58*p.random(),.9);
    p.box(i%3?'#f3ce86':'#ba9861',311+(p.random()-.61)*(127+(y-288)*.4),y,4+p.random()*37,.8+2*p.random());
  }
  // A wing pair crosses the warm disc. Curved reed tassels frame the reflection.
  for(const [x,y,s] of [[276,161,1],[192,180,.61],[344,104,.49]]) p.local(x,y,s,s,()=>{
    p.wash('#152e3c','M-45 6L-11 2L-28 -42L-9 -30L7 0L16 -22L48 -23L44 -17L17 -14L8 5L23 3L35 -2L56 2L36 3L18 9L-22 10Z');
  });
  for(let i=0;i<30;i++){
    const right=i%3===1, x=right?480+p.random()*63:p.random()*155-42;
    const y=right?239+p.random()*201:170+p.random()*231, dx=(right?-1:1)*(34+p.random()*96);
    const color=i%5?'#0b313c':'#c79658';
    p.line(color,2.4,'M'+x+' 510Q'+(x+dx*.08)+' '+y+' '+(x+dx)+' '+(y-19));
    p.spot(color,x+dx,y-19,21,3.8,right?.36:-.36);
    p.wash(color,'M'+x+' 494q'+(dx*.72)+' -108 '+(dx*1.4)+' -124q'+(-dx*.65)+' 29 '+(-dx*1.4)+' 141');
  }
}

export function pavilion(p: Ink) {
  p.box(p.fade(0,282,'#79acbe','#ffdfae','#689372'),0,0,420,282);
  for(let j=0;j<69;j++) {
    const x=p.random()*420, y=58+100*p.random();
    p.spot(['#687f46','#476d4f','#a5ab5c','#3c6753'][j%4],x,y,17+p.random()*24,21+p.random()*26);
  }
  p.box('#82a454',0,161,420,75);
  p.box(p.fade(213,282,'#bcd0ac','#538984','#375b58'),0,213,420,69);
  p.wash('#ae9168','M88 181H319L334 199H74Z');
  p.wash('#e8c999','M90 174H315L325 186H80Z');
  for(const x of [112,143,260,293]) {
    p.box('#543724',x,99,12,81);
    p.box('#995c37',x+2,99,4,75);
    p.box('#e7cc99',x-2,174,16,6);
  }
  p.wash('#573926','M85 84H330L311 112H104Z');
  p.wash('#294141','M67 82Q118 92 176 40L235 40Q300 93 345 82Q312 104 204 103Q95 104 67 82');
  p.wash('#446866','M83 85Q182 89 180 39H234Q242 81 329 87Q169 103 83 85');
  for(let i=0;i<17;i++)p.line('#749090',1.1,'M'+(181+i*3.3)+' 44L'+(135+i*9)+' 94');
  p.line('#2d423d',6,'M170 39H242');
  p.line('#d49a55',2,'M95 106H319');
  for(const x of [118,148,262,296]) {
    p.wash('#814b2a','M'+(x-17)+' 110h34l-16 15Z');
    p.box('#ae7743',x-7,161,14,3);
  }
  p.box('#693923',115,142,121,7); p.box('#7b4931',229,142,75,7);
  for(const x of [139,204,277]) p.box('#543923',x,149,6,20);
  p.line('#d9b37d',1.5,'M118 142H299');
  p.wash('#496b52','M84 199H318L368 215L84 212Z');
  for (let j=0;j<89;j++) {
    const x=p.random()*420,y=208+p.random()*69;
    p.box(j%3?'#dad3ad':'#36514c',x,y,2+p.random()*33,1);
  }
  for(const side of [-1,1]) p.local(side===1?0:420,0,side,1,()=>{
    p.wash('#284e3b','M0 282V140L61 192L110 282Z');
    for(let i=0;i<46;i++) {
      const x=p.random()*96,y=155+95*p.random()+x*.34;
      p.spot(i%2?'#507848':'#a2a744',x,y,10,4.4,-.61);
      if(i%3===0)p.spot(i%2?'#fff2c9':'#d96c44',x,y,5);
    }
  });
}
