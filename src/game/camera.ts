import * as THREE from 'three';
import { clamp, damp, dampAngle, hLen, wrapAngle } from '../core/math';
import type { World } from '../world/collision';
import type { Skater } from './skater';

/** Third-person chase camera with auto-follow, manual orbit and arena collision. */
/** the camera keeps this far inside the arena's outer edge, clear of the perimeter fences */
const EDGE = 4;
/** broadcast view: pitch (radians down), base distance, field of view */
const BC_PITCH = 0.66, BC_DIST = 16, BC_FOV = 50;
/** the broadcast camera sits on the +z sideline looking toward -z, so +x (team 0's attack) is screen-right */
const BC_YAW = Math.PI;

const tmpLook = new THREE.Vector3();
const tmpPos = new THREE.Vector3();

export class ChaseCamera {
  readonly cam: THREE.PerspectiveCamera;
  yaw = 0;
  pitch = 0.2;
  dist = 5.6;
  private manualT = 99;
  private look = new THREE.Vector3();
  private pos = new THREE.Vector3();
  private shakeT = 0;
  private shakeAmp = 0;
  fovKick = 0;
  /** impact zoom: a quick push-in that springs back */
  private punchV = 0;
  punch(amount: number) { this.punchV = Math.max(this.punchV, amount); }
  focus: THREE.Vector3 | null = null; // optional secondary point to frame (e.g. hoop during dunks)
  /** BALL button: swing round to look past the skater at this point (cleared each frame by the game) */
  target: THREE.Vector3 | null = null;

  // --- broadcast view: a raised sideline camera with the court running left to right.
  /** setting: use the broadcast view (the chase camera still runs underneath for the BALL button) */
  broadcast = false;
  /** set by the game each frame: BALL is held, so show the chase view */
  useChase = false;
  /** set by the game each frame: the ball, to keep in frame */
  ballPos: THREE.Vector3 | null = null;
  /** 0 = chase view, 1 = broadcast view */
  private bcW = 0;
  private bcLook = new THREE.Vector3();
  private bcLead = new THREE.Vector3();
  private bcDist = BC_DIST;
  private bcSnap = true;
  private chasePos = new THREE.Vector3();

  constructor(aspect: number) {
    this.cam = new THREE.PerspectiveCamera(62, aspect, 0.1, 1500);
  }

  shake(amp: number, t = 0.3) { this.shakeAmp = Math.max(this.shakeAmp, amp); this.shakeT = Math.max(this.shakeT, t); }

  /** cut to behind the skater (they were just moved): no flight across the court to catch up */
  snapBehind(s: Skater) {
    this.yaw = s.facing;
    this.manualT = 99;
    this.bcSnap = true;
    this.snap = true;
  }
  private snap = true;

  /** how far the view is into broadcast (0..1) */
  get broadcastWeight() { return this.bcW; }

