import * as THREE from 'three';
import * as BD from './backdrop';
import { World, Box } from './collision';
import { Batcher } from './batcher';
import { Arena, Kit, addQuarterPipe, addRails, addWallBoard, addHoops, rampArt, RailDef } from './kit';
import { Interactives, BoostRing, PowerSpawner, Drone, Geyser, WindGust, glow } from './interactive';
import { toon, inked } from '../render/toon';
import { courtTexture, toTexture, canvas, FONT_JP } from '../render/textures';
import { makeSky, DAYSKY } from '../render/sky';
import { mulberry32 } from '../core/math';
import { makePagoda, addSakura, Waterfall, Petals, addHouse } from './props';
import { COLORS, HOOP } from '../config';

// ---------------------------------------------------------------------------
// "CLOUDREACH ISLE" — a court on a floating island above a sea of clouds.
// Grassy banks, rock mesas you ride updrafts onto, rope rails sliding down to the
// hoops, wind gusts that push fliers and the ball, a sky-skiff circling the court.
// ---------------------------------------------------------------------------

function grassTexture(seed: number): THREE.CanvasTexture {
  const rnd = mulberry32(seed);
  const [c, x] = canvas(1024, 256);
  x.fillStyle = '#6ab84a'; x.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 18; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)'; x.fillRect(i * 57, 0, 30, 256); }
  for (let i = 0; i < 420; i++) {
    x.fillStyle = ['#fff6e0', '#ff9de0', '#ffb8dc', '#ffffff', '#ffc6e2'][i % 5];
    const fx = rnd() * 1024, fy = 20 + rnd() * 236;
    x.beginPath(); x.arc(fx, fy, 2 + rnd() * 3, 0, Math.PI * 2); x.fill();
  }
  x.fillStyle = '#4a3a2a'; x.fillRect(0, 0, 1024, 10);
  const t = toTexture(c, { aniso: 8 });
  return t;
}

