import * as THREE from 'three';
import { toon, inked } from '../render/toon';
import { canvas, toTexture, FONT_BLOCK, FONT_TAG, graffitiPiece } from '../render/textures';
import { COLORS } from '../config';
import type { Skater } from '../game/skater';

// Things in the arena you interact with: boost rings, launch pads, power-ups,
// graffiti tag spots and patrol drones. Pure state + visuals; the Game applies effects.

export type PowerType = 'TURBO' | 'MAGNET' | 'FUNK' | 'QUAKE';
export const POWER_COLORS: Record<PowerType, number> = { TURBO: 0x1ee3ff, MAGNET: 0xff2e88, FUNK: 0xc06bff, QUAKE: 0xff8a1a };
const POWER_TYPES: PowerType[] = ['TURBO', 'MAGNET', 'FUNK', 'QUAKE'];

export interface InteractHooks {
  boost(s: Skater, at: THREE.Vector3): void;
  launch(s: Skater, at: THREE.Vector3): void;
  power(s: Skater, type: PowerType, at: THREE.Vector3): void;
  tag(spot: TagSpot, s: Skater): void;
  droneHit(s: Skater, dir: THREE.Vector3): void;
  canAct(): boolean;
}

const glow = (c: number, k = 1.6) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: false });

function badge(text: string, color: number, sub = ''): THREE.CanvasTexture {
  const [c, x] = canvas(256, 256);
  const col = '#' + new THREE.Color(color).getHexString();
  x.fillStyle = '#14082b';
  x.beginPath(); x.arc(128, 128, 118, 0, Math.PI * 2); x.fill();
  x.strokeStyle = col; x.lineWidth = 16;
  x.beginPath(); x.arc(128, 128, 104, 0, Math.PI * 2); x.stroke();
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `${text.length > 2 ? 50 : 110}px ${FONT_BLOCK}`;
  x.fillStyle = col; x.fillText(text, 128, sub ? 112 : 132);
  if (sub) { x.font = `30px ${FONT_TAG}`; x.fillStyle = '#fffbe0'; x.fillText(sub, 128, 178); }
  return toTexture(c);
}

// ---------------------------------------------------------------------------

export class BoostRing {
  readonly mesh = new THREE.Group();
  private chev: THREE.Mesh;
  constructor(public pos: THREE.Vector3, public r = 1.35) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.18, r, 32).rotateX(-Math.PI / 2), glow(0x1ee3ff, 1.8));
    ring.position.y = 0.035;
    const [c, x] = canvas(128, 128);
    x.fillStyle = '#ffffff';
    for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(30, 20 + i * 34); x.lineTo(64, 44 + i * 34); x.lineTo(98, 20 + i * 34); x.lineTo(98, 36 + i * 34); x.lineTo(64, 60 + i * 34); x.lineTo(30, 36 + i * 34); x.fill(); }
    this.chev = new THREE.Mesh(new THREE.CircleGeometry(r - 0.25, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: toTexture(c), transparent: true, color: new THREE.Color(0xffd400).multiplyScalar(1.5), toneMapped: false, depthWrite: false }));
    this.chev.position.y = 0.04;
    this.mesh.add(ring, this.chev);
    this.mesh.position.copy(pos);
  }
  update(t: number) { this.chev.rotation.y = t * 2.5; }
}

export class LaunchPad {
  readonly mesh = new THREE.Group();
  private top: THREE.Mesh;
  private bounceT = 9;
  constructor(public pos: THREE.Vector3, public r = 1.1) {
    const base = inked(new THREE.CylinderGeometry(r, r + 0.15, 0.22, 16), toon(0x2a1a6e, { bands: 3 }), 0.03);
    base.position.y = 0.11;
    this.top = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.15, r - 0.15, 0.08, 16), glow(0xff2e88, 1.7));
    this.top.position.y = 0.25;
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.5, 4), glow(0xffd400, 1.6));
    arrow.position.y = 0.75;
    arrow.name = 'arrow';
    this.mesh.add(base, this.top, arrow);
    this.mesh.position.copy(pos);
  }
  fire() { this.bounceT = 0; }
  update(dt: number, t: number) {
    this.bounceT += dt;
    const k = Math.exp(-this.bounceT * 6) * Math.sin(this.bounceT * 30);
    this.top.position.y = 0.25 + Math.max(0, k) * 0.3;
    const a = this.mesh.getObjectByName('arrow')!;
    a.position.y = 0.75 + Math.sin(t * 4) * 0.12;
    a.rotation.y = t * 2;
  }
}

