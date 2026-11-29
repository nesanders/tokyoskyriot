import * as THREE from 'three';
import { canvas, toTexture } from './textures';

/** Streaky rain inside a box, one LineSegments draw call. */
export class Rain {
  readonly mesh: THREE.LineSegments;
  private pos: Float32Array;
  private n: number;
  constructor(private half: THREE.Vector3, count = 2200, private speed = 26) {
    this.n = count;
    this.pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) this.respawn(i, Math.random() * half.y * 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9fc8ff, transparent: true, opacity: 0.45, depthWrite: false }));
    this.mesh.frustumCulled = false;
  }
  private respawn(i: number, y: number) {
    const x = (Math.random() * 2 - 1) * this.half.x, z = (Math.random() * 2 - 1) * this.half.z;
    const p = this.pos, o = i * 6;
    p[o] = x; p[o + 1] = y; p[o + 2] = z;
    p[o + 3] = x - 0.08; p[o + 4] = y - 0.9; p[o + 5] = z + 0.05;
  }
  update(dt: number) {
    const p = this.pos, d = this.speed * dt;
    for (let i = 0; i < this.n; i++) {
      const o = i * 6;
      p[o + 1] -= d; p[o + 4] -= d; p[o] -= d * 0.08; p[o + 3] -= d * 0.08;
      if (p[o + 4] < 0) this.respawn(i, this.half.y * 2);
    }
    (this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }
}

/** Fireworks: shells burst into coloured stars that drift and fade. */
export class Fireworks {
  readonly points: THREE.Points;
  private pos: Float32Array; private col: Float32Array; private vel: Float32Array; private life: Float32Array;
  private next = 0;
  private autoT = 1;
  constructor(private max = 1400, private center = new THREE.Vector3(0, 40, -60), private spread = 70) {
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.life = new Float32Array(max);
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -999;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const [c, x] = canvas(32, 32);
    const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, vertexColors: true, map: toTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
    this.points.frustumCulled = false;
  }
  burst(at: THREE.Vector3, color: THREE.Color, n = 120, speed = 11) {
    const c2 = color.clone().multiplyScalar(2.2);
    for (let k = 0; k < n; k++) {
      const i = this.next; this.next = (this.next + 1) % this.max;
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      const sp = speed * (0.85 + Math.random() * 0.3);
      this.pos.set([at.x, at.y, at.z], i * 3);
      this.vel.set([r * Math.cos(a) * sp, u * sp, r * Math.sin(a) * sp], i * 3);
      const c = k % 5 === 0 ? new THREE.Color(2.2, 2.0, 1.6) : c2;
      this.col.set([c.r, c.g, c.b], i * 3);
      this.life[i] = 1.4 + Math.random() * 0.8;
    }
  }
  random() {
    const at = this.center.clone().add(new THREE.Vector3((Math.random() - 0.5) * this.spread, Math.random() * 25, (Math.random() - 0.5) * 20));
    const cols = [0xff3d5a, 0xffd27a, 0x5cff6a, 0x1ee3ff, 0xff9de0, 0xc06bff];
    this.burst(at, new THREE.Color(cols[Math.floor(Math.random() * cols.length)]));
  }
  update(dt: number, auto = true) {
    if (auto) { this.autoT -= dt; if (this.autoT <= 0) { this.random(); this.autoT = 1.2 + Math.random() * 2.5; } }
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -999; continue; }
      const drag = Math.exp(-1.6 * dt);
      this.vel[i * 3] *= drag; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * drag - 4 * dt; this.vel[i * 3 + 2] *= drag;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const f = Math.min(1, this.life[i] / 0.6);
      this.col[i * 3] *= 0.985 + 0.015 * f; this.col[i * 3 + 1] *= 0.98 + 0.02 * f; this.col[i * 3 + 2] *= 0.98 + 0.02 * f;
    }
    (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.points.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
  }
}

/** Paper sky lanterns drifting upward. */
export class SkyLanterns {
  readonly mesh: THREE.InstancedMesh;
  private p: THREE.Vector3[] = [];
  private m = new THREE.Matrix4();
  constructor(private n = 40, private half = new THREE.Vector3(60, 50, 50)) {
    const geo = new THREE.CylinderGeometry(0.35, 0.28, 0.6, 8);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb35c).multiplyScalar(1.6), toneMapped: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) this.p.push(new THREE.Vector3((Math.random() * 2 - 1) * half.x, 8 + Math.random() * half.y, (Math.random() * 2 - 1) * half.z));
    this.mesh.frustumCulled = false;
  }
  update(dt: number, t: number) {
    this.p.forEach((q, i) => {
      q.y += dt * (0.8 + (i % 5) * 0.12);
      q.x += Math.sin(t * 0.3 + i) * dt * 0.4;
      if (q.y > this.half.y + 30) { q.y = 6; q.x = (Math.random() * 2 - 1) * this.half.x; q.z = (Math.random() * 2 - 1) * this.half.z; }
      this.m.makeTranslation(q.x, q.y, q.z);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
