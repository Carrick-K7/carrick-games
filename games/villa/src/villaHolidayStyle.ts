import { DATA_FONT, TITLE_FONT, UI_FONT } from './villaTypography.js';

export const holidayGuideStyle=`
dialog.villa-guide{
 --spruce:#234d42;--paper:#fff6df;--ink:#263d34;--faint:#dee1c9;--sepia:#795833;
 width:min(880px,95vw);height:min(612px,93dvh);max-width:100vw;max-height:100dvh;box-sizing:border-box;
 border:1px solid #ead8b7;border-radius:18px;padding:0;margin:auto;box-shadow:0 16px 100px #141b1780;
 background:var(--paper);color:var(--ink);color-scheme:light;font:500 15px/1.5 ${UI_FONT};
 pointer-events:auto;overscroll-behavior:contain;user-select:none;overflow:hidden;text-align:left
}
.villa-guide[open]{display:flex;flex-direction:column}
.villa-guide::backdrop{background:#12231f8a;backdrop-filter:blur(5px)}
.villa-guide *{box-sizing:border-box;min-width:0}
.villa-guide button,.villa-guide select{
 cursor:pointer;margin:0;padding:8px 14px;min-height:43px;border-radius:9px;
 background:transparent;color:inherit;border:1px solid #71634252;touch-action:manipulation;
 font:inherit;white-space:normal;line-height:1.28
}
.villa-guide button:hover,.villa-guide select:hover{background:#8d945c21}
.villa-guide :focus-visible,.villa-outing :focus-visible{outline:2px solid #c08a3c;outline-offset:-3px}
.villa-guide button.vh-primary,.villa-guide [aria-pressed=true]{background:var(--spruce);color:var(--paper);border-color:transparent}
.villa-guide h2,.villa-guide h3{font:600 27px/1.17 ${TITLE_FONT};letter-spacing:.025em;margin:0}
.villa-guide h3{font-size:24px}
.villa-guide .vh-header{border-bottom:1px solid #77694633;display:flex;align-items:center;gap:16px;padding:15px 24px}
.villa-guide .vh-seasons{display:flex;gap:3px;margin-left:auto}
.villa-guide .vh-seasons button{font-size:14px;min-width:42px;border-color:transparent;padding:6px 10px}
.villa-guide .vh-main{display:grid;grid-template-columns:42% 1fr;min-height:0;flex:1}
.villa-guide .vh-left{display:flex;flex-direction:column;gap:17px;padding:20px 22px 22px;
 background:linear-gradient(135deg,#eee8cf,#ece8d4);min-height:0;overflow:auto;overscroll-behavior:contain}
.villa-guide .vh-landscape{width:100%;height:auto;display:block;flex:none;border-radius:9px}
.villa-guide .vh-print{display:block;width:100%;border-radius:8px;margin:15px 0 20px}
@media(max-height:490px){.villa-guide .vh-print{display:none}}
.villa-guide .vh-list{display:grid;gap:8px;grid-template-columns:repeat(2,1fr);flex:auto}
.villa-guide .vh-list button{display:flex;align-items:center;gap:11px;padding:8px 11px;text-align:left}
.villa-guide .vh-list small{font:500 12px/1.2 ${DATA_FONT};color:#976c3b}
.villa-guide .vh-list [aria-pressed=true] small{color:#f1c581}
.villa-guide .vh-basket{border-top:1px solid #b5aa8c88;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center;padding-top:12px;color:var(--sepia)}
.villa-guide .vh-basket b{display:block;color:var(--spruce);font:600 23px/1.38 ${DATA_FONT}}
.villa-guide .vh-basket span{font-size:13px}
.villa-guide .vh-detail{min-height:0;display:flex;flex-direction:column}
.villa-guide .vh-body{padding:20px 27px 9px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;flex:1}
.villa-guide p{line-height:1.6;color:#516054;font-size:14px;margin:9px 0 14px}
.villa-guide .vh-choice{width:100%;color:var(--spruce);background:#fffaf0}
.villa-guide .vh-subhead{margin:16px 0 8px;display:flex;justify-content:space-between;align-items:center;color:var(--sepia)}
.villa-guide .vh-subhead span{font-size:13px}
.villa-guide .vh-nine{
 display:grid;grid-template-columns:3.1em repeat(9,1fr) 2.25em;text-align:center;border-top:1px solid #baa78080;
 font:500 13px/1.9 ${DATA_FONT}
}
.villa-guide .vh-nine strong{text-align:left;font:500 12px/2 ${UI_FONT}}
.villa-guide .vh-ink{background:#efe6ca;color:#7c490f}
.villa-guide .vh-plots div{padding:8px 0;display:flex;gap:10px;justify-content:space-between;font-size:14px;border-top:1px solid #baa78054}
.villa-guide .vh-plots span{color:#526451;text-align:right}
.villa-guide .vh-hint{font-size:13px;color:var(--sepia);line-height:1.5}
.villa-guide .vh-hint:not(:empty){margin:0 0 8px}
.villa-guide .vh-go{padding:10px 27px 18px}
.villa-guide .vh-row{display:flex;gap:9px}
.villa-guide .vh-row button{flex:1}
@media(max-width:740px){
 .villa-guide .vh-header{padding:10px 13px;gap:6px}
 .villa-guide .vh-header h2{font-size:20px}
 .villa-guide .vh-header button,.villa-guide .vh-list button{font-size:13px;padding:7px;min-width:36px;gap:6px}
 .villa-guide .vh-body{padding:14px}
 .villa-guide .vh-go{padding:7px 14px 12px}
 .villa-guide .vh-left{padding:14px;gap:10px}
 .villa-guide .vh-list small{display:none}
}
@media(max-width:600px){
 dialog.villa-guide{width:100vw;height:100dvh;border:0;border-radius:0;padding:max(env(safe-area-inset-top),4px) env(safe-area-inset-right) max(env(safe-area-inset-bottom),4px) env(safe-area-inset-left)}
 .villa-guide .vh-main{display:flex;flex-direction:column}
 .villa-guide .vh-main .vh-left{flex:none;padding:10px 12px;gap:8px}
 .villa-guide .vh-list{grid-template-columns:repeat(4,1fr);gap:4px}
 .villa-guide .vh-list button{justify-content:center;padding:6px 3px;text-align:center;font-size:13px;overflow-wrap:anywhere}
 .villa-guide .vh-landscape{display:none}
 .villa-guide .vh-body h3{font-size:21px}
 .villa-guide .vh-detail{flex:1}
 .villa-guide .vh-basket{padding-top:5px}
 .villa-guide .vh-basket b{display:inline;font-size:15px;padding-right:4px}
 .villa-guide .vh-basket span{font-size:12px}
 .villa-guide .vh-header{flex-wrap:wrap;padding:5px 12px}
 .villa-guide .vh-header h2{flex:auto;font-size:18px}
 .villa-guide .vh-header .vh-seasons button{font-size:12px;min-width:34px;padding:5px}
 .villa-guide .vh-header .vh-seasons{gap:1px}
 .villa-guide:lang(en) .vh-header .vh-seasons{order:3;width:100%}
 .villa-guide:lang(en) .vh-seasons button{flex:1}
}
@media(max-height:490px){
 dialog.villa-guide{width:100vw;height:100dvh;border:0;border-radius:0;
 padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
 .villa-guide .vh-main{display:grid;grid-template-columns:40% 60%}
 .villa-guide .vh-header{padding:4px 12px;gap:7px}
 .villa-guide .vh-header h2{font-size:19px}
 .villa-guide .vh-main .vh-left{padding:9px 12px;gap:8px}
 .villa-guide .vh-list{grid-template-columns:repeat(2,1fr);gap:5px}
 .villa-guide .vh-list button{justify-content:center;padding:6px 3px;font-size:13px}
 .villa-guide .vh-list small,.villa-guide .vh-landscape{display:none}
 .villa-guide .vh-basket{padding-top:6px}
 .villa-guide .vh-basket b{display:inline;font-size:15px;margin-right:4px}
 .villa-guide .vh-body{padding:11px 16px}
 .villa-guide .vh-body h3{font-size:19px}
 .villa-guide .vh-go{padding:6px 16px 10px}
}
`;
