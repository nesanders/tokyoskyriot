import * as THREE from 'three';
import { World, Box, Kicker, WallPanel } from './collision';
import { Batcher } from './batcher';
import { Arena, Kit, addQuarterPipe, addKicker, addRails, addFunbox, addHoops, rampArt, RailDef } from './kit';
import { Interactives, BoostRing, LaunchPad, PowerSpawner, TagSpot, Drone, Geyser, glow } from './interactive';
import { toon, inked } from '../render/toon';
import { courtTexture, toTexture, neonSign, canvas, graffitiPiece, FONT_JP, FONT_BLOCK, FONT_TAG, PALETTES } from '../render/textures';
import { makeSky, makeSkyline, TWILIGHT } from '../render/sky';
import { mulberry32 } from '../core/math';
import { COLORS, HOOP } from '../config';

// ---------------------------------------------------------------------------
// "TWILIGHT HEIGHTS" — city rooftops at blue hour. A taller neighbour roof reached by
// ramps (its wall is rideable), a bowl topped by giant neon billboards on scaffolds you
// can grind, high cables crossing the court, a helipad, AC-fan updrafts, patrol drones.
// ---------------------------------------------------------------------------

function billboardArt(title: string, sub: string, seed: number): THREE.CanvasTexture {
  const rnd = mulberry32(seed);
  const pal = PALETTES[Math.floor(rnd() * PALETTES.length)];
  const [c, x] = canvas(1024, 640);
  const g = x.createLinearGradient(0, 0, 1024, 640);
  g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]);
  x.fillStyle = g; x.fillRect(0, 0, 1024, 640);
  x.fillStyle = 'rgba(0,0,0,0.15)';
  for (let i = 0; i < 40; i++) { x.beginPath(); x.arc(rnd() * 1024, rnd() * 640, 10 + rnd() * 50, 0, Math.PI * 2); x.fill(); }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `170px ${FONT_BLOCK}`;
  x.lineWidth = 18; x.strokeStyle = pal[2]; x.strokeText(title, 512, 290); x.fillStyle = pal[3]; x.fillText(title, 512, 290);
  x.font = `60px ${FONT_TAG}`; x.fillStyle = pal[2]; x.fillText(sub, 512, 470);
  x.strokeStyle = '#ffffff'; x.lineWidth = 14; x.strokeRect(12, 12, 1000, 616);
  return toTexture(c);
}

