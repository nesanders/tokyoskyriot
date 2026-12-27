import * as THREE from 'three';

// Highlight replays. Rather than re-simulating (the match is full of random rolls), the recorder
// keeps a rolling buffer of what was *drawn*: the transform of every tracked object (each
// skater's root, joints and swinging hair/gear pivots, their shadows, the ball, moving hazards),
// each skater's face texture, and one-shot effects (particle bursts, dust, shockwaves, net swish,
// sounds) captured as replayable calls. Playback interpolates between snapshots and re-fires the
// effects, with a speed curve that slows down around the score.

const RATE = 30;           // snapshots per second
const KEEP = 9;            // seconds kept
const MAXF = RATE * KEEP;

interface Frame { t: number; xf: Float32Array; tex: (THREE.Texture | null)[]; vis: Uint8Array; }
interface Ev { t: number; fire: (speed: number) => void; }

export class Replay {
  private objs: THREE.Object3D[] = [];
  private faces: THREE.Mesh[] = [];
  private fadeMats: THREE.MeshBasicMaterial[] = [];
  private frames: Frame[] = [];
  private head = 0;
  private count = 0;
  private lastRec = -1;
  private events: Ev[] = [];
  /** true while effects are being re-fired, so the wrappers don't record them again */
  private firing = false;

  // playback
  playing = false;
  /** replay clock (in recorded game time) */
  t = 0;
  t0 = 0; t1 = 0;
  slowFrom = 0; slowTo = 0;
  speed = 1;
  private evIdx = 0;

  /** photo mode: posing a recorded moment by hand (no events, no recording) */
  scrubbing = false;
  private scrubOwn = false;

  track(o: THREE.Object3D) { this.objs.push(o); }
  /** effects are only recorded while this holds (menu blips and the photo shutter aren't part of the play) */
  live: () => boolean = () => true;
  private undo: (() => void)[] = [];
  /** take the wrappers off again: the court and the audio engine outlive the match */
  dispose() {
    for (const u of this.undo.reverse()) u();
    this.undo = []; this.events = []; this.frames = []; this.count = 0;
  }

  /**
   * Photo mode timeline. During a replay it scrubs that replay's window (playback resumes from
   * there); otherwise it scrubs the whole buffer, starting at the latest moment, and puts the
   * live state back afterwards.
   */
  beginScrub() {
    if (this.scrubbing) return true;
    if (this.playing) { this.scrubbing = true; this.scrubOwn = false; return true; }
    if (this.count < 2) return false;
    this.t0 = this.earliest;
    this.t1 = this.frameAt(this.count - 1).t;
    this.t = this.t1;
    this.saveLive();
    this.scrubbing = true; this.scrubOwn = true;
    return true;
  }
  seek(t: number) {
    if (!this.scrubbing) return;
    this.t = Math.min(this.t1, Math.max(this.t0, t));
    if (this.playing) {
      // re-arm effects from the new point so playback doesn't fire everything skipped over
      this.evIdx = this.events.findIndex((e) => e.t >= this.t);
      if (this.evIdx < 0) this.evIdx = this.events.length;
    }
    this.apply();
  }
  endScrub() {
    if (!this.scrubbing) return;
    this.scrubbing = false;
    if (this.scrubOwn) this.restoreLive();
  }
  private saveLive() {
    this.saved = {
      vis: this.objs.map((o) => o.visible),
      tex: this.faces.map((f) => (f.material as THREE.MeshBasicMaterial).map),
      op: this.fadeMats.map((m) => m.opacity),
    };
  }
  private restoreLive() {
    if (!this.saved) return;
    this.objs.forEach((o, i) => { o.visible = this.saved!.vis[i]; });
    this.faces.forEach((f, i) => { (f.material as THREE.MeshBasicMaterial).map = this.saved!.tex[i]; });
    this.fadeMats.forEach((m, i) => { m.opacity = this.saved!.op[i]; });
    this.saved = null;
  }
  trackFace(face: THREE.Mesh) { this.faces.push(face); }
  /** a mesh whose material opacity matters (blob shadows) */
  trackOpacity(m: THREE.MeshBasicMaterial) { this.fadeMats.push(m); }

  /**
   * Wrap a method so calls made during live play are logged (with vector args cloned) and can be
   * re-fired during playback. `rateArg` is the index of a playback-rate argument (sounds) that
   * gets scaled by the replay speed.
   */
  wrap<T extends object>(target: T, name: keyof T & string, clock: () => number, rateArg = -1) {
    const t = target as Record<string, unknown>;
    const own = Object.prototype.hasOwnProperty.call(target, name), prev = t[name];
    this.undo.push(() => { if (own) t[name] = prev; else delete t[name]; });
    const orig = (target[name] as unknown as (...a: unknown[]) => unknown).bind(target);
    t[name] = (...args: unknown[]) => {
      if (!this.playing && !this.firing && this.live()) {
        const saved = args.map((a) => (a instanceof THREE.Vector3 ? a.clone() : a));
        this.events.push({
          t: clock(),
          fire: (speed) => {
            const a = saved.slice();
            if (rateArg >= 0 && typeof a[rateArg] === 'number') a[rateArg] = (a[rateArg] as number) * Math.max(0.55, speed);
            orig(...a);
          },
        });
        if (this.events.length > 1500) this.events.splice(0, 500);
      }
      return orig(...args);
    };
  }

