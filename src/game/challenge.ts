import type { Game, GameEvent } from './game';
import type { ShotInfo } from './ball';

// Solo challenges layered on Free Skate: court goals (stars), a 60-second Score Attack, and a
// three-dunk Dunk Contest. Each listens to the game's events for the player and draws its own
// small panel in the HUD.

export type ChallengeKind = 'goals' | 'attack' | 'dunk';

export interface Challenge {
  readonly kind: ChallengeKind;
  event(g: Game, ev: GameEvent): void;
  update(g: Game, dt: number): void;
  dispose(): void;
}

const FLIP = /FLIP|CORK|BARREL|AIRFLARE|MISTY/;

// ---------------------------------------------------------------------------
// storage
// ---------------------------------------------------------------------------
const GOALS_KEY = 'tsr.goals', BEST_KEY = 'tsr.best';
function load<T>(k: string, d: T): T { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return d; } }
function save(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }
export const goalStars = (court: string): number => (load<Record<string, string[]>>(GOALS_KEY, {})[court] ?? []).length;
export const bestScore = (kind: 'attack' | 'dunk', court: string): number => load<Record<string, number>>(BEST_KEY, {})[`${kind}:${court}`] ?? 0;
function setBest(kind: 'attack' | 'dunk', court: string, v: number) {
  const all = load<Record<string, number>>(BEST_KEY, {});
  const k = `${kind}:${court}`;
  if (v <= (all[k] ?? 0)) return false;
  all[k] = v; save(BEST_KEY, all);
  return true;
}

function panel(g: Game, cls: string) {
  const e = document.createElement('div');
  e.className = `chal ${cls}`;
  g.o.hud.root.appendChild(e);
  return e;
}

// ---------------------------------------------------------------------------
// Free Skate goals
// ---------------------------------------------------------------------------
interface Goal { id: string; text: string; test: (ev: GameEvent, st: GoalState) => boolean }
interface GoalState { padT: number; time: number }

const COMMON: Goal[] = [
  { id: 'combo3', text: 'Land a 3-trick combo', test: (e) => e.t === 'combo' && e.names.length >= 3 },
  { id: 'combo1500', text: 'Bank a 1,500-point combo', test: (e) => e.t === 'combo' && e.points >= 1500 },
  { id: 'grind', text: 'Pull a long grind', test: (e) => e.t === 'trick' && /^LONG .*GRIND$/.test(e.name) },
  { id: 'wall', text: 'Ride a wall', test: (e) => e.t === 'trick' && /^WALL (RIDE|KICK)$/.test(e.name) },
  { id: 'flip', text: 'Land a flip', test: (e) => e.t === 'combo' && e.names.some((n) => FLIP.test(n)) },
  { id: 'paddunk', text: 'Dunk off a launch pad', test: (e, st) => e.t === 'dunk' && st.time - st.padT < 3 },
  { id: 'bank', text: 'Cash in a style bank', test: (e) => e.t === 'score' && !!e.shot.style },
];
const COURT: Record<string, Goal> = {
  skydeck: { id: 'rails3', text: 'Three grinds in one combo', test: (e) => e.t === 'combo' && e.names.filter((n) => /GRIND/.test(n)).length >= 3 },
  canal: { id: 'geyser', text: 'Ride the geyser', test: (e) => e.t === 'trick' && e.name === 'GEYSER' },
  shrine: { id: 'beat', text: 'Launch off a drum on the beat', test: (e) => e.t === 'trick' && e.name === 'ON BEAT!' },
  street: { id: 'kick', text: 'Kick off a shopfront (wall kick)', test: (e) => e.t === 'trick' && e.name === 'WALL KICK' },
  isle: { id: 'updraft', text: 'Catch an updraft', test: (e) => e.t === 'trick' && e.name === 'UPDRAFT' },
  daybreak: { id: 'rings3', text: 'Three boost rings in one combo', test: (e) => e.t === 'combo' && e.names.filter((n) => n === 'BOOST RING').length >= 3 },
};
export const goalsFor = (court: string) => [...COMMON, ...(COURT[court] ? [COURT[court]] : [])];

export class GoalsChallenge implements Challenge {
  readonly kind = 'goals';
  private goals: Goal[];
  private done: Set<string>;
  private el: HTMLElement;
  private st: GoalState = { padT: -9, time: 0 };
  private open = true;
  private openT = 6;

