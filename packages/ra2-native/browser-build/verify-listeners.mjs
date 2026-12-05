// SPDX-License-Identifier: GPL-3.0-or-later
// Node-only local-host regression: observe every attempted TCP listener in this process.
import assert from 'node:assert/strict';
import {Server} from 'node:net';
import {startOriginalValidationServer} from './serve-original.mjs';
const originalListen=Server.prototype.listen,attempts=[],servers=[];
Server.prototype.listen=function(...args){
  const options=typeof args[0]==='object'?args[0]:{port:args[0],host:typeof args[1]==='string'?args[1]:undefined};
  assert.equal(options.host,'127.0.0.1','Refuse any unexpected/wildcard tooling listener before binding');
  assert.equal(options.port,0,'Only independently allocated ephemeral HTTP ports are expected');
  attempts.push({host:options.host,port:options.port});return originalListen.apply(this,args);
};
try{
  servers.push(await startOriginalValidationServer({port:0}));
  servers.push(await startOriginalValidationServer({port:0}));
  assert.equal(attempts.length,2,'Vite must not open a third HMR/WebSocket listener');
  assert.notEqual(servers[0].url,servers[1].url);
  for(const server of servers){
    assert.equal(server.serverPolicy.ws,false);assert.equal(server.serverPolicy.hmr,false);
    assert.equal(server.serverPolicy.ownedHttpAddress.address,'127.0.0.1');
    assert.equal((await fetch(server.url+'native/identity.json')).status,200);
    assert.equal((await fetch(server.url+'@vite/client')).status,403);
  }
  console.log(JSON.stringify({passed:true,listenerAttempts:attempts,policies:servers.map(s=>s.serverPolicy)}));
}finally{
  for(const server of servers.reverse())await server.close();
  Server.prototype.listen=originalListen;
}
assert(servers.every(s=>s.cleanup.viteClosed&&s.cleanup.serverClosed));
console.log('Both owned hosts closed; no auxiliary listener was attempted.');
