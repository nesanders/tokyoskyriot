import * as THREE from 'three';
import { BALL, COLORS, HOOP, MATCH, PHYS, bankBonus } from '../config';
import { clamp, hDist, hLen, pick, rand } from '../core/math';
import type { Input, Frame } from '../core/input';
import type { Arena } from '../world/arena';
import type { World } from '../world/collision';
import type { Hoop } from '../world/hoop';
import { Ball, ShotInfo } from './ball';
import { Skater, SHOT_METER, SkaterDef } from './skater';
import { AIBrain } from './ai';
import { ChaseCamera } from './camera';
import type { GameCtx } from './types';
import { Particles, Overlay, Trail, Puffs, Shockwaves } from '../render/fx';
import { SEE_THROUGH } from '../render/toon';
import { disposeTree } from '../render/dispose';
import { Replay } from './replay';
import type { HUD } from '../ui/hud';
import type { AudioEngine } from '../audio/engine';
import type { Sequencer, VoxCalls } from '../audio/sequencer';
import { RADIO_888 } from '../audio/tracks';
import { inked, toon } from '../render/toon';
import type { InteractHooks, PowerType } from '../world/interactive';
import { POWER_COLORS } from '../world/interactive';
import { beatClock } from './anim';
import type { Challenge } from './challenge';

export type Mode = 'match' | 'freeskate';
/** What the player just did, for solo challenges (goals, Score Attack, Dunk Contest). */
export type GameEvent =
  | { t: 'trick'; name: string }
  | { t: 'combo'; points: number; names: string[] }
  | { t: 'launch' }
  | { t: 'dunk'; name: string; air: number; bank: number }
  | { t: 'score'; shot: ShotInfo }
  | { t: 'lost' };
type State = 'intro' | 'play' | 'scored' | 'end';

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const SPARK = [new THREE.Color(0xffe066), new THREE.Color(0xff9a1a), new THREE.Color(0xffffff)];
const CONFETTI = [new THREE.Color(0xff2e88), new THREE.Color(0xffd400), new THREE.Color(0x1ee3ff), new THREE.Color(0x7a2cff), new THREE.Color(0xffffff)];

export interface GameOpts {
  scene: THREE.Scene; arena: Arena; input: Input; hud: HUD; overlay: Overlay;
  audio: AudioEngine | null; music: Sequencer | null;
  mode: Mode; teamA: SkaterDef[]; teamB: SkaterDef[];
  difficulty: number; // 0..1
  /** simulation speed: 0.7 slow, 0.8 normal, 1.0 fast (the original tuning) */
  timeScale?: number;
  /** camera: the chase camera, or a raised sideline broadcast view (BALL switches to chase while held) */
  camera?: 'chase' | 'broadcast';
  /** which baskets get an instant replay */
  replays?: 'highlights' | 'all' | 'off';
  /** extra skill for the rival crew only (Road Trip twists), same 0..1 scale */
  rivalBoost?: number;
  /** which member of the player's crew the player controls (0..2) */
  humanSlot?: number;
  /** a solo challenge on top of Free Skate */
  challenge?: (g: Game) => Challenge;
  onEnd?: (score: [number, number]) => void;
}

export class Game implements GameCtx {
  world: World; arena: Arena; ball = new Ball(); skaters: Skater[] = [];
  brains = new Map<Skater, AIBrain>();
  human!: Skater;
  camera: ChaseCamera;
  particles = new Particles(700);
  puffs = new Puffs(180);
  waves = new Shockwaves(6);
  time = 0;
  score: [number, number] = [0, 0];
  clock = MATCH.length;
  shotClock = MATCH.shotClock;
  possTeam = -1;
  state: State = 'intro';
  stateT = 0;
  private endFired = false;
  overtime = false;
  inboundProtect = 0;
  callRequest: Skater | null = null;
  callTime = -9;
  private marks = new Map<Skater, Skater>();
  private markT = 0;
  private nextInbound = -1;
  private looseT = 0;
  private countdown = 4;
  private humanArrow: THREE.Mesh;
  private carrierRing: THREE.Mesh;
  private mateMarkers: THREE.Mesh[] = [];
  /** the player's floor ring (open toward where they face) and the loose-ball marker (floor ring + drop line) */
  private humanRing!: THREE.Mesh;
  private ballMark!: THREE.Group;
  private trails = new Map<Skater, Trail>();
  styleScore = 0;
  /** 0..1 visual punch for post-processing on big moments */
  hype = 0;
  trailsEnabled = true;
  private powerFlashT = 0;
  paused = false;
  readonly replay = new Replay();
  /** simulation speed relative to real time (Settings > GAME SPEED) */
  /** steering directions: broadcast view (fixed court axes) or the chase camera */
  private steerBc = false;
  steerBasis() { return this.camera.basis(this.steerBc); }
  get timeScale() { return this.o.timeScale ?? 0.8; }
  private pendingReplay: { scorer: Skater; hoop: Hoop; dunk: boolean; scoreT: number } | null = null;
  private lastReplayAt = -99;
  private rcam = { init: false, start: new THREE.Vector3(), side: 1, ang0: 0, look: new THREE.Vector3() };
  /** let the AI drive the player's skater too (attract mode / testing) */
  autopilot = false;
  /** seconds of freeze-frame left (see impact) */
  hitStopT = 0;
  /** the next update is a held frame: nothing moves and no input is read, so presses must be kept for after it */
  get frozen() { return this.hitStopT > 0 && !this.paused && !this.replay.playing; }
  /** a shot is in the air or a dunk is on its way to the rim */
  get shotLive() { return !!this.ball.shot || this.ball.owner?.state === 'dunk'; }
  private lobCueT = -9;

  /** vocal calls come from the current track, so each court's shouts match its music */
  get calls(): VoxCalls { return this.o.music?.track?.calls ?? RADIO_888.calls; }

