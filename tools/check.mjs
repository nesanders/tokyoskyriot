// One-command health check:  npm run check   (add --quick to skip the headless matches)
//
//  1. typecheck            tsc --noEmit
//  2. vocals               every vocal sample / recording belongs to exactly one track
//  3. crews + road trip    stat totals equal across crews; every crew's trip visits every other court once
//  4. build                vite build
//  5. matches              one AI-vs-AI match per court in headless Chromium (needs Playwright):
//                          no page errors, no NaN positions, and the scoring mix (dunks / jump shots / blocks)
import { spawn, spawnSync } from 'child_process';
import { createRequire } from 'module';
import { build } from 'esbuild';
import path from 'path';
import url from 'url';

const root = path.dirname(path.dirname(url.fileURLToPath(import.meta.url)));
const quick = process.argv.includes('--quick');
const SIM_SECONDS = 120;
const failures = [];
const step = (name) => console.log(`\n\x1b[1m▶ ${name}\x1b[0m`);
const fail = (msg) => { failures.push(msg); console.log(`  \x1b[31m✗ ${msg}\x1b[0m`); };
const ok = (msg) => console.log(`  \x1b[32m✓\x1b[0m ${msg}`);
const run = (cmd, args) => spawnSync(cmd, args, { cwd: root, stdio: 'pipe', encoding: 'utf8', shell: process.platform === 'win32' });

step('typecheck');
let r = run('npx', ['tsc', '--noEmit', '-p', '.']);
if (r.status === 0) ok('tsc clean'); else fail('tsc errors:\n' + r.stdout + r.stderr);

step('vocals');
r = run('node', ['tools/check_vocals.mjs']);
const last = (r.stdout.trim().split('\n').pop() ?? '');
if (r.status === 0 && /^OK/.test(last)) ok(last); else fail('vocal check: ' + last);

step('crews + road trip');
{
  const out = await build({ stdin: { contents: "export * from './src/game/teams'; export * from './src/game/roadtrip';", resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error' });
  const m = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const totals = m.TEAMS.map((t) => +m.teamPower(t).toFixed(3));
  if (new Set(totals).size === 1) ok(`${m.TEAMS.length} crews, stat total ${totals[0]} each`); else fail(`crew stat totals differ: ${totals.join(', ')}`);
  const before = failures.length;
  for (const t of m.TEAMS) {
    const trip = m.planTrip(t.id);
    const courts = trip.stops.slice(0, -1).map((s) => s.court);
    const others = m.TEAMS.filter((x) => x.id !== t.id).map((x) => x.home);
    const okTrip = courts.length === others.length && others.every((c) => courts.includes(c)) && trip.stops.at(-1).court === t.home;
    if (!okTrip) fail(`${t.id}: road trip doesn't visit every other court once and end at home`);
  }
  if (failures.length === before) ok('every road trip visits all five away courts and ends at home');
}

step('build');
r = run('npx', ['vite', 'build', '--logLevel', 'error']);
if (r.status === 0) ok('vite build'); else fail('vite build failed:\n' + r.stdout + r.stderr);

if (quick) step('matches (skipped: --quick)');
else if (!failures.length) {
  step(`matches (${SIM_SECONDS}s of AI vs AI per court)`);
  let chromium;
  try { chromium = createRequire(import.meta.url)('playwright').chromium; } catch { /* not installed */ }
  if (!chromium) console.log('  (skipped: Playwright is not installed. `npm i -D playwright && npx playwright install chromium` to enable)');
  else {
    const port = 4319;
    const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', shell: process.platform === 'win32' });
    try {
      await new Promise((res) => setTimeout(res, 2500));
      const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
      const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`http://localhost:${port}/`);
      await page.waitForSelector('.boot.ready', { timeout: 120000 });
      await page.keyboard.press('KeyX');
      const pairs = [['skydeck', 'raiders', 'koi'], ['canal', 'koi', 'foxes'], ['shrine', 'foxes', 'shutters'], ['street', 'shutters', 'kites'], ['isle', 'kites', 'glory'], ['daybreak', 'glory', 'raiders']];
      console.log('  court        score    dunks  jumpers  blocks  steals');
      for (const [court, a, b] of pairs) {
        const res = await page.evaluate(([court, a, b, secs]) => {
          const o = window.__oop;
          o.settings.arena = court; o.settings.team = a; o.settings.rival = b; o.setArena(court);
          o.startGame('match');
          const g = o.game; g.autopilot = true;
          const ev = {}; const st = g.style.bind(g);
          g.style = (s, t, p) => { ev[t] = (ev[t] || 0) + 1; return st(s, t, p); };
          let shots = 0, dunks = 0, nan = false;
          const rs = g.releaseShot.bind(g); g.releaseShot = (...x) => { shots++; return rs(...x); };
          const ds = g.dunkSlam.bind(g); g.dunkSlam = (s) => { dunks++; return ds(s); };
          for (let k = 0; k < 60 * secs; k++) {
            g.update(1 / 60);
            if (k % 10 === 0) { g.sync(1 / 6); for (const s of g.skaters) if (!Number.isFinite(s.pos.x + s.pos.y + s.pos.z)) nan = true; }
          }
          return { score: g.score, shots, dunks, blocks: (ev['REJECTED!'] || 0) + (ev['STUFFED!'] || 0), steals: ev['STEAL!'] || 0, nan };
        }, [court, a, b, SIM_SECONDS]);
        console.log(`  ${court.padEnd(12)} ${String(res.score[0]).padStart(2)}–${String(res.score[1]).padEnd(4)} ${String(res.dunks).padStart(5)} ${String(res.shots).padStart(8)} ${String(res.blocks).padStart(7)} ${String(res.steals).padStart(7)}`);
        if (res.nan) fail(`${court}: a skater position went NaN`);
        if (res.score[0] + res.score[1] === 0) fail(`${court}: nobody scored in ${SIM_SECONDS}s`);
      }
      if (errors.length) fail('page errors:\n    ' + [...new Set(errors)].join('\n    ')); else ok('no page errors');
      await browser.close();
    } finally { server.kill(); }
  }
}

console.log(failures.length ? `\n\x1b[31m${failures.length} check(s) failed\x1b[0m` : '\n\x1b[32mall checks passed\x1b[0m');
process.exit(failures.length ? 1 : 0);