function cloudTexture(): THREE.CanvasTexture {
  const [c, x] = canvas(512, 512);
  x.fillStyle = '#bfe4ff'; x.fillRect(0, 0, 512, 512);
  const rnd = mulberry32(77);
  for (let i = 0; i < 90; i++) {
    const r = 20 + rnd() * 70, px = rnd() * 512, py = rnd() * 512;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  return toTexture(c, { repeat: true });
}

export function buildIsleArena(): Arena {
  const theme = DAYSKY;
  const group = new THREE.Group();
  group.name = 'arena';
  const B = new Batcher();
  const HX = 35, HZ = 25;
  const courtHalfLen = 23, courtHalfWid = 13;
  const rimX = courtHalfLen - 1.6;
  const world = new World(-HX, HX, -HZ, HZ);
  const k: Kit = { world, group, B };
  const rnd = mulberry32(3131);

  const floorTex = courtTexture(HX, HZ, courtHalfLen, courtHalfWid, rimX, HOOP.threePointRadius, {
    floor: '#6aa85a', court: '#d8c8a8', key: '#3a7ac0', lines: '#fffbe8', accent: '#c42a24', logo: '#ffd27a',
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), toon(0xffffff, { map: floorTex, bands: 2 }));
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  const rock = toon('#8a7a9a', { bands: 3 });
  const rockDark = toon('#5a4a6a', { bands: 3 });
  const wood = toon('#a86a3a', { bands: 3 });
  const woodDark = toon('#6a3a1a', { bands: 3 });
  const rope = toon('#e8d8a8', { bands: 2, rim: 0.3 });
  const roofMat = toon('#3a6ac0', { bands: 3, rim: 0.3 });
  const leaf = toon('#5ac04a', { bands: 3 });

  // ---- grassy banks along the long sides, wooden bowls at the ends
  const R = 7.5, H = 3.8, QZ = 15.5, SPAN = 26;
  const dmax = Math.sqrt(R * R - (R - H) ** 2);
  for (const dir of [1, -1] as const) {
    addQuarterPipe(k, {
      axis: 'z', start: dir * QZ, dir, a0: -SPAN, a1: SPAN, R, H, deck: HZ - QZ - dmax, name: `hill${dir}`,
      surface: toon(0xffffff, { map: grassTexture(10 + dir), bands: 3 }), capMat: rockDark, deckMat: rock, copingMat: wood,
    });
  }
  const R2 = 4.2, H2 = 3.2, QX = 29;
  const dmax2 = Math.sqrt(R2 * R2 - (R2 - H2) ** 2);
  for (const dir of [1, -1] as const) {
    addQuarterPipe(k, {
      axis: 'x', start: dir * QX, dir, a0: -QZ, a1: QZ, R: R2, H: H2, deck: HX - QX - dmax2, name: `dock${dir}`,
      surface: toon(0xffffff, { map: rampArt('#c88a52', dir > 0 ? ['SKY', 'SAIL'] : ['WIND', 'HIGH'], 140 + dir, 1024, 300), bands: 3 }),
      capMat: woodDark, deckMat: wood, copingMat: rope,
    });
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const minX = sx > 0 ? SPAN : -HX, maxX = sx > 0 ? HX : -SPAN;
    const minZ = sz > 0 ? QZ : -HZ, maxZ = sz > 0 ? HZ : -QZ;
    world.add(new Box(minX, maxX, minZ, maxZ, H, 'corner'));
    B.box(maxX - minX, H, maxZ - minZ, (minX + maxX) / 2, H / 2, (minZ + maxZ) / 2, rock, 0.04);
  }

  // ---- rock mesas with grassy tops; rope rails slide from them toward the hoops
  const MESA_H = 4.2;
  const mesas: [number, number][] = [[-12, 8], [12, -8]];
  for (const [mx, mz] of mesas) {
    world.add(new Box(mx - 1.6, mx + 1.6, mz - 1.6, mz + 1.6, MESA_H, 'mesa'));
    B.box(3.2, MESA_H, 3.2, mx, MESA_H / 2, mz, rock, 0.05);
    for (let i = 0; i < 5; i++) {
      const g = new THREE.IcosahedronGeometry(1.1 + rnd() * 0.6, 0);
      B.add(g, rockDark, new THREE.Matrix4().setPosition(mx + (rnd() - 0.5) * 2.6, 0.6 + rnd() * 2.8, mz + (rnd() - 0.5) * 2.6), 0.04);
    }
    B.add(new THREE.CylinderGeometry(2.3, 2.1, 0.3, 8), leaf, new THREE.Matrix4().setPosition(mx, MESA_H + 0.05, mz), 0.03);
    // a little shrine lantern on top
    B.box(0.4, 1, 0.4, mx + 1, MESA_H + 0.7, mz + 1, wood, 0.02);
  }
  const ropes: RailDef[] = [
    [new THREE.Vector3(-12, MESA_H + 0.6, 8), new THREE.Vector3(-18.4, 0.95, 3.6), 'ropeW'],
    [new THREE.Vector3(12, MESA_H + 0.6, -8), new THREE.Vector3(18.4, 0.95, -3.6), 'ropeE'],
  ];
  addRails(k, ropes, rope, null, 0.07);
  // vermilion bridge between the hill tops across the court: the lacquered handrail is the grind line
  const vermilion = toon('#d8322a', { bands: 3, rim: 0.35 });
  const gold = toon('#ffc94a', { rim: 0.6, bands: 2 });
  const bz0 = -QZ - dmax + 0.3, bz1 = QZ + dmax - 0.3;
  addRails(k, [[new THREE.Vector3(0, H + 0.4, bz0), new THREE.Vector3(0, H + 0.4, bz1), 'bridge']], vermilion, null, 0.09);
  for (let z = bz0 + 0.6; z < bz1 - 0.4; z += 0.9) B.box(1.5, 0.1, 0.4, 0, H + 0.05, z, woodDark);
  for (let z = bz0 + 1; z < bz1; z += 3.2) {
    for (const x of [-0.75]) {
      B.box(0.14, 0.9, 0.14, x, H + 0.45, z, vermilion, 0.02);
      B.add(new THREE.SphereGeometry(0.12, 6, 5), gold, new THREE.Matrix4().setPosition(x, H + 0.95, z));
    }
  }
  B.box(0.08, 0.08, bz1 - bz0, -0.75, H + 0.85, 0, vermilion);
  // torii gates framing each end of the bridge
  for (const zz of [bz0 - 1.8, bz1 + 1.8]) {
    for (const x of [-2.4, 2.4]) B.add(new THREE.CylinderGeometry(0.22, 0.26, 5.2, 8), vermilion, new THREE.Matrix4().setPosition(x, H + 2.6, zz), 0.03);
    B.box(6.6, 0.4, 0.5, 0, H + 5.3, zz, toon('#1a1a22'), 0.03);
    B.box(5.8, 0.3, 0.35, 0, H + 4.5, zz, vermilion, 0.02);
    B.box(0.3, 0.8, 0.3, 0, H + 4.9, zz, vermilion);
  }
  // ---- wind-chime banners to wall ride
  const [bc, bx] = canvas(512, 256);
  bx.fillStyle = '#3a6ac0'; bx.fillRect(0, 0, 512, 256);
  bx.fillStyle = '#fffbe8'; bx.font = `150px ${FONT_JP}`; bx.textAlign = 'center'; bx.textBaseline = 'middle'; bx.fillText('風', 256, 130);
  const bannerA = new THREE.MeshBasicMaterial({ map: toTexture(bc) });
  addWallBoard(k, 13.4, 3.5, 11, 3.0, bannerA, bannerA, woodDark, wood);
  addWallBoard(k, -13.4, -11, -3.5, 3.0, bannerA, bannerA, woodDark, wood);

  // ---- interactives: updraft vents, wind gusts, skiff, the usual pickups
  const inter = new Interactives();
  const vents: [number, number, number][] = [[-12, 4.6, 15], [12, -4.6, 15], [-16.6, -8.2, 13], [16.6, 8.2, 13]];
  for (const [vx, vz, lift] of vents) {
    const v = new Geyser(new THREE.Vector3(vx, 0, vz), 1.3, 3, 3, 'wind', lift);
    inter.geysers.push(v);
    inter.addMesh(v.mesh);
  }
  const wind = new WindGust(15, 3.2, 6.5, new THREE.Vector3(34, 10, 24));
  inter.wind = wind;
  inter.addMesh(wind.streaks);
  for (const [x, z] of [[0, 10.5], [0, -10.5], [-19, -10], [19, 10]]) inter.add(inter.boosts, new BoostRing(new THREE.Vector3(x, 0, z)));
  [[-5, 5], [5, -5], [-20, 6], [20, -6]].forEach(([x, z], i) => inter.add(inter.powers, new PowerSpawner(new THREE.Vector3(x, 0, z), 4 + i * 2)));
  const loop = [new THREE.Vector3(-25.5, 1.4, -11.5), new THREE.Vector3(25.5, 1.4, -11.5), new THREE.Vector3(25.5, 1.4, 11.5), new THREE.Vector3(-25.5, 1.4, 11.5)];
  inter.add(inter.drones, new Drone(loop, 4.2, true, 'skiff'));
  group.add(inter.group);

  const hoops = addHoops(k, rimX, COLORS.teamA.main, COLORS.teamB.main);

  // ---- island: rocky underside with a ring of waterfalls pouring off into the clouds
  const under = new THREE.Mesh(new THREE.CylinderGeometry(52, 6, 46, 10, 3), rockDark);
  under.position.y = -23.2;
  under.scale.set(1, 1, 0.75);
  group.add(under);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(52.5, 52, 1.2, 10), leaf);
  rim.position.y = -0.62;
  rim.scale.set(1, 1, 0.75);
  group.add(rim);
  const falls: Waterfall[] = [];
  const water = new THREE.MeshBasicMaterial({ color: 0x5ab8f0, toneMapped: false });
  const addFall = (parent: THREE.Object3D, x: number, y: number, z: number, ry: number, w: number, h: number, speed = 1.6) => {
    const f = new Waterfall(w, h, speed);
    f.group.position.set(x, y, z);
    f.group.rotation.y = ry;
    parent.add(f.group);
    falls.push(f);
    return f;
  };
  // streams cross the back lawns and spill off the island edge
  for (const [sx, sz, ry] of [[-16, 1, 0], [16, -1, Math.PI]] as const) {
    const z0 = sz * 25, z1 = sz * 38.6;
    const ch = new THREE.Mesh(new THREE.PlaneGeometry(6, Math.abs(z1 - z0)).rotateX(-Math.PI / 2), water);
    ch.position.set(sx, H + 0.06, (z0 + z1) / 2);
    group.add(ch);
    addFall(group, sx, H + 0.05, z1, ry, 6.5, 70, 2.0);
  }
  addFall(group, 51, 0.2, 9, Math.PI / 2, 8, 70, 1.8);
  addFall(group, -51, 0.2, -9, -Math.PI / 2, 8, 70, 1.8);

  // back lawns behind the hills: raised terraces with sakura groves and little houses
  const lawn = toon('#7ac05a', { bands: 3 });
  const plaster = toon('#f6efe2', { bands: 3 });
  const blueRoof = toon('#2a4aa8', { bands: 3, rim: 0.3 });
  for (const sz of [-1, 1]) {
    B.box(70, H, 13, 0, H / 2, sz * 31.5, rock, 0.04);
    B.box(70, 0.2, 13, 0, H + 0.1, sz * 31.5, lawn);
  }
  for (const [hx, hz, rot] of [[-27, 30, 0.2], [-5, 33, -0.1], [27, -30, 0.2], [5, -33, -0.1], [30, 33, 0.4], [-30, -33, 0.4]] as const)
    addHouse(B, hx, H, hz, 5, 4, 3, plaster, blueRoof, rot);

  // pagodas: one towering behind each hoop, smaller ones on the lawns
  const ISLE_PAGODA = { wall: '#f6efe2', pillar: '#c42a24', roof: '#24408e', trim: '#ffc94a' };
  for (const sx of [-1, 1]) {
    const pg = makePagoda(5, 8, ISLE_PAGODA);
    pg.position.set(sx * 45, 0, 0);
    group.add(pg);
    // stone lanterns flanking it
    for (const z of [-7, 7]) {
      B.box(1, 0.4, 1, sx * 38, 0.2, z, rock, 0.03);
      B.box(0.4, 1.8, 0.4, sx * 38, 1.3, z, rock, 0.02);
      B.box(1.1, 0.8, 1.1, sx * 38, 2.6, z, toon('#ffe9b0', { rim: 0.6 }), 0.03);
      B.add(new THREE.ConeGeometry(1.0, 0.7, 4).rotateY(Math.PI / 4), rockDark, new THREE.Matrix4().setPosition(sx * 38, 3.35, z), 0.03);
    }
  }
  for (const [px, pz, t, b] of [[-8, 31, 3, 4.2], [8, -31, 3, 4.2]] as const) {
    const pg = makePagoda(t, b, ISLE_PAGODA);
    pg.position.set(px, H, pz);
    group.add(pg);
  }

  // cherry trees everywhere
  let seed = 500;
  for (const [tx, tz, ty, sc] of [[-30, 20, H, 1.1], [30, -20, H, 1.1], [-30, -20, H, 1.1], [30, 20, H, 1.1], [-18, 23.5, H, 0.9], [18, -23.5, H, 0.9], [6, 23.5, H, 0.9], [-6, -23.5, H, 0.9]] as const) addSakura(B, tx, ty, tz, sc, seed++);
  for (let i = 0; i < 26; i++) {
    const sz = i % 2 ? 1 : -1;
    const tx = -32 + rnd() * 64, tz = sz * (27 + rnd() * 10);
    if (Math.abs(Math.abs(tx) - 16) < 4.5) continue; // keep the streams clear
    addSakura(B, tx, H, tz, 1 + rnd() * 0.5, seed++);
  }
  for (const sx of [-1, 1]) for (const z of [-14, -10, 10, 14]) addSakura(B, sx * (41 + rnd() * 6), 0, z + rnd() * 2, 1.2 + rnd() * 0.4, seed++);
  const petals = new Petals(420, new THREE.Vector3(36, 14, 26), 0xffb8dc);
  group.add(petals.points);

  // prayer-flag lines between the pagodas over the court
  {
    const pts: number[] = [];
    const flags = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.5, 0.6), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), 220);
    const m4 = new THREE.Matrix4(); const fc = new THREE.Color();
    let fi = 0;
    for (const z of [-6, 6]) {
      let prev: THREE.Vector3 | null = null;
      for (let i = 0; i <= 60; i++) {
        const t = i / 60;
        const p = new THREE.Vector3(-HX + 2.3 + t * (HX * 2 - 4.6), 10 - Math.sin(t * Math.PI) * 2.2, z);
        if (prev) pts.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
        prev = p;
        if (i % 2 === 0 && fi < 220) { m4.makeTranslation(p.x, p.y - 0.35, p.z); flags.setMatrixAt(fi, m4); flags.setColorAt(fi, fc.set([0x3a7ac0, 0xfffbe8, 0xd9262b, 0xff9fcd, 0xffd400][fi % 5])); fi++; }
      }
    }
    flags.count = fi;
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    group.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x4a3a2a })), flags);
  }

  B.build(group);

  // ---- sky world: cloud sea, puffs, floating rocks with waterfalls and shrines, airships, sun
  group.add(makeSky(theme));
  const ctex = cloudTexture();
  ctex.repeat.set(10, 10);
  const cloudSea = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ctex, color: 0xffffff, fog: true }));
  cloudSea.position.y = -45;
  group.add(cloudSea);
  const bd = new BD.Backdrop();
  BD.cloudPeaks(bd, [
    { a: 0.4, r: 520, h: 230, w: 120 }, { a: 0.75, r: 600, h: 170, w: 110 }, { a: 2.3, r: 560, h: 260, w: 140 },
    { a: 3.6, r: 500, h: 150, w: 90 }, { a: 4.4, r: 620, h: 210, w: 130 }, { a: 5.5, r: 540, h: 180, w: 100 },
  ], '#8a9ad8', '#fbfcff', -48);
  BD.birds(bd, [{ c: [0, 30, 0], r: 70, n: 8, speed: 0.1 }, { c: [40, 50, -60], r: 40, n: 6, speed: 0.14 }], '#3a3a6a');
  BD.aircraft(bd, 1, { alt: [120, 150], seed: 61 });
  group.add(bd.group);
  const puffMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: toon(0).gradientMap, emissive: 0x9ac8ff, emissiveIntensity: 0.35 });
  const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), puffMat, 140);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 140; i++) {
    const a = rnd() * Math.PI * 2, r = 80 + rnd() * 260, s = 8 + rnd() * 22;
    m4.compose(new THREE.Vector3(Math.cos(a) * r, -40 + rnd() * 12 + (i < 30 ? 50 + rnd() * 60 : 0), Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(s * 1.6, s * 0.7, s));
    puffs.setMatrixAt(i, m4);
  }
  group.add(puffs);
  // floating rocks: each a grassy cap on an inverted crag; the big ones carry a pagoda,
  // sakura and a waterfall pouring off the lip into the void
  const islets = new THREE.Group();
  const isletDefs: { x: number; y: number; z: number; s: number; pagoda: number; fall: boolean }[] = [
    { x: -40, y: 34, z: 78, s: 13, pagoda: 5, fall: true },
    { x: 70, y: 22, z: -62, s: 11, pagoda: 3, fall: true },
    { x: 95, y: 40, z: 40, s: 8, pagoda: 0, fall: true },
    { x: -95, y: 18, z: -45, s: 9, pagoda: 3, fall: true },
    { x: 20, y: 52, z: -110, s: 7, pagoda: 0, fall: true },
    { x: -130, y: 30, z: 60, s: 6, pagoda: 0, fall: false },
    { x: 140, y: 10, z: -10, s: 10, pagoda: 0, fall: true },
    { x: -20, y: 8, z: -130, s: 9, pagoda: 3, fall: false },
  ];
  isletDefs.forEach((d, i) => {
    const g = new THREE.Group();
    const IB = new Batcher();
    const s = d.s;
    IB.add(new THREE.ConeGeometry(s, s * 2.2, 8).rotateX(Math.PI), rockDark, new THREE.Matrix4().setPosition(0, -s * 1.1, 0), 0.06);
    for (let r = 0; r < 4; r++) IB.add(new THREE.IcosahedronGeometry(s * (0.3 + rnd() * 0.2), 0), rock, new THREE.Matrix4().setPosition((rnd() - 0.5) * s, -s * (0.3 + rnd() * 0.6), (rnd() - 0.5) * s), 0.05);
    IB.add(new THREE.CylinderGeometry(s, s * 0.96, 0.8, 8), leaf, new THREE.Matrix4().setPosition(0, 0, 0), 0.05);
    const nTrees = Math.round(s / 3);
    for (let t = 0; t < nTrees; t++) {
      const a = rnd() * Math.PI * 2, rr = s * (0.45 + rnd() * 0.35);
      addSakura(IB, Math.cos(a) * rr, 0.4, Math.sin(a) * rr, s / 10, seed++, 0);
    }
    IB.build(g);
    if (d.pagoda) {
      const pg = makePagoda(d.pagoda, s * 0.45, ISLE_PAGODA);
      pg.position.set(-s * 0.1, 0.4, -s * 0.15);
      g.add(pg);
    }
    if (d.fall) {
      // pond on the cap feeding the fall; face the court so it reads from the arena
      const toCourt = Math.atan2(-d.x, -d.z);
      const pond = new THREE.Mesh(new THREE.CircleGeometry(s * 0.3, 14).rotateX(-Math.PI / 2), water);
      pond.position.set(Math.sin(toCourt) * s * 0.5, 0.45, Math.cos(toCourt) * s * 0.5);
      g.add(pond);
      addFall(g, Math.sin(toCourt) * (s * 0.98), 0.45, Math.cos(toCourt) * (s * 0.98), toCourt, s * 0.4, 80, 1.5);
    }
    g.position.set(d.x, d.y, d.z);
    g.userData.bob = i * 1.7;
    islets.add(g);
  });
  group.add(islets);
  // airships
  const ships = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const sh = new THREE.Group();
    const balloon = inked(new THREE.SphereGeometry(1, 14, 10).scale(10, 3.4, 3.4), toon(['#ffc94a', '#ff6a6a', '#fffbe8'][i], { bands: 3, rim: 0.4 }), 0.08);
    const gond = inked(new THREE.BoxGeometry(7, 1.6, 2.2), woodDark, 0.05);
    gond.position.y = -4.2;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.4, 0.25), roofMat);
    fin.position.set(-9, 0, 0);
    const prop = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 0.3), woodDark);
    prop.position.set(-4.5, -4.2, 0);
    prop.name = 'prop';
    sh.add(balloon, gond, fin, prop);
    sh.userData.r = 110 + i * 35; sh.userData.speed = 0.02 + i * 0.008; sh.userData.y = 25 + i * 12; sh.userData.a = i * 2.1;
    ships.add(sh);
  }
  group.add(ships);

  group.add(new THREE.HemisphereLight(0xffffff, 0x6a8a7a, 1.3));
  const sun = new THREE.DirectionalLight(0xfff4e0, 1.6);
  sun.position.copy(theme.sunDir).multiplyScalar(60);
  group.add(sun);

  const spawns: [THREE.Vector3[], THREE.Vector3[]] = [
    [new THREE.Vector3(-6, 0, 0), new THREE.Vector3(-9, 0, 5), new THREE.Vector3(-9, 0, -4)],
    [new THREE.Vector3(6, 0, 0), new THREE.Vector3(9, 0, -5), new THREE.Vector3(9, 0, 4)],
  ];
  const sky = group.getObjectByName('sky') as THREE.Mesh;
  return {
    id: 'isle', name: 'CLOUDREACH ISLE', track: 'skyward',
    orbit: { rx: 46, rz: 36, h: 16 },
    fog: { color: theme.fog, near: 90, far: 520 },
    world, group, hoops, theme, courtHalfLen, courtHalfWid, spawns, inter,
    ambientInteractives: true,
    setDetail: (high) => { puffs.visible = high; wind.streaks.visible = high; petals.points.visible = high; },
    update(dt, t) {
      bd.update(dt, t);
      if (this.ambientInteractives) inter.update(dt, t, [], null);
      hoops[0].update(dt); hoops[1].update(dt);
      (sky.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      for (const f of falls) f.update(dt, t);
      petals.update(dt, t, wind.active ? 3 : 1);
      ctex.offset.x += dt * 0.004;
      islets.children.forEach((g) => { g.position.y += Math.sin(t * 0.4 + g.userData.bob) * dt * 0.3; });
      ships.children.forEach((sh) => {
        const a = sh.userData.a + t * sh.userData.speed;
        sh.position.set(Math.cos(a) * sh.userData.r, sh.userData.y + Math.sin(t * 0.3 + a) * 1.5, Math.sin(a) * sh.userData.r);
        sh.rotation.y = -a - Math.PI / 2;
        const p = sh.getObjectByName('prop'); if (p) p.rotation.x += dt * 20;
      });
    },
  };
}

void glow;
