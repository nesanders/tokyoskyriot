import * as THREE from 'three';
import { BALL, HOOP, PHYS } from '../config';
import { closestT } from '../core/math';
import { inked, toon } from '../render/toon';
import { canvas, toTexture } from '../render/textures';
import { blobShadowMaterial } from '../render/fx';
import type { Skater } from './skater';
import type { Hoop } from '../world/hoop';
import type { World } from '../world/collision';

export interface ShotInfo {
  shooter: Skater;
  team: number;
  points: number;
  funk: boolean;
  dunk: boolean;
  t: number;
  hoop: Hoop;
  quality: number;
  blockable: boolean;
  /** style bank paid into this shot: tricks and bonus points */
  style?: { n: number; bonus: number };
}

export interface BallEvents {
  onScore(hoop: Hoop, shot: ShotInfo | null): void;
  onRim(strength: number): void;
  onBoard(strength: number): void;
  onBounce(strength: number): void;
}

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

export class Ball {
  readonly pos = new THREE.Vector3(0, 5, 0);
  readonly vel = new THREE.Vector3();
  readonly prev = new THREE.Vector3();
  owner: Skater | null = null;
  lastOwner: Skater | null = null;
  lastTeam = -1;
  shot: ShotInfo | null = null;
  pass: { from: Skater; to: Skater | null; t: number; oop?: boolean } | null = null;
  noPickup = new Map<Skater, number>();
  mesh: THREE.Mesh;
  trail: THREE.Mesh;
  shadow: THREE.Mesh;
  heldT = 0;
  airT = 0;
  private spinAxis = new THREE.Vector3(1, 0, 0);
  private spinRate = 0;
  funkGlow = 0;
  private scoredLock = 0;

  constructor() {
    const [c, ctx] = canvas(256, 128);
    ctx.fillStyle = '#ff7a1a';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#14082b';
    ctx.lineWidth = 6;
    for (const x of [0, 64, 128, 192]) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, 64); ctx.lineTo(256, 64); ctx.stroke();
    ctx.fillStyle = '#ffd400';
    ctx.font = '28px "Bungee", Impact';
    ctx.textAlign = 'center';
    ctx.fillText('RIOT', 96, 50);
    const tex = toTexture(c);
    const mat = new THREE.MeshToonMaterial({ map: tex, gradientMap: toon(0).gradientMap, emissive: 0x000000 });
    this.mesh = inked(new THREE.SphereGeometry(BALL.radius, 14, 10), mat, 0.018);
    this.mesh.frustumCulled = false;