  constructor(private g: Game, private court: string) {
    this.goals = goalsFor(court);
    this.done = new Set(load<Record<string, string[]>>(GOALS_KEY, {})[court] ?? []);
    this.el = panel(g, 'goals');
    this.draw();
  }
  private draw(flash?: string) {
    const n = this.goals.filter((x) => this.done.has(x.id)).length;
    this.el.innerHTML = `<div class="ch"><b>GOALS</b> <i>${'★'.repeat(n)}${'☆'.repeat(this.goals.length - n)}</i></div>`
      + (this.open ? '<ul>' + this.goals.map((x) => `<li class="${this.done.has(x.id) ? 'ok' : ''}${x.id === flash ? ' new' : ''}">${x.text}</li>`).join('') + '</ul>' : '');
  }
  event(g: Game, ev: GameEvent) {
    this.st.time = g.time;
    if (ev.t === 'launch') this.st.padT = g.time;
    for (const x of this.goals) {
      if (this.done.has(x.id) || !x.test(ev, this.st)) continue;
      this.done.add(x.id);
      const all = load<Record<string, string[]>>(GOALS_KEY, {});
      all[this.court] = [...this.done]; save(GOALS_KEY, all);
      const n = this.goals.filter((y) => this.done.has(y.id)).length;
      g.o.hud.announce(n === this.goals.length ? 'ALL GOALS!' : 'GOAL ★', '#c6ff00', x.text, 2);
      g.o.music?.stinger([{ s: 'orch', ch: 'brass' }, { s: 'scr3', ch: 'fx', at: 4 }], 0.8);
      this.open = true; this.openT = 5;
      this.draw(x.id);
    }
  }
  update(_g: Game, dt: number) {
    // the list folds to a star count after a few seconds; it opens again when a goal lands
    if (this.open && (this.openT -= dt) <= 0) { this.open = false; this.draw(); }
  }
  dispose() { this.el.remove(); }
}

// ---------------------------------------------------------------------------
// Score Attack: 60 seconds, every bucket scores its points (style bank included) x100
// ---------------------------------------------------------------------------
export class AttackChallenge implements Challenge {
  readonly kind = 'attack';
  private t = 60;
  private score = 0;
  private buckets = 0;
  private el: HTMLElement;
  private returnT = -1;
  private over = false;
  private late = 0;

  constructor(private g: Game, private court: string, private onDone: (r: ChallengeResult) => void) {
    this.el = panel(g, 'attack');
    this.draw();
    g.o.hud.announce('SCORE ATTACK', '#ffd400', '60 seconds · tricks before the bucket multiply it', 3);
  }
  private draw() {
    this.el.innerHTML = `<div class="ch"><b>SCORE ATTACK</b></div><div class="big"><span class="${this.t < 10 ? 'low' : ''}">${Math.ceil(this.t)}</span><em>${this.score.toLocaleString()}</em></div>`
      + `<div class="sub">BEST ${bestScore('attack', this.court).toLocaleString()}</div>`;
  }
  event(g: Game, ev: GameEvent) {
    if (this.over || ev.t !== 'score') return;
    const shot: ShotInfo = ev.shot;
    const pts = shot.points * 100;
    this.score += pts;
    this.buckets++;
    g.o.hud.call(`+${pts.toLocaleString()}`, 1);
    this.returnT = 0.9;
    this.draw();
  }
  update(g: Game, dt: number) {
    if (this.over) return;
    if (this.t > 0) {
      const before = Math.ceil(this.t);
      this.t = Math.max(0, this.t - dt);
      if (Math.ceil(this.t) !== before) { this.draw(); if (this.t < 5.5 && this.t > 0) g.o.audio?.fx('blipLo', 0.4); }
      // the ball comes back after a bucket (or if it's been loose a while) so the clock is spent skating;
      // never out of the air, if a quick put-back is already on its way
      if (this.returnT > 0 && (this.returnT -= dt) <= 0 && !g.shotLive) g.returnBall();
      if (g.ball.owner !== g.human && !g.ball.shot && this.returnT <= 0) { g.looseFor += dt; if (g.looseFor > 2.5) g.returnBall(); } else g.looseFor = 0;
      if (this.t <= 0) g.sfx('buzzer');
    }
    if (this.t <= 0) {
      // a shot (or dunk) that beat the buzzer still counts
      if (g.shotLive && (this.late += dt) < 4) return;
      this.over = true;
      const best = setBest('attack', this.court, this.score);
      this.onDone({ kind: 'attack', score: this.score, best, detail: `${this.buckets} BUCKET${this.buckets === 1 ? '' : 'S'}` });
    }
  }
  dispose() { this.el.remove(); }
}

