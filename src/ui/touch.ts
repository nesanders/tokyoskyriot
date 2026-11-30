import type { Input, Action } from '../core/input';

/** On-screen controls: floating stick on the left, action buttons on the right, drag-to-look. */
export class TouchControls {
  private shootBtn: HTMLElement | null = null;
  private shootMode = '';
  /** SHOOT doubles as BLOCK when you don't have the ball. */
  setShootLabel(hasBall: boolean) {
    const m = hasBall ? 'SHOOT' : 'BLOCK';
    if (m !== this.shootMode && this.shootBtn) { this.shootMode = m; this.shootBtn.textContent = m; }
  }

  root: HTMLElement;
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

    const btns: [Action, string, string][] = [
      ['jump', 'JUMP', 'b-jump'], ['shoot', 'SHOOT', 'b-shoot'], ['pass', 'PASS', 'b-pass'],
      ['steal', 'STEAL', 'b-steal'], ['boost', 'BOOST', 'b-boost'], ['trick', 'TRICK', 'b-trick'], ['track', 'BALL', 'b-track'], ['pause', 'II', 'b-pause'],
    ];
    for (const [a, label, cls] of btns) {
      const b = document.createElement('div');
      b.className = `tbtn ${cls}`;
      b.textContent = label;
      if (a === 'shoot') this.shootBtn = b;
      const on = (e: TouchEvent) => { e.preventDefault(); e.stopPropagation(); this.input.setTouchButton(a, true); b.classList.add('on'); };
      const off = (e: TouchEvent) => { e.preventDefault(); this.input.setTouchButton(a, false); b.classList.remove('on'); };
      b.addEventListener('touchstart', on, { passive: false });
      b.addEventListener('touchend', off, { passive: false });
      b.addEventListener('touchcancel', off, { passive: false });
      this.root.appendChild(b);
    }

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
}
