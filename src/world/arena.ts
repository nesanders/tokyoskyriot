import * as THREE from 'three';
import { World, Box, QuarterPipe, Kicker, Rail, Surface, Funbox, WallPanel } from './collision';
import { Interactives, BoostRing, LaunchPad, PowerSpawner, TagSpot, Drone } from './interactive';
import { Batcher } from './batcher';
import { Hoop } from './hoop';
import { buildDressing, Jumbotron } from './dressing';
import { toon, inked } from '../render/toon';
import {
  courtTexture, graffitiPiece, concreteTexture, toTexture, poster, neonSign, canvas, FONT_JP, FONT_BLOCK,
} from '../render/textures';
import { makeSky, makeSkyline, SUNSET, SkyTheme } from '../render/sky';
import { mulberry32 } from '../core/math';
import { COLORS, HOOP } from '../config';

export interface Arena {
  name: string;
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

type Axis = 'x' | 'z';
function mapper(axis: Axis, start: number, dir: number) {
  return (d: number, y: number, o: number): [number, number, number] =>
    axis === 'z' ? [o, y, start + dir * d] : [start + dir * d, y, o];
}

/** Smooth ramp surface strip along a profile y(d), d in [0, dEnd]. */
function rampSurface(profile: (d: number) => number, dEnd: number, segs: number, axis: Axis, start: number, dir: number, a0: number, a1: number, uvScale = 0.25): THREE.BufferGeometry {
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
function normaliseUV(g: THREE.BufferGeometry, flipU = false) {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  let mu = 0, mv = 0;
  for (let i = 0; i < uv.count; i++) { mu = Math.max(mu, uv.getX(i)); mv = Math.max(mv, uv.getY(i)); }
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i) / mu;
    uv.setXY(i, flipU ? 1 - u : u, uv.getY(i) / mv);
  }
}

/** Flat side cap filling the area under a profile. */
function sideCap(profile: (d: number) => number, dEnd: number, segs: number, axis: Axis, start: number, dir: number, o: number, facing: number): THREE.BufferGeometry {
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

function cylinderBetween(a: THREE.Vector3, b: THREE.Vector3, r: number, radial = 6): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r, r, len, radial, 1);
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(b, a).normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
  return g;
}