// ---------------------------------------------------------------------------
// Dunk Contest: three attempts, three judges, each out of 10
// ---------------------------------------------------------------------------
export class DunkChallenge implements Challenge {
  readonly kind = 'dunk';
  private attempt = 0;
  private t = 15;
  private total = 0;
  private cards: string[] = [];
  private used = new Set<string>();
  private el: HTMLElement;
  private padT = -9;
  private nextT = -1;
  private over = false;
  private live = true;

  constructor(private g: Game, private court: string, private onDone: (r: ChallengeResult) => void) {
    this.el = panel(g, 'dunk');
    this.draw();
    g.o.hud.announce('DUNK CONTEST', '#ff2e88', '3 dunks · tricks, height and variety impress the judges', 3);
  }
  private draw() {
    this.el.innerHTML = `<div class="ch"><b>DUNK CONTEST</b> <i>DUNK ${Math.min(3, this.attempt + 1)}/3</i></div>`
      + `<div class="big"><span class="${this.t < 5 ? 'low' : ''}">${this.live ? Math.ceil(this.t) : '–'}</span><em>${this.total.toFixed(1)}</em></div>`
      + `<div class="sub">${this.cards.map((c) => `<u>${c}</u>`).join('') || 'tricks with the ball, then dunk'} · BEST ${bestScore('dunk', this.court).toFixed(1)}</div>`;
  }
  private end(g: Game, score: number, label: string, sub: string) {
    this.live = false;
    this.total += score;
    this.cards.push(score.toFixed(1));
    this.attempt++;
    g.o.hud.announce(label, score > 0 ? '#ff2e88' : '#ffffff', sub, 3);
    this.nextT = 2.6;
    this.draw();
  }
  event(g: Game, ev: GameEvent) {
    if (this.over || !this.live) return;
    if (ev.t === 'launch') this.padT = g.time;
    if (ev.t === 'dunk') {
      // judges: tricks banked on the way up, hang time, a pad launch, and something new each time
      const fresh = !this.used.has(ev.name);
      this.used.add(ev.name);
      const base = 5.5 + Math.min(2.5, ev.bank * 0.6) + Math.min(1.2, Math.max(0, ev.air - 0.7) * 0.9)
        + (g.time - this.padT < 3 ? 0.4 : 0) + (fresh ? 0.4 : -1.2);
      const judges = [0, 1, 2].map(() => Math.max(3, Math.min(10, Math.round((base + (Math.random() - 0.5) * 1.2) * 2) / 2)));
      const sc = judges.reduce((a, b) => a + b, 0);
      this.end(g, sc, sc >= 28 ? 'PERFECT 30?!' : ev.name, `JUDGES ${judges.map((j) => j.toFixed(1)).join(' · ')}${fresh ? '' : ' · seen it'}`);
      if (sc >= 27) g.o.music?.stinger([{ s: 'orch', ch: 'brass' }], 1);
    } else if (ev.t === 'score' && !ev.shot.dunk) this.end(g, 0, 'NOT A DUNK', 'judges want a dunk');
    else if (ev.t === 'lost') this.end(g, 0, 'MISSED', 'keep the ball all the way to the rim');
  }
  update(g: Game, dt: number) {
    if (this.over) return;
    if (this.live) {
      const before = Math.ceil(this.t);
      this.t = Math.max(0, this.t - dt);
      if (Math.ceil(this.t) !== before) this.draw();
      if (this.t <= 0 && g.human.state !== 'dunk') this.end(g, 0, 'TIME', 'no dunk');
      return;
    }
    if ((this.nextT -= dt) > 0) return;
    if (this.attempt >= 3) {
      this.over = true;
      const best = setBest('dunk', this.court, this.total);
      this.onDone({ kind: 'dunk', score: this.total, best, detail: this.cards.join(' + ') });
      return;
    }
    g.respawn();
    this.live = true; this.t = 15;
    this.draw();
  }
  dispose() { this.el.remove(); }
}

export interface ChallengeResult { kind: 'attack' | 'dunk'; score: number; best: boolean; detail: string }
