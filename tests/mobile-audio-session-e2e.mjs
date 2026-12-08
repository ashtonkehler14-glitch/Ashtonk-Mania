// CHROMIUM_PATH=/usr/bin/chromium node tests/mobile-audio-session-e2e.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const publicDir = new URL('../public/', import.meta.url);
const contentTypes = { html: 'text/html', js: 'text/javascript', wav: 'audio/wav' };
const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  const path = pathname === '/' ? 'index.html' : pathname.slice(1);
  const asset = new URL(path, publicDir);
  if (!asset.href.startsWith(publicDir.href)) { response.writeHead(404).end(); return; }
  try {
    const data = await readFile(asset);
    response.writeHead(200, {
      'Content-Type': contentTypes[path.split('.').at(-1)] || 'application/octet-stream',
    }).end(data);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
  });
  for (const [label, touch, ios] of [
    ['Desktop', false, false],
    ['Android phone', true, false],
    ['iPhone', true, true],
    ['iPad with a pointer', false, true],
  ]) {
    const mobile = touch || ios;
    const page = await browser.newPage({ hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
    await page.addInitScript(({ ios, touch }) => {
      localStorage.setItem('am.noInstallPrompt', '1');
      Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } });
      if (ios && touch) Object.defineProperty(navigator, 'userAgent', { value: 'iPhone' });
      else if (ios) {
        Object.defineProperty(navigator, 'platform', { value: 'MacIntel' });
        Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 });
      }
      window.mediaActions = [];
      navigator.mediaSession.setActionHandler = action => window.mediaActions.push(action);
    }, { ios, touch });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    const frame = ios && await page.waitForSelector('#am-mobile-viewport', { state: 'attached' });
    const game = frame ? await frame.contentFrame() : page;
    await game.waitForSelector('#loading-screen.done', { state: 'attached' });
    const audio = await game.evaluate(async () => {
      const path = '/lazer/cursor-tap.wav';
      await AudioManager.resume();
      const preview = previewPlayer(path);
      const blob = await (await fetch(path)).blob();
      await Music.open(blob, 'test/cursor-tap.wav');
      Music.play(0, { loop: true });
      return {
        session: navigator.audioSession.type,
        actions: window.mediaActions,
        previewElement: preview instanceof HTMLAudioElement,
        musicElement: Music.el instanceof HTMLAudioElement,
        bufferSource: Music.source instanceof AudioBufferSourceNode,
      };
    });
    assert.deepEqual(audio, {
      session: mobile ? 'ambient' : 'playback',
      actions: mobile ? [] : ['play', 'pause', 'nexttrack', 'previoustrack'],
      previewElement: !mobile,
      musicElement: !mobile,
      bufferSource: mobile,
    }, label);
    await game.waitForFunction(() => Music.playing && Music.time > 0);
    assert.deepEqual(errors, [], label);
    await page.close();
    console.log(`PASS ${label}: audio plays with the expected media session`);
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
