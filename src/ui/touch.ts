import type { Input, Action } from '../core/input';

/** On-screen controls: floating stick on the left, action buttons on the right, drag-to-look. */
export class TouchControls {
  private shootBtn: HTMLElement | null = null;
  private passBtn: HTMLElement | null = null;
  private mode = '';
  /** SHOOT and PASS change with possession: SHOOT / PASS with the ball, BLOCK / CALL when a
   *  teammate has it, BLOCK / STEAL otherwise. */
  setPossession(p: 'me' | 'team' | 'them') {
    if (p === this.mode || !this.shootBtn || !this.passBtn) return;
    this.mode = p;
    this.shootBtn.textContent = p === 'me' ? 'SHOOT' : 'BLOCK';
    this.passBtn.textContent = p === 'me' ? 'PASS' : p === 'team' ? 'CALL' : 'STEAL';
    this.passBtn.classList.toggle('def', p === 'them');
  }

  root: HTMLElement;
  private cluster!: HTMLElement;
  private photoCluster!: HTMLElement;
  private photoTop!: HTMLElement;
  private scrubBtns: HTMLElement[] = [];
  private pauseBtn!: HTMLElement;
  /** photo mode: -1 / 0 / 1 while a scrub button is held */
  photoScrub = 0;
  onMarkers: (() => void) | null = null;
  /** photo mode SNAP, called from touchend so the share sheet gets the tap's user activation */
  onSnap: (() => void) | null = null;
  photoOn = false;
  private stick: HTMLElement;
  private knob: HTMLElement;
  private stickId: number | null = null;
  private camId: number | null = null;
  private origin = { x: 0, y: 0 };
  private camLast = { x: 0, y: 0 };

