import * as THREE from 'three';
import { toon, inked } from '../render/toon';
import { canvas, toTexture } from '../render/textures';
import { mulberry32 } from '../core/math';
import { Batcher } from './batcher';

// Reusable scenic props: pagodas, sakura trees, waterfalls, petal drift, tiled-roof houses.

export interface PagodaStyle { wall: string; pillar: string; roof: string; trim: string; }
export const PAGODA_CLASSIC: PagodaStyle = { wall: '#f6efe2', pillar: '#c42a24', roof: '#2e3a52', trim: '#ffc94a' };

/** Multi-tier pagoda with flared eaves and a gold spire, merged into a few draw calls. Base at y=0. */
export function makePagoda(tiers = 5, base = 7, style = PAGODA_CLASSIC): THREE.Group {
  const g = new THREE.Group();
  const B = new Batcher();
  const wall = toon(style.wall, { bands: 3 });
  const pillar = toon(style.pillar, { bands: 3 });
  const roof = toon(style.roof, { bands: 3, rim: 0.25, side: THREE.DoubleSide });
  const trim = toon(style.trim, { rim: 0.6, bands: 2 });
  const dark = toon('#2a1a1a');
  const under = toon('#1a2232');
  const at = (x: number, y: number, z: number) => new THREE.Matrix4().setPosition(x, y, z);
  B.box(base * 1.3, 1.2, base * 1.3, 0, 0.6, 0, toon('#9a948c', { bands: 3 }), 0.05);
  let y = 1.2;
  for (let i = 0; i < tiers; i++) {
    const w = base * (1 - i * 0.13);
    const h = i === 0 ? 3.6 : 2.4;
    B.box(w * 0.72, h, w * 0.72, 0, y + h / 2, 0, wall, 0.04);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(0.28, h, 0.28, sx * w * 0.36, y + h / 2, sz * w * 0.36, pillar);
    B.box(w * 0.74, 0.35, w * 0.74, 0, y + h - 0.3, 0, pillar);
    // dark window slits on each face
    B.box(w * 0.3, h * 0.45, w * 0.73, 0, y + h * 0.48, 0, dark);
    B.box(w * 0.73, h * 0.45, w * 0.3, 0, y + h * 0.48, 0, dark);
    y += h;
    const rw = w * 0.95;
    // two stacked cones read as a concave, flared eave
    B.add(new THREE.CylinderGeometry(rw * 0.62, rw * 1.02, 0.55, 4, 1, true).rotateY(Math.PI / 4), roof, at(0, y + 0.05, 0), 0.05);
    B.add(new THREE.ConeGeometry(rw * 0.64, 1.3, 4).rotateY(Math.PI / 4), roof, at(0, y + 0.95, 0), 0.05);
    B.box(rw * 1.34, 0.18, rw * 1.34, 0, y - 0.25, 0, under);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const tip = new THREE.ConeGeometry(0.22, 1.3, 4);
      tip.rotateX(sz * 0.9); tip.rotateZ(-sx * 0.9);
      B.add(tip, trim, at(sx * rw * 0.7, y + 0.05, sz * rw * 0.7));
    }
    y += 0.9;
  }
  // sorin spire with rings
  B.add(new THREE.CylinderGeometry(0.12, 0.18, 5, 8), trim, at(0, y + 2.5, 0));
  for (let i = 0; i < 7; i++) B.add(new THREE.TorusGeometry(0.42 - i * 0.03, 0.07, 5, 12).rotateX(Math.PI / 2), trim, at(0, y + 1 + i * 0.5, 0));
  B.build(g);
  const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd27a).multiplyScalar(1.6), toneMapped: false }));
  jewel.position.y = y + 5.2;
  g.add(jewel);
  g.userData.height = y + 5.5;
  return g;
}

const blossomCols = ['#ffb3d9', '#ffc6e2', '#ff9fcd', '#fff0f6'];
/** Cherry tree: bent trunk, a few branches, big blossom clouds. Merged into the batcher. */
export function addSakura(B: Batcher, x: number, y: number, z: number, scale = 1, seed = 1, detail = 1) {
  const rnd = mulberry32(seed);
  const bark = toon('#4a2e2a', { bands: 3 });
  const s = scale;
  const lean = (rnd() - 0.5) * 0.4;
  B.add(new THREE.CylinderGeometry(0.22 * s, 0.38 * s, 2.6 * s, 6).rotateZ(lean), bark, new THREE.Matrix4().setPosition(x, y + 1.3 * s, z), 0.03);
  for (let b = 0; b < 3; b++) {
    const a = rnd() * Math.PI * 2;
    const br = new THREE.CylinderGeometry(0.08 * s, 0.15 * s, 1.8 * s, 5);
    br.rotateZ(0.9); br.rotateY(a);
    B.add(br, bark, new THREE.Matrix4().setPosition(x + Math.cos(a) * 0.5 * s, y + 2.7 * s, z + Math.sin(a) * 0.5 * s), 0.02);
  }
  const n = detail ? 7 : 5;
  for (let i = 0; i < n; i++) {
    const col = blossomCols[Math.floor(rnd() * blossomCols.length)];
    const r = (0.9 + rnd() * 0.8) * s;
    B.add(new THREE.IcosahedronGeometry(r, detail), toon(col, { bands: 3, rim: 0.35 }),
      new THREE.Matrix4().compose(new THREE.Vector3(x + (rnd() - 0.5) * 3 * s, y + (3 + rnd() * 1.6) * s, z + (rnd() - 0.5) * 3 * s), new THREE.Quaternion(), new THREE.Vector3(1, 0.8, 1)), 0.03);
  }
}

