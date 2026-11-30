import * as THREE from 'three';
import { clamp, lerp } from '../core/math';

// ---------------------------------------------------------------------------
// Layered procedural animation.
//
// Every frame we build a target pose from layers (locomotion → state → action
// overlays → look/beat), then drive every joint channel toward it with damped
// springs. Springs give follow-through, overlap and settle for free, and one-shot
// events (land, pass, swipe…) kick the springs with impulses for snap and squash.
// ---------------------------------------------------------------------------

export const JOINTS = ['body', 'torso', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'legL', 'legR', 'shinL', 'shinR', 'footL', 'footR'] as const;
export type Joint = typeof JOINTS[number];

export type AnimEvent = 'jump' | 'land' | 'pass' | 'swipe' | 'catch' | 'release' | 'celebrate' | 'bail' | 'grindOn' | 'dunkSlam' | 'trick' | 'block';

export type GrindStyle = 'frontside' | 'soul' | 'royale';
export type Grab = 'mute' | 'indy' | 'tail' | 'superman';

export interface AnimInput {
  state: 'skate' | 'air' | 'grind' | 'wall' | 'dunk' | 'hang' | 'stun';
  speed: number;
  push: number; // 0..1 how hard the skater is stroking
  boost: boolean;
  brake: boolean;
  lean: number; // -1..1
  velY: number;
  grounded: boolean;
  shootCharge: number; // <0 when not shooting
  hasBall: boolean;
  spinning: boolean;
  vert: boolean;
  /** defensive stance (BALL button near an opposing carrier) */
  guard?: boolean;
  grab: Grab;
  grindStyle: GrindStyle;
  grindSide: number;
  dunkName: string;
  dunkU: number;
  hangT: number;
  lookYaw: number; // head target relative to facing
  spin: number;
  flip: number;
}

const _ka = new THREE.Vector3(), _kb = new THREE.Vector3(), _kc = new THREE.Vector3(), _kd = new THREE.Vector3();

/** Global music clock so idles and celebrations groove on the beat. */
export const beatClock = { beats: 0 };

interface Spring { x: number; v: number; t: number; w: number; z: number; }
const spring = (w: number, z = 0.75): Spring => ({ x: 0, v: 0, t: 0, w, z });
function stepSpring(s: Spring, dt: number) {
  // semi-implicit damped spring; sub-stepped for stability at low frame rates
  const n = dt > 1 / 50 ? Math.ceil(dt / (1 / 60)) : 1;
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    const a = s.w * s.w * (s.t - s.x) - 2 * s.z * s.w * s.v;
    s.v += a * h;
    s.x += s.v * h;
  }
}

// spring stiffness per joint: heavy core is slower, extremities snappier, head lags a touch
const STIFF: Record<Joint, [number, number]> = {
  body: [16, 0.8], torso: [15, 0.72], head: [11, 0.6],
  armL: [19, 0.62], armR: [19, 0.62], foreL: [22, 0.62], foreR: [22, 0.62], handL: [24, 0.7], handR: [24, 0.7],
  legL: [24, 0.78], legR: [24, 0.78], shinL: [26, 0.78], shinR: [26, 0.78], footL: [30, 0.85], footR: [30, 0.85],
};

const smoothstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** 0→1→0 envelope over [0, len] with quick attack */
const bump = (t: number, len: number, attack = 0.25) => (t < 0 || t > len ? 0 : t < len * attack ? smoothstep(0, len * attack, t) : 1 - smoothstep(len * attack, len, t));

export class Animator {
  private rot = {} as Record<Joint, [Spring, Spring, Spring]>;
  private hip = [spring(16, 0.7), spring(18, 0.55), spring(16, 0.7)];
  private squash = spring(14, 0.45);
  private tgt = {} as Record<Joint, [number, number, number]>;
  private hipT = [0, 0, 0];
  private ev = new Map<AnimEvent, number>();
  private evData = new Map<AnimEvent, number>();
  private t = 0;
  private phase = 0; // stride phase
  private stroke = 0; // smoothed stroke amplitude
  dribblePhase = 0;
  ballHand: 'L' | 'R' = 'R';
  private dribbleCount = 0;
  private celebrateKind = 0;
  private idleSeed = Math.random() * 10;
  /** set when the dribbled ball hit the floor this frame */
  dribbleContact = false;

  constructor(private joints: Record<Joint, THREE.Object3D>, private hipH: number) {
    for (const j of JOINTS) {
      const [w, z] = STIFF[j];
      this.rot[j] = [spring(w, z), spring(w, z), spring(w, z)];
      this.tgt[j] = [0, 0, 0];
    }
  }

