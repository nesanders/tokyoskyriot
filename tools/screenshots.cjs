// Renders the README screenshots into docs/screenshots/ from the running game.
//
//   npm run dev            (in another terminal, on port 5173)
//   node tools/screenshots.cjs [name ...]      e.g. node tools/screenshots.cjs skydeck controls
//
// Needs Playwright (Chromium). The page's animation loop is frozen and advanced by hand, so the
// shots don't depend on how fast this machine renders.
const { chromium } = require('playwright');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const URL = process.env.SHOT_URL || 'http://localhost:5173/';
const OUT = path.join(ROOT, 'docs/screenshots');
const want = process.argv.slice(2);

// court shots: a live AI match, fast-forwarded to a moment with the player in the air, grinding or dunking
const COURTS = [
  ['skydeck', 'raiders', 'koi'], ['canal', 'koi', 'shutters'], ['shrine', 'foxes', 'glory'],
  ['street', 'shutters', 'foxes'], ['isle', 'kites', 'raiders'], ['daybreak', 'glory', 'kites'],
];

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message));
  await page.goto(URL);
  await page.evaluate(() => {
    localStorage.setItem('tsr.coach.seen', JSON.stringify(['move', 'shoot', 'defend', 'pass', 'air', 'style']));
    localStorage.removeItem('tsr.roadtrip');
  });
  await page.reload();
  await page.waitForSelector('.boot.ready', { timeout: 120000 });
  await page.keyboard.press('KeyX');
  await page.waitForTimeout(1200);
  await page.evaluate(() => { window.__oop.settings.quality = 3; window.__freeze = true; window.__shotT = performance.now(); });

  // advance the page by n frames (game, menus and CSS animations together)
  const run = (n) => page.evaluate((n) => {
    for (let i = 0; i < n; i++) { window.__shotT += 1000 / 30; window.__oop.tick(window.__shotT); }
    for (const a of document.getAnimations()) { try { a.finish(); } catch { /* looping */ } }
  }, n);
  const snap = async (name) => {
    if (want.length && !want.includes(name)) return;
    await page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 86 });
    console.log(`docs/screenshots/${name}.jpg`);
  };
  const skip = (name) => want.length && !want.includes(name);

  if (!skip('title')) {
    await page.evaluate(() => { const o = window.__oop; o.setArena('skydeck'); o.quitToMenu(); });
    await run(90); await snap('title');
  }
  for (const [court, a, b] of COURTS) {
    if (skip(court)) continue;
    await page.evaluate(([court, a, b]) => {
      const o = window.__oop;
      o.settings.arena = court; o.settings.team = a; o.settings.rival = b; o.setArena(court);
      o.startGame('match');
      const g = o.game; g.autopilot = true; g.o.replays = 'off';
      for (let k = 0; k < 60 * 60; k++) {
        g.update(1 / 60);
        if (k % 6 === 0) g.sync(0.1);
        const h = g.human;
        if (k > 60 * 10 && (h.state === 'grind' || h.state === 'dunk' || (h.state === 'air' && h.pos.y > 2 && h.posing))) {
          // and the chase camera has a clean view: looking slightly down, not up into the scenery
          g.sync(1 / 60);
          const d = g.camera.cam.getWorldDirection(new o.THREE.Vector3());
          if (d.y < -0.08 && d.y > -0.5) break;
        }
      }
    }, [court, a, b]);
    await run(4); await snap(court);
  }
  if (!skip('crew-select')) {
    await page.evaluate(() => { const o = window.__oop; o.settings.team = 'foxes'; o.settings.rival = 'glory'; o.quitToMenu(() => o.crewMenu('match')); });
    await run(60); await snap('crew-select');
  }
  if (!skip('controls')) {
    await page.evaluate(() => {
      const o = window.__oop; o.settings.keys = 0; o.quitToMenu();
      for (let i = 0; i < 15; i++) { window.__shotT += 1000 / 30; o.tick(window.__shotT); } // past the menu's input lock
      [...document.querySelectorAll('.menu .mitem')].find((e) => /HOW TO PLAY/.test(e.textContent)).click();
    });
    await run(30); await snap('controls');
  }
  if (!skip('road-trip')) {
    await page.evaluate(async () => {
      const rt = await import('/src/game/roadtrip.ts');
      const t = rt.planTrip('foxes');
      [[12, 8], [14, 6], [11, 9]].forEach((sc) => rt.recordResult(t, sc));
      window.__oop.quitToMenu(() => window.__oop.roadTripMenu());
    });
    await run(45); await snap('road-trip');
    await page.evaluate(() => localStorage.removeItem('tsr.roadtrip'));
  }
  if (!skip('jukebox')) {
    await page.evaluate(() => {
      window.__oop.quitToMenu();
      for (let i = 0; i < 15; i++) { window.__shotT += 1000 / 30; window.__oop.tick(window.__shotT); } // past the menu's input lock
      [...document.querySelectorAll('.menu .mitem')].find((e) => /JUKEBOX/.test(e.textContent)).click();
    });
    await page.evaluate(() => { window.__freeze = false; });
    await page.waitForTimeout(1500); // the spectrum needs real time and live audio
    await snap('jukebox');
  }
  await browser.close();
})();
