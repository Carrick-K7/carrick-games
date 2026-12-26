import { TITLE_FONT, UI_FONT, DATA_FONT } from './villaTypography.js';

const BOOKMARK='carrick:villa:window-seat:v1';

// Original miniatures for the reading chairs. Both languages use the same leaf.
export const villaEssays=[
  ['第一缕光','First light','清早下楼，东窗把一张长长的亮纸铺在地板上。猫把前爪搁进光里，眼睛还闭着。我在厨房烧开一壶水，回头一看，那张纸移了半尺，猫也挪了半尺。','At dawn the east window laid a long sheet of light on the floor. The cat rested her front paws in it, eyes still shut. By the time the kettle boiled, the light had moved six inches. So had the cat.'],
  ['出门的声音','A familiar sound','我把手套放在车座上，低头整理袖口。身后响起一阵小小的脚步声。回头时，只看见草尖上那条晃来晃去的尾巴。原来我每回出门，都有人送到这里。','I laid my gloves on the saddle and bent to straighten a cuff. Small footsteps came up behind me. All I could see above the grass was the wag of a tail. It seems I have an escort every time I leave.'],
  ['等一场雨','Waiting for rain','午后，屋前的石板先落了几点墨。没多久，树叶翻出浅色的背面，池水上密密地开出一圈圈花。我把书倒扣在膝上，好腾出两只手来捧杯子。','A few ink spots appeared on the paving. Then the leaves turned pale side up, and hundreds of rings opened on the pool. I laid my book face down on my knees so I could hold the warm cup in both hands.'],
  ['溪石','A stone in the brook','有块扁石头很适合坐着，正对溪水拐弯的地方。去年我看见一条小鱼在这里躲雨。今年再来，石头底下游出一整队银色的影子。','There is a flat stone just right for sitting where the brook turns. Last year I saw a little fish sheltering there. Today a whole procession of silver shadows slipped out from under the stone.'],
  ['留下一盏灯','Leave a light on','从山谷折返时，跑道在暮色里逐渐清楚。那时我总想往旁边看一眼。树影分开的地方，屋檐底下有一粒很小的琥珀色。远的时候，一盏灯就能装下整座房子。','On the way back from the valley, the runway comes into focus at dusk. I always glance to one side. Where the trees part, a tiny bead of amber hangs under the eaves. From far enough away, a single light can hold the whole house.'],
  ['地毯的一角','A corner of the rug','炉里最后一段木头轻轻响了一声。小狗把鼻子藏进尾巴里，猫伸了个懒腰，背贴着它躺下来。我原想起身去添柴。再等一会儿吧。','The last log gave a quiet pop. The dog tucked his nose into his tail. The cat stretched and lay down against his back. I had meant to get up and fetch more wood. In a little while, perhaps.'],
] as const;

export class VillaReading {
  private dialog:HTMLDialogElement|null=null;
  private dismiss?:()=>void;
  get visible(){ return !!this.dialog; }
  close(){this.dismiss?.();}

