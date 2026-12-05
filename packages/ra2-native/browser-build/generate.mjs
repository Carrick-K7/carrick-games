// Generate an audited browser-only driver from the exact published v86 ESM input.
// Tooling only: this script is not imported by the game or shipped as runtime code.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const sourceDir=resolve(root,'third-party/v86-js'), outputDir=resolve(root,'src/vendor');
const hash=value=>createHash('sha256').update(value).digest('hex');
const original=await readFile(resolve(sourceDir,'libv86.original.mjs'),'utf8');
const declaration=await readFile(resolve(sourceDir,'v86.original.d.ts'),'utf8');
const license=await readFile(resolve(sourceDir,'LICENSE'),'utf8');
assert.equal(hash(original),'408b0969f943dfd4d0350f6196404fc99fe676e853c36dc09a1959a0f9f751c2','unreviewed driver source');
assert.equal(hash(declaration),'f1deb1e0c59b2551d60df9f90772399bfd96eee7706d2a4ad5d13bbd36c5ad40','unreviewed declaration');
assert.equal(hash(license),'3f61ba65e3215b09ef264ba8d777d73c19644309fbb705967634eb5147e500a0','license changed');
const source=ts.createSourceFile('libv86.original.mjs',original,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
assert.equal(source.parseDiagnostics.length,0);
const f=ts.factory;
const cryptoUnavailable=f.createExpressionStatement(f.createBinaryExpression(f.createIdentifier('ca'),f.createToken(ts.SyntaxKind.EqualsToken),f.createFunctionExpression(undefined,undefined,undefined,undefined,[],undefined,f.createBlock([f.createThrowStatement(f.createNewExpression(f.createIdentifier('Error'),undefined,[f.createStringLiteral('Browser Web Crypto is required by the native CPU')]))],true))));
const browserClockFallback=f.createExpressionStatement(f.createBinaryExpression(f.createPropertyAccessExpression(f.createIdentifier('G'),'microtick'),f.createToken(ts.SyntaxKind.EqualsToken),f.createPropertyAccessExpression(f.createIdentifier('Date'),'now')));
const counts={crypto:0,files:0,scheduler:0,clock:0};
const statements=source.statements.map(node=>{
  if(!ts.isIfStatement(node))return node;
  const condition=node.expression.getText(source);
  if(condition.includes('crypto.getRandomValues')){
    counts.crypto++;assert.ok(node.elseStatement);
    return ts.factory.updateIfStatement(node,node.expression,node.thenStatement,cryptoUnavailable);
  }
  if(condition.includes('typeof XMLHttpRequest')){
    counts.files++;assert.ok(node.elseStatement);return node.elseStatement;
  }
  if(condition.includes('typeof process')){
    counts.scheduler++;assert.ok(node.elseStatement);return node.elseStatement;
  }
  if(condition.includes('typeof performance')&&condition.includes('performance.now')){
    counts.clock++;assert.ok(node.elseStatement);
    return ts.factory.updateIfStatement(node,node.expression,node.thenStatement,browserClockFallback);
  }
  return node;
});
assert.deepEqual(counts,{crypto:1,files:1,scheduler:1,clock:1},'platform branches changed; review the new source');
// Select existing browser branches; do not emulate filesystem/crypto APIs with success stubs.
const printed=ts.createPrinter({newLine:ts.NewLineKind.LineFeed}).printFile(ts.factory.updateSourceFile(source,statements));
let body=printed.replace(/^\/\/# sourceMappingURL=.*$/gm,'');
// Lifecycle patches apply only to the hash-pinned, browser-selected input above.
// Each anchor must match exactly once; a source/printer upgrade requires a new audit.
const lifecyclePatches=[];
function patch(name, before, after) {
  const matches=typeof before==='string' ? body.split(before).length-1 : [...body.matchAll(new RegExp(before.source,'g'))].length;
  assert.equal(matches,1,`Lifecycle anchor changed: ${name}`);
  body=body.replace(before,()=>after); lifecyclePatches.push(name);
}
patch('observable-constructor', '    var c, d;\n    const e = new WebAssembly.Table', `    this.initState = "pending";
    this.initError = null;
    this._destroyed = false;
    this._initAbort = new AbortController();
    this._initTimer = null;
    this.zstd_worker = null;
    this.zstd_worker_request_id = 0;
    this.initPromise = new Promise((resolve, reject) => { this._initResolve = resolve; this._initReject = reject; });
    // Event-only clients may ignore this promise, but awaiters still receive the rejection.
    this.initPromise.catch(() => {});
    Promise.resolve().then(async () => {
    this._checkInit();
    var c, d;
    const e = new WebAssembly.Table`);
patch('wasm-abort-is-error', 'abort: function () { }, microtick: G.microtick', 'abort: function () { throw new Error("Native CPU WASM aborted"); }, microtick: G.microtick');
patch('strict-wasm-loader', /    f \|\| \(f = g => new Promise\(h => \{[\s\S]*?\n    \}\)\);/, `    f ||= async imports => {
        if (typeof a.wasm_path !== "string" || !a.wasm_path.trim()) throw new Error("Explicit native CPU WASM URL is required");
        const response = await fetch(a.wasm_path, { signal: this._initAbort.signal });
        if (!response.ok) throw new Error("Native CPU WASM HTTP " + response.status);
        const bytes = await response.arrayBuffer();
        this._checkInit();
        const module = await WebAssembly.compile(bytes);
        this._checkInit();
        const instance = await WebAssembly.instantiate(module, imports);
        this._checkInit();
        this.wasm_source = bytes;
        return instance.exports;
    };`);
patch('await-entire-initialization', '    f({ env: b }).then(g => { d = g.memory; g.rust_init(); g = this.v86 = new G(this.emulator_bus, { exports: g, wasm_table: e }); c = g.cpu; this.continue_init(g, a); });\n    this.zstd_worker = null;\n    this.zstd_worker_request_id = 0;', `    let g = await f({ env: b });
    this._checkInit(); // A late factory must never call rust_init or allocate G/CPU.
    d = g.memory;
    g.rust_init();
    this._checkInit();
    g = this.v86 = new G(this.emulator_bus, { exports: g, wasm_table: e });
    c = g.cpu;
    await this.continue_init(g, a);
    this._checkInit();
    if (a.autostart) this.v86.run();
    this.initState = "ready";
    this._initResolve();
    this.emulator_bus.send("emulator-ready");
    if (!this._destroyed) this.emulator_bus.send("emulator-loaded");
    }).catch(error => this._failInit(error));`);
patch('continue-entry-fence', 'Q.prototype.continue_init = async function (a, b) {', 'Q.prototype.continue_init = async function (a, b) {\n    this._checkInit();');
patch('continue-async-fence', '        this.serial_adapter && this.serial_adapter.show', '        this._checkInit();\n        this.serial_adapter && this.serial_adapter.show');
patch('ready-only-after-completion', '        b.autostart && this.v86.run();\n        this.emulator_bus.send("emulator-loaded");', '        this._checkInit();');
patch('await-resource-continuation', /    var l = this, n = g.length, p = function \(q\) \{[\s\S]*?\n    p\(0\);/, `    for (const resource of g) {
        this._checkInit();
        if (resource.loadable) {
            const loadable = resource.loadable;
            await new Promise((resolve, reject) => {
                const signal = this._initAbort.signal;
                const finish = error => {
                    signal.removeEventListener("abort", aborted);
                    loadable.onload = () => {};
                    error ? reject(error) : resolve();
                };
                const aborted = () => finish(this.initError || new DOMException("Native initialization cancelled", "AbortError"));
                loadable.onload = () => finish();
                signal.addEventListener("abort", aborted, { once: true });
                try { Promise.resolve(loadable.load()).catch(finish); } catch (error) { finish(error); }
            });
            this._checkInit();
            c.call(this, resource.name, loadable);
        } else {
            const response = await fetch(resource.url, { signal: this._initAbort.signal });
            if (!response.ok) throw new Error("Native initialization resource HTTP " + response.status + ": " + resource.url);
            let bytes = resource.as_json ? await response.json() : await response.arrayBuffer();
            this._checkInit();
            if (resource.url.endsWith(".zst") && resource.name !== "initial_state") bytes = this.zstd_decompress(resource.size, new Uint8Array(bytes));
            c.call(this, resource.name, resource.as_json ? bytes : new z(bytes));
        }
    }
    this._checkInit();
    // Retain upstream's host-task boundary, but own and cancel the timer.
    await new Promise((resolve, reject) => {
        this._initTimerReject = reject;
        this._initTimer = setTimeout(() => {
            this._initTimer = null;
            this._initTimerReject = null;
            resolve();
        }, 0);
    });
    this._checkInit();
    await d.call(this);`);
patch('defer-real-ready-event', 'G.prototype.init = function (a) { this.cpu.init(a, this.bus); this.bus.send("emulator-ready"); };', 'G.prototype.init = function (a) { this.cpu.init(a, this.bus); };');
patch('run-fence', 'Q.prototype.run = async function () { this.v86.run(); };', `Q.prototype.run = async function () {
    await this.initPromise;
    if (this._destroyed || this.initState !== "ready") throw this.initError || new Error("Native emulator is destroyed");
    this.v86.run();
};`);
patch('cancel-safe-destroy', /Q.prototype.destroy = async function \(\) \{[^\n]*\};/, `Q.prototype._checkInit = function () {
    if (this._destroyed || this.initState !== "pending") throw this.initError || new DOMException("Native initialization cancelled", "AbortError");
};
Q.prototype._releaseInit = function () {
    const errors = [];
    const release = action => { try { action(); } catch (error) { errors.push(error); } };
    this._initAbort.abort();
    if (this._initTimer !== null) clearTimeout(this._initTimer);
    this._initTimer = null;
    this._initTimerReject?.(this.initError || new DOMException("Native initialization cancelled", "AbortError"));
    this._initTimerReject = null;
    if (this.v86) release(() => this.v86.destroy());
    // Fence before notifying listeners: a stopped listener may synchronously destroy again.
    const wasRunning = this.cpu_is_running;
    this.cpu_is_running = false;
    // Settle any stop already waiting for the scheduler we just cancelled.
    if (wasRunning) release(() => this.emulator_bus.send("emulator-stopped"));
    for (const key of ["keyboard_adapter", "network_adapter", "mouse_adapter", "screen_adapter", "serial_adapter", "speaker_adapter", "virtio_console_adapter", "modem"]) {
        const adapter = this[key];
        this[key] = null;
        if (adapter) release(() => adapter.destroy());
    }
    if (this.zstd_worker) release(() => this.zstd_worker.terminate());
    this.zstd_worker = null;
    return errors;
};
Q.prototype._failInit = function (error) {
    if (this.initState !== "pending") return;
    this.initError = error instanceof Error ? error : new Error(String(error));
    this.initState = "failed";
    this._initReject(this.initError);
    this._releaseInit();
    try { this.emulator_bus.send("emulator-init-error", this.initError); }
    catch (listenerError) { console.error("Native initialization error listener failed", listenerError); }
};
Q.prototype.destroy = function () {
    if (this._destruction) return this._destruction;
    let resolve, reject;
    this._destruction = new Promise((yes, no) => { resolve = yes; reject = no; });
    this._destroyed = true;
    if (this.initState === "pending") {
        this.initError = new DOMException("Native initialization cancelled by destroy", "AbortError");
        this.initState = "cancelled";
        this._initReject(this.initError);
    } else if (this.initState === "ready") this.initState = "destroyed";
    // Initialization may never settle. Cleanup must not await it or call the old unsafe stop path.
    const errors = this._releaseInit();
    if (errors.length) reject(new AggregateError(errors, "Native emulator cleanup failed"));
    else resolve();
    return this._destruction;
};`);
patch('restart-fence', 'Q.prototype.restart = function () { this.v86.restart(); };', 'Q.prototype.restart = function () { if (this._destroyed || this.initState !== "ready") throw new Error("Native emulator is not ready"); this.v86.restart(); };');
patch('scheduler-disposal', 'G.prototype.destroy = function () { this.unregister_yield(); };', 'G.prototype.destroy = function () { this.destroyed = true; this.running = this.stopping = false; this.tick_counter++; this.unregister_yield(); };');
patch('queued-tick-fence', 'G.prototype.do_tick = function () { if (this.stopping || !this.running)', 'G.prototype.do_tick = function () { if (this.destroyed) return; if (this.stopping || !this.running)');
const reviewed=ts.createSourceFile('v86-browser.mjs',body,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
assert.equal(reviewed.parseDiagnostics.length,0,'generated browser source must parse');
const residue=[];
function inspect(node){
  if(ts.isStringLiteral(node)&&node.text.startsWith('node:'))residue.push(node.text);
  if(ts.isIdentifier(node)&&['require','process','global'].includes(node.text)){
    const parent=node.parent;
    // AudioWorkletProcessor.process and TCP.process are ordinary browser methods, not Node globals.
    const property=(ts.isPropertyAccessExpression(parent)&&parent.name===node)||((ts.isPropertyAssignment(parent)||ts.isMethodDeclaration(parent))&&parent.name===node);
    if(!property)residue.push(node.getText(reviewed));
  }
  ts.forEachChild(node,inspect);
}
inspect(reviewed);
assert.deepEqual(residue,[],'Node-only code remains in browser driver');
const output=`/*!\n${license.trim()}\n*/\n// Generated browser-only v86 0.5.441+g847e34d. See ../../browser-build/generate.mjs and third-party notices.\n${body}`;
assert.equal((declaration.match(/export enum LogLevel/g)||[]).length,1);
// The ESM binary exports only V86. Keep LogLevel as an internal type instead of advertising a nonexistent value export.
assert.equal(declaration.split('export class V86 {').length,2);
assert.equal(declaration.split('    "emulator-ready": void;').length,2);
const types='// Internal declarations for the pinned browser-only v86 binding.\n'+declaration
  .replace('export enum LogLevel','declare enum LogLevel')
  .replace('    "emulator-ready": void;', '    "emulator-ready": void;\n    "emulator-init-error": Error;')
  .replace('export class V86 {', `export class V86 {
    /** Resolves only after WASM, memory, resources and continue_init succeed. Rejects on failure/cancellation. */
    readonly initPromise: Promise<void>;
    readonly initState: "pending" | "ready" | "failed" | "cancelled" | "destroyed";
    readonly initError: Error | null;`);
const provenance={schemaVersion:1,package:'v86',registryVersion:'0.5.441',sourceRevision:'847e34d5499b17b90d2783d5342ddd243c753497',tarball:'https://registry.npmjs.org/v86/-/v86-0.5.441.tgz',tarballIntegrity:'sha512-SwOK+NpixSd09BUhHckaQZ4nQ3xZjk9e7lN64D+4VJwXEZI7DrDVSzLTfHuwae0n/0LQaVvPSqMI5Jejb37t3w==',typescript:ts.version,sourceSha256:hash(original),licenseSha256:hash(license),outputSha256:hash(output),declarationSha256:hash(types),generatorSha256:hash(await readFile(fileURLToPath(import.meta.url))),selections:counts,lifecyclePatches};
const files=[['src/vendor/v86-browser.mjs',output],['src/vendor/v86-browser.d.mts',types],['third-party/v86-js/provenance.json',JSON.stringify(provenance,null,2)+'\n']];
if(process.argv.includes('--check')){
  for(const [path,bytes] of files)assert.equal(await readFile(resolve(root,path),'utf8'),bytes,`${path} is not reproducible`);
}else{
  await mkdir(outputDir,{recursive:true});
  for(const [path,bytes] of files)await writeFile(resolve(root,path),bytes);
}
console.log(JSON.stringify({checked:process.argv.includes('--check'),...provenance},null,2));
