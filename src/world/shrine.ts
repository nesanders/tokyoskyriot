import * as THREE from 'three';
import { World, Box } from './collision';
import { Batcher } from './batcher';
import { Arena, Kit, addQuarterPipe, addRails, addFunbox, addWallBoard, addHoops, rampArt, RailDef } from './kit';
import { Interactives, BoostRing, LaunchPad, PowerSpawner, TagSpot, Drone, glow } from './interactive';
import { toon, inked } from '../render/toon';
import { courtTexture, toTexture, neonSign, canvas, FONT_JP, FONT_BLOCK, FONT_TAG } from '../render/textures';
import { makeSky, makeSkyline, DUSK } from '../render/sky';
import { Fireworks, SkyLanterns } from '../render/weather';
import { mulberry32 } from '../core/math';
import { COLORS, HOOP } from '../config';

// ---------------------------------------------------------------------------
// "MATSURI SHRINE" — a festival night on a shrine plaza. Stone stair terraces with
// stair rails, a giant torii whose beams are grind rails, taiko drums that launch you
// higher on the beat, a parade float circling the court, fireworks overhead.
// ---------------------------------------------------------------------------

function bannerMat(text: string, bg: string, fg: string): THREE.MeshBasicMaterial {
  const [c, x] = canvas(512, 256);
  x.fillStyle = bg; x.fillRect(0, 0, 512, 256);
  x.strokeStyle = '#ffd27a'; x.lineWidth = 12; x.strokeRect(10, 10, 492, 236);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `150px ${FONT_JP}`;
  x.fillText(text, 256, 132);
  return new THREE.MeshBasicMaterial({ map: toTexture(c) });
}

