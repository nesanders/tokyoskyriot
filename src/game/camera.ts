import * as THREE from 'three';
import { clamp, damp, dampAngle, hLen, wrapAngle } from '../core/math';
import type { World } from '../world/collision';
import type { Skater } from './skater';

/** Third-person chase camera with auto-follow, manual orbit and arena collision. */
/** the camera keeps this far inside the arena's outer edge, clear of the perimeter fences */
const EDGE = 4;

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
  focus: THREE.Vector3 | null = null; // optional secondary point to frame (e.g. hoop during dunks)
  /** BALL button: swing round to look past the skater at this point (cleared each frame by the game) */
  target: THREE.Vector3 | null = null;

  constructor(aspect: number) {
    this.cam = new THREE.PerspectiveCamera(62, aspect, 0.1, 1500);
  }

  shake(amp: number, t = 0.3) { this.shakeAmp = Math.max(this.shakeAmp, amp); this.shakeT = Math.max(this.shakeT, t); }

  snapBehind(s: Skater) {
    this.yaw = s.facing;
    this.manualT = 99;
  }

  update(dt: number, s: Skater, world: World, camX: number, camY: number, reset: boolean) {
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
    if (!isFinite(this.look.x)) this.look.set(tx, lookY, tz);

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
    if (this.pos.lengthSq() === 0) this.pos.set(px, py, pz);
    this.pos.set(damp(this.pos.x, px, 18, dt), damp(this.pos.y, py, 10, dt), damp(this.pos.z, pz, 18, dt));
    this.cam.position.copy(this.pos);

    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeAmp * (this.shakeT > 0 ? 1 : 0);
      this.cam.position.x += (Math.random() - 0.5) * a;
      this.cam.position.y += (Math.random() - 0.5) * a;
      if (this.shakeT <= 0) this.shakeAmp = 0;
    }
    this.cam.lookAt(this.look);
    const fov = 62 + this.fovKick * 5;
    if (Math.abs(this.cam.fov - fov) > 0.05) { this.cam.fov = damp(this.cam.fov, fov, 6, dt); this.cam.updateProjectionMatrix(); }
  }

  /** Camera-relative forward/right on the ground plane. */
  basis() {
    return { fx: Math.sin(this.yaw), fz: Math.cos(this.yaw), rx: -Math.cos(this.yaw), rz: Math.sin(this.yaw) };
  }
}
