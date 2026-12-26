import { DATA_FONT, TITLE_FONT, UI_FONT } from './villaTypography.js';

export const garageStyle=`
dialog.villa-garage{
 --cream:#ffefcf;--ink:#232b29;--gold:#e4bb79;--line:#fff1d22b;--pad:clamp(10px,2vw,24px);
 background:transparent;color:var(--cream);position:fixed;inset:0;margin:0;max-width:none;max-height:none;
 width:100%;height:100%;border:0;padding:0;pointer-events:auto;user-select:none;
 font:500 15px/1.38 ${UI_FONT};color-scheme:dark;overflow:hidden;box-sizing:border-box
}
.villa-garage::backdrop{background:transparent}
.villa-garage[open]{display:flex;flex-direction:column}
.villa-garage *{box-sizing:border-box}
.villa-garage .vg-head,.villa-garage .vg-tray{
 padding:12px max(var(--pad),env(safe-area-inset-right)) 12px max(var(--pad),env(safe-area-inset-left));
 background:linear-gradient(110deg,#192625f7,#222c2bf2 70%,#322c26f7);
 box-shadow:0 0 32px #0d17183d;display:flex;gap:12px;align-items:center;flex-shrink:0
}
.villa-garage .vg-head{padding-top:max(12px,env(safe-area-inset-top));border-bottom:1px solid var(--line)}
.villa-garage .vg-tray{flex-direction:column;align-items:stretch;max-height:44%;overflow:auto;
 padding-bottom:max(12px,env(safe-area-inset-bottom));border-top:1px solid var(--line);overscroll-behavior:contain}
.villa-garage .vg-head h2{font:600 22px/1.18 ${TITLE_FONT};margin:0;letter-spacing:.025em}
.villa-garage button,.villa-garage select{color:inherit;font:inherit;border:1px solid var(--line);
 background:#fbf2da09;padding:7px 14px;min-height:44px;min-width:44px;border-radius:9px;
 cursor:pointer;white-space:nowrap;touch-action:manipulation}
.villa-garage select{font-size:16px;max-width:46%;min-width:0;flex:1;background:#263735}
.villa-garage button:hover,.villa-garage select:hover{border-color:#ffe8c18a}
.villa-garage :focus-visible{outline:2px solid #ffd89b;outline-offset:2px}
.villa-garage button[aria-pressed=true]{border-color:var(--gold);color:#ffdda0;background:#e2bd7930}
.villa-garage button:disabled{opacity:.55;cursor:default}
.villa-garage button[data-vg=save],.villa-garage .vg-grid button[data-start]{color:var(--ink);background:#ebc990;border-color:#ebc990}
.villa-garage .vg-stage{display:flex;flex:1;min-height:44px;touch-action:none;cursor:grab;
 align-items:flex-end;justify-content:center;background:linear-gradient(0deg,#0d1e1e48,transparent 25%)}
.villa-garage .vg-stage:active{cursor:grabbing}
.villa-garage .vg-optics{display:flex;gap:4px;margin:8px;padding:4px;background:#172424dc;border-radius:14px;max-width:98%;overflow:auto}
.villa-garage .vg-optics button{padding:5px 11px;min-width:44px;border-color:transparent}
.villa-garage .vg-tabs,.villa-garage .vg-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.villa-garage .vg-tabs button{border-color:transparent;background:none}
.villa-garage .vg-message{font-size:13px;color:#f7dbac;flex:1;text-align:right;margin:0 4px;min-width:160px}
.villa-garage .vg-grid{display:grid;gap:7px;grid-template-columns:repeat(auto-fit,minmax(147px,1fr));align-items:stretch}
.villa-garage .vg-grid[data-page=panels]{grid-template-columns:repeat(6,minmax(0,1fr))}
.villa-garage .vg-grid[data-page=tracks]{display:flex;flex-wrap:wrap;align-items:stretch}
.villa-garage .vg-grid button{display:flex;align-items:center;justify-content:flex-start;gap:10px;white-space:normal;text-align:left}
.villa-garage .vg-grid button b{font-weight:500;font-size:14px}
.villa-garage .vg-grid button small,.villa-garage .vg-record{font:500 13px/1.35 ${DATA_FONT};color:#d8cbad}
.villa-garage .vg-grid button small{margin-left:auto}
.villa-garage .vg-watch{flex:1 1 240px;padding:6px 12px;border-left:1px solid #face823d}
.villa-garage .vg-watch .vg-row{justify-content:space-between}
.villa-garage .vg-watch strong{font:500 17px ${TITLE_FONT}}
.villa-garage .vg-record{margin:6px 0 0}
.villa-garage i{display:inline-block;width:32px;height:32px;flex:0 0 32px;border-radius:50%;
 box-shadow:inset 1px 3px 3px #ffffff6b,inset -1px -5px 6px #0003,0 0 0 1px #ffe3ae55}
.villa-garage .vg-foot{display:flex;align-items:center;gap:8px}
.villa-garage .vg-foot span{margin-right:auto;color:#ded5bc;font-size:13px}
@media(max-width:860px){
 .villa-garage .vg-head h2{font-size:17px}
 .villa-garage .vg-grid[data-page=panels]{grid-template-columns:repeat(4,minmax(0,1fr))}
 .villa-garage .vg-head,.villa-garage .vg-tray{gap:8px}
 .villa-garage .vg-grid{grid-template-columns:repeat(auto-fit,minmax(127px,1fr))}
 .villa-garage button,.villa-garage select{padding:5px 8px}
}
@media(max-width:640px),(max-height:510px){
 .villa-garage .vg-head h2,.villa-garage .vg-foot span{display:none}
 .villa-garage .vg-head,.villa-garage .vg-tray{padding-top:7px;padding-bottom:max(7px,env(safe-area-inset-bottom));gap:7px}
 .villa-garage .vg-head{padding-top:max(7px,env(safe-area-inset-top));padding-bottom:7px}
 .villa-garage button,.villa-garage .vg-grid button b{font-size:13px}
 .villa-garage select{max-width:none}
 .villa-garage .vg-grid[data-page=panels]{grid-template-columns:repeat(3,minmax(0,1fr))}
 .villa-garage .vg-grid button{gap:5px}
 .villa-garage .vg-grid button small{font-size:11px}
 .villa-garage .vg-tabs{gap:4px}
 .villa-garage .vg-tabs button{padding:4px 6px}
 .villa-garage .vg-message{font-size:12px;text-align:left}
 .villa-garage .vg-grid button{touch-action:pan-y}
 .villa-garage .vg-tray{overscroll-behavior:contain}
 .villa-garage .vg-head button{flex-shrink:0}
 .villa-garage .vg-foot{justify-content:flex-end}
 .villa-garage .vg-optics button{padding:3px 7px}
 .villa-garage .vg-watch{padding:3px 7px}
 .villa-garage .vg-watch strong{font-size:15px}
 .villa-garage .vg-watch .vg-record{font-size:12px}
}
@media(max-height:510px) and (min-aspect-ratio:6/5){
 .villa-garage[open]{display:grid;grid-template-columns:minmax(0,1fr) minmax(260px,41%);grid-template-rows:auto minmax(0,1fr)}
 .villa-garage .vg-head{grid-column:2;grid-row:1;padding-left:6px}
 .villa-garage .vg-stage{grid-column:1;grid-row:1/3}
 .villa-garage .vg-tray{grid-column:2;grid-row:2;max-height:none;border-top:0;padding-left:6px}
 .villa-garage .vg-grid[data-page=panels]{grid-template-columns:repeat(2,minmax(0,1fr))}
 .villa-garage .vg-grid{grid-template-columns:repeat(auto-fit,minmax(115px,1fr))}
 .villa-garage .vg-optics{gap:1px}
}
`;
