import type { Game } from '../game/game';
import { keysFor, type Device, type KeyLayout } from '../core/input';

// First-match coaching: one short, context-triggered tip at a time on the bottom line, each shown
// once (remembered per browser). Replaces the old always-on control strip.

type Txt = string | ((L: KeyLayout) => string);
interface Tip { id: string; when: (g: Game) => boolean; text: Record<Device, Txt> }
const K = (L: KeyLayout, a: Parameters<typeof keysFor>[1]) => keysFor(L, a).join(' / ');

const TIPS: Tip[] = [
  { id: 'move', when: (g) => g.state === 'play' && g.time > 1,
    text: { keyboard: (L) => `${K(L, 'move')} to skate · ${K(L, 'jump')} jump · ${K(L, 'boost')} boost`, gamepad: 'Left stick to skate · A jump · RT boost', touch: 'Drag on the left to skate · JUMP · BOOST' } },
  { id: 'shoot', when: (g) => g.ball.owner === g.human,
    text: { keyboard: (L) => `Hold ${K(L, 'shoot')}${L.mouse ? ' (or click)' : ''}, release on the line to shoot · near the rim it dunks`, gamepad: 'Hold X, release on the line to shoot · near the rim it dunks', touch: 'Hold SHOOT, release on the line · near the rim it dunks' } },
  { id: 'defend', when: (g) => !!g.ball.owner && g.ball.owner.team !== g.human.team && g.state === 'play',
    text: { keyboard: (L) => `Hold ${K(L, 'track')} to chase the ball and guard the carrier · ${K(L, 'shoot')}${L.mouse ? ' (or click)' : ''} BLOCKS · ${K(L, 'pass')}${L.mouse ? ' (or right-click)' : ''} steals`, gamepad: 'Hold RB to chase the ball and guard the carrier · X BLOCKS · B steals', touch: 'Hold BALL to chase and guard · BLOCK swats shots · STEAL swipes' } },
  { id: 'pass', when: (g) => g.ball.owner === g.human && g.time > 20,
    text: { keyboard: (L) => `${K(L, 'pass')}${L.mouse ? ' (or right-click)' : ''} passes · fly at the rim and a teammate lobs an alley-oop`, gamepad: 'B passes · fly at the rim and a teammate lobs an alley-oop', touch: 'PASS · fly at the rim and a teammate lobs an alley-oop' } },
  { id: 'bank', when: (g) => g.ball.owner === g.human && g.human.bankNow() >= 1,
    text: { keyboard: 'Tricks with the ball go in your STYLE BANK · score with 2+ banked for bonus points', gamepad: 'Tricks with the ball go in your STYLE BANK · score with 2+ banked for bonus points', touch: 'Tricks with the ball fill your STYLE BANK · score with 2+ for bonus points' } },
  { id: 'air', when: (g) => g.human.state === 'air' && g.human.airTime > 0.4,
    text: { keyboard: (L) => `${K(L, 'trick')} pulls a trick in the air · land straight or you bail`, gamepad: 'LB pulls a trick in the air · land straight or you bail', touch: 'TRICK pulls a trick in the air · land straight or you bail' } },
  { id: 'style', when: (g) => g.human.state === 'grind' || g.human.state === 'wall',
    text: { keyboard: 'Grinds, wall rides and spins fill BOOST and FUNK', gamepad: 'Grinds, wall rides and spins fill BOOST and FUNK', touch: 'Grinds, wall rides and spins fill BOOST and FUNK' } },
];

const KEY = 'tsr.coach.seen';
const SHOW_FOR = 4;
/** quiet time between tips, and how many one match may show: one thing to learn at a time */
const GAP = 25;
const PER_MATCH = 2;

export class Coach {
  private seen: Set<string>;
  private cur: Tip | null = null;
  private t = 0;
  private gap = 0;
  private shown = 0;
  constructor(private show: (text: string) => void, private enabled: () => boolean = () => true) {
    let seen: string[] = [];
    try { seen = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { /* private mode */ }
    this.seen = new Set(seen);
  }
  get done() { return TIPS.every((t) => this.seen.has(t.id)); }
  reset() { this.seen.clear(); this.save(); }
  private save() { try { localStorage.setItem(KEY, JSON.stringify([...this.seen])); } catch { /* ignore */ } }

  start() { this.cur = null; this.t = 0; this.gap = 4; this.shown = 0; this.show(''); }

  update(dt: number, g: Game, device: Device, layout: KeyLayout) {
    if (this.cur) {
      this.t += dt;
      if (this.t > SHOW_FOR || !this.enabled()) { this.seen.add(this.cur.id); this.save(); this.cur = null; this.gap = GAP; this.show(''); }
      return;
    }
    if (!this.enabled() || this.shown >= PER_MATCH || g.state !== 'play' || g.replay.playing) return;
    if ((this.gap -= dt) > 0) return;
    const tip = TIPS.find((t) => !this.seen.has(t.id) && t.when(g));
    if (!tip) return;
    this.cur = tip; this.t = 0; this.shown++;
    const t = tip.text[device];
    this.show(typeof t === 'function' ? t(layout) : t);
  }
}
