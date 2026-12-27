import '@fontsource/bungee';
import '@fontsource/permanent-marker';
import '@fontsource/rubik-mono-one';
import './style.css';
import * as THREE from 'three';
import { Input, LAYOUTS, keysFor, type KeyLayout } from './core/input';
import { ARENAS, getArena, arenaKey } from './world/arenas';
import type { Arena } from './world/kit';
import { Game, Mode } from './game/game';
import { TEAMS, Team, teamById, homeTeam, applyTeams, teamStats } from './game/teams';
import { japanMap } from './ui/japanmap';
import { Coach } from './ui/coach';
import { routeMap, trip as travel, fmtH } from './ui/japanmap';
import { TWISTS, planTrip, stopRival, recordResult, finished, loadTrip, saveTrip, tripsDone, type Trip } from './game/roadtrip';
import { trickById } from './game/tricks';
import { GoalsChallenge, AttackChallenge, DunkChallenge, goalStars, goalsFor, bestScore, type ChallengeResult } from './game/challenge';
import type { SkaterStats } from './game/skater';
import { CharacterModel } from './game/character';
import type { AnimInput } from './game/anim';
import { HUD } from './ui/hud';
import { Menu, MenuScreen } from './ui/menu';
import { TouchControls } from './ui/touch';
import { Overlay } from './render/fx';
import { Post } from './render/post';
import { DynRes, EffectTier } from './render/dynres';
import { nearestFirst } from './render/view';
import { beatClock } from './game/anim';
import { AudioEngine } from './audio/engine';
import { Sequencer } from './audio/sequencer';
import { ALL_TRACKS, MATCH_TRACKS, RADIO_888 } from './audio/tracks';
import type { Track } from './audio/sequencer';
import { GAME_TITLE, GAME_SUBTITLE, MATCH, COLORS } from './config';

// ---------------------------------------------------------------------------
// settings
// ---------------------------------------------------------------------------
interface Settings { quality: number; music: number; sfx: number; invertY: boolean; difficulty: number; length: number; replays: number; speed: number; keys: number; tips: boolean; camera: number; player: number; arena?: string; team?: string; rival?: string; }
const QUALITY = ['AUTO', 'LOW', 'MEDIUM', 'HIGH'];
// AUTO = MEDIUM effects with dynamic resolution
const DIFF = ['CHILL', 'STREET', 'LEGEND'];
const LENGTHS = [120, 180, 300];
const defaults: Settings = { quality: 0, music: 8, sfx: 9, invertY: false, difficulty: 1, length: 1, replays: 0, speed: 1, keys: 0, tips: true, camera: 0, player: 0 };
const CAMERAS = ['CHASE', 'BROADCAST'] as const;
const SPEEDS = [['SLOW', 0.7], ['NORMAL', 0.8], ['FAST', 1.0]] as const;
const REPLAYS = ['HIGHLIGHTS', 'ALL', 'OFF'] as const;
function loadSettings(): Settings {
  let s: Settings;
  try { s = { ...defaults, ...JSON.parse(localStorage.getItem('skyriot.settings') || '{}') }; } catch { s = { ...defaults }; }
  // saves from older versions (or hand edits) may hold indices that no longer exist
  const idx = (k: 'quality' | 'difficulty' | 'length' | 'replays' | 'speed' | 'keys' | 'music' | 'sfx' | 'camera' | 'player', n: number) => {
    const v = s[k];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= n) (s as unknown as Record<string, number>)[k] = defaults[k];
  };
  idx('quality', 4); idx('difficulty', 3); idx('length', LENGTHS.length); idx('replays', REPLAYS.length); idx('speed', SPEEDS.length); idx('keys', 4); idx('music', 11); idx('sfx', 11); idx('camera', CAMERAS.length); idx('player', 3);
  return s;
}
function saveSettings(s: Settings) { try { localStorage.setItem('skyriot.settings', JSON.stringify(s)); } catch { /* private mode */ } }
const settings = loadSettings();
const coach = new Coach((t) => hud.setHint(t), () => settings.tips !== false);

// ---------------------------------------------------------------------------
// fullscreen (Android and desktop; iPhone Safari only via Add to Home Screen, see the manifest)
// ---------------------------------------------------------------------------
type FsDoc = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void; webkitFullscreenEnabled?: boolean };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void };
const canFullscreen = () => !!(document.fullscreenEnabled || (document as FsDoc).webkitFullscreenEnabled);
const isFullscreen = () => !!(document.fullscreenElement || (document as FsDoc).webkitFullscreenElement);
function enterFullscreen() {
  if (!canFullscreen() || isFullscreen()) return;
  const el = document.documentElement as FsEl;
  try {
    const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : (el.webkitRequestFullscreen?.(), undefined);
    // phones play in landscape; not every browser can lock it, and that's fine
    void p?.then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => undefined);
  } catch { /* not allowed here */ }
}
function exitFullscreen() {
  try { if (document.exitFullscreen) void document.exitFullscreen().catch(() => undefined); else (document as FsDoc).webkitExitFullscreen?.(); } catch { /* ignore */ }
}

// ---------------------------------------------------------------------------
// boot
// ---------------------------------------------------------------------------
const app = document.getElementById('app')!;
/** full-screen message for unrecoverable problems (no WebGL, lost GPU context) */
function fatal(msg: string) {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;z-index:999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;text-align:center;background:#1a0f3d;color:#fffbe0;font:16px/1.5 sans-serif';
  d.innerHTML = `<div style="font:28px 'Bungee',sans-serif;color:#ffd400">TOKYO SKY RIOT</div><div style="max-width:440px">${msg}</div><button style="font:16px 'Bungee',sans-serif;padding:10px 22px;border:3px solid #14082b;background:#ff2e88;color:#fffbe0;cursor:pointer">RELOAD</button>`;
  d.querySelector('button')!.addEventListener('click', () => location.reload());
  document.body.appendChild(d);
}
let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
} catch (e) {
  fatal('This game needs WebGL, which this browser or device has turned off. Try another browser, or enable hardware acceleration in your browser settings.');
  throw e;
}
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  fatal('The graphics driver reset (this can happen when a phone runs low on memory, or after sleep). Reload to keep playing.');
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
// (reading each shader's log back makes the page wait for the GPU to finish compiling it)
renderer.debug.checkShaderErrors = import.meta.env.DEV;
renderer.setOpaqueSort(nearestFirst);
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
input.layout = LAYOUTS[settings.keys] ?? LAYOUTS[0];
input.invertY = settings.invertY;
const touch = new TouchControls(app, input);
touch.onSnap = () => { if (photo.on) snapPhoto(); };
touch.onMarkers = () => { if (photo.on && game) { photo.markers = !photo.markers; game.setMarkersVisible(photo.markers); } };

const scene = new THREE.Scene();
let arena: Arena;
let arenaId = '';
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
  if (!ARENAS.some((a) => a.id === settings.arena)) settings.arena = 'skydeck';
  settings.team = teamById(settings.team).id;
  applyTeams(teamById(settings.team), rivalFor(teamById(settings.team)));
  setArena(settings.arena!);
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
  post.compile(scene, menuCam);
  boot.classList.add('ready');
  bootMsg.innerHTML = input.lastDevice === 'touch' ? 'TAP TO START' : 'PRESS ANY KEY';
  const start = (e?: Event) => {
    // touch players go fullscreen (and landscape, where the browser allows it) on the first tap
    if ((e as PointerEvent | undefined)?.pointerType === 'touch') enterFullscreen();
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
  if (arena && arenaId === arenaKey(id)) return;
  if (arena) scene.remove(arena.group);
  arenaId = arenaKey(id);
  const kc = arena?.inter.keepClear ?? null;
  if (arena) arena.inter.keepClear = null;
  arena = getArena(id);
  arena.ambientInteractives = true;
  arena.inter.keepClear = lineupOn ? kc ?? { x: 0, z: 2.5, r: 6.5 } : null;
  scene.add(arena.group);
  scene.fog = new THREE.Fog(arena.fog.color, arena.fog.near, arena.fog.far);
  applyQuality();
  post.compile(scene, menuCam);
}


