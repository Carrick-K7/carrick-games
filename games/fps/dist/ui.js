const glyphs={
 level:'<path d="M4 20v-6m7 6V9m7 11V4" stroke-width="3.5"/>',
 tuning:'<path d="M2 6h3m5 0h12M2 12h12m5 0h3M2 18h5m5 0h10"/><circle cx="7.5" cy="6" r="2.3"/><circle cx="16.5" cy="12" r="2.3"/><circle cx="9.5" cy="18" r="2.3"/>',
 volume:'<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M16 8a6 6 0 010 8m3-11a10 10 0 010 14"/>',
 mute:'<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="m16 9 6 6m0-6-6 6"/>',
 settings:'<path d="m10 2-.6 2.5L7.5 5.6 5 5l-2 3.5 1.9 1.8v3.4L3 15.5 5 19l2.5-.6 1.9 1.1L10 22h4l.6-2.5 1.9-1.1 2.5.6 2-3.5-1.9-1.8v-3.4L21 8.5 19 5l-2.5.6-1.9-1.1L14 2Z"/><circle cx="12" cy="12" r="3.4"/>',
 expand:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
 pin:'<path d="M12 22S4.6 14 4.6 9.6a7.4 7.4 0 0114.8 0C19.4 14 12 22 12 22Z"/><circle cx="12" cy="9.5" r="2.45"/>',
 people:'<circle cx="9.2" cy="8" r="3.6"/><path d="M2 20v-1.6c0-5.7 14.4-5.7 14.4 0V20M16 5a3.5 3.5 0 010 6.6m2 3q4 1 4 5.4"/>',
 mode:'<path d="m3 10 9-6 9 6m-18 5 9-6 9 6m-18 5 9-6 9 6" stroke-width="2.6"/>',
 map:'<path d="M2 6 9 3l6 3 7-3v15l-7 3-6-3-7 3zm7-3v15m6-12v15"/>',
 enter:'<path d="M21 5v10H3m5-5-5 5 5 5" stroke-width="2"/>',
 keyboard:'<rect x="1" y="5" width="22" height="14" rx="2"/><path d="M4 9h2m2 0h2m2 0h2m2 0h3M4 12h2m2 0h2m2 0h2m2 0h3M7 15h10"/>',
 caret:'<path d="m6 14 6-6 6 6" stroke-width="2.2"/>',
 cross:'<circle cx="12" cy="12" r="8"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/><circle cx="12" cy="12" r="1"/>',
 rank:'<path fill="#ffc33b" stroke="none" d="m1 9 11-7 11 7v4L12 6 1 13zm0 6 11-7 11 7v4l-11-7-11 7zm5 3 6-4 6 4-6 4z"/>',
 edit:'<path d="m4 15 12-12 5 5-12 12-6 1zm9-9 5 5"/>',
 close:'<path d="m5 5 14 14M19 5 5 19"/>',
 check:'<path d="m3 12 6 6 12-12" stroke-width="2.5"/>',
 flag:'<path d="M5 22V3c6-3 9 3 15 .5V15c-6 3-9-3-15 0"/>'
};
export const icon=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">'+glyphs[name]+'</svg>';
// One set of bespoke, high-contrast silhouettes for the lobby, badges and deployment.
export const badges={
 0:'M5 36H43L54 30H66V25H72V30H111L121 33H162V37H190V27H196L200 37H214V34H228V44H166L154 49H117Q120 63 133 68L123 77Q103 69 102 48H72L63 70H54L58 48H42L10 62H5Z M72 48V55H91V48H87V52H76V48Z',
 1:'M9 38L55 34L72 29H87V24H93V29H170V26H177V30H209V34H221V43H113L83 49L70 47L58 56H51L54 48L12 67H9Z M109 40A17 17 0 1 1 108.9 40 M109 45A12 12 0 1 0 109.1 45 M109 48A9 9 0 1 1 108.9 48',
 2:'M5 31H43V35H58L66 31H150L164 36H207V33H230V42H207V40H174L167 46H112V58H95V46H67L63 66H52L54 48H44L9 59H5Z M18 42L45 40L24 49Z M51 18H69L75 21H104L113 17H137V27H113L104 25H75L69 28H51Z M73 24H79V39H73ZM99 23H104V38H99Z',
 3:'M54 26H69V23H75V26H129V32H174V26H179V39H129V60H104V44H89L80 53L70 76H51L66 44H54Z M79 44V51H99V44H95V48H83V44Z',
 4:'M31 38H63L77 30H107V20H147L164 30H226V36H161L183 44H206V58H33L16 47Z M48 51A11 11 0 1 1 47.9 51 M90 51A11 11 0 1 1 89.9 51 M152 51A11 11 0 1 1 151.9 51 M193 51A11 11 0 1 1 192.9 51',
 5:'M5 36H43L67 33H166L171 37H216V31H221V37H231V42H174V46H92V51H80V46H48L13 63H5Z M54 21H68V22H124V21H140V26H124V25H100V36H96V25H73V36H68V26H54Z M55 45V54H72V45H69V51H58V45Z',
 6:'M6 34H34L60 32H65V24H75V31H88L98 34L109 30H157L163 33H194V38H207V29H213V36H229V42H196L187 47H111L95 52H77L64 47L41 51L12 65H6Z M54 46V57H76V46H72V53H58V46Z',
 7:'M6 32L35 35L47 31H64V26H90V30H186V25H190V32H207V34H217L231 31V45L216 41H191L156 56L151 53L178 42H123V66H84V49H68L61 65H52L55 47H32L9 52H6Z M132 34V38H140V34ZM149 34V38H157V34ZM166 34V38H174V34Z',
 8:'M7 34L64 38L72 32H91V26H96V31H148V37H195V29H201V37H219V44H152V48H133V73H121V48H88L77 69H67L73 47H60L8 57Z M14 40L59 42V45L14 51Z',
 9:'M55 24H65V20H74V24H147L153 27H169V20H176V44H114V51H96L86 74H53L66 42H55Z M98 43V49H111V43Z',
 10:'M14 31H97L112 35V41H14ZM14 47H112V54L99 57H14ZM114 31L147 28L223 38L192 48L159 56H114ZM25 34V38H39L36 34ZM46 34V38H61L57 34ZM68 34V38H83L79 34ZM25 50V54H39L36 50ZM46 50V54H61L57 50ZM68 50V54H83L79 50Z',
 11:'M42 15A21 21 0 1 0 43 51L65 47L82 49L96 46L114 49L125 54L130 43Q173 40 211 80Q191 20 130 15L122 8L110 14Q80 9 42 15ZM32 22A12 12 0 1 1 31 22Z',
 rpg:'M5 29L31 37H54V35H98V37H111V25H106V20H133V25H125V37H141V29H145V37H166L176 30H194L220 39H230V44H220L194 53H176L166 46H139V50H129L126 66H117L119 48H95L91 62H82L84 48H54V46H31L5 54Z M111 27H117V35H111Z',
 frag:'M92 36L103 30V24H131V30L141 37L146 52L142 68L130 76H104L93 68L88 52Z M91 46H143V51H91Z M107 24V15H126V23H121V18H112V24Z',
 drum:'M91 18H144V25H141V37H145V44H141V56H145V63H141V73H94V63H90V56H94V44H90V37H94V25H91Z'
}
export function silhouette(id){
 return '<svg viewBox="0 0 235 88" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="'+badges[id]+'"/></svg>'
}
export function embers(c){
 const ctx=c.getContext('2d');let last=0;
 let parts=Array.from({length:50},()=>[Math.random(),Math.random(),Math.random()*1.6+.35,Math.random()*6.28]);
 function paint(t){
  requestAnimationFrame(paint);if(c.parentNode.hidden||document.hidden||t-last<33)return;
  const dt=Math.min(.06,(t-last)*.001);last=t;
  if(c.width!==innerWidth||c.height!==innerHeight){c.width=innerWidth;c.height=innerHeight}
  ctx.clearRect(0,0,c.width,c.height);
  for(const p of parts){
   p[0]+=dt*.014*p[2];p[1]-=dt*(.022+.01*p[2]);p[3]+=dt*2;
   if(p[0]>1||p[1]<.18){p[0]=Math.random();p[1]=.8+Math.random()*.26}
   ctx.globalAlpha=(.48+.36*Math.sin(p[3]))*Math.min(1,(p[1]-.18)*2.8);
   ctx.fillStyle='#ffa054';ctx.shadowColor='#ff4d00';ctx.shadowBlur=4;
   let x=p[0]*c.width,y=p[1]*c.height;
   ctx.beginPath();ctx.ellipse(x,y,p[2]*1.75,p[2]*.49,-.69,0,Math.PI*2);ctx.fill()
  }
 }
 requestAnimationFrame(paint)
}