  open(host:HTMLElement,zh:boolean,done:(native:boolean)=>void) {
    if(this.visible) return false;
    const doc=host.ownerDocument;
    const root=doc.createElement('dialog');
    if(!root.showModal) return false;
    const add=<K extends keyof HTMLElementTagNameMap>(tag:K,parent:HTMLElement=root,label='')=>{
      const el=doc.createElement(tag);el.textContent=label;parent.append(el);return el;
    };
    root.className='villa-essays';
    root.lang=zh?'zh-CN':'en';
    root.setAttribute('aria-label',zh?'窗边小记':'At the window');
    add('style',root,`
      .villa-essays{box-sizing:border-box;width:min(30rem,calc(100vw - 2rem));max-height:85dvh;overscroll-behavior:contain;
        color:#392e25;background:linear-gradient(96deg,#e0c9a4,#fff6e4 6%,#faf0dd 93%,#ecddbe);border:1px solid #9b7953;
        box-shadow:0 2px #f2dfc2,0 3px #b49267,0 7px #694937,0 22px 70px #1a100d6b;border-radius:4px 11px 11px 4px;
        padding:clamp(18px,5vw,42px);font:400 1rem/1.65 ${UI_FONT}}
      .villa-essays::backdrop{background:#1e161345;backdrop-filter:blur(3px)}
      .villa-essays header,.villa-essays nav{display:flex;justify-content:space-between;gap:.45rem;align-items:center}
      .villa-essays header{letter-spacing:.14em;color:#795237;border-bottom:1px solid #d4bd99}
      .villa-essays h2{font:600 clamp(24px,5vw,32px)/1.4 ${TITLE_FONT};margin:1em 0 .6em}
      .villa-essays p{font:400 1.1rem/1.95 ${UI_FONT};margin:0 0 1.65em;min-height:10em}
      .villa-essays nav{border-top:1px solid #d4bd99;padding-top:.5rem}
      .villa-essays span{font:500 .82rem/1.4 ${DATA_FONT};color:#865737}
      .villa-essays button{background:none;min-height:44px;min-width:44px;border:0;color:#614331;padding:.35rem .15rem;cursor:pointer;font:500 .96rem ${UI_FONT}}
      .villa-essays button:disabled{opacity:.45;cursor:default}
      .villa-essays button:focus-visible{outline:2px solid #78532a;outline-offset:1px}
      @media(max-height:480px){.villa-essays{padding:10px 24px;max-height:92dvh}.villa-essays h2{margin:.3rem 0}.villa-essays p{font-size:1rem;line-height:1.65;min-height:0;margin-bottom:.35em}}
    `);
    const header=add('header');
    add('small',header,zh?'窗边小记':'AT THE WINDOW');
    const close=add('button',header,zh?'合上':'Close');
    close.autofocus=true;
    const article=add('article');
    article.setAttribute('aria-live','polite');
    const title=add('h2',article), body=add('p',article);
    const nav=add('nav');
    const prev=add('button',nav,zh?'‹ 上一页':'‹ Back'),folio=add('span',nav),next=add('button',nav,zh?'下一页 ›':'Next ›');
    let page=0;
    try {
      const saved=Number(window.localStorage.getItem(BOOKMARK));
      if(Number.isInteger(saved)&&saved>=0&&saved<villaEssays.length)page=saved;
    } catch { /* The first page remains available. */ }
    const turn=(delta:number)=>{
      page=Math.min(villaEssays.length-1,Math.max(0,page+delta));
      title.textContent=villaEssays[page][zh?0:1]; body.textContent=villaEssays[page][zh?2:3];
      prev.disabled=page===0; next.disabled=page===villaEssays.length-1;
      folio.textContent=String(page+1).padStart(2,'0')+' / 06';root.scrollTop=0;
      if(delta)try{window.localStorage.setItem(BOOKMARK,String(page));}catch{ /* No bookmark. */ }
    };
    close.onclick=()=>root.close();prev.onclick=()=>turn(-1);next.onclick=()=>turn(1);
    root.onkeydown=e=>{
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();turn(e.key==='ArrowLeft'?-1:1);}
      if(e.key.toLowerCase()==='b'&&!e.repeat)root.close();
    };
    for (const kind of ['keydown','keyup','pointerdown','pointerup','touchstart','touchend','click'])
      root.addEventListener(kind,e=>e.stopPropagation());
    const finish=(native:boolean)=>{
      if(this.dialog!==root)return;
      this.dialog=null; this.dismiss=undefined;
      if(root.open)root.close();
      root.remove(); done(native);
    };
    root.addEventListener('close',()=>finish(true));
    this.dialog=root;this.dismiss=()=>finish(false);
    turn(0);host.append(root);
    try{root.showModal();}catch{finish(false);return false;}
    return true;
  }
}
