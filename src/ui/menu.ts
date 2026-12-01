import type { Frame } from '../core/input';

export interface MenuItem {
  label: string;
  action?: () => void;
  value?: () => string;
  change?: (dir: number) => void; // left/right for options
  focus?: () => void; // called when the item becomes selected
}

export interface MenuScreen {
  title: string;
  subtitle?: string;
  items: MenuItem[];
  footer?: string;
  cls?: string;
  back?: () => void;
  html?: string; // extra content (e.g. controls table)
  startAt?: number;
}

/** Keyboard / gamepad / pointer navigable menu with graffiti styling. */
export class Menu {
  root: HTMLElement;
  private screen: MenuScreen | null = null;
  private sel = 0;
  private prevY = 0; private prevX = 0;
  private repeatT = 0;
  private lockT = 0;
  onMove?: () => void;
  onSelect?: () => void;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'menu hidden';
    parent.appendChild(this.root);
  }

  get open() { return this.screen !== null; }

  show(s: MenuScreen) {
    this.screen = s;
    this.sel = s.startAt ?? 0;
    this.lockT = 0.3;
    this.render();
    this.lastFocus = -1;
    this.refresh();
    this.root.classList.remove('hidden');
  }

  hide() {
    this.screen = null;
    this.root.classList.add('hidden');
  }

  private render() {
    const s = this.screen!;
    this.root.className = `menu ${s.cls ?? ''}`;
    this.root.innerHTML = '';
    const panel = document.createElement('div');
    panel.className = 'mpanel';
    panel.innerHTML = `<div class="mtitle">${s.title}</div>${s.subtitle ? `<div class="msub">${s.subtitle}</div>` : ''}`;
    if (s.html) {
      const extra = document.createElement('div');
      extra.className = 'mextra';
      extra.innerHTML = s.html;
      panel.appendChild(extra);
    }
    const list = document.createElement('div');
    list.className = 'mlist';
    s.items.forEach((it, i) => {
      const row = document.createElement('div');
      row.className = `mitem${i === this.sel ? ' sel' : ''}`;
      row.innerHTML = it.value
        ? `<span class="ml">${it.label}</span><span class="mv"><i class="arr" data-d="-1">◀</i> ${it.value()} <i class="arr" data-d="1">▶</i></span>`
        : `<span class="ml">${it.label}</span>`;
      row.addEventListener('mouseenter', () => { if (this.sel !== i) { this.sel = i; this.refresh(); this.onMove?.(); } });
      row.addEventListener('click', (e) => {
        if (this.lockT > 0) return; // the tap that opened this screen must not also pick an item
        const d = (e.target as HTMLElement).dataset.d;
        this.sel = i;
        if (d && it.change) { it.change(parseInt(d, 10)); this.refresh(); this.onMove?.(); return; }
        this.activate();
      });
      list.appendChild(row);
    });
    panel.appendChild(list);
    if (s.footer) panel.insertAdjacentHTML('beforeend', `<div class="mfoot">${s.footer}</div>`);
    this.root.appendChild(panel);
  }

  private lastFocus = -1;
  refresh() {
    if (!this.screen) return;
    if (this.sel !== this.lastFocus) {
      this.lastFocus = this.sel; this.screen.items[this.sel]?.focus?.();
      (this.root.querySelectorAll('.mitem')[this.sel] as HTMLElement | undefined)?.scrollIntoView?.({ block: 'nearest' });
    }
    const rows = this.root.querySelectorAll('.mitem');
    rows.forEach((r, i) => {
      r.classList.toggle('sel', i === this.sel);
      const it = this.screen!.items[i];
      if (it.value) {
        const v = r.querySelector('.mv');
        if (v) v.innerHTML = `<i class="arr" data-d="-1">◀</i> ${it.value()} <i class="arr" data-d="1">▶</i>`;
      }
    });
  }

  private activate() {
    const it = this.screen?.items[this.sel];
    if (!it) return;
    if (it.action) { this.onSelect?.(); it.action(); }
    else if (it.change) { it.change(1); this.refresh(); this.onMove?.(); }
  }

  update(dt: number, f: Frame) {
    if (!this.screen) return;
    const s = this.screen;
    if (this.lockT > 0) { this.lockT -= dt; return; }
    const y = f.moveY > 0.5 ? 1 : f.moveY < -0.5 ? -1 : 0;
    const x = f.moveX > 0.5 ? 1 : f.moveX < -0.5 ? -1 : 0;
    this.repeatT -= dt;
    if (y !== 0 && (y !== this.prevY || this.repeatT <= 0)) {
      this.sel = (this.sel - y + s.items.length) % s.items.length;
      this.repeatT = y !== this.prevY ? 0.35 : 0.12;
      this.refresh();
      this.onMove?.();
    }
    if (x !== 0 && x !== this.prevX) {
      const it = s.items[this.sel];
      if (it.change) { it.change(x); this.refresh(); this.onMove?.(); }
    }
    this.prevY = y; this.prevX = x;
    if (f.pressed.confirm || f.pressed.shoot) this.activate();
    else if ((f.pressed.back || f.pressed.pass) && s.back) { this.onSelect?.(); s.back(); }
  }
}
