import * as THREE from 'three';
import { World, Box, QuarterPipe, Kicker, Rail, Funbox, WallPanel } from './collision';
import type { Interactives } from './interactive';
import { Batcher } from './batcher';
import { Hoop } from './hoop';
import type { Jumbotron } from './dressing';
import type { SkyTheme } from '../render/sky';
import { toon } from '../render/toon';
import { graffitiPiece, toTexture, canvas } from '../render/textures';
import { mulberry32 } from '../core/math';

// Shared building blocks for arenas: geometry helpers + composite builders that add
// both visuals and collision so every arena plays by the same rules.

export interface Arena {
  id: string;
  name: string;
  /** id of the match track that suits this arena */
  track: string;
  /** menu orbit camera radius / height */
  orbit: { rx: number; rz: number; h: number };
  fog: { color: string; near: number; far: number };
  /** optional reaction to a basket (fireworks etc.) */
  onScore?(team: number, at: THREE.Vector3): void;
  world: World;
  group: THREE.Group;
  hoops: [Hoop, Hoop];
  theme: SkyTheme;
  courtHalfLen: number;
  courtHalfWid: number;
  spawns: [THREE.Vector3[], THREE.Vector3[]];
  jumbo?: Jumbotron;
  inter: Interactives;
  /** when no match is running the arena animates its interactive props itself */
  ambientInteractives: boolean;
  setDetail(high: boolean): void;
  update(dt: number, t: number): void;
}

// ---------------------------------------------------------------------------
// Geometry helpers for ramps
// ---------------------------------------------------------------------------

export type Axis = 'x' | 'z';
function mapper(axis: Axis, start: number, dir: number) {
  return (d: number, y: number, o: number): [number, number, number] =>
    axis === 'z' ? [o, y, start + dir * d] : [start + dir * d, y, o];
}