// ---------------------------------------------------------------------------
// crew select: your crew and the rival, previewed as a live lineup on court
// ---------------------------------------------------------------------------
const rivalFor = (mine: Team) => {
  // keep the stored pick valid so the shown rival only ever changes when the player changes it
  if (!settings.rival || teamById(settings.rival).id !== settings.rival || settings.rival === mine.id) settings.rival = TEAMS[(TEAMS.indexOf(mine) + 1) % TEAMS.length].id;
  return teamById(settings.rival);
};
/** debug/screenshot hook: override the crew-select camera */
const debugView: { cam: { p: [number, number, number]; l: [number, number, number] } | null } = { cam: null };
const lineupModels = new Map<string, CharacterModel[]>();
const lineup = new THREE.Group();
let lineupOn = false;
const idlePose: AnimInput = {
  state: 'skate', speed: 0, push: 0, boost: false, brake: false, lean: 0, velY: 0, grounded: true, shootCharge: -1, hasBall: false,
  spinning: false, vert: false, grab: 'mute', grindStyle: 'frontside', grindSide: 1, dunkName: '', dunkU: 1, hangT: 0, lookYaw: 0, spin: 0, flip: 0,
};
function crewModels(t: Team) {
  let m = lineupModels.get(t.id);
  if (!m) { m = t.members.map((d) => new CharacterModel(d.look)); lineupModels.set(t.id, m); }
  return m;
}
function showLineup(a: Team, b: Team | null) {
  lineup.clear();
  crewModels(a).forEach((m, i) => { m.root.position.set(-1.3 - i * 1.15, 0, i === settings.player ? 0.9 : 0); m.root.rotation.set(0, 0.35, 0); lineup.add(m.root); });
  if (b) crewModels(b).forEach((m, i) => { m.root.position.set(1.3 + i * 1.15, 0, i === 0 ? 0.4 : 0); m.root.rotation.set(0, -0.35, 0); lineup.add(m.root); });
  if (!lineup.parent) scene.add(lineup);
  lineupOn = true;
  // keep moving hazards (Shotengai's delivery truck crosses mid-court) off the lineup and the camera in front of it
  arena.inter.keepClear = { x: 0, z: 2.5, r: 6.5 };
}
function clearLineup() { lineup.clear(); scene.remove(lineup); lineupOn = false; if (arena) arena.inter.keepClear = null; }

const ROLES: Record<string, [string, string]> = {
  flash: ['FLASH', 'quick, slick handles, flips and flair'],
  bruiser: ['BRUISER', 'body checks, blocks and rim-rattling dunks'],
  sniper: ['SNIPER', 'deep range and a soft touch'],
};
function statBars(t: Team | SkaterStats) {
  const st = 'members' in t ? teamStats(t) : t;
  const rows: [string, number][] = [['SPD', st.speed], ['SHT', st.shooting], ['HDL', st.handling], ['DEF', st.defense], ['TRK', st.tricks]];
  // 0.85..1.25 maps onto the bar
  return '<div class="cb">' + rows.map(([k, v]) => `<span><i>${k}</i><em><u style="width:${Math.round(Math.max(0.06, Math.min(1, (v - 0.85) / 0.4)) * 100)}%"></u></em></span>`).join('') + '</div>';
}

/** Crew card. With `pick`, the roster is selectable and the bars show the picked skater (your crew). */
/** one line per perk for the setup screen (the full text is in How To Play / README) */
const PERK_SHORT: Record<string, string> = {
  groove: 'wider perfect window on the beat', slipstream: 'faster, boost lasts longer', kitsune: 'faster spins, more trick points',
  lockdown: 'longer steal reach, hard to strip', tailwind: 'floaty jumps, accurate threes', railrush: 'grinds keep speed and refill boost',
};
/** Crew card: name, perk, roster and stat bars. With `pick`, the roster is selectable and the bars are your skater's. */
function crewCard(t: Team, label: string, pick?: number) {
  const you = pick !== undefined ? t.members[pick] : null;
  const sig = you?.tricks ? trickById(you.tricks.signature)?.name : '';
  const roster = you ? `<div class="cr pick">${t.members.map((m, i) => `<span class="${i === pick ? 'me' : ''}"><b>${m.name}</b></span>`).join('')}</div>` : '';
  return `<div class="crew" style="--c:${t.colors.css}"><div class="cl">${label}</div><div class="cn">${t.name}</div>`
    + `<div class="cp"><b>${t.perk.name}</b>${you ? ` ${PERK_SHORT[t.perk.id] ?? ''}` : ''}</div>`
    + roster
    + (you ? `<div class="cyou">${ROLES[you.role][0]}${sig ? ` · <i>${sig}</i>` : ''}</div>` : '')
    + statBars(you ? you.stats : t) + '</div>';
}

/**
 * Match setup on one screen: your crew, the rival, and the court. The court follows the rival's
 * home (your home in Free Skate) until the player picks one by hand.
 */
type Solo = 'attack' | 'dunk';
const SOLO_NAME: Record<Solo, string> = { attack: 'SCORE ATTACK', dunk: 'DUNK CONTEST' };
function crewMenu(mode: Mode, solo?: Solo, keepCourt = false) {
  let courtAuto = !keepCourt;
  const autoCourt = () => (mode === 'match' ? rivalFor(teamById(settings.team)) : teamById(settings.team)).home;
  const court = () => settings.arena ?? 'skydeck';
  const followCourt = () => {
    if (courtAuto && ARENAS.some((a) => a.id === autoCourt())) settings.arena = autoCourt();
    setArena(court());
  };
  const courtName = () => ARENAS.find((a) => a.id === court())?.name ?? '';
  const soloInfo = () => solo === 'attack' ? `BEST ${bestScore('attack', court()).toLocaleString()}`
    : solo === 'dunk' ? `BEST ${bestScore('dunk', court()).toFixed(1)} / 90`
    : `GOALS ${'★'.repeat(goalStars(court()))}${'☆'.repeat(goalsFor(court()).length - goalStars(court()))}`;
  const subText = () => `${mode === 'match' ? 'QUICK MATCH' : solo ? SOLO_NAME[solo] : 'FREE SKATE'} • ${courtName()}${mode === 'freeskate' ? ' • ' + soloInfo() : ''}`;
  const info = () => {
    const mine = teamById(settings.team);
    const rival = mode === 'match' ? rivalFor(mine) : null;
    return `<div class="crews">${crewCard(mine, 'YOUR CREW', settings.player)}${rival ? '<div class="vs">VS</div>' + crewCard(rival, 'RIVAL CREW') : ''}</div>`
      + japanMap(mine, rival, court(), TEAMS);
  };
  const refresh = () => {
    followCourt();
    const mine = teamById(settings.team);
    showLineup(mine, mode === 'match' ? rivalFor(mine) : null);
    const el = menu.root.querySelector('.crewinfo');
    if (el) el.innerHTML = info();
    const sub = menu.root.querySelector('.msub');
    if (sub) sub.textContent = subText();
    saveSettings(settings);
  };
  const cycle = (k: 'team' | 'rival') => (d: number) => {
    const mine = teamById(settings.team);
    let i = TEAMS.findIndex((t) => t.id === (k === 'team' ? mine.id : rivalFor(mine).id));
    do i = (i + d + TEAMS.length) % TEAMS.length; while (k === 'rival' && TEAMS[i].id === mine.id);
    if (k === 'team') {
      // picking the rival's crew swaps the two picks once, instead of shoving the rival along every step
      const prev = mine.id;
      settings.team = TEAMS[i].id;
      if (settings.rival === settings.team) settings.rival = prev;
    } else settings.rival = TEAMS[i].id;
    refresh();
  };
  const cycleCourt = (d: number) => {
    courtAuto = false;
    const i = Math.max(0, ARENAS.findIndex((a) => a.id === court()));
    settings.arena = ARENAS[(i + d + ARENAS.length) % ARENAS.length].id;
    refresh();
  };
  const items = [
    { label: 'YOUR CREW', value: () => teamById(settings.team).short, change: cycle('team') },
    { label: 'PLAY AS', value: () => { const m = teamById(settings.team).members[settings.player]; return `${m.name} · ${ROLES[m.role][0]}`; },
      change: (d: number) => { settings.player = (settings.player + d + 3) % 3; refresh(); } },
    ...(mode === 'match' ? [{ label: 'RIVAL CREW', value: () => rivalFor(teamById(settings.team)).short, change: cycle('rival') }] : []),
    { label: 'COURT', value: () => (courtAuto ? '★ ' : '') + (ARENAS.find((a) => a.id === court())?.short ?? ''), change: cycleCourt },
    { label: mode === 'match' ? 'TIP OFF' : solo ? 'GO!' : 'SKATE', action: () => startGame(mode, undefined, solo) },
    { label: 'BACK', action: () => { clearLineup(); mainMenu(); } },
  ];
  menu.show({
    title: mode === 'match' ? 'MATCH SETUP' : solo ? SOLO_NAME[solo] : 'FREE SKATE', subtitle: subText(), back: () => { clearLineup(); mainMenu(); }, cls: 'crewsel',
    items, html: `<div class="crewinfo"></div>`, startAt: items.length - 2,
  });
  refresh();
  menu.refresh();
}

