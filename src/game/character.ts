import * as THREE from 'three';
import { toon, inked, addOutline } from '../render/toon';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, damp, lerp } from '../core/math';

// Stylised skater: chunky shoes/skates, big hands, oversized head gear. Built from
// primitives in a joint hierarchy so it can be animated procedurally.

export interface Look {
  skin: number; hair: number; jacket: number; jacketAlt: number; pants: number; skate: number; wheel: number;
  hairStyle: 'spikes' | 'afro' | 'cap' | 'buns' | 'mohawk';
  headphones: boolean; goggles: boolean; number: number;
}

export type Pose = 'skate' | 'air' | 'grind' | 'shoot' | 'dunk' | 'stun' | 'tag';

export interface AnimState {
  pose: Pose;
  speed: number; // horizontal speed
  lean: number; // -1..1 turning lean
  crouch: number; // 0..1
  stride: number; // phase accumulator
  dribble: boolean;
  shootCharge: number; // 0..1
  spin: number; // extra yaw from tricks
  grindSide: number; // -1 / 1 stance
  flip: number;
}

function part(geo: THREE.BufferGeometry, color: number, thick = 0.02, rim = 0.35) {
  return inked(geo, toon(color, { rim, rimColor: 0xfff2d0 }), thick);
}

export class CharacterModel {
  root = new THREE.Group(); // at feet, yaw = facing
  body = new THREE.Group(); // spin / lean pivot at hips
  torso = new THREE.Group();
  head = new THREE.Group();
  armL = new THREE.Group(); armR = new THREE.Group();
  foreL = new THREE.Group(); foreR = new THREE.Group();
  handL = new THREE.Group(); handR = new THREE.Group();
  legL = new THREE.Group(); legR = new THREE.Group();
  shinL = new THREE.Group(); shinR = new THREE.Group();
  footL = new THREE.Group(); footR = new THREE.Group();
  private hipH = 0.95;
  private t = 0;
  private anim = { crouch: 0, lean: 0, armUp: 0, tuck: 0, stance: 0 };

