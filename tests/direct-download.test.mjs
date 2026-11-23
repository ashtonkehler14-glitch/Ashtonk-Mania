import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import worker from '../worker/index.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('direct download returns the bundled current game as an attachment',async()=>{
  const packed=read('public/game-download.bin'),files=JSON.parse(read('public/files.json'));
  const env={ASSETS:{fetch:async request=>{assert.equal(new URL(request.url).pathname,'/game-download.bin');return new Response(request.method==='HEAD'?null:packed,{headers:{'content-length':String(Buffer.byteLength(packed))}});}}};
  for(const path of ['/download','/download/']){
    const r=await worker.fetch(new Request('https://game.test'+path),env);
    assert.equal(r.status,200);assert.equal(r.headers.get('content-disposition'),'attachment; filename="Ashtonk!mania.html"');
    assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(await r.text(),packed);
  }
  const head=await worker.fetch(new Request('https://game.test/download',{method:'HEAD'}),env);assert.equal(await head.text(),'');assert.ok(Number(head.headers.get('content-length'))>6e6);
  assert.equal((await worker.fetch(new Request('https://game.test/download',{method:'POST'}),env)).status,405);
  assert.equal((await worker.fetch(new Request('https://game.test/download'),{ASSETS:{fetch:async()=>new Response('missing',{status:404})}})).status,503);
  const config=packed.match(/<script>(window\.AM_SERVER=[\s\S]*?)<\/script>/)?.[1];assert.ok(config);
  const ctx={window:{}};vm.runInNewContext(config,ctx);
  assert.equal(ctx.window.AM_SERVER,'https://v2-ashtonkmania.lokaux.workers.dev/');
  assert.deepEqual(Object.keys(ctx.window.AM_ASSETS).sort(),files);
  assert.equal(files.includes('game-download.bin'),false,'Never embed the download into itself');
  assert.ok(packed.includes(/const APP_BUILD = '[0-9a-f]+';/.exec(read('index.html'))[0]));
  assert.equal(ctx.window.AM_CARRY,undefined,'Public files contain no account sign-in');
  assert.ok(!packed.includes('url(fonts/'),'Fonts are embedded for offline use');
  assert.ok(Buffer.byteLength(packed)<25*1024*1024);
});
test('the service worker leaves game downloads uncached and does not replace the saved home page',()=>{
  const listeners={};vm.runInNewContext(read('src/sw.js'),{URL,self:{location:{origin:'https://game.test'},addEventListener:(name,fn)=>listeners[name]=fn}});
  for(const path of ['/download','/download/','/game-download.bin']){
    listeners.fetch({request:{url:'https://game.test'+path,method:'GET',headers:new Headers(),mode:'navigate'},respondWith(){assert.fail('Download intercepted by service worker');}});
  }
});