// ---------------------------------------------------------------------------
// Road Trip: beat every crew on their home court, then defend your own
// ---------------------------------------------------------------------------
const courtInfo = (id: string) => ARENAS.find((a) => a.id === id);
function tripLabel() {
  const t = loadTrip();
  return t && !finished(t) ? `ROAD TRIP · STOP ${t.idx + 1}/${t.stops.length}` : 'ROAD TRIP';
}
function roadTripMenu() {
  const t = loadTrip();
  if (!t) return tripCrewMenu();
  if (finished(t)) return tripComplete(t);
  tripMenu(t);
}

function stopList(t: Trip) {
  return '<div class="stops">' + t.stops.map((st, i) => {
    const final = i === t.stops.length - 1;
    const r = st.rival || i <= t.idx ? stopRival(t, i) : null;
    const tw = TWISTS[st.twist];
    const state = i < t.idx ? 'done' : i === t.idx ? 'next' : 'todo';
    const res = st.result ? ` · ✓ ${st.result.score[0]}–${st.result.score[1]}` : '';
    const who = r && (!final || i <= t.idx) ? r.short : '???';
    return `<div class="st ${state}" style="--c:${r?.colors.css ?? '#fffbe0'}"><div class="n">${final ? '★' : i + 1}</div>`
      + `<div class="w"><b>${who}</b> @ ${courtInfo(st.court)?.name ?? ''}${res}</div>`
      + `<div class="tw"><b>${tw.name}</b> ${tw.desc}</div></div>`;
  }).join('') + '</div>';
}
const tripRoute = (t: Trip) => routeMap(teamById(t.crew), t.stops.map((st) => ({ court: st.court, label: '' })), t.idx, TEAMS);

function tripCrewMenu() {
  const pick = () => teamById(settings.team);
  const html = () => {
    const t = planTrip(pick().id);
    const km = t.stops.reduce((a, st, i) => a + travel(i ? t.stops[i - 1].court : pick().home, st.court).km, 0);
    return `<div class="trip-wrap">${tripRoute(t)}<div>${crewCard(pick(), 'YOUR CREW')}`
      + `<div class="trip-head">Five away games and a homecoming final · <b>${Math.round(km).toLocaleString()} km</b></div></div></div>`;
  };
  const refresh = () => {
    setArena(pick().home);
    showLineup(pick(), null);
    const el = menu.root.querySelector('.crewinfo');
    if (el) el.innerHTML = html();
    saveSettings(settings);
  };
  const back = () => { clearLineup(); mainMenu(); };
  menu.show({
    title: 'ROAD TRIP', subtitle: 'PICK YOUR CREW', cls: 'crewsel', back,
    items: [
      { label: 'YOUR CREW', value: () => pick().short, change: (d: number) => { settings.team = TEAMS[(TEAMS.indexOf(pick()) + d + TEAMS.length) % TEAMS.length].id; refresh(); } },
      { label: 'HIT THE ROAD', action: () => { const t = planTrip(pick().id); saveTrip(t); tripMenu(t); } },
      { label: 'BACK', action: back },
    ],
    html: '<div class="crewinfo"></div>', startAt: 1,
  });
  refresh();
}

function tripMenu(t: Trip) {
  const crew = teamById(t.crew);
  const st = t.stops[t.idx];
  const rival = stopRival(t);
  const from = t.idx ? t.stops[t.idx - 1].court : crew.home;
  const leg = st.court === from ? null : travel(from, st.court);
  const tw = TWISTS[st.twist];
  setArena(st.court);
  showLineup(crew, rival);
  const back = () => { clearLineup(); mainMenu(); };
  const play = () => startGame('match', { team: crew.id, rival: rival.id, court: st.court, rivalBoost: tw.diff, length: tw.length, trip: true });
  menu.show({
    title: 'ROAD TRIP', subtitle: `${crew.name} • STOP ${t.idx + 1} OF ${t.stops.length}`, cls: 'crewsel', back,
    html: `<div class="trip-wrap">${tripRoute(t)}<div>`
      + `<div class="trip-head" style="--c:${rival.colors.css}">NEXT: <b>${rival.name}</b> at ${courtInfo(st.court)?.name}`
      + `${leg ? ` · ${leg.mode} from ${courtInfo(from)?.short}, ${Math.round(leg.km)} km, ${fmtH(leg.hours)}` : ' · home court'}`
      + `${t.attempts ? ` · attempt ${t.attempts + 1}` : ''}<br/><span style="color:#ffd400">${tw.name}</span>: ${tw.desc}</div>${stopList(t)}</div></div>`,
    items: [
      { label: `PLAY VS ${rival.short}`, action: play },
      { label: 'ABANDON TRIP', action: () => confirmAbandon(t) },
      { label: 'BACK', action: back },
    ],
  });
}

function confirmAbandon(t: Trip) {
  menu.show({
    title: 'ABANDON TRIP?', subtitle: 'your progress on this road trip is lost', back: () => tripMenu(t),
    items: [
      { label: 'KEEP GOING', action: () => tripMenu(t) },
      { label: 'ABANDON', action: () => { saveTrip(null); clearLineup(); mainMenu(); } },
    ],
  });
}

function tripResults(score: [number, number]) {
  const t = loadTrip();
  if (!t) return quitToMenu();
  const stop = t.stops[t.idx];
  const rival = stopRival(t);
  const v = recordResult(t, score);
  const done = finished(t);
  const sub = `${COLORS.teamA.short} ${score[0]} — ${score[1]} ${COLORS.teamB.short}`;
  menu.show({
    title: done ? 'ROAD TRIP COMPLETE' : v.passed ? 'STOP CLEARED' : 'NOT YET', subtitle: sub, cls: v.passed ? 'win' : 'lose',
    html: `<div class="tips">${v.reason} ${v.passed ? '' : `<b>${TWISTS[stop.twist].name}</b>: ${TWISTS[stop.twist].desc}`}</div>`,
    items: done
      ? [{ label: 'SEE THE TRIP', action: () => quitToMenu(() => tripComplete(t)) }, { label: 'MAIN MENU', action: () => quitToMenu() }]
      : v.passed
        ? [{ label: 'NEXT STOP', action: () => quitToMenu(() => tripMenu(t)) }, { label: 'MAIN MENU', action: () => quitToMenu() }]
        : [{ label: `RETRY VS ${rival.short}`, action: restart }, { label: 'ROAD TRIP MAP', action: () => quitToMenu(() => tripMenu(t)) }, { label: 'MAIN MENU', action: () => quitToMenu() }],
    footer: game ? `STYLE POINTS: ${game.styleScore.toLocaleString()}` : '',
  });
}

