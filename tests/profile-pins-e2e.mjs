// CHROMIUM_PATH=/usr/bin/chromium node tests/home-theme-e2e.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), root = new URL('../', import.meta.url);
const server = createServer((req, res) => {
  const path = req.url.split('?')[0]; if (path.includes('..')) return res.writeHead(403).end();
  for (const p of [path === '/' ? 'index.html' : path.slice(1), 'public' + path]) {
    try { const data = readFileSync(new URL(p, root)); res.setHeader('content-type', path === '/' ? 'text/html' : path.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); return res.end(data); } catch {}
  }
  res.writeHead(404).end();
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r)); let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: process.env.CARD_PORTRAIT==='1' ? { width: 390, height: 844 } : { width: 1280, height: process.env.CARD_TOUCH==='1'?390:591 }, isMobile: process.env.CARD_TOUCH==='1', hasTouch: process.env.CARD_TOUCH==='1', deviceScaleFactor: 1 }), errors = [];
  await page.addInitScript(() => localStorage.setItem('am.noInstallPrompt', '1'));
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`); await page.waitForFunction(() => document.querySelector('#loading-screen.done'));
  if (await page.$('.onboarding')) {
    if (await page.$('.setup-choice[data-id=new]')) await page.click('.setup-choice[data-id=new]');
    await page.fill('.onboarding .ob-name', 'MobileTester'); await page.keyboard.press('Enter');
    await page.waitForSelector('.setup-step-wom, .setup-step-mobile'); await page.evaluate(() => Onboarding.finish());
  }
  await page.waitForFunction(() => !Screens.busy);
  await page.evaluate(async()=>{
    Overlays.closeAll();Settings.set('audio.autoplay',false);Presence.send=()=>{};Rankings.report=()=>{};
    window.pinFixtures=Array.from({length:6},(_,i)=>({id:'sc-pinfixture'+i,title:'Pinned song '+i,artist:'Artist',version:'Hard',mapHash:String(i+1).repeat(32),date:Date.now()-i*1000,score:900000-i,scoreStd:850000-i,accuracy:.98,maxCombo:120,grade:'S',keys:4,stars:4,counts:[100,2,0,0,0,0],mods:[],pp:100,passed:true,ranked:false,playtime:120000}));
    ScoreManager.scores=pinFixtures;ScoreManager._reindex();await ScoreManager.putBack(pinFixtures);
    ProfileManager.profile.pins={updated:0,scores:[]};await ProfileManager.save();await Screens.go('profile');
  });
  await page.locator('.pf-score-wrap').filter({hasText:'Pinned song 1'}).getByRole('button',{name:'Pin score',exact:true}).click();
  await page.waitForSelector('[data-sec=pinned] .pf-score');
  assert.equal(await page.locator('[data-sec=pinned] .pf-score').count(),1);
  assert.equal(await page.evaluate(()=>Screens.currentName),'profile','Pinning does not open results');
  await page.locator('.pf-score-wrap').filter({hasText:'Pinned song 2'}).getByRole('button',{name:'Pin score',exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll('[data-sec=pinned] .pf-score').length===2);
  assert.equal(await page.locator('[data-sec=pinned] .pf-score').count(),2);
  const published=await page.evaluate(()=>ProfileScreen.summary());assert.equal(published.pins.scores.length,2);
  assert.equal(JSON.stringify(published.pins).includes('replayId'),false);
  for(const gui of ['default','og'])for(const viewport of [{width:1280,height:591},{width:844,height:390},{width:390,height:844}]){
    await page.setViewportSize(viewport);await page.evaluate(gui=>Settings.set('ui.gui',gui),gui);await page.waitForTimeout(150);
    assert.ok(await page.locator('[data-sec=pinned]').evaluate(el=>el.scrollWidth<=el.clientWidth+1),gui+' pinned rows fit '+viewport.width);
  }
  await page.setViewportSize({width:1280,height:591});
  await page.locator('[data-sec=pinned]').getByRole('button',{name:'Unpin score',exact:true}).first().click();
  await page.waitForFunction(()=>document.querySelectorAll('[data-sec=pinned] .pf-score').length===1);
  assert.equal(await page.locator('[data-sec=pinned] .pf-score').count(),1);
  await page.evaluate(async()=>{await ProfileManager.save();});await page.reload();await page.waitForFunction(()=>document.querySelector('#loading-screen.done') && !Screens.busy);
  await page.evaluate(async()=>{Overlays.closeAll();Presence.send=()=>{};Rankings.report=()=>{};await Screens.go('profile');});
  assert.equal(await page.locator('[data-sec=pinned] .pf-score').count(),1,'Pins survive reload');
  await page.locator('[data-sec=pinned] .pf-score').click();await page.waitForFunction(()=>Screens.currentName==='results');
  assert.equal(await page.evaluate(()=>ResultsScreen.p.score.title),'Pinned song 2','Pinned row opens the selected score');
  await page.locator('.results .res-actions').getByRole('button',{name:'Unpin score',exact:true}).click();
  assert.equal(await page.evaluate(()=>ProfilePins.state().scores.length),0,'Results allow unpinning');
  await page.evaluate(async data=>{await Screens.go('profile',{pid:'other123',name:'Other',cache:{pid:'other123',name:'Other',data:{...data,name:'Other'},rank:1,firsts:{list:[],count:0}}});},published);
  await page.waitForFunction(()=>!Screens.busy);
  assert.equal(await page.evaluate(()=>ProfileScreen.remote.pid),'other123');
  assert.equal(await page.evaluate(()=>Screens.current.el.querySelectorAll('[data-sec=pinned] .pf-score').length),2,'Other players see pins');
  assert.equal(await page.evaluate(()=>Screens.current.el.querySelectorAll('.pf-pin').length),0,'Other profiles are read-only');
  await page.screenshot({path:'/tmp/profile-pins.png'});
  assert.deepEqual(errors,[]);console.log('PASS profile/results pin and unpin, exact score navigation, reload, public viewing and desktop/mobile bounds in Default and OG');
} finally {if(browser)await browser.close();server.close();}
