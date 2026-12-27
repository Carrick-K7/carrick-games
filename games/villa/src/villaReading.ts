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

  open(host:HTMLElement,zh:boolean,done:(native:boolean)=>void,print?:string,carrying=false) {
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
      .villa-essays{box-sizing:border-box;width:min(32rem,calc(100vw - 2.8rem));padding:0;border:0;
        max-height:84dvh;background:transparent;overflow:visible;color:#392e25;isolation:isolate;
        --grasp:clamp(74px,min(21vh,19vw),232px);font:400 1rem/1.65 ${UI_FONT}}
      .villa-essays::backdrop{background:#1e161359;backdrop-filter:blur(3px)}
      .villa-essays .villa-leaf{box-sizing:border-box;position:relative;max-height:84dvh;overflow:auto;
        scrollbar-width:thin;overscroll-behavior:contain;border:1px solid #ad8960;
        border-radius:5px 13px 12px 4px;padding:clamp(24px,5vw,45px);
        background:linear-gradient(92deg,#dac09b 0,#f2dfbc 2%,#eed9b7 3%,#f7e9cf 5%,#fff6e4 13%,#faf0dd 91%,#efdfc0 98%,#f9edcf);
        box-shadow:inset 1px 0 #ffe9bc,0 2px #f6e8c8,1px 3px #bf9f76,1px 5px #eddfc0,2px 6px #a58768,
        -4px 9px 0 3px #4f6657,0 10px 0 3px #3c5145,0 26px 76px #1a100d75}
      .villa-essays .villa-leaf:before{content:"";position:absolute;top:0;left:12%;width:.84rem;height:1.6rem;
        background:linear-gradient(90deg,#88422b,#b6603e 54%,#864228);
        clip-path:polygon(0 0,100% 0,100% 100%,50% 78%,0 100%)}
      .villa-essays img{position:absolute;pointer-events:none;user-select:none;display:block;
        width:calc(2 * var(--grasp));height:auto;bottom:calc(-2.036 * var(--grasp));z-index:2;
        mask-image:linear-gradient(#000 80%,transparent);
        filter:drop-shadow(1px 3px 3px #50240940)}
      .villa-essays img[data-side="left"]{left:calc(-1.75 * var(--grasp));scale:-1 1}
      .villa-essays img[data-side="right"]{right:calc(-1.75 * var(--grasp))}
      .villa-essays .leaf-fold{position:absolute;top:0;bottom:0;right:0;width:27%;pointer-events:none;
        opacity:0;border-radius:0 13px 12px 0;
        background:linear-gradient(90deg,#78583700,#805d3b45 39%,#f2dcb4 42%,#fff0d5 58%,#f5e0be)}
      .villa-essays header,.villa-essays nav{display:flex;justify-content:space-between;gap:.45rem;align-items:center}
      .villa-essays header{letter-spacing:.14em;color:#795237;border-bottom:1px solid #d4bd99}
      .villa-essays h2{font:600 clamp(24px,5vw,32px)/1.4 ${TITLE_FONT};margin:1em 0 .6em}
      .villa-essays p{font:400 1.1rem/1.95 ${UI_FONT};margin:0 0 1.65em;min-height:10em}
      .villa-essays nav{border-top:1px solid #d4bd99;padding-top:.5rem}
      .villa-essays span{font:500 .82rem/1.4 ${DATA_FONT};color:#865737}
      .villa-essays button{background:none;min-height:44px;min-width:44px;border:0;color:#614331;
        padding:.35rem .15rem;cursor:pointer;font:500 .96rem ${UI_FONT}}
      .villa-essays button:disabled{opacity:.45;cursor:default}
      .villa-essays button:focus-visible{outline:2px solid #78532a;outline-offset:1px}
      @media(max-width:520px){.villa-essays{--grasp:72px}.villa-essays .villa-leaf:before{height:1rem}
        .villa-essays p{font-size:1.02rem;line-height:1.82}.villa-essays button{font-size:.87rem}}
      @media(max-height:480px){.villa-essays{--grasp:64px;max-height:88dvh}
        .villa-essays .villa-leaf{padding:10px 24px;max-height:88dvh}
        .villa-essays .villa-leaf:before{display:none}.villa-essays h2{margin:.3rem 0}
        .villa-essays p{font-size:1rem;line-height:1.65;min-height:0;margin-bottom:.35em}}
    `);
    const leaf=add('div');
    leaf.className='villa-leaf';
    const header=add('header',leaf);
    add('small',header,zh?'窗边小记':'AT THE WINDOW');
    const close=add('button',header,zh?'合上':'Close');
    close.autofocus=true;
    const article=add('article',leaf);
    article.setAttribute('aria-live','polite');
    const title=add('h2',article), body=add('p',article);
    const nav=add('nav',leaf);
    const prev=add('button',nav,zh?'‹ 上一页':'‹ Back'),folio=add('span',nav),next=add('button',nav,zh?'下一页 ›':'Next ›');
    const edge=add('div');
    edge.className='leaf-fold';edge.setAttribute('aria-hidden','true');
    const thumb=(side:string)=>{
      if(!print)return;
      const image=add('img');
      image.alt='';image.draggable=false;image.dataset.side=side;image.src=print;
      return image;
    };
    const left=thumb('left'),right=carrying?undefined:thumb('right');
    let page=0;
    try {
      const saved=Number(window.localStorage.getItem(BOOKMARK));
      if(Number.isInteger(saved)&&saved>=0&&saved<villaEssays.length)page=saved;
    } catch { /* The first page remains available. */ }
    const turn=(delta:number)=>{
      const before=page;
      page=Math.min(villaEssays.length-1,Math.max(0,page+delta));
      title.textContent=villaEssays[page][zh?0:1]; body.textContent=villaEssays[page][zh?2:3];
      prev.disabled=page===0; next.disabled=page===villaEssays.length-1;
      folio.textContent=String(page+1).padStart(2,'0')+' / 06';leaf.scrollTop=0;
      const win=doc.defaultView;
      if(page!==before && win && !win.matchMedia?.('(prefers-reduced-motion: reduce)').matches && edge.animate){
        const forward=page>before;
        for(const part of [left,right,article,edge])part?.getAnimations().forEach(a=>a.cancel());
        edge.style.scale=forward?'1':'-1';
        edge.style.left=forward?'auto':'0';
        const time={duration:340,easing:'cubic-bezier(.28,.61,.34,1)'};
        edge.animate([{opacity:0,transform:'translateX(0)'},{opacity:.9,offset:.24},
          {opacity:0,transform:'translateX(-240%)'}],time);
        article.animate([{opacity:.16,transform:'translateX('+(forward?9:-9)+'px)'},
          {opacity:1,transform:'none'}],time);
        (forward?right??left:left)?.animate([{transform:'none'},
          {transform:'translate(-7%, -7%) rotate(-4deg)',offset:.32},{transform:'none'}],time);
      }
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
