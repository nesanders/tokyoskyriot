// One-command health check:  npm run check   (add --quick to skip the headless matches)
//
//  1. typecheck            tsc --noEmit
//  2. vocals               every vocal sample / recording belongs to exactly one track
//  3. crews + road trip    stat totals equal across crews; every crew's trip visits every other court once
//  4. build                vite build
//  5. matches              one AI-vs-AI match per court in headless Chromium (needs Playwright):
//                          no page errors, NaNs, skaters leaving the world or stuck, free balls stuck in
//                          geometry or dead; skates sunk into the floor or torsos inside solids; scoring mix (dunks / jump shots / blocks); no GPU leak per match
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
      page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || (m.type() === 'warning' && /THREE/.test(t))) errors.push(`console.${m.type()}: ${t.slice(0, 200)}`); });
      await page.goto(`http://localhost:${port}/`);
      await page.waitForSelector('.boot.ready', { timeout: 120000 });
      await page.keyboard.press('KeyX');
      const pairs = [['skydeck', 'raiders', 'koi'], ['canal', 'koi', 'foxes'], ['shrine', 'foxes', 'shutters'], ['street', 'shutters', 'kites'], ['isle', 'kites', 'glory'], ['daybreak', 'glory', 'raiders']];
      console.log('  court        score    dunks  jumpers  blocks  steals  replays  sunk%  torso-in%');
      for (const [court, a, b] of pairs) {
        const res = await page.evaluate(([court, a, b, secs]) => {
          const o = window.__oop;
          o.settings.arena = court; o.settings.team = a; o.settings.rival = b; o.setArena(court);
          o.startGame('match');
          const g = o.game; g.autopilot = true;
          const ev = {}; const st = g.style.bind(g);
          g.style = (s, t, p) => { ev[t] = (ev[t] || 0) + 1; return st(s, t, p); };
          const clipV = new window.__oop.THREE.Vector3(); let wheelN = 0, wheelSunk = 0, torsoN = 0, torsoIn = 0;
          let shots = 0, dunks = 0, nan = false, ballStill = 0, replayFrames = 0, replays = 0, wasPlaying = false;
          const W = g.world, bad = {};
          const flag = (k) => { bad[k] = (bad[k] || 0) + 1; };
          const since = new Map(g.skaters.map((s) => [s, [s.state, 0]]));
          const rs = g.releaseShot.bind(g); g.releaseShot = (...x) => { shots++; return rs(...x); };
          const ds = g.dunkSlam.bind(g); g.dunkSlam = (s) => { dunks++; return ds(s); };
          for (let k = 0; k < 60 * secs; k++) {
            g.update(1 / 60);
            if (g.replay.playing && !wasPlaying) replays++; wasPlaying = g.replay.playing;
            if (k % 10 === 0) { g.sync(1 / 6); for (const s of g.skaters) if (!Number.isFinite(s.pos.x + s.pos.y + s.pos.z)) nan = true; }
            if (k % 10 === 0) {
              // clipping: wheels in the floor, torsos inside solid geometry
              for (const s of g.skaters) {
                const m = s.model; m.root.updateMatrixWorld(true);
                if (s.state === 'skate' && s.grounded) {
                  let lo = 9;
                  for (const f of [m.footL, m.footR]) { clipV.set(0, -0.248, 0.045); f.localToWorld(clipV); const gg = W.groundAt(clipV.x, clipV.z); if (gg < 30) lo = Math.min(lo, clipV.y - gg); }
                  if (lo < 9) { wheelN++; if (lo < -0.08) wheelSunk++; }
                }
                clipV.set(0, 0.3, 0); m.torso.localToWorld(clipV);
                torsoN++;
                if (W.groundAt(clipV.x, clipV.z) - clipV.y > 0.05) {
                  let free = false;
                  for (let a = 0; a < 8 && !free; a++) free = W.groundAt(clipV.x + Math.cos(a * 0.785) * 0.15, clipV.z + Math.sin(a * 0.785) * 0.15) <= clipV.y;
                  if (!free) torsoIn++;
                }
              }
            }
            if (g.replay.playing) { replayFrames++; continue; } // poses are frozen recordings during a replay
            // invariants
            for (const s of g.skaters) {
              const p = s.pos;
              if (p.x < W.minX - 0.5 || p.x > W.maxX + 0.5 || p.z < W.minZ - 0.5 || p.z > W.maxZ + 0.5 || p.y > 30) flag('skater left the world');
              const t = since.get(s); if (t[0] === s.state) t[1] += 1 / 60; else { t[0] = s.state; t[1] = 0; }
              const lim = { stun: 4, grind: 9, wall: 5, dunk: 2.5, hang: 3, air: 8 }[s.state];
              if (lim && t[1] > lim) { flag(`skater stuck in ${s.state}`); t[1] = 0; }
            }
            const b = g.ball, bp = b.pos;
            if (!b.owner && W.groundAt(bp.x, bp.z) > bp.y + 0.4 && W.groundAt(bp.x, bp.z) < 30) flag('free ball inside geometry');
            if (!b.owner && b.vel.length() < 0.2 && g.state === 'play') { ballStill += 1 / 60; if (ballStill > 8) { flag('ball dead for 8s'); ballStill = 0; } } else ballStill = 0;
          }
          return { score: g.score, shots, dunks, blocks: (ev['REJECTED!'] || 0) + (ev['STUFFED!'] || 0), steals: ev['STEAL!'] || 0, nan, bad, replays, sunk: wheelN ? wheelSunk / wheelN : 0, torsoIn: torsoN ? torsoIn / torsoN : 0 };
        }, [court, a, b, SIM_SECONDS]);
        console.log(`  ${court.padEnd(12)} ${String(res.score[0]).padStart(2)}–${String(res.score[1]).padEnd(4)} ${String(res.dunks).padStart(5)} ${String(res.shots).padStart(8)} ${String(res.blocks).padStart(7)} ${String(res.steals).padStart(7)} ${String(res.replays).padStart(8)} ${(res.sunk * 100).toFixed(1).padStart(6)} ${(res.torsoIn * 100).toFixed(2).padStart(10)}`);
        if (res.nan) fail(`${court}: a skater position went NaN`);
        for (const [k, n] of Object.entries(res.bad)) fail(`${court}: ${k} (${n}x)`);
        if (res.sunk > 0.05) fail(`${court}: skates sunk >8 cm into the floor in ${(res.sunk * 100).toFixed(1)}% of grounded frames`);
        if (res.torsoIn > 0.01) fail(`${court}: torsos inside solid geometry in ${(res.torsoIn * 100).toFixed(1)}% of frames`);
        if (res.score[0] + res.score[1] === 0) fail(`${court}: nobody scored in ${SIM_SECONDS}s`);
      }
      if (errors.length) fail('page errors:\n    ' + [...new Set(errors)].join('\n    ')); else ok('no page errors, no invariant breaks');
      // GPU resources must not grow across repeated match start/quit
      const mem = await page.evaluate(() => {
        const o = window.__oop, info = o.renderer.info.memory, out = [];
        for (let i = 0; i < 4; i++) { o.startGame('match'); o.game.update(1 / 60); o.quitToMenu(); out.push(info.geometries + info.textures); }
        return out;
      });
      if (mem[3] > mem[1] + 20) fail(`GPU resources grow across matches: ${mem.join(' -> ')}`); else ok(`no GPU leak across matches (${mem.join(', ')})`);
      await browser.close();
    } finally { server.kill(); }
  }
}

console.log(failures.length ? `\n\x1b[31m${failures.length} check(s) failed\x1b[0m` : '\n\x1b[32mall checks passed\x1b[0m');
process.exit(failures.length ? 1 : 0);
