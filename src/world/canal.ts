import * as THREE from 'three';
import { World, Box, Kicker } from './collision';
import { Batcher } from './batcher';
import {
  Arena, Kit, addQuarterPipe, addKicker, addRails, addWallBoard, addHoops, rampArt, cylinderBetween, RailDef, graffitiMat,
} from './kit';
import { Interactives, BoostRing, LaunchPad, PowerSpawner, TagSpot, Drone, Current, Geyser, glow } from './interactive';
import { toon, inked } from '../render/toon';
import { courtTexture, toTexture, neonSign, canvas, graffitiPiece, FONT_JP, FONT_BLOCK } from '../render/textures';
import { makeSky, makeSkyline, NIGHT } from '../render/sky';
import { Rain } from '../render/weather';
import { mulberry32 } from '../core/math';
import { COLORS, HOOP } from '../config';

// ---------------------------------------------------------------------------
// "CANAL UNDERPASS" — a storm-drain court under a highway at night, in the rain.
// Wide carving banks, high pipe rails, current lanes that sweep you along, a
// centre-court geyser and trash barges drifting down the channels.
// ---------------------------------------------------------------------------

export function buildCanalArena(): Arena {
  const theme = NIGHT;
  const group = new THREE.Group();
  group.name = 'arena';
  const B = new Batcher();
  const HX = 35, HZ = 25;
  const courtHalfLen = 23, courtHalfWid = 13;
  const rimX = courtHalfLen - 1.6;
  const world = new World(-HX, HX, -HZ, HZ);
  const k: Kit = { world, group, B };
  const rnd = mulberry32(808);

  // ---- floor: wet asphalt + faded paint
  const floorTex = courtTexture(HX, HZ, courtHalfLen, courtHalfWid, rimX, HOOP.threePointRadius, {
    floor: '#262c50', court: '#33509a', key: '#ff7a1a', lines: '#d8f4ff', accent: '#1ee3ff', logo: '#ff2e88',
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), toon(0xffffff, { map: floorTex, bands: 2 }));
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  // ---- materials
  const concrete = toon('#6a7398', { bands: 3 });
  const darkConcrete = toon('#2c3358', { bands: 3 });
  const cap = toon('#1a1f40', { bands: 2 });
  const steel = toon('#c9d6ff', { rim: 0.5, bands: 2 });
  const pipeMat = toon('#7a8a5a', { rim: 0.35, bands: 3 });
  const hazard = toon('#ffb000', { bands: 2 });

  // ---- the banks: huge-radius curves you can carve up, with coping on top
  const R = 9, H = 4.5, QZ = 15.4, SPAN = 26;
  const dmax = Math.sqrt(R * R - (R - H) ** 2);
  const bankA = rampArt('#7d86ad', ['DRAIN', 'KOI', 'NIGHT', 'FLOW', 'CANAL', 'RAIN'], 61, 2048, 420);
  const bankB = rampArt('#7a82a8', ['RAIDERS', 'SPLASH', 'DEEP', 'NEON', 'WAVE', 'ROLL'], 62, 2048, 420);
  for (const [dir, art] of [[1, bankA], [-1, bankB]] as const) {
    addQuarterPipe(k, {
      axis: 'z', start: dir * QZ, dir, a0: -SPAN, a1: SPAN, R, H, deck: HZ - QZ - dmax, name: `bank${dir}`,
      surface: toon(0xffffff, { map: art, bands: 3 }), capMat: cap, deckMat: darkConcrete, copingMat: hazard,
    });
  }
  // culvert walls at the ends (smaller, steeper)
  const R2 = 4.2, H2 = 3.2, QX = 29;
  const dmax2 = Math.sqrt(R2 * R2 - (R2 - H2) ** 2);
  for (const dir of [1, -1] as const) {
    addQuarterPipe(k, {
      axis: 'x', start: dir * QX, dir, a0: -QZ, a1: QZ, R: R2, H: H2, deck: HX - QX - dmax2, name: `culvert${dir}`,
      surface: toon(0xffffff, { map: rampArt('#5e678e', dir > 0 ? ['OUTFLOW', 'SEWER'] : ['INFLOW', 'GATE'], 70 + dir, 1024, 300), bands: 3 }),
      capMat: cap, deckMat: darkConcrete, copingMat: steel,
    });
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const minX = sx > 0 ? SPAN : -HX, maxX = sx > 0 ? HX : -SPAN;
    const minZ = sz > 0 ? QZ : -HZ, maxZ = sz > 0 ? HZ : -QZ;
    world.add(new Box(minX, maxX, minZ, maxZ, H, 'corner'));
    B.box(maxX - minX, H, maxZ - minZ, (minX + maxX) / 2, H / 2, (minZ + maxZ) / 2, darkConcrete, 0.04);
  }

  // ---- overpass: deck high overhead, pillars on the wings, traffic streaming by
  const deckY = 13;
  B.box(24, 1.4, HZ * 2 + 40, 0, deckY, 0, toon('#3a4270', { bands: 3 }), 0.06);
  B.box(24.6, 0.5, HZ * 2 + 40, 0, deckY + 0.95, 0, toon('#252a4a'), 0);
  for (const sx of [-1, 1]) B.box(0.4, 1.2, HZ * 2 + 40, sx * 12.1, deckY + 1.6, 0, toon('#c9d6ff', { bands: 2 }), 0.03);
  const pillarArt = graffitiMat('UNDER', 81, 'block');
  for (const [px, pz] of [[-10.5, 10.8], [10.5, -10.8], [-10.5, -10.8], [10.5, 10.8]]) {
    const w = 1.3;
    world.add(new Box(px - w / 2, px + w / 2, pz - w / 2, pz + w / 2, deckY, 'pillar'));
    B.box(w, deckY, w, px, deckY / 2, pz, concrete, 0.05);
    B.box(w + 0.1, 0.5, w + 0.1, px, 0.25, pz, hazard, 0.02);
    // neon strip + graffiti on each pillar
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.12, w + 0.04), glow(rnd() < 0.5 ? 0x1ee3ff : 0xff2e88, 1.8));
    strip.position.set(px, 3.2, pz);
    group.add(strip);
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.62), pillarArt);
    tag.position.set(px, 1.6, pz + Math.sign(-pz) * (w / 2 + 0.01));
    if (pz > 0) tag.rotation.y = Math.PI;
    group.add(tag);
  }
  // car headlights / taillights streaming across the overpass
  const cars = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.5, 4), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 14);
  const carCol = new THREE.Color();
  for (let i = 0; i < 14; i++) { carCol.set(i % 2 ? 0xfff2c0 : 0xff3040).multiplyScalar(1.8); cars.setColorAt(i, carCol); }
  group.add(cars);
  const carM = new THREE.Matrix4();
  // overpass signs
  for (const [txt, col, font, side] of [['首都高速', '#1ee3ff', FONT_JP, 1], ['CANAL ⇄ CITY', '#5cff6a', FONT_BLOCK, -1]] as const) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.2), new THREE.MeshBasicMaterial({ map: toTexture(neonSign(txt, col, 1024, 224, font, '#0a1030')), toneMapped: false }));
    m.position.set(side * 12.25, deckY - 1.8, 0);
    m.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(m);
  }

  // ---- high drain pipes crossing the whole court: gap rails between the banks
  const pipeY = H + 0.15;
  const pipeZ = QZ + dmax - 0.3;
  const pipes: RailDef[] = [
    [new THREE.Vector3(-14, pipeY, -pipeZ), new THREE.Vector3(-14, pipeY, pipeZ), 'pipeW'],
    [new THREE.Vector3(14, pipeY, -pipeZ), new THREE.Vector3(14, pipeY, pipeZ), 'pipeE'],
  ];
  addRails(k, pipes, pipeMat, null, 0.17);
  for (const [a, b] of pipes) for (const z of [-0.6, 0.6].map((f) => f * pipeZ)) {
    // collars on the pipes
    B.add(cylinderBetween(new THREE.Vector3(a.x, a.y, z - 0.15), new THREE.Vector3(b.x, b.y, z + 0.15), 0.22, 8), darkConcrete);
  }

  // ---- curb rails along the canal lanes (gaps so you can get in)
  const curb: RailDef[] = [];
  for (const sz of [-1, 1]) for (const [x0, x1] of [[-22, -15], [-6, 6], [15, 22]]) curb.push([new THREE.Vector3(x0, 0.5, sz * 13.05), new THREE.Vector3(x1, 0.5, sz * 13.05), 'curb']);
  addRails(k, curb, steel, hazard, 0.06);

  // ---- drain-hump kickers on the wings
  const kickArt = toon(0xffffff, { map: toTexture(graffitiPiece('HUMP', 12, 512, 256, 'block')), bands: 3 });
  addKicker(k, new Kicker('x', 10.5, 1, -6.2, -3.4, 2.6, 1.1, 1.6, 'kickA'), kickArt, cap, steel);
  addKicker(k, new Kicker('x', -10.5, -1, 3.4, 6.2, 2.6, 1.1, 1.6, 'kickB'), kickArt, cap, steel);

  // ---- jersey-barrier wall-ride boards (graffiti concrete)
  addWallBoard(k, 11.3, -17.5, -11.5, 2.8, graffitiMat('SPLASH', 91, 'tag'), graffitiMat('RIDE', 92, 'block'), concrete, hazard);
  addWallBoard(k, -11.3, 11.5, 17.5, 2.8, graffitiMat('DRIFT', 93, 'tag'), graffitiMat('WALL', 94, 'block'), concrete, hazard);

  // ---- interactives
  const inter = new Interactives();
  const north = new Current(-24, 24, 13.25, 15.35, new THREE.Vector2(7, 0));
  const south = new Current(-24, 24, -15.35, -13.25, new THREE.Vector2(-7, 0));
  inter.currents.push(north, south);
  inter.addMesh(north.mesh); inter.addMesh(south.mesh);
  const gy = new Geyser(new THREE.Vector3(0, 0, 0), 1.6, 11, 2.2);
  inter.geysers.push(gy);
  inter.addMesh(gy.mesh);
  for (const [x, z] of [[0, 9.5], [0, -9.5], [-19, 9], [19, -9]]) inter.add(inter.boosts, new BoostRing(new THREE.Vector3(x, 0, z)));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) inter.add(inter.pads, new LaunchPad(new THREE.Vector3(sx * 16.6, 0, sz * 8.2), 1.1, 'grate'));
  [[-7, 5], [7, -5], [-19, -9], [19, 9]].forEach(([x, z], i) => inter.add(inter.powers, new PowerSpawner(new THREE.Vector3(x, 0, z), 4 + i * 2)));
  inter.add(inter.tags, new TagSpot('WEST PIPE', new THREE.Vector3(-14, pipeY + 0.75, 0), 600));
  inter.add(inter.tags, new TagSpot('EAST PIPE', new THREE.Vector3(14, pipeY + 0.75, 0), 610));
  inter.add(inter.tags, new TagSpot('NORTH BANK', new THREE.Vector3(0, H + 0.55, QZ + dmax), 620));
  inter.add(inter.tags, new TagSpot('SOUTH BANK', new THREE.Vector3(0, H + 0.55, -QZ - dmax), 630));
  inter.add(inter.drones, new Drone([new THREE.Vector3(-23, 0, 14.3), new THREE.Vector3(23, 0, 14.3)], 2.6, false, 'barge'));
  inter.add(inter.drones, new Drone([new THREE.Vector3(23, 0, -14.3), new THREE.Vector3(-23, 0, -14.3)], 2.6, false, 'barge'));
  group.add(inter.group);

  const hoops = addHoops(k, rimX, COLORS.teamA.main, COLORS.teamB.main);

  // ---- dressing: sodium lamps, culvert mouths, puddle reflections, fences, signs
  const lampHead = glow(0xffa84a, 2.0);
  const poleMat = toon('#2a2f55', { bands: 3 });
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffa84a, transparent: true, opacity: 0.04, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const heavy: THREE.Object3D[] = [];
  for (const sz of [-1, 1]) for (let i = 0; i < 6; i++) {
    const x = -22.5 + i * 9, z = sz * (HZ - 0.8);
    B.box(0.22, 6, 0.22, x, H + 3, z, poleMat, 0.02);
    B.box(0.2, 0.2, 2.2, x, H + 6, z - sz * 1, poleMat, 0.02);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.9), lampHead);
    head.position.set(x, H + 5.85, z - sz * 2);
    group.add(head);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(3.2, H + 6, 12, 1, true), beamMat);
    beam.position.set(x, (H + 5.8) / 2, z - sz * 2.6);
    beam.rotation.x = sz * 0.18;
    group.add(beam);
    heavy.push(beam);
  }
  // culvert mouths at both ends: big dark pipes with a glow inside
  for (const sx of [-1, 1]) {
    const ring = inked(new THREE.TorusGeometry(3.2, 0.5, 8, 24, Math.PI), concrete, 0.05);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(sx * (HX - 0.4), H2, 0);
    group.add(ring);
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x050812 }));
    mouth.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
    mouth.position.set(sx * (HX - 0.3), H2, 0);
    group.add(mouth);
    const slime = new THREE.Mesh(new THREE.CircleGeometry(1.6, 16, 0, Math.PI), glow(0x5cff6a, 1.4));
    slime.rotation.y = mouth.rotation.y;
    slime.position.set(sx * (HX - 0.35), H2, 0);
    slime.scale.set(1, 0.5, 1);
    group.add(slime);
    B.box(0.6, 8, 2 * QZ, sx * (HX + 0.3), H2 + 4, 0, darkConcrete, 0.04);
  }
  // neon light strips around the court edge
  for (const z of [-courtHalfWid - 0.15, courtHalfWid + 0.15]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(courtHalfLen * 2, 0.05, 0.12), glow(z > 0 ? 0x1ee3ff : 0xff2e88, 2.0));
    m.position.set(0, 0.03, z);
    group.add(m);
  }
  for (const x of [-courtHalfLen - 0.15, courtHalfLen + 0.15]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, courtHalfWid * 2), glow(0xffa84a, 1.8));
    m.position.set(x, 0.03, 0);
    group.add(m);
  }
  // puddle reflections of the neon (cheap additive smears on the floor)
  const [pc, px] = canvas(64, 256);
  const pg = px.createLinearGradient(0, 0, 0, 256);
  pg.addColorStop(0, 'rgba(255,255,255,0.9)'); pg.addColorStop(1, 'rgba(255,255,255,0)');
  px.fillStyle = pg; px.fillRect(8, 0, 48, 256);
  const smear = toTexture(pc);
  for (let i = 0; i < 14; i++) {
    const c = [0x1ee3ff, 0xff2e88, 0xffa84a, 0x5cff6a][i % 4];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 4 + rnd() * 3).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: smear, color: new THREE.Color(c).multiplyScalar(0.7), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    m.position.set((rnd() - 0.5) * 50, 0.02, (rnd() - 0.5) * 24);
    m.rotation.y = (rnd() - 0.5) * 0.6;
    group.add(m);
  }
  // signs on the bank decks
  const signs: [string, string, string][] = [['地下水路', '#1ee3ff', FONT_JP], ['NO SKATING', '#ff3d3d', FONT_BLOCK], ['注意', '#ffb000', FONT_JP], ['FLOOD ZONE', '#5cff6a', FONT_BLOCK]];
  signs.forEach(([t, c, f], i) => {
    const sz = i % 2 ? -1 : 1;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), new THREE.MeshBasicMaterial({ map: toTexture(neonSign(t, c, 768, 192, f, '#0a1030')), toneMapped: false }));
    m.position.set(-15 + i * 10, H + 2.4, sz * (HZ - 0.3));
    m.rotation.y = sz > 0 ? Math.PI : 0;
    group.add(m);
    B.box(6.3, 1.8, 0.2, m.position.x, H + 2.4, sz * (HZ - 0.15), poleMat, 0.03);
  });
  B.box(HX * 2 + 6, 30, 3, 0, -15 + H, HZ + 2.5, darkConcrete);
  B.box(HX * 2 + 6, 30, 3, 0, -15 + H, -HZ - 2.5, darkConcrete);

  B.build(group);

  // ---- sky, rain, lights
  group.add(makeSky(theme));
  const skyline = makeSkyline(theme, 72, 280, 1.2, false);
  group.add(skyline);
  const rain = new Rain(new THREE.Vector3(HX, 16, HZ), 2400, 28);
  group.add(rain.mesh);
  heavy.push(rain.mesh);
  group.add(new THREE.HemisphereLight(0x9ab0ff, 0x3a2a70, 1.55));
  const moon = new THREE.DirectionalLight(0xb8d0ff, 1.25);
  moon.position.copy(theme.sunDir).multiplyScalar(60);
  group.add(moon);
  const sodium = new THREE.DirectionalLight(0xffa84a, 0.8);
  sodium.position.set(-30, 20, 40);
  group.add(sodium);

  const spawns: [THREE.Vector3[], THREE.Vector3[]] = [
    [new THREE.Vector3(-6, 0, 0), new THREE.Vector3(-10.5, 0, 5.5), new THREE.Vector3(-10.5, 0, -5.5)],
    [new THREE.Vector3(6, 0, 0), new THREE.Vector3(10.5, 0, -5.5), new THREE.Vector3(10.5, 0, 5.5)],
  ];
  const sky = group.getObjectByName('sky') as THREE.Mesh;
  return {
    id: 'canal', name: 'CANAL UNDERPASS', track: 'neon',
    orbit: { rx: 42, rz: 30, h: 11 },
    fog: { color: theme.fog, near: 45, far: 260 },
    world, group, hoops, theme, courtHalfLen, courtHalfWid, spawns, inter,
    ambientInteractives: true,
    setDetail: (high) => { for (const o of heavy) o.visible = high; },
    update(dt, t) {
      if (this.ambientInteractives) inter.update(dt, t, [], null);
      hoops[0].update(dt); hoops[1].update(dt);
      (sky.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      if (rain.mesh.visible) rain.update(dt);
      for (let i = 0; i < 14; i++) {
        const lane = i % 2 ? 1 : -1;
        const z = ((t * (14 + (i % 3) * 3) * lane + i * 13) % 110 + 110) % 110 - 55;
        carM.makeTranslation(lane * (2.5 + (i % 4 < 2 ? 3.5 : 0)), deckY + 1.45, z);
        cars.setMatrixAt(i, carM);
      }
      cars.instanceMatrix.needsUpdate = true;
    },
  };
}
