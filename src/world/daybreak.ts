import * as THREE from 'three';
import * as BD from './backdrop';
import { World, Box, Kicker, WallPanel } from './collision';
import { Batcher } from './batcher';
import { Arena, Kit, addQuarterPipe, addKicker, addRails, addFunbox, addHoops, rampArt, RailDef } from './kit';
import { Interactives, BoostRing, LaunchPad, PowerSpawner, Drone, glow } from './interactive';
import { toon, inked } from '../render/toon';
import { courtTexture, toTexture, canvas, graffitiPiece, concreteTexture } from '../render/textures';
import { makeSky, DAWN } from '../render/sky';
import { mulberry32 } from '../core/math';
import { COLORS, HOOP } from '../config';
import { addHouse, addSakura } from './props';

// ---------------------------------------------------------------------------
// "DAYBREAK HEIGHTS" — a sloping hillside neighbourhood at sunrise. A grassy bank climbs
// to a hilltop lane with a long stone staircase and handrails; across the court a
// rideable retaining wall holds up a terrace road reached by two sloping streets, with
// a guardrail to grind along the top. Tiled roofs stack up the hills behind, power lines
// sag between poles, a TV tower crowns the ridge and the town below sits in morning mist.
// ---------------------------------------------------------------------------

function grassTexture(seed: number): THREE.CanvasTexture {
  const rnd = mulberry32(seed);
  const [c, x] = canvas(1024, 256);
  x.fillStyle = '#7ab85a'; x.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 18; i++) { x.fillStyle = i % 2 ? 'rgba(255,240,200,0.07)' : 'rgba(0,0,0,0.05)'; x.fillRect(i * 57, 0, 30, 256); }
  for (let i = 0; i < 220; i++) {
    x.fillStyle = ['#fff6e0', '#ffd400', '#ffffff', '#ffb0c8'][i % 4];
    x.beginPath(); x.arc(rnd() * 1024, 20 + rnd() * 236, 1.5 + rnd() * 2.5, 0, Math.PI * 2); x.fill();
  }
  x.fillStyle = '#8a8a80'; x.fillRect(0, 0, 1024, 12);
  return toTexture(c, { aniso: 8 });
}

