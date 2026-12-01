// Renders the README sizzle reel: docs/sizzle.mp4 (with music) and docs/sizzle.webp (silent teaser).
//
//   npm run dev            (in another terminal, on port 5173)
//   node tools/make_reel.cjs [--frames-only] [--audio-only]
//   node tools/make_reel.cjs --only=1,2 --dir=<frames>      re-render some segments in place
//   node tools/make_reel.cjs --skip-frames --dir=<frames>   music + assembly from existing frames
//
// Needs Playwright (Chromium) and ffmpeg. Frames are rendered deterministically: the page's own
// animation loop is frozen and every video frame advances the game, the menus and the CSS
// animations by exactly 1/30 s. Music is recorded per segment from the game's own sequencer, each
// court with its own track, and crossfaded under the cuts.
const { chromium } = require('playwright');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const URL = process.env.REEL_URL || 'http://localhost:5173/';
const FPS = 30;
const W = 1280, H = 720;
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-'));
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
const only = arg('only')?.split(',').map(Number);
const framesDir = arg('dir') ?? path.join(work, 'frames');
fs.mkdirSync(framesDir, { recursive: true });
const onlyFrames = process.argv.includes('--frames-only') || process.argv.some((a) => a.startsWith('--only='));
const onlyAudio = process.argv.includes('--audio-only');
// --skip-frames --dir=<frames>: reuse rendered frames, record music and assemble
const skipFrames = process.argv.includes('--skip-frames');

// kinds: title | court (live action) | trick (slow-motion side shot of a forced trick) |
//        replay (a broadcast highlight replay) | jukebox | setup (crew select) | trip (road-trip map) | end
// tracks: 0 Skydeck Bounce, 1 Neon Express, 2 Radio 88.8, 3 Matsuri Breaks, 4 Skyward Sails, 5 Morning Slope
const SEGMENTS = [
  { kind: 'title', secs: 3, track: 2, section: 'B' },
  { kind: 'court', secs: 4, track: 0, section: 'B', court: 'skydeck', a: 'raiders', b: 'koi', name: 'SHIBUYA SKYDECK', song: 'Skydeck Bounce' },
  { kind: 'trick', secs: 3.5, track: 3, section: 'B', court: 'shrine', a: 'foxes', b: 'glory', trick: 'misty', name: 'MATSURI SHRINE', song: 'Matsuri Breaks', cap: 'FLIPS · CORKS · MISTYS' },
  { kind: 'court', secs: 4, track: 1, section: 'B', court: 'canal', a: 'koi', b: 'shutters', name: 'CANAL UNDERPASS', song: 'Neon Express' },
  { kind: 'trick', secs: 3.5, track: 4, section: 'B', court: 'isle', a: 'kites', b: 'raiders', trick: 'airflare', name: 'CLOUDREACH ISLE', song: 'Skyward Sails', cap: 'EVERY SKATER HAS A STYLE' },
  { kind: 'replay', secs: 5, track: 2, section: 'C', court: 'street', a: 'shutters', b: 'foxes', name: 'INSTANT REPLAY', song: 'Radio 88.8' },
  { kind: 'court', secs: 4, track: 5, section: 'B', court: 'daybreak', a: 'glory', b: 'kites', name: 'DAYBREAK HEIGHTS', song: 'Morning Slope' },
  { kind: 'jukebox', secs: 2.5, track: 3, section: 'B' },
  { kind: 'setup', secs: 3, track: 0, section: 'C' },
  { kind: 'trip', secs: 3, track: 0, section: 'C2' },
  { kind: 'end', secs: 3.5, track: 0, section: 'B4' },
];

const CAPTION_CSS = `
.reelcap { position: fixed; left: 34px; top: 64px; z-index: 99; pointer-events: none; transform: skewX(-8deg); }
.reelcap .c1 { font-family: var(--block); font-size: 40px; color: #ffd400; text-shadow: 4px 4px 0 #14082b, -2px -2px 0 #14082b; }
.reelcap .c2 { font-family: var(--mono); font-size: 16px; letter-spacing: 2px; color: #fffbe0; text-shadow: 2px 2px 0 #14082b; }
.reelend { position: fixed; inset: 0; z-index: 98; background: radial-gradient(ellipse at center, rgba(20,8,43,.55), rgba(20,8,43,0) 70%); display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; }
.reelend .e1 { font-family: var(--block); font-size: 78px; color: #ffd400; text-shadow: 6px 6px 0 #ff2e88, -3px -3px 0 #14082b; transform: rotate(-4deg); }
.reelend .e2 { font-family: var(--tag); font-size: 34px; color: #1ee3ff; text-shadow: 3px 3px 0 #14082b; margin-top: 8px; }
.reelend .e3 { font-family: var(--mono); font-size: 16px; letter-spacing: 3px; color: #fffbe0; text-shadow: 2px 2px 0 #14082b; margin-top: 22px; }
.hint { display: none !important; }`;

