import * as THREE from 'three';
import { toon, addOutline } from '../render/toon';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, damp, lerp } from '../core/math';

// Stylised skater: chunky shoes/skates, big hands, oversized head gear. Built from
// primitives in a joint hierarchy so it can be animated procedurally.

export interface Look {
  skin: number; hair: number; jacket: number; jacketAlt: number; pants: number; skate: number; wheel: number;
  hairStyle: 'spikes' | 'afro' | 'cap' | 'buns' | 'mohawk';
  headphones: boolean; goggles: boolean; number: number;
  eyes?: number; brow?: number; mouth?: 'grin' | 'smirk' | 'flat'; shirt?: number;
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

const rbox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2, h / 2, d / 2));
const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 2, 6);
const GLOVE = 0xfffbe8;
const DARK = 0x1c1240;

/** Hand-drawn anime-ish face decal. */
function faceTexture(L: Look): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 96;
  const x = c.getContext('2d')!;
  const iris = '#' + new THREE.Color(L.eyes ?? 0x3a2a8a).getHexString();
  const ink = '#14082b';
  const brow = L.brow ?? 0.25;
  for (const s of [-1, 1]) {
    const ex = 64 + s * 27, ey = 46;
    // eye white with heavy upper lash line
    x.fillStyle = '#ffffff';
    x.beginPath(); x.ellipse(ex, ey, 15, 17, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = iris;
    x.beginPath(); x.ellipse(ex + s * -2, ey + 2, 9, 12, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = ink;
    x.beginPath(); x.ellipse(ex + s * -2, ey + 3, 4.5, 6.5, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#ffffff';
    x.beginPath(); x.arc(ex + s * -5, ey - 4, 3.2, 0, Math.PI * 2); x.fill();
    x.strokeStyle = ink; x.lineWidth = 5; x.lineCap = 'round';
    x.beginPath(); x.ellipse(ex, ey, 15, 17, 0, Math.PI * 1.05, Math.PI * 1.95); x.stroke();
    x.lineWidth = 2.5;
    x.beginPath(); x.ellipse(ex, ey, 15, 17, 0, 0, Math.PI); x.stroke();
    // brows
    x.lineWidth = 6;
    x.beginPath();
    x.moveTo(ex - 14, ey - 24 + s * brow * 14 * -1);
    x.lineTo(ex + 14, ey - 24 - s * brow * 14 * -1);
    x.stroke();
  }
  // mouth
  x.strokeStyle = ink; x.lineWidth = 4;
  x.beginPath();
  if ((L.mouth ?? 'grin') === 'grin') { x.arc(64, 74, 11, 0.15 * Math.PI, 0.85 * Math.PI); }
  else if (L.mouth === 'smirk') { x.moveTo(54, 82); x.quadraticCurveTo(66, 86, 76, 76); }
  else { x.moveTo(56, 82); x.lineTo(72, 82); }
  x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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

  /** add a rigid part to a joint (merged later) */
  private p(j: THREE.Object3D, geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, glow = false) {
    const m = new THREE.Mesh(geo, glow ? toon(color, { emissive: color, emissiveIntensity: 0.9 }) : toon(color));
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    if (glow) m.userData.glow = true;
    j.add(m);
    return m;
  }

  constructor(public look: Look) {
    const L = look;
    const P = this.p.bind(this);
    this.root.add(this.body);
    this.body.position.y = this.hipH;

    // --- hips
    P(this.body, rbox(0.36, 0.2, 0.24, 0.07), L.pants);
    P(this.body, rbox(0.37, 0.05, 0.25, 0.02), DARK, 0, 0.08, 0);
    P(this.body, rbox(0.07, 0.06, 0.03, 0.01), 0xd8f6ff, 0, 0.08, 0.125);

    // --- torso: tapered jacket, open front, hood ring, shoulder pads
    this.torso.position.y = 0.08;
    this.body.add(this.torso);
    const chest = new THREE.CylinderGeometry(0.27, 0.19, 0.5, 8);
    chest.scale(1, 1, 0.64);
    P(this.torso, chest, L.jacket, 0, 0.3, 0);
    P(this.torso, new THREE.CylinderGeometry(0.205, 0.215, 0.1, 8).scale(1, 1, 0.68), L.jacketAlt, 0, 0.07, 0);
    P(this.torso, rbox(0.12, 0.36, 0.03, 0.012), L.shirt ?? 0xffffff, 0, 0.32, 0.122, -0.15);
    P(this.torso, rbox(0.4, 0.07, 0.3, 0.03), L.jacketAlt, 0, 0.36, 0, 0);
    for (const sx of [-1, 1]) P(this.torso, new THREE.SphereGeometry(0.105, 6, 4), L.jacket, sx * 0.25, 0.5, 0);
    P(this.torso, new THREE.TorusGeometry(0.13, 0.058, 4, 10), L.jacketAlt, 0, 0.58, -0.03, Math.PI / 2 + 0.25);
    const num = numberPlate(L.number, L.jacketAlt);
    num.position.set(0, 0.32, -0.165);
    num.rotation.y = Math.PI;
    this.torso.add(num);

    // --- head
    this.head.position.y = 0.6;
    this.torso.add(this.head);
    P(this.head, new THREE.CylinderGeometry(0.07, 0.08, 0.12, 8), L.skin, 0, 0.06, 0);
    P(this.head, rbox(0.3, 0.33, 0.29, 0.1), L.skin, 0, 0.25, 0);
    for (const sx of [-1, 1]) P(this.head, new THREE.SphereGeometry(0.045, 6, 5), L.skin, sx * 0.15, 0.24, 0);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.2), new THREE.MeshBasicMaterial({ map: faceTexture(L), transparent: true, alphaTest: 0.2 }));
    face.position.set(0, 0.24, 0.1465);
    this.head.add(face);
    if (L.goggles) {
      P(this.head, new THREE.TorusGeometry(0.16, 0.018, 4, 10), DARK, 0, 0.36, 0, Math.PI / 2 - 0.15);
      for (const sx of [-1, 1]) {
        P(this.head, new THREE.CylinderGeometry(0.058, 0.058, 0.05, 8), DARK, sx * 0.068, 0.37, 0.125, Math.PI / 2 - 0.5);
        P(this.head, new THREE.CylinderGeometry(0.045, 0.045, 0.052, 8), 0x1ee3ff, sx * 0.068, 0.37, 0.13, Math.PI / 2 - 0.5, 0, 0, true);
      }
    }
    if (L.headphones) {
      for (const sx of [-1, 1]) {
        P(this.head, new THREE.CylinderGeometry(0.088, 0.088, 0.07, 8), L.jacketAlt, sx * 0.17, 0.24, 0, 0, 0, Math.PI / 2);
        P(this.head, new THREE.CylinderGeometry(0.05, 0.05, 0.072, 8), DARK, sx * 0.172, 0.24, 0, 0, 0, Math.PI / 2);
      }
      P(this.head, new THREE.TorusGeometry(0.19, 0.022, 4, 10, Math.PI), DARK, 0, 0.25, 0);
    }
    this.addHair(L);

    // --- arms
    for (const [arm, fore, hand, s] of [[this.armL, this.foreL, this.handL, 1], [this.armR, this.foreR, this.handR, -1]] as const) {
      arm.position.set(s * 0.29, 0.5, 0);
      this.torso.add(arm);
      P(arm, capsule(0.068, 0.2), L.jacket, 0, -0.15, 0);
      fore.position.y = -0.3;
      arm.add(fore);
      P(fore, capsule(0.05, 0.17), L.skin, 0, -0.13, 0);
      P(fore, new THREE.TorusGeometry(0.06, 0.026, 4, 10), L.jacketAlt, 0, -0.02, 0, Math.PI / 2);
      P(fore, new THREE.CylinderGeometry(0.058, 0.058, 0.06, 8), L.wheel, 0, -0.23, 0);
      hand.position.y = -0.3;
      fore.add(hand);
      P(hand, rbox(0.12, 0.14, 0.1, 0.045), GLOVE, 0, 0, 0.01);
      P(hand, rbox(0.04, 0.07, 0.05, 0.02), GLOVE, s * 0.06, 0.02, 0.04, 0, 0, s * 0.4);
    }

    // --- legs: baggy pants, knee pads, chunky skate boots with glowing wheels
    for (const [leg, shin, foot, s] of [[this.legL, this.shinL, this.footL, 1], [this.legR, this.shinR, this.footR, -1]] as const) {
      leg.position.set(s * 0.11, -0.06, 0);
      this.body.add(leg);
      P(leg, capsule(0.092, 0.26), L.pants, 0, -0.2, 0);
      shin.position.y = -0.42;
      leg.add(shin);
      P(shin, new THREE.SphereGeometry(0.075, 6, 4).scale(1, 0.9, 0.7), L.jacketAlt, 0, 0.0, 0.06);
      P(shin, new THREE.CylinderGeometry(0.088, 0.13, 0.3, 9), L.pants, 0, -0.13, 0);
      P(shin, new THREE.TorusGeometry(0.12, 0.03, 4, 10), L.pants, 0, -0.27, 0, Math.PI / 2);
      foot.position.y = -0.3;
      shin.add(foot);
      P(foot, rbox(0.17, 0.2, 0.3, 0.06), L.skate, 0, -0.04, 0.03);
      P(foot, rbox(0.176, 0.1, 0.12, 0.045), L.wheel, 0, -0.09, 0.13);
      P(foot, rbox(0.18, 0.045, 0.2, 0.02), DARK, 0, 0.05, 0.0);
      P(foot, rbox(0.06, 0.1, 0.06, 0.02), L.jacketAlt, 0, 0.02, 0.15, 0.4);
      P(foot, rbox(0.16, 0.035, 0.32, 0.015), DARK, 0, -0.145, 0.03);
      P(foot, new THREE.BoxGeometry(0.035, 0.06, 0.36), 0xd8f6ff, 0, -0.185, 0.03);
      const wheel = new THREE.CylinderGeometry(0.048, 0.048, 0.045, 8);
      wheel.rotateZ(Math.PI / 2);
      for (let i = 0; i < 4; i++) P(foot, wheel, L.wheel, 0, -0.2, -0.105 + i * 0.1, 0, 0, 0, true);
    }
    this.optimize();
    this.root.traverse((o) => { o.frustumCulled = false; });
  }

  /**
   * Merge every rigid part attached to the same joint into one vertex-coloured mesh with a
   * single outline (glowing parts get their own emissive batch). Keeps draw calls low.
   */
  private optimize() {
    const mat = toon(0xffffff, { rim: 0.4, rimColor: 0xfff2d0, vertexColors: true });
    const joints: THREE.Object3D[] = [];
    this.root.traverse((o) => { if (o instanceof THREE.Group) joints.push(o); });
    const bake = (m: THREE.Mesh, withColor: boolean) => {
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      g.applyMatrix4(m.matrix);
      if (withColor) {
        const c = (m.material as THREE.MeshToonMaterial).color;
        const n = g.getAttribute('position').count;
        const col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      }
      return g;
    };
    for (const j of joints) {
      const parts = j.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh && c.material instanceof THREE.MeshToonMaterial && !c.material.map);
      if (parts.length === 0) continue;
      const plain = parts.filter((m) => !m.userData.glow);
      const glow = parts.filter((m) => m.userData.glow);
      if (plain.length) {
        const merged = mergeGeometries(plain.map((m) => bake(m, true)), false);
        if (merged) {
          const mesh = new THREE.Mesh(merged, mat);
          addOutline(mesh, 0.018);
          j.add(mesh);
        }
      }
      if (glow.length) {
        const merged = mergeGeometries(glow.map((m) => bake(m, false)), false);
        if (merged) j.add(new THREE.Mesh(merged, glow[0].material));
      }
      for (const m of parts) j.remove(m);
    }
  }

  private addHair(L: Look) {
    const H = L.hair;
    const P = (geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => this.p(this.head, geo, H, x, y, z, rx, ry, rz);
    const cap = () => P(new THREE.SphereGeometry(0.168, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, 0.31, -0.01);
    switch (L.hairStyle) {
      case 'spikes': {
        cap();
        // swept-back anime spikes
        const spikes: [number, number, number, number, number][] = [
          [0, 0.47, 0.06, -0.5, 0], [0.09, 0.45, 0.03, -0.7, -0.5], [-0.09, 0.45, 0.03, -0.7, 0.5],
          [0, 0.44, -0.08, -1.3, 0], [0.12, 0.4, -0.08, -1.3, -0.7], [-0.12, 0.4, -0.08, -1.3, 0.7],
          [0.06, 0.33, -0.16, -1.9, -0.3], [-0.06, 0.33, -0.16, -1.9, 0.3], [0.16, 0.36, 0.06, -0.3, -1.2], [-0.16, 0.36, 0.06, -0.3, 1.2],
        ];
        for (const [x, y, z, rx, rz] of spikes) P(new THREE.ConeGeometry(0.075, 0.34, 5), x, y, z, rx, 0, rz);
        P(rbox(0.26, 0.06, 0.06, 0.02), 0, 0.37, 0.13, 0.3); // fringe
        break;
      }
      case 'afro':
        P(new THREE.IcosahedronGeometry(0.27, 0), 0, 0.42, -0.04);
        P(new THREE.IcosahedronGeometry(0.12, 0), 0.17, 0.3, -0.03);
        P(new THREE.IcosahedronGeometry(0.12, 0), -0.17, 0.3, -0.03);
        break;
      case 'cap': {
        cap();
        const capColor = L.jacketAlt;
        this.p(this.head, new THREE.SphereGeometry(0.172, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.5), capColor, 0, 0.34, 0);
        this.p(this.head, rbox(0.24, 0.025, 0.17, 0.01), capColor, 0, 0.35, -0.22, 0.15); // backwards brim
        this.p(this.head, rbox(0.06, 0.04, 0.02, 0.01), 0xffffff, 0, 0.42, 0.16);
        P(new THREE.ConeGeometry(0.05, 0.16, 4), 0.14, 0.24, -0.1, 0.4, 0, -0.5);
        P(new THREE.ConeGeometry(0.05, 0.16, 4), -0.14, 0.24, -0.1, 0.4, 0, 0.5);
        break;
      }
      case 'buns':
        cap();
        P(new THREE.SphereGeometry(0.095, 6, 4), 0.15, 0.47, -0.04);
        P(new THREE.SphereGeometry(0.095, 6, 4), -0.15, 0.47, -0.04);
        P(rbox(0.28, 0.08, 0.06, 0.03), 0, 0.37, 0.13, 0.2);
        P(rbox(0.05, 0.2, 0.05, 0.02), 0.15, 0.2, 0.12, 0, 0, 0.1);
        P(rbox(0.05, 0.2, 0.05, 0.02), -0.15, 0.2, 0.12, 0, 0, -0.1);
        break;
      case 'mohawk':
        for (let i = 0; i < 6; i++) P(new THREE.ConeGeometry(0.06, 0.32 - Math.abs(i - 2) * 0.035, 4), 0, 0.46 - i * 0.02, 0.12 - i * 0.065, -0.4 - i * 0.22);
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