function mistTexture(): THREE.CanvasTexture {
  const [c, x] = canvas(256, 64);
  const g = x.createRadialGradient(128, 32, 0, 128, 32, 128);
  g.addColorStop(0, 'rgba(255,240,235,0.85)'); g.addColorStop(1, 'rgba(255,240,235,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 64);
  return toTexture(c);
}

export function buildDaybreakArena(): Arena {
  const theme = DAWN;
  const group = new THREE.Group();
  group.name = 'arena';
  const B = new Batcher();
  const HX = 35, HZ = 25;
  const courtHalfLen = 23, courtHalfWid = 13;
  const rimX = courtHalfLen - 1.6;
  const world = new World(-HX, HX, -HZ, HZ);
  const k: Kit = { world, group, B };
  const rnd = mulberry32(6060);

  const floorTex = courtTexture(HX, HZ, courtHalfLen, courtHalfWid, rimX, HOOP.threePointRadius, {
    floor: '#8a7c8c', court: '#4a78b8', key: '#ff8a6a', lines: '#fffbe8', accent: '#ffd27a', logo: '#ffb0c8',
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), toon(0xffffff, { map: floorTex, bands: 2 }));
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  const stone = toon(0xffffff, { map: concreteTexture('#b8a8a0', 61), bands: 3 });
  const stoneDark = toon('#7a6a72', { bands: 3 });
  const asphalt = toon('#6a6270', { bands: 3 });
  const steel = toon('#e8eef8', { rim: 0.5, bands: 2 });
  const guard = toon('#f4f4f0', { rim: 0.5, bands: 2 });
  const lawn = toon('#7ab85a', { bands: 3 });
  const grass = toon(0xffffff, { map: grassTexture(7), bands: 3 });
  const TH = 3.2; // every deck sits at the same height so the whole rim links up

  // ---- NORTH: grassy hill bank up to the hilltop lane, split by a stone staircase
  const HZ0 = 15.5, HLEN = 6.5, STAIR = 2.8;
  for (const [a0, a1, n] of [[-26, -STAIR, 'hillW'], [STAIR, 26, 'hillE']] as const)
    addKicker(k, new Kicker('z', HZ0, 1, a0, a1, HLEN, TH, 1, n), grass, stoneDark, stone);
  world.add(new Box(-HX, HX, HZ0 + HLEN, HZ, TH, 'hilltop'));
  B.box(HX * 2, TH, HZ - HZ0 - HLEN, 0, TH / 2, (HZ0 + HLEN + HZ) / 2, stoneDark, 0.04);
  B.box(HX * 2, 0.08, HZ - HZ0 - HLEN, 0, TH + 0.04, (HZ0 + HLEN + HZ) / 2, asphalt);
  const STEPS = 8;
  for (let i = 0; i < STEPS; i++) {
    const z0 = HZ0 + (i * HLEN) / STEPS;
    const h = ((i + 1) * TH) / STEPS;
    world.add(new Box(-STAIR, STAIR, z0, HZ0 + HLEN, h, 'stairs'));
    B.box(STAIR * 2, h, HLEN / STEPS, 0, h / 2, z0 + HLEN / STEPS / 2, stone, 0.03);
  }
  // three handrails down the stairs: the long downhill grind
  const stairRails: RailDef[] = [-STAIR - 0.1, 0, STAIR + 0.1].map((x, i) => [
    new THREE.Vector3(x, 1.05, HZ0 - 0.2), new THREE.Vector3(x, TH + 0.95, HZ0 + HLEN - 0.2), `stairRail${i}`,
  ]);
  addRails(k, stairRails, steel, steel, 0.06);
  // north corners up to deck height
  for (const sx of [-1, 1]) {
    const minX = sx > 0 ? 26 : -HX, maxX = sx > 0 ? HX : -26;
    world.add(new Box(minX, maxX, HZ0, HZ0 + HLEN, TH, 'cornerN'));
    B.box(maxX - minX, TH, HLEN, (minX + maxX) / 2, TH / 2, HZ0 + HLEN / 2, stoneDark, 0.04);
  }

  // ---- SOUTH: retaining wall + terrace road, reached by two sloping streets
  const RZ = -19, SZ = -15.5, RLEN = 16;
  world.add(new Box(-HX, HX, -HZ, RZ, TH, 'terrace'));
  B.box(HX * 2, TH, HZ + RZ, 0, TH / 2, (RZ - HZ) / 2, stone, 0.05);
  B.box(HX * 2, 0.08, HZ + RZ, 0, TH + 0.04, (RZ - HZ) / 2, asphalt);
  const streetArt = toon(0xffffff, { map: rampArt('#7a7280', ['ASA', 'SLOPE'], 210, 1024, 300), bands: 3 });
  addKicker(k, new Kicker('x', -4, -1, RZ, SZ, RLEN, TH, 1, 'streetW'), streetArt, stone, steel);
  addKicker(k, new Kicker('x', 4, 1, RZ, SZ, RLEN, TH, 1, 'streetE'), streetArt, stone, steel);
  for (const sx of [-1, 1]) {
    const minX = sx > 0 ? 4 + RLEN : -HX, maxX = sx > 0 ? HX : -4 - RLEN;
    world.add(new Box(minX, maxX, RZ, SZ, TH, 'landing'));
    B.box(maxX - minX, TH, SZ - RZ, (minX + maxX) / 2, TH / 2, (RZ + SZ) / 2, stone, 0.04);
  }
  // the exposed stretch of retaining wall between the streets is rideable
  world.addWall(new WallPanel('x', RZ - 0.15, 0.15, -4, 4, TH, 'retainingWall'));
  {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.6), new THREE.MeshBasicMaterial({ map: toTexture(graffitiPiece('DAWN', 707, 1024, 360, 'tag')), transparent: true, alphaTest: 0.05 }));
    m.position.set(0, TH / 2, RZ + 0.02);
    group.add(m);
  }
  // guardrails: up each street's open edge, then the long run along the terrace lip
  const guards: RailDef[] = [];
  for (const sx of [-1, 1]) {
    guards.push([new THREE.Vector3(sx * 4.6, 1.0, SZ - 0.1), new THREE.Vector3(sx * (4 + RLEN), TH + 0.9, SZ - 0.1), `guardUp${sx}`]);
    guards.push([new THREE.Vector3(sx * (4 + RLEN), TH + 0.9, SZ - 0.1), new THREE.Vector3(sx * 27, TH + 0.9, SZ - 0.1), `guardTop${sx}`]);
  }
  guards.push([new THREE.Vector3(-19.5, TH + 0.9, RZ - 0.3), new THREE.Vector3(19.5, TH + 0.9, RZ - 0.3), 'terraceRail']);
  addRails(k, guards, guard, steel, 0.07);

  // ---- ends: stone bowls
  const R2 = 4.5, H2 = TH;
  const QX = 29;
  const dmax2 = Math.sqrt(R2 * R2 - (R2 - H2) ** 2);
  for (const dir of [1, -1] as const) {
    addQuarterPipe(k, {
      axis: 'x', start: dir * QX, dir, a0: SZ, a1: HZ0, R: R2, H: H2, deck: HX - QX - dmax2, name: `bowl${dir}`,
      surface: toon(0xffffff, { map: rampArt('#c09a8a', dir > 0 ? ['MORNING', 'ROLL'] : ['HILL', 'TOP'], 220 + dir, 1024, 300), bands: 3 }),
      capMat: stoneDark, deckMat: stone, copingMat: steel,
    });
  }

  // ---- flower planters with grindable ledges
  const ledges: RailDef[] = [];
  const planter = toon('#c8a088', { bands: 3 });
  for (const [cx, cz] of [[-9, -8.5], [9, 8.5]]) {
    ledges.push(addFunbox(k, cx, cz, 2.2, 0.5, 1.1, 0.7, planter, stoneDark));
    for (let i = -2; i <= 2; i++) B.add(new THREE.IcosahedronGeometry(0.35, 0), toon(['#ff8ab0', '#ffd400', '#ffffff'][(i + 2) % 3], { bands: 2 }), new THREE.Matrix4().setPosition(cx + i * 0.8, 0.95, cz), 0.02);
  }
  addRails(k, ledges, steel, null, 0.05);

  // ---- interactives
  const inter = new Interactives();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) inter.add(inter.pads, new LaunchPad(new THREE.Vector3(sx * 16.6, 0, sz * 8.2)));
  for (const [x, z] of [[0, 10.5], [0, -10.5], [-20.5, 11], [20.5, -11]]) inter.add(inter.boosts, new BoostRing(new THREE.Vector3(x, 0, z)));
  [[-6, 4], [6, -4], [-20, -7.5], [20, 7.5]].forEach(([x, z], i) => inter.add(inter.powers, new PowerSpawner(new THREE.Vector3(x, 0, z), 4 + i * 2)));
  // the morning delivery van works the terrace road
  inter.add(inter.drones, new Drone([new THREE.Vector3(-33, TH, -22.4), new THREE.Vector3(33, TH, -22.4)], 6, false, 'truck'));
  group.add(inter.group);

  const hoops = addHoops(k, rimX, COLORS.teamA.main, COLORS.teamB.main);

  // ---- arena dressing: power poles + sagging wires, vending machines, a bus stop, sakura
  const poleMat = toon('#8a7a6a', { bands: 3 });
  const wirePts: number[] = [];
  const poleTops: THREE.Vector3[][] = [[], []];
  for (let x = -33; x <= 33; x += 11) {
    for (const [row, z] of [[0, 24.4], [1, -24.4]] as const) {
      const base = TH;
      B.add(new THREE.CylinderGeometry(0.16, 0.22, 9, 6), poleMat, new THREE.Matrix4().setPosition(x, base + 4.5, z), 0.02);
      B.box(2.2, 0.14, 0.14, x, base + 8.4, z, poleMat);
      B.box(1.4, 0.12, 0.12, x, base + 7.6, z, poleMat);
      B.add(new THREE.CylinderGeometry(0.32, 0.32, 0.8, 8), toon('#9aa0a8', { bands: 2 }), new THREE.Matrix4().setPosition(x + 0.5, base + 6.8, z), 0.02);
      poleTops[row].push(new THREE.Vector3(x, base + 8.5, z));
    }
  }
  const sag = (a: THREE.Vector3, b: THREE.Vector3, dy: number, off: number) => {
    let prev = a.clone();
    for (let i = 1; i <= 10; i++) {
      const t = i / 10;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      p.y -= Math.sin(t * Math.PI) * dy;
      wirePts.push(prev.x, prev.y, prev.z + off, p.x, p.y, p.z + off);
      prev = p;
    }
  };
  for (const row of poleTops) for (let i = 0; i < row.length - 1; i++) for (const [off, yo] of [[-0.9, 0], [0, 0], [0.9, 0], [0, -0.8]]) {
    sag(row[i].clone().setY(row[i].y + yo), row[i + 1].clone().setY(row[i + 1].y + yo), 0.9, off);
  }
  // one pair of wires sweeps across the whole court from hilltop to terrace
  sag(poleTops[0][3].clone(), poleTops[1][3].clone(), 1.4, 0);
  {
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3));
    group.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x3a2a3a })));
  }
  // vending machines and a bus stop on the terrace road, glowing in the half-light
  for (const [vx, col] of [[-8, '#e83a4a'], [-6.9, '#3a7ac0'], [7.4, '#f0f0e8']] as const) {
    B.box(1.0, 1.9, 0.8, vx, TH + 0.95, -24.4, toon(col, { bands: 3 }), 0.03);
    const pan = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.9), glow(0xfff4d8, 1.4));
    pan.position.set(vx, TH + 1.3, -23.99);
    group.add(pan);
  }
  B.box(3.4, 0.12, 1.4, 14, TH + 2.4, -24.2, toon('#3a8a6a', { bands: 3 }), 0.03);
  for (const x of [12.5, 15.5]) B.box(0.1, 2.4, 0.1, x, TH + 1.2, -23.6, steel);
  B.box(3, 0.1, 0.5, 14, TH + 0.5, -24.4, poleMat, 0.02);
  // hilltop lane: a low stone wall with sakura and a shrine gate at the top of the stairs
  let seed = 900;
  for (const x of [-30, -21, -8, 8, 21, 30]) addSakura(B, x, TH, 24.1, 0.9, seed++);
  const vermilion = toon('#d8322a', { bands: 3, rim: 0.35 });
  for (const x of [-2.2, 2.2]) B.add(new THREE.CylinderGeometry(0.18, 0.22, 4.4, 8), vermilion, new THREE.Matrix4().setPosition(x, TH + 2.2, 24.2), 0.03);
  B.box(5.6, 0.32, 0.4, 0, TH + 4.5, 24.2, toon('#1a1a22'), 0.03);
  B.box(4.8, 0.24, 0.3, 0, TH + 3.8, 24.2, vermilion, 0.02);
  // parapet along the open bowl sides
  for (const sx of [-1, 1]) B.box(0.4, 1.0, HZ0 - SZ, sx * (HX - 0.2), TH + 0.5, (HZ0 + SZ) / 2, stoneDark, 0.03);

  // ---- the hillside town: terraced blocks rising north and to the sides, falling away south
  const groundY = (x: number, z: number) => {
    const side = Math.max(0, Math.abs(x) - HX);
    if (z >= -HZ) return TH + Math.max(0, z - HZ) * 0.32 + side * 0.22;
    return TH - (-HZ - z) * 0.38 + side * 0.12;
  };
  const walls = ['#f6efe2', '#e8dcc8', '#fff4ea', '#d8d0c8', '#f0d8c8', '#c8d8e0'].map((c) => toon(c, { bands: 3 }));
  const roofs = ['#3a4a6a', '#5a3a3a', '#2e5a5a', '#7a4a3a', '#4a4a5a'].map((c) => toon(c, { bands: 3, rim: 0.25 }));
  const terrace = toon('#a89a98', { bands: 3 });
  const treeMat = toon('#4a9a4a', { bands: 3 });
  const CELL = 9;
  for (let gx = -12; gx <= 12; gx++) for (let gz = -10; gz <= 12; gz++) {
    const cx = gx * CELL + (rnd() - 0.5) * 2, cz = gz * CELL + (rnd() - 0.5) * 2;
    if (Math.abs(cx) < HX + 6 && Math.abs(cz) < HZ + 5) continue;
    const r = Math.hypot(cx, cz * 1.2);
    if (r > 120) continue;
    const y = Math.round(groundY(cx, cz) * 2) / 2;
    const lowest = y - 14;
    B.box(CELL, y - lowest, CELL, cx, (y + lowest) / 2, cz, terrace);
    B.box(CELL, 0.1, CELL, cx, y + 0.05, cz, lawn);
    const pick = rnd();
    if (pick < 0.68) {
      const w = 4 + rnd() * 3, d = 4 + rnd() * 2.5, h = 3 + rnd() * (rnd() < 0.3 ? 4 : 1.5);
      addHouse(B, cx, y, cz, w, d, h, walls[Math.floor(rnd() * walls.length)], roofs[Math.floor(rnd() * roofs.length)], Math.round(rnd() * 3) * (Math.PI / 2) + (rnd() - 0.5) * 0.15);
    } else if (pick < 0.85) {
      for (let t = 0; t < 2; t++) {
        const tx = cx + (rnd() - 0.5) * 5, tz = cz + (rnd() - 0.5) * 5, s = 1.6 + rnd();
        B.box(0.4, 2, 0.4, tx, y + 1, tz, poleMat);
        B.add(new THREE.IcosahedronGeometry(s, 0), treeMat, new THREE.Matrix4().setPosition(tx, y + 2.6 + s * 0.6, tz), 0.03);
      }
    } else {
      addSakura(B, cx, y, cz, 1.3, seed++, 0);
    }
  }
  // the ridge: rolling green hills behind the town
  for (let i = 0; i < 14; i++) {
    const a = -Math.PI * 0.95 + (i / 13) * Math.PI * 0.9 + (rnd() - 0.5) * 0.1;
    const r = 150 + rnd() * 60;
    const s = 40 + rnd() * 30;
    B.add(new THREE.SphereGeometry(1, 12, 8), toon(i % 2 ? '#5a9a5a' : '#6aa860', { bands: 3 }),
      new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r * 0.9, groundY(0, 100) - 10, -Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(s * 1.4, s * 0.45, s)), 0.1);
  }
  B.build(group);

  // TV tower on the ridge, red and white with a blinking tip
  const blinkers: THREE.Mesh[] = [];
  {
    const tower = new THREE.Group();
    const segs = 7;
    for (let i = 0; i < segs; i++) {
      const r0 = 3.2 - i * 0.4, r1 = 3.2 - (i + 1) * 0.4;
      const seg = inked(new THREE.CylinderGeometry(Math.max(0.3, r1), r0, 8, 6, 1, true), toon(i % 2 ? '#f4f0ea' : '#e04a3a', { bands: 3, side: THREE.DoubleSide }), 0.05);
      seg.position.y = i * 8 + 4;
      tower.add(seg);
    }
    const deck = inked(new THREE.CylinderGeometry(3.6, 3.0, 2.4, 10), toon('#f4f0ea', { bands: 3 }), 0.05);
    deck.position.y = 38;
    tower.add(deck);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.3, 14, 6), toon('#e04a3a'));
    mast.position.y = 63;
    tower.add(mast);
    const bl = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), glow(0xff2020, 2.4));
    bl.position.y = 70.5;
    tower.add(bl); blinkers.push(bl);
    tower.position.set(-38, groundY(-38, 95) + 6, 95);
    group.add(tower);
  }

  // the town in the valley to the south and the sea beyond, under the rising sun
  {
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const town = new THREE.InstancedMesh(box, toon('#d8c0c0', { bands: 3 }), 320);
    const roofT = new THREE.InstancedMesh(new THREE.ConeGeometry(0.75, 0.5, 4).rotateY(Math.PI / 4).translate(0, 0.25, 0), toon('#4a4a6a', { bands: 3 }), 320);
    const m = new THREE.Matrix4(); const m2 = new THREE.Matrix4();
    let n = 0;
    for (let i = 0; i < 320; i++) {
      const x = (rnd() - 0.5) * 360, z = -70 - rnd() * 110;
      const y = Math.max(-24, groundY(x, z));
      const w = 5 + rnd() * 6, d = 5 + rnd() * 6, h = 3 + rnd() * (rnd() < 0.15 ? 18 : 5);
      m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(w, h, d));
      town.setMatrixAt(n, m);
      m2.compose(new THREE.Vector3(x, y + h, z), new THREE.Quaternion(), new THREE.Vector3(w, w * 0.6, d));
      roofT.setMatrixAt(n, m2);
      n++;
    }
    group.add(town, roofT);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 160).rotateX(-Math.PI / 2), toon('#8a9a7a', { bands: 2 }));
    ground.position.set(0, -24, -120);
    group.add(ground);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(1600, 600).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf0a8a0, fog: true }));
    sea.position.set(0, -24.5, -480);
    group.add(sea);
    // glitter path of the sun on the sea
    const glit = new THREE.Mesh(new THREE.PlaneGeometry(40, 500).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe0a0).multiplyScalar(1.4), transparent: true, opacity: 0.5, toneMapped: false, depthWrite: false }));
    glit.position.set(DAWN.sunDir.x * 480, -24.3, -480);
    glit.rotation.y = Math.atan2(DAWN.sunDir.x, -DAWN.sunDir.z) * -1;
    group.add(glit);
  }

  // morning mist banks drifting through the valley and between the hills
  const mistT = mistTexture();
  const mists: THREE.Sprite[] = [];
  for (let i = 0; i < 22; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistT, transparent: true, opacity: 0.55 + rnd() * 0.3, depthWrite: false, fog: true }));
    const south = i < 14;
    const x = (rnd() - 0.5) * 300, z = south ? -60 - rnd() * 120 : 50 + rnd() * 70;
    sp.position.set(x, south ? -18 + rnd() * 10 : groundY(x, z) + 2 + rnd() * 4, z);
    const s = 60 + rnd() * 80;
    sp.scale.set(s, s * 0.22, 1);
    sp.userData.vx = 0.6 + rnd() * 1.2;
    mists.push(sp);
    group.add(sp);
  }

  // a flock of birds circling over the valley
  const birds = new THREE.Group();
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.7, 0.25, 0, 0, 0, 0, 0, 0, 0, 0.7, 0.25, 0], 3));
    const mat = new THREE.LineBasicMaterial({ color: 0x3a2a3a });
    for (let i = 0; i < 12; i++) {
      const b = new THREE.LineSegments(g, mat);
      b.userData.o = new THREE.Vector3((rnd() - 0.5) * 10, (rnd() - 0.5) * 3, (rnd() - 0.5) * 10);
      b.userData.ph = rnd() * 6;
      birds.add(b);
    }
    group.add(birds);
  }

  group.add(makeSky(theme));
  const bd = new BD.Backdrop();
  BD.ridges(bd, [
    { r: 420, h: 260, base: -20, color: '#8a90c8', haze: '#f0b8c0', seed: 12, a0: Math.PI * 1.02, a1: Math.PI * 1.98 },
    { r: 340, h: 170, base: -20, color: '#6a8ab0', haze: '#d8b0c0', seed: 13, a0: Math.PI * 1.05, a1: Math.PI * 1.95 },
    { r: 520, h: 55, base: -26, color: '#b090b8', haze: '#f6c8b8', seed: 14, a0: 0.12, a1: 1.05 },
    { r: 540, h: 70, base: -26, color: '#a088b8', haze: '#f6c8b8', seed: 15, a0: 2.1, a1: 3.05 },
  ]);
  BD.viaductTrain(bd, new THREE.Vector3(-230, 9, -125), new THREE.Vector3(230, 9, -140), { cars: 6, color: '#f6f2ea', stripe: '#3a8a6a' });
  const chimney = new THREE.Group();
  for (let i = 0; i < 10; i++) { const seg = new THREE.Mesh(new THREE.CylinderGeometry(2.6 - i * 0.12, 2.8 - i * 0.12, 7, 10), toon(i % 2 ? '#e84a3a' : '#f6efe8', { bands: 3 })); seg.position.y = 3.5 + i * 7; chimney.add(seg); }
  chimney.position.set(120, -45, -170); bd.add(chimney);
  BD.smoke(bd, new THREE.Vector3(120, 26, -170), new THREE.Vector3(1.4, 0, 0.3));
  group.add(bd.group);
  group.add(new THREE.HemisphereLight(0xffe0e8, 0x6a5a8a, 1.35));
  const sun = new THREE.DirectionalLight(0xffc890, 1.55);
  sun.position.copy(theme.sunDir).multiplyScalar(60).setY(28);
  group.add(sun);
  const fill = new THREE.DirectionalLight(0x9ab0ff, 0.45);
  fill.position.set(-20, 30, 50);
  group.add(fill);

  const spawns: [THREE.Vector3[], THREE.Vector3[]] = [
    [new THREE.Vector3(-6, 0, 0), new THREE.Vector3(-11, 0, 5), new THREE.Vector3(-11, 0, -4)],
    [new THREE.Vector3(6, 0, 0), new THREE.Vector3(11, 0, -5), new THREE.Vector3(11, 0, 4)],
  ];
  const sky = group.getObjectByName('sky') as THREE.Mesh;
  return {
    id: 'daybreak', name: 'DAYBREAK HEIGHTS', track: 'morning',
    orbit: { rx: 42, rz: 34, h: 14 },
    fog: { color: theme.fog, near: 80, far: 420 },
    world, group, hoops, theme, courtHalfLen, courtHalfWid, spawns, inter,
    ambientInteractives: true,
    setDetail: (high) => { mists.forEach((m, i) => { m.visible = high || i % 2 === 0; }); birds.visible = high; },
    update(dt, t) {
      bd.update(dt, t);
      if (this.ambientInteractives) inter.update(dt, t, [], null);
      hoops[0].update(dt); hoops[1].update(dt);
      (sky.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      blinkers.forEach((b) => { (b.material as THREE.MeshBasicMaterial).color.setRGB(Math.sin(t * 2.2) > 0.4 ? 2.6 : 0.25, 0.05, 0.05); });
      for (const m of mists) { m.position.x += m.userData.vx * dt; if (m.position.x > 170) m.position.x = -170; }
      const a = t * 0.12;
      birds.children.forEach((b, i) => {
        const o = b.userData.o as THREE.Vector3;
        const ang = a + i * 0.05;
        b.position.set(Math.cos(ang) * 60 + o.x, 34 + o.y + Math.sin(t + i) * 0.5, -70 + Math.sin(ang) * 40 + o.z);
        b.rotation.y = -ang;
        b.scale.y = 0.4 + Math.abs(Math.sin(t * 7 + b.userData.ph)) * 1.2;
      });
    },
  };
}