/** Graffiti-covered long texture for a ramp face. */
function rampArt(base: string, words: string[], seed: number, w = 2048, h = 320): THREE.CanvasTexture {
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

// ---------------------------------------------------------------------------
// Arena: "SHIBUYA SKYDECK" — a rooftop court at golden hour.
// ---------------------------------------------------------------------------

export function buildRooftopArena(): Arena {
  const theme = SUNSET;
  const group = new THREE.Group();
  group.name = 'arena';
  const B = new Batcher();

  // layout: the court grows a little, the skatepark around it a lot (more room between features)
  const QZ = 16.5, QX = 29; // where the side / end quarter pipes start
  const SPAN = 26; // side QPs run x in [-SPAN, SPAN]
  const HX = QX + 5.8, HZ = QZ + 6.3;
  const courtHalfLen = 23, courtHalfWid = 13;
  const rimX = courtHalfLen - 1.6;
  const world = new World(-HX, HX, -HZ, HZ);

  // ---- floor
  const floorTex = courtTexture(HX, HZ, courtHalfLen, courtHalfWid, rimX, HOOP.threePointRadius, {
    floor: '#3b2a8a', court: '#7b45ff', key: '#ff2e88', lines: '#fffbe0', accent: '#ffd400', logo: '#1ee3ff',
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), toon(0xffffff, { map: floorTex, bands: 2 }));
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  // ---- materials
  const rampMat = toon('#e9e2ff', { map: concreteTexture('#e9e2ff', 3), bands: 3 });
  const deckMat = toon('#4b3399', { bands: 3 });
  const capMat = toon('#2a1a6e', { bands: 2 });
  const steel = toon('#d8f6ff', { rim: 0.5, bands: 2 });
  const postMat = toon('#ff2e88', { bands: 2 });
  const fenceMat = new THREE.MeshBasicMaterial({ map: fenceTexture(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide });

  // ---- quarter pipes
  const R = 4.8, H = 3.6;
  const qps: QuarterPipe[] = [];
  const qpDefs: { axis: Axis; start: number; dir: 1 | -1; a0: number; a1: number; deck: number; words: string[]; base: string }[] = [
    { axis: 'z', start: QZ, dir: 1, a0: -SPAN, a1: SPAN, deck: HZ - QZ - Math.sqrt(R * R - (R - H) ** 2), words: ['FUNK', 'RAIDERS', 'ROLL', 'RIOT', 'BEAT'], base: '#f1e9ff' },
    { axis: 'z', start: -QZ, dir: -1, a0: -SPAN, a1: SPAN, deck: HZ - QZ - Math.sqrt(R * R - (R - H) ** 2), words: ['KOI', 'GRIND', 'TOKYO', 'DUNK', 'RIOT'], base: '#e8fbff' },
    { axis: 'x', start: QX, dir: 1, a0: -QZ, a1: QZ, deck: HX - QX - Math.sqrt(R * R - (R - H) ** 2), words: ['SKY', 'HOOP', 'JAM'], base: '#fff3e0' },
    { axis: 'x', start: -QX, dir: -1, a0: -QZ, a1: QZ, deck: HX - QX - Math.sqrt(R * R - (R - H) ** 2), words: ['ZOOM', 'FLY', 'KAZE'], base: '#ffe9f4' },
  ];
  qpDefs.forEach((q, i) => {
    const qp = world.add(new QuarterPipe(q.axis, q.start, q.dir, q.a0, q.a1, R, H, q.deck, `qp${i}`));
    qps.push(qp);
    const prof = (d: number) => qp.height(q.axis === 'z' ? (q.a0 + q.a1) / 2 : q.start + q.dir * d, q.axis === 'z' ? q.start + q.dir * d : (q.a0 + q.a1) / 2);
    const surf = rampSurface(prof, qp.dmax, 18, q.axis, q.start, q.dir, q.a0, q.a1);
    normaliseUV(surf, (q.axis === 'z') === (q.dir > 0));
    const art = rampArt(q.base, q.words, 40 + i);
    const mesh = new THREE.Mesh(surf, toon(0xffffff, { map: art, bands: 3 }));
    group.add(mesh);
    // side caps
    B.add(sideCap(prof, qp.dmax, 18, q.axis, q.start, q.dir, q.a0, -1), capMat);
    B.add(sideCap(prof, qp.dmax, 18, q.axis, q.start, q.dir, q.a1, 1), capMat);
    // deck block
    const dc = q.start + q.dir * (qp.dmax + q.deck / 2);
    const span = q.a1 - q.a0, mid = (q.a0 + q.a1) / 2;
    if (q.axis === 'z') B.box(span, H, q.deck, mid, H / 2, dc, deckMat, 0.04);
    else B.box(q.deck, H, span, dc, H / 2, mid, deckMat, 0.04);
    // coping rail
    const lip = qp.lip;
    const a = q.axis === 'z' ? new THREE.Vector3(q.a0 + 0.5, H + 0.05, lip) : new THREE.Vector3(lip, H + 0.05, q.a0 + 0.5);
    const b = q.axis === 'z' ? new THREE.Vector3(q.a1 - 0.5, H + 0.05, lip) : new THREE.Vector3(lip, H + 0.05, q.a1 - 0.5);
    world.addRail(new Rail(a, b, `coping${i}`, 'coping'));
    B.add(cylinderBetween(a, b, 0.07), steel, undefined, 0.02);
    // fence along the back of the deck
    const fh = 3.2;
    const back = q.start + q.dir * (qp.dmax + q.deck - 0.05);
    const fence = new THREE.Mesh(new THREE.PlaneGeometry(span, fh), fenceMat);
    fence.material.map!.repeat.set(span / 2, fh / 2);
    if (q.axis === 'z') fence.position.set(mid, H + fh / 2, back);
    else { fence.position.set(back, H + fh / 2, mid); fence.rotation.y = Math.PI / 2; }
    group.add(fence);
  });

  // ---- corner blocks (deck level) to close the bowl
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const minX = sx > 0 ? SPAN : -HX, maxX = sx > 0 ? HX : -SPAN;
    const minZ = sz > 0 ? QZ : -HZ, maxZ = sz > 0 ? HZ : -QZ;
    world.add(new Box(minX, maxX, minZ, maxZ, H, 'corner'));
    B.box(maxX - minX, H, maxZ - minZ, (minX + maxX) / 2, H / 2, (minZ + maxZ) / 2, deckMat, 0.04);
  }

  // ---- kickers (launch toward each hoop)
  const kickers: Kicker[] = [
    world.add(new Kicker('x', 12.5, 1, -7.4, -4.6, 2.8, 1.2, 1.6, 'kickerA')),
    world.add(new Kicker('x', -12.5, -1, 4.6, 7.4, 2.8, 1.2, 1.6, 'kickerB')),
  ];
  const kickArt = toon(0xffffff, { map: toTexture(graffitiPiece('UP!', 9, 512, 256, 'block')), bands: 3 });
  for (const k of kickers) {
    const prof = (d: number) => k.H * Math.pow(d / k.len, k.pow);
    const surf = rampSurface(prof, k.len, 10, k.axis, k.start, k.dir, k.a0, k.a1);
    normaliseUV(surf, (k.axis === 'z') === (k.dir > 0));
    group.add(new THREE.Mesh(surf, kickArt));
    B.add(sideCap(prof, k.len, 10, k.axis, k.start, k.dir, k.a0, -1), capMat, undefined, 0.03);
    B.add(sideCap(prof, k.len, 10, k.axis, k.start, k.dir, k.a1, 1), capMat, undefined, 0.03);
    const bx = k.start + k.dir * k.len;
    B.box(0.12, k.H, k.a1 - k.a0, bx - k.dir * 0.06, k.H / 2, (k.a0 + k.a1) / 2, capMat, 0.03);
    // steel lip
    B.add(cylinderBetween(new THREE.Vector3(bx, k.H, k.a0), new THREE.Vector3(bx, k.H, k.a1), 0.05), steel);
  }

  // ---- rails
  const railDefs: [THREE.Vector3, THREE.Vector3, string][] = [
    [new THREE.Vector3(-6.5, 0.78, 8.8), new THREE.Vector3(6.5, 0.78, 8.8), 'midA'],
    [new THREE.Vector3(-6.5, 0.78, -8.8), new THREE.Vector3(6.5, 0.78, -8.8), 'midB'],
    // descending handrails from the decks to the hoops: rail -> air -> dunk
    [new THREE.Vector3(5, H + 0.6, HZ - 0.8), new THREE.Vector3(18.8, 0.95, 4.0), 'handA'],
    [new THREE.Vector3(-5, H + 0.6, -HZ + 0.8), new THREE.Vector3(-18.8, 0.95, -4.0), 'handB'],
  ];
  // centre-court octagon ring: chained segments you can grind all the way round
  {
    const n = 8, r = 4.4, y = 0.55;
    for (let i = 0; i < n; i++) {
      if (i === 3 || i === 7) continue; // gaps facing each team's end so you can skate in
      const a0 = (i / n) * Math.PI * 2 + Math.PI / 8, a1 = ((i + 1) / n) * Math.PI * 2 + Math.PI / 8;
      railDefs.push([new THREE.Vector3(Math.cos(a0) * r, y, Math.sin(a0) * r), new THREE.Vector3(Math.cos(a1) * r, y, Math.sin(a1) * r), `ring${i}`]);
    }
  }
  // funboxes on the wings, each with a ledge rail along the top
  const funMat = toon('#ff9de0', { bands: 3 });
  const funTop = toon('#2a1a6e', { bands: 3 });
  for (const [cx, cz] of [[-9.5, 12.2], [9.5, -12.2]]) {
    const hx = 1.5, hz = 0.55, sl = 1.3, fh = 0.75;
    world.add(new Funbox(cx, cz, hx, hz, sl, fh, 'funbox'));
    const g = new THREE.BoxGeometry((hx + sl) * 2, fh, (hz + sl) * 2);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) pos.setXYZ(i, Math.sign(pos.getX(i)) * hx, fh / 2, Math.sign(pos.getZ(i)) * hz);
    g.computeVertexNormals();
    B.add(g, funMat, new THREE.Matrix4().setPosition(cx, fh / 2, cz), 0.03);
    B.box(hx * 2, 0.02, hz * 2, cx, fh + 0.01, cz, funTop);
    railDefs.push([new THREE.Vector3(cx - hx + 0.15, fh + 0.18, cz), new THREE.Vector3(cx + hx - 0.15, fh + 0.18, cz), 'ledge']);
  }
  for (const [a, b, name] of railDefs) {
    world.addRail(new Rail(a, b, name));
    B.add(cylinderBetween(a, b, 0.06), steel, undefined, 0.02);
    const len = a.distanceTo(b);
    const n = Math.max(2, Math.ceil(len / 3.2));
    for (let i = 0; i <= n; i++) {
      const t = 0.04 + (i / n) * 0.92;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      const g = world.groundAt(p.x, p.z);
      if (p.y - g < 0.15) continue;
      B.add(cylinderBetween(new THREE.Vector3(p.x, g, p.z), new THREE.Vector3(p.x, p.y - 0.04, p.z), 0.045, 5), postMat, undefined, 0.015);
    }
  }

  // ---- wall-ride billboards along both sidelines
  const wallTexA = toTexture(graffitiPiece('WALL RIDE', 77, 1024, 512, 'tag'));
  const wallTexB = toTexture(graffitiPiece('SKY RIOT', 78, 1024, 512, 'block'));
  for (const sz of [-1, 1]) {
    const wz = sz * 15.1, x0 = -4.8, x1 = 4.8, wh = 3.2, t = 0.12;
    world.add(new Box(x0, x1, wz - t, wz + t, wh, 'wallboard'));
    world.addWall(new WallPanel('x', wz, t, x0, x1, wh, 'board'));
    B.box(x1 - x0, wh, t * 2, 0, wh / 2, wz, toon('#1c1240', { bands: 3 }), 0.04);
    for (const face of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 0.2, wh - 0.3), new THREE.MeshBasicMaterial({ map: face * sz < 0 ? wallTexA : wallTexB }));
      m.position.set(0, wh / 2, wz + face * (t + 0.01));
      if (face < 0) m.rotation.y = Math.PI;
      group.add(m);
    }
    B.box(x1 - x0 + 0.3, 0.12, 0.34, 0, wh + 0.06, wz, toon('#ff2e88'), 0.02);
  }

  // ---- interactive objects
  const inter = new Interactives();
  for (const [x, z] of [[0, 12.2], [0, -12.2], [-19.5, -12], [19.5, 12]]) inter.add(inter.boosts, new BoostRing(new THREE.Vector3(x, 0, z)));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) inter.add(inter.pads, new LaunchPad(new THREE.Vector3(sx * 16.6, 0, sz * 8.2)));
  [[0, 6.4], [0, -6.4], [-15.5, 12.6], [15.5, -12.6]].forEach(([x, z], i) => inter.add(inter.powers, new PowerSpawner(new THREE.Vector3(x, 0, z), 4 + i * 2)));
  inter.add(inter.tags, new TagSpot('NORTH COPING', new THREE.Vector3(0, H + 0.55, QZ + 4.65), 500));
  inter.add(inter.tags, new TagSpot('SOUTH COPING', new THREE.Vector3(0, H + 0.55, -QZ - 4.65), 510));
  inter.add(inter.tags, new TagSpot('WEST BOX', new THREE.Vector3(-9.5, 1.95, 12.2), 520));
  inter.add(inter.tags, new TagSpot('EAST BOX', new THREE.Vector3(9.5, 1.95, -12.2), 530));
  inter.add(inter.drones, new Drone(-25.8, -11, 11, 3.0));
  inter.add(inter.drones, new Drone(25.8, -11, 11, 3.0));
  group.add(inter.group);

  // ---- hoops
  const hoops: [Hoop, Hoop] = [new Hoop(0, -rimX, COLORS.teamB.main), new Hoop(1, rimX, COLORS.teamA.main)];
  for (const h of hoops) {
    group.add(h.group);
    // stanchion collision
    const px = h.boardX - h.toCourt * 1.3;
    world.add(new Box(px - 0.6, px + 0.6, -0.8, 0.8, 4.2, 'stanchion'));
  }

  // ---- decoration on decks
  decorate(B, group, world, theme, H, HX, HZ, SPAN, QZ);
  const dressing = buildDressing(B, H, HX, HZ, SPAN, QZ, courtHalfLen, courtHalfWid);
  group.add(dressing.group);

  B.build(group);

  // ---- sky + skyline + lights
  group.add(makeSky(theme));
  group.add(makeSkyline(theme));

  const hemi = new THREE.HemisphereLight(0xfff0f8, 0x7a4fd0, 1.25);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe6c4, 1.9);
  sun.position.copy(theme.sunDir).multiplyScalar(-50).setY(60);
  group.add(sun);

  // lanterns strung across the court
  const lanterns = makeLanterns(SPAN, HZ);
  group.add(lanterns);

  const spawns: [THREE.Vector3[], THREE.Vector3[]] = [
    [new THREE.Vector3(-6, 0, 0), new THREE.Vector3(-10.5, 0, 5.5), new THREE.Vector3(-10.5, 0, -5.5)],
    [new THREE.Vector3(6, 0, 0), new THREE.Vector3(10.5, 0, -5.5), new THREE.Vector3(10.5, 0, 5.5)],
  ];

  const sky = group.getObjectByName('sky') as THREE.Mesh;
  return {
    name: 'SHIBUYA SKYDECK',
    world, group, hoops, theme, courtHalfLen, courtHalfWid, spawns, jumbo: dressing.jumbo,
    inter,
    ambientInteractives: true,
    setDetail: (high) => dressing.setDetail(high),
    update(dt, t) {
      dressing.update(dt, t);
      if (this.ambientInteractives) inter.update(dt, t, [], null);
      hoops[0].update(dt); hoops[1].update(dt);
      (sky.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      lanterns.rotation.y = Math.sin(t * 0.3) * 0.004;
    },
  };
}

function fenceTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(64, 64);
  ctx.strokeStyle = '#d8f6ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(64, 64);
  ctx.moveTo(64, 0); ctx.lineTo(0, 64);
  ctx.stroke();
  ctx.fillStyle = '#ff2e88';
  ctx.fillRect(0, 0, 64, 4);
  const t = toTexture(c, { repeat: true });
  return t;
}

function decorate(B: Batcher, group: THREE.Group, world: World, theme: SkyTheme, H: number, HX: number, HZ: number, SPAN: number, QZ: number) {
  const rnd = mulberry32(99);
  const acMat = toon('#c9c3e6', { bands: 3 });
  const acDark = toon('#2a1a6e');
  const pipeMat = toon('#ffd400', { bands: 2 });

  // AC units + pipes on the corner blocks
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cx = sx * (SPAN + 4), cz = sz * (QZ + 3.2);
    B.box(2.2, 1.4, 1.6, cx, H + 0.7, cz, acMat, 0.035);
    B.box(1.4, 0.1, 1.4, cx, H + 1.45, cz, acDark, 0);
    B.box(0.3, 0.3, 5, cx - sx * 1.6, H + 0.25, cz - sz * 1.0, pipeMat, 0.02);
  }

  // water tower on one corner (iconic silhouette)
  {
    const wt = new THREE.Group();
    const tank = inked(new THREE.CylinderGeometry(1.6, 1.6, 2.4, 10), toon('#ff4d2e', { bands: 3 }), 0.04);
    tank.position.y = 4.4;
    const roof = inked(new THREE.ConeGeometry(1.8, 1, 10), toon('#2a1a6e'), 0.04);
    roof.position.y = 6.1;
    wt.add(tank, roof);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const leg = inked(new THREE.BoxGeometry(0.18, 3.4, 0.18), toon('#2a1a6e'), 0.02);
      leg.position.set(Math.cos(a) * 1.2, 1.6, Math.sin(a) * 1.2);
      wt.add(leg);
    }
    wt.position.set(-SPAN - 4.5, H, QZ + 3.3);
    group.add(wt);
  }

  // big billboards behind the long decks, facing the court
  const posters = [
    poster('FUNK', 'RADIO 88.8', 5), poster('ROLL', 'NO RULES', 6), poster('RIOT', 'SKY LEAGUE', 7), poster('BEAT', 'ALL NIGHT', 8),
  ];
  posters.forEach((p, i) => {
    const tex = toTexture(p);
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    const w = 4.4, h = 6.6;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    const sz = i < 2 ? 1 : -1;
    const x = (i % 2 ? 1 : -1) * 16;
    plane.position.set(x, H + 4.6 + h / 2, sz * (HZ + 0.6));
    plane.rotation.y = sz > 0 ? Math.PI : 0;
    group.add(plane);
    // frame + stilts
    B.box(w + 0.4, h + 0.4, 0.2, x, plane.position.y, sz * (HZ + 0.75), acDark, 0.04);
    B.box(0.25, 4.6, 0.25, x - 1.6, H + 2.3, sz * (HZ + 0.75), acDark, 0.02);
    B.box(0.25, 4.6, 0.25, x + 1.6, H + 2.3, sz * (HZ + 0.75), acDark, 0.02);
  });

  // neon signs on the end decks
  const neon: [string, string, string, number][] = [
    ['スカイデッキ', '#1ee3ff', FONT_JP, 1], ['SKYDECK', '#ff2e88', FONT_BLOCK, -1],
  ];
  for (const [txt, col, font, sx] of neon) {
    const tex = toTexture(neonSign(txt, col, 1024, 256, font));
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), new THREE.MeshBasicMaterial({ map: tex }));
    plane.position.set(sx * (HX + 0.4), H + 4.2, 0);
    plane.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(plane);
    B.box(0.3, 3.4, 12.4, sx * (HX + 0.6), H + 4.2, 0, acDark, 0.04);
    B.box(0.25, 2.6, 0.25, sx * (HX + 0.6), H + 1.3, -4, acDark);
    B.box(0.25, 2.6, 0.25, sx * (HX + 0.6), H + 1.3, 4, acDark);
  }

  // graffiti wall panels on the end decks (behind the hoops), big and readable
  const words = ['RAIDERS', 'KOI'];
  words.forEach((wd, i) => {
    const sx = i === 0 ? -1 : 1;
    const tex = toTexture(graffitiPiece(wd, 300 + i, 1024, 512, 'tag'));
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05 }));
    plane.position.set(sx * (SPAN + 0.02), H * 0.5, (QZ + 3.1) * (i ? -1 : 1));
    plane.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
    plane.scale.setScalar(0.62);
    group.add(plane);
  });

  // parapet beyond everything + building body below the roof (seen past the fences)
  const body = toon(theme.buildingAlt, { bands: 3 });
  B.box(HX * 2 + 6, 30, 3, 0, -15 + H, HZ + 2.5, body);
  B.box(HX * 2 + 6, 30, 3, 0, -15 + H, -HZ - 2.5, body);
  B.box(3, 30, HZ * 2 + 2, HX + 2.5, -15 + H, 0, body);
  B.box(3, 30, HZ * 2 + 2, -HX - 2.5, -15 + H, 0, body);
  void world; void rnd;
}