  update(dt: number, s: Skater, world: World, camX: number, camY: number, reset: boolean) {
    const wantBc = this.broadcast && !this.useChase;
    // in broadcast the orbit controls do nothing (and must not leave the hidden chase camera askew)
    if (wantBc) { camX = 0; camY = 0; }
    // entering the chase view from broadcast: start from behind the skater, not wherever it drifted
    if (!wantBc && this.bcW > 0.95 && !this.target) { this.yaw = s.facing; this.manualT = 99; }
    if (Math.abs(camX) + Math.abs(camY) > 1e-4) {
      this.yaw -= camX;
      this.pitch = clamp(this.pitch + camY, -0.15, 0.95);
      this.manualT = 0;
    } else this.manualT += dt;
    if (reset) { this.yaw = s.facing; this.manualT = 99; }

    const hs = hLen(s.vel);
    if (this.target && this.manualT > 0.25) {
      // track: put the target straight ahead, beyond the skater
      const tx = this.target.x - s.pos.x, tz = this.target.z - s.pos.z;
      if (tx * tx + tz * tz > 0.5) this.yaw = dampAngle(this.yaw, Math.atan2(tx, tz), 7, dt);
      this.pitch = damp(this.pitch, 0.22, 3, dt);
    } else
    // auto-follow behind the direction of travel after a short delay without manual input
    if (this.manualT > 0.9) {
      let heading = hs > 1.5 ? Math.atan2(s.vel.x, s.vel.z) : this.yaw;
      if (s.state === 'grind' || s.state === 'wall') heading = s.facing;
      if (s.state === 'air' && s.vertAir) heading = this.yaw; // don't swing wildly over vert airs
      const k = s.state === 'grind' ? 4 : hs > 6 ? 2.6 : 1.4;
      this.yaw = dampAngle(this.yaw, heading, k, dt);
      this.pitch = damp(this.pitch, 0.2, 1.5, dt);
    }
    this.yaw = wrapAngle(this.yaw);

    // target framing
    const lookY = s.pos.y + 1.45;
    const ahead = 1.2;
    const tx = s.pos.x + Math.sin(this.yaw) * ahead, tz = s.pos.z + Math.cos(this.yaw) * ahead;
    this.look.set(damp(this.look.x, tx, 14, dt), damp(this.look.y, lookY, s.airborne ? 4 : 10, dt), damp(this.look.z, tz, 14, dt));
    if (this.snap || !isFinite(this.look.x)) this.look.set(tx, lookY, tz);

    const dist = this.dist + clamp(hs - 8, 0, 10) * 0.07;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    let px = this.look.x - Math.sin(this.yaw) * cp * dist;
    let pz = this.look.z - Math.cos(this.yaw) * cp * dist;
    let py = this.look.y + sp * dist + 0.6;
    // collision: march from the look point outward and stop before solid ground/walls
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = this.look.x + (px - this.look.x) * t;
      const y = this.look.y + (py - this.look.y) * t;
      const z = this.look.z + (pz - this.look.z) * t;
      // solid ground/walls, or the arena's perimeter strip (fences, truss and decor live there)
      const edge = x < world.minX + EDGE || x > world.maxX - EDGE || z < world.minZ + EDGE || z > world.maxZ - EDGE;
      if (edge || world.groundAt(x, z) > y - 0.35) {
        const tt = Math.max(0.25, (i - 1) / steps);
        px = this.look.x + (px - this.look.x) * tt;
        py = this.look.y + (py - this.look.y) * tt + 0.3;
        pz = this.look.z + (pz - this.look.z) * tt;
        break;
      }
    }
    px = clamp(px, world.minX + EDGE, world.maxX - EDGE);
    pz = clamp(pz, world.minZ + EDGE, world.maxZ - EDGE);
    py = Math.max(py, world.groundAt(px, pz) + 0.5);
    if (this.snap) { this.snap = false; this.pos.set(px, py, pz); }
    this.pos.set(damp(this.pos.x, px, 18, dt), damp(this.pos.y, py, 10, dt), damp(this.pos.z, pz, 18, dt));
    this.chasePos.copy(this.pos);

