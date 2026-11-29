import '@fontsource/bungee';
import '@fontsource/permanent-marker';
import '@fontsource/rubik-mono-one';
import './style.css';
import * as THREE from 'three';
import { Input } from './core/input';
import { ARENAS, getArena } from './world/arenas';
import type { Arena } from './world/kit';
import { Game, Mode } from './game/game';
import { RAIDERS, KOI } from './game/roster';
import { HUD } from './ui/hud';
import { Menu, MenuScreen } from './ui/menu';
import { TouchControls } from './ui/touch';
import { Overlay } from './render/fx';
import { Post } from './render/post';
import { beatClock } from './game/anim';
import { AudioEngine } from './audio/engine';
import { Sequencer } from './audio/sequencer';
import { MATCH_TRACKS, RADIO_888 } from './audio/tracks';
import { GAME_TITLE, GAME_SUBTITLE, MATCH } from './config';

// ---------------------------------------------------------------------------
// settings
// ---------------------------------------------------------------------------
interface Settings { quality: number; music: number; sfx: number; invertY: boolean; difficulty: number; length: number; arena?: string; }
const QUALITY = ['AUTO', 'LOW', 'MEDIUM', 'HIGH'];
// AUTO = MEDIUM effects with dynamic resolution
const DIFF = ['CHILL', 'STREET', 'LEGEND'];
const LENGTHS = [120, 180, 300];
const defaults: Settings = { quality: 0, music: 8, sfx: 9, invertY: false, difficulty: 1, length: 1 };
function loadSettings(): Settings {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem('skyriot.settings') || '{}') }; } catch { return { ...defaults }; }
}
function saveSettings(s: Settings) { try { localStorage.setItem('skyriot.settings', JSON.stringify(s)); } catch { /* private mode */ } }
const settings = loadSettings();

// ---------------------------------------------------------------------------
// boot
// ---------------------------------------------------------------------------
const app = document.getElementById('app')!;
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setSize(innerWidth, innerHeight);
app.appendChild(renderer.domElement);
renderer.domElement.className = 'gl';
const post = new Post(renderer);

const boot = document.createElement('div');
boot.className = 'boot';
boot.innerHTML = `
  <div class="logo"><span class="l0">${GAME_TITLE.split(' ')[0]}</span><span class="l1">${GAME_TITLE.split(' ').slice(1).join(' ')}</span><span class="l2">${GAME_SUBTITLE}</span></div>
  <div class="bar"><div class="fill"></div></div>
  <div class="bmsg">tuning the turntables…</div>`;
app.appendChild(boot);
const bootFill = boot.querySelector('.fill') as HTMLElement;
const bootMsg = boot.querySelector('.bmsg') as HTMLElement;
const progress = (p: number, msg?: string) => { bootFill.style.transform = `scaleX(${p})`; if (msg) bootMsg.textContent = msg; };

const overlay = new Overlay();
app.appendChild(overlay.canvas);
const hud = new HUD(app);
const menu = new Menu(app);
const input = new Input(renderer.domElement);
input.invertY = settings.invertY;
const touch = new TouchControls(app, input);

const scene = new THREE.Scene();
let arena: Arena;
let arenaId = 'skydeck';
let audio: AudioEngine | null = null;
let music: Sequencer | null = null;
let game: Game | null = null;
let trackIdx = 0;

const menuCam = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1500);

