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
  private meter: HTMLElement; private meterFill: HTMLElement;
  private tricks: HTMLElement;
  private comboEl: HTMLElement;
  private announceEl: HTMLElement;
  private hint: HTMLElement;
  private track: HTMLElement;
  private callout: HTMLElement;
  private lastA = -1; private lastB = -1;
  private board: HTMLElement;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'hud hidden', parent);
    const board = el('div', 'scoreboard', this.root);
    this.board = board;
    const ta = el('div', 'team team-a', board);
    el('div', 'tname', ta, COLORS.teamA.short);
    this.scoreA = el('div', 'tscore', ta, '0');
    this.possA = el('div', 'poss', ta, '●');
    const mid = el('div', 'clockbox', board);
    this.clock = el('div', 'clock', mid, '3:00');
    this.shot = el('div', 'shotclock', mid, '20');
    const tb = el('div', 'team team-b', board);
    this.possB = el('div', 'poss', tb, '●');
    this.scoreB = el('div', 'tscore', tb, '0');
    el('div', 'tname', tb, COLORS.teamB.short);

    const meters = el('div', 'meters', this.root);
    const bm = el('div', 'meter boost', meters);
    el('div', 'mlabel', bm, 'BOOST');
    const bt = el('div', 'mtrack', bm);
    this.boostFill = el('div', 'mfill', bt);
    const fm = el('div', 'meter funk', meters);
    this.funkLabel = el('div', 'mlabel', fm, 'FUNK');
    const ft = el('div', 'mtrack', fm);
    this.funkFill = el('div', 'mfill', ft);

    this.meter = el('div', 'shotmeter hidden', this.root);
    const mt = el('div', 'smtrack', this.meter);
    const sweet = el('div', 'smsweet', mt);
    sweet.style.bottom = `${(SHOT_SWEET - SHOT_PERFECT_WIN) * 100 / 1.15}%`;
    sweet.style.height = `${(SHOT_PERFECT_WIN * 2) * 100 / 1.15}%`;
    this.meterFill = el('div', 'smfill', mt);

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
  shotMeter(x: number, y: number, charge: number | null) {
    if (charge === null) { this.meter.classList.add('hidden'); return; }
    this.meter.classList.remove('hidden');
    this.meter.style.transform = `translate(${x + 40}px, ${y - 60}px)`;
    this.meterFill.style.height = `${Math.min(1, charge / 1.15) * 100}%`;
    const err = Math.abs(charge - SHOT_SWEET);
    this.meterFill.classList.toggle('perfect', err < SHOT_PERFECT_WIN);
  }

  trick(text: string, pts: number) {
    const t = el('div', 'trick', this.tricks, `${text}${pts > 0 ? ` <b>+${pts}</b>` : ''}`);
    while (this.tricks.children.length > 4) this.tricks.firstChild!.remove();
    setTimeout(() => t.remove(), 1600);
  }

  combo(names: string[], total: number) {
    if (total <= 0) return;
    this.comboEl.innerHTML = `<div class="cnames">${names.slice(-4).join(' + ')}</div><div class="ctotal">${names.length > 1 ? `${names.length}x COMBO ` : ''}${total}</div>`;
    this.bump(this.comboEl);
  }

  announce(text: string, color = '#ffd400', sub = '') {
    this.announceEl.innerHTML = `<div class="atext" style="--c:${color}">${text}</div>${sub ? `<div class="asub">${sub}</div>` : ''}`;
    this.announceEl.classList.remove('go');
    void this.announceEl.offsetWidth;
    this.announceEl.classList.add('go');
  }

  /** small text near the top, e.g. "PASS!" calls */
  call(text: string) {
    this.callout.textContent = text;
    this.callout.classList.remove('go');
    void this.callout.offsetWidth;
    this.callout.classList.add('go');
  }

  setHint(html: string) { this.hint.innerHTML = html; }
  nowPlaying(title: string, artist: string) {
    this.track.innerHTML = `<span>♪</span> ${title} <i>— ${artist}</i>`;
    this.track.classList.remove('go');
    void this.track.offsetWidth;
    this.track.classList.add('go');
  }
}