    // trail ribbon (simple stretched billboard sphere for speed streaks)
    this.trail = new THREE.Mesh(
      new THREE.CylinderGeometry(BALL.radius * 0.9, 0.01, 1, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.5, depthWrite: false }),
    );
    this.trail.visible = false;

    const sg = new THREE.PlaneGeometry(0.62, 0.62);
    sg.rotateX(-Math.PI / 2);
    this.shadow = new THREE.Mesh(sg, blobShadowMaterial(0.6));
  }

  get free() { return this.owner === null; }

  give(s: Skater) {
    // tricks already in the air were done without the ball: they cancel out when the landing credits them
    if (this.owner !== s) s.bank = -s.airTricks.length;
    this.owner = s;
    this.lastOwner = s;
    this.lastTeam = s.team;
    this.shot = null;
    this.pass = null;
    this.funkGlow = 0;
    this.heldT = 0;
    this.vel.set(0, 0, 0);
  }

  release(vel: THREE.Vector3, from: THREE.Vector3) {
    if (this.owner) this.noPickup.set(this.owner, 0.35);
    this.owner = null;
    this.pos.copy(from);
    this.vel.copy(vel);
    this.airT = 0;
    this.spinAxis.set(-vel.z, 0, vel.x).normalize();
    this.spinRate = 14;
  }

  reset(p: THREE.Vector3, v = new THREE.Vector3()) {
    this.owner = null;
    this.shot = null;
    this.pass = null;
    this.pos.copy(p);
    this.vel.copy(v);
    this.lastTeam = -1;
    this.noPickup.clear();
  }

  update(dt: number, world: World, hoops: Hoop[], ev: BallEvents) {
    for (const [k, v] of this.noPickup) { if (v - dt <= 0) this.noPickup.delete(k); else this.noPickup.set(k, v - dt); }
    this.scoredLock -= dt;
    if (this.owner) {
      this.heldT += dt;
      this.holdPose(dt);
    } else {
      this.airT += dt;
      const n = 4;
      const h = dt / n;
      for (let i = 0; i < n; i++) this.step(h, world, hoops, ev);
      if (this.shot) this.shot.t += dt;
      if (this.pass) this.pass.t += dt;
    }
    // visuals
    this.mesh.position.copy(this.pos);
    if (this.spinRate > 0.01) this.mesh.rotateOnWorldAxis(this.spinAxis, this.spinRate * dt);
    if (!this.owner) this.spinRate *= Math.exp(-0.4 * dt);
    const sp = this.vel.length();
    if (!this.owner && sp > 9) {
      this.trail.visible = true;
      const len = Math.min(3, sp * 0.08);
      this.trail.scale.set(1, len, 1);
      tmp.copy(this.vel).normalize();
      this.trail.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), tmp);
      this.trail.position.copy(this.pos).addScaledVector(tmp, -len / 2);
    } else this.trail.visible = false;
    const mat = this.mesh.material as THREE.MeshToonMaterial;
    const glow = this.funkGlow > 0 ? 0.5 + Math.sin(performance.now() * 0.02) * 0.3 : 0;
    mat.emissive.setRGB(glow, glow * 0.2, glow * 0.7);
    (this.trail.material as THREE.MeshBasicMaterial).color.set(this.funkGlow > 0 ? 0xff2ee0 : 0xffe066);

    const g = world.groundAt(this.pos.x, this.pos.z);
    this.shadow.position.set(this.pos.x, g + 0.025, this.pos.z);
    const hh = Math.max(0, this.pos.y - g);
    const sc = Math.max(0.3, 1 - hh * 0.1);
    this.shadow.scale.setScalar(sc);
  }

  /** Re-attach a held ball to the hand after the carrier has been posed for this frame. */
  snapToOwner(world: World) {
    if (!this.owner) return;
    this.holdPose(0);
    this.mesh.position.copy(this.pos);
    const g = world.groundAt(this.pos.x, this.pos.z);
    this.shadow.position.set(this.pos.x, g + 0.025, this.pos.z);
  }

  private holdPose(_dt: number) {
    const s = this.owner!;
    const m = s.model;
    m.root.updateMatrixWorld(true);
    tmp2.set(Math.sin(s.facing), 0, Math.cos(s.facing));
    const mode = s.state === 'skate' && !s.shooting ? 'dribble'
      : s.shooting || (s.state === 'dunk' && s.dunkName === 'POWER DUNK') ? 'two' : 'hand';
    m.animator.ballPos(this.pos, s.pos.y, mode, tmp2);
    if (mode === 'dribble' && m.animator.dribbleContact) this.dribbleTick = true;
    this.spinRate = 0;
  }
  dribbleTick = false;

  /** A free ball that has ended up inside solid geometry (released from a hand pressed into a wall,
   * or knocked into a hoop stanchion) is moved to the nearest open air instead of sitting unreachable. */
  private unstick(world: World) {
    const p = this.pos;
    const inWorld = p.x >= world.minX && p.x <= world.maxX && p.z >= world.minZ && p.z <= world.maxZ;
    if (inWorld && world.groundAt(p.x, p.z) <= p.y - BALL.radius * 0.5) return;
    for (const r of [0.4, 0.8, 1.3, 2, 3, 4.5]) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        if (x < world.minX + 0.3 || x > world.maxX - 0.3 || z < world.minZ + 0.3 || z > world.maxZ - 0.3) continue;
        const g = world.groundAt(x, z);
        if (g <= Math.max(p.y, 0.5)) {
          p.set(x, Math.max(p.y, g + BALL.radius), z);
          this.vel.set(Math.cos(a) * 1.5, Math.max(0, this.vel.y), Math.sin(a) * 1.5);
          return;
        }
      }
    }
  }

  private step(h: number, world: World, hoops: Hoop[], ev: BallEvents) {
    const p = this.pos, v = this.vel;
    this.unstick(world);
    this.prev.copy(p);
    v.y -= PHYS.ballGravity * h;
    p.addScaledVector(v, h);

    // ground / walls
    const g = world.groundAt(p.x, p.z);
    if (g - this.prev.y > 0.4) {
      // hit a wall-like step: bounce horizontally
      const gx = world.groundAt(p.x, this.prev.z), gz = world.groundAt(this.prev.x, p.z);
      if (gx - this.prev.y > 0.4) { p.x = this.prev.x; v.x = -v.x * 0.6; }
      if (gz - this.prev.y > 0.4) { p.z = this.prev.z; v.z = -v.z * 0.6; }
      if (gx - this.prev.y <= 0.4 && gz - this.prev.y <= 0.4) { p.x = this.prev.x; p.z = this.prev.z; v.x *= -0.6; v.z *= -0.6; }
      ev.onBounce(0.5);
    }
    const g2 = world.groundAt(p.x, p.z);
    if (p.y - BALL.radius < g2) {
      p.y = g2 + BALL.radius;
      world.normalAt(p.x, p.z, tmp);
      const vn = v.dot(tmp);
      if (vn < 0) {
        v.addScaledVector(tmp, -(1 + BALL.restitution) * vn);
        v.x *= 0.92; v.z *= 0.92;
        if (-vn > 1.5) ev.onBounce(Math.min(1, -vn / 10));
        if (this.shot && this.shot.t > 0.2) this.shot = null; // dead shot once it hits the floor
        this.pass = null;
      }
      // rolling friction
      if (Math.abs(v.y) < 0.6) { v.x *= Math.exp(-0.9 * h); v.z *= Math.exp(-0.9 * h); }
    }
    if (p.y > 30) { v.y = -Math.abs(v.y); }

    for (const hoop of hoops) this.collideHoop(hoop, ev);
    // rails are solid for the ball too
    for (const r of world.rails) {
      const t = closestT(r.a, r.b, p);
      r.pointAt(t, tmp2);
      tmp.subVectors(p, tmp2);
      const d = tmp.length();
      const minD = BALL.radius + 0.06;
      if (d < minD && d > 1e-5) {
        tmp.divideScalar(d);
        p.addScaledVector(tmp, minD - d);
        const vn = v.dot(tmp);
        if (vn < 0) { v.addScaledVector(tmp, -(1 + 0.5) * vn); ev.onBounce(Math.min(1, -vn / 14)); }
      }
    }
  }

  private collideHoop(hoop: Hoop, ev: BallEvents) {
    const p = this.pos, v = this.vel, r = BALL.radius;
    const rim = hoop.rim;
    // quick reject
    const dx = p.x - rim.x, dz = p.z - rim.z;
    if (dx * dx + dz * dz > 9 || Math.abs(p.y - rim.y) > 2.2) return;

    // backboard: thin box in the y/z plane at boardX
    const bx = hoop.boardX;
    const side = (p.x - bx) * hoop.toCourt; // >0 on the court side
    const prevSide = (this.prev.x - bx) * hoop.toCourt;
    if (Math.abs(p.z) < HOOP.boardWidth / 2 + r && p.y > rim.y - 0.15 - r && p.y < rim.y - 0.15 + HOOP.boardHeight + r) {
      if (side < r && prevSide >= r - 0.05) {
        p.x = bx + hoop.toCourt * r;
        const vx = v.x * hoop.toCourt;
        if (vx < 0) { v.x = -v.x * BALL.boardRestitution; ev.onBoard(Math.min(1, -vx / 10)); }
      }
    }

    // rim torus: closest point on the ring circle
    const hd = Math.sqrt(dx * dx + dz * dz);
    const cx = hd > 1e-5 ? rim.x + (dx / hd) * HOOP.rimRadius : rim.x + HOOP.rimRadius;
    const cz = hd > 1e-5 ? rim.z + (dz / hd) * HOOP.rimRadius : rim.z;
    tmp.set(p.x - cx, p.y - rim.y, p.z - cz);
    const dist = tmp.length();
    const minD = r + HOOP.rimTube;
    if (dist < minD && dist > 1e-5) {
      tmp.divideScalar(dist);
      p.addScaledVector(tmp, minD - dist);
      const vn = v.dot(tmp);
      if (vn < 0) {
        v.addScaledVector(tmp, -(1 + BALL.rimRestitution) * vn);
        v.multiplyScalar(0.9);
        ev.onRim(Math.min(1, -vn / 8));
        if (this.shot) this.shot.blockable = false;
      }
    }

    // score: crossing the rim plane downward inside the ring
    if (this.scoredLock <= 0 && this.prev.y >= rim.y && p.y < rim.y && v.y < 0) {
      const t = (this.prev.y - rim.y) / (this.prev.y - p.y);
      const ix = this.prev.x + (p.x - this.prev.x) * t - rim.x;
      const iz = this.prev.z + (p.z - this.prev.z) * t - rim.z;
      if (ix * ix + iz * iz < (HOOP.rimRadius - r * 0.35) ** 2) {
        this.scoredLock = 1.0;
        // slow the ball through the net
        v.x *= 0.25; v.z *= 0.25; v.y *= 0.5;
        ev.onScore(hoop, this.shot);
        this.shot = null;
      }
    }
  }
}