  constructor(public o: GameOpts) {
    this.arena = o.arena;
    this.world = o.arena.world;
    this.steerBc = o.camera === 'broadcast'; // from the off, even with the stick already held
    this.camera = new ChaseCamera(innerWidth / innerHeight);
    const sc = o.scene;
    sc.add(this.ball.mesh, this.ball.trail, this.ball.shadow, this.particles.points, this.puffs.points, this.waves.group);

    const slot = clamp(Math.round(o.humanSlot ?? 0), 0, o.teamA.length - 1);
    const defsA = o.mode === 'freeskate' ? [o.teamA[slot]] : o.teamA;
    const defsB = o.mode === 'freeskate' ? [] : o.teamB;
    defsA.forEach((d, i) => this.addSkater(d, 0, i));
    defsB.forEach((d, i) => this.addSkater(d, 1, i));
    this.human = this.skaters[o.mode === 'freeskate' ? 0 : slot];
    this.human.isHuman = true;
    for (const s of this.skaters) if (!s.isHuman) this.brains.set(s, new AIBrain(s, Math.min(1.05, 0.55 + o.difficulty * 0.4 + (s.team === 0 ? 0.05 : (o.rivalBoost ?? 0) * 0.4))));

    // markers
    const arrowGeo = new THREE.ConeGeometry(0.16, 0.34, 4);
    arrowGeo.rotateX(Math.PI);
    this.humanArrow = inked(arrowGeo, toon(COLORS.teamA.main, { emissive: COLORS.teamA.main, emissiveIntensity: 0.6 }), 0.02);
    sc.add(this.humanArrow);
    for (const s of this.skaters) {
      if (s.isHuman || s.team !== 0) continue;
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 3).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0x1ee3ff }));
      m.userData.s = s;
      this.mateMarkers.push(m);
      sc.add(m);
    }
    const ringGeo = new THREE.RingGeometry(0.62, 0.78, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this.carrierRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }));
    sc.add(this.carrierRing);
    // the player: a bright floor ring with a notch that points where they're facing
    const hr = new THREE.RingGeometry(0.58, 0.8, 32, 1, 0.35, Math.PI * 2 - 0.7);
    hr.rotateX(-Math.PI / 2);
    this.humanRing = new THREE.Mesh(hr, new THREE.MeshBasicMaterial({ color: 0xfffbe0, transparent: true, opacity: 0.95, depthWrite: false }));
    this.humanRing.renderOrder = 2;
    sc.add(this.humanRing);
    // a loose ball: a yellow target on the floor beneath it and a thin line down from it
    this.ballMark = new THREE.Group();
    const br = new THREE.RingGeometry(0.34, 0.48, 24);
    br.rotateX(-Math.PI / 2);
    const bm = new THREE.MeshBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.9, depthWrite: false });
    const ring = new THREE.Mesh(br, bm);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 6).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.45, depthWrite: false }));
    line.name = 'line';
    this.ballMark.add(ring, line);
    sc.add(this.ballMark);

    this.arena.ambientInteractives = false;
    this.setupReplay();
    this.reset();
    this.challenge = o.challenge?.(this) ?? null;
  }

  challenge: Challenge | null = null;
  /** Score Attack: how long the ball has been loose */
  looseFor = 0;
  private hadBall = false;
  private emit(ev: GameEvent) { this.challenge?.event(this, ev); }
  /** solo modes: hand the ball straight back to the player */
  returnBall() { if (this.ball.owner !== this.human) this.ball.give(this.human); this.looseFor = 0; }
  /** solo modes: back to the start spot with the ball */
  respawn() {
    const h = this.human;
    h.spawn(this.arena.spawns[0][0], Math.PI / 2);
    h.combo = { names: [], points: 0, timer: 0, active: false };
    this.ball.give(h);
    this.camera.snapBehind(h);
  }

  // ---------------------------------------------------------------------------
  // BALL button: camera onto the ball; chase a loose ball; guard an opposing carrier
  private trackPt = new THREE.Vector3();
  private trackBall(h: Skater, f: Frame) {
    const ball = this.ball, own = ball.owner, it = h.intent;
    if (own === h) { this.camera.target = this.trackPt.copy(this.attackHoop(h.team).rim); return; } // look at the rim you're attacking
    this.camera.target = this.trackPt.copy(ball.pos);
    if (own && own.team === h.team) return; // a teammate has it: camera only
    const goal = tmp;
    if (own) {
      // the guarding spot: between the carrier and our rim, a little ahead of where they're going
      const rim = this.defendHoop(h.team).rim;
      tmp2.set(rim.x - own.pos.x, 0, rim.z - own.pos.z).normalize();
      goal.copy(own.pos).addScaledVector(tmp2, 1.4).addScaledVector(own.vel, 0.2);
      if (hDist(h.pos, own.pos) < 3.5 && h.state === 'skate' && h.grounded && own.state !== 'dunk') h.guard = own;
    } else {
      // where the loose ball will be in a moment
      goal.copy(ball.pos).addScaledVector(ball.vel, 0.35);
    }
    const dx = goal.x - h.pos.x, dz = goal.z - h.pos.z, d = Math.hypot(dx, dz);
    if (d < 1e-3) { it.moveX = it.moveZ = 0; return; }
    const mag = clamp(d / (h.guard ? 1.2 : 0.8), 0, 1);
    let ax = (dx / d) * mag, az = (dz / d) * mag;
    // the stick still has a say: blend it in
    if (Math.hypot(f.moveX, f.moveY) > 0.3) { ax = (ax + it.moveX) * 0.5; az = (az + it.moveZ) * 0.5; }
    it.moveX = ax; it.moveZ = az;
  }

  // ---------------------------------------------------------------------------
  // instant replays
  private setupReplay() {
    const r = this.replay;
    for (const s of this.skaters) {
      s.model.root.traverse((o) => { if (o instanceof THREE.Group || o === s.model.root) r.track(o); });
      r.track(s.shadow);
      r.trackOpacity(s.shadow.material as THREE.MeshBasicMaterial);
      r.trackFace(s.model.face);
    }
    r.track(this.ball.mesh); r.track(this.ball.shadow);
    for (const d of this.arena.inter.drones) r.track(d.mesh);
    const clock = () => this.time;
    r.live = () => !this.paused;
    r.wrap(this.particles, 'burst', clock);
    r.wrap(this.puffs, 'ring', clock);
    r.wrap(this.waves, 'fire', clock);
    r.wrap(this as Game, 'sparks', clock);
    for (const h of this.arena.hoops) r.wrap(h, 'swish', clock);
    if (this.o.audio) r.wrap(this.o.audio, 'fx', clock, 2);
  }

  /** hide/show the gameplay markers (player arrow, carrier ring, teammate pips) — photo mode */
  setMarkersVisible(v: boolean) {
    this.markersOn = v;
    if (this.replay.playing) return; // hidden for the whole replay; endReplay puts them back
    this.humanArrow.visible = v;
    this.humanRing.visible = v;
    for (const m of this.mateMarkers) m.visible = v;
    // these two follow the live ball, which isn't where a scrubbed-back photo shows it
    this.carrierRing.visible = v && !!this.ball.owner && !this.replay.scrubbing;
    this.ballMark.visible = false;
  }
  private markersOn = true;

  private get liveMarkers(): THREE.Object3D[] {
    return [this.humanArrow, this.humanRing, this.ballMark, this.carrierRing, this.ball.trail, ...this.mateMarkers, ...[...this.trails.values()].map((t) => t.mesh)];
  }

  private beginReplay() {
    const p = this.pendingReplay!;
    // from ~3.4 s before the basket to just after it, slowing down through the finish
    if (!this.replay.start(p.scoreT - 3.4, p.scoreT + 0.9, p.scoreT - (p.dunk ? 0.75 : 0.55), p.scoreT + 0.25)) { this.pendingReplay = null; return; }
    for (const m of this.liveMarkers) m.visible = false;
    SEE_THROUGH.uSeeR.value = 0;
    this.rcam.init = false;
    this.o.hud.replay(true);
    this.o.audio?.muffle(0.45);
  }

  private endReplay() {
    this.replay.stop();
    this.pendingReplay = null;
    this.humanArrow.visible = this.humanRing.visible = this.markersOn;
    for (const m of this.mateMarkers) m.visible = this.markersOn;
    this.o.hud.replay(false);
    this.o.audio?.muffle(0);
    this.camera.cam.fov = 62; this.camera.cam.updateProjectionMatrix();
    this.camera.snapBehind(this.human);
    // straight to the inbound
    this.stateT = MATCH.scoredPause;
  }

  private updateReplay(dt: number) {
    const f = this.o.input.frame;
    if (f.pressed.confirm || f.pressed.shoot || f.pressed.pass || f.pressed.jump) { this.endReplay(); return; }
    if (!this.replay.step(dt)) { this.endReplay(); return; }
    const sp = this.replay.speed;
    this.particles.update(dt * sp); this.puffs.update(dt * sp); this.waves.update(dt * sp);
    this.arena.update(dt * sp, this.time);
    this.replayCamera(dt);
  }

  /** Broadcast-style camera: low and wide beside the rim for dunks, riding the arc for jumpers. */
  private replayCamera(dt: number) {
    const p = this.pendingReplay!, rc = this.rcam, cam = this.camera.cam, W = this.world;
    const scorer = p.scorer.model.root.position, ball = this.ball.mesh.position, rim = p.hoop.rim;
    if (!rc.init) {
      rc.start.copy(scorer);
      // pick the side of the play that faces the middle of the court
      const dx = rim.x - scorer.x, dz = rim.z - scorer.z, l = Math.hypot(dx, dz) || 1;
      rc.side = (scorer.z + (-dz / l) * 3) ** 2 < (scorer.z - (-dz / l) * 3) ** 2 ? 1 : -1;
    }
    const want = new THREE.Vector3(), look = new THREE.Vector3();
    if (p.dunk) {
      // anchored out on the court beside the rim, above head height, drifting slowly round;
      // it pans to follow the dunker in rather than chasing them
      const u = (this.replay.t - this.replay.t0) / Math.max(0.1, this.replay.t1 - this.replay.t0);
      const side = rc.start.z >= 0 ? 1 : -1; // the side the dunker comes in from
      want.set(rim.x + p.hoop.toCourt * (7.5 - u * 2), rim.y + 1.4 - u * 0.9, rim.z + side * (6.5 - u * 1.5));
      look.copy(scorer).setY(scorer.y + 1.2).lerp(ball, 0.4).lerp(rim, 0.25 + u * 0.25);
    } else {
      const dir = tmp.set(rim.x - rc.start.x, 0, rim.z - rc.start.z);
      const len = dir.length() || 1; dir.divideScalar(len);
      const perp = tmp2.set(-dir.z * rc.side, 0, dir.x * rc.side);
      const prog = THREE.MathUtils.smoothstep(1 - Math.hypot(ball.x - rim.x, ball.z - rim.z) / len, 0.05, 0.95);
      const a = new THREE.Vector3().copy(rc.start).addScaledVector(dir, -3.5).addScaledVector(perp, 3.4).setY(rc.start.y + 2.3);
      const b = new THREE.Vector3().copy(rim).addScaledVector(dir, -4.5).addScaledVector(perp, 4.5).setY(rim.y);
      want.copy(a).lerp(b, prog);
      look.copy(ball).lerp(rim, 0.2 + prog * 0.3);
    }
    want.x = clamp(want.x, W.minX + 2, W.maxX - 2);
    want.z = clamp(want.z, W.minZ + 2, W.maxZ - 2);
    // keep clear of ramps and kickers all round, not just straight down
    let g = W.groundAt(want.x, want.z);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g = Math.max(g, W.groundAt(want.x + Math.cos(a) * 1.6, want.z + Math.sin(a) * 1.6)); }
    want.y = Math.max(want.y, g + 1.4);
    if (!rc.init) { cam.position.copy(want); rc.look.copy(look); rc.init = true; cam.fov = 52; cam.updateProjectionMatrix(); }
    else { cam.position.lerp(want, 1 - Math.exp(-4 * dt)); rc.look.lerp(look, 1 - Math.exp(-7 * dt)); }
    cam.lookAt(rc.look);
    // dissolve scenery between the replay camera and the action
    cam.updateMatrixWorld();
    SEE_THROUGH.uSeeP.value.copy(rc.look).applyMatrix4(cam.matrixWorldInverse);
    SEE_THROUGH.uSeeR.value = 1.2;
  }

  private addSkater(def: SkaterDef, team: number, slot: number) {
    const s = new Skater(def, team, slot);
    this.skaters.push(s);
    this.o.scene.add(s.model.root, s.shadow);
    const tr = new Trail(def.look.wheel, 22, 0.16);
    this.trails.set(s, tr);
    this.o.scene.add(tr.mesh);
  }

  dispose() {
    if (this.replay.playing) { this.replay.stop(); this.o.hud.replay(false); this.o.audio?.muffle(0); }
    this.replay.dispose();
    SEE_THROUGH.uSeeR.value = 0;
    this.arena.ambientInteractives = true;
    const sc = this.o.scene;
    for (const s of this.skaters) sc.remove(s.model.root, s.shadow);
    for (const t of this.trails.values()) sc.remove(t.mesh);
    sc.remove(this.ball.mesh, this.ball.trail, this.ball.shadow, this.particles.points, this.puffs.points, this.waves.group, this.humanArrow, this.humanRing, this.ballMark, this.carrierRing, ...this.mateMarkers);
    // free the GPU side of everything this match created (the arena itself is cached and reused)
    for (const o of [...this.skaters.flatMap((x) => [x.model.root, x.shadow]), ...[...this.trails.values()].map((t) => t.mesh),
      this.ball.mesh, this.ball.trail, this.ball.shadow, this.particles.points, this.puffs.points, this.waves.group, this.humanArrow, this.humanRing, this.ballMark, this.carrierRing, ...this.mateMarkers]) disposeTree(o);
    this.o.audio?.loop('roll', 0);
    this.o.audio?.loop('grind', 0);
    this.challenge?.dispose();
  }

  reset() {
    const sp = this.arena.spawns;
    for (const s of this.skaters) {
      const p = sp[s.team][s.slot % 3];
      s.spawn(p, s.team === 0 ? Math.PI / 2 : -Math.PI / 2);
    }
    this.score = [0, 0];
    this.clock = MATCH.length;
    this.shotClock = MATCH.shotClock;
    this.possTeam = -1;
    this.overtime = false;
    this.arena.inter.reset();
    this.camera.snapBehind(this.human);
    if (this.o.mode === 'freeskate') {
      this.state = 'play';
      this.ball.give(this.human);
      if (!this.o.challenge) this.o.hud.announce('FREE SKATE', '#1ee3ff', 'grind • air • dunk');
    } else {
      this.state = 'intro';
      this.stateT = 0;
      this.countdown = 4;
      this.ball.reset(new THREE.Vector3(0, 1.4, 0));
      this.ball.mesh.visible = true;
    }
  }

  // ---------------------------------------------------------------------------
  // GameCtx
  attackHoop(team: number): Hoop {
    if (this.o.mode === 'freeskate') return this.human.pos.x >= 0 ? this.arena.hoops[1] : this.arena.hoops[0];
    return team === 0 ? this.arena.hoops[1] : this.arena.hoops[0];
  }
  defendHoop(team: number): Hoop { return team === 0 ? this.arena.hoops[0] : this.arena.hoops[1]; }
  canAct() { return this.state === 'play' && !this.paused; }

  releaseShot(s: Skater, quality: number, perfect: boolean) {
    const hoop = this.attackHoop(s.team);
    const from = this.ball.pos.clone();
    const d = hDist(s.pos, hoop.rim);
    const three = d > HOOP.threePointRadius;
    let funk = false;
    if (s.funk >= 1) { funk = true; s.funk = 0; perfect = true; quality = 1; }
    // a defender in a block leap right in front of the shooter can swat it out of the hand
    if (!funk && this.swatAtRelease(s, from, hoop.rim, perfect)) return;
    // contest from nearest defender
    let contest = 0;
    for (const o of this.skaters) {
      if (o.team === s.team) continue;
      const od = hDist(o.pos, s.pos);
      const c = clamp((2.4 - od) / 2.4, 0, 1) * (o.blocking ? 1.6 : o.airborne ? 1.3 : 1) * (o.guard === s ? 1.25 : 1);
      contest = Math.max(contest, c);
    }
    const st = s.def.stats;
    const speedPen = clamp((hLen(s.vel) - 4) / 12, 0, 1);
    let err = (1 - quality) * 0.62 + (d * (s.perk === 'tailwind' && three ? 0.0065 : 0.011)) / st.shooting + contest * 0.32 + speedPen * 0.12;
    if (perfect) err = 0.02 + contest * 0.08 + d * 0.002;
    if (funk) err = 0;
    if (s.isHuman) err *= 0.92;
    const target = hoop.rim.clone();
    // aim error: depth (along shot direction) and lateral
    tmp.subVectors(hoop.rim, from).setY(0).normalize();
    const g1 = (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
    const g2 = (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
    target.addScaledVector(tmp, g1 * err * 1.1);
    target.x += -tmp.z * g2 * err * 0.7;
    target.z += tmp.x * g2 * err * 0.7;
    target.y += 0.02;
    const T = 0.72 + d * 0.042 + Math.max(0, hoop.rim.y - from.y) * 0.05;
    const g = PHYS.ballGravity;
    const v = new THREE.Vector3(
      (target.x - from.x) / T,
      (target.y - from.y + 0.5 * g * T * T) / T,
      (target.z - from.z) / T,
    );
    this.ball.release(v, from);
    this.ball.shot = { shooter: s, team: s.team, points: (three ? 3 : 2) + (funk ? 1 : 0), funk, dunk: false, t: 0, hoop, quality, blockable: true };
    this.ball.funkGlow = funk ? 1 : 0;
    const bank = this.payBank(s, this.ball.shot);
    if (s.isHuman) {
      const extra = bank ? ` +${bank.bonus} STYLE` : '';
      if (funk) { this.o.hud.call('FUNK SHOT!' + extra, 1); this.o.overlay.doFlash('#ff2ee0', 0.35); }
      else if (perfect) this.o.hud.call('PERFECT!' + extra, 1);
      else if (quality > 0.75) this.o.hud.call('GOOD' + extra, 1);
      else this.o.hud.call((quality > 0.4 ? 'OKAY…' : 'BRICK?!') + extra, 1);
    }
    this.sfx('shoot', s.pos);
    if (funk) this.o.music?.stinger([{ s: this.calls.funkShot }, { s: 'orch', ch: 'brass', at: 0 }], 1);
  }

  /** Cash the shooter's style bank into the shot: 2+ tricks with the ball = +1, 4+ = +2, 6+ = +3. */
  private payBank(s: Skater, shot: ShotInfo) {
    const n = s.bankNow();
    s.bank = 0;
    const bonus = bankBonus(n);
    if (!bonus) return null;
    shot.points += bonus;
    shot.style = { n, bonus };
    return shot.style;
  }

  /** Block at the moment of release. Returns true if the shot was swatted. */
  private swatAtRelease(s: Skater, from: THREE.Vector3, rim: THREE.Vector3, perfect: boolean): boolean {
    tmp.subVectors(rim, s.pos).setY(0).normalize();
    for (const o of this.skaters) {
      if (o.team === s.team || !o.blocking || o.state === 'stun') continue;
      tmp2.subVectors(o.pos, s.pos).setY(0);
      const hd = tmp2.length();
      if (hd > 2.0) continue;
      // must be between the shooter and the rim (or right on top of them)
      if (hd > 0.6 && tmp2.dot(tmp) / hd < 0.15) continue;
      const hands = o.pos.y + 2.55;
      if (hands < from.y - 0.1) continue;
      // best timing: near the top of the leap
      const timing = clamp(1 - Math.abs(o.vel.y) / 7, 0, 1);
      let p = (0.3 + 0.45 * timing) * o.def.stats.defense * (1.15 - hd * 0.2) / Math.sqrt(s.def.stats.handling);
      if (perfect) p *= 0.55;
      if (o.isHuman) p += 0.1;
      if (s.isHuman) p *= 0.8;
      if (Math.random() >= p) continue;
      this.rejected(o, s, from);
      return true;
    }
    return false;
  }

  private rejected(o: Skater, s: Skater, at: THREE.Vector3) {
    o.blockHit = true;
    o.blockCd = 0.3;
    const dir = tmp2.set(Math.sin(o.facing), 0, Math.cos(o.facing));
    this.ball.release(new THREE.Vector3(rand(-2.5, 2.5) + dir.x * 6, rand(1, 3.5), rand(-2.5, 2.5) + dir.z * 6), at.clone());
    this.ball.shot = null;
    this.ball.funkGlow = 0;
    this.ball.noPickup.set(s, 0.6);
    s.shootT = -1;
    o.model.animator.trigger('swipe');
    this.style(o, 'REJECTED!', 220);
    this.sfx('block', at);
    this.particles.burst(at, 22, SPARK, 5, 0.6, 7);
    this.impact(o, s, at, 1.2);
    if (o.isHuman || s.isHuman) this.defPlay(o, 'REJECTED!', `${o.name} blocks ${s.name}`);
  }

  pass(s: Skater, target: Skater | null) {
    const mates = this.skaters.filter((m) => m.team === s.team && m !== s && m.state !== 'stun');
    if (!mates.length) return;
    // an airborne teammate near the rim is always the first look: alley-oop
    const hoopA = this.attackHoop(s.team);
    const oopMate = mates.find((m) => (m.state === 'air' || m.state === 'wall') && hDist(m.pos, hoopA.rim) < 9 && m.pos.y > 0.6);
    if (oopMate && (!target || target === oopMate || s.isHuman)) target = oopMate;
    if (!target || target.team !== s.team) {
      let ax = s.intent.moveX, az = s.intent.moveZ;
      if (Math.hypot(ax, az) < 0.3) {
        if (s.isHuman) { const b = this.steerBasis(); ax = b.fx; az = b.fz; } else { ax = Math.sin(s.facing); az = Math.cos(s.facing); }
      }
      const al = Math.hypot(ax, az) || 1;
      let best = mates[0], bs = -99;
      for (const m of mates) {
        tmp.subVectors(m.pos, s.pos).setY(0);
        const dist = tmp.length();
        tmp.normalize();
        const score = (tmp.x * ax + tmp.z * az) / al * 2 - dist * 0.03;
        if (score > bs) { bs = score; best = m; }
      }
      target = best;
    }
    const from = this.ball.pos.clone();
    const dist = from.distanceTo(target.pos);
    const oop = target === oopMate;
    const ps = BALL.passSpeed * (oop ? 1.15 : 1);
    // lead the receiver, solving flight time against the lead point so the ball never outruns pass speed
    // long passes get zip rather than hang time (no moonshot lobs across the deck)
    const flight = (d: number) => { const t = Math.max(0.22, d / ps); return t > 0.95 ? Math.max(0.95, d / 27) : t; };
    let T = flight(dist);
    const aim = new THREE.Vector3();
    for (let k = 0; k < 3; k++) {
      aim.copy(target.pos).addScaledVector(target.vel, T * 0.9);
      T = flight(Math.hypot(aim.x - from.x, aim.z - from.z));
    }
    aim.copy(target.pos).addScaledVector(target.vel, T * 0.9);
    // keep the lead point inside the arena (outside it the height field is a tall wall)
    const W = this.world;
    aim.x = clamp(aim.x, W.minX + 1, W.maxX - 1);
    aim.z = clamp(aim.z, W.minZ + 1, W.maxZ - 1);
    // vertical lead: grounded receivers stay at their height, flyers follow a ballistic arc
    const ground = Math.min(this.world.groundAt(aim.x, aim.z), target.pos.y + 1);
    const flyY = target.grounded ? target.pos.y : target.pos.y + target.vel.y * T - 0.5 * PHYS.gravity * T * T;
    aim.y = Math.max(flyY, ground) + (oop ? 1.6 : 1.25);
    const g = PHYS.ballGravity;
    const v = new THREE.Vector3((aim.x - from.x) / T, (aim.y - from.y + 0.5 * g * T * T) / T, (aim.z - from.z) / T);
    this.ball.release(v, from);
    this.ball.pass = { from: s, to: target, t: 0, oop };
    if (oop && (s.isHuman || target.isHuman)) this.o.hud.call('OOP!', 1);
    s.shootT = -1;
    s.model.animator.trigger('pass');
    this.sfx('pass', s.pos);
  }

  trySteal(s: Skater) {
    const b = this.ball;
    s.model.animator.trigger('swipe');
    this.sfx('swipe', s.pos, 0.5);
    if (b.owner && b.owner.team !== s.team && this.inboundProtect <= 0) {
      const c = b.owner;
      const d = hDist(c.pos, s.pos);
      if (d > BALL.stealRange * (s.perk === 'lockdown' ? 1.3 : 1) || Math.abs(c.pos.y - s.pos.y) > 1.6) return;
      let p = 0.34 * s.def.stats.defense / c.def.stats.handling;
      if (s.perk === 'lockdown') p += 0.1;
      if (s.guard === c) p += 0.08; // squared up in a defensive stance
      if (c.perk === 'lockdown') p *= 0.8;
      if (c.shooting) p += 0.22;
      if (c.state === 'grind' || c.state === 'dunk') p *= 0.4;
      if (s.isHuman) p += 0.12;
      if (c.isHuman) p *= 0.75;
      // steals from behind are harder
      tmp.set(Math.sin(c.facing), 0, Math.cos(c.facing));
      tmp2.subVectors(s.pos, c.pos).setY(0).normalize();
      if (tmp.dot(tmp2) < -0.3) p *= 0.6;
      if (Math.random() < p) {
        c.shootT = -1;
        b.give(s);
        this.possessionChange(s.team);
        this.style(s, 'STEAL!', 150);
        this.sfx('steal', s.pos);
        this.particles.burst(b.pos, 12, SPARK, 3, 0.4, 5);
        this.impact(s, c, c.pos, 0.8);
        if (s.isHuman || c.isHuman) this.defPlay(s, 'STEAL!', `${s.name} picks ${c.name}'s pocket`);
      }
    }
  }

  dunkSlam(s: Skater) {
    const hoop = this.attackHoop(s.team);
    const funk = s.funk >= 1;
    if (funk) s.funk = 0;
    this.ball.release(new THREE.Vector3(0, -9, 0), tmp.copy(hoop.rim).setY(hoop.rim.y + 0.32));
    const oopDunk = s.dunkName === 'ALLEY-OOP';
    this.ball.shot = { shooter: s, team: s.team, points: (oopDunk ? 3 : 2) + (funk ? 1 : 0), funk, dunk: true, t: 0, hoop, quality: 1, blockable: false };
    this.ball.funkGlow = funk ? 1 : 0;
    if (s.isHuman) this.emit({ t: 'dunk', name: s.dunkName, air: s.airTime, bank: s.bankNow() });
    this.payBank(s, this.ball.shot);
    this.ball.noPickup.set(s, 0.8);
    this.camera.shake(0.25, 0.3);
    this.hype = 1;
    this.o.input.rumble(0.9, 220);
    this.sfx('dunk', hoop.rim);
    this.particles.burst(hoop.rim, 40, SPARK, 6, 0.8, 8);
    // slam shockwave on the floor under the rim, in the dunker's colours
    const floorY = this.world.groundAt(hoop.rim.x + hoop.toCourt * 0.8, hoop.rim.z);
    const under = tmp2.set(hoop.rim.x + hoop.toCourt * 0.8, floorY, hoop.rim.z);
    const tc = s.team === 0 ? COLORS.teamA.main : COLORS.teamB.main;
    this.waves.fire(under, tc, 5.5, 0.55);
    if (funk) this.waves.fire(under, 0xff2ee0, 8, 0.8);
    this.puffs.ring(under, 14, 4, 1.0, 0.7);
    // style for the dunk itself
    s.addTrick(this, s.dunkName, 300);
  }

  contestDunk(s: Skater, blockersOnly = false): boolean {
    if (!this.ball.owner || this.ball.owner !== s) return false;
    for (const d of this.skaters) {
      if (d.team === s.team || d.state === 'stun') continue;
      if (blockersOnly) {
        // each block leap gets one roll against a dunk, when it's in range
        if (!d.blocking || d.blockTried === s.dunkStart) continue;
        if (hDist(d.pos, s.pos) > 1.9 || d.pos.y + 3.1 < s.pos.y + 1.6) continue;
        d.blockTried = s.dunkStart;
      }
      const hd = hDist(d.pos, s.pos);
      const reach = d.pos.y + (d.blocking ? 3.1 : d.airborne ? 2.7 : 2.25);
      if (hd < (d.blocking ? 1.9 : 1.5) && reach > s.pos.y + 1.6) {
        let p = 0.4 * d.def.stats.defense * (d.blocking ? 2.1 : d.airborne ? 1.5 : 0.85) / s.def.stats.handling;
        if (d.isHuman) p += 0.15;
        if (s.funk >= 1) p = 0;
        if (Math.random() < p) {
          tmp.set(s.pos.x - d.pos.x, 0.4, s.pos.z - d.pos.z).normalize();
          this.fumble(s, tmp);
          s.state = 'air';
          s.knock(this, tmp, 4);
          d.blockHit = true;
          this.style(d, 'STUFFED!', 250);
          this.sfx('block', s.pos);
          this.particles.burst(s.pos, 26, SPARK, 6, 0.7, 7);
          this.impact(d, s, s.pos, 1.5);
          if (d.isHuman || s.isHuman) this.defPlay(d, 'STUFFED!', `${d.name} denies ${s.name}`);
          return true;
        }
      }
    }
    return false;
  }

  fumble(s: Skater, dir?: THREE.Vector3) {
    if (this.ball.owner !== s) return;
    const v = new THREE.Vector3(rand(-3, 3), 5, rand(-3, 3));
    if (dir) v.addScaledVector(dir, 4);
    this.ball.release(v, this.ball.pos.clone());
    this.ball.noPickup.set(s, 0.7);
    s.shootT = -1;
  }

  /** Make a defensive play land: freeze frame, camera punch, a flash and a record-scratch stinger.
   *  Full strength when the player is involved, a lighter touch for plays elsewhere on court. */
  private impact(by: Skater, victim: Skater, at: THREE.Vector3, weight: number) {
    const mine = by.isHuman || victim.isHuman;
    this.hitStopT = Math.max(this.hitStopT, (mine ? 0.11 : 0.05) * weight);
    this.camera.punch(mine ? 0.9 * weight : 0.35 * weight);
    this.camera.shake(0.1 + 0.1 * weight, 0.25);
    this.waves.fire(tmp.set(at.x, this.world.groundAt(at.x, at.z), at.z), by.team === 0 ? COLORS.teamA.main : COLORS.teamB.main, 2.5 + weight * 1.5, 0.35);
    if (mine) {
      this.o.overlay.doFlash('#ffffff', 0.18 * weight);
      this.o.input.rumble(0.5 + 0.3 * weight, 140);
      this.o.music?.stinger([{ s: weight > 1 ? 'scr2' : 'scr1', ch: 'fx' }], 0.9);
    }
  }

  /** A block, stuff or steal the player was part of: a priority-2 banner in the defender's colours. */
  private defPlay(by: Skater, text: string, sub: string) {
    const col = by.team === 0 ? COLORS.teamA.css : COLORS.teamB.css;
    this.o.hud.announce(text, col, sub, 2);
  }

  callForBall(s: Skater) {
    this.callRequest = s;
    this.callTime = this.time;
    this.o.hud.call('HEY! PASS IT!', 1);
    this.o.audio?.fx(this.calls.callBall, 0.7, 1);
  }

  private style(s: Skater, text: string, pts: number) { s.addTrick(this, text, pts); }

  styleEvent(s: Skater, text: string, points: number) {
    if (s.isHuman) { this.o.hud.trick(text, points); this.emit({ t: 'trick', name: text }); }
  }

  comboBanked(s: Skater, points: number, names: string[]) {
    if (!s.isHuman) return;
    this.emit({ t: 'combo', points, names });
    this.styleScore += points;
    this.o.hud.combo(names, points);
    if (points > 0) this.o.audio?.fx('ding', 0.4, 1 + Math.min(1, names.length * 0.12));
    if (s.funk >= 1 && !s.userFunkAnnounced) {
      s.userFunkAnnounced = true;
      this.o.hud.announce('FUNK READY', '#ff2ee0', 'next shot is a guaranteed +1', 1);
      this.o.music?.stinger([{ s: this.calls.funkReady }, { s: 'scr3', ch: 'fx', at: 4 }]);
    }
    if (s.funk < 1) s.userFunkAnnounced = false;
  }

  sfx(name: string, pos?: THREE.Vector3, vol = 1) {
    // dust kicks up on hard landings and bails (visual, so it runs without audio too)
    if (pos && (name === 'land' || name === 'bail')) this.puffs.ring(pos, name === 'bail' ? 9 : Math.round(3 + vol * 6), 1.4 + vol * 2, 0.55 + vol * 0.35);
    const a = this.o.audio;
    if (!a || !a.ready) return;
    let v = vol, pan = 0;
    // your own actions read loudest; everyone else's sit back a little
    if (pos && this.skaters.some((k) => k.pos === pos)) v *= pos === this.human.pos ? 1.2 : 0.7;
    if (pos) {
      const cam = this.camera.cam;
      const d = cam.position.distanceTo(pos);
      v *= clamp(1.2 - d / 35, 0.12, 1);
      tmp.copy(pos).applyMatrix4(cam.matrixWorldInverse);
      pan = clamp(tmp.x / 12, -0.8, 0.8);
    }
    switch (name) {
      case 'jump': a.fx('sfxPop', 0.6 * v, 1, pan); a.fx('thump', 0.15 * v, 1.4, pan); break;
      case 'land': a.fx('sfxWheels', 0.75 * v, 1.1 - vol * 0.2, pan); a.fx('land', 0.3 * v, 1, pan); break; // harder landings sound lower
      case 'bonk': a.fx('clank', 0.35 * v, 0.7, pan); a.fx('thump', 0.5 * v, 0.8, pan); break;
      case 'bail': a.fx('scr4', 0.6 * v, 1, pan); a.fx('land', 0.8 * v, 0.8, pan); break;
      case 'trick': a.fx('whoosh', 0.45 * v, 1.2, pan); break;
      case 'grindStart': a.fx('clank', 0.45 * v, 1.4, pan); break;
      case 'grindEnd': a.fx('tick', 0.3 * v, 1, pan); break;
      case 'dunkStart': a.fx('whoosh', 0.6 * v, 0.8, pan); break;
      case 'shotStart': a.fx('tick', 0.25 * v, 1.2, pan); break;
      case 'shoot': a.fx('sfxFlick', 0.6 * v, 1, pan); a.fx('whoosh', 0.2 * v, 1.5, pan); break;
      case 'pass': a.fx('sfxFlick', 0.4 * v, 0.8, pan); a.fx('whoosh', 0.35 * v, 1.8, pan); break;
      case 'swipe': a.fx('whoosh', 0.25 * v, 2.2, pan); break;
      case 'steal': a.fx('scr1', 0.6 * v, 1, pan); break;
      case 'dunk': a.fx('clank', 0.8 * v, 0.6, pan); a.fx('thump', 1 * v, 0.6, pan); a.fx('sfxRattle', 0.55 * v, 1, pan); a.duck(0.4, 0.45); break;
      case 'swish': a.fx('swish', 0.9 * v, 1, pan); a.duck(0.15, 0.25); break;
      case 'rim': a.fx('clank', 0.6 * v, 1, pan); break;
      case 'board': a.fx('thump', 0.6 * v, 1.6, pan); break;
      case 'bounce': a.fx('bounce', 0.6 * v, 1, pan); break;
      case 'dribble': a.fx('bounce', 0.3 * v, 1.1, pan); break;
      case 'buzzer': a.fx('orch', 0.6, 0.5); break;
      case 'check': a.fx('thump', 1 * v, 0.7, pan); a.fx('scatBam', 0.5 * v, 1, pan); break;
      case 'block': a.fx('sfxSwat', 0.9 * v, 1, pan); a.fx('scr2', 0.35 * v, 1, pan); if (vol >= 1) a.duck(0.3, 0.3); break;
      case 'catch': a.fx('sfxCatch', 0.6 * v, 1, pan); break;
      case 'boost': a.fx('sfxJet', 0.45 * v, 1, pan); break;
      case 'skid': a.fx('sfxSqueak', 0.35 * v, 1, pan); break;
      case 'stance': a.fx('sfxSqueak', 0.25 * v, 1.25, pan); break;
      case 'stroke': a.fx('sfxStroke', 0.22 * v, 1, pan); break;
    }
  }

  sparks(pos: THREE.Vector3, dir: THREE.Vector3, n: number) {
    for (let i = 0; i < n; i++) this.particles.emit(pos, dir.clone().multiplyScalar(3), 3, SPARK[i % 3], 0.35, 14);
  }

  // ---------------------------------------------------------------------------

  private hooks: InteractHooks = {
    canAct: () => this.state === 'play' && !this.paused,
    boost: (s, at) => {
      s.speedBurst(21);
      this.particles.burst(at, 12, [new THREE.Color(0x1ee3ff), new THREE.Color(0xffd400)], 5, 0.5, 4);
      this.sfx('trick', at);
      if (s.isHuman) { s.addTrick(this, 'BOOST RING', 40); this.camera.shake(0.05, 0.15); }
    },
    launch: (s, at, pad) => {
      // taiko drums: strike on the beat for a much bigger launch
      const beatPh = beatClock.beats - Math.floor(beatClock.beats);
      const onBeat = pad?.style === 'drum' && (beatPh < 0.2 || beatPh > 0.85);
      const vy = onBeat ? 16 : 12.8;
      if (!s.launch(this, vy, 6.5)) return;
      if (s.isHuman) this.emit({ t: 'launch' });
      // pads by a hoop are tuned: if you're heading at the rim, the arc peaks right in front of it
      const hoop = at.x > 0 ? this.arena.hoops[1] : this.arena.hoops[0];
      tmp.set(hoop.rim.x + hoop.toCourt * 0.9 - s.pos.x, 0, hoop.rim.z - s.pos.z);
      const d = tmp.length();
      const hs = Math.hypot(s.vel.x, s.vel.z);
      if (d > 0.5 && d < 13 && hs > 0.5 && (s.vel.x * tmp.x + s.vel.z * tmp.z) / (hs * d) > 0.35) {
        const tApex = vy / PHYS.gravity;
        const sp = Math.min(d / tApex, 14);
        s.vel.x = (tmp.x / d) * sp; s.vel.z = (tmp.z / d) * sp;
        s.facing = Math.atan2(s.vel.x, s.vel.z);
      }
      const cols = pad?.style === 'drum' ? [new THREE.Color(0xffd27a), new THREE.Color(0xff3d3d)] : [new THREE.Color(0xff2e88), new THREE.Color(0xffffff)];
      this.particles.burst(at, onBeat ? 40 : 18, cols, onBeat ? 9 : 6, 0.6, 6);
      if (pad?.style === 'drum') { this.o.audio?.fx('tomL', onBeat ? 1 : 0.7, onBeat ? 0.8 : 1); this.o.audio?.fx('kick', 0.6, 0.7); }
      else this.o.audio?.fx('thump', 0.7, 1.8);
      this.o.audio?.fx('whoosh', 0.6, 1.3);
      if (onBeat) {
        s.addTrick(this, 'ON BEAT!', 220);
        if (s.isHuman) { this.o.hud.call('ON BEAT!', 1); this.o.overlay.doFlash('#ffd27a', 0.2); }
      }
      if (s.isHuman) this.camera.shake(onBeat ? 0.2 : 0.12, 0.2);
    },
    gust: (dir) => {
      this.o.hud.call(dir.z > 0 ? 'WIND GUST ↓' : 'WIND GUST ↑');
      this.o.audio?.fx('whoosh', 0.8, 0.5);
    },
    geyser: (s, at, g) => {
      const wind = g?.look === 'wind';
      if (!s.launch(this, g?.lift ?? 15.5, 0)) return;
      s.vel.x *= 0.6; s.vel.z *= 0.6;
      s.addTrick(this, wind ? 'UPDRAFT' : 'GEYSER', 120);
      this.particles.burst(at, 30, wind ? [new THREE.Color(0xffffff), new THREE.Color(0xc8f0ff)] : [new THREE.Color(0x9ff4ff), new THREE.Color(0xffffff)], 7, 0.8, 9);
      this.o.audio?.fx('whoosh', 0.8, 0.7);
      if (s.isHuman) this.camera.shake(0.18, 0.25);
    },
    power: (s, type, at) => this.applyPower(s, type, at),
    droneHit: (s, dir) => {
      if (this.ball.owner === s) this.fumble(s, dir);
      s.knock(this, dir, 7);
      s.model.animator.trigger('bail');
      this.sfx('check', s.pos);
      if (s.isHuman) { this.o.hud.call('ZAPPED!', 1); this.camera.shake(0.2, 0.25); }
    },
  };

  private applyPower(s: Skater, type: PowerType, at: THREE.Vector3) {
    const col = new THREE.Color(POWER_COLORS[type]);
    this.particles.burst(at, 30, [col, new THREE.Color(0xffffff)], 6, 0.9, 4);
    this.o.audio?.fx('ding', 0.6, 1.4);
    switch (type) {
      case 'TURBO': s.turboT = 7; break;
      case 'QUAKE': {
        this.camera.shake(0.35, 0.4);
        this.o.audio?.fx('orch', 0.6, 0.6);
        this.o.overlay.doFlash('#ff8a1a', 0.3);
        this.waves.fire(tmp2.set(s.pos.x, this.world.groundAt(s.pos.x, s.pos.z), s.pos.z), 0xff8a1a, 6.5, 0.5);
        for (const o of this.skaters) {
          if (o.team === s.team || hDist(o.pos, s.pos) > 6.5 || o.state === 'dunk') continue;
          tmp.set(o.pos.x - s.pos.x, 0.35, o.pos.z - s.pos.z).normalize();
          if (this.ball.owner === o) this.fumble(o, tmp);
          o.knock(this, tmp, 8);
          o.model.animator.trigger('bail');
        }
        this.particles.burst(s.pos, 50, [col, new THREE.Color(0xffd400)], 10, 0.7, 2);
        break;
      }
    }
    if (s.isHuman) {
      this.o.hud.call(`${type}!`, 1);
      this.o.hud.power(type, POWER_COLORS[type]);
      this.powerFlashT = this.time;
    }
    this.arena.jumbo?.flash(`${s.name} ${type}!`);
  }

  markOf(s: Skater): Skater | null { return this.marks.get(s) ?? null; }

  private assignMarks() {
    this.marks.clear();
    for (const team of [0, 1]) {
      const defenders = this.skaters.filter((s) => s.team === team && !s.isHuman);
      let attackers = this.skaters.filter((s) => s.team !== team);
      // the human covers whoever is nearest to them
      const human = this.skaters.find((s) => s.team === team && s.isHuman);
      if (human && attackers.length > defenders.length) {
        const nearest = attackers.reduce((a, b) => (hDist(a.pos, human.pos) < hDist(b.pos, human.pos) ? a : b));
        attackers = attackers.filter((a) => a !== nearest);
      }
      // greedy by slot so assignments are stable
      const free = attackers.slice();
      for (const d of defenders) {
        if (!free.length) break;
        let best = 0, bd = 1e9;
        free.forEach((a, i) => { const dd = hDist(a.pos, d.pos) + (a.slot === d.slot ? -4 : 0); if (dd < bd) { bd = dd; best = i; } });
        this.marks.set(d, free[best]);
        free.splice(best, 1);
      }
    }
  }

  predictBall(maxT: number): THREE.Vector3 {
    const b = this.ball;
    const p = b.pos.clone();
    const v = b.vel.clone();
    const h = 0.05;
    for (let t = 0; t < maxT; t += h) {
      v.y -= PHYS.ballGravity * h;
      p.addScaledVector(v, h);
      const g = this.world.groundAt(p.x, p.z);
      if (p.y < g + 1.5 && v.y < 0) break;
      if (p.y < g) { p.y = g; break; }
    }
    return p;
  }

  private possessionChange(team: number) {
    if (team !== this.possTeam) {
      this.possTeam = team;
      this.shotClock = MATCH.shotClock;
    }
  }

  // ---------------------------------------------------------------------------
  update(realDt: number) {
    if (this.paused) return;
    // The whole simulation (movement, gravity, the ball, AI, cooldowns, the shot meter) runs on a
    // scaled clock: every trajectory is identical, just slower, so ramps, pads and rails still work.
    // Match flow (countdown, clocks, pauses) stays on real time so matches aren't longer.
    const dt = realDt * this.timeScale;
    if (this.replay.playing) { this.updateReplay(dt); return; }
    // hit-stop: the whole court freezes for a beat on a big defensive play
    if (this.hitStopT > 0) { this.hitStopT -= realDt; this.camera.update(0, this.human, this.world, 0, 0, false); return; }
    this.time += dt;
    this.stateT += realDt;
    const o = this.o;
    const f = o.input.frame;
    this.inboundProtect -= dt;

    // --- state machine
    if (this.state === 'intro') {
      const c = Math.ceil(3.2 - this.stateT);
      if (c !== this.countdown && c >= 0) {
        this.countdown = c;
        if (c > 0) { o.hud.announce(String(c), '#ffffff'); o.audio?.fx('blipLo', 0.5); }
      }
      if (this.stateT >= 3.2) {
        this.state = 'play';
        o.hud.announce('TIP OFF!', '#ffd400');
        o.audio?.fx('blipHi', 0.6);
        o.music?.stinger([{ s: this.calls.start }, { s: 'scr1', ch: 'fx', at: 4 }], 1);
        this.ball.reset(new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(rand(-0.3, 0.3), 10.5, rand(-0.6, 0.6)));
      }
    } else if (this.state === 'scored') {
      if (this.pendingReplay && this.stateT > 1.0) { this.beginReplay(); if (this.replay.playing) return; }
      if (this.stateT > MATCH.scoredPause) this.inbound();
    } else if (this.state === 'end') {
      // results after the victory/defeat banner, on game time so a quit or restart cancels it
      if (!this.endFired && this.stateT > 3.5) { this.endFired = true; this.o.onEnd?.(this.score); }
    } else if (this.state === 'play' && o.mode === 'match') {
      if (this.clock > 0) {
        this.clock -= realDt;
        if (this.clock <= 0) { this.clock = 0; this.sfx('buzzer'); }
      }
      if (this.ball.owner && this.possTeam >= 0) {
        this.shotClock -= realDt;
        if (this.shotClock <= 0 && !this.shotLive) this.shotClockViolation();
      }
      if (this.clock <= 0 && !this.shotLive && !this.overtime) this.endRegulation();
    }

    // --- human intent
    const h = this.human;
    if (this.autopilot && !this.brains.has(h)) this.brains.set(h, new AIBrain(h, 0.8));
    if (!this.autopilot && this.brains.has(h)) this.brains.delete(h);
    const it = h.intent;
    // steering follows the view, but a view change mid-move keeps the old directions until the stick
    // is let go, so the skater doesn't swerve when the camera swaps
    const cam = this.camera;
    cam.broadcast = o.camera === 'broadcast';
    cam.useChase = f.down.track && !this.autopilot && this.state !== 'intro';
    const bcView = cam.broadcast && !cam.useChase;
    if (bcView !== this.steerBc && Math.hypot(f.moveX, f.moveY) < 0.25) this.steerBc = bcView;
    if (!cam.broadcast) this.steerBc = false;
    const b = this.steerBasis();
    it.moveX = b.fx * f.moveY + b.rx * f.moveX;
    it.moveZ = b.fz * f.moveY + b.rz * f.moveX;
    it.jump = f.down.jump; it.jumpPressed = f.pressed.jump;
    it.shoot = f.down.shoot; it.shootPressed = f.pressed.shoot; it.shootReleased = f.released.shoot;
    // one button, read by possession: pass with the ball, call for it when a teammate has it, steal otherwise
    const own = this.ball.owner, ours = !!own && own.team === h.team;
    it.passPressed = f.pressed.pass && ours;
    it.stealPressed = f.pressed.pass && !ours;
    it.boost = f.down.boost;
    it.trickPressed = f.pressed.trick;
    it.passTarget = null;
    if (this.autopilot) it.jump = false;
    for (const s of this.skaters) s.guard = null;
    // a teammate is flying at the rim while you hold the ball: tell the player to throw the lob
    if (this.ball.owner === h && !h.shooting && this.time - this.lobCueT > 2.5) {
      const rim = this.attackHoop(h.team).rim;
      if (this.skaters.some((m) => m.team === h.team && m !== h && (m.state === 'air' || m.state === 'wall') && hDist(m.pos, rim) < 9 && m.pos.y > 0.6)) {
        this.lobCueT = this.time;
        o.hud.call('LOB IT! PASS!', 1);
      }
    }
    this.camera.target = null;
    if (f.down.track && !this.autopilot && this.state !== 'intro') this.trackBall(h, f);

    // --- AI
    this.markT -= dt;
    if (this.markT <= 0) { this.markT = 0.5; this.assignMarks(); }
    for (const [s, brain] of this.brains) brain.update(dt, this);

    // --- skaters
    for (const s of this.skaters) s.update(dt, this);
    this.collideSkaters();
    this.arena.inter.update(dt, this.time, this.skaters, this.hooks);
    const wind = this.arena.inter.wind;
    if (wind?.active && this.ball.free) { wind.force(tmp2); this.ball.vel.addScaledVector(tmp2, dt * 0.55); }
    for (const gy of this.arena.inter.geysers) {
      const b = this.ball;
      if (gy.look === 'wind') continue;
      if (gy.active && b.free && Math.hypot(b.pos.x - gy.pos.x, b.pos.z - gy.pos.z) < gy.r && b.pos.y < 2.5 && b.vel.y < 6) b.vel.y = 13 + Math.random() * 3;
    }

    // --- ball
    const ball = this.ball;
    const wasShot = ball.shot;
    ball.update(dt, this.world, this.arena.hoops, {
      onScore: (hoop, shot) => this.onScore(hoop, shot),
      onRim: (st) => { this.sfx('rim', ball.pos, st); if (this.possTeam >= 0) { this.possTeam = -1; } },
      onBoard: (st) => this.sfx('board', ball.pos, st),
      onBounce: (st) => this.sfx('bounce', ball.pos, st),
    });
    if (ball.dribbleTick) { ball.dribbleTick = false; if (ball.owner) this.sfx('dribble', ball.pos, 0.7); }
    if (wasShot && !ball.shot) ball.funkGlow = 0;
    this.checkBlocks();
    this.checkPickup();
    const has = ball.owner === h;
    if (this.hadBall && !has && !ball.shot && !ball.pass) this.emit({ t: 'lost' });
    this.hadBall = has;
    if (this.state === 'play') this.challenge?.update(this, realDt);
    // dead ball: loose for too long (stuck on a deck, etc.) -> turnover to the other team
    if (o.mode === 'match' && this.state === 'play' && ball.free) {
      this.looseT += dt;
      if (this.looseT > 7) {
        this.looseT = 0;
        o.hud.announce('DEAD BALL', '#ffffff', 'turnover');
        this.nextInbound = ball.lastTeam >= 0 ? 1 - ball.lastTeam : (Math.random() < 0.5 ? 0 : 1);
        this.inbound();
      }
    } else this.looseT = 0;

    // --- camera
    const blockCam = this.state === 'intro';
    this.camera.ballPos = this.ball.pos;
    this.camera.update(dt, h, this.world, blockCam ? 0 : f.camX, blockCam ? 0 : f.camY, f.pressed.camReset);
    this.camera.fovKick = h.boosting ? 1 : h.state === 'grind' ? 0.4 : 0;
    o.overlay.speed = h.boosting ? clamp((hLen(h.vel) - 11) / 10, 0, 0.7) : h.state === 'grind' ? 0.15 : 0;

    // --- arena + fx
    this.arena.update(dt, this.time);
    this.particles.update(dt);
    this.puffs.update(dt);
    this.waves.update(dt);

    // --- audio loops (a solo challenge can end, and pause the game, part-way through this update)
    if (o.audio && !this.paused) {
      const hs = hLen(h.vel);
      o.audio.loop('roll', h.grounded && h.state !== 'grind' ? clamp(hs / 14, 0, 1) * 0.35 : 0, 0.7 + hs / 20, 500 + hs * 120);
      o.audio.loop('grind', h.state === 'grind' ? 0.3 : 0, 0.8 + h.railSpeed / 30, 9000);
    }
  }

  /** visual sync, once per rendered frame */
  sync(dt: number) {
    const cam = this.camera.cam;
    if (this.replay.playing || this.replay.scrubbing) {
      this.o.hud.setScore(this.score[0], this.score[1]);
      if (this.replay.scrubbing) this.syncScrubbed();
      return;
    }
    // keep the player visible: scenery between the camera and the player's chest dissolves
    cam.updateMatrixWorld();
    SEE_THROUGH.uSeeP.value.set(this.human.pos.x, this.human.pos.y + 1.0, this.human.pos.z).applyMatrix4(cam.matrixWorldInverse);
    SEE_THROUGH.uSeeR.value = 1.35 + this.camera.broadcastWeight * 1.4;
    for (const s of this.skaters) {
      s.syncVisual(dt, this);
      // neon skate trail: strong when boosting / grinding, faint at speed
      const tr = this.trails.get(s)!;
      const hs = hLen(s.vel);
      const want = !this.trailsEnabled ? 0 : s.boosting ? 1 : s.state === 'grind' ? 0.8 : s.airborne ? 0.5 : clamp((hs - 9) / 6, 0, 0.45);
      tr.intensity += (want - tr.intensity) * Math.min(1, dt * 6);
      tr.mesh.visible = tr.intensity > 0.01;
      s.model.footL.getWorldPosition(tmp);
      s.model.footR.getWorldPosition(tmp2);
      tmp.add(tmp2).multiplyScalar(0.5);
      tmp.y -= 0.15;
      tmp2.set(Math.cos(s.facing), 0, -Math.sin(s.facing));
      tr.update(tmp, tmp2);
    }
    // the carrier was just posed: put the ball in the hand where it is now, not where it was
    this.ball.snapToOwner(this.world);
    const h = this.human;
    // the arrow grows with camera distance so it reads from the broadcast view too
    const camD = cam.position.distanceTo(h.pos);
    const as = clamp(camD / 7, 1, 2.8);
    this.humanArrow.scale.setScalar(as);
    this.humanArrow.position.set(h.pos.x, h.model.root.position.y + 2.45 + 0.2 * as + Math.sin(this.time * 5) * 0.06 * as, h.pos.z);
    this.humanArrow.rotation.y += dt * 3;
    const hg = h.grounded ? h.model.root.position.y : this.world.groundAt(h.pos.x, h.pos.z);
    this.humanRing.position.set(h.pos.x, hg + 0.05, h.pos.z);
    this.humanRing.rotation.y = h.facing - Math.PI / 2; // the notch (geometry +x) points along facing
    this.humanRing.scale.setScalar(clamp(camD / 10, 1, 1.6));
    // loose ball: floor target plus a drop line, so you can read where it is and where it'll come down
    const bl = this.ball;
    const loose = !bl.owner && this.markersOn && this.state !== 'intro';
    this.ballMark.visible = loose;
    if (loose) {
      const gy = this.world.groundAt(bl.pos.x, bl.pos.z);
      const ht = Math.max(0, bl.pos.y - gy);
      this.ballMark.position.set(bl.pos.x, gy + 0.06, bl.pos.z);
      const ring = this.ballMark.children[0], line = this.ballMark.children[1];
      ring.scale.setScalar(1 + Math.min(1.5, ht * 0.2) + Math.sin(this.time * 10) * 0.08);
      line.visible = ht > 0.6;
      line.scale.set(1, Math.max(0.01, ht - 0.2), 1);
    }
    // off-screen ball: an arrow on the screen edge pointing to it
    if (bl.owner !== h && this.markersOn && this.state === 'play') {
      tmp.copy(bl.pos).applyMatrix4(cam.matrixWorldInverse);
      const behind = tmp.z > 0;
      tmp.copy(bl.pos).project(cam);
      let x = tmp.x, y = tmp.y;
      if (behind) { x = -x; y = -y; }
      const off = behind || Math.abs(x) > 0.92 || y > 0.7 || y < -0.88;
      if (off) {
        // keep clear of the scoreboard at the top
        const m = Math.max(Math.abs(x) / 0.9, y > 0 ? y / 0.62 : -y / 0.82, 1e-3);
        if (behind && m < 1) { x /= m; y /= m; } // behind the camera: always pin to the edge
        else { x /= Math.max(1, m); y /= Math.max(1, m); }
        const owner = bl.owner;
        this.o.hud.ballPointer((x * 0.5 + 0.5) * innerWidth, (-y * 0.5 + 0.5) * innerHeight, Math.atan2(-y, x),
          owner ? (owner.team === 0 ? COLORS.teamA.css : COLORS.teamB.css) : '#ffd400');
      } else this.o.hud.ballPointer(0, 0, 0, null);
    } else this.o.hud.ballPointer(0, 0, 0, null);
    for (const m of this.mateMarkers) {
      const s = m.userData.s as Skater;
      m.position.set(s.pos.x, s.pos.y + 2.45, s.pos.z);
    }
    const ow = this.ball.owner;
    this.carrierRing.visible = !!ow && this.markersOn;
    if (ow) {
      const g = this.world.groundAt(ow.pos.x, ow.pos.z);
      this.carrierRing.position.set(ow.pos.x, g + 0.04, ow.pos.z);
      // pulse while the player is guarding this carrier
      this.carrierRing.scale.setScalar(this.human.guard === ow ? 1.15 + Math.sin(this.time * 9) * 0.12 : 1);
      (this.carrierRing.material as THREE.MeshBasicMaterial).color.setHex(ow.team === 0 ? COLORS.teamA.main : COLORS.teamB.main);
    }
    // HUD
    const hud = this.o.hud;
    hud.setScore(this.score[0], this.score[1]);
    if (this.arena.jumbo) {
      const cs = Math.max(0, Math.ceil(this.clock));
      this.arena.jumbo.set(this.score[0], this.score[1], this.overtime ? 'OT' : `${Math.floor(cs / 60)}:${String(cs % 60).padStart(2, '0')}`);
    }
    hud.setClock(this.clock, this.overtime);
    hud.setShotClock(this.o.mode === 'match' && this.possTeam >= 0 && this.ball.owner ? this.shotClock : null);
    hud.setPossession(this.ball.owner ? this.ball.owner.team : -1);
    hud.setMeters(h.boost, h.funk);
    hud.setBank(this.ball.owner === h ? h.bankNow() : -1, bankBonus);
    if (h.turboT > 0) hud.power('TURBO', POWER_COLORS.TURBO, h.turboT / 7);
    else if (!this.powerFlashT || this.time - this.powerFlashT > 1.2) hud.power(null);
    if (h.shooting) {
      h.model.root.updateMatrixWorld();
      tmp.copy(h.pos).setY(h.pos.y + 1.4).project(this.camera.cam);
      hud.shotMeter((tmp.x * 0.5 + 0.5) * innerWidth, (-tmp.y * 0.5 + 0.5) * innerHeight, h.shootT / SHOT_METER, h.perfectWin);
    } else hud.shotMeter(0, 0, null);
    this.replay.record(this.time);
  }

  /** Photo mode on a recorded moment: the dissolve and the player's markers follow the posed models,
   *  not where everyone is now. */
  private syncScrubbed() {
    const cam = this.camera.cam;
    const subject = (this.replay.playing && this.pendingReplay ? this.pendingReplay.scorer : this.human).model.root;
    cam.updateMatrixWorld();
    SEE_THROUGH.uSeeP.value.copy(subject.position).setY(subject.position.y + 1).applyMatrix4(cam.matrixWorldInverse);
    if (this.replay.playing || !this.markersOn) return;
    const p = this.human.model.root.position;
    this.humanArrow.position.set(p.x, p.y + 2.45 + 0.2 * this.humanArrow.scale.x, p.z);
    this.humanRing.position.set(p.x, this.world.groundAt(p.x, p.z) + 0.05, p.z);
    for (const m of this.mateMarkers) { const q = (m.userData.s as Skater).model.root.position; m.position.set(q.x, q.y + 2.45, q.z); }
  }

  // ---------------------------------------------------------------------------
  private collideSkaters() {
    const ss = this.skaters;
    const minD = PHYS.skaterRadius * 2;
    for (let i = 0; i < ss.length; i++) {
      for (let j = i + 1; j < ss.length; j++) {
        const a = ss[i], c = ss[j];
        if (a.state === 'dunk' || c.state === 'dunk' || a.state === 'grind' || c.state === 'grind' || a.state === 'wall' || c.state === 'wall') continue;
        if (Math.abs(a.pos.y - c.pos.y) > 1.5) continue;
        const dx = c.pos.x - a.pos.x, dz = c.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        if (d >= minD || d < 1e-4) continue;
        const nx = dx / d, nz = dz / d;
        const push = (minD - d) / 2;
        a.pos.x -= nx * push; a.pos.z -= nz * push;
        c.pos.x += nx * push; c.pos.z += nz * push;
        const rv = (c.vel.x - a.vel.x) * nx + (c.vel.z - a.vel.z) * nz;
        if (rv < 0) {
          const imp = -rv * 0.6;
          a.vel.x -= nx * imp; a.vel.z -= nz * imp;
          c.vel.x += nx * imp; c.vel.z += nz * imp;
        }
        // body check
        if (a.team !== c.team && this.state === 'play' && this.inboundProtect <= 0) {
          for (const [hit, vic, sgn] of [[a, c, 1], [c, a, -1]] as const) {
            if (!hit.boosting || this.ball.owner !== vic) continue;
            const closing = Math.max(0, -rv);
            if (closing < 7 && hLen(hit.vel) < 13) continue;
            // the hill-town crew are heavy on their wheels: only a full-speed hit knocks them loose
            if (vic.perk === 'railrush' && closing < 10 && hLen(hit.vel) < 15) continue;
            tmp.set(nx * sgn, 0.3, nz * sgn).normalize();
            this.fumble(vic, tmp);
            vic.knock(this, tmp, 6);
            hit.boost = Math.max(0, hit.boost - 0.25);
            this.style(hit, 'BODY CHECK!', 120);
            this.sfx('check', vic.pos);
            this.impact(hit, vic, vic.pos, 0.7);
            if (hit.isHuman || vic.isHuman) this.o.hud.call(hit.isHuman ? 'BODY CHECK!' : `CHECKED BY ${hit.name}!`, 1);
          }
        }
      }
    }
  }

  private checkBlocks() {
    const b = this.ball;
    const shot = b.shot;
    // a block leap also deflects passes thrown through it
    if (b.pass && !b.owner) {
      for (const s of this.skaters) {
        if (!s.blocking || s.team === b.pass.from.team) continue;
        tmp.set(s.pos.x, s.pos.y + 2.2, s.pos.z);
        if (tmp.distanceTo(b.pos) < 1.0 || hDist(s.pos, b.pos) < 0.7 && b.pos.y < s.pos.y + 2.6 && b.pos.y > s.pos.y + 0.8) {
          b.vel.set(rand(-3, 3), 2.5, rand(-3, 3));
          b.pass = null;
          s.blockHit = true;
          this.style(s, 'DEFLECTED!', 120);
          this.sfx('block', b.pos, 0.7);
          if (s.isHuman) this.o.hud.call('DEFLECTED!', 1);
          return;
        }
      }
    }
    if (!shot || !shot.blockable || shot.t > 0.5 || shot.dunk) return;
    for (const s of this.skaters) {
      if (s.team === shot.team || !s.airborne) continue;
      tmp.set(s.pos.x, s.pos.y + (s.blocking ? 2.5 : 2.3), s.pos.z);
      if (tmp.distanceTo(b.pos) < (s.blocking ? 1.2 : 0.85) && Math.random() < (s.blocking ? 0.75 : 0.5) + 0.3 * s.def.stats.defense) {
        s.blockHit = true;
        b.vel.set(rand(-4, 4), -2, rand(-4, 4)).addScaledVector(tmp2.set(Math.sin(s.facing), 0, Math.cos(s.facing)), 5);
        b.shot = null;
        b.funkGlow = 0;
        this.style(s, 'REJECTED!', 200);
        this.sfx('block', b.pos);
        this.impact(s, shot.shooter, b.pos, 1);
        if (s.isHuman || shot.shooter.isHuman) this.defPlay(s, 'REJECTED!', `${s.name} blocks ${shot.shooter.name}`);
        return;
      }
    }
  }

  private checkPickup() {
    const b = this.ball;
    if (!b.free || this.state === 'scored' || this.state === 'intro') return;
    const shot = b.shot;
    // a rising shot can't be caught (no goaltending, no catching your own jumper)
    if (shot && (b.vel.y > 0 || b.pos.y > HOOP.rimHeight + 0.3) && shot.t < 1.6) return;
    let best: Skater | null = null, bd = 1e9;
    for (const s of this.skaters) {
      if (s.state === 'stun' || s.state === 'dunk' || b.noPickup.has(s)) continue;
      const reachY = s.pos.y + (s.airborne ? 1.5 : 1.05);
      tmp.set(s.pos.x, reachY, s.pos.z);
      const vert = b.pos.y - reachY;
      const hd = hDist(s.pos, b.pos);
      let r: number = BALL.pickupRadius;
      if (b.pass) r = b.pass.to === s ? BALL.catchRadius * (b.pass.oop ? 1.35 : 1) : s.team !== b.pass.from.team ? 0.8 : 0.9;
      if (hd < r && vert < 1.3 && vert > -1.5) {
        const d = hd + Math.abs(vert) * 0.5;
        if (d < bd) { bd = d; best = s; }
      }
    }
    if (best) {
      const intercepted = b.pass && b.pass.from.team !== best.team;
      if (b.pass || b.vel.lengthSq() > 30) { best.model.animator.trigger('catch'); this.sfx('catch', best.pos); }
      const wasLoose = !b.pass && !b.shot;
      const oopFrom = b.pass && b.pass.from.team === best.team && best !== b.pass.from ? b.pass.from : null;
      b.give(best);
      this.possessionChange(best.team);
      // caught in the air by the rim: finish the alley-oop
      if (oopFrom && (best.state === 'air' || best.state === 'wall') && best.canDunk(this, true) && this.state === 'play') {
        best.startDunk(this, 'ALLEY-OOP');
        this.style(oopFrom, 'OOP ASSIST', 250);
        this.o.music?.stinger([{ s: this.calls.oop }], 1);
        if (best.isHuman || oopFrom.isHuman) this.o.hud.call('ALLEY-OOP!', 1);
      }
      if (intercepted) {
        this.style(best, 'INTERCEPT!', 140);
        if (best.isHuman) this.o.hud.call('INTERCEPTED!', 1);
      } else if (wasLoose && best.isHuman) this.o.audio?.fx('blipHi', 0.25);
      if (!best.isHuman && best.team === 0 && this.callRequest && this.time - this.callTime < 1.2) {
        /* AI will pass on next think */
      }
    }
  }

  private onScore(hoop: Hoop, shot: ShotInfo | null) {
    const o = this.o;
    // a dead ball dropping through (after the final buzzer, or while a basket is being celebrated) doesn't count
    if (o.mode === 'match' && this.state !== 'play') { hoop.swish(); return; }
    const scorerTeam = hoop.index === 1 ? 0 : 1;
    let pts = 2;
    let label = '2 POINTS';
    let sub = '';
    if (shot && shot.hoop === hoop) {
      pts = shot.points;
      const base = pts - (shot.style?.bonus ?? 0) - (shot.funk ? 1 : 0);
      if (shot.dunk) { label = shot.shooter.dunkName === 'ALLEY-OOP' ? 'ALLEY-OOP!' : shot.shooter.dunkName; sub = `${shot.shooter.name} • ${pts} PTS${shot.funk ? ' • FUNK' : ''}`; }
      else if (shot.funk) { label = 'FUNK SHOT!'; sub = `${shot.shooter.name} • ${pts} PTS`; }
      else if (base >= 3) { label = '3 POINTER!'; sub = `${shot.shooter.name} • ${pts} PTS`; }
      else { label = shot.quality >= 0.99 ? 'SWISH!' : 'BUCKET!'; sub = `${shot.shooter.name} • ${pts} PTS`; }
      // style bank: the payout gets top billing
      if (shot.style) { label = `${shot.style.n}-TRICK ${shot.dunk ? 'DUNK' : base >= 3 ? 'THREE' : 'BUCKET'}!`; sub += ` • STYLE +${shot.style.bonus}`; }
      if (shot.shooter) shot.shooter.addTrick(this, base >= 3 && !shot.dunk ? 'FROM DOWNTOWN' : 'SCORE', pts * 80);
    }
    hoop.swish();
    if (shot && shot.hoop === hoop && shot.shooter.isHuman) this.emit({ t: 'score', shot });
    this.arena.onScore?.(scorerTeam, hoop.rim);
    if (shot && !shot.dunk) {
      shot.shooter.model.animator.trigger('celebrate');
      for (const m of this.skaters) if (m.team === shot.team && m !== shot.shooter && Math.random() < 0.5) m.model.animator.trigger('celebrate');
    }
    this.hype = Math.max(this.hype, 0.6);
    this.sfx('swish', hoop.rim);
    this.particles.burst(hoop.rim, 70, CONFETTI, 7, 1.8, 5);
    if (o.mode === 'freeskate') {
      o.hud.announce(label, '#1ee3ff', sub);
      o.music?.stinger([{ s: pick(this.calls.score) }]);
      return;
    }
    this.score[scorerTeam] += pts;
    const col = scorerTeam === 0 ? COLORS.teamA.css : COLORS.teamB.css;
    o.hud.announce(label, col, sub);
    o.overlay.doFlash(col, 0.25);
    if (scorerTeam === 0) {
      const dunk = !!shot?.dunk;
      o.music?.stinger(dunk
        ? [{ s: this.calls.dunk[0] }, { s: 'scr5', ch: 'fx', at: 4 }, { s: this.calls.dunk[1], at: 8 }]
        : [{ s: pick(this.calls.score) }, { s: 'scr1', ch: 'fx', at: 4 }, { s: this.calls.tag, at: 8 }]);
      o.audio?.fx('crowd', 0.35);
    } else o.music?.stinger([{ s: 'scrRec' }, { s: this.calls.oppScore, at: 4, gain: 0.6 }]);
    this.state = 'scored';
    this.stateT = 0;
    const mode = this.o.replays ?? 'highlights';
    // the big ones always get a replay; ordinary dunks and threes only if there wasn't one recently
    const special = !!shot && (shot.funk || this.clock <= 0.05 || shot.shooter.dunkName === 'ALLEY-OOP' && shot.dunk);
    const highlight = !!shot && shot.hoop === hoop && (special || ((shot.dunk || shot.points >= 3) && this.time - this.lastReplayAt > 25));
    if (shot && shot.hoop === hoop && !this.overtime && (mode === 'all' || (mode === 'highlights' && highlight)))
    { this.pendingReplay = { scorer: shot.shooter, hoop, dunk: shot.dunk, scoreT: this.time }; this.lastReplayAt = this.time; }
    this.nextInbound = 1 - scorerTeam;
    this.possTeam = -1;
    if (this.overtime) this.finish();
  }

  private inbound() {
    const team = this.nextInbound;
    const hoop = this.defendHoop(team);
    const cands = this.skaters.filter((s) => s.team === team);
    const s = cands.reduce((a, c) => (hDist(a.pos, hoop.rim) < hDist(c.pos, hoop.rim) ? a : c));
    // place the inbounder under their own basket
    s.state = 'skate'; s.rail = null; s.stun = 0;
    const floor = this.world.groundAt(hoop.rim.x + hoop.toCourt * 5, 0) + PHYS.stepHeight; // court level, never a box top
    s.placeNear(this, hoop.rim.x + hoop.toCourt * 2.5, rand(-1, 1), floor);
    s.vel.set(hoop.toCourt * 3, 0, 0);
    s.facing = hoop.toCourt > 0 ? Math.PI / 2 : -Math.PI / 2;
    // push the scoring team back off the inbounder
    for (const x of this.skaters) {
      if (x.team === team) continue;
      if (hDist(x.pos, s.pos) < 5 && x.state !== 'grind' && x.state !== 'dunk' && x.state !== 'hang' && x.state !== 'wall') x.placeNear(this, x.pos.x + hoop.toCourt * 4, x.pos.z, this.world.groundAt(x.pos.x, x.pos.z) + PHYS.stepHeight);
    }
    this.ball.give(s);
    this.possessionChange(team);
    this.shotClock = MATCH.shotClock;
    this.inboundProtect = MATCH.inboundProtect;
    this.state = 'play';
    this.stateT = 0;
    if (s.isHuman) this.camera.snapBehind(s);
  }

  private shotClockViolation() {
    const o = this.o;
    const owner = this.ball.owner;
    if (!owner) return;
    o.hud.announce('SHOT CLOCK', '#ff4d2e', 'turnover');
    this.sfx('buzzer');
    const other = this.skaters.filter((s) => s.team !== owner.team);
    const s = other.reduce((a, c) => (hDist(a.pos, owner.pos) < hDist(c.pos, owner.pos) ? a : c));
    this.ball.give(s);
    this.possessionChange(s.team);
    this.inboundProtect = MATCH.inboundProtect;
  }

  private endRegulation() {
    if (this.score[0] === this.score[1]) {
      this.overtime = true;
      this.o.hud.announce('OVERTIME', '#ff2ee0', 'next bucket wins');
      this.o.music?.stinger([{ s: 'orch', ch: 'brass' }, { s: this.calls.overtime, at: 4 }]);
    } else this.finish();
  }

  private finish() {
    this.state = 'end';
    this.stateT = 0;
    const won = this.score[0] > this.score[1];
    this.o.hud.announce(won ? 'VICTORY!' : 'DEFEAT', won ? '#ffd400' : '#ff4d2e', `${this.score[0]} — ${this.score[1]}`);
    this.o.music?.stinger(won ? [{ s: this.calls.win[0] }, { s: 'orch', ch: 'brass', at: 4 }, { s: this.calls.win[1], at: 8 }] : [{ s: 'scrRec' }, { s: this.calls.lose, at: 4, rate: 0.85 }]);
  }
}

declare module './skater' {
  interface Skater { userFunkAnnounced?: boolean }
}
