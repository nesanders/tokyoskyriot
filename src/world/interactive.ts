import * as THREE from 'three';
import { toon, inked } from '../render/toon';
import { canvas, toTexture, FONT_BLOCK, FONT_TAG, graffitiPiece } from '../render/textures';
import { COLORS } from '../config';
import { mulberry32 } from '../core/math';
import type { Skater } from '../game/skater';

// Things in the arena you interact with: boost rings, launch pads, power-ups,
// graffiti tag spots and patrol drones. Pure state + visuals; the Game applies effects.

export type PowerType = 'TURBO' | 'MAGNET' | 'FUNK' | 'QUAKE';
export const POWER_COLORS: Record<PowerType, number> = { TURBO: 0x1ee3ff, MAGNET: 0xff2e88, FUNK: 0xc06bff, QUAKE: 0xff8a1a };
const POWER_TYPES: PowerType[] = ['TURBO', 'MAGNET', 'FUNK', 'QUAKE'];

export interface InteractHooks {
  boost(s: Skater, at: THREE.Vector3): void;
  launch(s: Skater, at: THREE.Vector3, pad?: LaunchPad): void;
  geyser(s: Skater, at: THREE.Vector3, g?: Geyser): void;
  gust?(dir: THREE.Vector3): void;
  power(s: Skater, type: PowerType, at: THREE.Vector3): void;
  tag(spot: TagSpot, s: Skater): void;
  droneHit(s: Skater, dir: THREE.Vector3): void;
  canAct(): boolean;
}

