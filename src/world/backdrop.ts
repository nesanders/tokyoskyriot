import * as THREE from 'three';
import { mulberry32 } from '../core/math';
import { toon } from '../render/toon';
import { beamMaterial } from '../render/fx';
import { windowsTexture } from '../render/textures';

// Background set pieces that give each court's horizon depth and a little life: layered
// ridgelines, aircraft with nav lights, sweeping searchlights, bird flocks, chimney smoke,
// a ferris wheel, a lighthouse, a commuter train on a viaduct. Everything is far from play,
// cheap (instanced or merged, a handful of draw calls) and animated from one update().

type Anim = (dt: number, t: number) => void;

export class Backdrop {
  readonly group = new THREE.Group();
  private anims: Anim[] = [];
  constructor() { this.group.name = 'backdrop'; }
  anim(f: Anim) { this.anims.push(f); }
  /** add an object; if it carries userData.update (e.g. the skyline's blinking lights) it is animated too */
  add<T extends THREE.Object3D>(o: T): T {
    this.group.add(o);
    const u = o.userData.update as Anim | undefined;
    if (u) this.anims.push(u);
    return o;
  }
  update(dt: number, t: number) { for (const f of this.anims) f(dt, t); }
}

const basic = (c: THREE.ColorRepresentation, fog = false) => new THREE.MeshBasicMaterial({ color: c, fog, toneMapped: false });

/**
 * Layered ridgelines on an arc (angles in radians, 0 = +x, counter-clockwise toward -z).
 * Each layer is one strip mesh with a vertical gradient from its own colour into the haze.
 */
export function ridges(bd: Backdrop, layers: { r: number; h: number; base?: number; color: string; haze: string; seed: number; a0?: number; a1?: number; rough?: number }[]) {
  for (const L of layers) {
    const rnd = mulberry32(L.seed);
    const a0 = L.a0 ?? 0, a1 = L.a1 ?? Math.PI * 2;
    const N = 160;
    // a few octaves of smoothed random peaks
    const oct = [6, 13, 29].map((n) => Array.from({ length: n + 1 }, () => rnd()));
    const prof = (u: number) => {
      let v = 0, w = 0.55;
      for (const o of oct) {
        const f = u * (o.length - 1), i = Math.floor(f), tt = f - i;
        const s = tt * tt * (3 - 2 * tt);
        v += (o[i] + (o[Math.min(i + 1, o.length - 1)] - o[i]) * s) * w;
        w *= L.rough ?? 0.5;
      }
      return v;
    };
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    const top = new THREE.Color(L.color), bot = new THREE.Color(L.haze);
    const base = L.base ?? -30;
    for (let i = 0; i <= N; i++) {
      const u = i / N, a = a0 + (a1 - a0) * u;
      const x = Math.cos(a) * L.r, z = -Math.sin(a) * L.r;
      // taper the ends of a partial arc down into the haze
      const edge = a1 - a0 < Math.PI * 1.99 ? Math.min(1, u * 8, (1 - u) * 8) : 1;
      const y = base + (L.h * 0.35 + prof(u) * L.h) * edge;
      pos.push(x, y, z, x, base, z);
      col.push(top.r, top.g, top.b, bot.r, bot.g, bot.b);
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }));
    m.renderOrder = -3;
    bd.add(m);
  }
}

/** Airliners / light aircraft crossing the sky on long straight legs, with blinking nav lights. */
export function aircraft(bd: Backdrop, n: number, opts: { radius?: number; alt?: [number, number]; seed?: number; body?: string } = {}) {
  const rnd = mulberry32(opts.seed ?? 31);
  const R = opts.radius ?? 260;
  const bodyMat = toon(opts.body ?? '#d8d8f0', { bands: 3 });
  for (let i = 0; i < n; i++) {
    const p = new THREE.Group();
    p.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.9, 9, 2, 6).rotateZ(Math.PI / 2), bodyMat));
    p.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.25, 13), bodyMat));
    p.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.6, 0.25).translate(-4.6, 1.3, 0), bodyMat));
    const red = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 4), basic(0xff3030)); red.position.set(0, 0, -6.6);
    const green = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 4), basic(0x30ff60)); green.position.set(0, 0, 6.6);
    const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.6, 6, 4), basic(0xffffff)); strobe.position.set(0, -1, 0);
    p.add(red, green, strobe);
    p.scale.setScalar(2.2);
    bd.add(p);
    const alt = (opts.alt ?? [70, 130]);
    const y = alt[0] + rnd() * (alt[1] - alt[0]);
    const heading = rnd() * Math.PI * 2, offset = (rnd() - 0.5) * R * 0.9;
    const speed = 14 + rnd() * 10, phase = rnd() * 2 * R;
    const dir = new THREE.Vector3(Math.cos(heading), 0, Math.sin(heading)), side = new THREE.Vector3(-dir.z, 0, dir.x);
    p.lookAt(dir.clone().multiplyScalar(-1)); p.rotateY(Math.PI / 2);
    bd.anim((_dt, t) => {
      const s = ((t * speed + phase) % (2 * R)) - R;
      p.position.copy(dir).multiplyScalar(s).addScaledVector(side, offset).setY(y);
      strobe.visible = (t * 1.3 + i * 0.37) % 1 < 0.08;
      red.visible = green.visible = (t * 0.9 + i) % 1 < 0.6;
    });
  }
}

