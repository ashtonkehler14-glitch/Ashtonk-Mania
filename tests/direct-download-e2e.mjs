import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import worker from '../worker/index.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const packed=readFileSync(new URL('../public/game-download.bin',import.meta.url));
const server=createServer(async(req,res)=>{
  if(req.url==='/'){res.setHeader('content-type','text/html');return res.end('<!doctype html><a id="download" href="/download" target="_blank">Download</a>');}
  const response=await worker.fetch(new Request('http://127.0.0.1'+req.url),{ASSETS:{fetch:async()=>new Response(packed)}});
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
}).listen(0,'127.0.0.1');
await new Promise(r=>server.once('listening',r));let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  const context=await browser.newContext({acceptDownloads:true}),page=await context.newPage();
  let resolve;const downloaded=new Promise(r=>resolve=r);
  const observe=p=>p.on('download',resolve);observe(page);context.on('page',observe);
  await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.click('#download');
  let timer;const download=await Promise.race([downloaded,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('No automatic download')),15000))]);clearTimeout(timer);
  assert.equal(download.suggestedFilename(),'Ashtonk!mania.html');assert.equal(await download.failure(),null);
  assert.deepEqual(readFileSync(await download.path()),packed);
  await page.waitForTimeout(500);
  assert.equal(context.pages().length,1,'Browser closes the unused download tab automatically');
  assert.ok(page.url().endsWith('/'),'Original page remains open');
  console.log('PASS immediate HTML attachment, complete bundled game, automatic new-tab closure and preserved original page');
}finally{await browser?.close();server.close();}
