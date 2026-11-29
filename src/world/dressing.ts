import * as THREE from 'three';
import { toon, inked } from '../render/toon';
import { canvas, toTexture, FONT_BLOCK, FONT_TAG, FONT_MONO, FONT_JP, neonSign } from '../render/textures';
import { mulberry32 } from '../core/math';
import { Batcher } from './batcher';
import { COLORS, GAME_TITLE } from '../config';

// Set dressing that sells the place: neon, screens, props, life in the sky.

const glow = (c: THREE.ColorRepresentation, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), fog: false, toneMapped: false });

/** Big screen with live score + animated graphics. */
export class Jumbotron {
  readonly group = new THREE.Group();
  private ctx: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private t = 0;
  private acc = 0;
  private score: [number, number] = [0, 0];
  private clock = '3:00';
  private msg = '';
  private msgT = 0;

  constructor(w = 9, h = 5) {
    const [c, ctx] = canvas(512, 288);
    this.ctx = ctx;
    this.tex = toTexture(c, { aniso: 4 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
    screen.position.z = 0.16;
    const frame = inked(new THREE.BoxGeometry(w + 0.5, h + 0.5, 0.3), toon(0x1c1240), 0.04);
    const cap = inked(new THREE.BoxGeometry(w + 0.7, 0.35, 0.5), toon(COLORS.teamA.accent), 0.03);
    cap.position.y = h / 2 + 0.4;
    this.group.add(frame, screen, cap);
    // lights along the bottom edge
    const bulbGeo = new THREE.SphereGeometry(0.08, 6, 4);
    for (let i = 0; i < 12; i++) {
      const b = new THREE.Mesh(bulbGeo, glow(i % 2 ? 0xffd400 : 0xff2e88, 1.6));
      b.position.set(-w / 2 + (i + 0.5) * (w / 12), -h / 2 - 0.15, 0.2);
      this.group.add(b);
    }
    this.draw();
  }

  set(a: number, b: number, clock: string) {
    if (a !== this.score[0] || b !== this.score[1]) { this.msg = a > this.score[0] ? 'RAIDERS SCORE!' : 'KOI SCORE!'; this.msgT = 3; }
    this.score = [a, b];
    this.clock = clock;
  }
  flash(msg: string) { this.msg = msg; this.msgT = 3; }

  update(dt: number) {
    this.t += dt;
    this.msgT -= dt;
    this.acc += dt;
    if (this.acc > 1 / 12) { this.acc = 0; this.draw(); }
  }

  private draw() {
    const x = this.ctx, W = 512, H = 288, t = this.t;
    // animated background: scrolling stripes + sunburst
    x.fillStyle = '#1a0f3d';
    x.fillRect(0, 0, W, H);
    x.save();
    x.translate(W / 2, H / 2);
    x.rotate(t * 0.3);
    for (let i = 0; i < 12; i++) {
      x.rotate(Math.PI / 6);
      x.fillStyle = i % 2 ? 'rgba(255,46,136,0.35)' : 'rgba(122,44,255,0.35)';
      x.beginPath(); x.moveTo(0, 0); x.lineTo(W, -80); x.lineTo(W, 80); x.fill();
    }
    x.restore();
    // scanlines
    x.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < H; y += 4) x.fillRect(0, y, W, 2);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    if (this.msgT > 0 && Math.floor(t * 6) % 2 === 0) {
      x.font = `64px ${FONT_BLOCK}`;
      x.lineWidth = 10; x.strokeStyle = '#14082b';
      x.strokeText(this.msg, W / 2, H / 2); x.fillStyle = '#ffd400'; x.fillText(this.msg, W / 2, H / 2);
    } else {
      x.font = `30px ${FONT_BLOCK}`;
      x.fillStyle = COLORS.teamA.css; x.fillText(COLORS.teamA.short, W * 0.25, 46);
      x.fillStyle = COLORS.teamB.css; x.fillText(COLORS.teamB.short, W * 0.75, 46);
      x.font = `120px ${FONT_BLOCK}`;
      x.lineWidth = 12; x.strokeStyle = '#14082b';
      for (const [i, v] of [[0, this.score[0]], [1, this.score[1]]] as const) {
        const cx = W * (i ? 0.75 : 0.25);
        x.strokeText(String(v), cx, 150); x.fillStyle = '#fffbe0'; x.fillText(String(v), cx, 150);
      }
      x.font = `36px ${FONT_MONO}`;
      x.fillStyle = '#1ee3ff';
      x.fillText(this.clock, W / 2, 150);
      // ticker
      x.font = `26px ${FONT_TAG}`;
      x.fillStyle = '#ff2e88';
      const ticker = `${GAME_TITLE} ★ SHIBUYA SKYDECK ★ RADIO 88.8 ★ NO RULES, JUST STYLE ★ `;
      const tw = x.measureText(ticker).width;
      const off = (t * 90) % tw;
      for (let k = -1; k < 3; k++) x.fillText(ticker, W / 2 - off + k * tw, 250);
    }
    this.tex.needsUpdate = true;
  }
}

export interface Dressing {
  group: THREE.Group;
  jumbo: Jumbotron;
  update(dt: number, t: number): void;
  /** hide fill-rate heavy extras on weak machines */
  setDetail(high: boolean): void;
}

export function buildDressing(B: Batcher, H: number, HX: number, HZ: number, SPAN: number, QZ: number, CL: number, CW: number): Dressing {
  const group = new THREE.Group();
  const rnd = mulberry32(2024);
  const anim: ((dt: number, t: number) => void)[] = [];
  const heavy: THREE.Object3D[] = [];

  // ---- neon tubes along every deck lip (the bowl glows in the dusk)
  const tubeA = glow(0xff2e88, 2.4), tubeB = glow(0x1ee3ff, 2.4), tubeY = glow(0xffd400, 2.0);
  const tube = (a: THREE.Vector3, b: THREE.Vector3, m: THREE.Material) => {
    const len = a.distanceTo(b);
    const g = new THREE.CylinderGeometry(0.075, 0.075, len, 6);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    group.add(mesh);
  };
  // along the fence tops and deck faces
  tube(new THREE.Vector3(-SPAN, H + 3.25, HZ - 0.1), new THREE.Vector3(SPAN, H + 3.25, HZ - 0.1), tubeA);
  tube(new THREE.Vector3(-SPAN, H + 3.25, -HZ + 0.1), new THREE.Vector3(SPAN, H + 3.25, -HZ + 0.1), tubeB);
  tube(new THREE.Vector3(HX - 0.1, H + 3.25, -QZ), new THREE.Vector3(HX - 0.1, H + 3.25, QZ), tubeY);
  tube(new THREE.Vector3(-HX + 0.1, H + 3.25, -QZ), new THREE.Vector3(-HX + 0.1, H + 3.25, QZ), tubeY);
  // court perimeter light strips on the floor
  for (const z of [-CW - 0.6, CW + 0.6]) tube(new THREE.Vector3(-CL - 0.5, 0.03, z), new THREE.Vector3(CL + 0.5, 0.03, z), z > 0 ? tubeA : tubeY);

  // ---- floodlight towers with fake volumetric beams
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.045, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const poleMat = toon(0x2a1a6e, { bands: 3 });
  const FX = SPAN + 4, FZ = QZ + 3.2;
  for (const [x, z] of [[-FX, -FZ], [FX, -FZ], [-FX, FZ], [FX, FZ]]) {
    B.box(0.35, 9, 0.35, x, H + 4.5, z, poleMat, 0.03);
    B.box(2.6, 1.2, 0.4, x, H + 9.3, z, poleMat, 0.03);
    const head = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.9), glow(0xfff6d8, 1.5));
    head.position.set(x - Math.sign(x) * 0.0, H + 9.3, z - Math.sign(z) * 0.21);
    head.lookAt(0, 0, 0);
    group.add(head);
    const len = Math.hypot(x, z, H + 9) * 0.85;
    const beam = new THREE.Mesh(new THREE.ConeGeometry(4.5, len, 12, 1, true), beamMat);
    beam.position.set(x, H + 9.3, z);
    const dir = new THREE.Vector3(-x * 0.55, -(H + 9.3), -z * 0.55).normalize();
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    beam.translateY(-len / 2);
    group.add(beam);
    heavy.push(beam);
  }

  // ---- jumbotron over the -X end deck, facing the court
  const jumbo = new Jumbotron(9, 5);
  jumbo.group.position.set(-HX - 0.8, H + 11, 0);
  jumbo.group.rotation.y = Math.PI / 2;
  group.add(jumbo.group);
  B.box(0.4, 8.5, 0.4, -HX - 1.2, H + 4.2, -3.5, poleMat, 0.03);
  B.box(0.4, 8.5, 0.4, -HX - 1.2, H + 4.2, 3.5, poleMat, 0.03);
  anim.push((dt) => jumbo.update(dt));

  // ---- vending machines, speakers, cones, plants on the decks
  const vendColors = [0xff2e88, 0x1ee3ff, 0xffd400, 0x5cff6a];
  const vendBody = (c: number) => toon(c, { bands: 3 });
  const vendSpots: [number, number, number][] = [[-21, HZ - 0.8, Math.PI], [-19.6, HZ - 0.8, Math.PI], [20, -HZ + 0.8, 0], [21.4, -HZ + 0.8, 0]];
  vendSpots.forEach(([x, z, ry], i) => {
    const c = vendColors[i % vendColors.length];
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, H + 1, z);
    B.add(new THREE.BoxGeometry(1.2, 2, 0.8), vendBody(c), m, 0.035);
    // glowing front panel
    const [cv, cx] = canvas(64, 128);
    cx.fillStyle = '#fffbe0'; cx.fillRect(0, 0, 64, 128);
    for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) {
      cx.fillStyle = ['#ff2e88', '#1ee3ff', '#ffd400', '#5cff6a', '#ff6a00'][(r * 4 + k + i) % 5];
      cx.fillRect(6 + k * 14, 10 + r * 26, 10, 18);
    }
    cx.fillStyle = '#14082b'; cx.fillRect(4, 92, 56, 30);
    cx.font = `16px ${FONT_JP}`; cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.fillText('ドリンク', 32, 112);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.6), new THREE.MeshBasicMaterial({ map: toTexture(cv), toneMapped: false }));
    panel.position.set(x, H + 1.1, z + (ry === 0 ? 0.41 : -0.41));
    panel.rotation.y = ry;
    group.add(panel);
  });

  // speaker stacks + DJ booth on the +X end deck
  const spk = toon(0x1c1240, { bands: 3 });
  const cone = toon(0x3d2a85);
  for (const z of [-9, 9]) {
    for (let k = 0; k < 2; k++) {
      B.box(1.4, 1.4, 1.2, HX - 0.8, H + 0.7 + k * 1.4, z, spk, 0.035);
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 16), cone);
      sp.rotation.z = Math.PI / 2;
      sp.position.set(HX - 1.52, H + 0.7 + k * 1.4, z);
      group.add(sp);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.035, 6, 20), glow(z > 0 ? 0xff2e88 : 0x1ee3ff, 1.6));
      ring.rotation.y = Math.PI / 2;
      ring.position.set(HX - 1.53, H + 0.7 + k * 1.4, z);
      group.add(ring);
      anim.push((_dt, t) => { const s = 1 + Math.max(0, Math.sin(t * 14.03)) * 0.06; sp.scale.set(1, 1, 1); sp.scale.y = 1; sp.scale.x = s; sp.scale.z = s; });
    }
  }

  // traffic cones + barriers scattered on the apron
  const coneMat = toon(0xff6a00, { bands: 2 });
  const stripe = toon(0xfffbe0);
  for (const [x, z] of [[-26, -14.4], [-25.4, -14.8], [26, 14.4], [25.4, 14.8], [-15, 15.6], [15, -15.6]]) {
    B.add(new THREE.ConeGeometry(0.2, 0.6, 8), coneMat, new THREE.Matrix4().setPosition(x, 0.3, z), 0.02);
    B.add(new THREE.CylinderGeometry(0.13, 0.155, 0.1, 8), stripe, new THREE.Matrix4().setPosition(x, 0.32, z));
    B.add(new THREE.BoxGeometry(0.5, 0.05, 0.5), coneMat, new THREE.Matrix4().setPosition(x, 0.025, z));
  }

  // potted bamboo along the side decks
  const pot = toon(0xc9c3e6, { bands: 3 });
  const leaf = toon(0x5cff6a, { bands: 3 });
  const stem = toon(0x2fbf5a);
  for (let i = 0; i < 6; i++) {
    const x = -24 + i * 9.6;
    for (const z of [HZ - 0.7, -HZ + 0.7]) {
      if (Math.abs(x + 20.3) < 2.5 || Math.abs(x - 20.7) < 2.5) continue;
      B.add(new THREE.CylinderGeometry(0.4, 0.3, 0.7, 8), pot, new THREE.Matrix4().setPosition(x, H + 0.35, z), 0.025);
      for (let k = 0; k < 3; k++) {
        const hgt = 2 + rnd() * 1.2;
        const ox = (rnd() - 0.5) * 0.4, oz = (rnd() - 0.5) * 0.4;
        B.add(new THREE.CylinderGeometry(0.04, 0.05, hgt, 5), stem, new THREE.Matrix4().setPosition(x + ox, H + 0.7 + hgt / 2, z + oz));
        B.add(new THREE.IcosahedronGeometry(0.45, 0), leaf, new THREE.Matrix4().compose(new THREE.Vector3(x + ox, H + 0.7 + hgt, z + oz), new THREE.Quaternion(), new THREE.Vector3(1, 0.6, 1)), 0.025);
      }
    }
  }

  // ---- hanging banners between floodlights
  const bannerWords = ['ストリート', 'RIOT', 'ファンク', 'スカイ'];
  bannerWords.forEach((w, i) => {
    const tex = toTexture(neonSign(w, ['#ff2e88', '#1ee3ff', '#ffd400', '#5cff6a'][i], 256, 512, /[A-Z]/.test(w) ? FONT_BLOCK : FONT_JP, '#2a1a6e'));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.8), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false }));
    const sx = i % 2 ? 1 : -1, sz = i < 2 ? 1 : -1;
    m.position.set(sx * FX, H + 6.6, sz * (FZ - 0.2));
    m.lookAt(0, H + 6.6, 0);
    group.add(m);
    anim.push((_dt, t) => { m.rotation.z = Math.sin(t * 1.3 + i) * 0.04; });
  });

  // ---- sky life: blimp, train, birds, clouds, drifting petals
  const blimp = new THREE.Group();
  const hull = inked(new THREE.SphereGeometry(1, 16, 10).scale(9, 2.6, 2.6), toon(0xfffbe0, { bands: 3 }), 0.06);
  const fin = inked(new THREE.BoxGeometry(2, 2.6, 0.2), toon(COLORS.teamA.accent), 0.04);
  fin.position.set(-8, 0, 0);
  const fin2 = fin.clone(); fin2.rotation.x = Math.PI / 2;
  const gondola = inked(new THREE.BoxGeometry(2.4, 0.8, 1), toon(0x2a1a6e), 0.04);
  gondola.position.y = -2.7;
  const adTex = toTexture(neonSign(GAME_TITLE, '#ff2e88', 1024, 192, FONT_BLOCK, '#14082b'));
  for (const s of [-1, 1]) {
    const ad = new THREE.Mesh(new THREE.PlaneGeometry(11, 2), new THREE.MeshBasicMaterial({ map: adTex, toneMapped: false }));
    ad.position.z = s * 2.62;
    if (s < 0) ad.rotation.y = Math.PI;
    blimp.add(ad);
  }
  blimp.add(hull, fin, fin2, gondola);
  group.add(blimp);
  anim.push((_dt, t) => {
    const a = t * 0.025;
    blimp.position.set(Math.cos(a) * 110, 48 + Math.sin(t * 0.3) * 1.5, Math.sin(a) * 110);
    blimp.rotation.y = -a;
  });

  // elevated train loop
  const trackR = 88;
  const track = new THREE.Mesh(new THREE.TorusGeometry(trackR, 0.6, 4, 96), toon(0x3d2a85, { bands: 3 }));
  track.rotation.x = Math.PI / 2;
  track.position.y = 6;
  group.add(track);
  const train = new THREE.Group();
  const carMat = toon(0xfffbe0, { bands: 3 });
  const winMat = glow(0xffd78a, 1.3);
  for (let i = 0; i < 5; i++) {
    const car = inked(new THREE.BoxGeometry(9, 2.6, 3), carMat, 0.05);
    const band = new THREE.Mesh(new THREE.BoxGeometry(9.02, 0.5, 3.02), toon(i % 2 ? 0xff2e88 : 0x1ee3ff));
    band.position.y = -0.5;
    const win = new THREE.Mesh(new THREE.BoxGeometry(8, 0.6, 3.04), winMat);
    win.position.y = 0.4;
    const carG = new THREE.Group();
    carG.add(car, band, win);
    carG.userData.i = i;
    train.add(carG);
  }
  group.add(train);
  anim.push((_dt, t) => {
    const base = t * 0.09;
    train.children.forEach((c) => {
      const a = base - c.userData.i * 0.125;
      c.position.set(Math.cos(a) * trackR, 8, Math.sin(a) * trackR);
      c.rotation.y = -a;
    });
  });

  // painted cumulus clouds (sphere clusters, cel shaded, unfogged)
  const cloudMat = new THREE.MeshToonMaterial({ color: 0xffd3ec, gradientMap: toon(0).gradientMap, emissive: 0x7a3a8a, emissiveIntensity: 0.35, fog: false });
  const clouds = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Group();
    const n = 5 + Math.floor(rnd() * 4);
    for (let k = 0; k < n; k++) {
      const r = 9 + rnd() * 10;
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cloudMat);
      s.position.set((k - n / 2) * 11 + rnd() * 6, rnd() * 6 + (k % 2) * 5, rnd() * 8);
      s.scale.y = 0.7;
      c.add(s);
    }
    const a = (i / 9) * Math.PI * 2 + rnd();
    const d = 380 + rnd() * 120;
    c.position.set(Math.cos(a) * d, 70 + rnd() * 70, Math.sin(a) * d);
    c.lookAt(0, c.position.y, 0);
    clouds.add(c);
  }
  group.add(clouds);
  heavy.push(clouds);
  anim.push((_dt, t) => { clouds.rotation.y = t * 0.003; });

  // birds: small V shapes circling
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.6, 0.15, 0, 0, 0, 0.15, 0, 0, -0.15, 0.6, 0.15, 0, 0, 0, 0.15, 0, 0, -0.15], 3));
  const birds = new THREE.InstancedMesh(birdGeo, new THREE.MeshBasicMaterial({ color: 0x2a1a6e, side: THREE.DoubleSide }), 14);
  group.add(birds);
  const bm = new THREE.Matrix4(), bq = new THREE.Quaternion(), bs = new THREE.Vector3(1, 1, 1), bp = new THREE.Vector3();
  anim.push((_dt, t) => {
    for (let i = 0; i < 14; i++) {
      const a = t * 0.12 + i * 0.09;
      bp.set(Math.cos(a) * (60 + (i % 4) * 3), 30 + Math.sin(t * 2 + i) * 0.6 + (i % 3), Math.sin(a) * (60 + (i % 4) * 3));
      bq.setFromEuler(new THREE.Euler(0, -a, Math.sin(t * 9 + i) * 0.5));
      bs.set(1.6, 1 + Math.sin(t * 9 + i) * 0.6, 1.6);
      bm.compose(bp, bq, bs);
      birds.setMatrixAt(i, bm);
    }
    birds.instanceMatrix.needsUpdate = true;
  });

  // drifting petals / sparkles over the court
  const N = 220;
  const pg = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  const seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (rnd() - 0.5) * 60; pos[i * 3 + 1] = rnd() * 14; pos[i * 3 + 2] = (rnd() - 0.5) * 40; seed[i] = rnd() * 100;
  }
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const [pc, pcx] = canvas(32, 32);
  pcx.fillStyle = '#fff';
  pcx.beginPath(); pcx.ellipse(16, 16, 14, 7, 0.6, 0, Math.PI * 2); pcx.fill();
  const petals = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffb3e0, size: 0.22, map: toTexture(pc), transparent: true, alphaTest: 0.3, depthWrite: false }));
  petals.frustumCulled = false;
  heavy.push(petals);
  group.add(petals);
  anim.push((dt, t) => {
    for (let i = 0; i < N; i++) {
      const s = seed[i];
      pos[i * 3] += (1.2 + Math.sin(t * 0.7 + s) * 0.6) * dt;
      pos[i * 3 + 1] -= (0.35 + (s % 1) * 0.3) * dt;
      pos[i * 3 + 2] += Math.cos(t * 0.9 + s) * 0.5 * dt;
      if (pos[i * 3 + 1] < 0 || pos[i * 3] > 30) { pos[i * 3] = -30 + rnd() * 10; pos[i * 3 + 1] = 8 + rnd() * 8; pos[i * 3 + 2] = (rnd() - 0.5) * 40; }
    }
    (pg.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  });

  return {
    group, jumbo,
    update: (dt, t) => { for (const f of anim) f(dt, t); },
    setDetail: (high) => { for (const o of heavy) o.visible = high; },
  };
}
