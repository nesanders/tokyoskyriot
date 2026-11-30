import * as THREE from 'three';
import * as BD from './backdrop';
import { World, Box, Kicker, WallPanel } from './collision';
import { Batcher } from './batcher';
import { Arena, Kit, addQuarterPipe, addKicker, addRails, addFunbox, addHoops, rampArt, RailDef } from './kit';
import { Interactives, BoostRing, LaunchPad, PowerSpawner, Drone, glow } from './interactive';
import { toon, inked } from '../render/toon';
import { courtTexture, toTexture, neonSign, canvas, graffitiPiece, FONT_JP, FONT_BLOCK, FONT_TAG, FONT_MONO } from '../render/textures';
import { makeSky, makeSkyline, EVENING } from '../render/sky';
import { mulberry32 } from '../core/math';
import { COLORS, HOOP } from '../config';

// ---------------------------------------------------------------------------
// "HARBOR SHOTENGAI" — an old harbor-town shopping street at golden evening.
// Shopfronts you can wall-ride, awnings to grind, a seawall bowl at each end, and a
// delivery truck that barrels down the cross street through centre court.
// ---------------------------------------------------------------------------

interface Shop { jp: string; en: string; col: string; kind: 'window' | 'shutter' | 'arcade' | 'bar'; }
const SHOPS: Shop[] = [
  { jp: 'ラーメン', en: 'NOODLE', col: '#d9262b', kind: 'window' }, { jp: 'レコード', en: 'RECORDS', col: '#1a6ac0', kind: 'window' },
  { jp: 'ゲーム', en: 'GAME CENTER', col: '#7a2cff', kind: 'arcade' }, { jp: 'たばこ', en: 'TOBACCO', col: '#2a8a4a', kind: 'shutter' },
  { jp: '洋服', en: 'SURPLUS', col: '#6a5a3a', kind: 'window' }, { jp: 'バー', en: 'HARBOR LOUNGE', col: '#c42a8a', kind: 'bar' },
  { jp: '電気', en: 'ELECTRIC', col: '#ffb000', kind: 'window' }, { jp: '花屋', en: 'FLOWERS', col: '#ff6aa8', kind: 'shutter' },
  { jp: '喫茶', en: 'COFFEE', col: '#8a4a2a', kind: 'window' }, { jp: '酒', en: 'LIQUOR', col: '#2a4a8a', kind: 'shutter' },
  { jp: 'コイン', en: 'LAUNDRY', col: '#1ea0a0', kind: 'window' }, { jp: '本', en: 'BOOKS', col: '#5a3a8a', kind: 'shutter' },
];

function shopFront(s: Shop, seed: number): THREE.CanvasTexture {
  const rnd = mulberry32(seed);
  const [c, x] = canvas(512, 512);
  // facade
  x.fillStyle = '#e8dcc8'; x.fillRect(0, 0, 512, 512);
  // sign board
  x.fillStyle = s.col; x.fillRect(0, 40, 512, 120);
  x.strokeStyle = '#14082b'; x.lineWidth = 8; x.strokeRect(4, 40, 504, 120);
  x.fillStyle = '#fffbe8'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `82px ${FONT_JP}`; x.fillText(s.jp, 256, 92);
  x.font = `24px ${FONT_BLOCK}`; x.fillText(s.en, 256, 145);
  // ground floor
  const y0 = 190;
  if (s.kind === 'shutter') {
    x.fillStyle = '#a8aab8'; x.fillRect(30, y0, 452, 322);
    x.fillStyle = 'rgba(20,8,43,0.25)';
    for (let yy = y0; yy < 512; yy += 14) x.fillRect(30, yy, 452, 3);
    const tag = graffitiPiece(['FUNK', 'OOP', 'SKY', 'ROLL', 'KAZE'][Math.floor(rnd() * 5)], seed, 512, 256, 'tag');
    x.drawImage(tag, 40, y0 + 60, 432, 216);
  } else {
    const win = s.kind === 'arcade' ? '#2a0a4a' : s.kind === 'bar' ? '#3a0a2a' : '#ffe9b0';
    x.fillStyle = '#3a2a2a'; x.fillRect(20, y0, 472, 322);
    x.fillStyle = win; x.fillRect(36, y0 + 16, 300, 220);
    x.fillStyle = '#ffe0a0'; x.fillRect(360, y0 + 16, 116, 306); // door
    x.fillStyle = 'rgba(20,8,43,0.35)'; x.fillRect(416, y0 + 16, 4, 306);
    // shelves / display / screens
    for (let i = 0; i < 10; i++) {
      x.fillStyle = s.kind === 'arcade' ? ['#1ee3ff', '#ff2e88', '#ffd400', '#5cff6a'][i % 4] : `hsl(${Math.floor(rnd() * 360)},70%,60%)`;
      const bx = 50 + (i % 5) * 56, by = y0 + 40 + Math.floor(i / 5) * 90;
      x.fillRect(bx, by, 40, s.kind === 'arcade' ? 50 : 36);
    }
    if (s.kind === 'bar') { x.font = `40px ${FONT_TAG}`; x.fillStyle = '#ff9de0'; x.fillText('OPEN', 186, y0 + 200); }
  }
  // upper floor windows
  return toTexture(c);
}