async function init() {
  progress(0.05, 'loading fonts…');
  await Promise.all([
    document.fonts.load('40px "Bungee"'), document.fonts.load('40px "Permanent Marker"'), document.fonts.load('40px "Rubik Mono One"'),
  ]).catch(() => undefined);
  progress(0.15, 'spraying the walls…');
  await new Promise((r) => setTimeout(r, 30));
  setArena(ARENAS.some((a) => a.id === settings.arena) ? settings.arena! : 'skydeck');
  applyQuality();
  progress(0.35, 'sampling the breaks…');
  try {
    audio = new AudioEngine();
    audio.setMusicVolume(settings.music / 10);
    audio.setSfxVolume(settings.sfx / 10);
    await audio.init((p) => progress(0.35 + p * 0.6));
    music = new Sequencer(audio);
  } catch (e) {
    console.warn('audio disabled', e);
    audio = null;
  }
  progress(1, '');
  // warm up shaders
  renderer.compile(scene, menuCam);
  boot.classList.add('ready');
  bootMsg.innerHTML = input.lastDevice === 'touch' ? 'TAP TO START' : 'PRESS ANY KEY';
  const start = () => {
    window.removeEventListener('keydown', start);
    window.removeEventListener('pointerdown', start);
    clearInterval(padPoll);
    audio?.resume();
    boot.classList.add('gone');
    setTimeout(() => boot.remove(), 600);
    music?.start(RADIO_888);
    mainMenu();
  };
  const padPoll = window.setInterval(() => {
    for (const p of navigator.getGamepads?.() ?? []) if (p && p.buttons.some((b) => b.pressed)) start();
  }, 100);
  window.addEventListener('keydown', start);
  window.addEventListener('pointerdown', start);
}

// ---------------------------------------------------------------------------
// menus
// ---------------------------------------------------------------------------
const uiBlip = () => audio?.fx('tick', 0.35, 1.5);
const uiSelect = () => audio?.fx('scr4', 0.35, 1.1);
menu.onMove = uiBlip;
menu.onSelect = uiSelect;

function setArena(id: string) {
  if (arena && arenaId === id) return;
  if (arena) scene.remove(arena.group);
  arenaId = id;
  arena = getArena(id);
  arena.ambientInteractives = true;
  scene.add(arena.group);
  scene.fog = new THREE.Fog(arena.fog.color, arena.fog.near, arena.fog.far);
  applyQuality();
  renderer.compile(scene, menuCam);
}

function arenaMenu(mode: Mode) {
  const items = ARENAS.map((a) => ({
    label: a.name,
    focus: () => setArena(a.id),
    action: () => { settings.arena = a.id; saveSettings(settings); setArena(a.id); startGame(mode); },
  }));
  menu.show({
    title: 'CHOOSE A COURT', subtitle: mode === 'match' ? 'QUICK MATCH • 3 v 3' : 'FREE SKATE', back: mainMenu,
    items: [...items, { label: 'BACK', action: mainMenu }],
    html: `<div class="arenablurb">${ARENAS.map((a) => `<div><b>${a.name}</b> — ${a.blurb}</div>`).join('')}</div>`,
    startAt: Math.max(0, ARENAS.findIndex((a) => a.id === arenaId)),
  });
}

function mainMenu() {
  hud.show(false);
  touch.show(false);
  audio?.muffle(0);
  menu.show({
    title: `<span class="t0">${GAME_TITLE.split(' ')[0]}</span>${GAME_TITLE.split(' ').slice(1).join(' ')}`, subtitle: GAME_SUBTITLE, cls: 'main',
    items: [
      { label: 'QUICK MATCH', action: () => arenaMenu('match') },
      { label: 'FREE SKATE', action: () => arenaMenu('freeskate') },
      { label: 'HOW TO PLAY', action: () => howTo(mainMenu) },
      { label: 'SETTINGS', action: () => settingsMenu(mainMenu) },
    ],
    footer: 'RHYTHM RAIDERS vs CHROME KOI • SHIBUYA SKYDECK',
  });
}