/** Searchlights sweeping the sky from points out in the city. */
export function searchlights(bd: Backdrop, spots: [number, number][], color: THREE.ColorRepresentation = 0xcfe6ff, y = -10) {
  const mat = beamMaterial(color, 0.12);
  spots.forEach(([x, z], i) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    // apex at the lamp on the ground, widening upward
    const len = 260;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(9, len, 14, 1, true).rotateX(Math.PI).translate(0, len / 2, 0), mat);
    pivot.add(cone);
    bd.add(pivot);
    const ph = i * 1.7;
    bd.anim((_dt, t) => {
      pivot.rotation.set(Math.sin(t * 0.21 + ph) * 0.45, 0, Math.cos(t * 0.17 + ph * 1.3) * 0.5);
    });
  });
}

/** Flocks of birds wheeling around a centre, wings flapping. */
export function birds(bd: Backdrop, flocks: { c: [number, number, number]; r: number; n: number; speed?: number }[], color = '#2a2440') {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.9, 0.35, 0.5, 0, 0.05, 0.3, 0, 0, 0, 0.9, 0.35, 0.5, 0, 0.05, 0.3], 3));
  geo.computeVertexNormals();
  const total = flocks.reduce((a, f) => a + f.n, 0);
  const inst = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: true }), total);
  inst.frustumCulled = false;
  bd.add(inst);
  const rnd = mulberry32(99);
  const birdsArr: { f: number; off: THREE.Vector3; ph: number }[] = [];
  flocks.forEach((_, fi) => { for (let i = 0; i < flocks[fi].n; i++) birdsArr.push({ f: fi, off: new THREE.Vector3((rnd() - 0.5) * 10, (rnd() - 0.5) * 4, (rnd() - 0.5) * 10), ph: rnd() * 6 }); });
  const d = new THREE.Object3D();
  bd.anim((_dt, t) => {
    birdsArr.forEach((b, i) => {
      const f = flocks[b.f], sp = f.speed ?? 0.12;
      const a = t * sp + b.f * 2.1;
      d.position.set(f.c[0] + Math.cos(a) * f.r + b.off.x, f.c[1] + b.off.y + Math.sin(t * 0.5 + b.ph) * 1.5, f.c[2] + Math.sin(a) * f.r + b.off.z);
      d.rotation.set(0, -a, 0);
      const flap = Math.sin(t * 9 + b.ph);
      d.scale.set(1.6, 1.6 * (0.3 + 0.7 * Math.abs(flap)), 1.6);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
  });
}

/** A column of soft smoke puffs rising and drifting from a chimney top. */
export function smoke(bd: Backdrop, at: THREE.Vector3, drift = new THREE.Vector3(1.2, 0, 0.4), color = '#f4e8f0') {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const gr = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const puffs = Array.from({ length: 10 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, fog: true }));
    bd.add(s);
    return { s, ph: i / 10 };
  });
  bd.anim((_dt, t) => {
    for (const p of puffs) {
      const u = (t * 0.08 + p.ph) % 1;
      p.s.position.copy(at).addScaledVector(drift, u * 14).setY(at.y + u * 22);
      p.s.scale.setScalar(4 + u * 14);
      p.s.material.opacity = Math.sin(u * Math.PI) * 0.6;
    }
  });
}

/** A ferris wheel with gondolas and rim lights, turning slowly. */
export function ferrisWheel(bd: Backdrop, at: THREE.Vector3, faceYaw: number, R = 26) {
  const root = new THREE.Group();
  root.position.copy(at); root.rotation.y = faceYaw;
  const frame = toon('#e8e0f0', { bands: 3 });
  for (const sz of [-2.2, 2.2]) {
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, R + 6, 6), frame);
      leg.position.set(sx * 9, (R + 6) / 2 - 3, sz); leg.rotation.z = -sx * 0.32;
      root.add(leg);
    }
  }
  const wheel = new THREE.Group();
  wheel.position.y = R + 3;
  root.add(wheel);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.45, 6, 64), frame));
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(R * 0.55, 0.3, 6, 48), frame));
  const spokes = 16;
  const rimLights: THREE.Mesh[] = [];
  const cols = [0xff2e88, 0xffd400, 0x1ee3ff, 0x5cff6a];
  const gondolas: THREE.Mesh[] = [];
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.25, R, 0.25), frame);
    sp.position.set(Math.cos(a) * R / 2, Math.sin(a) * R / 2, 0); sp.rotation.z = a - Math.PI / 2;
    wheel.add(sp);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.7, 6, 4), basic(cols[i % 4]));
    l.position.set(Math.cos(a) * R, Math.sin(a) * R, 0.6);
    wheel.add(l); rimLights.push(l);
    const gd = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 2.4), toon(['#ff6a8a', '#ffd46a', '#6ad0ff', '#9aff8a'][i % 4], { bands: 3 }));
    gondolas.push(gd); root.add(gd);
  }
  bd.add(root);
  bd.anim((_dt, t) => {
    const rot = t * 0.05;
    wheel.rotation.z = rot;
    gondolas.forEach((g, i) => {
      const a = (i / spokes) * Math.PI * 2 + rot;
      g.position.set(Math.cos(a) * R, R + 3 + Math.sin(a) * R - 2, 0);
    });
    rimLights.forEach((l, i) => { l.visible = Math.floor(t * 2 + i * 0.25) % 2 === 0 || i % 2 === 0; });
  });
}