  /** Snapshot the tracked objects (call once per rendered frame; throttled to RATE). */
  record(t: number) {
    if (this.playing || this.scrubbing || t - this.lastRec < 1 / RATE - 1e-4) return;
    this.lastRec = t;
    const n = this.objs.length;
    let f = this.frames[this.head];
    if (!f || f.xf.length !== n * 10) {
      f = { t, xf: new Float32Array(n * 10 + this.fadeMats.length), tex: new Array(this.faces.length).fill(null), vis: new Uint8Array(n) };
      this.frames[this.head] = f;
    }
    f.t = t;
    for (let i = 0; i < n; i++) {
      const o = this.objs[i], k = i * 10;
      f.xf[k] = o.position.x; f.xf[k + 1] = o.position.y; f.xf[k + 2] = o.position.z;
      f.xf[k + 3] = o.quaternion.x; f.xf[k + 4] = o.quaternion.y; f.xf[k + 5] = o.quaternion.z; f.xf[k + 6] = o.quaternion.w;
      f.xf[k + 7] = o.scale.x; f.xf[k + 8] = o.scale.y; f.xf[k + 9] = o.scale.z;
      f.vis[i] = o.visible ? 1 : 0;
    }
    for (let i = 0; i < this.fadeMats.length; i++) f.xf[n * 10 + i] = this.fadeMats[i].opacity;
    for (let i = 0; i < this.faces.length; i++) f.tex[i] = (this.faces[i].material as THREE.MeshBasicMaterial).map;
    this.head = (this.head + 1) % MAXF;
    this.count = Math.min(MAXF, this.count + 1);
    // drop events older than the buffer
    const oldest = t - KEEP;
    if (this.events.length && this.events[0].t < oldest) this.events = this.events.filter((e) => e.t >= oldest);
  }

  private frameAt(i: number) { return this.frames[(this.head - this.count + i + MAXF) % MAXF]; }
  get earliest() { return this.count ? this.frameAt(0).t : 0; }

  /** Restore saved live visibility etc. after playback */
  private saved: { vis: boolean[]; tex: (THREE.Texture | null)[]; op: number[] } | null = null;

  start(from: number, to: number, slowFrom: number, slowTo: number) {
    if (this.count < 4) return false;
    this.t0 = Math.max(from, this.earliest);
    this.t1 = Math.min(to, this.frameAt(this.count - 1).t);
    if (this.t1 - this.t0 < 1) return false;
    this.slowFrom = slowFrom; this.slowTo = slowTo;
    this.t = this.t0;
    this.events.sort((a, b) => a.t - b.t);
    this.evIdx = this.events.findIndex((e) => e.t >= this.t0);
    if (this.evIdx < 0) this.evIdx = this.events.length;
    this.saveLive();
    this.playing = true;
    this.apply();
    return true;
  }

  /** Advance playback by real dt. Returns false when it has finished. */
  step(dt: number) {
    if (!this.playing) return false;
    const slow = this.t > this.slowFrom && this.t < this.slowTo;
    this.speed = slow ? 0.36 : 1;
    this.t += dt * this.speed;
    // re-fire effects whose time has come
    this.firing = true;
    while (this.evIdx < this.events.length && this.events[this.evIdx].t <= this.t) this.events[this.evIdx++].fire(this.speed);
    this.firing = false;
    if (this.t >= this.t1) { this.stop(); return false; }
    this.apply();
    return true;
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    this.scrubbing = false;
    this.restoreLive();
    // the live state continues from here: don't replay this stretch again
    this.count = 0;
    this.lastRec = -1;
  }

  /** Pose everything at replay time t, interpolating between snapshots. */
  private apply() {
    // binary search the bracketing frames
    let lo = 0, hi = this.count - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (this.frameAt(mid).t <= this.t) lo = mid; else hi = mid; }
    const A = this.frameAt(lo), B = this.frameAt(hi);
    const u = B.t > A.t ? THREE.MathUtils.clamp((this.t - A.t) / (B.t - A.t), 0, 1) : 0;
    const n = this.objs.length;
    for (let i = 0; i < n; i++) {
      const o = this.objs[i], k = i * 10, a = A.xf, b = B.xf;
      // big jumps between snapshots are teleports (inbounds): don't smear them
      const jump = Math.abs(a[k] - b[k]) + Math.abs(a[k + 2] - b[k + 2]) > 3;
      const w = jump ? (u < 0.5 ? 0 : 1) : u;
      o.position.set(a[k] + (b[k] - a[k]) * w, a[k + 1] + (b[k + 1] - a[k + 1]) * w, a[k + 2] + (b[k + 2] - a[k + 2]) * w);
      _qa.set(a[k + 3], a[k + 4], a[k + 5], a[k + 6]); _qb.set(b[k + 3], b[k + 4], b[k + 5], b[k + 6]);
      o.quaternion.slerpQuaternions(_qa, _qb, w);
      o.scale.set(a[k + 7] + (b[k + 7] - a[k + 7]) * w, a[k + 8] + (b[k + 8] - a[k + 8]) * w, a[k + 9] + (b[k + 9] - a[k + 9]) * w);
      o.visible = (w < 0.5 ? A.vis[i] : B.vis[i]) === 1;
    }
    for (let i = 0; i < this.fadeMats.length; i++) this.fadeMats[i].opacity = A.xf[n * 10 + i] + (B.xf[n * 10 + i] - A.xf[n * 10 + i]) * u;
    const F = u < 0.5 ? A : B;
    for (let i = 0; i < this.faces.length; i++) if (F.tex[i]) (this.faces[i].material as THREE.MeshBasicMaterial).map = F.tex[i];
  }
}

const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