export class PowerSpawner {
  readonly mesh = new THREE.Group();
  type: PowerType | null = null;
  cooldown: number;
  private item = new THREE.Group();
  private icon: THREE.Sprite;
  private shell: THREE.Mesh;
  private ring: THREE.Mesh;
  private tex: Record<PowerType, THREE.CanvasTexture>;
  constructor(public pos: THREE.Vector3, delay = 4) {
    this.cooldown = delay;
    this.tex = Object.fromEntries(POWER_TYPES.map((p) => [p, badge(p[0], POWER_COLORS[p], p)])) as Record<PowerType, THREE.CanvasTexture>;
    const pedestal = inked(new THREE.CylinderGeometry(0.45, 0.6, 0.3, 8), toon(0x2a1a6e, { bands: 3 }), 0.03);
    pedestal.position.y = 0.15;
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 6, 24).rotateX(Math.PI / 2), glow(0xffffff, 1.4));
    this.ring.position.y = 0.32;
    this.shell = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, toneMapped: false, depthWrite: false }));
    this.icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.TURBO, toneMapped: false, depthWrite: false }));
    this.icon.scale.setScalar(0.75);
    this.item.add(this.shell, this.icon);
    this.item.position.y = 1.15;
    this.mesh.add(pedestal, this.ring, this.item);
    this.mesh.position.copy(pos);
    this.item.visible = false;
  }
  get itemPos() { return new THREE.Vector3(this.pos.x, this.pos.y + 1.15, this.pos.z); }
  spawn() {
    this.type = POWER_TYPES[Math.floor(Math.random() * POWER_TYPES.length)];
    this.icon.material.map = this.tex[this.type];
    this.icon.material.needsUpdate = true;
    (this.shell.material as THREE.MeshBasicMaterial).color.setHex(POWER_COLORS[this.type]);
    (this.ring.material as THREE.MeshBasicMaterial).color.set(new THREE.Color(POWER_COLORS[this.type]).multiplyScalar(1.6));
    this.item.visible = true;
  }
  take() { const t = this.type; this.type = null; this.item.visible = false; this.cooldown = 12 + Math.random() * 5; (this.ring.material as THREE.MeshBasicMaterial).color.setScalar(0.4); return t; }
  update(dt: number, t: number) {
    if (!this.type) { this.cooldown -= dt; if (this.cooldown <= 0) this.spawn(); return; }
    this.item.position.y = 1.15 + Math.sin(t * 3 + this.pos.x) * 0.12;
    this.shell.rotation.y = t * 1.8; this.shell.rotation.x = t * 0.7;
  }
}

export class TagSpot {
  readonly mesh = new THREE.Group();
  owner = -1;
  private emblem: THREE.Sprite;
  private can: THREE.Group;
  private ring: THREE.Mesh;
  private tex: THREE.CanvasTexture[];
  private flashT = 9;
  constructor(public name: string, public pos: THREE.Vector3, seed: number) {
    const neutral = (() => { const [c, x] = canvas(512, 256); x.drawImage(graffitiPiece('TAG ME', seed, 512, 256, 'tag'), 0, 0); return toTexture(c); })();
    this.tex = [toTexture(graffitiPiece(COLORS.teamA.short, seed + 1, 512, 256, 'block')), toTexture(graffitiPiece(COLORS.teamB.short, seed + 2, 512, 256, 'block')), neutral];
    this.emblem = new THREE.Sprite(new THREE.SpriteMaterial({ map: neutral, toneMapped: false, depthWrite: false, transparent: true }));
    this.emblem.scale.set(2.8, 1.4, 1);
    this.emblem.position.y = 1.2;
    // spray can marker
    this.can = new THREE.Group();
    const body = inked(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 10), toon(0xd8f6ff, { rim: 0.5 }), 0.02);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.12, 10), toon(0xff2e88));
    cap.position.y = 0.3;
    const nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.05), toon(0x14082b));
    nozzle.position.set(0, 0.39, 0.04);
    this.can.add(body, cap, nozzle);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.045, 6, 28), glow(0xffffff, 1.2));
    this.ring.rotation.x = Math.PI / 2;
    this.mesh.add(this.emblem, this.can, this.ring);
    this.mesh.position.copy(pos);
  }
  setOwner(team: number) {
    this.owner = team;
    this.emblem.material.map = this.tex[team < 0 ? 2 : team];
    this.emblem.material.needsUpdate = true;
    const c = team === 0 ? COLORS.teamA.main : team === 1 ? COLORS.teamB.main : 0xffffff;
    (this.ring.material as THREE.MeshBasicMaterial).color.set(new THREE.Color(c).multiplyScalar(1.6));
    this.flashT = 0;
  }
  update(dt: number, t: number) {
    this.flashT += dt;
    this.can.rotation.y = t * 2;
    this.can.position.y = Math.sin(t * 2.5) * 0.08;
    const pop = this.flashT < 0.5 ? 1 + Math.sin(this.flashT / 0.5 * Math.PI) * 0.5 : 1;
    this.emblem.scale.set(2.8 * pop, 1.4 * pop, 1);
    this.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
  }
}