export function buildStreetArena(): Arena {
  const theme = EVENING;
  const group = new THREE.Group();
  group.name = 'arena';
  const B = new Batcher();
  const HX = 35, HZ = 23;
  const courtHalfLen = 23, courtHalfWid = 13;
  const rimX = courtHalfLen - 1.6;
  const world = new World(-HX, HX, -HZ, HZ);
  const k: Kit = { world, group, B };
  const rnd = mulberry32(4242);

  // ---- street floor: asphalt with a painted court and road markings
  const floorTex = courtTexture(HX, HZ, courtHalfLen, courtHalfWid, rimX, HOOP.threePointRadius, {
    floor: '#4a4658', court: '#5a6a8a', key: '#d9262b', lines: '#fff6e0', accent: '#ffd400', logo: '#fff6e0',
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), toon(0xffffff, { map: floorTex, bands: 2 }));
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);
  // zebra crossing on the cross street
  const zebra = toon('#fff6e0');
  for (const sz of [-1, 1]) for (let i = 0; i < 6; i++) B.box(0.5, 0.02, 2.2, -3.75 + i * 1.5, 0.012, sz * 14.6, zebra);

  const concrete = toon('#b8aca0', { bands: 3 });
  const darkStone = toon('#5a4e58', { bands: 3 });
  const steel = toon('#d8f6ff', { rim: 0.5, bands: 2 });
  const rust = toon('#c45a2a', { bands: 2 });
  const curb = toon('#9a9098', { bands: 3 });

  // ---- shop rows on both sides: solid facades you can wall-ride, sidewalks, awnings to grind
  const FZ = 17, GAP = 4.5, END = 30, SW = 15.8;
  const awnings: RailDef[] = [];
  const guard: RailDef[] = [];
  let shopIdx = 0;
  for (const sz of [-1, 1]) {
    for (const [x0, x1] of [[-END, -GAP], [GAP, END]]) {
      const minZ = sz > 0 ? FZ : -HZ, maxZ = sz > 0 ? HZ : -FZ;
      world.add(new Box(x0, x1, minZ, maxZ, 7.5, 'facade'));
      world.addWall(new WallPanel('x', sz * (FZ + 0.15), 0.15, x0, x1, 7.5, 'shopfront'));
      // sidewalk curb
      const sMin = sz > 0 ? SW : -FZ, sMax = sz > 0 ? FZ : -SW;
      world.add(new Box(x0, x1, sMin, sMax, 0.22, 'sidewalk'));
      B.box(x1 - x0, 0.22, FZ - SW, (x0 + x1) / 2, 0.11, sz * (SW + FZ) / 2, curb, 0.02);
      // shops along the run
      const n = Math.round((x1 - x0) / 6.4);
      const w = (x1 - x0) / n;
      for (let i = 0; i < n; i++) {
        const cx = x0 + w * (i + 0.5);
        const shop = SHOPS[shopIdx++ % SHOPS.length];
        const hgt = 7.5 + Math.floor(rnd() * 3) * 1.6;
        const body = toon(['#e8dcc8', '#d8c8b8', '#c8d0d8', '#e0c8c0'][i % 4], { bands: 3 });
        B.box(w, hgt, HZ - FZ, cx, hgt / 2, sz * (FZ + HZ) / 2, body, 0.04);
        const front = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, 5.6), new THREE.MeshBasicMaterial({ map: shopFront(shop, 900 + shopIdx) }));
        front.position.set(cx, 2.8, sz * (FZ - 0.01));
        if (sz > 0) front.rotation.y = Math.PI;
        group.add(front);
        // upper-floor windows (lit)
        for (let f = 0; f < Math.floor((hgt - 6) / 1.6) + 1; f++) for (const wx of [-1.4, 1.4]) {
          const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9), rnd() < 0.6 ? glow(0xffd78a, 1.1) : new THREE.MeshBasicMaterial({ color: 0x2a2440 }));
          win.position.set(cx + wx, 6.4 + f * 1.6, sz * (FZ - 0.02));
          if (sz > 0) win.rotation.y = Math.PI;
          group.add(win);
        }
        // striped awning with a grindable front bar
        const awn = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.6, 1.3), new THREE.MeshToonMaterial({ color: i % 2 ? 0xff6a6a : 0x6ab0ff, side: THREE.DoubleSide, gradientMap: toon(0).gradientMap }));
        awn.position.set(cx, 2.75, sz * (FZ - 0.6));
        awn.rotation.x = sz * (Math.PI / 2 - 0.45);
        group.add(awn);
        awnings.push([new THREE.Vector3(cx - w / 2 + 0.45, 2.4, sz * (FZ - 1.15)), new THREE.Vector3(cx + w / 2 - 0.45, 2.4, sz * (FZ - 1.15)), 'awning']);
        // vertical neon sign sticking out over the sidewalk
        if (i % 2 === 0) {
          const t = toTexture(neonSign(shop.jp, ['#ff2e88', '#1ee3ff', '#ffd400', '#5cff6a'][i % 4], 128, 384, FONT_JP, '#1a0a2a'));
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 2.4), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, toneMapped: false }));
          sign.position.set(cx + w / 2 - 0.2, 5.2, sz * (FZ - 0.5));
          sign.rotation.y = Math.PI / 2;
          group.add(sign);
        }
      }
      // low guard rails along the curb (with gaps)
      for (let gx = x0 + 3; gx < x1 - 6; gx += 11) guard.push([new THREE.Vector3(gx, 0.75, sz * (SW - 0.4)), new THREE.Vector3(gx + 5, 0.75, sz * (SW - 0.4)), 'guard']);
      // power poles
      for (let px = x0 + 2; px < x1; px += 9.5) {
        world.add(new Box(px - 0.18, px + 0.18, sz * (SW + 0.3) - 0.18, sz * (SW + 0.3) + 0.18, 8.5, 'pole'));
        B.box(0.32, 8.5, 0.32, px, 4.25, sz * (SW + 0.3), toon('#6a5a4a', { bands: 3 }), 0.02);
        B.box(1.8, 0.14, 0.14, px, 7.9, sz * (SW + 0.3), toon('#3a3030'), 0);
      }
    }
  }
  addRails(k, awnings, steel, null, 0.05);
  addRails(k, guard, steel, rust, 0.055);
  // overhead power lines (decor)
  {
    const pts: number[] = [];
    for (const sz of [-1, 1]) for (const yy of [7.6, 7.9]) {
      for (let x = -END; x < END; x += 1) {
        const sag = (xx: number) => yy - Math.sin(((xx + END) % 9.5) / 9.5 * Math.PI) * 0.5;
        pts.push(x, sag(x), sz * (SW + 0.3), x + 1, sag(x + 1), sz * (SW + 0.3));
      }
    }
    // shopping street banner lines across the street with little flags
    for (const x of [-18, -9, 9, 18]) for (let z = -FZ; z < FZ; z += 0.8) {
      const yy = (zz: number) => 6.8 - Math.cos((zz / FZ) * Math.PI / 2) * 1.0;
      pts.push(x, yy(z), z, x, yy(z + 0.8), z + 0.8);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x1a1020 })));
    const flagGeo = new THREE.ConeGeometry(0.22, 0.45, 3).rotateX(Math.PI);
    const flags = new THREE.InstancedMesh(flagGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), 200);
    let fi = 0;
    const m4 = new THREE.Matrix4();
    const fc = new THREE.Color();
    for (const x of [-18, -9, 9, 18]) for (let z = -FZ + 0.6; z < FZ; z += 1.2) {
      const yy = 6.8 - Math.cos((z / FZ) * Math.PI / 2) * 1.0;
      m4.makeTranslation(x, yy - 0.25, z);
      flags.setMatrixAt(fi, m4);
      flags.setColorAt(fi, fc.set([0xff3d3d, 0xffd400, 0x1ee3ff, 0x5cff6a, 0xff9de0][fi % 5]));
      fi++;
    }
    flags.count = fi;
    group.add(flags);
  }

  // ---- seawall bowls at both ends
  const R = 4.5, H = 3.4, QX = 27.5;
  const dmax = Math.sqrt(R * R - (R - H) ** 2);
  for (const dir of [1, -1] as const) {
    addQuarterPipe(k, {
      axis: 'x', start: dir * QX, dir, a0: -FZ, a1: FZ, R, H, deck: HX - QX - dmax, name: `seawall${dir}`,
      surface: toon(0xffffff, { map: rampArt('#b8b0b8', dir > 0 ? ['HARBOR', 'PORT', 'NIGHT'] : ['DOCKS', 'SALT', 'WAVE'], 120 + dir, 1536, 320), bands: 3 }),
      capMat: darkStone, deckMat: concrete, copingMat: steel,
    });
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const minX = sx > 0 ? END : -HX, maxX = sx > 0 ? HX : -END;
    const minZ = sz > 0 ? FZ : -HZ, maxZ = sz > 0 ? HZ : -FZ;
    world.add(new Box(minX, maxX, minZ, maxZ, H, 'corner'));
    B.box(maxX - minX, H, maxZ - minZ, (minX + maxX) / 2, H / 2, (minZ + maxZ) / 2, concrete, 0.04);
  }
  // seawall railing + harbor beyond
  for (const sx of [-1, 1]) {
    for (let z = -HZ; z <= HZ; z += 2) B.box(0.12, 1.1, 0.12, sx * (HX - 0.2), H + 0.55, z, steel);
    B.box(0.14, 0.1, HZ * 2, sx * (HX - 0.2), H + 1.1, 0, steel, 0.02);
  }
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ color: 0x3a4a9a, gradientMap: toon(0).gradientMap, emissive: 0x201040, emissiveIntensity: 0.4 }));
  sea.position.y = -3;
  group.add(sea);
  // gantry cranes + container stacks + a freighter on the horizon
  const craneA = toon('#ff4d2e', { bands: 3 }), craneB = toon('#fff4ea', { bands: 3 });
  for (const [cx, cz] of [[95, -40], [110, 15], [-100, 30]]) {
    const cr = new THREE.Group();
    for (const lx of [-4, 4]) for (const lz of [-3, 3]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.8, 26, 0.8), craneA); leg.position.set(lx, 13, lz); cr.add(leg); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 40), craneB); beam.position.set(0, 26, -6); cr.add(beam);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(3, 2.5, 3), craneA); cab.position.set(0, 24, 4); cr.add(cab);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.5, 6, 4), glow(0xff2020, 2)); light.position.set(0, 27.5, -25); cr.add(light);
    cr.position.set(cx, -3, cz);
    cr.lookAt(0, -3, 0);
    group.add(cr);
  }
  const ship = new THREE.Group();
  const hullS = new THREE.Mesh(new THREE.BoxGeometry(60, 6, 10), toon('#2a3a5a', { bands: 3 })); hullS.position.y = 1; ship.add(hullS);
  for (let i = 0; i < 10; i++) { const ct = new THREE.Mesh(new THREE.BoxGeometry(5, 2.5, 8), toon(['#ff6a00', '#1ea0a0', '#d9262b', '#ffd400'][i % 4], { bands: 3 })); ct.position.set(-22 + i * 5, 5.25, 0); ship.add(ct); }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(6, 8, 9), toon('#fff4ea', { bands: 3 })); bridge.position.set(26, 8, 0); ship.add(bridge);
  ship.position.set(-60, -3, -170);
  ship.rotation.y = 0.2;
  group.add(ship);

  // ---- court features: plank kickers, planter funboxes, a bus stop
  const plank = toon(0xffffff, { map: toTexture(graffitiPiece('RAMP', 33, 512, 256, 'block')), bands: 3 });
  addKicker(k, new Kicker('x', 11.5, 1, -6.4, -3.6, 2.6, 1.1, 1.6, 'plankA'), plank, darkStone, steel);
  addKicker(k, new Kicker('x', -11.5, -1, 3.6, 6.4, 2.6, 1.1, 1.6, 'plankB'), plank, darkStone, steel);
  const planter = toon('#8a7a6a', { bands: 3 });
  const soil = toon('#4a8a3a', { bands: 3 });
  const ledges: RailDef[] = [];
  for (const [cx, cz] of [[-11, 9.6], [11, -9.6]]) ledges.push(addFunbox(k, cx, cz, 1.6, 0.6, 1.2, 0.7, planter, soil));
  addRails(k, ledges, steel, null, 0.05);
  // vending machines on the sidewalk (solid)
  for (const [vx, sz] of [[-22, 1], [-7.5, -1], [7.5, 1], [22, -1], [-14, -1], [14, 1]] as const) {
    const vz = sz * (FZ - 0.45);
    world.add(new Box(vx - 0.5, vx + 0.5, vz - 0.35, vz + 0.35, 1.9, 'vending'));
    B.box(1.0, 1.9, 0.7, vx, 0.95, vz, toon(['#ff2e88', '#1ee3ff', '#ffd400', '#5cff6a'][Math.floor(Math.abs(vx)) % 4], { bands: 3 }), 0.03);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.2), glow(0xfff6e0, 1.3));
    panel.position.set(vx, 1.15, vz - sz * 0.36);
    if (sz < 0) panel.rotation.y = Math.PI;
    group.add(panel);
  }
  // street lamps (bell-shaped heads) on the curb
  for (const sz of [-1, 1]) for (let x = -26; x <= 26; x += 13) {
    if (Math.abs(x) < 5) continue;
    B.box(0.18, 5, 0.18, x + 4, 2.5, sz * (SW - 0.9), toon('#2a2440'), 0.02);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI), glow(0xffe0a0, 1.8));
    head.position.set(x + 4, 5, sz * (SW - 0.9));
    group.add(head);
  }
  // railroad-style crossing lights at the cross street
  const crossLights: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const px = sx * (GAP + 0.6), pz = sz * (SW - 0.4);
    B.box(0.15, 3.2, 0.15, px, 1.6, pz, toon('#fff6e0'), 0.02);
    B.add(new THREE.BoxGeometry(1.4, 0.18, 0.06).rotateZ(0.6), toon('#d9262b'), new THREE.Matrix4().setPosition(px, 2.5, pz));
    B.add(new THREE.BoxGeometry(1.4, 0.18, 0.06).rotateZ(-0.6), toon('#d9262b'), new THREE.Matrix4().setPosition(px, 2.5, pz));
    for (const lx of [-0.3, 0.3]) {
      const l = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), new THREE.MeshBasicMaterial({ color: 0x401010, side: THREE.DoubleSide, toneMapped: false }));
      l.position.set(px + lx, 3.0, pz);
      crossLights.push(l);
      group.add(l);
    }
  }

  // ---- interactives
  const inter = new Interactives();
  for (const [x, z] of [[-8, 11], [8, -11], [-19.5, -10.5], [19.5, 10.5]]) inter.add(inter.boosts, new BoostRing(new THREE.Vector3(x, 0, z)));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) inter.add(inter.pads, new LaunchPad(new THREE.Vector3(sx * 16.6, 0, sz * 8.2), 1.1, 'grate'));
  [[-6, 5], [6, -5], [-21, -8], [21, 8]].forEach(([x, z], i) => inter.add(inter.powers, new PowerSpawner(new THREE.Vector3(x, 0, z), 4 + i * 2)));
  const truck = new Drone([new THREE.Vector3(1.6, 0, -75), new THREE.Vector3(1.6, 0, 75)], 8.5, false, 'truck');
  inter.add(inter.drones, truck);
  group.add(inter.group);

  const hoops = addHoops(k, rimX, COLORS.teamA.main, COLORS.teamB.main);

  B.build(group);

  group.add(makeSky(theme));
  const bd = new BD.Backdrop();
  bd.add(makeSkyline(theme, 90, 290, 0.35, false));
  BD.ridges(bd, [
    { r: 520, h: 190, base: -40, color: '#8a4a7a', haze: '#c07a8a', seed: 8, a0: 0.15, a1: 2.6 },
    { r: 470, h: 130, base: -40, color: '#5a2e5e', haze: '#9a5a7a', seed: 9, a0: 4.0, a1: 5.9 },
  ]);
  const pier = new THREE.Mesh(new THREE.BoxGeometry(46, 3, 30), toon('#6a6080', { bands: 3 }));
  pier.position.set(-112, -2.5, -46); pier.rotation.y = Math.PI / 2; bd.add(pier);
  BD.ferrisWheel(bd, new THREE.Vector3(-112, -1, -46), Math.PI / 2, 26);
  BD.lighthouse(bd, new THREE.Vector3(96, -1, 58));
  BD.birds(bd, [{ c: [120, 26, -40], r: 34, n: 9 }, { c: [-60, 34, 150], r: 46, n: 7, speed: 0.09 }], '#fff4ea');
  BD.aircraft(bd, 2, { alt: [90, 140], seed: 51 });
  group.add(bd.group);
  group.add(new THREE.HemisphereLight(0xffe0c0, 0x503060, 1.3));
  const sun = new THREE.DirectionalLight(0xffc080, 1.6);
  sun.position.copy(theme.sunDir).multiplyScalar(60).setY(30);
  group.add(sun);

  const spawns: [THREE.Vector3[], THREE.Vector3[]] = [
    [new THREE.Vector3(-6.5, 0, 0), new THREE.Vector3(-10.5, 0, 5.5), new THREE.Vector3(-10.5, 0, -5.5)],
    [new THREE.Vector3(6.5, 0, 0), new THREE.Vector3(10.5, 0, -5.5), new THREE.Vector3(10.5, 0, 5.5)],
  ];
  const sky = group.getObjectByName('sky') as THREE.Mesh;
  return {
    id: 'street', name: 'HARBOR SHOTENGAI', track: 'radio',
    orbit: { rx: 36, rz: 14, h: 9 },
    fog: { color: theme.fog, near: 60, far: 300 },
    world, group, hoops, theme, courtHalfLen, courtHalfWid, spawns, inter,
    ambientInteractives: true,
    setDetail: () => undefined,
    update(dt, t) {
      bd.update(dt, t);
      if (this.ambientInteractives) inter.update(dt, t, [], null);
      hoops[0].update(dt); hoops[1].update(dt);
      (sky.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      // crossing lights flash while the truck is near
      const near = Math.abs(truck.pos.z) < 30;
      crossLights.forEach((l, i) => {
        const on = near && (Math.floor(t * 3) + i) % 2 === 0;
        (l.material as THREE.MeshBasicMaterial).color.setRGB(on ? 2.6 : 0.25, on ? 0.2 : 0.05, on ? 0.2 : 0.05);
      });
    },
  };
}

void FONT_MONO; void inked;