    // broadcast pose, blended with the chase pose
    if (this.broadcast || this.bcW > 0) this.updateBroadcast(dt, s, hs, world);
    this.bcW = damp(this.bcW, wantBc ? 1 : 0, wantBc ? 3.5 : 6, dt);
    if (Math.abs(this.bcW - (wantBc ? 1 : 0)) < 0.002) this.bcW = wantBc ? 1 : 0;
    const w = this.bcW * this.bcW * (3 - 2 * this.bcW);
    const lookAt = tmpLook.copy(this.look);
    if (w > 0) {
      const cp = Math.cos(BC_PITCH), sp = Math.sin(BC_PITCH);
      tmpPos.set(this.bcLook.x - Math.sin(BC_YAW) * cp * this.bcDist, this.bcLook.y + sp * this.bcDist, this.bcLook.z - Math.cos(BC_YAW) * cp * this.bcDist);
      this.cam.position.lerpVectors(this.chasePos, tmpPos, w);
      lookAt.lerp(this.bcLook, w);
    } else this.cam.position.copy(this.chasePos);

    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeAmp * (this.shakeT > 0 ? 1 : 0);
      this.cam.position.x += (Math.random() - 0.5) * a;
      this.cam.position.y += (Math.random() - 0.5) * a;
      if (this.shakeT <= 0) this.shakeAmp = 0;
    }
    this.cam.lookAt(lookAt);
    this.punchV = Math.max(0, this.punchV - dt * 4);
    const fov = ((62 + this.fovKick * 5) * (1 - w) + (BC_FOV + this.fovKick * 2) * w) * (1 - 0.12 * this.punchV);
    if (Math.abs(this.cam.fov - fov) > 0.05) { this.cam.fov = this.punchV > 0 ? fov : damp(this.cam.fov, fov, 6, dt); this.cam.updateProjectionMatrix(); }
  }

  private updateBroadcast(dt: number, s: Skater, hs: number, world: World) {
    // follow the skater, leaning toward the ball and ahead of the play
    const b = this.ballPos;
    let fx = s.pos.x, fz = s.pos.z, spread = 0;
    if (b) {
      spread = Math.hypot(b.x - s.pos.x, b.z - s.pos.z);
      const k = spread < 22 ? 0.35 : 0.15;
      fx += (b.x - s.pos.x) * k; fz += (b.z - s.pos.z) * k;
    }
    const lead = s.state === 'dunk' || s.state === 'hang' ? 0 : 0.45;
    this.bcLead.set(damp(this.bcLead.x, s.vel.x * lead, 2, dt), 0, damp(this.bcLead.z, s.vel.z * lead, 2, dt));
    fx = clamp(fx + this.bcLead.x, -16.5, 16.5);
    fz = clamp(fz + this.bcLead.z * 0.5, -7, 5);
    const fy = 0.9 + clamp(s.pos.y, 0, 8) * 0.45;
    // wider when the play is spread out or moving fast; tighter for airs and at the rim
    let dist = BC_DIST + clamp(spread - 6, 0, 16) * 0.3 + clamp(hs - 9, 0, 10) * 0.35;
    const nearRim = Math.abs(s.pos.x) > 15 && Math.abs(s.pos.z) < 8;
    if (s.state === 'dunk' || s.state === 'hang') dist -= 5;
    else if (s.airborne && s.pos.y > 2) dist -= 2.5;
    if (nearRim) dist -= 2;
    dist = clamp(dist, 11, 24);
    // stay under bridges and roofs: pull in along the same angle rather than flatten out
    const cp = Math.cos(BC_PITCH), sp = Math.sin(BC_PITCH);
    const ceil = world.ceilingAt(fx - Math.sin(BC_YAW) * cp * dist, fz - Math.cos(BC_YAW) * cp * dist);
    if (ceil < Infinity) dist = Math.max(8, Math.min(dist, (ceil - 1.2 - fy) / sp));
    if (this.bcSnap) { this.bcSnap = false; this.bcLook.set(fx, fy, fz); this.bcDist = dist; this.bcLead.set(0, 0, 0); return; }
    this.bcLook.set(damp(this.bcLook.x, fx, 3.2, dt), damp(this.bcLook.y, fy, 2.5, dt), damp(this.bcLook.z, fz, 2.2, dt));
    this.bcDist = damp(this.bcDist, dist, dist < this.bcDist ? 1.6 : 1.0, dt);
  }

  /** Camera-relative forward/right on the ground plane (broadcast: fixed screen directions). */
  basis(broadcast = false) {
    const yaw = broadcast ? BC_YAW : this.yaw;
    return { fx: Math.sin(yaw), fz: Math.cos(yaw), rx: -Math.cos(yaw), rz: Math.sin(yaw) };
  }
}