  constructor(public look: Look) {
    const L = look;
    this.root.add(this.body);
    this.body.position.y = this.hipH;

    // pelvis
    const pelvis = part(new THREE.BoxGeometry(0.42, 0.2, 0.26), L.pants);
    this.body.add(pelvis);

    // torso with jacket (slightly tapered box + collar)
    this.torso.position.y = 0.08;
    this.body.add(this.torso);
    const chestGeo = new THREE.BoxGeometry(0.5, 0.52, 0.3);
    chestGeo.translate(0, 0.3, 0);
    const chest = part(chestGeo, L.jacket, 0.022);
    this.torso.add(chest);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.505, 0.1, 0.305), toon(L.jacketAlt));
    stripe.position.y = 0.36;
    this.torso.add(stripe);
    // number on back
    const num = numberPlate(L.number, L.jacketAlt);
    num.position.set(0, 0.32, -0.156);
    num.rotation.y = Math.PI;
    this.torso.add(num);
    const collar = part(new THREE.BoxGeometry(0.4, 0.1, 0.32), L.jacketAlt, 0.015);
    collar.position.y = 0.6;
    this.torso.add(collar);

    // head
    this.head.position.y = 0.66;
    this.torso.add(this.head);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.12, 6), toon(L.skin));
    neck.position.y = 0.04;
    this.head.add(neck);
    const skull = part(new THREE.BoxGeometry(0.3, 0.32, 0.3), L.skin, 0.022);
    skull.position.y = 0.24;
    this.head.add(skull);
    // face: visor-ish eyes band for that early-3D graphic look
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.02), toon(0x14082b));
    eyes.position.set(0, 0.27, 0.152);
    this.head.add(eyes);
    if (L.goggles) {
      const g = part(new THREE.BoxGeometry(0.34, 0.09, 0.08), 0x1ee3ff, 0.012, 0.8);
      g.position.set(0, 0.3, 0.13);
      this.head.add(g);
    }
    if (L.headphones) {
      for (const s of [-1, 1]) {
        const cup = part(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 10), L.jacketAlt, 0.012);
        cup.rotation.z = Math.PI / 2;
        cup.position.set(s * 0.18, 0.24, 0);
        this.head.add(cup);
      }
      const band = part(new THREE.TorusGeometry(0.19, 0.022, 4, 12, Math.PI), 0x14082b, 0.008);
      band.position.y = 0.26;
      this.head.add(band);
    }
    this.addHair(L);

    // arms
    for (const [arm, fore, hand, s] of [[this.armL, this.foreL, this.handL, 1], [this.armR, this.foreR, this.handR, -1]] as const) {
      arm.position.set(s * 0.3, 0.52, 0);
      this.torso.add(arm);
      const upperGeo = new THREE.BoxGeometry(0.13, 0.32, 0.13);
      upperGeo.translate(0, -0.15, 0);
      arm.add(part(upperGeo, L.jacket, 0.018));
      fore.position.y = -0.3;
      arm.add(fore);
      const foreGeo = new THREE.BoxGeometry(0.11, 0.28, 0.11);
      foreGeo.translate(0, -0.13, 0);
      fore.add(part(foreGeo, L.skin, 0.016));
      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.06, 0.125), toon(L.jacketAlt));
      cuff.position.y = -0.03;
      fore.add(cuff);
      hand.position.y = -0.3;
      fore.add(hand);
      const handGeo = new THREE.BoxGeometry(0.15, 0.13, 0.15); // gloves: chunky
      hand.add(part(handGeo, 0xfffbe8, 0.016));
    }

    // legs with baggy pants, chunky boots and inline skates
    for (const [leg, shin, foot, s] of [[this.legL, this.shinL, this.footL, 1], [this.legR, this.shinR, this.footR, -1]] as const) {
      leg.position.set(s * 0.12, -0.06, 0);
      this.body.add(leg);
      const thighGeo = new THREE.BoxGeometry(0.19, 0.44, 0.21);
      thighGeo.translate(0, -0.2, 0);
      leg.add(part(thighGeo, L.pants, 0.02));
      shin.position.y = -0.42;
      leg.add(shin);
      const shinGeo = new THREE.BoxGeometry(0.2, 0.3, 0.22);
      shinGeo.translate(0, -0.13, 0);
      shin.add(part(shinGeo, L.pants, 0.02));
      foot.position.y = -0.3;
      shin.add(foot);
      const bootGeo = new THREE.BoxGeometry(0.2, 0.2, 0.36);
      bootGeo.translate(0, -0.05, 0.04);
      foot.add(part(bootGeo, L.skate, 0.022));
      const cuff = part(new THREE.BoxGeometry(0.22, 0.08, 0.24), L.jacketAlt, 0.012);
      cuff.position.y = 0.06;
      foot.add(cuff);
      // frame + wheels
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.4), toon(0x14082b));
      frame.position.set(0, -0.17, 0.04);
      foot.add(frame);
      const wheelGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.05, 8);
      wheelGeo.rotateZ(Math.PI / 2);
      for (let i = 0; i < 4; i++) {
        const w = new THREE.Mesh(wheelGeo, toon(L.wheel, { emissive: L.wheel, emissiveIntensity: 0.25 }));
        w.position.set(0, -0.2, -0.11 + i * 0.1);
        foot.add(w);
      }
    }
    this.optimize();
    this.root.traverse((o) => { o.frustumCulled = false; });
  }

  /**
   * Merge every rigid part attached to the same joint into one vertex-coloured mesh with a
   * single outline. Cuts draw calls per character from ~70 to ~30.
   */
  private optimize() {
    const mat = toon(0xffffff, { rim: 0.35, rimColor: 0xfff2d0, vertexColors: true });
    const joints: THREE.Object3D[] = [];
    this.root.traverse((o) => { if (o instanceof THREE.Group) joints.push(o); });
    for (const j of joints) {
      const parts = j.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh && c.material instanceof THREE.MeshToonMaterial && !c.material.map);
      if (parts.length === 0) continue;
      const geos: THREE.BufferGeometry[] = [];
      for (const m of parts) {
        m.updateMatrix();
        let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
        g.applyMatrix4(m.matrix);
        const c = (m.material as THREE.MeshToonMaterial).color;
        const n = g.getAttribute('position').count;
        const col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        geos.push(g);
        j.remove(m);
      }
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      addOutline(mesh, 0.02);
      j.add(mesh);
    }
  }

  private addHair(L: Look) {
    const hm = toon(L.hair, { rim: 0.4 });
    const add = (geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0) => {
      const m = inked(geo, hm, 0.018);
      m.position.set(x, y, z);
      m.rotation.set(rx, 0, rz);
      this.head.add(m);
      return m;
    };
    switch (L.hairStyle) {
      case 'spikes':
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          add(new THREE.ConeGeometry(0.08, 0.3, 4), Math.cos(a) * 0.1, 0.45, Math.sin(a) * 0.1 - 0.03, Math.sin(a) * -0.9 - 0.4, Math.cos(a) * -0.9);
        }
        add(new THREE.BoxGeometry(0.32, 0.1, 0.32), 0, 0.41, 0);
        break;
      case 'afro':
        add(new THREE.IcosahedronGeometry(0.28, 1), 0, 0.42, -0.04);
        break;
      case 'cap': {
        add(new THREE.BoxGeometry(0.33, 0.12, 0.33), 0, 0.43, 0);
        const brim = add(new THREE.BoxGeometry(0.3, 0.03, 0.2), 0, 0.39, -0.22); // backwards cap
        brim.rotation.x = 0.15;
        break;
      }
      case 'buns':
        add(new THREE.BoxGeometry(0.32, 0.1, 0.32), 0, 0.41, 0);
        add(new THREE.SphereGeometry(0.1, 6, 5), 0.14, 0.5, -0.02);
        add(new THREE.SphereGeometry(0.1, 6, 5), -0.14, 0.5, -0.02);
        break;
      case 'mohawk':
        for (let i = 0; i < 5; i++) add(new THREE.ConeGeometry(0.06, 0.28 - Math.abs(i - 2) * 0.04, 4), 0, 0.47, 0.12 - i * 0.07, -0.5 + i * 0.25);
        break;
    }
  }

  /** Procedural animation. dt in seconds. */
  update(dt: number, s: AnimState) {
    this.t += dt;
    const a = this.anim;
    const pose = s.pose;
    const crouchTarget = pose === 'grind' ? 0.55 : pose === 'air' ? 0.35 : pose === 'shoot' ? 0.1 : pose === 'stun' ? 0.7 : s.crouch;
    a.crouch = damp(a.crouch, crouchTarget, 12, dt);
    a.lean = damp(a.lean, pose === 'skate' ? s.lean : 0, 8, dt);
    a.armUp = damp(a.armUp, pose === 'shoot' ? 0.6 + s.shootCharge * 0.5 : pose === 'dunk' ? 1.2 : 0, 14, dt);
    a.tuck = damp(a.tuck, pose === 'air' ? 1 : 0, 9, dt);
    a.stance = damp(a.stance, pose === 'grind' ? s.grindSide : 0, 12, dt);

    // stride: alternating push, amplitude by speed
    const amp = pose === 'skate' ? clamp(s.speed / 11, 0, 1.2) : 0;
    const ph = s.stride;
    const push = Math.sin(ph);

    this.body.position.y = this.hipH - a.crouch * 0.28 + (pose === 'skate' ? Math.abs(Math.cos(ph)) * 0.025 * amp : 0);
    this.body.rotation.set(0, 0, 0);
    this.body.rotation.y = s.spin + a.stance * (Math.PI / 2);
    this.body.rotation.z = -a.lean * 0.35;
    this.body.rotation.x = s.flip;
    this.torso.rotation.x = 0.25 + a.crouch * 0.45 + amp * 0.12 - a.armUp * 0.25;
    this.torso.rotation.y = -push * 0.18 * amp;
    this.head.rotation.x = -this.torso.rotation.x * 0.6;

    // legs
    const legSwing = push * 0.55 * amp;
    const legOut = 0.18 * amp;
    const kneeBend = 0.35 + a.crouch * 1.0;
    this.legL.rotation.set(-kneeBend * 0.6 + legSwing * 0.3 - a.tuck * 0.8, 0, legOut * Math.max(0, push) + 0.04);
    this.legR.rotation.set(-kneeBend * 0.6 - legSwing * 0.3 - a.tuck * 0.5, 0, -legOut * Math.max(0, -push) - 0.04);
    this.shinL.rotation.x = kneeBend + a.tuck * 1.2;
    this.shinR.rotation.x = kneeBend + a.tuck * 0.9;
    this.footL.rotation.x = -(this.legL.rotation.x + this.shinL.rotation.x);
    this.footR.rotation.x = -(this.legR.rotation.x + this.shinR.rotation.x);
    if (pose === 'grind') {
      // spread stance across the rail
      this.legL.rotation.z = 0.32; this.legR.rotation.z = -0.32;
      this.footL.rotation.z = -0.32; this.footR.rotation.z = 0.32;
    } else {
      this.footL.rotation.z = -this.legL.rotation.z;
      this.footR.rotation.z = -this.legR.rotation.z;
    }

    // arms: swing opposite to legs; carry ball; shoot; dunk; balance on grinds
    const swing = -push * 0.7 * amp;
    let lx = swing, rx = -swing, lz = 0.18, rz = -0.18, lf = -0.5, rf = -0.5;
    if (pose === 'grind') { lz = 1.25; rz = -1.25; lx = 0.2; rx = 0.2; lf = -0.2; rf = -0.2; }
    if (pose === 'air') { lz = 0.7 + Math.sin(this.t * 9) * 0.1; rz = -0.7; lx = -0.6; rx = -0.6; }
    if (pose === 'stun') { lz = 0.9 + Math.sin(this.t * 20) * 0.6; rz = -0.9 - Math.sin(this.t * 20) * 0.6; }
    if (s.dribble && pose === 'skate') {
      // right hand pumps the dribble
      rx = -0.7 + Math.sin(this.t * 14) * 0.25; rf = -0.6;
    }
    if (a.armUp > 0.01) {
      const u = a.armUp;
      lx = lerp(lx, -2.6, clamp(u, 0, 1)); rx = lerp(rx, -2.7, clamp(u, 0, 1));
      lf = lerp(lf, -0.6, clamp(u, 0, 1)); rf = lerp(rf, -0.9 + (s.shootCharge > 0.95 ? 0.9 : 0), clamp(u, 0, 1));
      lz = lerp(lz, 0.25, clamp(u, 0, 1)); rz = lerp(rz, -0.15, clamp(u, 0, 1));
    }
    this.armL.rotation.set(lx, 0, lz);
    this.armR.rotation.set(rx, 0, rz);
    this.foreL.rotation.x = lf;
    this.foreR.rotation.x = rf;
  }

  /** World position of the right hand (for ball attachment). */
  handWorld(out: THREE.Vector3, which: 'L' | 'R' = 'R') {
    (which === 'R' ? this.handR : this.handL).getWorldPosition(out);
    return out;
  }
}

function numberPlate(n: number, color: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.font = '96px "Bungee", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#14082b';
  ctx.strokeText(String(n), 64, 70);
  ctx.fillStyle = '#' + new THREE.Color(color).getHexString();
  ctx.fillText(String(n), 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  return m;
}