export const glow = (c: number, k = 1.6) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: false });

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
  /** taiko drums launch higher when struck on the beat */
  constructor(public pos: THREE.Vector3, public r = 1.1, public style: 'pad' | 'drum' | 'grate' = 'pad') {
    if (style === 'drum') {
      const body = inked(new THREE.CylinderGeometry(r + 0.1, r + 0.1, 0.55, 18), toon(0x8a2a1a, { bands: 3 }), 0.035);
      body.position.y = 0.27;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.1, 0.05, 6, 24).rotateX(Math.PI / 2), toon(0xffd27a));
      ring.position.y = 0.52;
      this.mesh.add(body, ring);
      const [c, x] = canvas(128, 128);
      x.fillStyle = '#f6e7c8'; x.fillRect(0, 0, 128, 128);
      x.strokeStyle = '#8a1a1a'; x.lineWidth = 10;
      // mitsudomoe-ish swirl
      for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(64, 64, 34, i * 2.09, i * 2.09 + 1.6); x.stroke(); }
      this.top = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.06, 18), new THREE.MeshBasicMaterial({ map: toTexture(c), toneMapped: false }));
      this.top.position.y = 0.56;
      this.restY = 0.56;
    } else {
      const base = inked(new THREE.CylinderGeometry(r, r + 0.15, 0.22, 16), toon(style === 'grate' ? 0x3a4466 : 0x2a1a6e, { bands: 3 }), 0.03);
      base.position.y = 0.11;
      this.mesh.add(base);
      this.top = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.15, r - 0.15, 0.08, 16), glow(style === 'grate' ? 0x1ee3ff : 0xff2e88, 1.7));
      this.top.position.y = 0.25;
    }
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.5, 4), glow(0xffd400, 1.6));
    arrow.position.y = 0.75;
    arrow.name = 'arrow';
    this.mesh.add(this.top, arrow);
    this.mesh.position.copy(pos);
  }
  private restY = 0.25;
  fire() { this.bounceT = 0; }
  update(dt: number, t: number) {
    this.bounceT += dt;
    const k = Math.exp(-this.bounceT * 6) * Math.sin(this.bounceT * 30);
    this.top.position.y = this.restY + Math.max(0, k) * 0.3;
    const a = this.mesh.getObjectByName('arrow')!;
    a.position.y = this.restY + 0.5 + Math.sin(t * 4) * 0.12;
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

export type MoverLook = 'drone' | 'barge' | 'float' | 'truck' | 'skiff';

/** A moving hazard following a path (ping-pong or loop): drones, trash barges, parade floats. */
export class Drone {
  readonly mesh = new THREE.Group();
  readonly pos = new THREE.Vector3();
  private seg = 0;
  private u = 0;
  private dirSign = 1;
  private rotors: THREE.Mesh[] = [];
  private eye: THREE.Mesh | null = null;
  private heading = 0;
  readonly hitR: number;
  readonly hitH: number;
  constructor(public path: THREE.Vector3[], public speed = 3.6, public loop = false, public look: MoverLook = 'drone') {
    this.hitR = look === 'drone' ? 1.05 : look === 'barge' ? 1.5 : look === 'truck' ? 2.4 : look === 'skiff' ? 1.6 : 1.7;
    this.hitH = look === 'drone' ? 0.6 : look === 'skiff' ? 1.0 : look === 'truck' ? 3.2 : 2.4;
    if (look === 'drone') this.buildDrone();
    else if (look === 'barge') this.buildBarge();
    else if (look === 'truck') this.buildTruck();
    else if (look === 'skiff') this.buildSkiff();
    else this.buildFloat();
    this.pos.copy(path[0]);
  }
  private buildDrone() {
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
  }
  private buildBarge() {
    // floating trash barge: hull + junk pile + warning light
    const hull = inked(new THREE.BoxGeometry(3.2, 0.6, 1.8), toon(0x3a4466, { bands: 3 }), 0.04);
    hull.position.y = 0.3;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.22, 0.12, 1.82), toon(0xffb000));
    stripe.position.y = 0.45;
    this.mesh.add(hull, stripe);
    const rnd = mulberry32(5);
    for (let i = 0; i < 6; i++) {
      const j = inked(new THREE.BoxGeometry(0.4 + rnd() * 0.5, 0.3 + rnd() * 0.5, 0.4 + rnd() * 0.4), toon([0x5cff6a, 0xff6a00, 0xd8f6ff, 0x7a2cff][i % 4], { bands: 3 }), 0.02);
      j.position.set((rnd() - 0.5) * 2.4, 0.75 + rnd() * 0.2, (rnd() - 0.5) * 1.2);
      j.rotation.set(rnd(), rnd(), rnd());
      this.mesh.add(j);
    }
    this.eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), glow(0xffb000, 2.2));
    this.eye.position.set(1.4, 1.1, 0);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 5), toon(0x14082b));
    pole.position.set(1.4, 0.8, 0);
    this.mesh.add(pole, this.eye);
  }
  private buildTruck() {
    // boxy delivery truck: cab + cargo box, headlights, roof beacon
    const cab = inked(new THREE.BoxGeometry(2.3, 1.9, 1.9), toon(0xfffbe8, { bands: 3, rim: 0.4 }), 0.05);
    cab.position.set(0, 1.35, 2.4);
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.7, 0.9), toon(0x1a2a4a));
    win.position.set(0, 1.75, 2.9);
    const box = inked(new THREE.BoxGeometry(2.4, 2.6, 4.2), toon(0x3a7ac0, { bands: 3 }), 0.05);
    box.position.set(0, 1.75, -0.8);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.35, 4.22), toon(0xff6a00));
    stripe.position.set(0, 1.4, -0.8);
    this.mesh.add(cab, win, box, stripe);
    for (const sx of [-1, 1]) {
      for (const z of [2.3, -2.2]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 12).rotateZ(Math.PI / 2), toon(0x14082b));
        w.position.set(sx * 1.1, 0.45, z);
        this.mesh.add(w);
      }
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.05), glow(0xfff2c0, 2.4));
      hl.position.set(sx * 0.75, 0.85, 3.37);
      this.mesh.add(hl);
    }
    this.eye = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.3), glow(0xffb000, 2.2));
    this.eye.position.set(0, 2.38, 2.4);
    this.mesh.add(this.eye);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(2.2, 9, 12, 1, true).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    beam.position.set(0, 0.9, 7.8);
    this.mesh.add(beam);
  }
  private buildSkiff() {
    // little flying sky-skiff: wooden hull, sail, spinning propeller
    const hull = inked(new THREE.CylinderGeometry(0.9, 0.35, 3.2, 8).rotateX(Math.PI / 2).scale(1, 0.55, 1), toon(0x8a5a32, { bands: 3 }), 0.04);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 2.6), toon(0xc98a4b));
    deck.position.y = 0.25;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), toon(0x4a2a1a));
    mast.position.y = 1.3;
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.4), new THREE.MeshToonMaterial({ color: 0xfff6e0, side: THREE.DoubleSide, gradientMap: toon(0).gradientMap }));
    sail.position.set(0, 1.5, -0.1);
    sail.rotation.y = Math.PI / 2;
    const prop = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.05), toon(0x2a1a10));
    prop.position.set(0, 0, -1.7);
    this.rotors.push(prop);
    this.eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), glow(0x5cff6a, 2));
    this.eye.position.set(0, 0.3, 1.55);
    this.mesh.add(hull, deck, mast, sail, prop, this.eye);
  }
  private buildFloat() {
    // festival mikoshi float: platform, carrying poles, little gilded shrine, bobbing tassels
    const plat = inked(new THREE.BoxGeometry(2.6, 0.5, 2.0), toon(0x2a0a1a, { bands: 3 }), 0.04);
    plat.position.y = 1.0;
    const poles = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 0.12), toon(0xc98a4b));
    poles.position.set(0, 0.9, 0.8);
    const poles2 = poles.clone(); poles2.position.z = -0.8;
    const body = inked(new THREE.BoxGeometry(1.4, 1.0, 1.2), toon(0xd9262b, { bands: 3, rim: 0.4 }), 0.04);
    body.position.y = 1.75;
    const roof = inked(new THREE.ConeGeometry(1.25, 0.8, 4), toon(0xffc94a, { bands: 3, rim: 0.6 }), 0.04);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 2.65;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), glow(0xffd27a, 1.8));
    finial.position.y = 3.15;
    this.mesh.add(plat, poles, poles2, body, roof, finial);
    for (let i = 0; i < 4; i++) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 6), toon(0xff2e88));
      t.position.set(i < 2 ? 0.75 : -0.75, 2.05, i % 2 ? 0.65 : -0.65);
      t.rotation.x = Math.PI;
      this.rotors.push(t);
      this.mesh.add(t);
    }
    for (let i = 0; i < 4; i++) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), glow(0xffb36a, 1.8));
      lamp.position.set(i < 2 ? 1.2 : -1.2, 1.4, i % 2 ? 0.95 : -0.95);
      this.mesh.add(lamp);
    }
  }
  update(dt: number, t: number) {
    const P = this.path;
    let a = P[this.seg], b = P[(this.seg + 1) % P.length];
    let len = Math.max(0.01, a.distanceTo(b));
    this.u += (this.speed * dt) / len * this.dirSign;
    if (this.u > 1 || this.u < 0) {
      if (this.loop) { this.u = this.u > 1 ? this.u - 1 : this.u + 1; this.seg = (this.seg + (this.u >= 0 ? 1 : 0)) % P.length; }
      else if (P.length === 2) { this.dirSign *= -1; this.u = Math.min(1, Math.max(0, this.u)); }
      else {
        this.seg += this.dirSign;
        if (this.seg >= P.length - 1 || this.seg < 0) { this.dirSign *= -1; this.seg = Math.max(0, Math.min(P.length - 2, this.seg)); }
        this.u = this.dirSign > 0 ? 0 : 1;
      }
      a = P[this.seg]; b = P[(this.seg + 1) % P.length]; len = Math.max(0.01, a.distanceTo(b));
    }
    this.pos.lerpVectors(a, b, this.u);
    const dx = (b.x - a.x) * this.dirSign, dz = (b.z - a.z) * this.dirSign;
    const target = Math.atan2(dx, dz);
    let d = target - this.heading; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    this.heading += d * Math.min(1, dt * 3);
    if (this.look === 'drone') {
      this.pos.y = a.y + Math.sin(t * 2.2 + a.x) * 0.12;
      this.mesh.rotation.z = Math.sin(t * 3) * 0.06;
      for (const r of this.rotors) r.rotation.y += dt * 40;
      if (this.eye) (this.eye.material as THREE.MeshBasicMaterial).color.setRGB(2.2 * (0.6 + 0.4 * Math.sin(t * 10)), 0.1, 0.1);
    } else if (this.look === 'barge') {
      this.pos.y = a.y + Math.sin(t * 1.7) * 0.05;
      this.mesh.rotation.z = Math.sin(t * 1.3) * 0.04;
      if (this.eye) (this.eye.material as THREE.MeshBasicMaterial).color.setRGB(2.2 * (Math.sin(t * 6) > 0 ? 1 : 0.2), 1.1 * (Math.sin(t * 6) > 0 ? 1 : 0.2), 0);
    } else if (this.look === 'truck') {
      this.pos.y = a.y;
      this.mesh.rotation.z = Math.sin(t * 9) * 0.008;
      if (this.eye) (this.eye.material as THREE.MeshBasicMaterial).color.setRGB(2.4 * (Math.sin(t * 12) > 0 ? 1 : 0.15), 1.2 * (Math.sin(t * 12) > 0 ? 1 : 0.15), 0);
    } else if (this.look === 'skiff') {
      this.pos.y = a.y + Math.sin(t * 1.6) * 0.25;
      this.mesh.rotation.z = Math.sin(t * 1.1) * 0.12;
      for (const r of this.rotors) r.rotation.z += dt * 30;
    } else {
      // carried float: bounces to the bearers' steps
      this.pos.y = a.y + Math.abs(Math.sin(t * 4)) * 0.18;
      this.mesh.rotation.z = Math.sin(t * 4) * 0.05;
      for (const r of this.rotors) r.rotation.z = Math.sin(t * 5 + r.position.x) * 0.4;
    }
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.heading;
  }
}

