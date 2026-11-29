import type { Game } from '../game/game';
import type { Device } from '../core/input';

// First-match coaching: one short, context-triggered tip at a time on the bottom line, each shown
// once (remembered per browser). Replaces the old always-on control strip.

interface Tip { id: string; when: (g: Game) => boolean; text: Record<Device, string> }

const TIPS: Tip[] = [
  { id: 'move', when: (g) => g.state === 'play' && g.time > 1,
    text: { keyboard: 'WASD to skate · SPACE jump · SHIFT boost', gamepad: 'Left stick to skate · A jump · RT boost', touch: 'Drag on the left to skate · JUMP · BOOST' } },
  { id: 'shoot', when: (g) => g.ball.owner === g.human,
    text: { keyboard: 'Hold J (or click), release on the line to shoot · near the rim it dunks', gamepad: 'Hold X, release on the line to shoot · near the rim it dunks', touch: 'Hold SHOOT, release on the line · near the rim it dunks' } },
  { id: 'defend', when: (g) => !!g.ball.owner && g.ball.owner.team !== g.human.team && g.state === 'play',
    text: { keyboard: 'No ball? J (or click) BLOCKS · E / L steals', gamepad: 'No ball? X BLOCKS · Y steals', touch: 'No ball? BLOCK swats shots · STEAL swipes' } },
  { id: 'pass', when: (g) => g.ball.owner === g.human && g.time > 20,
    text: { keyboard: 'K (or right-click) passes · fly at the rim and a teammate lobs an alley-oop', gamepad: 'B passes · fly at the rim and a teammate lobs an alley-oop', touch: 'PASS · fly at the rim and a teammate lobs an alley-oop' } },
  { id: 'air', when: (g) => g.human.state === 'air' && g.human.airTime > 0.4,
    text: { keyboard: 'Q / U spins in the air · land straight or you bail', gamepad: 'LB / RB spins in the air · land straight or you bail', touch: 'TRICK spins in the air · land straight or you bail' } },
  { id: 'style', when: (g) => g.human.state === 'grind' || g.human.state === 'wall',
    text: { keyboard: 'Grinds, wall rides and spins fill BOOST and FUNK', gamepad: 'Grinds, wall rides and spins fill BOOST and FUNK', touch: 'Grinds, wall rides and spins fill BOOST and FUNK' } },
];

const KEY = 'tsr.coach.seen';
const SHOW_FOR = 4.5;

export class Coach {
  private seen: Set<string>;
  private cur: Tip | null = null;
  private t = 0;
  private gap = 0;
  constructor(private show: (text: string) => void) {
    let seen: string[] = [];
    try { seen = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { /* private mode */ }
    this.seen = new Set(seen);
  }
  get done() { return TIPS.every((t) => this.seen.has(t.id)); }
  reset() { this.seen.clear(); this.save(); }
  private save() { try { localStorage.setItem(KEY, JSON.stringify([...this.seen])); } catch { /* ignore */ } }

  start() { this.cur = null; this.t = 0; this.gap = 2; this.show(''); }

  update(dt: number, g: Game, device: Device) {
    if (this.cur) {
      this.t += dt;
      if (this.t > SHOW_FOR) { this.seen.add(this.cur.id); this.save(); this.cur = null; this.gap = 3; this.show(''); }
      return;
    }
    if ((this.gap -= dt) > 0) return;
    const tip = TIPS.find((t) => !this.seen.has(t.id) && t.when(g));
    if (!tip) return;
    this.cur = tip; this.t = 0;
    this.show(tip.text[device]);
  }
}