/** Striped lighthouse on a breakwater with a rotating beam. */
export function lighthouse(bd: Backdrop, at: THREE.Vector3) {
  const root = new THREE.Group(); root.position.copy(at);
  const red = toon('#e83a3a', { bands: 3 }), white = toon('#fff4ea', { bands: 3 });
  root.add(new THREE.Mesh(new THREE.BoxGeometry(40, 3, 6).translate(14, -1.5, 0), toon('#6a6080', { bands: 3 })));
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(2.2 - i * 0.18, 2.4 - i * 0.18, 4, 10), i % 2 ? red : white);
    seg.position.y = 2 + i * 4; root.add(seg);
  }
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 2, 8), basic(0xfff2b0)); lamp.position.y = 21.2; root.add(lamp);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.8, 8), red); cap.position.y = 23.1; root.add(cap);
  const spin = new THREE.Group(); spin.position.y = 21.2; root.add(spin);
  const mat = beamMaterial(0xfff0c0, 0.22);
  for (const s of [1, -1]) {
    const len = 120;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(7, len, 12, 1, true).rotateZ(s * Math.PI / 2).translate(-s * len / 2, 0, 0), mat);
    spin.add(cone);
  }
  bd.add(root);
  bd.anim((_dt, t) => { spin.rotation.y = t * 0.6; });
}

/** A commuter train running along an elevated viaduct between two points, then back. */
export function viaductTrain(bd: Backdrop, a: THREE.Vector3, b: THREE.Vector3, opts: { cars?: number; color?: string; stripe?: string } = {}) {
  const dir = new THREE.Vector3().subVectors(b, a); const len = dir.length(); dir.normalize();
  const yaw = Math.atan2(dir.x, dir.z);
  const deck = new THREE.Group();
  deck.position.copy(a); deck.rotation.y = yaw;
  const conc = toon('#b8a8c8', { bands: 3 });
  deck.add(new THREE.Mesh(new THREE.BoxGeometry(5, 1.4, len).translate(0, -0.7, len / 2), conc));
  for (let z = 10; z < len; z += 24) deck.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 70, 2.2).translate(0, -36.4, z), conc));
  bd.add(deck);
  const train = new THREE.Group(); deck.add(train);
  const cars = opts.cars ?? 5;
  const body = toon(opts.color ?? '#f2f0f8', { bands: 3 });
  const stripe = toon(opts.stripe ?? '#ff8a2a', { bands: 3 });
  const win = new THREE.MeshBasicMaterial({ map: windowsTexture(55, 10, 1, 0.9, '#fff2c8'), color: 0xd8e4ff, fog: true });
  for (let i = 0; i < cars; i++) {
    const car = new THREE.Group(); car.position.z = -i * 10.5;
    car.add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.4, 10).translate(0, 1.9, 0), body));
    car.add(new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.4, 10).translate(0, 0.9, 0), stripe));
    for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.1), win); w.position.set(sx * 1.62, 2.4, 0); w.rotation.y = sx * Math.PI / 2; car.add(w); }
    train.add(car);
  }
  const span = len + cars * 10.5;
  bd.anim((_dt, t) => {
    const cyc = (t * 9) % (span * 2 + 60);
    const goingOut = cyc < span + 30;
    const s = goingOut ? cyc : span * 2 + 60 - cyc;
    train.position.z = Math.min(len + cars * 10.5, Math.max(0, s));
    train.rotation.y = goingOut ? 0 : Math.PI;
    train.visible = train.position.z > 2 && train.position.z < len + cars * 10.5 - 2;
  });
}

/** Distant mountain peaks rising out of a sea of cloud (for the floating island). */
export function cloudPeaks(bd: Backdrop, peaks: { a: number; r: number; h: number; w: number; snow?: boolean }[], rock = '#7a7ab8', snow = '#f4f6ff', y = -40) {
  for (const p of peaks) {
    const x = Math.cos(p.a) * p.r, z = -Math.sin(p.a) * p.r;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(p.w, p.h, 7, 1), new THREE.MeshBasicMaterial({ color: rock, fog: true }));
    cone.position.set(x, y + p.h / 2, z); cone.rotation.y = p.a;
    bd.add(cone);
    if (p.snow !== false) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(p.w * 0.36, p.h * 0.36, 7, 1), new THREE.MeshBasicMaterial({ color: snow, fog: true }));
      cap.position.set(x, y + p.h - p.h * 0.18 + 0.3, z); cap.rotation.y = p.a;
      bd.add(cap);
    }
  }
}
