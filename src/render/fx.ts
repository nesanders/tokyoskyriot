import * as THREE from 'three';

/** Pooled particle system (sparks, confetti, spray) as a single Points draw call. */
export class Particles {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private grav: Float32Array;
  private next = 0;

  constructor(private max = 600) {
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.grav = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const sprite = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(16, 0); ctx.lineTo(20, 12); ctx.lineTo(32, 16); ctx.lineTo(20, 20); ctx.lineTo(16, 32); ctx.lineTo(12, 20); ctx.lineTo(0, 16); ctx.lineTo(12, 12);
      ctx.closePath(); ctx.fill();
      const t = new THREE.CanvasTexture(c);
      return t;
    })();
    const m = new THREE.PointsMaterial({ size: 0.28, vertexColors: true, map: sprite, transparent: true, alphaTest: 0.3, depthWrite: false, sizeAttenuation: true });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -999;
  }

  emit(p: THREE.Vector3, v: THREE.Vector3, spread: number, color: THREE.Color, life: number, gravity = 9) {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = v.x + (Math.random() - 0.5) * spread;
    this.vel[i * 3 + 1] = v.y + (Math.random() - 0.5) * spread;
    this.vel[i * 3 + 2] = v.z + (Math.random() - 0.5) * spread;
    this.col[i * 3] = color.r; this.col[i * 3 + 1] = color.g; this.col[i * 3 + 2] = color.b;
    this.life[i] = life;
    this.grav[i] = gravity;
  }

  burst(p: THREE.Vector3, n: number, colors: THREE.Color[], speed = 7, life = 1.2, gravity = 6) {
    const v = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      v.set(Math.random() - 0.5, Math.random() * 0.9 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.6));
      this.emit(p, v, 1, colors[k % colors.length], life * (0.6 + Math.random() * 0.6), gravity);
    }
  }

  update(dt: number) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -999; continue; }
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
    }
    (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.points.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
  }
}

/** 2D overlay: manga speed lines + flash. Drawn at low resolution, scaled up by CSS. */
export class Overlay {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  speed = 0;
  private flash = 0;
  private flashColor = '#fff';
  private lines: { a: number; r: number; w: number }[] = [];
  private t = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'overlay';
    this.ctx = this.canvas.getContext('2d')!;
    for (let i = 0; i < 46; i++) this.lines.push({ a: Math.random() * Math.PI * 2, r: Math.random(), w: Math.random() });
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const s = 0.5;
    this.canvas.width = Math.ceil(innerWidth * s);
    this.canvas.height = Math.ceil(innerHeight * s);
  }

  doFlash(color = '#ffffff', amount = 0.6) { this.flash = amount; this.flashColor = color; }

  update(dt: number) {
    this.t += dt;
    const { ctx, canvas } = this;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (this.speed > 0.02) {
      const cx = w / 2, cy = h * 0.48;
      const R = Math.hypot(w, h) * 0.6;
      ctx.fillStyle = `rgba(255,255,255,${0.55 * this.speed})`;
      for (const l of this.lines) {
        if (Math.random() < 0.3) { l.a = Math.random() * Math.PI * 2; l.w = Math.random(); }
        const inner = R * (0.55 + l.r * 0.25);
        const a = l.a, da = 0.004 + l.w * 0.01;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        ctx.lineTo(cx + Math.cos(a - da) * inner, cy + Math.sin(a - da) * inner);
        ctx.lineTo(cx + Math.cos(a + da) * R, cy + Math.sin(a + da) * R);
        ctx.fill();
      }
    }
    if (this.flash > 0) {
      ctx.globalAlpha = this.flash;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      this.flash = Math.max(0, this.flash - dt * 3);
    }
  }
}

/** Ribbon light-trail that follows a point (skate trails). One draw call. */
export class Trail {
  readonly mesh: THREE.Mesh;
  private pts: THREE.Vector3[] = [];
  private pos: Float32Array;
  private alpha: Float32Array;
  private geo: THREE.BufferGeometry;
  intensity = 0;

  constructor(color: THREE.ColorRepresentation, private n = 24, private width = 0.22) {
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 2 * 3);
    this.alpha = new Float32Array(n * 2);
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    const c = new THREE.Color(color).multiplyScalar(1.6);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: c } },
      vertexShader: /* glsl */ `attribute float alpha; varying float vA;
        void main() { vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform vec3 uColor; varying float vA;
        void main() { gl_FragColor = vec4(uColor, vA); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
  }

  update(head: THREE.Vector3, side: THREE.Vector3) {
    this.pts.unshift(head.clone());
    if (this.pts.length > this.n) this.pts.pop();
    const k = this.pts.length;
    for (let i = 0; i < this.n; i++) {
      const p = this.pts[Math.min(i, k - 1)];
      const t = i / (this.n - 1);
      const w = this.width * (1 - t * 0.7);
      this.pos.set([p.x + side.x * w, p.y + side.y * w, p.z + side.z * w], i * 6);
      this.pos.set([p.x - side.x * w, p.y - side.y * w, p.z - side.z * w], i * 6 + 3);
      const a = i < k ? (1 - t) * this.intensity * 0.85 : 0;
      this.alpha[i * 2] = a; this.alpha[i * 2 + 1] = a;
    }
    (this.geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('alpha') as THREE.BufferAttribute).needsUpdate = true;
  }
}
