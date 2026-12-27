import * as THREE from 'three';
import { PHYS, HOOP, STYLE, BANK } from '../config';
import { clamp, closestT, damp, dampAngle, hDist, hLen, wrapAngle } from '../core/math';
import { Rail, QuarterPipe, WallPanel, Box } from '../world/collision';
import { CharacterModel, Look } from './character';
import type { AnimInput, GrindStyle } from './anim';
import { GameCtx, Intent, emptyIntent } from './types';
import { toon } from '../render/toon';
import { DEFAULT_STYLE, chooseTrick, trickById, type TrickStyle, type AirPose } from './tricks';
import { blobShadowMaterial } from '../render/fx';

export interface SkaterStats {
  speed: number; // 0.8..1.2 multipliers
  shooting: number;
  handling: number;
  defense: number;
  tricks: number;
}

export type Role = 'flash' | 'sniper' | 'bruiser';

/** Crew signature abilities (see teams.ts). */
export type Perk = 'groove' | 'slipstream' | 'kitsune' | 'lockdown' | 'tailwind' | 'railrush';

export interface SkaterDef {
  name: string; look: Look; stats: SkaterStats; role: Role; perk?: Perk;
  /** how this skater does air tricks (see tricks.ts) */
  tricks?: TrickStyle;
}

export type SkaterState = 'skate' | 'air' | 'grind' | 'wall' | 'dunk' | 'hang' | 'stun';

const UP = new THREE.Vector3(0, 1, 0);
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

export const SHOT_METER = 0.72; // seconds for a full shot meter
export const SHOT_SWEET = 0.56; // where on the meter (0..1) the perfect release sits
export const SHOT_PERFECT_WIN = 0.065;

export class Skater {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  readonly normal = new THREE.Vector3(0, 1, 0);
  facing = 0;
  state: SkaterState = 'skate';
  grounded = true;
  intent: Intent = emptyIntent();
  model: CharacterModel;
  shadow: THREE.Mesh;
  isHuman = false;

  // meters
  boost = 0.5;
  funk = 0;
  /** style bank: tricks pulled since this skater got the ball (paid out as bonus points on a bucket) */
  bank = 0;

  // timers
  airTime = 0;
  coyote = 0;
  stun = 0;
  stealCd = 0;
  catchCd = 0;
  jumpBuffer = 0;
  lastLand = 0;
  wallBonk = 0;

  // shooting
  shootT = -1; // >=0 while charging a shot
  aiReleaseAt = 0.5;

  // grind
  rail: Rail | null = null;
  railS = 0; // distance along rail
  railSign = 1;
  railSpeed = 0;
  railCd = 0;
  lastRail: Rail | null = null;
  grindTime = 0;

  // dunk
  dunkFrom = new THREE.Vector3();
  dunkTo = new THREE.Vector3();
  dunkT = 0;
  dunkDur = 0.6;
  dunkArc = 1.5;
  dunkName = '';
  dunkContested = false;
  hangT = 0;

  // tricks
  spin = 0;
  spinTarget = 0;
  flip = 0;
  vertAir = false;
  airTricks: string[] = [];
  combo = { names: [] as string[], points: 0, timer: 0, active: false };