/** Water current lane: pushes grounded skaters along `flow` (m/s²). */
export class Current {
  readonly mesh: THREE.Mesh;
  private tex: THREE.CanvasTexture;
  constructor(public x0: number, public x1: number, public z0: number, public z1: number, public flow: THREE.Vector2) {
    const [c, x] = canvas(128, 64);
    x.fillStyle = '#0a3a6a'; x.fillRect(0, 0, 128, 64);
    for (let i = 0; i < 26; i++) {
      x.strokeStyle = i % 3 ? 'rgba(120,230,255,0.6)' : 'rgba(255,255,255,0.8)';
      x.lineWidth = 2;
      const y = (i * 37) % 64, x0 = (i * 53) % 128;
      x.beginPath(); x.moveTo(x0, y); x.quadraticCurveTo(x0 + 10, y - 4, x0 + 22, y); x.stroke();
    }
    this.tex = toTexture(c, { repeat: true });
    const w = x1 - x0, d = z1 - z0;
    this.tex.repeat.set(w / 4, d / 2);
    const m = new THREE.MeshBasicMaterial({ map: this.tex, color: new THREE.Color(0x6ad8ff).multiplyScalar(1.1), transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m);
    this.mesh.position.set((x0 + x1) / 2, 0.03, (z0 + z1) / 2);
  }
  contains(p: THREE.Vector3) { return p.x > this.x0 && p.x < this.x1 && p.z > this.z0 && p.z < this.z1 && p.y < 0.4; }
  update(dt: number) {
    const sp = this.flow.length() * 0.06;
    this.tex.offset.x -= Math.sign(this.flow.x) * sp * dt;
    this.tex.offset.y += Math.sign(this.flow.y) * sp * dt;
  }
}

/** Timed geyser: erupts every `period` seconds, launching skaters (and the ball) skyward. */
export class Geyser {
  readonly mesh = new THREE.Group();
  private column: THREE.Mesh;
  private colTex: THREE.CanvasTexture;
  private ring: THREE.Mesh;
  t: number;
  constructor(public pos: THREE.Vector3, public r = 1.6, public period = 11, public burst = 2.2, public look: 'water' | 'wind' = 'water', public lift = 15.5) {
    this.t = period * 0.5;
    const grate = inked(new THREE.CylinderGeometry(r + 0.3, r + 0.45, 0.14, 20), toon(0x3a4466, { bands: 3 }), 0.03);
    grate.position.y = 0.07;
    const [gc, gx] = canvas(128, 128);
    gx.fillStyle = '#10142a'; gx.fillRect(0, 0, 128, 128);
    gx.fillStyle = '#5a6a9a';
    for (let i = 0; i < 9; i++) gx.fillRect(10 + i * 12, 8, 6, 112);
    const top = new THREE.Mesh(new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: toTexture(gc) }));
    top.position.y = 0.145;
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.15, 0.06, 6, 28).rotateX(Math.PI / 2), glow(0x1ee3ff, 1.6));
    this.ring.position.y = 0.16;
    const [cc, cx] = canvas(64, 128);
    const g = cx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.3, 'rgba(200,245,255,0.7)'); g.addColorStop(1, 'rgba(120,220,255,0.9)');
    cx.fillStyle = look === 'wind' ? 'rgba(0,0,0,0)' : g; cx.fillRect(0, 0, 64, 128);
    cx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 40; i++) cx.fillRect((i * 29) % 64, (i * 47) % 128, 2, look === 'wind' ? 22 : 10);
    this.colTex = toTexture(cc, { repeat: true });
    this.column = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.85, 1, 16, 1, true),
      new THREE.MeshBasicMaterial({ map: this.colTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.column.visible = false;
    this.mesh.add(grate, top, this.ring, this.column);
    this.mesh.position.copy(pos);
  }
  get active() { return this.t > this.period - this.burst; }
  /** 0..1 warning ramp in the 1.5s before an eruption */
  get warning() { const w = this.period - this.burst - this.t; return w > 0 && w < 1.5 ? 1 - w / 1.5 : 0; }
  update(dt: number, t: number) {
    this.t += dt;
    if (this.t > this.period) this.t -= this.period;
    const act = this.active;
    this.column.visible = act;
    if (act) {
      const k = Math.min(1, (this.t - (this.period - this.burst)) * 4) * Math.min(1, (this.period - this.t) * 3);
      const h = (this.look === 'wind' ? 6 : 9) * k;
      this.column.scale.set(1, Math.max(0.01, h), 1);
      this.column.position.y = h / 2;
      this.colTex.offset.y -= dt * (this.look === 'wind' ? 5 : 3);
      if (this.look === 'wind') this.column.rotation.y += dt * 4;
    }
    const warn = this.warning;
    (this.ring.material as THREE.MeshBasicMaterial).color.setRGB(0.2 + warn * 2.2 * (Math.sin(t * 20) > 0 ? 1 : 0.3) + (act ? 2 : 0), 1.2 + (act ? 1 : 0), 1.8);
  }
}