/** Smooth ramp surface strip along a profile y(d), d in [0, dEnd]. */
export function rampSurface(profile: (d: number) => number, dEnd: number, segs: number, axis: Axis, start: number, dir: number, a0: number, a1: number, uvScale = 0.25): THREE.BufferGeometry {
  const map = mapper(axis, start, dir);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  let arc = 0;
  let prevY = profile(0), prevD = 0;
  for (let i = 0; i <= segs; i++) {
    const d = (i / segs) * dEnd;
    const y = profile(d);
    arc += Math.hypot(d - prevD, y - prevY);
    prevD = d; prevY = y;
    const e = 0.01;
    const s = (profile(Math.min(dEnd, d + e)) - profile(Math.max(0, d - e))) / (Math.min(dEnd, d + e) - Math.max(0, d - e));
    // normal in (d, y) plane = (-s, 1)
    const nl = Math.hypot(s, 1);
    const nd = -s / nl, ny = 1 / nl;
    const nWorld = axis === 'z' ? [0, ny, nd * dir] : [nd * dir, ny, 0];
    for (const o of [a0, a1]) {
      pos.push(...map(d, y, o));
      nor.push(...nWorld);
      uv.push((o - a0) * uvScale, arc * uvScale);
    }
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d2 = a + 3;
    // winding so that the face points along +normal
    const flip = (axis === 'z' ? dir > 0 : dir < 0);
    if (flip) idx.push(a, c, b, b, c, d2); else idx.push(a, b, c, b, d2, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Fully UV-mapped ramp surface (0..1 across) for unique graffiti textures. */
export function normaliseUV(g: THREE.BufferGeometry, flipU = false) {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  let mu = 0, mv = 0;
  for (let i = 0; i < uv.count; i++) { mu = Math.max(mu, uv.getX(i)); mv = Math.max(mv, uv.getY(i)); }
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i) / mu;
    uv.setXY(i, flipU ? 1 - u : u, uv.getY(i) / mv);
  }
}

/** Flat side cap filling the area under a profile. */
export function sideCap(profile: (d: number) => number, dEnd: number, segs: number, axis: Axis, start: number, dir: number, o: number, facing: number): THREE.BufferGeometry {
  const map = mapper(axis, start, dir);
  const pos: number[] = [];
  const corner = map(dEnd, 0, o);
  for (let i = 0; i < segs; i++) {
    const d0 = (i / segs) * dEnd, d1 = ((i + 1) / segs) * dEnd;
    const p0 = map(d0, profile(d0), o), p1 = map(d1, profile(d1), o);
    pos.push(...corner, ...p0, ...p1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  // make sure normals face `facing` along the span axis
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const comp = axis === 'z' ? n.getX(0) : n.getZ(0);
  if (Math.sign(comp) !== Math.sign(facing)) {
    for (let i = 0; i < pos.length; i += 9) {
      // swap p0/p1 to flip winding
      for (let k = 0; k < 3; k++) { const t = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = t; }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
  }
  return g;
}

export function cylinderBetween(a: THREE.Vector3, b: THREE.Vector3, r: number, radial = 6): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r, r, len, radial, 1);
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(b, a).normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
  return g;
}

/** Graffiti-covered long texture for a ramp face. */
export function rampArt(base: string, words: string[], seed: number, w = 2048, h = 320): THREE.CanvasTexture {
  const rnd = mulberry32(seed);
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  // scuffs + panel seams
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = `rgba(20,8,43,${0.03 + rnd() * 0.05})`;
    ctx.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 50, 2 + rnd() * 4);
  }
  ctx.fillStyle = 'rgba(20,8,43,0.25)';
  for (let x = 0; x < w; x += w / 16) ctx.fillRect(x, 0, 3, h);
  // coping stripe at the top (v = 1 is the lip)
  ctx.fillStyle = '#14082b';
  ctx.fillRect(0, 0, w, 10);
  // pieces
  const n = words.length;
  for (let i = 0; i < n; i++) {
    const piece = graffitiPiece(words[i], seed * 17 + i, 1024, 512, i % 2 ? 'block' : 'tag');
    const pw = Math.min(h * 1.9, (w / n) * 1.08) * (0.88 + rnd() * 0.12);
    const ph = pw / 2;
    const x = (i + 0.5) * (w / n) - pw / 2 + (rnd() - 0.5) * 60;
    ctx.save();
    ctx.translate(x + pw / 2, h * 0.52);
    ctx.drawImage(piece, -pw / 2, -ph / 2, pw, ph);
    ctx.restore();
  }
  const t = toTexture(c, { aniso: 8 });
  t.flipY = true;
  return t;
}


export function fenceTexture(color = '#d8f6ff', top = '#ff2e88'): THREE.CanvasTexture {
  const [c, ctx] = canvas(64, 64);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(64, 64);
  ctx.moveTo(64, 0); ctx.lineTo(0, 64);
  ctx.stroke();
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, 64, 4);
  const t = toTexture(c, { repeat: true });
  return t;
}

// ---------------------------------------------------------------------------
// Composite builders
// ---------------------------------------------------------------------------

export interface Kit { world: World; group: THREE.Group; B: Batcher; }

export interface QPDef {
  axis: Axis; start: number; dir: 1 | -1; a0: number; a1: number; R: number; H: number; deck: number;
  surface: THREE.Material; capMat: THREE.Material; deckMat: THREE.Material; copingMat?: THREE.Material | null; name?: string;
  /** flip the art's u so graffiti reads correctly from the court */
  flip?: boolean;
}