export function buildTwilightArena(): Arena {
  const theme = TWILIGHT;
  const group = new THREE.Group();
  group.name = 'arena';
  const B = new Batcher();
  const HX = 35, HZ = 25;
  const courtHalfLen = 23, courtHalfWid = 13;
  const rimX = courtHalfLen - 1.6;
  const world = new World(-HX, HX, -HZ, HZ);
  const k: Kit = { world, group, B };
  const rnd = mulberry32(5150);

  const floorTex = courtTexture(HX, HZ, courtHalfLen, courtHalfWid, rimX, HOOP.threePointRadius, {
    floor: '#3a3a6a', court: '#2a5a9a', key: '#ff6aa8', lines: '#e8f4ff', accent: '#ffd400', logo: '#ff6aa8',
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), toon(0xffffff, { map: floorTex, bands: 2 }));
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  const roof = toon('#4a4a80', { bands: 3 });
  const roofDark = toon('#2e2e5a', { bands: 3 });
  const wallMat = toon('#6a6aa8', { bands: 3 });
  const steel = toon('#d8e8ff', { rim: 0.5, bands: 2 });
  const scaffold = toon('#ffb000', { bands: 2 });
  const cap = toon('#1c1c40');

  // ---- taller neighbour roof along the north edge, reached by two ramps; its wall is rideable
  const NZ = 18, NH = 3.0;
  world.add(new Box(-HX, HX, NZ, HZ, NH, 'northRoof'));
  B.box(HX * 2, NH, HZ - NZ, 0, NH / 2, (NZ + HZ) / 2, wallMat, 0.05);
  B.box(HX * 2, 0.06, HZ - NZ, 0, NH + 0.03, (NZ + HZ) / 2, roof);
  const ramps: [number, number][] = [[-9, -3], [5, 11]];
  const rampArtMat = toon(0xffffff, { map: toTexture(graffitiPiece('UP', 51, 512, 256, 'block')), bands: 3 });
  for (const [a0, a1] of ramps) addKicker(k, new Kicker('z', NZ - 3.6, 1, a0, a1, 3.6, NH, 1, 'rampN'), rampArtMat, cap, steel);
  // rideable wall segments between the ramps
  for (const [x0, x1] of [[-HX + 1, -9], [-3, 5], [11, HX - 1]]) world.addWall(new WallPanel('x', NZ + 0.15, 0.15, x0, x1, NH, 'bldgWall'));
  // graffiti on that wall
  for (const [x, w] of [[-21, 'HEIGHTS'], [1, 'DUSK'], [22, 'ROOF']] as const) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.7), new THREE.MeshBasicMaterial({ map: toTexture(graffitiPiece(w, 400 + x, 1024, 320, 'tag')), transparent: true, alphaTest: 0.05 }));
    m.position.set(x, NH / 2, NZ - 0.02);
    m.rotation.y = Math.PI;
    group.add(m);
  }

  // ---- south bowl with billboard scaffolds above the coping
  const R = 5, H = 3.6, SZ = 15.5, SPAN = 26;
  const dmax = Math.sqrt(R * R - (R - H) ** 2);
  addQuarterPipe(k, {
    axis: 'z', start: -SZ, dir: -1, a0: -SPAN, a1: SPAN, R, H, deck: HZ - SZ - dmax, name: 'southBowl',
    surface: toon(0xffffff, { map: rampArt('#9a9ad8', ['BLUE', 'HOUR', 'NEON', 'SKY', 'RIOT'], 160, 2048, 360), bands: 3 }),
    capMat: cap, deckMat: roofDark, copingMat: steel,
  });
  const lip = -SZ - dmax;
  const scaff: RailDef[] = [];
  const boards: [number, string, string][] = [[-15, 'RIOT SODA', 'drink the night'], [0, 'KAZE FM', '88.8 all night'], [15, 'SKY BANK', 'save the sunset']];
  for (const [bx, title, sub] of boards) {
    const by = H + 6.2, bz = -HZ + 1.2;
    const bb = new THREE.Mesh(new THREE.PlaneGeometry(11, 6.6), new THREE.MeshBasicMaterial({ map: billboardArt(title, sub, 600 + bx), toneMapped: false }));
    bb.position.set(bx, by, bz + 0.16);
    group.add(bb);
    B.box(11.6, 7.2, 0.3, bx, by, bz, roofDark, 0.05);
    for (const ox of [-4.5, 0, 4.5]) B.box(0.25, by - 3.3 - H, 0.25, bx + ox, H + (by - 3.3 - H) / 2, bz + 0.2, scaffold, 0.02);
    // grindable scaffold planks: one low on the deck, one high above the coping
    scaff.push([new THREE.Vector3(bx - 5.2, H + 2.6, lip - 0.9), new THREE.Vector3(bx + 5.2, H + 2.6, lip - 0.9), 'scaffHi']);
    for (const ox of [-5, 5]) B.box(0.2, 2.6, 0.2, bx + ox, H + 1.3, lip - 0.9, scaffold, 0.02);
    // floodlights under each board
    for (const ox of [-3.5, 3.5]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.4), glow(0xfff0d8, 1.8));
      l.position.set(bx + ox, by - 3.7, bz + 0.8);
      group.add(l);
    }
  }
  addRails(k, scaff, scaffold, null, 0.07);

  // ---- west bowl; east end helipad on a raised pad with a ramp
  const R2 = 4.5, H2 = 3.4, QX = 28.5;
  const dmax2 = Math.sqrt(R2 * R2 - (R2 - H2) ** 2);
  addQuarterPipe(k, {
    axis: 'x', start: -QX, dir: -1, a0: -SZ, a1: NZ, R: R2, H: H2, deck: HX - QX - dmax2, name: 'westBowl',
    surface: toon(0xffffff, { map: rampArt('#a0a0e0', ['TWILIGHT', 'ROLL'], 170, 1024, 300), bands: 3 }),
    capMat: cap, deckMat: roofDark, copingMat: steel,
  });
  for (const [minX, maxX, minZ, maxZ, h] of [[-HX, -SPAN, -HZ, -SZ, H], [SPAN, HX, -HZ, -SZ, H]] as const) {
    world.add(new Box(minX, maxX, minZ, maxZ, h, 'corner'));
    B.box(maxX - minX, h, maxZ - minZ, (minX + maxX) / 2, h / 2, (minZ + maxZ) / 2, roofDark, 0.04);
  }
  const PADX = 28, PADH = 1.6;
  world.add(new Box(PADX, HX, -10, 10, PADH, 'helipad'));
  B.box(HX - PADX, PADH, 20, (PADX + HX) / 2, PADH / 2, 0, roofDark, 0.05);
  addKicker(k, new Kicker('x', PADX - 3, 1, -10, 10, 3, PADH, 1, 'padRamp'), toon('#5a5aa0', { bands: 3 }), cap, steel);
  {
    const [hc, hx] = canvas(256, 256);
    hx.fillStyle = '#3a3a6a'; hx.fillRect(0, 0, 256, 256);
    hx.strokeStyle = '#ffd400'; hx.lineWidth = 12; hx.beginPath(); hx.arc(128, 128, 100, 0, Math.PI * 2); hx.stroke();
    hx.fillStyle = '#fffbe8'; hx.font = `150px ${FONT_BLOCK}`; hx.textAlign = 'center'; hx.textBaseline = 'middle'; hx.fillText('H', 128, 138);
    const hm = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: toTexture(hc) }));
    hm.position.set((PADX + HX) / 2, PADH + 0.02, 0);
    group.add(hm);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), glow(i % 2 ? 0x5cff6a : 0xffffff, 2));
      l.position.set((PADX + HX) / 2 + Math.cos(a) * 3.8, PADH + 0.1, Math.sin(a) * 3.8);
      group.add(l);
    }
  }

  // ---- high cables across the court (gap rails) + rooftop ducts with ledges
  const cables: RailDef[] = [
    [new THREE.Vector3(-14, NH + 0.7, NZ + 0.6), new THREE.Vector3(-6, H + 0.7, lip - 0.4), 'cableW'],
    [new THREE.Vector3(14, NH + 0.7, NZ + 0.6), new THREE.Vector3(6, H + 0.7, lip - 0.4), 'cableE'],
  ];
  addRails(k, cables, toon('#1a1a30', { rim: 0.4 }), null, 0.05);
  for (const [a, b] of cables) for (const p of [a, b]) B.box(0.3, 1.4, 0.3, p.x, p.y - 0.7, p.z, steel, 0.02);
  const ductLedges: RailDef[] = [];
  for (const [cx, cz] of [[-9, -8.5], [9, 8.5]]) ductLedges.push(addFunbox(k, cx, cz, 2.2, 0.5, 1.1, 0.7, toon('#8a8ac8', { bands: 3 }), roofDark));
  addRails(k, ductLedges, steel, null, 0.05);

  // ---- interactives
  const inter = new Interactives();
  for (const [vx, vz] of [[-15, 9], [15, -9]]) {
    const v = new Geyser(new THREE.Vector3(vx, 0, vz), 1.25, 3, 3, 'wind', 14.5);
    inter.geysers.push(v);
    inter.addMesh(v.mesh);
    // the AC unit around the fan
    B.box(3.2, 0.25, 3.2, vx, 0.125, vz, roofDark, 0.03);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) inter.add(inter.pads, new LaunchPad(new THREE.Vector3(sx * 16.6, 0, sz * 8.2)));
  for (const [x, z] of [[0, 10.5], [0, -10.5], [-20.5, 11], [20.5, -11]]) inter.add(inter.boosts, new BoostRing(new THREE.Vector3(x, 0, z)));
  [[-6, 4], [6, -4], [-20, -7.5], [20, 7.5]].forEach(([x, z], i) => inter.add(inter.powers, new PowerSpawner(new THREE.Vector3(x, 0, z), 4 + i * 2)));
  inter.add(inter.tags, new TagSpot('WATER TOWER', new THREE.Vector3(-20, NH + 1.0, 21.5), 1100));
  inter.add(inter.tags, new TagSpot('HELIPAD', new THREE.Vector3((PADX + HX) / 2, PADH + 1.0, 0), 1110));
  inter.add(inter.tags, new TagSpot('RIOT SODA', new THREE.Vector3(-15, H + 3.3, lip - 0.9), 1120));
  inter.add(inter.tags, new TagSpot('SKY BANK', new THREE.Vector3(15, H + 3.3, lip - 0.9), 1130));
  inter.add(inter.drones, new Drone([new THREE.Vector3(-24, 1.35, 14.6), new THREE.Vector3(24, 1.35, 14.6)], 3.2));
  inter.add(inter.drones, new Drone([new THREE.Vector3(24, 1.35, -14.2), new THREE.Vector3(-24, 1.35, -14.2)], 3.2));
  group.add(inter.group);

  const hoops = addHoops(k, rimX, COLORS.teamA.main, COLORS.teamB.main);

  // ---- dressing: water tower, stair house, antennas, dishes, laundry, parapets
  {
    const wt = new THREE.Group();
    const tank = inked(new THREE.CylinderGeometry(2, 2, 3, 12), toon('#5a8ac8', { bands: 3 }), 0.05);
    tank.position.y = 5.6;
    const roofC = inked(new THREE.ConeGeometry(2.2, 1.2, 12), toon('#2a2a50'), 0.05);
    roofC.position.y = 7.7;
    wt.add(tank, roofC);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.2, 0.2), toon('#2a2a50')); leg.position.set(Math.cos(a) * 1.5, 2.1, Math.sin(a) * 1.5); wt.add(leg); }
    wt.position.set(-20, NH, 22.5);
    group.add(wt);
    world.add(new Box(-21.8, -18.2, 20.7, 24.3, NH + 4.2, 'tower'));
  }
  B.box(4.5, 3, 3.5, 10, NH + 1.5, 22.5, wallMat, 0.04); // stair house
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2), glow(0xffd78a, 1.2));
  door.position.set(10, NH + 1, 20.74); door.rotation.y = Math.PI; group.add(door);
  world.add(new Box(7.75, 12.25, 20.75, 24.25, NH + 3, 'stairhouse'));
  const blinkers: THREE.Mesh[] = [];
  for (const [ax, az, ah] of [[24, 22, 9], [-28, -22, 12], [30, -20, 10], [-4, 23, 7]]) {
    const base = az > 0 ? NH : H;
    B.box(0.15, ah, 0.15, ax, base + ah / 2, az, steel, 0.02);
    for (let i = 1; i < 4; i++) B.box(1.4 - i * 0.3, 0.06, 0.06, ax, base + ah * (i / 4), az, steel);
    const bl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 4), glow(0xff2020, 2.4));
    bl.position.set(ax, base + ah + 0.1, az);
    blinkers.push(bl); group.add(bl);
  }
  for (const [dx, dz] of [[18, 21.5], [-8, 22.8]]) {
    const dish = inked(new THREE.SphereGeometry(1.1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2.4), toon('#e8e8f8', { bands: 3 }), 0.03);
    dish.rotation.x = -1.0; dish.position.set(dx, NH + 1.3, dz); group.add(dish);
    B.box(0.15, 1.2, 0.15, dx, NH + 0.6, dz, steel);
  }
  // laundry line on the north roof
  {
    const pts = [-30, NH + 2, 20.5, -24, NH + 1.7, 20.5];
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    group.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xffffff })));
    for (let i = 0; i < 5; i++) {
      const cl = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1), new THREE.MeshToonMaterial({ color: [0xff6aa8, 0xfffbe8, 0x5cff6a, 0x1ee3ff, 0xffd400][i], side: THREE.DoubleSide, gradientMap: toon(0).gradientMap }));
      cl.position.set(-29.3 + i * 1.2, NH + 1.3 - i * 0.06, 20.5); group.add(cl);
    }
    for (const x of [-30, -24]) B.box(0.1, 2, 0.1, x, NH + 1, 20.5, steel);
  }
  // parapets around the open edges + neon strip
  for (const sx of [-1, 1]) B.box(0.4, 1.0, NZ + SZ, sx * (HX - 0.2), 0.5, (NZ - SZ) / 2, roofDark, 0.03);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(HX * 2, 0.08, 0.1), glow(0xff6aa8, 2.0));
  strip.position.set(0, NH + 0.05, NZ - 0.05);
  group.add(strip);
  // vertical neon signs on the corners
  for (const [t, c, x, z, ry] of [['夜空', '#ff6aa8', -HX + 0.4, 8, Math.PI / 2], ['ROOF', '#1ee3ff', HX - 0.4, 14, -Math.PI / 2]] as const) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 6), new THREE.MeshBasicMaterial({ map: toTexture(neonSign(t, c, 160, 480, /[A-Z]/.test(t) ? FONT_BLOCK : FONT_JP, '#0a0a2a')), toneMapped: false }));
    m.position.set(x, 4.5, z); m.rotation.y = ry; group.add(m);
  }

  B.build(group);

  group.add(makeSky(theme));
  group.add(makeSkyline(theme, 60, 280, 1.3, true));
  group.add(new THREE.HemisphereLight(0xc8b8ff, 0x402060, 1.4));
  const moon = new THREE.DirectionalLight(0xd8c8ff, 1.0);
  moon.position.copy(theme.sunDir).multiplyScalar(60);
  group.add(moon);
  const horizon = new THREE.DirectionalLight(0xff80b0, 0.7);
  horizon.position.set(40, 12, 50);
  group.add(horizon);

  const spawns: [THREE.Vector3[], THREE.Vector3[]] = [
    [new THREE.Vector3(-6, 0, 0), new THREE.Vector3(-11, 0, 5), new THREE.Vector3(-11, 0, -4)],
    [new THREE.Vector3(6, 0, 0), new THREE.Vector3(11, 0, -5), new THREE.Vector3(11, 0, 4)],
  ];
  const sky = group.getObjectByName('sky') as THREE.Mesh;
  return {
    id: 'twilight', name: 'TWILIGHT HEIGHTS', track: 'skydeck',
    orbit: { rx: 40, rz: 32, h: 13 },
    fog: { color: theme.fog, near: 70, far: 330 },
    world, group, hoops, theme, courtHalfLen, courtHalfWid, spawns, inter,
    ambientInteractives: true,
    setDetail: () => undefined,
    update(dt, t) {
      if (this.ambientInteractives) inter.update(dt, t, [], null);
      hoops[0].update(dt); hoops[1].update(dt);
      (sky.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      blinkers.forEach((b, i) => { (b.material as THREE.MeshBasicMaterial).color.setRGB(Math.sin(t * 2.5 + i) > 0.3 ? 2.6 : 0.2, 0.05, 0.05); });
    },
  };
}



