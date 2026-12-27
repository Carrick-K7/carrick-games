import { DATA_FONT, TITLE_FONT, UI_FONT } from './villaTypography.js';

export const grandBookStyle=`
dialog.villa-jetbook{
 --blue:#142e40;--navy:#122735;--brass:#ebc385;--paper:#fff8e9;--edge:#d8cdb8;--tone:#4d605e;
 padding:0;margin:auto;width:min(990px,96vw);height:min(664px,94dvh);max-width:100vw;max-height:100dvh;
 background:var(--paper);color:var(--navy);border:1px solid #fff4de88;border-radius:19px;
 font:500 15px/1.45 ${UI_FONT};box-shadow:0 30px 90px #0c1c2873;pointer-events:auto;
 user-select:none;color-scheme:light;text-align:left;overflow:hidden;overscroll-behavior:contain
}
.villa-jetbook[open]{display:grid;grid-template-rows:auto auto 1fr auto}
.villa-jetbook::backdrop{background:#09172591;backdrop-filter:blur(5px)}
.villa-jetbook *{box-sizing:border-box;min-width:0;letter-spacing:normal}
.villa-jetbook :is(button,select){font:inherit;font-size:14px;color:inherit;background:#fffcf4;border:1px solid var(--edge);
 padding:8px 12px;cursor:pointer;min-height:44px;border-radius:9px;margin:0;white-space:normal;touch-action:manipulation;line-height:1.28}
.villa-jetbook button:enabled:hover{background:#f5e4c3;color:var(--blue)}
.villa-jetbook :is(button,select):focus-visible{outline:3px solid #bc732a;outline-offset:-3px}
.villa-jetbook button:disabled{opacity:.55;cursor:default}
.villa-jetbook :is(h2,h3,p){margin:0;text-align:left}
.villa-jetbook :is(h2,h3){font:600 26px/1.24 ${TITLE_FONT};color:inherit}
.villa-jetbook h3{font-size:23px}
.villa-jetbook .vj-bar{display:flex;align-items:center;gap:16px;padding:16px 24px 8px;background:var(--navy);color:var(--paper)}
.vj-bar b,.vj-number,.vj-clock,.vj-stops b,.vj-log b{font:500 14px/1.35 ${DATA_FONT};font-variant-numeric:tabular-nums}
.vj-bar b{letter-spacing:2px;color:var(--brass);border-right:1px solid #ceb38775;padding-right:16px}
.villa-jetbook .vj-bar button{margin-left:auto;border-color:#b9c7c84d;background:#ffffff09;padding-inline:20px}
.villa-jetbook .vj-tabs{display:flex;gap:20px;padding:0 24px;background:var(--navy);color:#d3dcd8}
.villa-jetbook .vj-tabs button{position:relative;flex:none;background:none;border:none;border-radius:0;padding:11px 6px}
.villa-jetbook .vj-tabs button:is(:enabled:hover,[aria-pressed=true]){color:var(--brass);background:none;box-shadow:inset 0 -3px var(--brass)}
.vj-body{display:grid;min-height:0;grid-template-columns:44% 56%;overflow:hidden}
.vj-visual,.vj-side{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;min-height:0}
.vj-visual{display:flex;flex-direction:column;gap:14px;align-items:stretch;background:var(--blue);color:#fffae9;padding:20px 24px}
.villa-jetbook canvas{display:block;width:100%;height:auto;border-radius:9px;flex:none;position:static}
.villa-jetbook .vj-cover{margin:-20px -24px 0;width:calc(100% + 48px);border-radius:0}
.vj-visual p{font-size:14px;color:#d0e1df}
.vj-side{padding:22px 26px}
.vj-side>*+*{margin-top:14px}
.villa-jetbook .vj-side p{margin-top:10px;color:var(--tone);font-size:14px}
.vj-grid,.vj-stops{display:grid;gap:8px;grid-template-columns:1fr 1fr}
.villa-jetbook .vj-grid button[aria-pressed=true],.villa-jetbook .vj-side .vj-cta{background:var(--blue);color:var(--paper);border-color:var(--blue)}
.villa-jetbook button.vj-cta{margin-top:15px;display:block;width:100%;font-weight:600}
.villa-jetbook .vj-visual button{border-color:#b5c9d057;background:#254358}
.villa-jetbook .vj-visual button[aria-pressed=true]{background:#ebcd9e;color:#102535}
.villa-jetbook .vj-stops b{color:var(--brass);margin-right:9px}
.villa-jetbook .vj-stops button[aria-pressed=true] b{color:inherit}
.villa-jetbook .vj-route{min-height:90px;display:grid;grid-template-columns:36px 1fr;align-items:start;width:100%;text-align:left;padding:13px 16px;margin-top:11px}
.villa-jetbook .vj-route[aria-pressed=true]{background:#efe3c8;border-color:#a87b3f;box-shadow:inset 3px 0 #ad7833}
.vj-route strong{font:600 18px/1.3 ${TITLE_FONT}}
.vj-route small{font-size:14px;color:#405457;line-height:1.5;grid-column:2;margin:4px 0 0}
.vj-number{margin-top:3px;color:#8b5e29}
.vj-info{border-top:1px solid #8ea8ae5e;padding-top:12px;display:flex;justify-content:space-between;gap:10px}
.vj-clock{color:#ffda9c}
.vj-check,.vj-log{display:grid;gap:6px;margin-top:12px}
.vj-check>div,.vj-log>div{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--edge);padding:5px 0;gap:10px}
.vj-check b{font-weight:600;color:#216452;text-align:right}
.vj-check b[data-wait]{color:#925322}
.vj-log>div{flex-wrap:wrap}
.vj-log small{width:100%;color:var(--tone);font-size:14px}
.vj-tools{margin-top:18px;padding-top:14px;border-top:1px solid var(--edge)}
.villa-jetbook .vj-tools h3{font-size:18px;margin-bottom:11px}
.vj-windows{display:flex;align-items:center;gap:7px}
.villa-jetbook .vj-windows select{flex:1;color:var(--navy)}
.villa-jetbook .vj-foot{padding:9px 22px;font-size:13px;background:#f0e7d5;border-top:1px solid var(--edge);color:#3e5156}
.villa-jetbook .vj-foot[data-warn]{color:#843e1e;background:#ffe0c7}
@media(max-width:720px),(max-height:444px){
 dialog.villa-jetbook{width:100vw;height:100dvh;border:none;border-radius:0;padding-top:env(safe-area-inset-top);padding-inline:env(safe-area-inset-left) env(safe-area-inset-right);padding-bottom:env(safe-area-inset-bottom)}
 .villa-jetbook .vj-bar{padding:7px 13px 3px;gap:9px}
 .vj-bar b{padding-right:9px;font-size:13px}
 .villa-jetbook .vj-bar button{padding-inline:12px}
 .villa-jetbook :is(h2,h3){font-size:20px}
 .villa-jetbook .vj-tabs{padding:0 8px;gap:2px;justify-content:space-around}
 .villa-jetbook .vj-tabs button{padding:5px 4px;font-size:13px}
 .vj-visual,.vj-side{padding:14px}
 .vj-visual{gap:10px}
 .villa-jetbook .vj-cover{margin:-14px -14px 0;width:calc(100% + 28px)}
 .villa-jetbook .vj-route{padding:10px 12px;grid-template-columns:29px 1fr}
 .villa-jetbook .vj-foot{font-size:12px;padding:7px 13px}
}
@media(max-width:670px){
 .vj-body{display:block;overflow:auto;overscroll-behavior:contain}
 .vj-visual,.vj-side{overflow:visible}
 .villa-jetbook .vj-cover{display:none}
 .villa-jetbook :is(button,select){padding-inline:7px}
 .villa-jetbook .vj-stops b{margin-right:4px}
 .vj-visual canvas{width:min(100%,410px);align-self:center}
}
`;
