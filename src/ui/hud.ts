import * as THREE from 'three';
import { COLORS } from '../config';
import { SHOT_SWEET, SHOT_PERFECT_WIN } from '../game/skater';

const el = (tag: string, cls: string, parent?: HTMLElement, html = '') => {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent?.appendChild(e);
  return e;
};

export class HUD {
  root: HTMLElement;
  private scoreA: HTMLElement; private scoreB: HTMLElement;
  private clock: HTMLElement; private shot: HTMLElement;
  private possA: HTMLElement; private possB: HTMLElement;
  private boostFill: HTMLElement; private funkFill: HTMLElement; private funkLabel: HTMLElement;
  private meter: HTMLElement; private meterFill: HTMLElement; private sweet!: HTMLElement; private sweetWin = 0;
  private tricks: HTMLElement;
  private comboEl: HTMLElement;
  private announceEl: HTMLElement;
  private hint: HTMLElement;
  private track: HTMLElement;
  private callout: HTMLElement;
  private lastA = -1; private lastB = -1;
  private board: HTMLElement;
  private nameA!: HTMLElement; private nameB!: HTMLElement;
  private ptr!: HTMLElement;
  private bankEl!: HTMLElement; private bankN = -2;
  private powerEl: HTMLElement; private powerFill: HTMLElement; private powerName: HTMLElement;

  /** Re-label and re-colour the scoreboard for the crews in this match. */
  setTeams() {
    this.nameA.textContent = COLORS.teamA.short;
    this.nameB.textContent = COLORS.teamB.short;
    this.root.style.setProperty('--teamA', COLORS.teamA.css);
    this.root.style.setProperty('--teamB', COLORS.teamB.css);
  }

  constructor(parent: HTMLElement) {
    this.root = el('div', 'hud hidden', parent);
    const board = el('div', 'scoreboard', this.root);
    this.board = board;
    const ta = el('div', 'team team-a', board);
    this.nameA = el('div', 'tname', ta, COLORS.teamA.short);
    this.scoreA = el('div', 'tscore', ta, '0');
    this.possA = el('div', 'poss', ta, '●');
    const mid = el('div', 'clockbox', board);
    this.clock = el('div', 'clock', mid, '3:00');
    this.shot = el('div', 'shotclock', mid, '20');
    const tb = el('div', 'team team-b', board);
    this.possB = el('div', 'poss', tb, '●');
    this.scoreB = el('div', 'tscore', tb, '0');
    this.nameB = el('div', 'tname', tb, COLORS.teamB.short);

    const meters = el('div', 'meters', this.root);
    const bm = el('div', 'meter boost', meters);
    el('div', 'mlabel', bm, 'BOOST');
    const bt = el('div', 'mtrack', bm);
    this.boostFill = el('div', 'mfill', bt);
    const fm = el('div', 'meter funk', meters);
    this.funkLabel = el('div', 'mlabel', fm, 'FUNK');
    const ft = el('div', 'mtrack', fm);
    this.funkFill = el('div', 'mfill', ft);

    this.bankEl = el('div', 'bank hidden', meters);
    this.ptr = el('div', 'ballptr hidden', this.root, '<i></i><b>●</b>');
    this.meter = el('div', 'shotmeter hidden', this.root);
    const mt = el('div', 'smtrack', this.meter);
    const sweet = this.sweet = el('div', 'smsweet', mt);
    sweet.style.bottom = `${(SHOT_SWEET - SHOT_PERFECT_WIN) * 100 / 1.15}%`;
    sweet.style.height = `${(SHOT_PERFECT_WIN * 2) * 100 / 1.15}%`;
    this.meterFill = el('div', 'smfill', mt);

    this.powerEl = el('div', 'power hidden', this.root);
    this.powerName = el('div', 'pname', this.powerEl);
    const pt = el('div', 'ptrack', this.powerEl);
    this.powerFill = el('div', 'pfill', pt);
    this.tricks = el('div', 'tricks', this.root);
    this.comboEl = el('div', 'combo', this.root);
    this.announceEl = el('div', 'announce', this.root);
    this.callout = el('div', 'callout', this.root);
    this.hint = el('div', 'hint', this.root);
    this.track = el('div', 'nowplaying', this.root);
  }

  show(on: boolean, scoreboard = true) { this.root.classList.toggle('hidden', !on); this.board.classList.toggle('hidden', !scoreboard); }

  setScore(a: number, b: number) {
    if (a !== this.lastA) { this.scoreA.textContent = String(a); this.bump(this.scoreA); this.lastA = a; }
    if (b !== this.lastB) { this.scoreB.textContent = String(b); this.bump(this.scoreB); this.lastB = b; }
  }
  private bump(e: HTMLElement) { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }

  setClock(t: number, overtime = false) {
    const s = Math.max(0, Math.ceil(t));
    this.clock.textContent = overtime ? 'OT' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    this.clock.classList.toggle('low', !overtime && t < 15);
  }
  setShotClock(t: number | null) {
    if (t === null) { this.shot.textContent = '--'; this.shot.classList.remove('low'); return; }
    this.shot.textContent = String(Math.max(0, Math.ceil(t)));
    this.shot.classList.toggle('low', t < 5);
  }
  /** show a power-up badge; `frac` (0..1) drives the timer bar */
  power(type: string | null, color = 0xffffff, frac = 1) {
    if (!type) { this.powerEl.classList.add('hidden'); return; }
    this.powerEl.classList.remove('hidden');
    if (this.powerName.textContent !== type) { this.powerName.textContent = type; this.bump(this.powerEl); }
    this.powerEl.style.setProperty('--pc', '#' + new THREE.Color(color).getHexString());
    this.powerFill.style.transform = `scaleX(${Math.max(0, Math.min(1, frac))})`;
  }
  setPossession(team: number) {
    this.possA.classList.toggle('on', team === 0);
    this.possB.classList.toggle('on', team === 1);
  }
  setMeters(boost: number, funk: number) {
    this.boostFill.style.transform = `scaleX(${boost})`;
    this.funkFill.style.transform = `scaleX(${funk})`;
    const full = funk >= 1;
    this.funkLabel.textContent = full ? 'FUNK READY!' : 'FUNK';
    this.funkFill.parentElement!.parentElement!.classList.toggle('ready', full);
  }
  /** Edge-of-screen arrow toward an off-screen ball, coloured by who has it (null hides it). */
  ballPointer(x: number, y: number, ang: number, color: string | null) {
    this.ptr.classList.toggle('hidden', !color);
    if (!color) return;
    this.ptr.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
    this.ptr.style.setProperty('--c', color);
    this.ptr.style.setProperty('--a', `${ang.toFixed(3)}rad`);
  }
  /** Style bank while you carry the ball: trick count and the bonus it's worth (-1 hides it). */
  setBank(n: number, bonus: (n: number) => number) {
    if (n === this.bankN) return;
    const grew = n > this.bankN && this.bankN >= 0;
    this.bankN = n;
    this.bankEl.classList.toggle('hidden', n < 0);
    if (n < 0) return;
    const b = bonus(n), next = [2, 4, 6].find((k) => k > n);
    this.bankEl.innerHTML = `<b>STYLE BANK</b> ${n} TRICK${n === 1 ? '' : 'S'}${b ? ` <i>+${b} PTS</i>` : ''}${next ? `<u>${next - n} more for +${b + 1}</u>` : ''}`;
    this.bankEl.classList.toggle('paid', b > 0);
    if (grew) this.bump(this.bankEl);
  }
  shotMeter(x: number, y: number, charge: number | null, win = SHOT_PERFECT_WIN) {
    if (charge === null) { this.meter.classList.add('hidden'); return; }
    this.meter.classList.remove('hidden');
    if (win !== this.sweetWin) {
      this.sweetWin = win;
      this.sweet.style.bottom = `${(SHOT_SWEET - win) * 100 / 1.15}%`;
      this.sweet.style.height = `${(win * 2) * 100 / 1.15}%`;
    }
    this.meter.style.transform = `translate(${x + 40}px, ${y - 60}px)`;
    this.meterFill.style.height = `${Math.min(1, charge / 1.15) * 100}%`;
    const err = Math.abs(charge - SHOT_SWEET);
    this.meterFill.classList.toggle('perfect', err < win);
  }

  /** The latest trick only: one line that replaces itself, not a scrolling feed. */
  trick(text: string, _pts: number) {
    this.tricks.innerHTML = '';
    const t = el('div', 'trick', this.tricks, text);
    setTimeout(() => t.remove(), 1400);
  }

  /** Banked combo: just the total (and the chain length). */
  combo(names: string[], total: number) {
    if (total <= 0) return;
    this.tricks.innerHTML = '';
    this.comboEl.innerHTML = `<div class="ctotal">${names.length > 1 ? `${names.length}x COMBO ` : ''}${total}</div>`;
    this.bump(this.comboEl);
  }

  // One message at a time. Banners (announce) outrank calls; a banner only replaces a showing
  // banner of equal or lower priority. Priorities: 3 score / match flow, 2 big defensive plays,
  // 1 meter news (FUNK READY). Calls: 1 your own action, 0 ambient news.
  private bannerUntil = 0; private bannerPrio = -1;
  private callUntil = 0; private callPrio = -1;

  announce(text: string, color = '#ffd400', sub = '', prio = 3) {
    const now = performance.now();
    if (now < this.bannerUntil && prio < this.bannerPrio) return;
    this.bannerUntil = now + 1500; this.bannerPrio = prio;
    this.announceEl.innerHTML = `<div class="atext" style="--c:${color}">${text}</div>${sub ? `<div class="asub">${sub}</div>` : ''}`;
    this.announceEl.classList.remove('go');
    void this.announceEl.offsetWidth;
    this.announceEl.classList.add('go');
    this.callout.classList.remove('go');
    this.callUntil = 0;
  }

  /** small text near the top, e.g. shot feedback. Dropped while a banner is up. */
  call(text: string, prio = 0) {
    const now = performance.now();
    if (now < this.bannerUntil) return;
    if (now < this.callUntil && prio < this.callPrio) return;
    this.callUntil = now + 900; this.callPrio = prio;
    this.callout.textContent = text;
    this.callout.classList.remove('go');
    void this.callout.offsetWidth;
    this.callout.classList.add('go');
  }

  setHint(html: string) { this.hint.innerHTML = html; }

  private rpl: HTMLElement | null = null;
  /** instant-replay presentation: letterbox, REPLAY tag, skip hint; everything but the score hidden */
  replay(on: boolean) {
    if (!this.rpl) {
      this.rpl = el('div', 'rpl', this.root, '<div class="lb t"></div><div class="lb b"></div><div class="rtag"><i></i>REPLAY</div><div class="rskip">any button to skip</div>');
    }
    this.root.classList.toggle('replay', on);
  }
  nowPlaying(title: string, artist: string) {
    this.track.innerHTML = `<span>♪</span> ${title} <i>— ${artist}</i>`;
    this.track.classList.remove('go');
    void this.track.offsetWidth;
    this.track.classList.add('go');
  }
}