  trigger(e: AnimEvent, data = 1) {
    this.ev.set(e, 0);
    this.evData.set(e, data);
    switch (e) {
      case 'land': {
        // drop the hips and squash the body, scaled by impact
        const k = clamp(data / 10, 0.15, 1.2);
        this.hip[1].v -= 2.6 * k;
        this.squash.v += 6 * k;
        this.kick('torso', 0, 3.5 * k);
        this.kick('armL', 2, 4 * k); this.kick('armR', 2, -4 * k);
        break;
      }
      case 'jump':
        this.hip[1].v += 1.6;
        this.squash.v -= 5;
        this.kick('armL', 0, -6); this.kick('armR', 0, -6);
        break;
      case 'dunkSlam':
        this.kick('torso', 0, 8);
        this.squash.v += 4;
        break;
      case 'bail':
        this.kick('torso', 0, -8);
        this.kick('body', 2, 6);
        break;
      case 'celebrate':
        this.celebrateKind = Math.floor(Math.random() * 3);
        break;
      case 'trick':
        this.kick('torso', 1, 4);
        break;
      case 'block':
        this.hip[1].v += 1.2;
        this.squash.v -= 4;
        this.kick('armL', 0, -9); this.kick('armR', 0, -9);
        break;
    }
  }

  private kick(j: Joint, axis: number, v: number) { this.rot[j][axis].v += v; }
  private since(e: AnimEvent) { return this.ev.get(e) ?? 99; }
  /** seconds since an event fired (99 if never) */
  sinceEvent(e: AnimEvent) { return this.since(e); }

  private set(j: Joint, x: number, y: number, z: number) { const t = this.tgt[j]; t[0] = x; t[1] = y; t[2] = z; }
  private add(j: Joint, x: number, y: number, z: number) { const t = this.tgt[j]; t[0] += x; t[1] += y; t[2] += z; }
  /** blend joint target toward a pose with weight w */
  private mix(j: Joint, x: number, y: number, z: number, w: number) {
    if (w <= 0) return;
    const t = this.tgt[j];
    t[0] = lerp(t[0], x, w); t[1] = lerp(t[1], y, w); t[2] = lerp(t[2], z, w);
  }