function tripComplete(t: Trip) {
  const crew = teamById(t.crew);
  setArena(crew.home);
  showLineup(crew, null);
  const tries = t.stops.reduce((a, st) => a + (st.result?.attempts ?? 0), 0);
  const back = () => { clearLineup(); mainMenu(); };
  menu.show({
    title: 'ROAD TRIP COMPLETE', subtitle: `${crew.name} took on all of Japan`, cls: 'crewsel', back,
    html: `<div class="trip-wrap">${tripRoute(t)}<div><div class="trip-head" style="--c:${crew.colors.css}"><b>${crew.name}</b> · ${t.stops.length} wins in ${tries} matches</div>${stopList(t)}</div></div>`,
    items: [
      { label: 'NEW ROAD TRIP', action: () => { saveTrip(null); tripCrewMenu(); } },
      { label: 'MAIN MENU', action: back },
    ],
  });
}

function challengeMenu() {
  menu.show({
    title: 'CHALLENGES', subtitle: 'solo, against the clock and the judges', back: mainMenu,
    items: [
      { label: 'SCORE ATTACK', action: () => crewMenu('freeskate', 'attack') },
      { label: 'DUNK CONTEST', action: () => crewMenu('freeskate', 'dunk') },
      { label: 'BACK', action: mainMenu },
    ],
    footer: 'SCORE ATTACK: 60 seconds, every bucket x100, tricks with the ball multiply it · DUNK CONTEST: 3 dunks, 3 judges, out of 10 each',
  });
}

function mainMenu() {
  hud.show(false);
  touch.show(false);
  audio?.muffle(0);
  menu.show({
    title: `<span class="t0">${GAME_TITLE.split(' ')[0]}</span>${GAME_TITLE.split(' ').slice(1).join(' ')}`, subtitle: GAME_SUBTITLE, cls: 'main',
    items: [
      { label: 'QUICK MATCH', action: () => crewMenu('match') },
      { label: tripLabel(), action: roadTripMenu },
      { label: 'FREE SKATE', action: () => crewMenu('freeskate') },
      { label: 'CHALLENGES', action: challengeMenu },
      { label: 'HOW TO PLAY', action: () => howTo(mainMenu) },
      { label: 'JUKEBOX', action: () => jukebox(mainMenu) },
      { label: 'SETTINGS', action: () => settingsMenu(mainMenu) },
    ],
    footer: `${TEAMS.length} CREWS • ${ARENAS.length} COURTS • ${tripsDone().length}/${TEAMS.length} ROAD TRIPS DONE`,
  });
}

// ---------------------------------------------------------------------------
// jukebox: every track in the soundtrack, with a live spectrum
// ---------------------------------------------------------------------------
/** what plays behind the menus (the jukebox pick sticks until reload) */
let menuTrack = RADIO_888;
let jukeT = 0;
function jukebox(back: () => void) {
  const COURT: Record<string, string> = { skydeck: 'skydeck', neon: 'canal', radio: 'street', matsuri: 'shrine', skyward: 'isle', morning: 'daybreak' };
  const court = (tid: string) => (tid === 'radio' ? 'MENU THEME · ' : '') + (ARENAS.find((a) => a.id === COURT[tid])?.name ?? '');
  const cur = () => (music?.playing ? music.track : null);
  const play = (t: Track) => { menuTrack = t; music?.start(t); };
  menu.show({
    title: 'JUKEBOX', cls: 'settings jukebox',
    startAt: Math.max(0, ALL_TRACKS.indexOf(cur() ?? menuTrack)),
    html: `<div class="jbox"><canvas width="560" height="190"></canvas><div class="jnow"><b></b><i></i><em><u></u></em><span></span></div></div>`,
    items: [
      ...ALL_TRACKS.map((t) => ({ label: `<span class="jt">${t.title}</span><span class="ja">${t.artist} · ${t.bpm} BPM · ${court(t.id)}</span>`, action: () => play(t) })),
      { label: 'BACK', action: () => { jukeT = 0; back(); } },
    ],
    back: () => { jukeT = 0; back(); },
    footer: audio ? 'SELECT A TRACK TO PLAY IT · IT KEEPS PLAYING IN THE MENUS' : 'AUDIO IS UNAVAILABLE IN THIS BROWSER',
  });
  const id = ++jukeT;
  const cv = menu.root.querySelector<HTMLCanvasElement>('.jbox canvas')!;
  const cx = cv.getContext('2d')!;
  const bins = new Uint8Array(audio?.analyser.frequencyBinCount ?? 256);
  const peaks = new Float32Array(40);
  const draw = () => {
    // stop once the jukebox screen is gone, however the player left it
    if (jukeT !== id || !menu.open || !cv.isConnected) return;
    requestAnimationFrame(draw);
    const t = cur();
    menu.root.querySelectorAll('.mitem').forEach((r, i) => r.classList.toggle('playing', ALL_TRACKS[i] === t));
    const now = menu.root.querySelector('.jnow')!;
    now.querySelector('b')!.textContent = t ? t.title : 'STOPPED';
    now.querySelector('i')!.textContent = t ? t.artist : '';
    const pos = music?.position;
    now.querySelector('span')!.textContent = t && pos ? `${pos.section.toUpperCase()} · BAR ${pos.bar + 1}/${pos.bars}` : '';
    (now.querySelector('u') as HTMLElement).style.width = `${((pos?.songT ?? 0) * 100).toFixed(1)}%`;
    const W = cv.width, H = cv.height, N = peaks.length;
    cx.clearRect(0, 0, W, H);
    if (audio) audio.analyser.getByteFrequencyData(bins);
    const beat = music?.playing ? music.beats % 1 : 0;
    const bw = W / N;
    for (let i = 0; i < N; i++) {
      // log-spaced bins: bass on the left
      const lo = Math.floor(Math.pow(bins.length * 0.7, i / N)), hi = Math.max(lo + 1, Math.floor(Math.pow(bins.length * 0.7, (i + 1) / N)));
      let v = 0; for (let k = lo; k < hi; k++) v = Math.max(v, bins[k]);
      const h = (v / 255) * (H - 14);
      peaks[i] = Math.max(peaks[i] - 1.4, h);
      const hue = 320 - (i / N) * 140;
      cx.fillStyle = `hsl(${hue} 95% ${58 + (1 - beat) * 8}%)`;
      cx.fillRect(i * bw + 2, H - h, bw - 4, h);
      cx.fillStyle = '#fffbe0';
      cx.fillRect(i * bw + 2, H - peaks[i] - 5, bw - 4, 3);
    }
  };
  requestAnimationFrame(draw);
}

