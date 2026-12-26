import { DATA_FONT, TITLE_FONT, UI_FONT } from './villaTypography.js';

export const outingStyle=`
.villa-outing{
 --edge:max(16px,env(safe-area-inset-left));--top:max(14px,env(safe-area-inset-top));--end:max(16px,env(safe-area-inset-right));
 --base:max(17px,env(safe-area-inset-bottom));--glass:#142e27e8;--honey:#f3d294;--line:#ffefcb44;
 position:fixed;inset:0;z-index:24;color:#fff7df;pointer-events:none;user-select:none;
 font:500 14px/1.38 ${UI_FONT};font-variant-numeric:tabular-nums;text-align:center
}
.villa-outing [hidden],.villa-outing[hidden]{display:none!important}
.villa-outing *{box-sizing:border-box}
.villa-outing .vo-nav,.villa-outing .vo-tools{display:flex;gap:8px;position:absolute}
.villa-outing .vo-nav{right:var(--end);bottom:var(--base);align-items:flex-end}
.villa-outing .vo-head{position:absolute;left:50%;transform:translateX(-50%);top:var(--top);
 padding:9px 18px 11px;border-radius:12px;max-width:min(580px,66vw);width:max-content;
 text-align:center;background:var(--glass);box-shadow:0 4px 25px #07161122}
.villa-outing h2{font:600 19px/1.28 ${TITLE_FONT};color:var(--honey);margin:0 0 2px;letter-spacing:.025em}
.villa-outing .vo-track{background:#fff2d84d;position:relative;margin:8px 0 0;min-width:160px;height:5px;border-radius:4px}
.villa-outing .vo-track i{display:block;height:100%;background:var(--honey);border-radius:4px}
.villa-outing .vo-target{position:absolute;inset-block:-3px;border:1px solid #dcffdc;background:#62db9fac;border-radius:3px}
.villa-outing .vo-tools{left:50%;transform:translateX(-50%);bottom:var(--base);
 max-width:calc(100vw - 474px);align-items:center;flex-direction:column-reverse;width:max-content}
.villa-outing .vo-actions{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;align-items:stretch;width:100%}
.villa-outing .vo-tip:not(:empty){background:#122920cc;border-radius:9px;padding:6px 13px;max-width:490px}
.villa-outing button{
 cursor:pointer;touch-action:manipulation;min-height:46px;min-width:46px;color:inherit;background:var(--glass);border:1px solid var(--line);
 border-radius:10px;padding:10px 14px;font:inherit;box-shadow:0 3px 14px #1c291425;display:flex;justify-content:center;align-items:center;
 pointer-events:auto;gap:8px;line-height:1.25
}
.villa-outing button:hover{background:#37604d}
.villa-outing button[data-vh=primary]{background:var(--honey);color:#243b30;min-width:105px}
.villa-outing button[data-vh=brake]{background:#813e31}
.villa-outing kbd{font:600 12px/1 ${DATA_FONT};display:inline-block;border:1px solid #b9a78288;border-radius:4px;padding:4px}
.villa-outing button:focus-visible{outline:2px solid var(--honey);outline-offset:2px}
.villa-outing[data-touch=true] kbd{display:none}
.villa-outing .vo-stick{
 position:absolute;left:calc(var(--edge) + 22px);bottom:calc(var(--base) + 26px);width:121px;height:121px;
 background:linear-gradient(transparent 49%,#ffffff35 50%,transparent 51%),linear-gradient(90deg,transparent 49%,#ffffff35 50%,transparent 51%),#12302690;
 border:1px solid #ffefcb90;border-radius:50%;pointer-events:auto;touch-action:none;cursor:move}
.villa-outing .vo-stick i{position:absolute;width:36%;height:36%;left:32%;top:32%;border-radius:50%;box-shadow:0 2px 6px #2c321f69;
 background:radial-gradient(circle at 40% 32%,#fff6df,#e8bc79);border:1px solid #ffebc9}
.villa-outing .vo-stick-label{position:absolute;left:50%;top:100%;transform:translateX(-50%);margin-top:5px;white-space:nowrap;
 padding:2px 9px;color:#ffeecb;background:#132d26dd;font-size:12px;border-radius:8px}
.villa-outing .vo-map{position:absolute;right:var(--end);top:calc(var(--top) + 57px);width:116px;height:auto;background:#1a392ed9;border:1px solid var(--line);border-radius:16px}
@media(max-width:1100px){
 .villa-outing .vo-tools{max-width:calc(100vw - 380px)}
 .villa-outing button{padding:8px 10px;gap:5px}
 .villa-outing .vo-nav{flex-direction:column-reverse;align-items:stretch}
 .villa-outing kbd{display:none}
 .villa-outing .vo-map{width:94px}
}
@media(max-width:830px),(max-height:460px){
 .villa-outing{--base:max(8px,env(safe-area-inset-bottom));--edge:max(9px,env(safe-area-inset-left));--end:max(9px,env(safe-area-inset-right));--top:max(8px,env(safe-area-inset-top));font-size:13px}
 .villa-outing .vo-tools{max-width:calc(100vw - 270px)}
 .villa-outing button{padding:6px 9px;min-height:43px;min-width:43px}
 .villa-outing .vo-nav,.villa-outing .vo-actions{gap:4px}
 .villa-outing .vo-head{max-width:calc(100vw - 245px);padding:6px 11px}
 .villa-outing h2{font-size:16px}
 .villa-outing .vo-stick{width:94px;height:94px;left:calc(var(--edge) + 9px)}
 .villa-outing .vo-map{width:min(87px,calc((100dvh - 184px)*.6));top:calc(var(--top) + 55px)}
 .villa-outing .vo-tip:not(:empty){padding:4px 10px;font-size:12px}
}
@media(max-width:660px) and (min-height:461px){
 .villa-outing .vo-head{top:calc(var(--top) + 56px);max-width:calc(100vw - 24px)}
 .villa-outing .vo-map{width:min(77px,19vw);top:calc(var(--top) + 143px)}
 .villa-outing .vo-tools{max-width:calc(100vw - 18px);bottom:var(--base);gap:5px}
 .villa-outing .vo-nav{bottom:calc(var(--base) + 160px);max-width:30vw}
 .villa-outing .vo-stick{bottom:calc(var(--base) + 174px);width:92px;height:92px}
 .villa-outing:not([data-kind=golf]):not([data-kind=pool]) .vo-nav{bottom:calc(var(--base) + 119px);flex-direction:row;max-width:100%}
 .villa-outing button[data-vh=primary]{min-width:83px}
}
@media(max-height:460px){
 .villa-outing .vo-tools{max-width:calc(100vw - 241px);gap:3px}
 .villa-outing .vo-head{max-width:calc(100vw - 212px);font-size:12px}
 .villa-outing .vo-nav{max-width:102px}
 .villa-outing .vo-actions button{padding:5px 8px;min-width:41px}
 .villa-outing .vo-map{width:min(80px,calc((100dvh - 178px)*.6))}
}
`;