  update(dt: number, a: AnimInput) {
    this.t += dt;
    for (const [k, v] of this.ev) this.ev.set(k, v + dt);
    this.dribbleContact = false;
    for (const j of JOINTS) this.set(j, 0, 0, 0);
    this.hipT[0] = 0; this.hipT[1] = 0; this.hipT[2] = 0;

    const speedK = clamp(a.speed / 11, 0, 1.4);
    const beat = beatClock.beats;
    const beatPh = beat - Math.floor(beat);

    // ---------------- lower body / locomotion
    if (a.state === 'skate') this.locomotion(dt, a, speedK, beat, beatPh);
    else if (a.state === 'air') this.air(a);
    else if (a.state === 'grind') this.grind(a);
    else if (a.state === 'wall') this.wallRide(a);
    else if (a.state === 'dunk' || a.state === 'hang') this.dunk(a);
    else this.stun();

    // ---------------- upper body actions
    this.actions(dt, a, speedK);

    // ---------------- head: look at the play, nod to the beat when cruising
    const torsoX = this.tgt.torso[0];
    this.add('head', -torsoX * 0.75, clamp(a.lookYaw, -1.1, 1.1) * 0.75, 0);
    this.add('torso', 0, clamp(a.lookYaw, -1, 1) * 0.15, 0);
    if (a.state === 'skate' && a.speed < 6) this.add('head', Math.pow(Math.sin(beatPh * Math.PI), 4) * 0.16, 0, 0);

    // feet: keep soles parallel to the floor in skate, follow the leg otherwise
    for (const [leg, shin, foot] of [['legL', 'shinL', 'footL'], ['legR', 'shinR', 'footR']] as const) {
      const lx = this.tgt[leg][0] + this.tgt[shin][0];
      if (a.state === 'skate' || a.state === 'grind' || a.state === 'wall') this.add(foot, -lx, 0, -this.tgt[leg][2] * 0.85);
      else this.add(foot, -lx * 0.5 + 0.25, 0, -this.tgt[leg][2] * 0.5);
    }

    // ---------------- springs → joints
    for (const j of JOINTS) {
      const s = this.rot[j], t = this.tgt[j];
      for (let i = 0; i < 3; i++) { s[i].t = t[i]; stepSpring(s[i], dt); }
      const o = this.joints[j];
      if (j === 'body') o.rotation.set(s[0].x + a.flip, s[1].x + a.spin, s[2].x);
      else o.rotation.set(s[0].x, s[1].x, s[2].x);
    }
    for (let i = 0; i < 3; i++) { this.hip[i].t = this.hipT[i]; stepSpring(this.hip[i], dt); }
    const body = this.joints.body;
    body.position.set(this.hip[0].x, this.hipH + this.hip[1].x, this.hip[2].x);
    this.squash.t = 0;
    stepSpring(this.squash, dt);
    const sq = clamp(this.squash.x, -0.35, 0.35) * 0.35;
    body.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6);
  }

  // -------------------------------------------------------------------------
  private locomotion(dt: number, a: AnimInput, speedK: number, beat: number, beatPh: number) {
    if (a.guard) {
      // defensive stance: hips low, feet wide, chest up, arms out and active, a little shuffle
      const sh = Math.sin(this.t * 9) * clamp(a.speed / 4, 0, 1);
      this.hipT[1] = -0.4 + Math.abs(sh) * 0.03;
      this.hipT[0] = sh * 0.04;
      this.set('legL', -0.7, 0.2, 0.5 + sh * 0.08); this.set('legR', -0.7, -0.2, -0.5 + sh * 0.08);
      this.set('shinL', 1.3, 0, 0); this.set('shinR', 1.3, 0, 0);
      this.set('torso', 0.38, 0, -sh * 0.05);
      const wave = Math.sin(this.t * 3.1 + this.idleSeed) * 0.25;
      this.set('armL', -0.9 + wave, 0, 1.15); this.set('armR', -0.9 - wave, 0, -1.15);
      this.set('foreL', -0.45, 0, 0); this.set('foreR', -0.45, 0, 0);
      this.set('handL', -0.3, 0, 0); this.set('handR', -0.3, 0, 0);
      this.add('head', -0.2, 0, 0);
      return;
    }
    const stroking = a.push * clamp(a.speed / 3, 0, 1);
    this.stroke += (stroking - this.stroke) * Math.min(1, dt * 5);
    const A = this.stroke * (a.boost ? 1.15 : 1);
    const freq = 0.62 + a.speed * 0.045 + (a.boost ? 0.25 : 0);
    this.phase += dt * freq * Math.PI * 2 * Math.max(0.35, this.stroke);
    const s = Math.sin(this.phase);
    // shaped push curves: fast extension, slower recovery
    const pL = Math.pow(Math.max(0, s), 1.4), pR = Math.pow(Math.max(0, -s), 1.4);
    const crouch = 0.2 + speedK * 0.22 + (a.boost ? 0.3 : 0);
    const bend = 0.5 + crouch * 1.1;

    if (a.speed < 0.9 && !a.hasBall) {
      // ---- idle: groove to the beat with a weight shift every two beats
      const b = Math.pow(Math.sin(beatPh * Math.PI), 2);
      const side = Math.sin(beat * Math.PI) ;
      this.hipT[0] = side * 0.045;
      this.hipT[1] = -0.06 - b * 0.05;
      this.set('legL', -0.25 - b * 0.12, 0.25, 0.1 + Math.max(0, side) * 0.05);
      this.set('legR', -0.25 - b * 0.12, -0.25, -0.1 - Math.max(0, -side) * 0.05);
      this.set('shinL', 0.45 + b * 0.25, 0, 0);
      this.set('shinR', 0.45 + b * 0.25, 0, 0);
      this.set('torso', 0.12 + b * 0.06, Math.sin(beat * Math.PI * 0.5 + this.idleSeed) * 0.12, -side * 0.05);
      this.set('armL', 0.1 + b * 0.1, 0, 0.22 + b * 0.08);
      this.set('armR', 0.1 + b * 0.1, 0, -0.22 - b * 0.08);
      this.set('foreL', -0.55 - b * 0.2, 0, 0);
      this.set('foreR', -0.55 - b * 0.2, 0, 0);
      // breathing, and every so often a glance around or a neck roll
      const t = this.t + this.idleSeed;
      const breath = Math.sin(t * 1.7);
      this.add('torso', breath * 0.025, 0, 0);
      this.add('armL', 0, 0, breath * 0.03); this.add('armR', 0, 0, -breath * 0.03);
      const glance = Math.sin(t * 0.37) * Math.sin(t * 0.23 + 1.3);
      this.add('head', 0, smoothstep(0.25, 0.6, Math.abs(glance)) * Math.sign(glance) * 0.75, 0);
      const roll = smoothstep(0.82, 0.97, Math.sin(t * 0.19 + 2));
      if (roll > 0) this.add('head', Math.sin(t * 3) * 0.2 * roll, 0, Math.cos(t * 3) * 0.25 * roll);
      return;
    }

    if (a.brake && a.speed > 2) {
      // ---- power slide: hips swing sideways, deep crouch, arms out for balance
      this.set('body', 0, -1.15, 0.15);
      this.set('torso', 0.45, 0.85, 0.1);
      this.set('legL', -0.9, 0.3, 0.55);
      this.set('legR', 0.1, -0.4, -0.25);
      this.set('shinL', 1.0, 0, 0);
      this.set('shinR', 1.5, 0, 0);
      this.set('armL', -0.6, 0, 1.2);
      this.set('armR', -0.3, 0, -1.0);
      this.set('foreL', -0.3, 0, 0); this.set('foreR', -0.5, 0, 0);
      this.hipT[1] = -0.3;
      return;
    }

    // ---- stroke: push leg extends out and back, glide leg bends under the body
    const glideBias = (1 - A) * 0.18; // scissor stance while coasting
    this.set('legL', -bend * 0.55 + pL * 0.6 * A - glideBias, pL * 0.45 * A, 0.05 + pL * 0.55 * A);
    this.set('legR', -bend * 0.55 + pR * 0.6 * A + glideBias, -pR * 0.45 * A, -0.05 - pR * 0.55 * A);
    this.set('shinL', bend * (1 - 0.7 * pL * A) + glideBias * 0.5, 0, 0);
    this.set('shinR', bend * (1 - 0.7 * pR * A), 0, 0);
    this.hipT[0] = (pR - pL) * 0.085 * A;
    this.hipT[1] = -crouch * 0.26 - Math.abs(s) * 0.035 * A;
    this.set('torso', 0.22 + speedK * 0.32 + crouch * 0.25, (pL - pR) * 0.28 * A, (pR - pL) * 0.07 * A);

    // arms swing across the body opposite the pushing leg; tucked behind at boost
    if (a.boost && !a.hasBall) {
      this.set('armL', 0.7, 0, 0.25); this.set('armR', 0.7, 0, -0.25);
      this.set('foreL', -0.4, 0, 0); this.set('foreR', -0.4, 0, 0);
      this.add('armL', (pL - pR) * 0.25, 0, 0); this.add('armR', (pR - pL) * 0.25, 0, 0);
    } else {
      const k = 0.3 + 0.7 * A;
      this.set('armL', 0.15 + (pL * 0.95 - pR * 1.05) * k, -pR * 0.55 * k, 0.2 + pL * 0.15 * k);
      this.set('armR', 0.15 + (pR * 0.95 - pL * 1.05) * k, pL * 0.55 * k, -0.2 - pR * 0.15 * k);
      this.set('foreL', -0.45 - pR * 0.8 * k, 0, 0);
      this.set('foreR', -0.45 - pL * 0.8 * k, 0, 0);
    }

    // lean into turns and look where you're going; inside leg bends more
    this.add('body', 0, 0, -a.lean * 0.5);
    this.add('head', 0, a.lean * 0.35, a.lean * 0.12);
    // the head rides out the stroke a little (stays steadier than the shoulders)
    this.add('head', -Math.abs(s) * 0.05 * A, -(pL - pR) * 0.2 * A, 0);
    if (a.lean > 0) this.add('shinL', a.lean * 0.4, 0, 0); else this.add('shinR', -a.lean * 0.4, 0, 0);
    this.add('torso', 0, 0, -a.lean * 0.15);
  }

  private air(a: AnimInput) {
    const rising = smoothstep(0, 4, a.velY);
    const tuck = (1 - rising) * smoothstep(-7, -1, a.velY) + (a.spinning || a.vert ? 0.6 : 0);
    const land = smoothstep(-3, -9, a.velY); // reach for the ground when falling fast
    const T = clamp(tuck - land * 0.6, 0, 1);
    this.hipT[1] = -0.05;
    this.set('legL', -0.3 - T * 1.0, 0.1, 0.1);
    this.set('legR', -0.15 - T * 0.85, -0.1, -0.1);
    this.set('shinL', 0.5 + T * 0.75, 0, 0);
    this.set('shinR', 0.35 + T * 0.8, 0, 0);
    this.set('torso', 0.15 + T * 0.35, 0, 0);
    // arms: up and out on the rise, balance on the way down
    this.set('armL', -0.7 * rising - 0.3, 0, 0.7 + rising * 0.4);
    this.set('armR', -0.7 * rising - 0.3, 0, -0.7 - rising * 0.4);
    this.set('foreL', -0.3, 0, 0); this.set('foreR', -0.3, 0, 0);

    if ((a.spinning || a.vert) && !a.hasBall) {
      const g = T;
      switch (a.grab) {
        case 'mute': // fold over, right hand reaches across to the left skate
          this.mix('torso', 1.0, 0.25, 0, g);
          this.mix('legL', -1.45, 0.15, 0.15, g); this.mix('legR', -1.35, -0.1, -0.12, g);
          this.mix('shinL', 1.25, 0, 0, g); this.mix('shinR', 1.2, 0, 0, g);
          this.mix('armR', -0.95, 0.3, 0.35, g); this.mix('foreR', -0.25, 0, 0, g);
          this.mix('armL', -1.6, 0, 1.1, g); this.mix('foreL', -0.2, 0, 0, g);
          break;
        case 'indy': // fold over, right hand grabs the outside of the right skate; left arm styles out
          this.mix('torso', 0.95, -0.2, -0.15, g);
          this.mix('legL', -1.4, 0.1, 0.2, g); this.mix('legR', -1.3, -0.2, -0.3, g);
          this.mix('shinL', 1.2, 0, 0, g); this.mix('shinR', 1.15, 0, 0, g);
          this.mix('armR', -1.0, 0, 0.05, g); this.mix('foreR', -0.2, 0, 0, g);
          this.mix('armL', -2.5, 0, 0.8, g); this.mix('foreL', -0.15, 0, 0, g);
          break;
        case 'tail': // legs kicked back, reach behind
          this.mix('legL', 0.35, 0.1, 0.15, g); this.mix('legR', 0.25, -0.1, -0.15, g);
          this.mix('shinL', 2.0, 0, 0, g); this.mix('shinR', 2.1, 0, 0, g);
          this.mix('armR', 1.0, 0, -0.4, g); this.mix('foreR', -0.4, 0, 0, g);
          this.mix('armL', -1.8, 0, 1.1, g);
          this.mix('torso', -0.15, 0, 0, g);
          break;
        case 'superman': // stretched out flat
          this.mix('legL', 0.45, 0, 0.12, g); this.mix('legR', 0.45, 0, -0.12, g);
          this.mix('shinL', 0.2, 0, 0, g); this.mix('shinR', 0.2, 0, 0, g);
          this.mix('armL', -2.9, 0, 0.3, g); this.mix('armR', -2.9, 0, -0.3, g);
          this.mix('foreL', 0, 0, 0, g); this.mix('foreR', 0, 0, 0, g);
          this.mix('torso', 0.9, 0, 0, g);
          break;
      }
    }
  }

  private grind(a: AnimInput) {
    const w = Math.sin(this.t * 7.3) * 0.18, w2 = Math.sin(this.t * 4.1 + 1) * 0.1;
    const side = a.grindSide;
    switch (a.grindStyle) {
      case 'frontside':
        this.set('body', 0, side * Math.PI / 2, 0);
        this.set('legL', -0.45, 0, 0.42); this.set('legR', -0.45, 0, -0.42);
        this.set('shinL', 1.0, 0, 0); this.set('shinR', 1.0, 0, 0);
        this.set('torso', 0.45, -side * 0.5, w2 * 0.5);
        this.set('armL', -0.4 + w, 0, 1.2 + w); this.set('armR', -0.4 - w, 0, -1.2 + w);
        this.hipT[1] = -0.22;
        break;
      case 'soul':
        this.set('body', 0, side * 0.75, 0);
        this.set('legL', -0.85, 0, 0.1); this.set('legR', 0.25, 0, -0.15);
        this.set('shinL', 0.25, 0, 0); this.set('shinR', 1.35, 0, 0);
        this.set('torso', 0.35, -side * 0.4, w2 * 0.6);
        this.set('armL', -1.4 + w, 0, 0.6); this.set('armR', 0.6 - w, 0, -0.7);
        this.hipT[1] = -0.2;
        break;
      case 'royale':
        this.set('body', 0, side * 0.45, 0);
        this.set('legL', -1.25, 0, 0.12); this.set('legR', 0.55, 0, -0.1);
        this.set('shinL', 2.05, 0, 0); this.set('shinR', 1.55, 0, 0);
        this.set('torso', 0.75, -side * 0.3, w2);
        this.set('armL', -1.6 + w, 0, 1.0); this.set('armR', 0.4 - w, 0, -1.1);
        this.hipT[1] = -0.42;
        break;
    }
    this.set('foreL', -0.25, 0, 0); this.set('foreR', -0.25, 0, 0);
    // settle onto the rail
    const on = this.since('grindOn');
    if (on < 0.25) this.hipT[1] -= (1 - on / 0.25) * 0.12;
  }

  private wallRide(a: AnimInput) {
    // wheels on the board, body leaning out, wall-side hand trailing along it
    const side = a.grindSide;
    const w = Math.sin(this.t * 6) * 0.08;
    this.set('body', 0, 0, side * 0.95);
    this.set('torso', 0.45, 0, -side * 0.35 + w);
    this.set('legL', -0.55, 0, 0.18); this.set('legR', -0.25, 0, -0.18);
    this.set('shinL', 1.1, 0, 0); this.set('shinR', 0.9, 0, 0);
    if (side > 0) { this.set('armL', -0.3, 0, 0.5); this.set('armR', -1.2, 0, -1.3 + w); }
    else { this.set('armR', -0.3, 0, -0.5); this.set('armL', -1.2, 0, 1.3 + w); }
    this.set('foreL', -0.3, 0, 0); this.set('foreR', -0.3, 0, 0);
    this.hipT[1] = -0.15;
  }

  private dunk(a: AnimInput) {
    const u = a.dunkU;
    if (a.state === 'hang') {
      const sw = Math.sin(a.hangT * 10) * Math.exp(-a.hangT * 3);
      this.set('armL', -3.0, 0, 0.25); this.set('armR', -3.0, 0, -0.25);
      this.set('foreL', -0.25, 0, 0); this.set('foreR', -0.25, 0, 0);
      this.set('legL', -0.2 + sw * 0.7, 0, 0.12); this.set('legR', -0.35 + sw * 0.7, 0, -0.12);
      this.set('shinL', 0.6 + sw * 0.3, 0, 0); this.set('shinR', 0.8, 0, 0);
      this.set('torso', -0.15 + sw * 0.25, 0, 0);
      this.hipT[1] = -0.1;
      return;
    }
    // flight: knees up, then legs swing through on the slam
    const slam = smoothstep(0.8, 1, u);
    this.set('legL', -0.9 + slam * 0.6, 0, 0.15); this.set('legR', -0.4 + slam * 0.2, 0, -0.15);
    this.set('shinL', 1.6 - slam * 0.8, 0, 0); this.set('shinR', 1.3, 0, 0);
    this.set('torso', 0.1 + slam * 0.4, 0, 0);
    switch (a.dunkName) {
      case 'WINDMILL': {
        const ang = 1.0 - smoothstep(0.1, 0.95, u) * Math.PI * 2.1; // full circle with the ball
        this.set('armR', ang, 0, -0.25); this.set('foreR', -0.15, 0, 0);
        this.set('armL', -1.5, 0, 0.9); this.set('foreL', -0.4, 0, 0);
        break;
      }
      case 'TOMAHAWK': {
        const cock = smoothstep(0, 0.6, u) * (1 - slam);
        this.set('armR', lerp(-1.5, -3.2, cock) + slam * 1.2, 0, -0.2); this.set('foreR', lerp(-0.6, -2.0, cock) * (1 - slam), 0, 0);
        this.set('armL', -1.0, 0, 0.7); this.set('foreL', -0.4, 0, 0);
        this.add('torso', -0.35 * cock, 0, 0);
        break;
      }
      case 'POWER DUNK': {
        const up = smoothstep(0, 0.5, u);
        this.set('armL', -1.3 - up * 1.6 + slam * 0.7, 0.2, 0.15); this.set('armR', -1.3 - up * 1.6 + slam * 0.7, -0.2, -0.15);
        this.set('foreL', -1.4 * (1 - up) - 0.3, 0, 0); this.set('foreR', -1.4 * (1 - up) - 0.3, 0, 0);
        break;
      }
      default: { // one-hand reach (rail jams, sky slams, 360s)
        this.set('armR', -3.1 + slam * 0.9, 0, -0.15); this.set('foreR', -0.15, 0, 0);
        this.set('armL', -0.8, 0, 1.2); this.set('foreL', -0.3, 0, 0);
      }
    }
  }

  private stun() {
    const t = this.t * 16;
    this.set('armL', Math.sin(t) * 1.6 - 1, 0, 1.0 + Math.cos(t) * 0.4);
    this.set('armR', Math.cos(t) * 1.6 - 1, 0, -1.0 - Math.sin(t) * 0.4);
    this.set('foreL', -0.5, 0, 0); this.set('foreR', -0.5, 0, 0);
    this.set('torso', -0.3 + Math.sin(this.t * 9) * 0.15, 0, Math.sin(this.t * 7) * 0.2);
    this.set('body', 0, 0, Math.sin(this.t * 11) * 0.18);
    this.set('legL', -0.6, 0, 0.35); this.set('legR', 0.15, 0, -0.25);
    this.set('shinL', 1.0, 0, 0); this.set('shinR', 0.6, 0, 0);
    this.hipT[1] = -0.2;
  }

  // -------------------------------------------------------------------------
  private actions(dt: number, a: AnimInput, speedK: number) {
    // dribble: the ball hand pumps in time with the bounce, occasional crossover
    const dribbling = a.hasBall && a.state === 'skate' && a.shootCharge < 0 && a.speed >= 0;
    if (dribbling) {
      const rate = (2.1 + a.speed * 0.09) * Math.PI * 2;
      const before = this.dribblePhase;
      this.dribblePhase += rate * dt;
      const crossed = Math.floor((before - Math.PI) / (Math.PI * 2)) !== Math.floor((this.dribblePhase - Math.PI) / (Math.PI * 2));
      if (crossed) {
        this.dribbleContact = true;
        if (++this.dribbleCount % (a.speed < 7 ? 3 : 6) === 0 && Math.random() < 0.6) this.ballHand = this.ballHand === 'R' ? 'L' : 'R';
      }
      const pump = Math.cos(this.dribblePhase);
      const [arm, fore, hand, sgn] = this.ballHand === 'R' ? ['armR', 'foreR', 'handR', -1] as const : ['armL', 'foreL', 'handL', 1] as const;
      this.mix(arm, -0.5 + pump * 0.18, sgn * -0.15, sgn * 0.3, 0.9);
      this.mix(fore, -0.55 - pump * 0.35, 0, 0, 0.9);
      this.mix(hand, 0.3 + pump * 0.4, 0, 0, 1);
      this.add('torso', 0.08, 0, 0);
    }

    // jump shot: gather → set → release → follow-through (holds the gooseneck)
    const rel = this.since('release');
    if (a.shootCharge >= 0) {
      const c = a.shootCharge;
      const gather = 1 - smoothstep(0.15, 0.45, c);
      const set = smoothstep(0.15, 0.5, c);
      this.mix('armL', lerp(-1.0, -2.5, set), lerp(0.35, 0.5, set), 0.15, 1);
      this.mix('armR', lerp(-1.0, -2.75, set), lerp(-0.35, -0.1, set), -0.15, 1);
      this.mix('foreL', lerp(-1.5, -1.3, set), 0, 0, 1);
      this.mix('foreR', lerp(-1.5, -1.9, set), 0, 0, 1);
      this.mix('handR', -0.6 * set, 0, 0, 1);
      if (a.grounded || gather > 0.2) { this.add('shinL', gather * 0.6, 0, 0); this.add('shinR', gather * 0.6, 0, 0); this.hipT[1] -= gather * 0.12; }
      this.mix('legL', -0.15, 0, 0.06, 0.6); this.mix('legR', -0.1, 0, -0.06, 0.6);
      this.mix('torso', 0.05, 0, 0, 0.8);
    } else if (rel < 0.6) {
      const w = 1 - smoothstep(0.35, 0.6, rel);
      this.mix('armR', -2.95, -0.05, -0.1, w); this.mix('foreR', -0.1, 0, 0, w); this.mix('handR', 1.1 * smoothstep(0, 0.08, rel), 0, 0, w);
      this.mix('armL', -2.3, 0.45, 0.35, w); this.mix('foreL', -0.9, 0, 0, w);
    }

    // chest pass
    const ps = this.since('pass');
    if (ps < 0.4) {
      const ext = smoothstep(0, 0.12, ps);
      const w = bump(ps, 0.4, 0.15);
      this.mix('armL', -1.45, 0.3, 0.1, w); this.mix('armR', -1.45, -0.3, -0.1, w);
      this.mix('foreL', lerp(-1.6, -0.05, ext), 0, 0, w); this.mix('foreR', lerp(-1.6, -0.05, ext), 0, 0, w);
      this.mix('handL', -0.6 * ext, 0, 0, w); this.mix('handR', -0.6 * ext, 0, 0, w);
      this.add('torso', 0.15 * w, 0, 0);
    }
    // steal swipe
    const sw = this.since('swipe');
    if (sw < 0.38) {
      const w = bump(sw, 0.38, 0.2);
      const sweep = smoothstep(0, 0.25, sw);
      this.mix('armR', -1.35, lerp(-0.9, 0.9, sweep), -0.4, w); this.mix('foreR', -0.2, 0, 0, w);
      this.add('torso', 0.25 * w, lerp(-0.5, 0.5, sweep) * w, 0);
      this.hipT[1] -= 0.1 * w;
    }
    // block: both hands straight up, then a downward swat
    const bl = this.since('block');
    if (bl < 0.7) {
      const w = bump(bl, 0.7, 0.08);
      const swat = smoothstep(0.32, 0.5, bl);
      this.mix('armL', lerp(-3.0, -2.2, swat), 0.1, 0.25, w); this.mix('armR', lerp(-3.05, -2.0, swat), -0.1, -0.2, w);
      this.mix('foreL', -0.1, 0, 0, w); this.mix('foreR', lerp(-0.05, -0.5, swat), 0, 0, w);
      this.mix('handL', -0.3, 0, 0, w); this.mix('handR', lerp(-0.3, 0.8, swat), 0, 0, w);
      this.mix('legL', 0.1, 0, 0.12, w * 0.6); this.mix('legR', 0.1, 0, -0.12, w * 0.6);
      this.add('torso', -0.15 * w, 0, 0); this.add('head', -0.25 * w, 0, 0);
    }
    // catch
    const ca = this.since('catch');
    if (ca < 0.3) {
      const w = bump(ca, 0.3, 0.1);
      this.mix('armL', -1.25, 0.25, 0.2, w); this.mix('armR', -1.25, -0.25, -0.2, w);
      this.mix('foreL', -0.6, 0, 0, w); this.mix('foreR', -0.6, 0, 0, w);
    }
    // air trick flourish (arms whip in for the spin)
    const tr = this.since('trick');
    if (tr < 0.35 && !a.hasBall && a.state === 'air') {
      const w = bump(tr, 0.35, 0.2) * 0.7;
      this.mix('armL', -0.2, 0.5, 0.2, w); this.mix('armR', -0.2, -0.5, -0.2, w);
      this.mix('foreL', -1.8, 0, 0, w); this.mix('foreR', -1.8, 0, 0, w);
    }
    // celebration (upper body only, layered over skating)
    const ce = this.since('celebrate');
    if (ce < 1.6 && !a.hasBall && a.state !== 'dunk' && a.state !== 'hang') {
      const w = bump(ce, 1.6, 0.12);
      const pumpT = Math.sin(ce * 18);
      if (this.celebrateKind === 0) { // fist pumps
        this.mix('armR', -2.6, 0, -0.3, w); this.mix('foreR', -1.5 + pumpT * 0.5, 0, 0, w);
        this.mix('armL', 0.2, 0, 0.5, w * 0.6); this.mix('foreL', -1.6, 0, 0, w * 0.6);
      } else if (this.celebrateKind === 1) { // point to the sky
        this.mix('armR', -3.05, 0, -0.2, w); this.mix('foreR', 0, 0, 0, w); this.mix('handR', -0.3, 0, 0, w);
        this.mix('armL', 0.3, 0, 0.7, w); this.mix('foreL', -2.0, 0, 0, w);
        this.add('torso', -0.25 * w, 0, 0); this.add('head', -0.4 * w, 0, 0);
      } else { // airplane
        this.mix('armL', -0.1, 0, 1.45, w); this.mix('armR', -0.1, 0, -1.45, w);
        this.mix('foreL', -0.1, 0, 0, w); this.mix('foreR', -0.1, 0, 0, w);
        this.add('body', 0, 0, Math.sin(ce * 5) * 0.25 * w);
      }
    }
    // hold the ball in front when not dribbling/shooting (grinding, flying, stunned)
    if (a.hasBall && a.shootCharge < 0 && (a.state === 'grind' || a.state === 'air')) {
      this.mix('armR', -0.7, -0.4, -0.35, 0.8); this.mix('foreR', -1.2, 0, 0, 0.8);
    }
    void speedK;
  }

  /** Where the ball sits when held, given the current pose. Returns world position. */
  /**
   * Tucked air poses and two-hand holds can fold the hands into the chest; keep the ball outside
   * a capsule around the torso (hips to neck), nudged out the front.
   */
  private keepOutOfBody(out: THREE.Vector3, forward: THREE.Vector3) {
    const j = this.joints;
    const a = _ka, b = _kb;
    j.body.getWorldPosition(a);
    b.set(0, 0.55, 0); j.torso.localToWorld(b);
    const ab = _kc.subVectors(b, a);
    const t = THREE.MathUtils.clamp(_kd.subVectors(out, a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1);
    const c = a.addScaledVector(ab, t); // closest point on the spine
    const off = _kd.subVectors(out, c);
    const minD = 0.2 * j.body.parent!.scale.x + 0.16; // body half-width + ball radius
    const d = off.length();
    if (d >= minD) return out;
    // prefer pushing out the front of the body
    if (d < 1e-4 || off.dot(forward) < 0) off.addScaledVector(forward, 0.5).normalize(); else off.divideScalar(d);
    return out.copy(c).addScaledVector(off, minD);
  }

  ballPos(out: THREE.Vector3, groundY: number, mode: 'dribble' | 'hand' | 'two', forward: THREE.Vector3) {
    const j = this.joints;
    if (mode !== 'dribble') this.ballHand = 'R';
    const hL = new THREE.Vector3(), hR = new THREE.Vector3();
    j.handL.getWorldPosition(hL);
    j.handR.getWorldPosition(hR);
    if (mode === 'two') {
      out.copy(hL).add(hR).multiplyScalar(0.5).addScaledVector(forward, 0.12);
      out.y += 0.06;
      return this.keepOutOfBody(out, forward);
    }
    const h = this.ballHand === 'L' ? hL : hR;
    if (mode === 'hand') { out.copy(h).addScaledVector(forward, 0.1); return this.keepOutOfBody(out, forward); }
    // dribble: bounce between hand and floor, slightly ahead of the skater
    const u = 0.5 + 0.5 * Math.cos(this.dribblePhase); // 1 at the hand, 0 on the floor
    const top = h.y - 0.13;
    const floor = groundY + 0.16;
    out.copy(h).addScaledVector(forward, 0.18);
    out.y = floor + (top - floor) * Math.pow(u, 0.7);
    return out;
  }
}