/** Quarter pipe (or bank) with side caps, deck block and optional coping rail. */
export function addQuarterPipe(k: Kit, q: QPDef): QuarterPipe {
  const { world, group, B } = k;
  const qp = world.add(new QuarterPipe(q.axis, q.start, q.dir, q.a0, q.a1, q.R, q.H, q.deck, q.name ?? 'qp'));
  const mid = (q.a0 + q.a1) / 2;
  const prof = (d: number) => qp.height(q.axis === 'z' ? mid : q.start + q.dir * d, q.axis === 'z' ? q.start + q.dir * d : mid);
  const surf = rampSurface(prof, qp.dmax, 22, q.axis, q.start, q.dir, q.a0, q.a1);
  normaliseUV(surf, q.flip ?? (q.axis === 'z') === (q.dir > 0));
  group.add(new THREE.Mesh(surf, q.surface));
  B.add(sideCap(prof, qp.dmax, 22, q.axis, q.start, q.dir, q.a0, -1), q.capMat);
  B.add(sideCap(prof, qp.dmax, 22, q.axis, q.start, q.dir, q.a1, 1), q.capMat);
  if (q.deck > 0.01) {
    const dc = q.start + q.dir * (qp.dmax + q.deck / 2);
    const span = q.a1 - q.a0;
    if (q.axis === 'z') B.box(span, q.H, q.deck, mid, q.H / 2, dc, q.deckMat, 0.04);
    else B.box(q.deck, q.H, span, dc, q.H / 2, mid, q.deckMat, 0.04);
  }
  if (q.copingMat) {
    const lip = qp.lip;
    const a = q.axis === 'z' ? new THREE.Vector3(q.a0 + 0.5, q.H + 0.05, lip) : new THREE.Vector3(lip, q.H + 0.05, q.a0 + 0.5);
    const b = q.axis === 'z' ? new THREE.Vector3(q.a1 - 0.5, q.H + 0.05, lip) : new THREE.Vector3(lip, q.H + 0.05, q.a1 - 0.5);
    world.addRail(new Rail(a, b, `${q.name ?? 'qp'}-coping`, 'coping'));
    B.add(cylinderBetween(a, b, 0.07), q.copingMat, undefined, 0.02);
  }
  return qp;
}

/** Kicker ramp with art, caps, back face and a steel lip. */
export function addKicker(k: Kit, kk: Kicker, art: THREE.Material, capMat: THREE.Material, steel: THREE.Material) {
  const { world, group, B } = k;
  world.add(kk);
  const prof = (d: number) => kk.H * Math.pow(d / kk.len, kk.pow);
  const surf = rampSurface(prof, kk.len, 10, kk.axis, kk.start, kk.dir, kk.a0, kk.a1);
  normaliseUV(surf, (kk.axis === 'z') === (kk.dir > 0));
  group.add(new THREE.Mesh(surf, art));
  B.add(sideCap(prof, kk.len, 10, kk.axis, kk.start, kk.dir, kk.a0, -1), capMat, undefined, 0.03);
  B.add(sideCap(prof, kk.len, 10, kk.axis, kk.start, kk.dir, kk.a1, 1), capMat, undefined, 0.03);
  const bx = kk.start + kk.dir * kk.len;
  if (kk.axis === 'x') {
    B.box(0.12, kk.H, kk.a1 - kk.a0, bx - kk.dir * 0.06, kk.H / 2, (kk.a0 + kk.a1) / 2, capMat, 0.03);
    B.add(cylinderBetween(new THREE.Vector3(bx, kk.H, kk.a0), new THREE.Vector3(bx, kk.H, kk.a1), 0.05), steel);
  } else {
    B.box(kk.a1 - kk.a0, kk.H, 0.12, (kk.a0 + kk.a1) / 2, kk.H / 2, bx - kk.dir * 0.06, capMat, 0.03);
    B.add(cylinderBetween(new THREE.Vector3(kk.a0, kk.H, bx), new THREE.Vector3(kk.a1, kk.H, bx), 0.05), steel);
  }
}

export type RailDef = [THREE.Vector3, THREE.Vector3, string];