const CONTROLS = `
<table class="ctrl">
<tr><th></th><th>KEYBOARD / MOUSE</th><th>GAMEPAD</th><th>TOUCH</th></tr>
<tr><td>Skate</td><td>W A S D</td><td>Left stick</td><td>Left side drag</td></tr>
<tr><td>Camera</td><td>Mouse (click to lock) · C recentre</td><td>Right stick · L3/R3</td><td>Right side drag</td></tr>
<tr><td>Jump / ollie</td><td>Space</td><td>A</td><td>JUMP</td></tr>
<tr><td>Shoot (hold, release at the line) · Dunk near rim</td><td>J / Left click</td><td>X</td><td>SHOOT</td></tr>
<tr><td>Pass (aim with stick) · Call for ball</td><td>K / Right click</td><td>B</td><td>PASS</td></tr>
<tr><td>Steal · Swipe</td><td>L / E</td><td>Y</td><td>STEAL</td></tr>
<tr><td>Boost (ram the carrier to body check)</td><td>Shift</td><td>LT / RT</td><td>BOOST</td></tr>
<tr><td>Air trick (spin)</td><td>Q</td><td>LB / RB</td><td>TRICK</td></tr>
<tr><td>Pause</td><td>Esc / P</td><td>Start</td><td>II</td></tr>
</table>
<div class="tips">
<b>Style feeds the game.</b> Grind rails, catch big air off the quarter pipes and spin to build combos.
Combos refill <b>BOOST</b> and charge <b>FUNK</b>. When FUNK is full your next shot or dunk is guaranteed and worth +1.<br/>
Land jumps <i>straight</i>. Bail mid-spin and you drop the ball. Rails and kickers lead straight to the rim, so dunk from the air.<br/><br/>
<b>The deck:</b> <b>launch pads</b> by each hoop fire you skyward, so press SHOOT in the air to dunk. Get airborne near the rim and your teammate throws an
<b>ALLEY-OOP</b> (3 pts); with the ball, PASS to a flying teammate for the same. Skate fast beside the <b>wall-ride boards</b> and jump to ride them, then jump again to kick off.
<b>Boost rings</b> give a burst of speed. <b>Rails are solid</b>: jump onto them, or brush one at speed to hop on automatically. The centre <b>rail ring</b> (open at both ends) and the funbox ledges chain grinds. Grab <b>power-ups</b>: TURBO (endless boost), MAGNET (steals and catches),
FUNK (instant Funk), QUAKE (knocks back nearby rivals). Skate through the four <b>TAG</b> spots; hold three for <b>TERRITORY</b>, which boosts shooting and recharge.
Watch out for the patrol <b>drones</b> behind the baselines. The trailing team recharges faster.<br/><br/>
<b>Courts:</b> <b>Canal Underpass</b> has water <b>currents</b> that sweep you along the banks, high <b>pipe rails</b> across the court, and a centre <b>geyser</b> that erupts every few seconds (it throws the ball too).
Dodge the trash barges. <b>Matsuri Shrine</b> has <b>taiko drums</b> that launch you much higher if you hit them <b>on the beat</b>; the giant <b>torii beams</b> are grind rails,
and the stone stairs have handrails. Mind the parade float. <b>Harbor Shotengai</b>: every shopfront is wall-rideable and the awnings are rails, but get off the
cross street when the crossing lights flash. <b>Cloudreach Isle</b>: ride the updrafts onto the mesas and watch for <b>wind gusts</b> bending your shots.
<b>Daybreak Heights</b>: grind the stair handrails down the hill, ride the retaining wall, and climb the sloping streets to the terrace guardrail. Mind the delivery van up there.
</div>`;

function howTo(back: () => void) {
  menu.show({ title: 'HOW TO PLAY', items: [{ label: 'BACK', action: back }], html: CONTROLS, back, cls: 'wide' });
}