export function buildShrineArena(): Arena {
  const theme = DUSK;
  const group = new THREE.Group();
  group.name = 'arena';
  const B = new Batcher();
  const HX = 35, HZ = 25;
  const courtHalfLen = 23, courtHalfWid = 13;
  const rimX = courtHalfLen - 1.6;
  const world = new World(-HX, HX, -HZ, HZ);
  const k: Kit = { world, group, B };
  const rnd = mulberry32(1111);

  // ---- floor: stone plaza around a polished wooden court
  const floorTex = courtTexture(HX, HZ, courtHalfLen, courtHalfWid, rimX, HOOP.threePointRadius, {
    floor: '#8a8380', court: '#b98a5c', key: '#a82a30', lines: '#fff6e0', accent: '#2a1a10', logo: '#ffd27a',
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), toon(0xffffff, { map: floorTex, bands: 2 }));
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  // ---- materials
  const stone = toon('#a89a8c', { bands: 3 });
  const stoneDark = toon('#6e6058', { bands: 3 });
  const lacquer = toon('#c42a24', { bands: 3, rim: 0.3 });
  const lacquerDark = toon('#7a1414', { bands: 3 });
  const wood = toon('#8a5a32', { bands: 3 });
  const gold = toon('#ffc94a', { rim: 0.6, bands: 2 });
  const black = toon('#1a0e0a');

  // ---- stone stair terraces along both sides (skate up, ollie down, grind the stair rails)
  const Z0 = 15.5, STEP = 0.9, RISE = 0.4, NSTEP = 5, SPAN = 24;
  for (const sz of [-1, 1]) {
    for (let i = 0; i < NSTEP; i++) {
      const za = Z0 + i * STEP, zb = i === NSTEP - 1 ? HZ : Z0 + (i + 1) * STEP;
      const top = (i + 1) * RISE;
      const minZ = sz > 0 ? za : -zb, maxZ = sz > 0 ? zb : -za;
      world.add(new Box(-SPAN, SPAN, minZ, maxZ, top, 'step'));
      B.box(SPAN * 2, top, maxZ - minZ, 0, top / 2, (minZ + maxZ) / 2, i % 2 ? stone : stoneDark, i === 0 ? 0.03 : 0);
    }
  }
  const terraceY = NSTEP * RISE, terraceZ = Z0 + (NSTEP - 1) * STEP;
  // stair handrails: gold-capped rails running down the steps
  const stairRails: RailDef[] = [];
  for (const sz of [-1, 1]) for (const x of [-16, 0, 16]) {
    stairRails.push([new THREE.Vector3(x, terraceY + 0.8, sz * (terraceZ + 0.6)), new THREE.Vector3(x, 0.8, sz * (Z0 - 0.3)), 'stair']);
  }
  addRails(k, stairRails, gold, lacquerDark, 0.06);

  // ---- red-lacquer bowls at both ends, behind the hoops
  const R = 4.2, H = 3.0, QX = 29;
  const dmax = Math.sqrt(R * R - (R - H) ** 2);
  for (const dir of [1, -1] as const) {
    addQuarterPipe(k, {
      axis: 'x', start: dir * QX, dir, a0: -Z0, a1: Z0, R, H, deck: HX - QX - dmax, name: `bowl${dir}`,
      surface: toon(0xffffff, { map: rampArt('#c43a30', dir > 0 ? ['祭', 'MATSURI', '花火'] : ['FEST', '太鼓', 'DANCE'], 80 + dir, 1024, 300), bands: 3 }),
      capMat: lacquerDark, deckMat: wood, copingMat: gold,
    });
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const minX = sx > 0 ? SPAN : -HX, maxX = sx > 0 ? HX : -SPAN;
    const minZ = sz > 0 ? Z0 : -HZ, maxZ = sz > 0 ? HZ : -Z0;
    world.add(new Box(minX, maxX, minZ, maxZ, H, 'corner'));
    B.box(maxX - minX, H, maxZ - minZ, (minX + maxX) / 2, H / 2, (minZ + maxZ) / 2, stoneDark, 0.04);
  }

  // ---- the great torii across midcourt: both beams are grind rails
  const TZ = 9.5, kasagiY = 6.6, nukiY = 5.0;
  for (const sz of [-1, 1]) {
    world.add(new Box(-0.55, 0.55, sz * TZ - 0.55, sz * TZ + 0.55, kasagiY, 'torii'));
    const p = inked(new THREE.CylinderGeometry(0.5, 0.6, kasagiY, 12), lacquer, 0.05);
    p.position.set(0, kasagiY / 2, sz * TZ);
    group.add(p);
    B.box(1.4, 0.6, 1.4, 0, 0.3, sz * TZ, black, 0.03);
  }
  B.box(0.9, 0.55, 27, 0, kasagiY - 0.05, 0, black, 0.05);
  B.box(1.0, 0.25, 27.6, 0, kasagiY + 0.3, 0, lacquerDark, 0.04);
  for (const sz of [-1, 1]) { // upswept ends
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.25, 2.4), lacquerDark);
    tip.position.set(0, kasagiY + 0.55, sz * 13.6);
    tip.rotation.x = -sz * 0.35;
    group.add(tip);
  }
  B.box(0.55, 0.45, 23, 0, nukiY, 0, lacquer, 0.04);
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.9), bannerMat('天', '#1a0e0a', '#ffd27a'));
  plaque.position.set(0.3, (kasagiY + nukiY) / 2 + 0.1, 0);
  plaque.rotation.y = Math.PI / 2;
  group.add(plaque);
  const plaque2 = plaque.clone(); plaque2.position.x = -0.3; plaque2.rotation.y = -Math.PI / 2; group.add(plaque2);
  addRails(k, [
    [new THREE.Vector3(0, kasagiY + 0.47, -13.2), new THREE.Vector3(0, kasagiY + 0.47, 13.2), 'kasagi'],
    [new THREE.Vector3(0, nukiY + 0.25, -11.2), new THREE.Vector3(0, nukiY + 0.25, 11.2), 'nuki'],
  ], gold, null, 0.05);

  // ---- kagura stages (funboxes) with ledges
  const ledges: RailDef[] = [];
  for (const [cx, cz] of [[-11, 7.5], [11, -7.5]]) ledges.push(addFunbox(k, cx, cz, 1.8, 0.7, 1.3, 0.75, wood, lacquerDark));
  addRails(k, ledges, gold, null, 0.05);

  // ---- festival banner walls to ride
  addWallBoard(k, 14.3, -4.5, 4.5, 3.0, bannerMat('祭', '#c42a24', '#fff6e0'), bannerMat('夏', '#1a2a6a', '#ffd27a'), wood, gold);
  addWallBoard(k, -14.3, -4.5, 4.5, 3.0, bannerMat('舞', '#1a2a6a', '#fff6e0'), bannerMat('祭', '#c42a24', '#ffd27a'), wood, gold);

  // ---- interactives: taiko drums, boost rings, power-ups, tags, the mikoshi parade
  const inter = new Interactives();
  for (const [x, z] of [[0, 11.6], [0, -11.6], [-19, -10.5], [19, 10.5]]) inter.add(inter.boosts, new BoostRing(new THREE.Vector3(x, 0, z)));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) inter.add(inter.pads, new LaunchPad(new THREE.Vector3(sx * 16.6, 0, sz * 8.2), 1.05, 'drum'));
  // two drums under the torii: hit one on the beat to reach the top beam
  inter.add(inter.pads, new LaunchPad(new THREE.Vector3(3.4, 0, 6.4), 1.0, 'drum'));
  inter.add(inter.pads, new LaunchPad(new THREE.Vector3(-3.4, 0, -6.4), 1.0, 'drum'));
  [[-6, 3.5], [6, -3.5], [-19, -6], [19, 6]].forEach(([x, z], i) => inter.add(inter.powers, new PowerSpawner(new THREE.Vector3(x, 0, z), 4 + i * 2)));
  inter.add(inter.tags, new TagSpot('TORII', new THREE.Vector3(0, kasagiY + 1.35, 0), 700));
  inter.add(inter.tags, new TagSpot('WEST STAGE', new THREE.Vector3(-11, 1.95, 7.5), 710));
  inter.add(inter.tags, new TagSpot('EAST STAGE', new THREE.Vector3(11, 1.95, -7.5), 720));
  inter.add(inter.tags, new TagSpot('NORTH STEPS', new THREE.Vector3(8, terraceY + 0.95, terraceZ + 1.5), 730));
  inter.add(inter.tags, new TagSpot('SOUTH STEPS', new THREE.Vector3(-8, terraceY + 0.95, -terraceZ - 1.5), 740));
  const loop = [new THREE.Vector3(-25.5, 0, -12), new THREE.Vector3(25.5, 0, -12), new THREE.Vector3(25.5, 0, 12), new THREE.Vector3(-25.5, 0, 12)];
  inter.add(inter.drones, new Drone(loop, 2.6, true, 'float'));
  group.add(inter.group);

  const hoops = addHoops(k, rimX, COLORS.teamA.main, COLORS.teamB.main);

  // ---- dressing: stone lanterns, stalls, sakura, lantern strings, end-deck torii
  const heavy: THREE.Object3D[] = [];
  const lampGlow = glow(0xffb35c, 1.9);
  for (const sz of [-1, 1]) for (let i = 0; i < 7; i++) {
    const x = -21 + i * 7, z = sz * (terraceZ + 0.4);
    if (Math.abs(x) < 1 || Math.abs(Math.abs(x) - 16) < 1) continue;
    B.box(0.7, 0.3, 0.7, x, terraceY + 0.15, z, stone, 0.03);
    B.box(0.3, 0.9, 0.3, x, terraceY + 0.75, z, stone, 0.02);
    B.box(0.75, 0.45, 0.75, x, terraceY + 1.4, z, stone, 0.03);
    B.add(new THREE.ConeGeometry(0.65, 0.4, 4).rotateY(Math.PI / 4), stoneDark, new THREE.Matrix4().setPosition(x, terraceY + 1.83, z), 0.03);
    const fire = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.5), lampGlow);
    fire.position.set(x, terraceY + 1.4, z);
    group.add(fire);
  }
  // yatai stalls with glowing signs and noren
  const stalls: [string, string][] = [['たこ焼き', '#ff6a00'], ['金魚すくい', '#1ee3ff'], ['かき氷', '#5cff6a'], ['焼きそば', '#ffd27a'], ['りんご飴', '#ff3d5a'], ['射的', '#c06bff']];
  stalls.forEach(([name, col], i) => {
    const sz = i % 2 ? -1 : 1;
    const x = -18 + Math.floor(i / 2) * 18;
    const z = sz * (HZ - 2.2);
    B.box(4, 2.2, 2.2, x, terraceY + 1.1, z, wood, 0.03);
    B.add(new THREE.BoxGeometry(4.6, 0.25, 3.0).rotateX(sz * 0.25), lacquer, new THREE.Matrix4().setPosition(x, terraceY + 2.7, z - sz * 0.2), 0.03);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshBasicMaterial({ map: toTexture(neonSign(name, col, 512, 128, FONT_JP, '#2a0a1a')), toneMapped: false }));
    sign.position.set(x, terraceY + 2.3, z - sz * 1.12);
    if (sz > 0) sign.rotation.y = Math.PI;
    group.add(sign);
    const noren = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.8), new THREE.MeshBasicMaterial({ color: i % 2 ? 0x1a2a6a : 0xf6e7c8, side: THREE.DoubleSide }));
    noren.position.set(x, terraceY + 1.5, z - sz * 1.13);
    group.add(noren);
  });
  // sakura trees on the corners and end decks
  const bark = toon('#4a2a1a', { bands: 3 });
  const blossom = toon('#ffb3d9', { bands: 3, rim: 0.4 });
  for (const [x, z, y] of [[-29, 19, H], [29, -19, H], [-29, -19, H], [29, 19, H], [-21, 22.5, terraceY], [21, -22.5, terraceY]]) {
    B.add(new THREE.CylinderGeometry(0.25, 0.4, 3.2, 6), bark, new THREE.Matrix4().setPosition(x, y + 1.6, z), 0.03);
    for (let i = 0; i < 6; i++) {
      const g = new THREE.IcosahedronGeometry(1.2 + rnd() * 0.7, 0);
      B.add(g, blossom, new THREE.Matrix4().setPosition(x + (rnd() - 0.5) * 2.6, y + 3.4 + rnd() * 1.4, z + (rnd() - 0.5) * 2.6), 0.03);
    }
  }
  // small torii on the end decks
  for (const sx of [-1, 1]) {
    const x = sx * (HX - 1.2);
    for (const z of [-3, 3]) B.box(0.4, 5, 0.4, x, H + 2.5, z, lacquer, 0.03);
    B.box(0.5, 0.35, 8.2, x, H + 5.1, 0, black, 0.03);
    B.box(0.35, 0.25, 6.6, x, H + 4.2, 0, lacquer, 0.03);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.8), new THREE.MeshBasicMaterial({ map: toTexture(neonSign(sx > 0 ? '夏祭り' : 'MATSURI', sx > 0 ? '#ff3d5a' : '#ffd27a', 1024, 224, sx > 0 ? FONT_JP : FONT_BLOCK, '#2a0a1a')), toneMapped: false }));
    sign.position.set(x - sx * 0.25, H + 6.2, 0);
    sign.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(sign);
  }
  // shrine fence (tamagaki) behind the terraces
  for (const sz of [-1, 1]) {
    B.box(SPAN * 2, 1.2, 0.25, 0, terraceY + 0.6, sz * (HZ - 0.2), lacquer, 0.03);
    for (let i = 0; i <= 16; i++) B.box(0.3, 1.5, 0.3, -SPAN + i * 3, terraceY + 0.75, sz * (HZ - 0.2), lacquerDark, 0.02);
  }
  // chochin lantern strings over the court
  const chochin = new THREE.SphereGeometry(0.34, 8, 6).scale(1, 1.3, 1);
  const red = new THREE.MeshToonMaterial({ color: 0xff3d3d, emissive: 0xff2020, emissiveIntensity: 0.7, gradientMap: toon(0).gradientMap });
  const white = new THREE.MeshToonMaterial({ color: 0xfff0c0, emissive: 0xffc060, emissiveIntensity: 0.7, gradientMap: toon(0).gradientMap });
  const lines: number[] = [];
  const iR = new THREE.InstancedMesh(chochin, red, 120), iW = new THREE.InstancedMesh(chochin, white, 120);
  let nr = 0, nw = 0;
  const m4 = new THREE.Matrix4();
  for (let s = 0; s < 6; s++) {
    const x = -20 + s * 8;
    const a = new THREE.Vector3(x, 8, -terraceZ), b = new THREE.Vector3(x, 8, terraceZ);
    let prev: THREE.Vector3 | null = null;
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      p.y -= Math.sin(t * Math.PI) * 1.6;
      if (prev) lines.push(prev.x, prev.y + 0.4, prev.z, p.x, p.y + 0.4, p.z);
      prev = p;
      if (i % 2 === 1) { m4.makeTranslation(p.x, p.y, p.z); if ((i >> 1) % 2) iR.setMatrixAt(nr++, m4); else iW.setMatrixAt(nw++, m4); }
    }
  }
  iR.count = nr; iW.count = nw;
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  group.add(iR, iW, new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x1a0e0a })));
  // building body below the plaza edges
  B.box(HX * 2 + 6, 30, 3, 0, -15 + terraceY, HZ + 2.5, stoneDark);
  B.box(HX * 2 + 6, 30, 3, 0, -15 + terraceY, -HZ - 2.5, stoneDark);

  // distant hills of pines + a pagoda
  const pines = new THREE.InstancedMesh(new THREE.ConeGeometry(4, 14, 6), toon('#2a1a3a', { bands: 3 }), 90);
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI * 2, r = 55 + rnd() * 40;
    m4.compose(new THREE.Vector3(Math.cos(a) * r, -4 + rnd() * 6, Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(1, 0.8 + rnd() * 0.8, 1));
    pines.setMatrixAt(i, m4);
  }
  group.add(pines);
  const pagoda = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const w = 9 - i * 1.4;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 3, w * 0.6), toon('#4a2a3a', { bands: 3 }));
    body.position.y = i * 5 + 1.5;
    const roof = inked(new THREE.ConeGeometry(w * 0.85, 1.6, 4).rotateY(Math.PI / 4), toon('#2a1a2a', { bands: 3 }), 0.08);
    roof.position.y = i * 5 + 3.6;
    const glowWin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.5, w * 0.62), glow(0xffb35c, 1.4));
    glowWin.position.y = i * 5 + 1.6;
    pagoda.add(body, roof, glowWin);
  }
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.3, 8, 6), toon('#ffc94a'));
  spire.position.y = 28;
  pagoda.add(spire);
  pagoda.position.set(-70, -2, -95);
  group.add(pagoda);

  B.build(group);

  // ---- sky, fireworks, lanterns, petals, lights
  group.add(makeSky(theme));
  group.add(makeSkyline(theme, 110, 300, 0.55, false));
  const fireworks = new Fireworks(1600, new THREE.Vector3(10, 48, -85), 110);
  group.add(fireworks.points);
  const skyLanterns = new SkyLanterns(36, new THREE.Vector3(70, 40, 60));
  group.add(skyLanterns.mesh);
  heavy.push(skyLanterns.mesh);
  // petals
  const N = 260;
  const pp = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) { pp[i * 3] = (rnd() - 0.5) * 70; pp[i * 3 + 1] = rnd() * 14; pp[i * 3 + 2] = (rnd() - 0.5) * 50; seed[i] = rnd() * 100; }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const [pc, pcx] = canvas(32, 32);
  pcx.fillStyle = '#fff'; pcx.beginPath(); pcx.ellipse(16, 16, 14, 7, 0.6, 0, Math.PI * 2); pcx.fill();
  const petals = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffc0e0, size: 0.26, map: toTexture(pc), transparent: true, alphaTest: 0.3, depthWrite: false }));
  petals.frustumCulled = false;
  group.add(petals);
  heavy.push(petals);

  group.add(new THREE.HemisphereLight(0xffe0d0, 0x5a3070, 1.15));
  const sun = new THREE.DirectionalLight(0xffa060, 1.6);
  sun.position.copy(theme.sunDir).multiplyScalar(60).setY(25);
  group.add(sun);
  const fill = new THREE.DirectionalLight(0x8a6aff, 0.45);
  fill.position.set(30, 30, 40);
  group.add(fill);

  const spawns: [THREE.Vector3[], THREE.Vector3[]] = [
    [new THREE.Vector3(-6, 0, 0), new THREE.Vector3(-10.5, 0, 3.5), new THREE.Vector3(-10.5, 0, -4.5)],
    [new THREE.Vector3(6, 0, 0), new THREE.Vector3(10.5, 0, -3.5), new THREE.Vector3(10.5, 0, 4.5)],
  ];
  const sky = group.getObjectByName('sky') as THREE.Mesh;
  return {
    id: 'shrine', name: 'MATSURI SHRINE', track: 'matsuri',
    orbit: { rx: 40, rz: 30, h: 13 },
    fog: { color: theme.fog, near: 60, far: 300 },
    world, group, hoops, theme, courtHalfLen, courtHalfWid, spawns, inter,
    ambientInteractives: true,
    setDetail: (high) => { for (const o of heavy) o.visible = high; },
    onScore: (team, at) => {
      const c = new THREE.Color(team === 0 ? COLORS.teamA.main : COLORS.teamB.main);
      for (let i = 0; i < 3; i++) fireworks.burst(new THREE.Vector3(at.x * 0.6 + (i - 1) * 12, 26 + i * 4, at.z - 30 - i * 6), c, 140, 12);
    },
    update(dt, t) {
      if (this.ambientInteractives) inter.update(dt, t, [], null);
      hoops[0].update(dt); hoops[1].update(dt);
      (sky.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      fireworks.update(dt);
      if (skyLanterns.mesh.visible) skyLanterns.update(dt, t);
      if (petals.visible) {
        for (let i = 0; i < N; i++) {
          const s = seed[i];
          pp[i * 3] += (1.0 + Math.sin(t * 0.7 + s) * 0.6) * dt;
          pp[i * 3 + 1] -= (0.35 + (s % 1) * 0.3) * dt;
          pp[i * 3 + 2] += Math.cos(t * 0.9 + s) * 0.5 * dt;
          if (pp[i * 3 + 1] < 0 || pp[i * 3] > 35) { pp[i * 3] = -35 + rnd() * 10; pp[i * 3 + 1] = 8 + rnd() * 8; pp[i * 3 + 2] = (rnd() - 0.5) * 50; }
        }
        (pg.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      }
    },
  };
}

void FONT_TAG;
