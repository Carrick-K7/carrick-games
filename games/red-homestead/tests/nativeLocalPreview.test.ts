import { describe, expect, it } from 'vitest';
import { request } from 'node:http';
import { listenLocal, previewOptions } from '../tools/nativeLocalPreview.mjs';

const inputs=['--plan','plan.json','--prepared','candidate'];
describe('private local preview transport (no guest)',()=>{
  it('checks without listening by default and never accepts a host or public path',()=>{
    expect(previewOptions(inputs)).toEqual({plan:'plan.json',prepared:'candidate',listen:false,port:43730});
    expect(previewOptions([...inputs,'--listen','--port','43210']).listen).toBe(true);
    for(const args of [['--plan','../some-plan','--prepared','x'],['--plan','/etc/passwd','--prepared','x'],[...inputs,'--host','0.0.0.0'],[...inputs,'--port','3080'],[...inputs,'--port','8080'],[...inputs,'--port','043210'],[...inputs,'--listen','--listen']])expect(()=>previewOptions(args)).toThrow();
  });
  it('serves only enumerated GET/HEAD bytes, refuses uploads and cannot replace an occupied origin',async()=>{
    const preview=await listenLocal(new Map([['/',Buffer.from('fixture')],['/native/cpu.wasm',Buffer.from([1,2,3])]]),0);
    try {
      const origin=preview.origin;
      expect(new URL(origin).hostname).toBe('127.0.0.1');
      const r=await fetch(origin+'/native/cpu.wasm'); expect(r.status).toBe(200);expect(r.headers.get('content-type')).toBe('application/wasm');expect([...new Uint8Array(await r.arrayBuffer())]).toEqual([1,2,3]);
      const header=(await fetch(origin,{method:'HEAD'})); expect(await header.text()).toBe('');expect(header.headers.get('content-security-policy')).toContain("'wasm-unsafe-eval'");expect(header.headers.get('content-security-policy')).not.toContain("'unsafe-eval'");
      for(const path of ['/game.exe','/native/save0029.sav','/native/cpu.wasm?file=x','/missing.js','/@fs/etc/passwd']){const missing=await fetch(origin+path);expect(missing.status).toBe(404);expect(missing.headers.get('content-type')).toBe('text/plain');}
      expect((await fetch(origin,{method:'POST',body:'no uploads'})).status).toBe(405);
      expect((await fetch(origin,{headers:{Origin:'https://example.invalid'}})).status).toBe(403);
      const wrongHost=await new Promise<number|undefined>((yes,no)=>{const req=request(origin,{headers:{Host:'external.invalid'}},res=>{res.resume();yes(res.statusCode);});req.once('error',no);req.end();});expect(wrongHost).toBe(403);
      await expect(listenLocal(new Map(),Number(new URL(origin).port))).rejects.toMatchObject({code:'EADDRINUSE'});
    } finally {const closed=preview.close();expect(preview.close()).toBe(closed);await closed;}
  });
});