function settingsMenu(back: () => void) {
  const apply = () => {
    saveSettings(settings);
    audio?.setMusicVolume(settings.music / 10);
    audio?.setSfxVolume(settings.sfx / 10);
    input.invertY = settings.invertY;
    autoTier = 0;
    applyQuality();
  };
  const cyc = (k: keyof Settings, n: number) => (d: number) => { (settings[k] as number) = ((settings[k] as number) + d + n) % n; apply(); };
  const vol = (k: 'music' | 'sfx') => (d: number) => { settings[k] = Math.max(0, Math.min(10, settings[k] + d)); apply(); };
  menu.show({
    title: 'SETTINGS', back: () => { apply(); back(); },
    items: [
      { label: 'GRAPHICS', value: () => QUALITY[settings.quality], change: cyc('quality', QUALITY.length) },
      { label: 'DIFFICULTY', value: () => DIFF[settings.difficulty], change: cyc('difficulty', DIFF.length) },
      { label: 'MATCH LENGTH', value: () => `${LENGTHS[settings.length] / 60} MIN`, change: cyc('length', LENGTHS.length) },
      { label: 'MUSIC', value: () => '█'.repeat(settings.music) + '░'.repeat(10 - settings.music), change: vol('music') },
      { label: 'SFX', value: () => '█'.repeat(settings.sfx) + '░'.repeat(10 - settings.sfx), change: vol('sfx') },
      { label: 'INVERT CAMERA Y', value: () => (settings.invertY ? 'ON' : 'OFF'), change: () => { settings.invertY = !settings.invertY; apply(); } },
      { label: 'BACK', action: () => { apply(); back(); } },
    ],
  });
}

function pauseMenu() {
  if (!game) return;
  game.paused = true;
  input.exitPointerLock();
  audio?.muffle(0.75);
  audio?.loop('roll', 0); audio?.loop('grind', 0);
  menu.show({
    title: 'PAUSED', back: resume,
    items: [
      { label: 'RESUME', action: resume },
      { label: 'RESTART', action: () => startGame(game!.o.mode) },
      { label: 'HOW TO PLAY', action: () => howTo(pauseMenu) },
      { label: 'SETTINGS', action: () => settingsMenu(pauseMenu) },
      { label: 'QUIT TO MENU', action: quitToMenu },
    ],
  });
}

function resume() {
  menu.hide();
  audio?.muffle(0);
  if (game) game.paused = false;
  input.requestPointerLock();
}

function quitToMenu() {
  game?.dispose();
  game = null;
  input.exitPointerLock();
  music?.start(RADIO_888);
  mainMenu();
}

function results(score: [number, number]) {
  if (!game) return;
  input.exitPointerLock();
  const won = score[0] > score[1];
  menu.show({
    title: won ? 'VICTORY' : 'DEFEAT', subtitle: `RAIDERS ${score[0]} — ${score[1]} KOI`, cls: won ? 'win' : 'lose',
    items: [
      { label: 'REMATCH', action: () => startGame('match') },
      { label: 'MAIN MENU', action: quitToMenu },
    ],
    footer: `STYLE POINTS: ${game.styleScore.toLocaleString()}`,
  });
}

function startGame(mode: Mode) {
  menu.hide();
  game?.dispose();
  MATCH.length = LENGTHS[settings.length];
  game = new Game({
    scene, arena, input, hud, overlay, audio, music, mode,
    teamA: RAIDERS, teamB: KOI, difficulty: settings.difficulty / 2,
    onEnd: (s) => results(s),
  });
  applyQuality();
  hud.show(true, mode === 'match');
  touch.show(input.lastDevice === 'touch');
  hud.setHint(input.lastDevice === 'touch' ? '' : input.lastDevice === 'gamepad'
    ? 'X shoot · B pass · A jump · Y steal · RT boost · RB trick'
    : 'click to lock mouse · J shoot · K pass · SPACE jump · L steal · SHIFT boost · Q trick');
  const tr = [...MATCH_TRACKS, RADIO_888].find((t) => t.id === arena.track) ?? MATCH_TRACKS[trackIdx++ % MATCH_TRACKS.length];
  music?.start(tr);
  hud.nowPlaying(tr.title, tr.artist);
  audio?.muffle(0);
  input.requestPointerLock();
}

renderer.domElement.addEventListener('click', () => { if (game && !game.paused && !menu.open) input.requestPointerLock(); });

