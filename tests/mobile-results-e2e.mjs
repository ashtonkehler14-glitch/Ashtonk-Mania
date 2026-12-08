// CHROMIUM_PATH=/usr/bin/chromium node tests/mobile-results-e2e.mjs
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 591 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }), errors = [];
  await page.addInitScript(() => {
    localStorage.setItem('am.noInstallPrompt', '1');
    window.orientationRequests = [];
    screen.orientation.lock = async kind => {
      window.orientationRequests.push(kind);
      throw new DOMException('Orientation lock unavailable', 'NotSupportedError');
    };
  });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`); await page.waitForFunction(() => document.querySelector('#loading-screen.done'));
  if (await page.$('.onboarding')) {
    if (await page.$('.setup-choice[data-id=new]')) await page.click('.setup-choice[data-id=new]');
    await page.fill('.onboarding .ob-name', 'MobileTester'); await page.keyboard.press('Enter');
    await page.waitForSelector('.setup-step-wom, .setup-step-mobile'); await page.evaluate(() => Onboarding.finish());
  }
  await page.waitForFunction(() => !Screens.busy);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    Overlays.closeAll();
    HomeScreen.setState('top', true);
  });
  await page.locator('.lz-btn[data-id="play"]').click({ trial: true });
  assert.equal(await page.locator('.rot-prompt').count(), 0);
  assert.equal(await page.evaluate(() => window.orientationRequests.at(-1)), 'landscape');

  await page.setViewportSize({ width: 844, height: 390 });
  await page.evaluate(async () => {
    const beatmap = await (await fetch('/tests/fixtures/test-set.osz')).blob();
    const report = await BeatmapManager.importFiles([new File([beatmap], 'test-set.osz')]);
    if (!report.sets.length) throw new Error(report.errors.join());
    const map = [...BeatmapManager.maps.values()].find(map => map.keys === 4 && !map.problems.length);
    Settings.set('gameplay.mobileLayout', 'portrait');
    window.orientationRequests.length = 0;
    await AudioManager.resume();
    Game.launch({ mapId: map.id, mods: ['NF'], mode: 'play', quick: true });
  });
  await page.waitForFunction(() => GameplayScreen.s?.running);
  assert.equal(await page.evaluate(() => window.orientationRequests[0]), 'portrait');
  assert.equal(await page.evaluate(() => GameplayScreen.renderer.W > GameplayScreen.renderer.H), true);
  assert.equal(await page.locator('.rot-prompt').count(), 0);

  for (const viewport of [{width:591,height:1280},{width:360,height:740},{width:1280,height:591},{width:844,height:390}]) {
    await page.setViewportSize(viewport);
    await page.evaluate(async () => {
      while (Overlays.top()) Overlays.top().close();
      Settings.set('gameplay.mobileLayout', 'portrait');
      await Screens.go('results', {score:{replayId:'test-replay',player:'Tester',accuracy:.95,grade:'A',score:718227,scoreStd:718227,counts:[100,10,2,1,0,1],mods:[],keys:4,maxCombo:100,pp:103,passed:true,date:Date.now(),title:'Test map',artist:'Test artist'}});
    });
    await page.waitForTimeout(1000);
    const out = await page.evaluate(() => {
      const rect = e => { const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,right:r.right,bottom:r.bottom}; };
      const card=document.querySelector('.res-grid > .rs'), ring=card.querySelector('.rs-ring').getBoundingClientRect(), score=card.querySelector('.res-score').getBoundingClientRect();
      if(ring.bottom>score.top+2 || Math.abs((ring.left+ring.right-score.left-score.right)/2)>3) throw Error('Mobile result card uses a sideways layout');
      if(getComputedStyle(card).zoom!=='1') throw Error('Extra mobile result shrinking remains');
      const cr=card.getBoundingClientRect(), footer=document.querySelector('.res-actions').getBoundingClientRect();
      if(cr.bottom>footer.top+2 || cr.top<0) throw Error('Normal result card does not fit above footer');
      const actions=[...document.querySelectorAll('.res-actions button')].map(e=>({name:e.getAttribute('aria-label')||e.textContent,r:rect(e)}));
      for(const a of actions) if(a.r.x < -1 || a.r.right > innerWidth+1 || a.r.y < 0 || a.r.bottom > innerHeight+1) throw Error('Unreachable action '+JSON.stringify(a));
      if(document.querySelector('.rot-prompt')) throw Error('Results show a rotate prompt');
      if(window.orientationRequests.at(-1)!=='portrait') throw Error('Portrait results ignored');
      Settings.set('gameplay.mobileLayout','expanded'); if(window.orientationRequests.at(-1)!=='landscape') throw Error('Expanded results ignored');
      Settings.set('gameplay.mobileLayout','auto'); if(window.orientationRequests.at(-1)!=='any') throw Error('Auto results ignored');
      return actions;
    });
    console.log(viewport, out);
    await page.screenshot({path:`/tmp/mobile-results-${viewport.width}.png`});
  }
  assert.deepEqual(errors, []);
  console.log('PASS mobile orientation requests, gameplay without a rotate prompt, and reachable results actions');

  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  });
  const phoneErrors = [];
  phone.on('pageerror', error => phoneErrors.push(error.message));
  await phone.addInitScript(() => {
    localStorage.setItem('am.noInstallPrompt', '1');
    window.orientationRequests = [];
    screen.orientation.lock = async kind => {
      window.orientationRequests.push(kind);
      throw new DOMException('Orientation lock unavailable', 'NotSupportedError');
    };
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.requestFullscreen = async () => { throw new Error('Fullscreen unavailable'); };
    });
  });
  await phone.goto(`http://127.0.0.1:${server.address().port}`);
  const frame = phone.locator('#am-mobile-viewport');
  const game = await (await frame.elementHandle()).contentFrame();
  await game.waitForSelector('#loading-screen.done', { state: 'attached' });
  if (await game.$('.onboarding')) {
    if (await game.$('.setup-choice[data-id=new]')) await game.click('.setup-choice[data-id=new]');
    await game.fill('.onboarding .ob-name', 'RotationTester');
    await game.locator('.onboarding .ob-name').press('Enter');
    await game.waitForSelector('.setup-step-wom, .setup-step-mobile');
    await game.evaluate(() => Onboarding.finish());
    await game.waitForSelector('.onboarding', { state: 'detached' });
  }
  await game.waitForFunction(() => !Screens.busy && Mobile.touch && matchMedia('(orientation: landscape)').matches);
  await game.evaluate(() => {
    Overlays.closeAll();
    HomeScreen.setState('initial', true);
  });
  assert.equal(await phone.evaluate(() => window.orientationRequests.at(-1)), 'landscape');
  assert.equal(await frame.evaluate(el => Math.round(el.getBoundingClientRect().width)), 390);
  const logo = await game.locator('.lz-cookie').evaluate(el => {
    const rect = el.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  await phone.touchscreen.tap(390 - logo.y, logo.x);
  await game.waitForSelector('.lz-menu[data-state=top] [data-id=play].exp');
  const installEventForwarded = await game.evaluate(() => {
    const install = new parent.Event('beforeinstallprompt', { cancelable: true });
    parent.dispatchEvent(install);
    return App.installPrompt === install && install.defaultPrevented;
  });
  assert.equal(installEventForwarded, true);
  await phone.setViewportSize({ width: 844, height: 390 });
  await game.evaluate(async () => {
    Overlays.closeAll();
    const beatmap = await (await fetch('/tests/fixtures/test-set.osz')).blob();
    const report = await BeatmapManager.importFiles([new File([beatmap], 'test-set.osz')]);
    if (!report.sets.length) throw new Error(report.errors.join());
    const map = [...BeatmapManager.maps.values()].find(map => map.keys === 4 && !map.problems.length);
    Settings.set('gameplay.mobileLayout', 'portrait');
    await AudioManager.resume();
    Game.launch({ mapId: map.id, mods: ['NF'], mode: 'play', quick: true });
  });
  await game.waitForFunction(() => GameplayScreen.s?.running && GameplayScreen.renderer.H > GameplayScreen.renderer.W);
  assert.equal(await phone.evaluate(() => window.orientationRequests.at(-1)), 'portrait');
  assert.equal(await frame.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).b), -1);
  await game.evaluate(() => Screens.go('home'));
  await game.waitForFunction(() => Screens.currentName === 'home' && innerWidth > innerHeight);
  await phone.setViewportSize({ width: 844, height: 390 });
  await game.waitForFunction(() => innerWidth === 844 && innerHeight === 390);
  assert.equal(await frame.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).b), 0);
  await phone.setViewportSize({ width: 390, height: 844 });
  await game.waitForFunction(() => innerWidth === 844 && innerHeight === 390);
  assert.equal(await frame.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).b), 1);
  assert.equal(await game.locator('.rot-prompt').count(), 0);
  await phone.waitForFunction(() => navigator.serviceWorker.controller);
  await phone.context().setOffline(true);
  await phone.reload();
  await phone.frameLocator('#am-mobile-viewport').locator('#loading-screen.done').waitFor({ state: 'attached' });
  assert.deepEqual(phoneErrors, []);
  console.log('PASS forced landscape with native rotation blocked, working touch input, portrait gameplay, and offline reload');
} finally { if(browser) await browser.close(); server.close(); }