function makeLanterns(SPAN: number, HZ: number): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(0.32, 8, 6);
  geo.scale(1, 1.25, 1);
  const red = new THREE.MeshToonMaterial({ color: 0xff3d5a, emissive: 0xff2040, emissiveIntensity: 0.55, gradientMap: toon(0).gradientMap });
  const warm = new THREE.MeshToonMaterial({ color: 0xfff0c0, emissive: 0xffc060, emissiveIntensity: 0.6, gradientMap: toon(0).gradientMap });
  const strings = [
    { a: new THREE.Vector3(-SPAN, 9.5, -HZ + 2), b: new THREE.Vector3(SPAN, 9.5, HZ - 2) },
    { a: new THREE.Vector3(-SPAN, 9.5, HZ - 2), b: new THREE.Vector3(SPAN, 9.5, -HZ + 2) },
    { a: new THREE.Vector3(0, 10.5, -HZ + 1), b: new THREE.Vector3(0, 10.5, HZ - 1) },
  ];
  const n = 22;
  const instR = new THREE.InstancedMesh(geo, red, strings.length * n);
  const instW = new THREE.InstancedMesh(geo, warm, strings.length * n);
  const m = new THREE.Matrix4();
  let ir = 0, iw = 0;
  const linePts: number[] = [];
  for (const s of strings) {
    let prev: THREE.Vector3 | null = null;
    for (let i = 0; i <= n * 2; i++) {
      const t = i / (n * 2);
      const p = new THREE.Vector3().lerpVectors(s.a, s.b, t);
      p.y -= Math.sin(t * Math.PI) * 2.2;
      if (prev) linePts.push(prev.x, prev.y + 0.35, prev.z, p.x, p.y + 0.35, p.z);
      prev = p;
      if (i % 2 === 1) {
        m.makeTranslation(p.x, p.y, p.z);
        if ((i >> 1) % 2) instR.setMatrixAt(ir++, m); else instW.setMatrixAt(iw++, m);
      }
    }
  }
  instR.count = ir; instW.count = iw;
  g.add(instR, instW);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
  g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x14082b })));
  return g;
}

export type { Surface };