// ---------------------------------------------------------------------------
// quality / dynamic resolution
// ---------------------------------------------------------------------------
let dynScale = 0.85;
/** AUTO steps down through these tiers when resolution scaling alone can't hold the frame rate */
let autoTier = 0; // 0 = full effects, 1 = no bloom, 2 = no post + low detail
const basePR = Math.min(devicePixelRatio || 1, 1.5);
function applyQuality() {
  const q = settings.quality;
  const s = q === 0 ? dynScale : q === 1 ? 0.6 : q === 2 ? 0.8 : 1;
  renderer.setPixelRatio(basePR * s);
  // LOW: straight render, low detail. MEDIUM/AUTO: bloom + ink edges + grade. HIGH: adds 4x MSAA.
  const low = q === 1 || (q === 0 && autoTier >= 2);
  post.enabled = !low;
  post.configure({ msaa: q === 3 ? 4 : 0, bloom: !(q === 0 && autoTier >= 1), edges: true });
  post.setSize();
  arena?.setDetail(!low);
  if (game) game.trailsEnabled = !low;
}
applyQuality();

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  post.setSize();
  menuCam.aspect = innerWidth / innerHeight;
  menuCam.updateProjectionMatrix();
  if (game) { game.camera.cam.aspect = innerWidth / innerHeight; game.camera.cam.updateProjectionMatrix(); }
});

// ---------------------------------------------------------------------------
// main loop
// ---------------------------------------------------------------------------
const STEP = 1 / 60;
let acc = 0;
let last = performance.now();
let frameAvg = 16;
let qualityT = 0;
let menuT = 0;

function frame(now: number) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  frameAvg = frameAvg * 0.95 + dt * 1000 * 0.05;
  input.poll();
  const f = input.frame;
  beatClock.beats = music?.playing ? music.beats : now / 500;

  if (!arena) return;
  if ((window as unknown as { __freeze?: boolean }).__freeze) return;

  if (menu.open) menu.update(dt, f);

  if (game) {
    if (f.pressed.pause && !menu.open) pauseMenu();
    if (!game.paused) {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 4) { game.update(STEP); acc -= STEP; n++; input.consumeEdges(); }
      if (acc > STEP * 4) acc = 0;
    }
    game.sync(dt);
    overlay.update(dt);
    post.hype = Math.max(game.hype, post.hype - dt * 1.5);
    game.hype = 0;
    post.render(scene, game.camera.cam, now / 1000);
  } else {
    // attract mode: slow orbit of the arena
    menuT += dt;
    arena.update(dt, menuT);
    const a = menuT * 0.07;
    menuCam.position.set(Math.cos(a) * arena.orbit.rx, arena.orbit.h + Math.sin(menuT * 0.2) * 2, Math.sin(a) * arena.orbit.rz);
    menuCam.lookAt(0, 2, 0);
    overlay.speed = 0;
    overlay.update(dt);
    post.render(scene, menuCam, now / 1000);
  }

  if (!game || game.paused) input.consumeEdges();

  // dynamic resolution (AUTO): keep integrated GPUs near 60fps
  qualityT += dt;
  if (settings.quality === 0 && qualityT > 1.5) {
    qualityT = 0;
    if (frameAvg > 21 && dynScale > 0.5) { dynScale = Math.max(0.5, dynScale - 0.1); applyQuality(); }
    else if (frameAvg > 24 && autoTier < 2) { autoTier++; applyQuality(); }
    else if (frameAvg < 15 && dynScale < 1) { dynScale = Math.min(1, dynScale + 0.05); applyQuality(); }
  }
}
requestAnimationFrame(frame);
void init();

// debug handle for testing in the console
(window as unknown as { __oop: unknown }).__oop = { get game() { return game; }, get audio() { return audio; }, get music() { return music; }, startGame, settings, renderer, scene, THREE, post, beatClock, setArena };