  constructor(parent: HTMLElement, private input: Input) {
    this.root = document.createElement('div');
    this.root.className = 'touch hidden';
    parent.appendChild(this.root);
    const zone = document.createElement('div');
    zone.className = 'tzone';
    this.root.appendChild(zone);
    this.stick = document.createElement('div');
    this.stick.className = 'tstick';
    this.knob = document.createElement('div');
    this.knob.className = 'tknob';
    this.stick.appendChild(this.knob);
    this.root.appendChild(this.stick);

    // Right thumb: a radial cluster. JUMP sits big in the middle where the thumb rests; the other
    // actions ring it, the most used (BALL, SHOOT/BLOCK) biggest and on the easiest reach (up and
    // up-left). Coordinates are offsets from the cluster centre at scale 1, in px.
    // scale with the short side of the screen: phones ~1, tablets bigger
    const fit = () => this.root.style.setProperty('--s', String(Math.min(1.25, Math.max(0.78, Math.min(innerWidth, innerHeight) / 400))));
    fit();
    addEventListener('resize', fit);
    this.cluster = this.buildCluster([
      ['jump', 'JUMP', 'b-jump', 0, 0, 104],
      ['track', 'BALL', 'b-track', 0, -102, 80],
      ['shoot', 'SHOOT', 'b-shoot', -76, -68, 84],
      ['pass', 'PASS', 'b-pass', -106, 10, 74],
      ['boost', 'BOOST', 'b-boost', -72, 80, 64],
      ['trick', 'TRICK', 'b-trick', 80, -60, 66],
    ]);
    this.shootBtn = this.cluster.querySelector('.b-shoot');
    this.passBtn = this.cluster.querySelector('.b-pass');
    // photo mode: the same stick and drag-to-look, with camera buttons in place of the actions
    this.photoCluster = this.buildCluster([
      ['shoot', 'SNAP', 'b-snap', 0, 0, 100],
      ['pass', 'FILTER', 'b-pass', 0, -100, 66],
      ['jump', 'UP', 'b-boost', 80, -58, 58],
      ['boost', 'DOWN', 'b-boost', 80, 58, 58],
      ['track', 'ZOOM +', 'b-trick', -82, -58, 58], // narrower field of view
      ['trick', 'ZOOM −', 'b-trick', -82, 58, 58],
    ]);
    this.photoCluster.classList.add('hidden');
    // top row in photo mode: scrub back / forward (hold), markers, reset
    this.photoTop = document.createElement('div');
    this.photoTop.className = 'ptop hidden';
    const top = (label: string, down: () => void, up?: () => void) => {
      const b = document.createElement('div');
      b.className = 'tbtn';
      b.textContent = label;
      b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('on'); down(); navigator.vibrate?.(8); }, { passive: false });
      const off = (e: TouchEvent) => { e.preventDefault(); b.classList.remove('on'); up?.(); };
      b.addEventListener('touchend', off, { passive: false });
      b.addEventListener('touchcancel', off, { passive: false });
      this.photoTop.appendChild(b);
      return b;
    };
    this.scrubBtns = [
      top('◀◀', () => { this.photoScrub = -1; }, () => { this.photoScrub = 0; }),
      top('▶▶', () => { this.photoScrub = 1; }, () => { this.photoScrub = 0; }),
    ];
    top('MARKERS', () => this.onMarkers?.());
    top('RESET', () => this.input.setTouchButton('camReset', true), () => this.input.setTouchButton('camReset', false));
    this.root.appendChild(this.photoTop);

    const pause = document.createElement('div');
    pause.className = 'tbtn b-pause';
    pause.textContent = 'II';
    this.pauseBtn = pause;
    pause.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); this.input.setTouchButton('pause', true); }, { passive: false });
    const unpause = (e: TouchEvent) => { e.preventDefault(); this.input.setTouchButton('pause', false); };
    pause.addEventListener('touchend', unpause, { passive: false });
    pause.addEventListener('touchcancel', unpause, { passive: false });
    this.root.appendChild(pause);

    zone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.clientX < innerWidth * 0.45 && this.stickId === null) {
          this.stickId = t.identifier;
          this.origin = { x: t.clientX, y: t.clientY };
          this.stick.style.left = `${t.clientX}px`;
          this.stick.style.top = `${t.clientY}px`;
          this.stick.classList.add('on');
          this.knob.style.transform = 'translate(-50%,-50%)';
        } else if (this.camId === null) {
          this.camId = t.identifier;
          this.camLast = { x: t.clientX, y: t.clientY };
        }
      }
    }, { passive: false });
    zone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.stickId) {
          const R = 60;
          let dx = t.clientX - this.origin.x, dy = t.clientY - this.origin.y;
          const l = Math.hypot(dx, dy);
          if (l > R) { dx *= R / l; dy *= R / l; }
          this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
          this.input.setTouchMove(dx / R, -dy / R);
        } else if (t.identifier === this.camId) {
          this.input.addTouchCam((t.clientX - this.camLast.x) * 0.006, (t.clientY - this.camLast.y) * 0.004);
          this.camLast = { x: t.clientX, y: t.clientY };
        }
      }
    }, { passive: false });
    const end = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.stickId) {
          this.stickId = null;
          this.input.setTouchMove(0, 0);
          this.stick.classList.remove('on');
        } else if (t.identifier === this.camId) this.camId = null;
      }
    };
    zone.addEventListener('touchend', end);
    zone.addEventListener('touchcancel', end);
  }

  show(on: boolean) { this.root.classList.toggle('hidden', !on); }

  /** swap the action buttons for the photo-mode camera buttons (scrub only when a replay buffer exists) */
  setPhoto(on: boolean, scrub = false) {
    this.cluster.classList.toggle('hidden', on);
    this.photoCluster.classList.toggle('hidden', !on);
    this.photoTop.classList.toggle('hidden', !on);
    for (const b of this.scrubBtns) b.style.display = scrub ? '' : 'none';
    this.pauseBtn.textContent = on ? '✕' : 'II';
    this.photoScrub = 0;
    this.photoOn = on;
    for (const a of ['jump', 'shoot', 'pass', 'boost', 'trick', 'track', 'camReset'] as Action[]) this.input.setTouchButton(a, false);
    for (const b of this.root.querySelectorAll('.tbtn.on')) b.classList.remove('on');
  }

  /** Right thumb: a radial cluster of buttons; slide between them without lifting. Offsets in px at scale 1. */
  private buildCluster(btns: [Action, string, string, number, number, number][]) {
    const cluster = document.createElement('div');
    cluster.className = 'tcluster';
    this.root.appendChild(cluster);
    const ring = document.createElement('div');
    ring.className = 'tring';
    cluster.appendChild(ring);
    const press = (b: HTMLElement, on: boolean) => {
      this.input.setTouchButton(b.dataset.a as Action, on);
      b.classList.toggle('on', on);
      if (on) navigator.vibrate?.(8);
    };
    for (const [a, label, cls, x, y, d] of btns) {
      const b = document.createElement('div');
      b.className = `tbtn ${cls}`;
      b.textContent = label;
      b.dataset.a = a;
      b.style.cssText = `--x:${x};--y:${y};--d:${d}`;
      cluster.appendChild(b);
    }
    // each finger holds at most one button; sliding onto another button swaps to it
    const held = new Map<number, HTMLElement>();
    const under = (t: Touch) => {
      const el = document.elementFromPoint(t.clientX, t.clientY) as HTMLElement | null;
      const b = el?.closest('.tcluster .tbtn') as HTMLElement | null;
      return b && cluster.contains(b) ? b : null;
    };
    cluster.addEventListener('touchstart', (e) => {
      e.preventDefault(); e.stopPropagation();
      for (const t of Array.from(e.changedTouches)) {
        const b = under(t);
        if (b) { held.set(t.identifier, b); press(b, true); }
      }
    }, { passive: false });
    cluster.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        const cur = held.get(t.identifier), b = under(t);
        if (!cur || !b || b === cur) continue;
        press(cur, false); held.set(t.identifier, b); press(b, true);
      }
    }, { passive: false });
    const release = (e: TouchEvent) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        const b = held.get(t.identifier);
        if (b) { press(b, false); held.delete(t.identifier); if (e.type === 'touchend' && b.classList.contains('b-snap')) this.onSnap?.(); }
      }
    };
    cluster.addEventListener('touchend', release, { passive: false });
    cluster.addEventListener('touchcancel', release, { passive: false });
    return cluster;
  }
}