/** Animated waterfall: a curved sheet spilling over a lip, two streak layers, foam and mist. */
export class Waterfall {
  readonly group = new THREE.Group();
  private texA: THREE.CanvasTexture;
  private texB: THREE.CanvasTexture;
  private mist: THREE.Sprite[] = [];
  constructor(width: number, height: number, private speed = 1.6) {
    const mk = (seed: number, density: number) => {
      const rnd = mulberry32(seed);
      const [c, x] = canvas(128, 256);
      const g = x.createLinearGradient(0, 0, 128, 0);
      g.addColorStop(0, 'rgba(160,220,255,0.0)'); g.addColorStop(0.08, 'rgba(170,225,255,0.75)'); g.addColorStop(0.92, 'rgba(170,225,255,0.75)'); g.addColorStop(1, 'rgba(160,220,255,0.0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 256);
      for (let i = 0; i < density; i++) {
        x.fillStyle = `rgba(255,255,255,${0.5 + rnd() * 0.5})`;
        x.fillRect(rnd() * 128, rnd() * 256, 1 + rnd() * 3, 18 + rnd() * 60);
      }
      const t = toTexture(c, { repeat: true });
      return t;
    };
    this.texA = mk(11, 90); this.texB = mk(23, 50);
    this.texA.repeat.set(width / 6, height / 14); this.texB.repeat.set(width / 9, height / 20);
    // sheet geometry: falls straight down, with the top bending back over the lip
    const sheet = (offset: number, tex: THREE.Texture, opacity: number) => {
      const geo = new THREE.PlaneGeometry(width, height, 1, 24);
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const fromTop = height / 2 - y;
        const lip = Math.max(0, 2.5 - fromTop) / 2.5; // 1 at the top edge
        pos.setZ(i, -lip * lip * 2.2 + offset + Math.min(fromTop, 6) * 0.06);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      m.position.y = -height / 2;
      return m;
    };
    this.group.add(sheet(0, this.texA, 0.95), sheet(0.35, this.texB, 0.6));
    // foam lip
    const foam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, width * 1.02, 8).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(1.3), toneMapped: false }));
    foam.position.set(0, 0.05, -2.1);
    this.group.add(foam);
    // mist puffs at the lip and along the fall
    const [mc, mx] = canvas(64, 64);
    const mg = mx.createRadialGradient(32, 32, 0, 32, 32, 32);
    mg.addColorStop(0, 'rgba(255,255,255,0.9)'); mg.addColorStop(1, 'rgba(255,255,255,0)');
    mx.fillStyle = mg; mx.fillRect(0, 0, 64, 64);
    const mt = toTexture(mc);
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }));
      const y = i < 2 ? -0.5 : -height * (0.25 + (i - 2) * 0.18);
      sp.position.set((Math.random() - 0.5) * width, y, 0.6);
      const s = (i < 2 ? width * 0.7 : width * 1.1) * (0.8 + Math.random() * 0.4);
      sp.scale.set(s, s * 0.7, 1);
      sp.userData.base = s;
      this.mist.push(sp);
      this.group.add(sp);
    }
  }
  update(dt: number, t: number) {
    this.texA.offset.y += dt * this.speed;
    this.texB.offset.y += dt * this.speed * 0.7;
    this.mist.forEach((m, i) => { const k = 1 + Math.sin(t * 1.3 + i) * 0.08; m.scale.set(m.userData.base * k, m.userData.base * 0.7 * k, 1); });
  }
}

/** Petals drifting through a box. */
export class Petals {
  readonly points: THREE.Points;
  private pos: Float32Array; private seed: Float32Array;
  constructor(private n = 300, private half = new THREE.Vector3(35, 14, 25), color = 0xffc0e0) {
    const rnd = mulberry32(99);
    this.pos = new Float32Array(n * 3); this.seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.pos.set([(rnd() * 2 - 1) * half.x, rnd() * half.y, (rnd() * 2 - 1) * half.z], i * 3); this.seed[i] = rnd() * 100; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const [c, x] = canvas(32, 32);
    x.fillStyle = '#fff'; x.beginPath(); x.ellipse(16, 16, 14, 7, 0.6, 0, Math.PI * 2); x.fill();
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.28, map: toTexture(c), transparent: true, alphaTest: 0.3, depthWrite: false }));
    this.points.frustumCulled = false;
  }
  update(dt: number, t: number, wind = 1) {
    const p = this.pos;
    for (let i = 0; i < this.n; i++) {
      const s = this.seed[i];
      p[i * 3] += (1.0 + Math.sin(t * 0.7 + s) * 0.6) * dt * wind;
      p[i * 3 + 1] -= (0.35 + (s % 1) * 0.3) * dt;
      p[i * 3 + 2] += Math.cos(t * 0.9 + s) * 0.5 * dt;
      if (p[i * 3 + 1] < 0 || Math.abs(p[i * 3]) > this.half.x) { p[i * 3] = -this.half.x + Math.random() * 8; p[i * 3 + 1] = this.half.y * (0.5 + Math.random() * 0.5); p[i * 3 + 2] = (Math.random() * 2 - 1) * this.half.z; }
    }
    (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }
}

/** Little house with a tiled hip roof (merged). Front faces -z unless rotY given. */
export function addHouse(B: Batcher, x: number, y: number, z: number, w: number, d: number, h: number, wall: THREE.Material, roof: THREE.Material, rotY = 0) {
  const m = new THREE.Matrix4().makeRotationY(rotY).setPosition(x, y + h / 2, z);
  B.add(new THREE.BoxGeometry(w, h, d), wall, m, 0.04);
  const r = new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.55, 4).rotateY(Math.PI / 4);
  r.scale(w / Math.max(w, d), 1, d / Math.max(w, d));
  const mr = new THREE.Matrix4().makeRotationY(rotY).setPosition(x, y + h + h * 0.27, z);
  B.add(r, roof, mr, 0.04);
}