export class Drone {
  readonly mesh = new THREE.Group();
  readonly pos = new THREE.Vector3();
  private dir = 1;
  private rotors: THREE.Mesh[] = [];
  private eye: THREE.Mesh;
  constructor(public x: number, public z0: number, public z1: number, public speed = 3.6) {
    const body = inked(new THREE.SphereGeometry(0.38, 12, 8).scale(1, 0.6, 1), toon(0xfffbe0, { bands: 3, rim: 0.5 }), 0.03);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.05, 6, 20).rotateX(Math.PI / 2), toon(0xff4d2e));
    this.eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), glow(0xff2020, 2.2));
    this.eye.position.set(0, -0.05, 0.36);
    this.mesh.add(body, band, this.eye);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.06), toon(0x2a1a6e));
      arm.position.set(Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.4);
      arm.rotation.y = -a;
      const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false }));
      rotor.position.set(Math.cos(a) * 0.65, 0.12, Math.sin(a) * 0.65);
      this.rotors.push(rotor);
      this.mesh.add(arm, rotor);
    }
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.4, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff3040, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    beam.position.y = -0.75;
    this.mesh.add(beam);
    this.pos.set(x, 1.35, z0);
  }
  update(dt: number, t: number) {
    this.pos.z += this.dir * this.speed * dt;
    if (this.pos.z > this.z1) { this.pos.z = this.z1; this.dir = -1; }
    if (this.pos.z < this.z0) { this.pos.z = this.z0; this.dir = 1; }
    this.pos.y = 1.35 + Math.sin(t * 2.2 + this.x) * 0.12;
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.dir > 0 ? 0 : Math.PI;
    this.mesh.rotation.z = Math.sin(t * 3) * 0.06;
    for (const r of this.rotors) r.rotation.y += dt * 40;
    (this.eye.material as THREE.MeshBasicMaterial).color.setRGB(2.2 * (0.6 + 0.4 * Math.sin(t * 10)), 0.1, 0.1);
  }
}

// ---------------------------------------------------------------------------

export class Interactives {
  readonly group = new THREE.Group();
  boosts: BoostRing[] = [];
  pads: LaunchPad[] = [];
  powers: PowerSpawner[] = [];
  tags: TagSpot[] = [];
  drones: Drone[] = [];
  private cds = new Map<object, Map<Skater, number>>();

  add<T extends { mesh: THREE.Object3D }>(list: T[], o: T) { list.push(o); this.group.add(o.mesh); return o; }

  private ready(obj: object, s: Skater, cd: number, t: number) {
    let m = this.cds.get(obj);
    if (!m) { m = new Map(); this.cds.set(obj, m); }
    const last = m.get(s) ?? -99;
    if (t - last < cd) return false;
    m.set(s, t);
    return true;
  }

  tagCounts(): [number, number] {
    let a = 0, b = 0;
    for (const t of this.tags) { if (t.owner === 0) a++; else if (t.owner === 1) b++; }
    return [a, b];
  }

  reset() {
    for (const t of this.tags) t.setOwner(-1);
    for (const p of this.powers) { p.take(); p.cooldown = 4 + Math.random() * 3; }
  }

  update(dt: number, t: number, skaters: Skater[], hooks: InteractHooks | null) {
    for (const b of this.boosts) b.update(t);
    for (const p of this.pads) p.update(dt, t);
    for (const p of this.powers) p.update(dt, t);
    for (const g of this.tags) g.update(dt, t);
    for (const d of this.drones) d.update(dt, t);
    if (!hooks || !hooks.canAct()) return;
    const v = new THREE.Vector3();
    for (const s of skaters) {
      const p = s.pos;
      for (const b of this.boosts) {
        if (s.grounded && Math.abs(p.y - b.pos.y) < 0.6 && Math.hypot(p.x - b.pos.x, p.z - b.pos.z) < b.r && this.ready(b, s, 1.0, t)) hooks.boost(s, b.pos);
      }
      for (const l of this.pads) {
        if (Math.abs(p.y - l.pos.y) < 0.7 && Math.hypot(s.vel.x, s.vel.z) > 4 && Math.hypot(p.x - l.pos.x, p.z - l.pos.z) < l.r && this.ready(l, s, 1.2, t)) { l.fire(); hooks.launch(s, l.pos); }
      }
      for (const w of this.powers) {
        if (!w.type || s.state === 'stun') continue;
        v.set(p.x, p.y + 0.9, p.z);
        if (v.distanceTo(w.itemPos) < 1.25) hooks.power(s, w.take()!, w.itemPos);
      }
      for (const g of this.tags) {
        if (g.owner === s.team) continue;
        v.set(p.x, p.y + 0.9, p.z);
        if (v.distanceTo(g.pos) < 1.6 && this.ready(g, s, 0.5, t)) { g.setOwner(s.team); hooks.tag(g, s); }
      }
      for (const d of this.drones) {
        if (s.state === 'dunk' || s.state === 'hang') continue;
        const hd = Math.hypot(p.x - d.pos.x, p.z - d.pos.z);
        if (hd < 1.05 && p.y < d.pos.y + 0.6 && p.y + 1.9 > d.pos.y - 0.3 && this.ready(d, s, 2.0, t)) {
          v.set(p.x - d.pos.x, 0.4, p.z - d.pos.z).normalize();
          hooks.droneHit(s, v.clone());
        }
      }
    }
  }
}