async function main() {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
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
  await page.addStyleTag({ content: CAPTION_CSS });
  await page.evaluate(() => { window.__oop.settings.quality = 3; window.__freeze = true; window.__reelT = performance.now(); });

  if (!onlyAudio && !skipFrames) {
    let n = 0;
    // advance everything by one video frame and grab it
    const shoot = async (side = false) => {
      await page.evaluate(([dtMs, side]) => {
        window.__reelT += dtMs;
        window.__oop.tick(window.__reelT);
        const h = window.__reelTrick, o = window.__oop;
        if (side && h && o.game) {
          // slow-motion side-on shot that orbits a little, so flips and rolls read clearly
          const c = o.game.camera.cam, W = o.game.world, R = 3.8;
          if (window.__reelAng === undefined) {
            // the clearest side-on angle: nothing solid and no other skater between the lens and the trick
            let best = -1e9;
            for (let i = 0; i < 16; i++) {
              const a = i * Math.PI / 8;
              let sc = -Math.abs(Math.cos(a - h.facing)) * 2; // prefer side-on
              for (let t = 0.15; t <= 1; t += 0.085) {
                const x = h.pos.x + Math.sin(a) * R * t, z = h.pos.z + Math.cos(a) * R * t, y = h.pos.y + 1 + 0.2 * t;
                if (W.groundAt(x, z) > y - 0.3) sc -= 6;
                if (x < W.minX || x > W.maxX || z < W.minZ || z > W.maxZ) sc -= 6;
                for (const s of o.game.skaters) if (s !== h && Math.hypot(s.pos.x - x, s.pos.z - z) < 1.2 && Math.abs(s.pos.y - h.pos.y) < 2.5) sc -= 3;
              }
              if (sc > best) { best = sc; window.__reelAng = a; }
            }
          }
          const a = window.__reelAng + Math.sin(window.__reelT / 1400) * 0.25;
          const want = new o.THREE.Vector3(h.pos.x + Math.sin(a) * R, h.pos.y + 1.1, h.pos.z + Math.cos(a) * R);
          want.y = Math.max(want.y, W.groundAt(want.x, want.z) + 0.6);
          window.__reelCam = window.__reelCam ? window.__reelCam.lerp(want, 0.25) : want.clone();
          c.position.copy(window.__reelCam); c.lookAt(h.pos.x, h.pos.y + 0.9, h.pos.z);
          if (c.fov !== 55) { c.fov = 55; c.updateProjectionMatrix(); }
          o.post.render(o.scene, c, window.__reelT / 1000);
        } else { window.__reelCam = null; window.__reelAng = undefined; }
        for (const a of document.getAnimations()) { if (a.playState !== 'paused') a.pause(); a.currentTime = (Number(a.currentTime) || 0) + dtMs; }
      }, [1000 / FPS, side]);
      await page.screenshot({ path: path.join(framesDir, `f${String(n++).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 92 });
    };
    const caption = (a, b) => page.evaluate(([a, b]) => {
      document.querySelector('.reelcap')?.remove(); document.querySelector('.reelend')?.remove();
      if (a === 'END') { const d = document.createElement('div'); d.className = 'reelend'; d.innerHTML = b; document.body.appendChild(d); return; }
      if (!a) return;
      const d = document.createElement('div'); d.className = 'reelcap'; d.innerHTML = `<div class="c1">${a}</div><div class="c2">♪ ${b}</div>`; document.body.appendChild(d);
    }, [a, b]);

    for (const [si, seg] of SEGMENTS.entries()) {
      const frames = Math.round(seg.secs * FPS);
      if (only && !only.includes(si)) { n += frames; continue; }
      console.log(`${seg.kind} ${seg.court ?? ''} (${frames} frames)`);
      if (seg.kind === 'title' || seg.kind === 'end') {
        if (seg.kind === 'end') await page.evaluate(() => { const o = window.__oop; o.quitToMenu(); o.setArena('isle'); document.querySelector('.menu').style.visibility = 'hidden'; });
        await caption(seg.kind === 'end' ? 'END' : '', '<div class="e1">TOKYO SKY RIOT</div><div class="e2">street hoops on wheels</div><div class="e3">6 COURTS · 6 CREWS · 23 AIR TRICKS · PLAYS IN YOUR BROWSER</div>');
      } else if (seg.kind === 'trick') {
        await caption('', '');
        const ok = await page.evaluate((s) => {
          const o = window.__oop;
          o.settings.arena = s.court; o.settings.team = s.a; o.settings.rival = s.b; o.setArena(s.court);
          o.startGame('match');
          const g = o.game; g.autopilot = true; g.o.replays = 'off';
          // fast-forward to a big air just after take-off, without the ball
          for (let k = 0; k < 60 * 90; k++) {
            g.update(1 / 60);
            if (k % 6 === 0) g.sync(0.1);
            const h = g.human;
            const alone = g.skaters.every((o2) => o2 === h || Math.hypot(o2.pos.x - h.pos.x, o2.pos.z - h.pos.z) > 5);
            if (k > 60 * 5 && h.state === 'air' && h.airTime < 0.12 && !h.hasBall(g) && h.airLeft(g) > 0.95 && (alone || k > 60 * 80)) {
              g.sync(1 / 60);
              const st = h.style, w = st.weights;
              st.weights = { [s.trick]: 1e6 };
              h.airTrickIds = [];
              h.doTrick(g);
              st.weights = w;
              g.o.timeScale = 0.35; // slow motion
              window.__reelTrick = h;
              for (const a of document.getAnimations()) { try { a.finish(); } catch { /* looping */ } }
              return true;
            }
          }
          return false;
        }, seg);
        if (!ok) console.log('  (no big air found)');
        await caption(seg.cap, seg.song);
      } else if (seg.kind === 'replay') {
        await caption('', '');
        await page.evaluate((s) => {
          const o = window.__oop;
          o.settings.arena = s.court; o.settings.team = s.a; o.settings.rival = s.b; o.setArena(s.court);
          o.startGame('match');
          const g = o.game; g.autopilot = true; g.o.replays = 'all';
          for (let k = 0; k < 60 * 150 && !g.replay.playing; k++) { g.update(1 / 60); if (k % 6 === 0) g.sync(0.1); }
          for (const a of document.getAnimations()) { try { a.finish(); } catch { /* looping */ } }
        }, seg);
        await caption(seg.name, seg.song);
      } else if (seg.kind === 'jukebox') {
        await caption('', '');
        await page.evaluate(async () => {
          const o = window.__oop;
          o.quitToMenu(); o.setArena('shrine');
          const tracks = await import('/src/audio/tracks.ts');
          o.music.start(tracks.ALL_TRACKS[3]);
          for (let i = 0; i < 15; i++) { window.__reelT += 1000 / 30; o.tick(window.__reelT); } // past the menu's input lock
          [...document.querySelectorAll('.menu .mitem')].find((e) => /JUKEBOX/.test(e.textContent)).click();
        });
        await page.waitForTimeout(400);
        await page.evaluate(() => { window.__oop.menu?.refresh?.(); });
      } else if (seg.kind === 'court') {
        await caption('', '');
        await page.evaluate((s) => {
          const o = window.__oop;
          o.settings.arena = s.court; o.settings.team = s.a; o.settings.rival = s.b; o.setArena(s.court);
          o.startGame('match');
          const g = o.game; g.autopilot = true; g.o.replays = 'off';
          // fast-forward (unrendered) to a moment with the player flying, grinding or dunking
          for (let k = 0; k < 60 * 45; k++) {
            g.update(1 / 60);
            if (k % 6 === 0) g.sync(0.1);
            const h = g.human;
            if (k > 60 * 7 && (h.state === 'grind' || h.state === 'wall' || h.state === 'dunk' || (h.state === 'air' && h.pos.y > 1.6))) break;
          }
          g.sync(1 / 60);
          // banners fired during the fast-forward have played out
          for (const a of document.getAnimations()) { try { a.finish(); } catch { /* looping */ } }
        }, seg);
        await caption(seg.name, seg.song);
      } else if (seg.kind === 'setup') {
        await caption('', '');
        await page.evaluate(() => { const o = window.__oop; o.settings.team = 'foxes'; o.settings.rival = 'glory'; o.quitToMenu(() => o.crewMenu('match')); });
      } else if (seg.kind === 'trip') {
        await page.evaluate(async () => {
          const rt = await import('/src/game/roadtrip.ts');
          const t = rt.planTrip('foxes');
          [[12, 8], [14, 6], [11, 9]].forEach((sc) => rt.recordResult(t, sc));
          window.__oop.roadTripMenu();
        });
      }
      if (seg.kind === 'trick') {
        for (let i = 0; i < frames; i++) await shoot(true);
        await page.evaluate(() => { window.__reelTrick = null; });
      } else for (let i = 0; i < frames; i++) await shoot();
    }
    console.log(`${n} frames in ${framesDir}`);
  }

  // ---- music: record each segment's section in real time, slightly long for the crossfades
  const parts = [];
  if (!onlyFrames) {
    await page.evaluate(() => { window.__freeze = false; });
    for (let i = 0; i < SEGMENTS.length; i++) {
      const seg = SEGMENTS[i];
      const b64 = await page.evaluate(async ([idx, section, ms]) => {
        const tracks = await import('/src/audio/tracks.ts');
        const eng = window.__oop.audio, seq = window.__oop.music;
        await eng.ctx.resume();
        seq.start(tracks.ALL_TRACKS[idx]); seq.jumpTo(section);
        const dest = eng.ctx.createMediaStreamDestination();
        eng.master.connect(dest);
        const rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm' });
        const chunks = [];
        rec.ondataavailable = (e) => chunks.push(e.data);
        await new Promise((r) => setTimeout(r, 120));
        rec.start();
        await new Promise((r) => setTimeout(r, ms));
        rec.stop();
        await new Promise((r) => { rec.onstop = r; });
        eng.master.disconnect(dest);
        const buf = new Uint8Array(await new Blob(chunks).arrayBuffer());
        let s = ''; for (let k = 0; k < buf.length; k++) s += String.fromCharCode(buf[k]);
        return btoa(s);
      }, [seg.track, seg.section, Math.round((seg.secs + 0.6) * 1000)]);
      const f = path.join(work, `a${i}.webm`);
      fs.writeFileSync(f, Buffer.from(b64, 'base64'));
      parts.push(f);
      console.log(`music ${i}: track ${seg.track} ${seg.section}`);
    }
  }
  await browser.close();
  if (onlyFrames || onlyAudio) { console.log('work dir:', work); return; }

  // ---- mix: trim each part to its segment (+0.3 s overlap) and crossfade the joins
  const ff = (args) => { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' }); if (r.status) throw new Error('ffmpeg failed'); };
  const XF = 0.3;
  const inputs = parts.flatMap((p) => ['-i', p]);
  let filter = parts.map((_, i) => `[${i}:a]atrim=0:${(SEGMENTS[i].secs + (i < parts.length - 1 ? XF : 0)).toFixed(3)},asetpts=PTS-STARTPTS[p${i}]`).join(';');
  let prev = 'p0';
  for (let i = 1; i < parts.length; i++) { filter += `;[${prev}][p${i}]acrossfade=d=${XF}:c1=tri:c2=tri[x${i}]`; prev = `x${i}`; }
  const total = SEGMENTS.reduce((a, s) => a + s.secs, 0);
  filter += `;[${prev}]afade=t=in:d=0.4,afade=t=out:st=${(total - 1.2).toFixed(2)}:d=1.2,loudnorm=I=-15:TP=-1.5[mix]`;
  const audio = path.join(work, 'mix.m4a');
  ff([...inputs, '-filter_complex', filter, '-map', '[mix]', '-c:a', 'aac', '-b:a', '160k', audio]);

  fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true });
  const mp4 = path.join(ROOT, 'docs/sizzle.mp4');
  ff(['-framerate', String(FPS), '-i', path.join(framesDir, 'f%05d.jpg'), '-i', audio,
    '-vf', `scale=960:540:flags=lanczos,fade=t=in:d=0.4,fade=t=out:st=${(total - 0.8).toFixed(2)}:d=0.8,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '32', '-tune', 'animation', '-movflags', '+faststart', '-c:a', 'copy', '-shortest', mp4]);

  // silent animated WebP teaser for the README: a second from each court clip
  let t = 0; const picks = [];
  for (const s of SEGMENTS) { if (['court', 'trick', 'replay'].includes(s.kind)) picks.push(t + (s.kind === 'replay' ? 2.5 : 1.2)); t += s.secs; }
  const sel = picks.map((p) => `between(t,${p.toFixed(2)},${(p + 1.3).toFixed(2)})`).join('+');
  const gif = path.join(ROOT, 'docs/sizzle.webp');
  ff(['-i', mp4, '-vf', `select='${sel}',setpts=N/(10*TB),fps=10,scale=440:-1:flags=lanczos`, '-an', '-c:v', 'libwebp_anim', '-quality', '40', '-compression_level', '6', '-loop', '0', gif]);
  for (const f of [mp4, gif]) console.log(`${path.relative(ROOT, f)}  ${(fs.statSync(f).size / 1e6).toFixed(1)} MB`);
}

main().catch((e) => { console.error(e); process.exit(1); });