/** Periodic wind gusts across the whole arena: push airborne skaters and the loose ball. */
export class WindGust {
  readonly dir = new THREE.Vector3(0, 0, 1);
  t = 0;
  active = false;
  readonly streaks: THREE.LineSegments;
  private sp: Float32Array;
  constructor(public period = 14, public duration = 3.2, public strength = 7, private half = new THREE.Vector3(34, 10, 24)) {
    const n = 260;
    this.sp = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) this.seed(i);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.sp, 3));
    this.streaks = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    this.streaks.frustumCulled = false;
  }
  private seed(i: number) {
    const x = (Math.random() * 2 - 1) * this.half.x, y = 0.5 + Math.random() * this.half.y, z = (Math.random() * 2 - 1) * this.half.z;
    this.sp.set([x, y, z, x, y, z - 1.6], i * 6);
  }
  /** newly-started gust this frame (for HUD calls) */
  started = false;
  update(dt: number) {
    this.t += dt;
    this.started = false;
    const was = this.active;
    const ph = this.t % this.period;
    this.active = ph > this.period - this.duration;
    if (this.active && !was) { this.dir.set(0, 0, Math.random() < 0.5 ? 1 : -1); this.started = true; }
    const m = this.streaks.material as THREE.LineBasicMaterial;
    m.opacity += ((this.active ? 0.55 : 0) - m.opacity) * Math.min(1, dt * 4);
    if (m.opacity > 0.01) {
      const d = this.dir.z * 26 * dt;
      for (let i = 0; i < this.sp.length / 6; i++) {
        const o = i * 6;
        this.sp[o + 2] += d; this.sp[o + 5] = this.sp[o + 2] - this.dir.z * 1.6;
        if (Math.abs(this.sp[o + 2]) > this.half.z) { this.seed(i); this.sp[o + 2] = -this.dir.z * this.half.z; this.sp[o + 5] = this.sp[o + 2] - this.dir.z * 1.6; }
      }
      (this.streaks.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
  }
  force(out: THREE.Vector3) { return out.copy(this.dir).multiplyScalar(this.active ? this.strength : 0); }
}

// ---------------------------------------------------------------------------

export class Interactives {
  readonly group = new THREE.Group();
  boosts: BoostRing[] = [];
  pads: LaunchPad[] = [];
  powers: PowerSpawner[] = [];
  tags: TagSpot[] = [];
  drones: Drone[] = [];
  currents: Current[] = [];
  geysers: Geyser[] = [];
  wind: WindGust | null = null;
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

  /** add a hazard/current/geyser mesh group */
  addMesh(o: THREE.Object3D) { this.group.add(o); }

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
    for (const c of this.currents) c.update(dt);
    for (const g of this.geysers) g.update(dt, t);
    this.wind?.update(dt);
    if (!hooks || !hooks.canAct()) return;
    if (this.wind?.started) hooks.gust?.(this.wind.dir);
    const v = new THREE.Vector3();
    for (const s of skaters) {
      const p = s.pos;
      for (const b of this.boosts) {
        if (s.grounded && Math.abs(p.y - b.pos.y) < 0.6 && Math.hypot(p.x - b.pos.x, p.z - b.pos.z) < b.r && this.ready(b, s, 1.0, t)) hooks.boost(s, b.pos);
      }
      for (const l of this.pads) {
        if (Math.abs(p.y - l.pos.y) < 0.7 && Math.hypot(s.vel.x, s.vel.z) > 4 && Math.hypot(p.x - l.pos.x, p.z - l.pos.z) < l.r && this.ready(l, s, 1.2, t)) { l.fire(); hooks.launch(s, l.pos, l); }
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
      if (this.wind?.active && !s.grounded && s.state !== 'grind' && s.state !== 'dunk' && s.state !== 'hang') {
        s.vel.x += this.wind.dir.x * this.wind.strength * dt; s.vel.z += this.wind.dir.z * this.wind.strength * dt;
      }
      if (s.grounded) for (const c of this.currents) {
        if (c.contains(p)) { s.vel.x += c.flow.x * dt; s.vel.z += c.flow.y * dt; }
      }
      for (const gy of this.geysers) {
        if (gy.active && Math.hypot(p.x - gy.pos.x, p.z - gy.pos.z) < gy.r && p.y < gy.pos.y + 1.5 && this.ready(gy, s, gy.look === 'wind' ? 1.4 : 1.0, t)) hooks.geyser(s, gy.pos, gy);
      }
      for (const d of this.drones) {
        if (s.state === 'dunk' || s.state === 'hang') continue;
        const hd = Math.hypot(p.x - d.pos.x, p.z - d.pos.z);
        if (hd < d.hitR && p.y < d.pos.y + d.hitH && p.y + 1.9 > d.pos.y - 0.3 && this.ready(d, s, 2.0, t)) {
          v.set(p.x - d.pos.x, 0.4, p.z - d.pos.z).normalize();
          hooks.droneHit(s, v.clone());
        }
      }
    }
  }
}
