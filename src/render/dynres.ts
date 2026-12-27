// Adaptive resolution: phones vary tenfold in GPU, so rather than guess, watch the frame time and
// trade pixels for smoothness. Below ~48 fps the drawing buffer shrinks (towards 60% of the base
// ratio); after a few seconds of steady full frame rate it creeps back up, a little past the base
// where the screen is sharp enough to show it. If shrinking doesn't speed things up (the CPU is the
// limit, not the pixels) it puts the pixels back and leaves them alone for a while.

/**
 * Effects dropped on AUTO when resolution alone can't hold the frame rate. Each step is judged by what
 * it bought: if going all the way down made no real difference (a phone in low-power mode is held at
 * 30 fps whatever we draw, or the CPU is the limit), the effects come back and stay for a while.
 */
export class EffectTier {
  tier = 0;
  private from: { tier: number; ms: number } | null = null;
  private lock = 0;
  private backoff = 60;
  constructor(private max: number) {}
  reset() { this.tier = 0; this.from = null; this.lock = 0; this.backoff = 60; }
  /** call every couple of seconds with the average frame time; `spent`: no more pixels to give. True when the tier changed */
  update(secs: number, ms: number, spent: boolean): boolean {
    this.lock -= secs;
    const was = this.tier;
    if (this.from && ms <= this.from.ms * 0.93) this.from = null; // it helped: keep it
    if (this.from && this.tier >= this.max) {
      this.tier = this.from.tier; this.from = null;
      this.lock = this.backoff; this.backoff = Math.min(480, this.backoff * 2);
    } else if (ms > 24 && this.tier < this.max && (this.from || (spent && this.lock <= 0))) {
      this.from ??= { tier: this.tier, ms };
      this.tier++;
    }
    return this.tier !== was;
  }
}

export class DynRes {
  pr: number;
  private acc = 0;
  private frames = 0;
  private fast = 0;
  private settle = 2;
  private noRaise = 0;
  private noDrop = 0;
  private dropFrom: { pr: number; ms: number } | null = null;
  private backoff = 20;

  constructor(private minPR: number, private maxPR: number, start: number) { this.pr = start; }

  /** new limits (quality changed, screen moved) and start over from `start` */
  reset(minPR: number, maxPR: number, start: number) {
    this.minPR = minPR; this.maxPR = maxPR; this.pr = start;
    this.acc = 0; this.frames = 0; this.fast = 0; this.settle = 2; this.noRaise = 0; this.noDrop = 0; this.dropFrom = null; this.backoff = 20;
  }

  /** nothing more to be had from the pixels: at the floor, or shrinking them didn't help */
  get spent() { return this.pr <= this.minPR + 0.01 || this.noDrop > 0; }

  /** after a load or pause: the next couple of seconds aren't typical */
  hold(secs = 2) { this.settle = Math.max(this.settle, secs); this.acc = 0; this.frames = 0; }

  /** feed each played frame's length (seconds); returns true when the ratio changed */
  update(dt: number): boolean {
    // a hitch (a load, a tab switch) says nothing about the steady rate
    if (dt > 0.25) { this.hold(0.5); return false; }
    this.noRaise -= dt; this.noDrop -= dt;
    if (this.settle > 0) { this.settle -= dt; return false; }
    this.acc += dt; this.frames++;
    if (this.acc < 0.75) return false;
    const ms = (this.acc / this.frames) * 1000;
    this.acc = 0; this.frames = 0;
    const was = this.pr;
    if (this.dropFrom) {
      // did the last drop help? if not, it's not the pixels
      if (ms > this.dropFrom.ms * 0.93) { this.pr = this.dropFrom.pr; this.noDrop = this.noRaise = this.backoff; this.backoff = Math.min(240, this.backoff * 2); }
      this.dropFrom = null;
    } else if (ms > 21 && this.noDrop <= 0 && this.pr > this.minPR) {
      // pixels go as the square of the ratio: aim for ~18 ms, at most a 20% step
      const next = Math.max(this.minPR, this.pr * Math.max(0.8, Math.sqrt(18 / ms)));
      this.dropFrom = { pr: this.pr, ms };
      this.pr = next;
      this.noRaise = 8; this.fast = 0;
    } else if (ms < 17.6) {
      if (++this.fast >= 4 && this.noRaise <= 0 && this.pr < this.maxPR) { this.pr = Math.min(this.maxPR, this.pr * 1.08); this.fast = 0; this.noRaise = 3; }
    } else this.fast = 0;
    this.pr = Math.round(this.pr * 100) / 100;
    if (this.pr !== was) this.hold(0.3);
    return this.pr !== was;
  }
}