  anim: AnimInput = {
    state: 'skate', speed: 0, push: 0, boost: false, brake: false, lean: 0, velY: 0, grounded: true, shootCharge: -1, hasBall: false,
    spinning: false, vert: false, grab: 'mute', grindStyle: 'frontside', grindSide: 1, dunkName: '', dunkU: 0, hangT: 0, lookYaw: 0, spin: 0, flip: 0,
  };
  braking = false;
  pushing = 0;
  grab: AirPose = 'mute';
  // trick rotation on three axes (spin y, flip x, roll z), paced so it completes before landing
  flipTarget = 0;
  roll = 0;
  rollTarget = 0;
  private rotRate = 15;
  /** a trick pose is being held this air */
  private posing = false;
  private airTrickIds: string[] = [];
  private airTrickPts = 0;
  /** last few tricks (ids), so the next pick varies */
  private recentTricks: string[] = [];
  private leftRailAt = -99;
  get style() { return this.def.tricks ?? DEFAULT_STYLE; }
  private clearRot() { this.spin = this.spinTarget = 0; this.flip = this.flipTarget = 0; this.roll = this.rollTarget = 0; this.posing = false; }
  /** biggest rotation still to go, radians */
  private get rotLeft() { return Math.max(Math.abs(this.spinTarget - this.spin), Math.abs(this.flipTarget - this.flip), Math.abs(this.rollTarget - this.roll)); }
  /** predicted seconds until landing on the ground below (ballistic) */
  private airLeft(ctx: GameCtx) {
    const g = PHYS.gravity, h = Math.max(0, this.pos.y - ctx.world.groundAt(this.pos.x, this.pos.z)), vy = this.vel.y;
    return (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * h))) / g;
  }
  grindStyle: GrindStyle = 'frontside';
  grindSide = 1;
  // wall ride
  wall: WallPanel | null = null;
  wallSide = 1;
  wallCd = 0;
  wallTime = 0;
  // power-ups + team buffs
  turboT = 0;
  padCd = 0;
  private prevYaw = 0;
  boosting = false;
  // previous-frame flags for one-shot action sounds
  private sndBoost = false; private sndBrake = false; private sndGuard = false; private sndStrokes = 0;
  private sndSkidCd = 0; private sndBoostCd = 0; private sndGuardCd = 0; private sndBoostT = 0; private sndBrakeT = 0;
  wantBall = 0;
  /** BALL button near an opposing carrier: defensive stance on this skater (set each step by the game) */
  guard: Skater | null = null;
  // blocking: SHOOT without the ball leaps with both hands up
  blockT = 0;
  blockCd = 0;
  blockHit = false;
  /** which dunk (by start time) this skater's current leap has already contested */
  blockTried = -1;
  dunkStart = 0;

  constructor(public def: SkaterDef, public team: number, public slot: number) {
    this.model = new CharacterModel(def.look);
    this.model.animator.style = def.tricks ?? DEFAULT_STYLE;
    const sg = new THREE.PlaneGeometry(1.5, 1.5);
    sg.rotateX(-Math.PI / 2);
    this.shadow = new THREE.Mesh(sg, blobShadowMaterial(0.6));
    this.shadow.renderOrder = 1;
    void toon;
  }

  get name() { return this.def.name; }
  hasBall(ctx: GameCtx) { return ctx.ball.owner === this; }
  get shooting() { return this.shootT >= 0; }
  get perk() { return this.def.perk; }
  /** half-width of the perfect-release window on the shot meter */
  get perfectWin() { return SHOT_PERFECT_WIN * (this.def.perk === 'groove' ? 1.75 : 1); }
  get blocking() { return this.blockT > 0; }
  get airborne() { return this.state === 'air' || this.state === 'dunk' || this.state === 'hang' || this.state === 'wall'; }

  spawn(p: THREE.Vector3, facing: number) {
    this.pos.copy(p);
    this.vel.set(0, 0, 0);
    this.facing = facing;
    this.state = 'skate';
    this.grounded = true;
    this.shootT = -1;
    this.rail = null;
    this.wall = null;
    this.stun = 0;
    this.blockT = 0;
    this.bank = 0;
    this.airTricks = []; this.airTrickIds = []; this.airTrickPts = 0;
    this.airTime = 0;
    this.vertAir = false;
    this.normal.set(0, 1, 0);
    this.clearRot();
  }

  // -------------------------------------------------------------------------
  /**
   * Teleport onto open ground near (x, z): the nearest spot that isn't inside solid geometry or
   * outside the world. Used for inbound placement and to rescue a body pushed into a solid.
   */
  placeNear(ctx: GameCtx, x: number, z: number, maxY = Infinity) {
    const w = ctx.world;
    const ok = (px: number, pz: number) => px > w.minX + 0.3 && px < w.maxX - 0.3 && pz > w.minZ + 0.3 && pz < w.maxZ - 0.3 && w.groundAt(px, pz) <= maxY;
    let fx = x, fz = z;
    if (!ok(x, z)) {
      search: for (const r of [0.5, 0.9, 1.4, 2, 2.8, 3.8, 5, 6.5, 8.5]) {
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
          if (ok(px, pz)) { fx = px; fz = pz; break search; }
        }
      }
    }
    this.pos.set(fx, w.groundAt(fx, fz), fz);
    this.vel.set(this.vel.x * 0.3, 0, this.vel.z * 0.3);
    this.grounded = true;
    if (this.state === 'air' || this.state === 'skate') this.state = 'skate';
    w.normalAt(fx, fz, this.normal);
  }

  /** Bodies shoved into a solid (skater pile-ups, knockbacks) or out of the world get put back. */
  private unstick(ctx: GameCtx) {
    if (this.state === 'grind' || this.state === 'dunk' || this.state === 'hang' || this.state === 'wall') return;
    const w = ctx.world, p = this.pos;
    const inside = p.x >= w.minX && p.x <= w.maxX && p.z >= w.minZ && p.z <= w.maxZ;
    if (inside && w.groundAt(p.x, p.z) - p.y <= PHYS.stepHeight + 0.05) return;
    // out of the world: any open ground will do; inside a block: ground no higher than the feet
    this.placeNear(ctx, p.x, p.z, inside ? p.y + PHYS.stepHeight : Infinity);
  }

  update(dt: number, ctx: GameCtx) {
    const it = this.intent;
    const w = ctx.world;
    this.unstick(ctx);
    this.stealCd -= dt; this.catchCd -= dt; this.railCd -= dt; this.wallBonk -= dt; this.wallCd -= dt; this.padCd -= dt;
    this.turboT -= dt; this.blockCd -= dt;
    if (this.blockT > 0) { this.blockT -= dt; if (this.blockT <= 0 && !this.blockHit) this.blockCd = Math.max(this.blockCd, 0.45); }
    this.jumpBuffer = it.jumpPressed ? 0.12 : this.jumpBuffer - dt;
    this.wantBall -= dt;
    const act = ctx.canAct();
    if (!act && this.shooting) this.shootT = -1; // the whistle ends a shot that hasn't left the hand

    if (this.stun > 0) {
      this.stun -= dt;
      if (this.stun <= 0 && this.state === 'stun') this.state = this.grounded ? 'skate' : 'air';
    }

    // ---- ball actions
    if (act && this.state !== 'stun' && this.state !== 'dunk' && this.state !== 'hang') {
      const has = this.hasBall(ctx);
      if (has && it.shootPressed && !this.shooting) {
        if (this.canDunk(ctx)) this.startDunk(ctx);
        else this.startShot(ctx);
      }
      if (this.shooting) {
        this.shootT += dt;
        const charge = this.shootT / SHOT_METER;
        const release = this.isHuman ? (!it.shoot || charge >= 1.15) : charge >= this.aiReleaseAt;
        if (release || !has) {
          if (has) {
            const err = Math.abs(charge - SHOT_SWEET);
            const win = this.perfectWin;
            const perfect = err < win;
            const q = perfect ? 1 : clamp(1 - (err - win) / 0.42, 0, 1);
            ctx.releaseShot(this, q, perfect);
            this.model.animator.trigger('release');
          }
          this.shootT = -1;
        }
      } else if (has && it.passPressed) {
        ctx.pass(this, it.passTarget);
      } else if (!has && it.passPressed && this.isHuman) {
        ctx.callForBall(this);
      }
      if (!has && it.shootPressed && this.blockCd <= 0 && this.state !== 'grind' && this.state !== 'wall') this.startBlock(ctx);
      if (!has && it.stealPressed && this.stealCd <= 0) {
        this.stealCd = 0.75;
        ctx.trySteal(this);
      }
    }

    // ---- movement
    switch (this.state) {
      case 'dunk': this.updateDunk(dt, ctx); break;
      case 'hang': this.updateHang(dt, ctx); break;
      case 'grind': this.updateGrind(dt, ctx); break;
      case 'wall': this.updateWall(dt, ctx); break;
      default: this.updateFree(dt, ctx);
    }

    // ---- meters
    if (this.turboT > 0) this.boost = 1;
    else if (this.boosting) this.boost = Math.max(0, this.boost - PHYS.boostDrain * (this.perk === 'slipstream' ? 0.6 : 1) * dt);
    else if (this.state === 'grind' && this.perk === 'railrush') this.boost = Math.min(1, this.boost + PHYS.boostRegen * 1.6 * dt);
    else this.boost = Math.min(1, this.boost + PHYS.boostRegen * dt);

    // ---- combo banking
    const c = this.combo;
    if (c.active) {
      if (this.state === 'skate') {
        c.timer += dt;
        if (c.timer > STYLE.comboWindow) this.bankCombo(ctx);
      } else c.timer = 0;
    }

    void w;
  }

  // -------------------------------------------------------------------------
  private updateFree(dt: number, ctx: GameCtx) {
    const it = this.intent;
    const w = ctx.world;
    const canControl = this.state !== 'stun' && ctx.canAct();
    const st = this.def.stats;
    let mx = canControl ? it.moveX : 0, mz = canControl ? it.moveZ : 0;
    const mag = Math.min(1, Math.hypot(mx, mz));
    if (this.shooting) { mx *= 0.2; mz *= 0.2; }

    this.boosting = canControl && it.boost && this.boost > 0.02 && mag > 0.2 && !this.shooting;

    this.braking = false;
    this.pushing = mag > 0.15 && !this.shooting ? (this.boosting ? 1 : mag) : 0;
    if (this.grounded) {
      this.coyote = 0.12;
      this.airTime = 0;
      const steep = this.normal.y < 0.82;
      const hs = hLen(this.vel);
      if (!steep && this.guard) {
        // defensive stance: shuffle in any direction at the carrier's pace, never past them
        const g = this.guard;
        const cap = Math.min(PHYS.maxSpeed * st.speed, hLen(g.vel) + 3.5);
        this.boosting = false;
        this.vel.x = damp(this.vel.x, mx * cap, 7, dt);
        this.vel.z = damp(this.vel.z, mz * cap, 7, dt);
        this.vel.y = -(this.normal.x * this.vel.x + this.normal.z * this.vel.z) / this.normal.y;
      } else if (!steep) {
        const maxS = (this.boosting ? PHYS.boostSpeed : PHYS.maxSpeed * Math.max(0.35, mag)) * st.speed * (this.perk === 'slipstream' ? 1.05 : 1) * (this.hasBall(ctx) ? 0.94 : 1) * (this.turboT > 0 ? 1.15 : 1);
        let speed = hs;
        let yaw = hs > 0.6 ? Math.atan2(this.vel.x, this.vel.z) : this.facing;
        if (mag > 0.1) {
          const target = Math.atan2(mx, mz);
          const diff = wrapAngle(target - yaw);
          if (Math.abs(diff) > 2.4 && speed > 4) {
            this.braking = true;
            if (Math.random() < 0.7) { tmp2.set(-this.vel.x * 0.05, 1.5, -this.vel.z * 0.05); ctx.sparks(this.pos, tmp2, 1); }
            speed = Math.max(0, speed - PHYS.brakeDecel * dt); // power-slide brake
            if (speed < 4) yaw += Math.sign(diff) * 0.6;
          } else {
            const tr = PHYS.turnRate + (PHYS.turnRateFast - PHYS.turnRate) * clamp(speed / PHYS.boostSpeed, 0, 1);
            yaw += clamp(diff, -tr * dt, tr * dt);
            if (speed < maxS) speed = Math.min(maxS, speed + (this.boosting ? PHYS.boostAccel : PHYS.accel) * dt * (0.4 + 0.6 * mag));
            else speed = damp(speed, maxS, 1.5, dt);
          }
        } else {
          speed = Math.max(0, speed - PHYS.coastDecel * dt * (speed < 1 ? 3 : 1));
        }
        this.vel.x = Math.sin(yaw) * speed;
        this.vel.z = Math.cos(yaw) * speed;
        // keep on the tangent plane
        this.vel.y = -(this.normal.x * this.vel.x + this.normal.z * this.vel.z) / this.normal.y;
      } else if (mag > 0.1) {
        // light steering on ramps: carve along the ramp
        this.vel.x += mx * 6 * dt;
        this.vel.z += mz * 6 * dt;
      }
      const hsNow = hLen(this.vel);
      if (this.guard) this.facing = dampAngle(this.facing, Math.atan2(this.guard.pos.x - this.pos.x, this.guard.pos.z - this.pos.z), 12, dt);
      else if (hsNow > 1) this.facing = dampAngle(this.facing, Math.atan2(this.vel.x, this.vel.z), 18, dt);
      else if (mag > 0.2) this.facing = dampAngle(this.facing, Math.atan2(mx, mz), 10, dt);
    } else {
      this.coyote -= dt;
      this.airTime += dt;
      // air control
      if (mag > 0.1) {
        const ac = PHYS.airControl * (this.vertAir ? 1.3 : 1);
        const before = hLen(this.vel);
        this.vel.x += mx * ac * dt;
        this.vel.z += mz * ac * dt;
        const after = hLen(this.vel);
        const cap = Math.max(before, PHYS.maxSpeed);
        if (after > cap) { this.vel.x *= cap / after; this.vel.z *= cap / after; }
      }
      // tricks
      if (canControl && it.trickPressed && !this.shooting) this.doTrick(ctx);
      if (this.boosting) { this.vel.x *= 1 + 0.4 * dt; this.vel.z *= 1 + 0.4 * dt; }
    }

    // jump
    if (canControl && this.jumpBuffer > 0 && (this.grounded || this.coyote > 0) && this.state !== 'stun' && !this.shooting) {
      this.jumpBuffer = 0;
      this.coyote = 0;
      const j = PHYS.jumpSpeed * (0.95 + 0.1 * st.tricks);
      if (this.normal.y > 0.8) this.vel.y = Math.max(this.vel.y, 0) + j;
      else { this.vel.addScaledVector(this.normal, j * 0.55); this.vel.y += j * 0.55; }
      this.leaveGround(ctx, false);
      this.model.animator.trigger('jump');
      ctx.sfx('jump', this.pos);
    }

    // integrate with substeps
    const hs = hLen(this.vel) * dt;
    const n = Math.max(1, Math.ceil(hs / PHYS.maxSubstep));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.step(h, ctx);
      if (this.state === 'grind') break;
    }
    if (this.state !== 'grind') this.pushOutOfBoxes(ctx);

    // rail magnetism + catch
    if (!this.grounded && this.state === 'air' && !this.shooting) this.railAssist(dt, w, ctx);
    if (!this.grounded && this.state === 'air' && !this.shooting && this.wallCd <= 0) this.tryWallRide(ctx);
  }

  private step(h: number, ctx: GameCtx) {
    const w = ctx.world;
    const p = this.pos, v = this.vel;
    if (this.grounded) {
      v.y -= PHYS.gravity * h;
      // project onto tangent plane
      const vn = v.dot(this.normal);
      v.addScaledVector(this.normal, -vn);
      let nx = p.x + v.x * h, nz = p.z + v.z * h;
      let gNew = w.groundAt(nx, nz);
      if (gNew - p.y > PHYS.stepHeight) {
        // wall: resolve per axis
        const gx = w.groundAt(nx, p.z), gz = w.groundAt(p.x, nz);
        const bx = gx - p.y > PHYS.stepHeight, bz = gz - p.y > PHYS.stepHeight;
        if (bx || (!bx && !bz)) { this.bonk(ctx, Math.abs(v.x)); v.x = -v.x * 0.25; nx = p.x; }
        if (bz || (!bx && !bz)) { this.bonk(ctx, Math.abs(v.z)); v.z = -v.z * 0.25; nz = p.z; }
        gNew = w.groundAt(nx, nz);
      }
      const disp = Math.hypot(nx - p.x, nz - p.z);
      const predY = p.y + v.y * h;
      if (predY > gNew + 0.02 + disp * 0.6) {
        // the surface falls away beneath us
        p.set(nx, predY, nz);
        this.leaveGround(ctx, true);
        return;
      }
      p.set(nx, gNew, nz);
      const speed = v.length();
      w.normalAt(nx, nz, this.normal);
      v.addScaledVector(this.normal, -v.dot(this.normal));
      const l = v.length();
      if (l > 1e-4) v.multiplyScalar(speed / l);
    } else {
      v.y -= PHYS.gravity * h * (this.perk === 'tailwind' && v.y < 0 ? 0.8 : 1);
      let nx = p.x + v.x * h, nz = p.z + v.z * h;
      const ny = p.y + v.y * h;
      let gNew = w.groundAt(nx, nz);
      if (gNew - Math.max(ny, p.y) > PHYS.stepHeight) {
        const gx = w.groundAt(nx, p.z), gz = w.groundAt(p.x, nz);
        const bx = gx - p.y > PHYS.stepHeight, bz = gz - p.y > PHYS.stepHeight;
        if (bx || (!bx && !bz)) { v.x = -v.x * 0.3; nx = p.x; }
        if (bz || (!bx && !bz)) { v.z = -v.z * 0.3; nz = p.z; }
        gNew = w.groundAt(nx, nz);
      }
      if (ny <= gNew) {
        p.set(nx, gNew, nz);
        w.normalAt(nx, nz, this.normal);
        const vn = v.dot(this.normal);
        v.addScaledVector(this.normal, -vn);
        this.land(ctx, -vn);
      } else p.set(nx, ny, nz);
    }
    if (this.state !== 'grind') this.collideRails(ctx);
  }

  /**
   * The height field treats the skater as a point, so a body brushing a post, pillar or wall
   * corner sank half into it. Solid blocks taller than a step (relative to the feet) push the
   * body circle out and kill the velocity into them.
   */
  private pushOutOfBoxes(ctx: GameCtx) {
    const R = PHYS.skaterRadius * 0.9, p = this.pos, v = this.vel;
    for (const b of ctx.world.boxes) {
      if (b.top - p.y <= PHYS.stepHeight) continue; // something we can stand on or step up onto
      if (p.x < b.minX - R || p.x > b.maxX + R || p.z < b.minZ - R || p.z > b.maxZ + R) continue;
      const cx = clamp(p.x, b.minX, b.maxX), cz = clamp(p.z, b.minZ, b.maxZ);
      let nx = p.x - cx, nz = p.z - cz;
      const d = Math.hypot(nx, nz);
      if (d >= R) continue;
      if (d < 1e-5) continue; // centre inside: the height-field wall logic owns that case
      nx /= d; nz /= d;
      // never push onto a spot that is itself inside something tall (corners between blocks)
      const px = p.x + nx * (R - d), pz = p.z + nz * (R - d);
      if (ctx.world.groundAt(px, pz) - p.y > PHYS.stepHeight) continue;
      p.x = px; p.z = pz;
      const vn = v.x * nx + v.z * nz;
      if (vn < 0) { v.x -= nx * vn; v.z -= nz * vn; }
    }
    // the vertical sides of kickers and funboxes (not quarter pipes: those are ridden)
    const w = ctx.world;
    let pushX = 0, pushZ = 0;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
      const sx = p.x + dx * R, sz = p.z + dz * R;
      if (w.groundAt(sx, sz) - p.y <= PHYS.stepHeight) continue;
      const surf = w.surfaceAt(sx, sz);
      if (!surf || surf instanceof QuarterPipe || surf instanceof Box) continue;
      // distance to the side wall along this direction
      let r = 0.05;
      while (r < R && w.groundAt(p.x + dx * r, p.z + dz * r) - p.y <= PHYS.stepHeight) r += 0.05;
      const pen = R - r;
      if (pen <= 0) continue;
      if (-dx * pen < 0 ? -dx * pen < pushX : -dx * pen > pushX) pushX = -dx * pen;
      if (-dz * pen < 0 ? -dz * pen < pushZ : -dz * pen > pushZ) pushZ = -dz * pen;
    }
    if (pushX || pushZ) {
      const px = p.x + pushX, pz = p.z + pushZ;
      if (w.groundAt(px, pz) - p.y <= PHYS.stepHeight) {
        p.x = px; p.z = pz;
        const l = Math.hypot(pushX, pushZ), nx = pushX / l, nz = pushZ / l;
        const vn = v.x * nx + v.z * nz;
        if (vn < 0) { v.x -= nx * vn; v.z -= nz * vn; }
      }
    }
  }

  /**
   * Rails are solid at body height: you bonk off and slide along them unless you jump on.
   * Hitting one at a shallow angle with speed auto-hops you onto it (grind assist).
   */
  private collideRails(ctx: GameCtx) {
    const p = this.pos, v = this.vel;
    const R = PHYS.skaterRadius * 0.85;
    for (const r of ctx.world.rails) {
      if (r.kind === 'coping') continue;
      const ax = r.a.x, az = r.a.z, bx = r.b.x - ax, bz = r.b.z - az;
      const l2 = bx * bx + bz * bz;
      if (l2 < 1e-6) continue;
      const t = clamp(((p.x - ax) * bx + (p.z - az) * bz) / l2, 0, 1);
      const cx = ax + bx * t, cz = az + bz * t;
      let nx = p.x - cx, nz = p.z - cz;
      const d = Math.hypot(nx, nz);
      if (d >= R) continue;
      const ry = r.a.y + (r.b.y - r.a.y) * t;
      const above = ry - p.y; // rail height relative to the feet
      if (above < 0.1 || above > 1.7) continue; // over it (grind/landing) or under a high rail
      if (d > 1e-4) { nx /= d; nz /= d; } else { nx = -bz; nz = bx; const ln = Math.hypot(nx, nz); nx /= ln; nz /= ln; }
      const vn = v.x * nx + v.z * nz;
      const hs = hLen(v);
      // grind assist: glancing contact with a low rail at speed
      const along = Math.abs(v.x * r.dir.x + v.z * r.dir.z);
      if (this.grounded && above < 1.05 && hs > 6 && along > hs * 0.82 && t > 0.03 && t < 0.97 && this.railCd <= 0 && !this.shooting) {
        this.grounded = false;
        this.startGrind(r, t * r.len, ctx);
        p.y = ry;
        return;
      }
      p.x = cx + nx * R; p.z = cz + nz * R;
      if (vn < 0) {
        v.x -= nx * vn * 1.25; v.z -= nz * vn * 1.25; // slide along, with a little kick back
        this.bonk(ctx, -vn * 1.2);
      }
    }
  }

  private bonk(ctx: GameCtx, impact: number) {
    if (impact > 6 && this.wallBonk <= 0) {
      this.wallBonk = 0.3;
      ctx.sfx('bonk', this.pos, Math.min(1, impact / 15));
    }
  }

  private leaveGround(ctx: GameCtx, fromEdge: boolean) {
    if (!this.grounded) return;
    this.grounded = false;
    if (this.state !== 'stun') this.state = 'air';
    this.airTricks = [];
    this.vertAir = false;
    this.grab = this.style.grab;
    this.airTrickIds = []; this.airTrickPts = 0; this.posing = false;
    // vert launch off a quarter pipe lip: send the skater straight up
    if (fromEdge && this.normal.y < 0.55 && this.vel.y > 2) {
      tmp.copy(this.pos).addScaledVector(this.normal, -0.3);
      const surf = ctx.world.surfaceAt(tmp.x, tmp.z) ?? ctx.world.surfaceAt(this.pos.x - this.normal.x * 0.6, this.pos.z - this.normal.z * 0.6);
      if (surf instanceof QuarterPipe) {
        const speed = this.vel.length();
        const ux = surf.axis === 'x' ? surf.dir : 0, uz = surf.axis === 'z' ? surf.dir : 0;
        const along = this.vel.x * ux + this.vel.z * uz;
        this.vel.x -= ux * (along + 0.9);
        this.vel.z -= uz * (along + 0.9);
        const hs = hLen(this.vel);
        this.vel.y = Math.sqrt(Math.max(4, speed * speed - hs * hs));
        this.vertAir = true;
        this.grab = Math.random() < 0.6 ? this.style.grab : (['indy', 'mute', 'japan', 'stalefish'] as AirPose[])[Math.floor(Math.random() * 4)];
        this.spinTarget += Math.PI; // automatic 180 to face back into the bowl
        this.airTricks.push('VERT AIR');
      }
    }
  }

  private land(ctx: GameCtx, impact: number) {
    this.grounded = true;
    const unspun = this.rotLeft;
    const air = this.airTime;
    const trickPts = this.airTrickPts;
    this.clearRot();
    if (this.state === 'stun') { /* stay stunned */ } else this.state = 'skate';
    if (this.vertAir) this.facing = wrapAngle(this.facing + Math.PI);
    if (unspun > 1.0 && this.stun <= 0) {
      // bailed mid-spin
      this.bail(ctx);
    } else if (this.stun <= 0) {
      if (air > 0.55 || this.airTricks.length) this.addTrick(ctx, this.airTricks.length ? this.airTricks.join(' + ') : air > 1.2 ? 'BIG AIR' : 'AIR', Math.round(air * STYLE.airPerSec + this.airTricks.length * 60 + trickPts));
    }
    // credited (or lost to a bail): not in the air any more, so the style bank must not count them again
    this.airTricks = []; this.airTrickPts = 0;
    this.bank = Math.max(0, this.bank);
    this.vertAir = false;
    this.model.animator.trigger('land', Math.max(impact, air * 6));
    if (impact > 3) ctx.sfx('land', this.pos, Math.min(1, impact / 12));
    this.lastLand = ctx.time;
    if (this.shooting && !this.hasBall(ctx)) this.shootT = -1;
  }

  bail(ctx: GameCtx) {
    this.state = 'stun';
    this.stun = 0.9;
    this.vel.multiplyScalar(0.35);
    this.shootT = -1;
    this.combo = { names: [], points: 0, timer: 0, active: false };
    if (this.hasBall(ctx)) ctx.fumble(this);
    this.model.animator.trigger('bail');
    ctx.styleEvent(this, 'BAIL!', 0);
    ctx.sfx('bail', this.pos);
  }

  knock(ctx: GameCtx, dir: THREE.Vector3, power: number) {
    this.state = 'stun';
    this.stun = 0.6 + power * 0.04;
    this.vel.addScaledVector(dir, power);
    this.shootT = -1;
    if (this.rail) { this.rail = null; this.grounded = false; this.state = 'stun'; }
  }

  /** Defensive leap with both hands up. Grounded: a vertical jump; airborne: a mid-air swat. */
  private startBlock(ctx: GameCtx) {
    this.blockT = this.grounded ? 0.62 : 0.4;
    this.blockCd = 1.05;
    this.blockHit = false;
    this.model.animator.trigger('block');
    if (this.grounded || this.coyote > 0) {
      const j = PHYS.jumpSpeed * (0.92 + 0.12 * this.def.stats.defense);
      this.vel.y = Math.max(this.vel.y, 0) + j;
      // plant: a block jump goes up, not forward
      this.vel.x *= 0.55; this.vel.z *= 0.55;
      this.coyote = 0;
      this.leaveGround(ctx, false);
      ctx.sfx('jump', this.pos);
    }
  }

  /** TRICK pressed in the air: pick a trick for the context and this skater, and start it. */
  private doTrick(ctx: GameCtx) {
    if (this.rotLeft > Math.PI * 1.2) return; // one queued rotation at a time
    const st = this.style;
    const airLeft = this.airLeft(ctx);
    const last = this.airTrickIds[this.airTrickIds.length - 1];
    let t = chooseTrick(st, {
      airLeft, vert: this.vertAir, boosting: this.boosting, offRail: ctx.time - this.leftRailAt < 0.7,
      hasBall: this.hasBall(ctx), already: this.airTrickIds,
    }, this.recentTricks);
    // pressing again during a spin keeps spinning (360 -> 540 -> 720 ...)
    if (last === 'spin' && this.rotLeft > 0.2 && airLeft > 0.4) t = trickById('spin');
    if (!t) return;
    const mir = st.mirror ? -1 : 1;
    const spinDir = this.spinTarget !== this.spin ? Math.sign(this.spinTarget - this.spin) : mir;
    this.spinTarget += spinDir * t.rot.spin * Math.PI * 2;
    this.flipTarget += t.rot.flip * Math.PI * 2;
    this.rollTarget += mir * t.rot.roll * Math.PI * 2;
    if (t.rot.flip || t.rot.roll || t.rot.spin > 1) {
      // pace the rotation to finish at ~80% of the air that's left
      this.rotRate = THREE.MathUtils.clamp(this.rotLeft / Math.max(0.3, airLeft * 0.8), 6, 18) * st.rotSpeed;
    } else this.rotRate = 15 * (this.perk === 'kitsune' ? 1.35 : 1) * st.rotSpeed;
    if (t.id !== 'spin' || !this.posing) this.grab = t.id === 'spin' ? this.grab : t.pose;
    this.posing = true;
    let name = t.name;
    if (t.id === 'spin') {
      const total = Math.round(Math.abs(this.spinTarget) / Math.PI) * 180 - (this.vertAir ? 180 : 0);
      const names = ['', '', '360', '540', '720', '900', '1080'];
      name = `${names[Math.min(6, Math.round(total / 180))] || total} SPIN`;
      this.airTricks = this.airTricks.filter((x) => !/SPIN$/.test(x));
    }
    this.airTricks.push(name);
    this.airTrickIds.push(t.id);
    this.airTrickPts += t.points * (this.perk === 'kitsune' ? 1.3 : 1);
    this.recentTricks.push(t.id);
    if (this.recentTricks.length > 4) this.recentTricks.shift();
    this.model.animator.trigger('trick');
    ctx.sfx('trick', this.pos);
  }

  private railAssist(dt: number, w: GameCtx['world'], ctx: GameCtx) {
    if (this.railCd > 0 && this.lastRail) { /* still allow other rails */ }
    for (const r of w.rails) {
      if (r === this.lastRail && this.railCd > 0) continue;
      const t = closestT(r.a, r.b, this.pos);
      r.pointAt(t, tmp);
      const hd = Math.hypot(this.pos.x - tmp.x, this.pos.z - tmp.z);
      const dy = this.pos.y - tmp.y;
      if (t <= 0.001 || t >= 0.999) continue;
      if (hd < PHYS.railCatchRadius && dy > -0.4 && dy < 0.75 && this.vel.y < 2.5) {
        this.startGrind(r, t * r.len, ctx);
        return;
      }
      if (hd < PHYS.railMagnet && dy > 0 && dy < 1.8 && this.vel.y < 1) {
        // gentle pull toward the rail line (horizontal)
        const k = 7 * dt;
        this.vel.x += (tmp.x - this.pos.x) * k * 2;
        this.vel.z += (tmp.z - this.pos.z) * k * 2;
      }
    }
  }

  private startGrind(r: Rail, s: number, ctx: GameCtx) {
    this.state = 'grind';
    this.rail = r;
    this.railS = s;
    const along = this.vel.dot(r.dir);
    this.railSign = along >= 0 ? 1 : -1;
    if (Math.abs(along) < 0.5) {
      tmp.set(Math.sin(this.facing), 0, Math.cos(this.facing));
      this.railSign = tmp.dot(r.dir) >= 0 ? 1 : -1;
    }
    this.railSpeed = Math.max(PHYS.grindMinSpeed, Math.abs(along) * 1.05, hLen(this.vel) * 0.85) * (this.perk === 'railrush' ? 1.15 : 1);
    this.grounded = false;
    this.grindTime = 0;
    this.grindSide = Math.random() < 0.5 ? 1 : -1;
    this.grindStyle = (['frontside', 'soul', 'royale'] as GrindStyle[])[Math.floor(Math.random() * 3)];
    this.model.animator.trigger('grindOn');
    // landing on a rail mid-spin is fine: clear the spin
    this.clearRot();
    this.creditAir(ctx);
    ctx.sfx('grindStart', this.pos);
  }

  private updateGrind(dt: number, ctx: GameCtx) {
    const r = this.rail!;
    const it = this.intent;
    const canControl = ctx.canAct();
    this.grindTime += dt;
    const slope = r.dir.y * this.railSign;
    this.railSpeed += -PHYS.grindAccelSlope * slope * dt - PHYS.grindFriction * (this.perk === 'railrush' ? 0.3 : 1) * dt;
    this.boosting = canControl && it.boost && this.boost > 0.02;
    if (this.boosting) this.railSpeed = Math.min(PHYS.boostSpeed + 2, this.railSpeed + 14 * dt);
    this.railSpeed = clamp(this.railSpeed, 2.5, 26);
    this.railS += this.railSpeed * this.railSign * dt;
    r.pointAt(clamp(this.railS / r.len, 0, 1), this.pos);
    this.vel.copy(r.dir).multiplyScalar(this.railSpeed * this.railSign);
    this.facing = Math.atan2(this.vel.x, this.vel.z);

    // style + sparks
    this.addContinuous(ctx, 'GRIND', STYLE.grindPerSec * dt * (r.kind === 'coping' ? 1.2 : 1));
    if (Math.random() < 0.6) {
      tmp2.copy(this.vel).multiplyScalar(-0.15).add(UP);
      ctx.sparks(this.pos, tmp2, 1);
    }

    let off = this.railS < 0 || this.railS > r.len;
    if (off && !(canControl && this.jumpBuffer > 0)) {
      // chained rails: carry straight on to a rail that starts where this one ends
      const endP = this.railS < 0 ? r.a : r.b;
      const next = ctx.world.railAt(endP, r);
      if (next) {
        const over = this.railS < 0 ? -this.railS : this.railS - r.len;
        this.rail = next.rail;
        this.railSign = next.atStart ? 1 : -1;
        this.railS = next.atStart ? over : next.rail.len - over;
        if (Math.random() < 0.08) this.addTrick(ctx, 'TRANSFER', 30);
        return;
      }
    }
    off = this.railS < 0 || this.railS > (this.rail?.len ?? 0);
    if ((canControl && this.jumpBuffer > 0) || off) {
      this.jumpBuffer = 0;
      this.rail = null;
      this.lastRail = r;
      this.leftRailAt = ctx.time;
      this.railCd = 0.45;
      this.state = 'air';
      this.grounded = false;
      this.airTricks = [];
      if (!off) {
        this.vel.y = Math.max(this.vel.y, 0) + PHYS.jumpSpeed * 0.95;
        this.vel.x += it.moveX * 4;
        this.vel.z += it.moveZ * 4;
        ctx.sfx('jump', this.pos);
      } else {
        this.vel.y = Math.max(this.vel.y, 0) + 3.2;
      }
      this.creditGrind(ctx, r);
      ctx.sfx('grindEnd', this.pos);
    }
  }

  // ---- shooting / dunking --------------------------------------------------


  // ---- wall ride -------------------------------------------------------------

  private tryWallRide(ctx: GameCtx) {
    for (const w of ctx.world.walls) {
      const along = w.along(this.pos), across = w.across(this.pos);
      if (along < w.a0 + 0.4 || along > w.a1 - 0.4) continue;
      if (this.pos.y < 0.35 || this.pos.y > w.h - 0.4) continue;
      const side = Math.sign(across - w.c) || 1;
      const gap = Math.abs(across - w.c) - w.t;
      const vAlong = w.axis === 'x' ? this.vel.x : this.vel.z;
      const vInto = (w.axis === 'x' ? this.vel.z : this.vel.x) * -side;
      if (gap < 0.95 && Math.abs(vAlong) > 4.5 && vInto > -2) {
        this.state = 'wall';
        this.wall = w;
        this.wallSide = side;
        this.wallTime = 0;
        if (w.axis === 'x') this.vel.z = 0; else this.vel.x = 0;
        this.vel.y = Math.max(this.vel.y, 1.2);
        this.clearRot();
        this.model.animator.trigger('grindOn');
        ctx.sfx('grindStart', this.pos);
        return;
      }
    }
  }

  private updateWall(dt: number, ctx: GameCtx) {
    const w = this.wall!;
    const it = this.intent;
    this.wallTime += dt;
    this.vel.y -= PHYS.gravity * 0.32 * dt; // slow slide down the board
    const k = w.axis === 'x' ? 'x' : 'z';
    this.vel[k] *= 1 - 0.15 * dt;
    if (this.intent.boost && this.boost > 0.02) { this.vel[k] += Math.sign(this.vel[k]) * 6 * dt; this.boosting = true; } else this.boosting = false;
    this.pos.x += this.vel.x * dt; this.pos.y += this.vel.y * dt; this.pos.z += this.vel.z * dt;
    const face = w.c + this.wallSide * (w.t + 0.38);
    if (w.axis === 'x') this.pos.z = face; else this.pos.x = face;
    this.facing = Math.atan2(this.vel.x, this.vel.z);
    this.addContinuous(ctx, 'WALL', STYLE.grindPerSec * 1.3 * dt);
    if (Math.random() < 0.5) { tmp2.set(0, 0.5, 0); ctx.sparks(this.pos, tmp2, 1); }
    const along = w.along(this.pos);
    const end = along < w.a0 + 0.2 || along > w.a1 - 0.2 || this.pos.y < 0.3 || this.pos.y > w.h + 0.5;
    const jump = ctx.canAct() && this.jumpBuffer > 0;
    if (end || jump || this.wallTime > 2.4) {
      this.jumpBuffer = 0;
      this.state = 'air';
      this.wall = null;
      this.wallCd = 0.6;
      if (jump) {
        // kick off the wall, steered by the stick
        const off = 6.5 + Math.max(0, (w.axis === 'x' ? it.moveZ : it.moveX) * this.wallSide) * 3;
        if (w.axis === 'x') this.vel.z = this.wallSide * off; else this.vel.x = this.wallSide * off;
        this.vel.y = PHYS.jumpSpeed * 0.95;
        this.model.animator.trigger('jump');
        ctx.sfx('jump', this.pos);
        this.addTrick(ctx, 'WALL KICK', 80 + Math.round(this.wallTime * 60));
      } else this.addTrick(ctx, 'WALL RIDE', Math.round(this.wallTime * 70));
    }
  }

  /** launch pad */
  launch(ctx: GameCtx, vy: number, minHoriz: number) {
    if (this.state === 'dunk' || this.state === 'hang' || this.state === 'grind' || this.state === 'wall') return false;
    const hs = hLen(this.vel);
    if (hs < minHoriz) {
      const fx = hs > 0.5 ? this.vel.x / hs : Math.sin(this.facing), fz = hs > 0.5 ? this.vel.z / hs : Math.cos(this.facing);
      this.vel.x = fx * minHoriz; this.vel.z = fz * minHoriz;
    }
    this.vel.y = vy;
    if (this.grounded) this.leaveGround(ctx, false);
    this.state = this.stun > 0 ? 'stun' : 'air';
    this.grounded = false;
    this.airTricks.push('LAUNCH');
    this.model.animator.trigger('jump');
    return true;
  }

  /** boost ring: instant burst of speed in the current heading */
  speedBurst(speed: number) {
    const hs = hLen(this.vel);
    const fx = hs > 0.5 ? this.vel.x / hs : Math.sin(this.facing), fz = hs > 0.5 ? this.vel.z / hs : Math.cos(this.facing);
    const sp = Math.max(hs, speed);
    this.vel.x = fx * sp; this.vel.z = fz * sp;
    this.boost = Math.min(1, this.boost + 0.2);
  }

  canDunk(ctx: GameCtx, oop = false): boolean {
    const hoop = ctx.attackHoop(this.team);
    const d = hDist(this.pos, hoop.rim);
    // must be on the court side of the board
    if ((this.pos.x - hoop.boardX) * hoop.toCourt < 0.2) return false;
    if (this.state === 'skate') return d < HOOP.dunkRangeGround * (0.9 + 0.2 * this.def.stats.tricks) && hLen(this.vel) > 4.5;
    if (this.state === 'air' || this.state === 'grind' || this.state === 'wall') return d < HOOP.dunkRangeAir + (oop ? 1.6 : 0) && this.pos.y > 0.4;
    return false;
  }

  /** tricks that end in something other than a landing (a rail, a dunk) are credited there */
  private creditAir(ctx: GameCtx) {
    if (this.airTricks.length) this.addTrick(ctx, this.airTricks.join(' + '), 60 * this.airTricks.length + this.airTrickPts);
    this.airTricks = []; this.airTrickIds = []; this.airTrickPts = 0;
  }
  private creditGrind(ctx: GameCtx, r: Rail) {
    const long = this.grindTime > 1.4 ? 'LONG ' : '';
    this.addTrick(ctx, r.kind === 'coping' ? `${long}COPING GRIND` : long ? 'LONG GRIND' : 'RAIL GRIND', Math.round(this.grindTime * 40));
  }

  startDunk(ctx: GameCtx, name?: string) {
    const hoop = ctx.attackHoop(this.team);
    // whatever led into the dunk counts: the flip, the rail or the wall
    if (this.state === 'grind' && this.rail) this.creditGrind(ctx, this.rail);
    else if (this.state === 'wall') this.addTrick(ctx, 'WALL RIDE', Math.round(this.wallTime * 70));
    this.creditAir(ctx);
    this.state = 'dunk';
    const fromRail = !!this.rail;
    this.wall = null;
    const wasAir = !this.grounded;
    this.rail = null;
    this.grounded = false;
    this.dunkFrom.copy(this.pos);
    this.dunkTo.copy(hoop.rim);
    this.dunkTo.x += hoop.toCourt * 0.45;
    this.dunkTo.y = hoop.rim.y - 1.95;
    // someone already on (or flying at) this rim: take the other side of it rather than overlap
    const busy = ctx.skaters.find((o) => o !== this && (o.state === 'dunk' || o.state === 'hang') && hDist(o.pos, hoop.rim) < 2.2);
    if (busy) this.dunkTo.z += (busy.pos.z <= hoop.rim.z ? 1 : -1) * 0.75;
    const d = this.dunkFrom.distanceTo(this.dunkTo);
    this.dunkDur = 0.42 + d * 0.05;
    this.dunkArc = 0.9 + Math.max(0, 2.5 - (this.dunkFrom.y - this.dunkTo.y) * 0.4);
    this.dunkT = 0;
    this.dunkContested = false;
    this.dunkStart = ctx.time;
    const spinny = this.spinTarget !== this.spin;
    this.dunkName = name ? name : fromRail ? 'RAIL JAM' : spinny ? '360 JAM' : wasAir ? (this.vertAir ? 'SKY SLAM' : 'TOMAHAWK') : Math.random() < 0.5 ? 'WINDMILL' : 'POWER DUNK';
    this.spin = 0; this.flip = this.flipTarget = 0; this.roll = this.rollTarget = 0; this.posing = false;
    this.spinTarget = this.dunkName === '360 JAM' || this.dunkName === 'WINDMILL' ? Math.PI * 2 : 0;
    ctx.sfx('dunkStart', this.pos);
  }

  private updateDunk(dt: number, ctx: GameCtx) {
    if (!this.hasBall(ctx)) {
      // stripped on the way up: no ball, no dunk
      this.state = 'air';
      this.vel.subVectors(this.dunkTo, this.dunkFrom).multiplyScalar(0.5 / this.dunkDur).setY(0);
      this.airTime = 0;
      this.clearRot();
      return;
    }
    this.dunkT += dt;
    const u = clamp(this.dunkT / this.dunkDur, 0, 1);
    const e = 1 - (1 - u) * (1 - u);
    this.pos.lerpVectors(this.dunkFrom, this.dunkTo, e);
    this.pos.y += Math.sin(Math.PI * u) * this.dunkArc;
    const hoop = ctx.attackHoop(this.team);
    this.facing = dampAngle(this.facing, Math.atan2(hoop.rim.x - this.pos.x, hoop.rim.z - this.pos.z), 14, dt);
    if (u > 0.5 && !this.dunkContested) {
      this.dunkContested = true;
      if (ctx.contestDunk(this)) return;
    }
    // a defender who times a block leap into the flight gets their own look at it
    if (u > 0.25 && u < 0.92 && ctx.contestDunk(this, true)) return;
    if (u >= 1) {
      ctx.dunkSlam(this);
      this.model.animator.trigger('dunkSlam');
      this.state = 'hang';
      this.hangT = 0;
      this.vel.set(0, 0, 0);
      this.clearRot();
    }
  }

  private updateHang(dt: number, ctx: GameCtx) {
    this.hangT += dt;
    if (this.hangT > 0.45) {
      this.model.animator.trigger('celebrate');
      this.state = 'air';
      const hoop = ctx.attackHoop(this.team);
      this.vel.set(hoop.toCourt * 2.5, -1, 0);
      this.airTime = 0;
      this.airTricks = [];
    }
  }

  private startShot(ctx: GameCtx) {
    this.shootT = 0;
    if (this.grounded) {
      this.vel.y = Math.max(0, this.vel.y) + PHYS.shotJumpSpeed;
      this.vel.x *= 0.6; this.vel.z *= 0.6;
      this.leaveGround(ctx, false);
    }
    ctx.sfx('shotStart', this.pos);
  }

  // ---- style ---------------------------------------------------------------

  addTrick(ctx: GameCtx, name: string, pts: number) {
    const c = this.combo;
    if (!c.active) { c.active = true; c.names = []; c.points = 0; }
    c.timer = 0;
    c.names.push(name);
    if (this.hasBall(ctx) && !BANK.skip.has(name)) this.bank += name.split(' + ').length;
    c.points += pts * this.def.stats.tricks * (this.perk === 'kitsune' ? 1.3 : 1);
    ctx.styleEvent(this, name, Math.round(pts));
  }

  private addContinuous(ctx: GameCtx, _name: string, pts: number) {
    const c = this.combo;
    if (!c.active) { c.active = true; c.names = []; c.points = 0; }
    c.timer = 0;
    c.points += pts * this.def.stats.tricks;
  }

  /** tricks in the style bank right now, counting the ones still in the air or on the rail */
  bankNow() { return Math.max(0, this.bank + this.airTricks.length + (this.state === 'grind' || this.state === 'wall' ? 1 : 0)); }

  bankCombo(ctx: GameCtx) {
    const c = this.combo;
    if (!c.active) return;
    const mult = 1 + Math.max(0, c.names.length - 1) * 0.5;
    const total = Math.round(c.points * mult);
    this.boost = Math.min(1, this.boost + total * STYLE.boostPerPoint);
    this.funk = Math.min(1, this.funk + total * STYLE.funkPerPoint);
    ctx.comboBanked(this, total, c.names.slice());
    c.active = false; c.names = []; c.points = 0; c.timer = 0;
  }

  // ---- visuals -------------------------------------------------------------
  /** smoothed vertical offset that keeps the wheels on the surface (see groundContact) */
  private contactY = 0;

  /**
   * Ground contact: the procedural pose doesn't know the floor, and with straight-ish legs or a
   * deep crouch the wheels end up below it (or into a ramp). After animating, measure the lowest
   * wheel against the surface under it and lift (or settle) the whole model so it touches.
   */
  private groundContact(dt: number, ctx: GameCtx) {
    const m = this.model, w = ctx.world;
    let target = 0;
    if (this.state === 'skate' && this.grounded) {
      m.root.updateMatrixWorld(true);
      let clear = Infinity;
      for (const f of [m.footL, m.footR]) {
        for (const z of [-0.105, 0.195]) {
          tmp.set(0, -0.248, z); f.localToWorld(tmp);
          const g = w.groundAt(tmp.x, tmp.z);
          if (g >= 30) continue;
          clear = Math.min(clear, tmp.y - g);
        }
      }
      if (clear < Infinity) target = THREE.MathUtils.clamp(-clear, -0.06, 0.32);
    }
    // quick to lift out of the floor, a little softer settling back down
    const k = target > this.contactY ? 30 : 12;
    this.contactY += (target - this.contactY) * Math.min(1, dt > 0 ? dt * k : 1);
    m.root.position.y += this.contactY;
  }


  /** One-shot sounds for things the player does that have no event of their own. */
  private actionSounds(dt: number, ctx: GameCtx) {
    const hs = hLen(this.vel), ground = this.state === 'skate' && this.grounded;
    // AI skaters toggle boost and brakes constantly: only you and skaters near you are heard, each
    // sound at most every so often, and only once the action has been held for a moment
    const me = ctx.skaters.find((k) => k.isHuman);
    const near = this.isHuman || (!!me && Math.hypot(me.pos.x - this.pos.x, me.pos.z - this.pos.z) < 9);
    this.sndSkidCd -= dt; this.sndBoostCd -= dt; this.sndGuardCd -= dt;
    this.sndBoostT = this.boosting ? this.sndBoostT + dt : 0;
    this.sndBrakeT = this.braking ? this.sndBrakeT + dt : 0;
    if (near && this.sndBoostT > 0.12 && !this.sndBoost && this.sndBoostCd <= 0) { ctx.sfx('boost', this.pos); this.sndBoost = true; this.sndBoostCd = 1.5; }
    if (!this.boosting) this.sndBoost = false;
    if (near && this.sndBrakeT > 0.1 && !this.sndBrake && ground && hs > 6 && this.sndSkidCd <= 0) { ctx.sfx('skid', this.pos, Math.min(1, hs / 12)); this.sndBrake = true; this.sndSkidCd = 1.2; }
    if (!this.braking) this.sndBrake = false;
    const guard = !!this.guard && this.state === 'skate';
    if (near && guard && !this.sndGuard && this.sndGuardCd <= 0) { ctx.sfx('stance', this.pos); this.sndGuardCd = 2; }
    this.sndGuard = guard;
    const st = this.model.animator.strokes;
    if (st !== this.sndStrokes && ground && !this.boosting && this.isHuman) ctx.sfx('stroke', this.pos, Math.min(1, 0.5 + hs / 20));
    this.sndStrokes = st;
  }

  syncVisual(dt: number, ctx: GameCtx) {
    this.actionSounds(dt, ctx);
    const m = this.model;
    m.root.position.copy(this.pos);
    // spin toward target
    const left = this.rotLeft;
    if (left > 0) {
      // all axes advance together so combined tricks (corks, mistys) finish at once
      // rotation is paced in simulation time, like the flight it has to fit inside
      const k = Math.min(1, (this.rotRate * dt * (ctx.timeScale ?? 1)) / left);
      this.spin += (this.spinTarget - this.spin) * k;
      this.flip += (this.flipTarget - this.flip) * k;
      this.roll += (this.rollTarget - this.roll) * k;
    }
    m.root.rotation.y = this.facing;
    // tilt with surface normal on ramps
    const n = this.state === 'skate' ? this.normal : UP;
    const tiltX = Math.atan2(n.z * Math.cos(this.facing) + n.x * Math.sin(this.facing), n.y);
    const tiltZ = Math.atan2(n.x * Math.cos(this.facing) - n.z * Math.sin(this.facing), n.y);
    m.root.rotation.order = 'YXZ';
    m.root.rotation.x = damp(m.root.rotation.x, tiltX, 14, dt);
    m.root.rotation.z = damp(m.root.rotation.z, -tiltZ, 14, dt);

    const a = this.anim;
    const hs = hLen(this.vel);
    const yawRate = wrapAngle(this.facing - this.prevYaw) / Math.max(dt, 1e-4);
    this.prevYaw = this.facing;
    a.state = this.state === 'stun' ? 'stun' : this.state;
    a.speed = hs;
    a.push = this.pushing;
    a.boost = this.boosting;
    a.brake = this.braking;
    a.lean = clamp(yawRate * hs * 0.035, -1, 1);
    a.velY = this.vel.y;
    a.grounded = this.grounded;
    a.shootCharge = this.shooting ? clamp(this.shootT / SHOT_METER, 0, 1.2) : -1;
    a.hasBall = this.hasBall(ctx);
    a.spinning = this.rotLeft > 0.3;
    a.vert = this.vertAir;
    a.guard = !!this.guard && this.state === 'skate';
    a.grab = this.grab;
    a.grindStyle = this.grindStyle;
    a.grindSide = this.grindSide;
    if (this.state === 'wall' && this.wall) {
      // which side of the skater the board is on decides the roll direction
      const wx = this.wall.axis === 'x' ? 0 : -this.wallSide, wz = this.wall.axis === 'x' ? -this.wallSide : 0;
      a.grindSide = wx * Math.cos(this.facing) - wz * Math.sin(this.facing) > 0 ? 1 : -1;
    }
    a.dunkName = this.dunkName;
    a.dunkU = this.state === 'dunk' ? clamp(this.dunkT / this.dunkDur, 0, 1) : 1;
    a.hangT = this.hangT;
    a.spin = this.spin;
    a.flip = this.flip;
    a.roll = this.roll;
    a.posing = this.posing && !this.grounded;
    // look at the ball, or the rim when we have it
    const look = a.hasBall ? ctx.attackHoop(this.team).rim : ctx.ball.pos;
    a.lookYaw = wrapAngle(Math.atan2(look.x - this.pos.x, look.z - this.pos.z) - this.facing);
    if (Math.abs(a.lookYaw) > 1.9) a.lookYaw = 0;
    m.update(dt, a);
    this.groundContact(dt, ctx);

    // blob shadow
    const g = ctx.world.groundAt(this.pos.x, this.pos.z);
    this.shadow.position.set(this.pos.x, g + 0.03, this.pos.z);
    const hgt = Math.max(0, this.pos.y - g);
    const sc = clamp(1 - hgt * 0.12, 0.35, 1);
    this.shadow.scale.setScalar(sc);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.6 * sc;
    // keep shadows flat on ramps
    const gn = ctx.world.normalAt(this.pos.x, this.pos.z, tmp);
    this.shadow.quaternion.setFromUnitVectors(UP, gn);
  }
}