// QWERTY diagram for the selected layout: keys under the left hand in cyan, right hand in pink
const ACT_LABEL: Record<string, string> = { jump: 'JUMP', shoot: 'SHOOT', pass: 'PASS', boost: 'BOOST', trick: 'TRICK', camReset: 'CAM', camLeft: 'CAM ◀', camRight: 'CAM ▶', pause: 'PAUSE', track: 'BALL' };
const KB_ROWS: [string, string][][] = [
  'QWERTYUIOP'.split('').map((c) => [c, 'Key' + c]),
  [...'ASDFGHJKL'.split('').map((c): [string, string] => [c, 'Key' + c]), [';', 'Semicolon'], ["'", 'Quote']],
  [['⇧', 'ShiftLeft'], ...'ZXCVBNM'.split('').map((c): [string, string] => [c, 'Key' + c]), [',', 'Comma'], ['.', 'Period'], ['⇧', 'ShiftRight']],
];
const RIGHT_HALF = new Set(['KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', 'KeyN', 'KeyM', 'Comma', 'Period', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
function keyFn(L: KeyLayout, code: string) {
  const m = L.move;
  if ([...m.up, ...m.down, ...m.left, ...m.right].includes(code)) return 'SKATE';
  const acts = (L.keys[code] ?? []).filter((a) => a !== 'confirm');
  return acts.map((a) => ACT_LABEL[a] ?? '').join('/');
}
function keyboardDiagram(L: KeyLayout) {
  const cell = (label: string, code: string, cls = '') => {
    const fn = keyFn(L, code);
    const hand = !fn ? '' : RIGHT_HALF.has(code) ? 'kr2' : 'kl';
    return `<div class="k ${hand} ${cls}"><b>${label}</b>${fn ? `<i>${fn}</i>` : ''}</div>`;
  };
  const rows = KB_ROWS.map((row, r) => `<div class="kr" style="--o:${[0, 0.35, 0.1][r]}">` + row.map(([lb, code]) => cell(lb, code)).join('') + '</div>').join('');
  const space = `<div class="kr" style="--o:2.2">${cell('SPACE', 'Space', 'ks')}</div>`;
  const arrows = L.move.up.includes('ArrowUp')
    ? `<div class="kr arrows" style="--o:8.3">${cell('↑', 'ArrowUp')}</div><div class="kr arrows" style="--o:7.3">${cell('←', 'ArrowLeft')}${cell('↓', 'ArrowDown')}${cell('→', 'ArrowRight')}</div>` : '';
  const mouse = L.mouse ? ' · <span class="kr2">MOUSE</span>: look (click to lock), left click shoot / block, right click pass / steal' : '';
  return `<div class="kbd">${rows}${space}${arrows}</div><div class="kleg"><b>${L.name}</b>: ${L.blurb}${mouse}</div>`;
}

function controlsHtml(L: KeyLayout) {
  const k = (a: Parameters<typeof keysFor>[1], extra = '') => [...keysFor(L, a), ...(extra ? [extra] : [])].join(' / ') || '—';
  const cam = L.mouse ? `Mouse (click to lock) · ${k('camReset')} recentre` : `${k('camLeft')} / ${k('camRight')} turn · ${k('camReset')} recentre`;
  return `${keyboardDiagram(L)}
<table class="ctrl">
<tr><th></th><th>KEYBOARD (${L.name})</th><th>GAMEPAD</th><th>TOUCH</th></tr>
<tr><td>Skate</td><td>${k('move')}</td><td>Left stick</td><td>Left side drag</td></tr>
<tr><td>Camera</td><td>${cam}</td><td>Right stick · L3/R3</td><td>Right side drag</td></tr>
<tr><td>Jump / ollie</td><td>${k('jump')}</td><td>A</td><td>JUMP</td></tr>
<tr><td>Shoot (hold, release at the line) · Dunk near rim</td><td>${k('shoot', L.mouse ? 'left click' : '')}</td><td>X</td><td>SHOOT</td></tr>
<tr><td><b>Block</b> (shoot button without the ball)</td><td>${k('shoot', L.mouse ? 'left click' : '')}</td><td>X</td><td>BLOCK</td></tr>
<tr><td>Pass (aim with stick)</td><td>${k('pass', L.mouse ? 'right click' : '')}</td><td>B</td><td>PASS</td></tr>
<tr><td><b>Steal</b> (pass button on defence) · Call for the ball (when a teammate has it)</td><td>${k('pass', L.mouse ? 'right click' : '')}</td><td>B</td><td>STEAL / CALL</td></tr>
<tr><td><b>Ball</b> (hold): camera on the ball, skate to a loose ball; near an opponent with it, <b>defensive stance</b></td><td>${k('track', L.mouse ? 'mouse side button' : '')}</td><td>RB</td><td>BALL</td></tr>
<tr><td>Boost (ram the carrier to body check)</td><td>${k('boost')}</td><td>LT / RT</td><td>BOOST</td></tr>
<tr><td>Air trick (spin)</td><td>${k('trick')}</td><td>LB / Y</td><td>TRICK</td></tr>
<tr><td>Pause</td><td>${k('pause', 'ESC')}</td><td>Start</td><td>II</td></tr>
</table>
<div class="tips">
<b>Score:</b> hold SHOOT and release on the line. Near the rim, SHOOT dunks. Fly at the rim and a teammate lobs an <b>ALLEY-OOP</b> (3 pts).<br/>
<b>Defend:</b> hold <b>BALL</b> to chase the ball; near the carrier you drop into a <b>defensive stance</b>, squared up between them and your rim (stronger contests, better steals). Without the ball, SHOOT <b>blocks</b> (time it to the release) and PASS <b>steals</b>; BOOST into the carrier body-checks.<br/>
<b>Style bank:</b> every trick you pull while holding the ball is banked; score with 2+ banked for +1, 4+ for +2, 6+ for +3.<br/>
<b>Style:</b> grind rails, ride walls, spin in the air. Combos refill <b>BOOST</b> and charge <b>FUNK</b>; a full FUNK makes your next shot a guaranteed +1. Land straight or you bail.<br/>
<b>On court:</b> launch pads and boost rings, two power-ups (<b>TURBO</b> endless boost, <b>QUAKE</b> knocks rivals back), and one hazard or gimmick per court.<br/>
<b>Crews:</b> six crews, each with a uniform, stat leanings and a <b>signature perk</b>. All are equally strong overall.<br/>
<b>Road Trip:</b> beat every crew on their home court, one twist per stop, then win the Homecoming on your own court.<br/>
<b>Too fast?</b> Settings → GAME SPEED (Slow / Normal / Fast).<br/>
<b>Replays &amp; photos:</b> highlights get an instant replay (any button skips; Settings → REPLAYS). Pause → <b>PHOTO MODE</b> for a free camera, filters and PNG snapshots.
</div>`;
}

// touch players get a picture of their own controls instead of a keyboard
function touchHelpHtml() {
  const b = (cls: string, label: string, x: number, y: number, d: number) => `<div class="tbtn ${cls}" style="--x:${x};--y:${y};--d:${d}">${label}</div>`;
  return `<div class="thelp"><div class="thelp-pad"><div class="tcluster" style="--s:.62"><div class="tring"></div>
${b('b-jump', 'JUMP', 0, 0, 104)}${b('b-track', 'BALL', 0, -102, 80)}${b('b-shoot', 'SHOOT', -76, -68, 84)}${b('b-pass', 'PASS', -106, 10, 74)}${b('b-boost', 'BOOST', -72, 80, 64)}${b('b-trick', 'TRICK', 80, -60, 66)}
</div></div><ul>
<li><b>Left thumb:</b> drag anywhere on the left half to skate</li>
<li><b>Right thumb:</b> rests on <b>JUMP</b>; slide it onto the other buttons without lifting. Drag open space to turn the camera</li>
<li><b>SHOOT:</b> hold, release on the line. Near the rim it dunks. On defence it becomes <b>BLOCK</b></li>
<li><b>PASS:</b> on defence it becomes <b>STEAL</b>; when a teammate has the ball, <b>CALL</b> for it</li>
<li><b>BALL</b> (hold): chase the ball, or guard the carrier in a defensive stance</li>
<li><b>TRICK</b> in the air, then land straight. <b>BOOST</b> into the carrier to knock them loose</li>
</ul></div>`;
}

function howTo(back: () => void) {
  const show = (startAt: number) => menu.show({
    title: 'HOW TO PLAY', back, cls: 'wide', startAt,
    items: [
      ...(input.lastDevice === 'touch' ? [] : [{ label: 'KEYBOARD', value: () => LAYOUTS[settings.keys].name, change: (d: number) => { setLayout(settings.keys + d); show(0); } }]),
      { label: 'BACK', action: back },
    ],
    html: input.lastDevice === 'touch' ? touchHelpHtml() : controlsHtml(input.layout),
  });
  show(input.lastDevice === 'touch' ? 0 : 1);
}

function setLayout(i: number) {
  settings.keys = (i + LAYOUTS.length) % LAYOUTS.length;
  input.layout = LAYOUTS[settings.keys];
  saveSettings(settings);
}

function settingsMenu(back: () => void) {
  const apply = () => {
    saveSettings(settings);
    audio?.setMusicVolume(settings.music / 10);
    audio?.setSfxVolume(settings.sfx / 10);
    input.invertY = settings.invertY;
    if (game) game.o.timeScale = SPEEDS[settings.speed][1]; // applies straight away, even mid-match
    if (game) game.o.camera = settings.camera === 1 ? 'broadcast' : 'chase';
    if (settings.quality !== appliedQuality) { effects.reset(); applyQuality(); }
  };
  const cyc = (k: keyof Settings, n: number) => (d: number) => { (settings[k] as number) = ((settings[k] as number) + d + n) % n; apply(); };
  const vol = (k: 'music' | 'sfx') => (d: number) => { settings[k] = Math.max(0, Math.min(10, settings[k] + d)); apply(); };
  // live preview of the selected keyboard layout beside the options
  const showKeys = () => { const el = menu.root.querySelector('.mextra'); if (el) el.innerHTML = `<div class="setkeys">${keyboardDiagram(input.layout)}</div>`; };
  menu.show({
    title: 'SETTINGS', back: () => { apply(); back(); }, cls: 'settings',
    html: `<div class="setkeys">${keyboardDiagram(input.layout)}</div>`,
    items: [
      { label: 'GRAPHICS', value: () => QUALITY[settings.quality], change: cyc('quality', QUALITY.length) },
      { label: 'DIFFICULTY', value: () => DIFF[settings.difficulty], change: cyc('difficulty', DIFF.length) },
      { label: 'KEYBOARD', value: () => LAYOUTS[settings.keys].name, change: (d: number) => { setLayout(settings.keys + d); showKeys(); } },
      { label: 'CAMERA', value: () => CAMERAS[settings.camera], change: cyc('camera', CAMERAS.length) },
      { label: 'GAME SPEED', value: () => SPEEDS[settings.speed][0], change: cyc('speed', SPEEDS.length) },
      { label: 'REPLAYS', value: () => REPLAYS[settings.replays], change: cyc('replays', REPLAYS.length) },
      { label: 'MATCH LENGTH', value: () => `${LENGTHS[settings.length] / 60} MIN`, change: cyc('length', LENGTHS.length) },
      { label: 'MUSIC', value: () => '█'.repeat(settings.music) + '░'.repeat(10 - settings.music), change: vol('music') },
      { label: 'SFX', value: () => '█'.repeat(settings.sfx) + '░'.repeat(10 - settings.sfx), change: vol('sfx') },
      { label: 'TIPS', value: () => (settings.tips ? 'ON' : 'OFF'), change: () => { settings.tips = !settings.tips; if (settings.tips) coach.reset(); apply(); } },
      ...(canFullscreen() ? [{ label: 'FULLSCREEN', value: () => (isFullscreen() ? 'ON' : 'OFF'), change: () => { if (isFullscreen()) exitFullscreen(); else enterFullscreen(); setTimeout(() => menu.refresh(), 300); } }]
        : input.lastDevice === 'touch' && !matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches
          ? [{ label: 'FULLSCREEN', value: () => 'HOW?', change: () => menu.show({ title: 'FULLSCREEN', back: () => settingsMenu(back), subtitle: 'This browser can\'t go fullscreen from a web page.', html: '<p style="font-family:sans-serif;line-height:1.5;max-width:480px">In Safari, tap <b>Share</b> then <b>Add to Home Screen</b>. Start the game from the new home-screen icon and it runs full screen, with no browser bars.</p>', items: [{ label: 'BACK', action: () => settingsMenu(back) }] }) }]
          : []),
      { label: 'INVERT CAMERA Y', value: () => (settings.invertY ? 'ON' : 'OFF'), change: () => { settings.invertY = !settings.invertY; apply(); } },
      { label: 'BACK', action: () => { apply(); back(); } },
    ],
  });
}

// ---------------------------------------------------------------------------
// photo mode: a free camera over the frozen match, film filters, save a PNG
// ---------------------------------------------------------------------------
const FILTERS = ['NO FILTER', 'MANGA', 'FILM', 'VIVID', 'NEON NIGHT'];
const photo = {
  on: false, yaw: 0, pitch: 0, fov: 62, markers: false, postWas: true, scrub: false,
  pos: new THREE.Vector3(), start: new THREE.Vector3(), startYaw: 0, startPitch: 0,
  saved: { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 62 },
};
const photoBar = document.createElement('div');
photoBar.className = 'photobar hidden';
app.appendChild(photoBar);
const photoHelp = () => {
  const d = input.lastDevice;
  const keys = d === 'gamepad'
    ? 'L-stick move · R-stick look · A / RT up · LT down · Y / LB zoom · X snap · B filter · Start back'
    : d === 'touch'
      ? 'left thumb moves · drag open space to look · ✕ back'
      : (() => {
        const L = input.layout, k = (a: Parameters<typeof keysFor>[1]) => keysFor(L, a).join('/');
        const look = L.mouse ? 'mouse look (click)' : `${k('camLeft')} / ${k('camRight')} or mouse look`;
        return `${k('move')} move · ${look} · ${k('jump')} / ${k('boost')} up / down · ${k('track')} / ${k('trick')} or wheel zoom · , / . scrub · ${k('shoot')}${L.mouse ? ' or click' : ''} SNAP · ${k('pass')} filter · M markers · ${k('camReset')} reset · ESC back`;
      })();
  const tl = photo.scrub && game
    ? `<span class="ptl"><i>${d === 'keyboard' ? ',' : ''}</i><em><u style="left:${(100 * (game.replay.t - game.replay.t0) / Math.max(0.01, game.replay.t1 - game.replay.t0)).toFixed(1)}%"></u></em><i>${d === 'keyboard' ? '.' : ''}</i>${(game.replay.t - game.replay.t1).toFixed(1)}s</span>`
    : '';
  photoBar.innerHTML = `<b>PHOTO MODE</b><span class="pf">${FILTERS[post.filter]}</span>${tl}<span class="pk">${keys}</span>`;
};

function enterPhoto() {
  if (!game) return;
  menu.hide();
  const cam = game.camera.cam;
  photo.saved.pos.copy(cam.position); photo.saved.quat.copy(cam.quaternion); photo.saved.fov = cam.fov;
  photo.pos.copy(cam.position);
  const dir = cam.getWorldDirection(new THREE.Vector3());
  photo.yaw = Math.atan2(dir.x, dir.z); photo.pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
  photo.start.copy(photo.pos); photo.startYaw = photo.yaw; photo.startPitch = photo.pitch;
  photo.fov = cam.fov;
  photo.on = true;
  photo.markers = false;
  game.setMarkersVisible(false);
  photo.postWas = post.enabled;
  post.enabled = true; // filters live in the post pass; the match is frozen, so full effects are affordable
  hud.show(false);
  photo.scrub = game.replay.beginScrub();
  // touch gets its own camera buttons (stick, drag-to-look, SNAP, zoom, up/down, scrub, exit)
  const onTouch = input.lastDevice === 'touch';
  touch.show(onTouch);
  if (onTouch) touch.setPhoto(true, photo.scrub);
  photoBar.classList.toggle('ontouch', onTouch);
  photoBar.classList.remove('hidden');
  photoHelp();
  audio?.muffle(0.5);
}

function exitPhoto() {
  if (!game) return;
  photo.on = false;
  touch.setPhoto(false);
  game.replay.endScrub();
  post.filter = 0;
  post.enabled = photo.postWas;
  applyQuality();
  game.setMarkersVisible(true);
  const cam = game.camera.cam;
  cam.position.copy(photo.saved.pos); cam.quaternion.copy(photo.saved.quat); cam.fov = photo.saved.fov; cam.updateProjectionMatrix();
  photoBar.classList.add('hidden');
  hud.show(true, game.o.mode === 'match');
  input.exitPointerLock();
  pauseMenu();
}

function snapPhoto() {
  if (!game) return;
  post.render(scene, game.camera.cam, performance.now() / 1000);
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const name = `tokyo-sky-riot-${stamp}.png`;
  const download = () => {
    const a = document.createElement('a');
    a.href = renderer.domElement.toDataURL('image/png'); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  };
  // phones: the share sheet has "Save Image" (a download link on iOS just opens a new tab).
  // Sharing needs the tap's user activation, so this runs inside the SNAP button's touchend.
  let shared = false;
  if (input.lastDevice === 'touch' && navigator.canShare) {
    const bin = atob(renderer.domElement.toDataURL('image/png').split(',')[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const file = new File([bytes], name, { type: 'image/png' });
    if (navigator.canShare({ files: [file] })) { shared = true; navigator.share({ files: [file] }).catch(() => { /* cancelled */ }); }
  }
  if (!shared) download();
  overlay.doFlash('#ffffff', 0.35);
  audio?.fx('tick', 0.6, 0.8);
  photoBar.classList.remove('snap'); void photoBar.offsetWidth; photoBar.classList.add('snap');
}

let photoWheel = 0;
window.addEventListener('wheel', (e) => { if (photo.on) { photoWheel += Math.sign(e.deltaY); e.preventDefault(); } }, { passive: false });
const photoKeys = new Set<string>();
window.addEventListener('keyup', (e) => photoKeys.delete(e.code));
window.addEventListener('blur', () => photoKeys.clear());
// hiding the tab mid-match pauses it (timers and audio are throttled in the background)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game && !game.paused && !menu.open && !photo.on && game.state !== 'end') pauseMenu();
});
window.addEventListener('keydown', (e) => {
  if (photo.on) photoKeys.add(e.code);
  if (!photo.on || e.repeat) return;
  if (e.code === 'KeyM') { photo.markers = !photo.markers; game?.setMarkersVisible(photo.markers); }
});

function updatePhoto(dt: number, f: typeof input.frame) {
  if (!game) return;
  const cam = game.camera.cam, W = game.world, h = game.human.pos;
  if (f.pressed.pause) { exitPhoto(); return; }
  if (f.pressed.shoot && !touch.photoOn) snapPhoto(); // touch snaps from the button itself (see touch.onSnap)
  if (f.pressed.pass) { post.filter = (post.filter + 1) % FILTERS.length; photoHelp(); }
  if (f.pressed.camReset) { photo.pos.copy(photo.start); photo.yaw = photo.startYaw; photo.pitch = photo.startPitch; photo.fov = photo.saved.fov; }
  // replay timeline: , / . scrub back and forward through the last few seconds
  if (photo.scrub) {
    const dir = (photoKeys.has('Period') ? 1 : 0) - (photoKeys.has('Comma') ? 1 : 0) + touch.photoScrub;
    if (dir) { game.replay.seek(game.replay.t + dir * dt * 1.2); photoHelp(); }
  }
  // look
  photo.yaw -= f.camX; photo.pitch = THREE.MathUtils.clamp(photo.pitch - f.camY, -1.45, 1.45);
  // fly
  const sp = 6 * dt;
  const fx = Math.sin(photo.yaw), fz = Math.cos(photo.yaw);
  photo.pos.x += (fx * f.moveY - fz * f.moveX) * sp;
  photo.pos.z += (fz * f.moveY + fx * f.moveX) * sp;
  photo.pos.y += ((f.down.jump ? 1 : 0) - (f.down.boost ? 1 : 0)) * sp;
  // zoom
  photo.fov = THREE.MathUtils.clamp(photo.fov + ((f.down.trick ? 1 : 0) - (f.down.track ? 1 : 0)) * 40 * dt + photoWheel * 3, 18, 100);
  photoWheel = 0;
  // stay near the action and inside the arena, above the floor
  const off = photo.pos.clone().sub(h);
  if (off.length() > 22) photo.pos.copy(h).addScaledVector(off.normalize(), 22);
  photo.pos.x = THREE.MathUtils.clamp(photo.pos.x, W.minX + 0.5, W.maxX - 0.5);
  photo.pos.z = THREE.MathUtils.clamp(photo.pos.z, W.minZ + 0.5, W.maxZ - 0.5);
  photo.pos.y = THREE.MathUtils.clamp(photo.pos.y, W.groundAt(photo.pos.x, photo.pos.z) + 0.25, h.y + 25);
  cam.position.copy(photo.pos);
  cam.lookAt(photo.pos.x + Math.sin(photo.yaw) * Math.cos(photo.pitch), photo.pos.y + Math.sin(photo.pitch), photo.pos.z + Math.cos(photo.yaw) * Math.cos(photo.pitch));
  if (Math.abs(cam.fov - photo.fov) > 0.01) { cam.fov = photo.fov; cam.updateProjectionMatrix(); }
}

/** stop the match where it is, for a menu over it */
function halt() {
  if (!game) return;
  game.paused = true;
  input.exitPointerLock();
  audio?.loop('roll', 0); audio?.loop('grind', 0);
  touch.show(false);
}

// Esc while the mouse is captured only frees the mouse (the page never sees the key): treat it as Esc
input.onUnlock = () => {
  if (!game || menu.open) return;
  if (photo.on) { if (document.hasFocus()) exitPhoto(); } else if (!game.paused && game.state !== 'end') pauseMenu();
};

function pauseMenu() {
  if (!game) return;
  halt();
  audio?.muffle(0.75);
  menu.show({
    title: 'PAUSED', back: resume,
    items: [
      { label: 'RESUME', action: resume },
      { label: 'PHOTO MODE', action: enterPhoto },
      { label: 'RESTART', action: restart },
      { label: 'HOW TO PLAY', action: () => howTo(pauseMenu) },
      { label: 'SETTINGS', action: () => settingsMenu(pauseMenu) },
      { label: 'QUIT TO MENU', action: () => quitToMenu() },
    ],
  });
}

function resume() {
  menu.hide();
  touch.show(input.lastDevice === 'touch');
  audio?.muffle(0);
  if (game) game.paused = false;
  input.requestPointerLock();
}

function quitToMenu(next: () => void = mainMenu) {
  game?.dispose();
  game = null;
  clearLineup();
  input.exitPointerLock();
  hud.show(false);
  touch.show(false);
  music?.start(menuTrack);
  next();
}

function results(score: [number, number]) {
  if (!game) return;
  input.exitPointerLock();
  touch.show(false);
  if (lastStart.opts?.trip) return tripResults(score);
  const won = score[0] > score[1];
  menu.show({
    title: won ? 'VICTORY' : 'DEFEAT', subtitle: `${COLORS.teamA.short} ${score[0]} — ${score[1]} ${COLORS.teamB.short}`, cls: won ? 'win' : 'lose',
    items: [
      { label: 'REMATCH', action: restart },
      { label: 'MAIN MENU', action: () => quitToMenu() },
    ],
    footer: `STYLE POINTS: ${game.styleScore.toLocaleString()}`,
  });
}

/** Explicit match setup (Road Trip); Quick Match and Free Skate read the saved settings instead. */
interface StartOpts { team: string; rival: string; court: string; rivalBoost: number; length?: number; trip?: boolean }
let lastStart: { mode: Mode; opts?: StartOpts; solo?: Solo } = { mode: 'match' };
const restart = () => startGame(lastStart.mode, lastStart.opts, lastStart.solo);

function soloResults(r: ChallengeResult) {
  if (!game) return;
  halt();
  hud.show(false);
  const solo = r.kind;
  const sc = solo === 'attack' ? r.score.toLocaleString() : `${r.score.toFixed(1)} / 90`;
  menu.show({
    title: r.best ? 'NEW BEST!' : SOLO_NAME[solo], subtitle: `${sc} · ${r.detail}`, cls: r.best ? 'win' : '',
    items: [
      { label: 'TRY AGAIN', action: restart },
      { label: 'CHANGE COURT', action: () => quitToMenu(() => crewMenu('freeskate', solo, true)) },
      { label: 'MAIN MENU', action: () => quitToMenu() },
    ],
    footer: `BEST ON THIS COURT: ${solo === 'attack' ? bestScore('attack', arena.id).toLocaleString() : bestScore('dunk', arena.id).toFixed(1)}`,
  });
}

function startGame(mode: Mode, opts?: StartOpts, solo?: Solo) {
  lastStart = { mode, opts, solo };
  if (input.lastDevice === 'touch') enterFullscreen(); // back into fullscreen if the player swiped out
  menu.hide();
  clearLineup();
  game?.dispose();
  MATCH.length = opts?.length ?? LENGTHS[settings.length];
  const mine = teamById(opts?.team ?? settings.team);
  const rival = opts ? teamById(opts.rival) : rivalFor(mine);
  applyTeams(mine, rival);
  setArena(opts?.court ?? settings.arena ?? 'skydeck'); // rebuilds the court if the crew colours changed
  hud.setTeams();
  game = new Game({
    scene, arena, input, hud, overlay, audio, music, mode,
    teamA: mine.members, teamB: rival.members, difficulty: settings.difficulty / 2, rivalBoost: opts?.rivalBoost ?? 0, humanSlot: settings.player,
    replays: (['highlights', 'all', 'off'] as const)[settings.replays] ?? 'highlights',
    timeScale: SPEEDS[settings.speed]?.[1] ?? 0.8,
    camera: settings.camera === 1 ? 'broadcast' : 'chase',
    challenge: mode !== 'freeskate' ? undefined
      : solo === 'attack' ? (g) => new AttackChallenge(g, arena.id, soloResults)
        : solo === 'dunk' ? (g) => new DunkChallenge(g, arena.id, soloResults)
          : (g) => new GoalsChallenge(g, arena.id),
    onEnd: (s) => results(s),
  });
  applyQuality();
  post.compile(scene, game.camera.cam); // the skaters' and effects' shaders, before the first frame wants them
  dyn.hold(2);
  hud.show(true, mode === 'match');
  touch.show(input.lastDevice === 'touch');
  coach.start();
  const tr = ALL_TRACKS.find((t) => t.id === arena.track) ?? MATCH_TRACKS[trackIdx++ % MATCH_TRACKS.length];
  music?.start(tr);
  hud.nowPlaying(tr.title, tr.artist);
  audio?.muffle(0);
  input.requestPointerLock();
}

renderer.domElement.addEventListener('click', () => { if (game && (photo.on || (!game.paused && !menu.open))) input.requestPointerLock(); });

// ---------------------------------------------------------------------------
// quality / dynamic resolution
// ---------------------------------------------------------------------------
/** AUTO steps down through these when resolution scaling alone can't hold the frame rate:
 *  0 = full effects, 1 = no bloom, 2 = no post + low detail */
const effects = new EffectTier(2);
let appliedQuality = -1;
const basePR = Math.min(devicePixelRatio || 1, 1.5);
/** AUTO trades pixels for smoothness, between half and all of the base ratio */
const dyn = new DynRes(basePR * 0.5, basePR, basePR * 0.85);
const coarse = matchMedia('(pointer: coarse)').matches;
function applyQuality() {
  const q = appliedQuality = settings.quality;
  renderer.setPixelRatio(q === 0 ? dyn.pr : basePR * (q === 1 ? 0.6 : q === 2 ? 0.8 : 1));
  // LOW: straight render, low detail. MEDIUM/AUTO: bloom + ink edges + grade. HIGH: adds 4x MSAA.
  const low = q === 1 || (q === 0 && effects.tier >= 2);
  post.enabled = !low;
  post.configure({ msaa: q === 3 ? 4 : 0, bloom: !(q === 0 && effects.tier >= 1), edges: true, lite: coarse && q === 0 });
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
  // __freeze hands the clock to a capture tool, which drives step() itself (see __oop.tick)
  if ((window as unknown as { __freeze?: boolean }).__freeze) return;
  step(now);
}

function step(now: number) {
  const raw = (now - last) / 1000;
  let dt = raw;
  last = now;
  if (dt > 0.1) dt = 0.1;
  frameAvg = frameAvg * 0.95 + dt * 1000 * 0.05;
  input.poll();
  const f = input.frame;
  beatClock.beats = music?.playing ? music.beats : now / 500;

  if (!arena) return;

  // a menu that handled this frame's input (e.g. Esc = back/resume) must not also see it as 'pause'
  const menuHadInput = menu.open;
  if (menu.open) menu.update(dt, f);
  if (menuHadInput) input.consumeEdges(); // on a fast screen the next frame can come before a game step clears them
  if (!photo.on) adaptQuality(raw, dt);

  if (game && photo.on) {
    updatePhoto(dt, f);
    input.consumeEdges();
    if (game) {
      game.sync(0); // frozen: no animation advance
      overlay.speed = 0;
      overlay.update(dt);
      post.render(scene, game.camera.cam, now / 1000);
    }
    return;
  }

  if (game) {
    if (f.pressed.pause && !menu.open && !menuHadInput) pauseMenu();
    if (!game.paused) {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 4) {
        const held = game.frozen; // a freeze frame reads no input: keep the presses for the step after it
        game.update(STEP); acc -= STEP; n++;
        if (!held) input.consumeEdges();
      }
      if (input.lastDevice === 'touch') { const own = game.ball.owner; touch.setPossession(own === game.human ? 'me' : own && own.team === game.human.team ? 'team' : 'them'); }
      if (!game.paused) coach.update(n * STEP, game, input.lastDevice, input.layout);
      if (acc > STEP * 4) acc = 0;
    }
    game.sync(game.frozen ? 0 : dt);
    overlay.update(dt);
    post.hype = Math.max(game.hype, post.hype - dt * 1.5);
    game.hype = 0;
    post.render(scene, game.camera.cam, now / 1000);
  } else {
    // attract mode: slow orbit of the arena
    menuT += dt;
    arena.update(dt, menuT);
    if (lineupOn) {
      // crew select: a slow push-in on the two lineups at centre court
      const v = debugView.cam;
      menuCam.position.set(...(v?.p ?? [Math.sin(menuT * 0.15) * 0.8, 1.2, 6.6]));
      menuCam.lookAt(...(v?.l ?? [0, 0.15, 0]));
      for (const m of lineup.children) for (const c of lineupModels.values()) for (const cm of c) if (cm.root === m) cm.update(dt, idlePose);
    } else {
      const a = menuT * 0.07;
      menuCam.position.set(Math.cos(a) * arena.orbit.rx, arena.orbit.h + Math.sin(menuT * 0.2) * 2, Math.sin(a) * arena.orbit.rz);
      menuCam.lookAt(0, 2, 0);
    }
    overlay.speed = 0;
    overlay.update(dt);
    post.render(scene, menuCam, now / 1000);
  }

  if (!game || game.paused) input.consumeEdges();
}

/** Dynamic resolution (AUTO); when pixels alone can't hold the rate, drop effects. Runs before the
 *  frame is drawn: resizing the canvas clears it, so doing it afterwards would show a black frame. */
function adaptQuality(raw: number, dt: number) {
  if (settings.quality !== 0) return;
  if (dyn.update(raw)) { renderer.setPixelRatio(dyn.pr); post.setSize(); }
  qualityT += dt;
  if (qualityT < 2) return;
  if (effects.update(qualityT, frameAvg, dyn.spent)) { applyQuality(); dyn.hold(1); }
  qualityT = 0;
}
requestAnimationFrame(frame);
void init();

// debug handle for testing in the console
(window as unknown as { __oop: unknown }).__oop = { get game() { return game; }, get audio() { return audio; }, get music() { return music; }, startGame, settings, renderer, scene, THREE, post, beatClock, setArena, crewMenu, get currentArena() { return arena; }, input, LAYOUTS, debugView, lineup, get lineupModels() { return [...lineupModels.values()].flat(); }, results, roadTripMenu, tick: step, coach, quitToMenu };