/** Grind rails with support posts down to whatever is underneath. */
export function addRails(k: Kit, defs: RailDef[], mat: THREE.Material, postMat: THREE.Material | null, radius = 0.06, kind: 'rail' | 'coping' = 'rail') {
  const { world, B } = k;
  for (const [a, b, name] of defs) {
    world.addRail(new Rail(a, b, name, kind));
    B.add(cylinderBetween(a, b, radius, 8), mat, undefined, 0.02);
    if (!postMat) continue;
    const len = a.distanceTo(b);
    const n = Math.max(2, Math.ceil(len / 3.2));
    for (let i = 0; i <= n; i++) {
      const t = 0.04 + (i / n) * 0.92;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      const g = world.groundAt(p.x, p.z);
      if (p.y - g < 0.15 || p.y - g > 7) continue;
      B.add(cylinderBetween(new THREE.Vector3(p.x, g, p.z), new THREE.Vector3(p.x, p.y - 0.04, p.z), 0.045, 5), postMat, undefined, 0.015);
    }
  }
}

/** Funbox (sloped sides, flat top) with a ledge rail along its long axis. Returns the rail def. */
export function addFunbox(k: Kit, cx: number, cz: number, hx: number, hz: number, sl: number, fh: number, mat: THREE.Material, top: THREE.Material): RailDef {
  const { world, B } = k;
  world.add(new Funbox(cx, cz, hx, hz, sl, fh, 'funbox'));
  const g = new THREE.BoxGeometry((hx + sl) * 2, fh, (hz + sl) * 2);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) pos.setXYZ(i, Math.sign(pos.getX(i)) * hx, fh / 2, Math.sign(pos.getZ(i)) * hz);
  g.computeVertexNormals();
  B.add(g, mat, new THREE.Matrix4().setPosition(cx, fh / 2, cz), 0.03);
  B.box(hx * 2, 0.02, hz * 2, cx, fh + 0.01, cz, top);
  return hx >= hz
    ? [new THREE.Vector3(cx - hx + 0.15, fh + 0.18, cz), new THREE.Vector3(cx + hx - 0.15, fh + 0.18, cz), 'ledge']
    : [new THREE.Vector3(cx, fh + 0.18, cz - hz + 0.15), new THREE.Vector3(cx, fh + 0.18, cz + hz - 0.15), 'ledge'];
}

/** Freestanding wall-ride board running along x. */
export function addWallBoard(k: Kit, wz: number, x0: number, x1: number, wh: number, faceA: THREE.Material, faceB: THREE.Material, body: THREE.Material, cap: THREE.Material) {
  const { world, group, B } = k;
  const t = 0.12;
  world.add(new Box(x0, x1, wz - t, wz + t, wh, 'wallboard'));
  world.addWall(new WallPanel('x', wz, t, x0, x1, wh, 'board'));
  B.box(x1 - x0, wh, t * 2, (x0 + x1) / 2, wh / 2, wz, body, 0.04);
  for (const face of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 0.2, wh - 0.3), face * Math.sign(wz || 1) < 0 ? faceA : faceB);
    m.position.set((x0 + x1) / 2, wh / 2, wz + face * (t + 0.01));
    if (face < 0) m.rotation.y = Math.PI;
    group.add(m);
  }
  B.box(x1 - x0 + 0.3, 0.12, 0.34, (x0 + x1) / 2, wh + 0.06, wz, cap, 0.02);
}

/** Both hoops + stanchion collision. */
export function addHoops(k: Kit, rimX: number, colA: number, colB: number): [Hoop, Hoop] {
  const hoops: [Hoop, Hoop] = [new Hoop(0, -rimX, colB), new Hoop(1, rimX, colA)];
  for (const h of hoops) {
    k.group.add(h.group);
    const px = h.boardX - h.toCourt * 1.3;
    // collision matches what's drawn: a knee-high base pad and a slim post (the arm is overhead)
    k.world.add(new Box(px - 0.6, px + 0.6, -0.8, 0.8, 0.5, 'stanchion base'));
    k.world.add(new Box(px - 0.16, px + 0.16, -0.16, 0.16, 4.15, 'stanchion post'));
  }
  return hoops;
}

export function graffitiMat(word: string, seed: number, font: 'tag' | 'block' = 'tag') {
  return new THREE.MeshBasicMaterial({ map: toTexture(graffitiPiece(word, seed, 1024, 512, font)) });
}

export { Box, Kicker, WallPanel, Rail, QuarterPipe, toon, canvas, mulberry32 };
