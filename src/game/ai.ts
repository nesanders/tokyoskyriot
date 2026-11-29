import * as THREE from 'three';
import { HOOP, PHYS } from '../config';
import { clamp, hDist, rand } from '../core/math';
import { Kicker } from '../world/collision';
import type { Skater } from './skater';
import { SHOT_SWEET } from './skater';
import type { Game } from './game';

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

type Plan = 'none' | 'drive' | 'kicker' | 'pullup';

/**
 * NPC brain. Thinks a few times a second, steers every frame. It writes into the
 * skater's intent exactly like the human controller does, so the NPCs obey the same
 * physics and rules as the player.
 */
export class AIBrain {
  private think = rand(0, 0.2);
  readonly target = new THREE.Vector3();
  private arrive = 1;
  private boost = false;
  private spotSeed = Math.random();
  private plan: Plan = 'none';
  private planT = 0;
  private cutT = rand(2, 5);
  private kicker: Kicker | null = null;
  private pressShoot = false;
  private pressPass: Skater | null = null;
  private pressSteal = false;
  private pressJump = false;
  private trickT = 0;
  hesitation = 0;

  constructor(public s: Skater, public skill = 0.7) {}

  update(dt: number, g: Game) {
    const s = this.s;
    const it = s.intent;
    it.jumpPressed = it.shootPressed = it.shootReleased = it.passPressed = it.stealPressed = it.trickPressed = false;
    it.passTarget = null;
    this.think -= dt;
    this.planT += dt;
    this.cutT -= dt;
    if (this.think <= 0) {
      this.think = 0.12 + (1 - this.skill) * 0.15 + rand(0, 0.05);
      this.decide(g);
    }
    // fire queued button presses
    if (this.pressShoot) { it.shootPressed = true; it.shoot = true; this.pressShoot = false; }
    if (this.pressPass) { it.passPressed = true; it.passTarget = this.pressPass; this.pressPass = null; }
    if (this.pressSteal) { it.stealPressed = true; this.pressSteal = false; }
    if (this.pressJump) { it.jumpPressed = true; it.jump = true; this.pressJump = false; } else it.jump = false;
    if (!s.shooting) it.shoot = false;

    // air tricks when there's time in the air
    if (s.state === 'air' && !s.shooting && !s.hasBall(g) && s.pos.y - g.world.groundAt(s.pos.x, s.pos.z) > 2.2 && s.vel.y > 0) {
      this.trickT -= dt;
      if (this.trickT <= 0 && Math.random() < 0.5 * this.skill) { it.trickPressed = true; this.trickT = 1; }
    }
    // in-air dunk from kickers/rails
    if (s.hasBall(g) && (s.state === 'air' || s.state === 'grind') && s.canDunk(g) && Math.random() < 0.25) it.shootPressed = true;

    this.steer(dt, g);
  }

  private steer(dt: number, g: Game) {
    const s = this.s;
    const it = s.intent;
    const dx = this.target.x - s.pos.x, dz = this.target.z - s.pos.z;
    const d = Math.hypot(dx, dz);
    let mag = clamp(d / this.arrive, 0, 1);
    if (d < 0.35) mag = 0;
    let mx = d > 1e-3 ? (dx / d) * mag : 0, mz = d > 1e-3 ? (dz / d) * mag : 0;
    // avoid walls/obstacles ahead: probe the height field
    if (mag > 0.1 && s.grounded) {
      const probe = 2.2;
      const ax = s.pos.x + mx * probe, az = s.pos.z + mz * probe;
      const h = g.world.groundAt(ax, az) - s.pos.y;
      if (h > PHYS.stepHeight && this.plan !== 'kicker') {
        // rotate the desired direction until clear
        for (const ang of [0.7, -0.7, 1.4, -1.4, 2.2, -2.2]) {
          const c = Math.cos(ang), sn = Math.sin(ang);
          const rx = mx * c - mz * sn, rz = mx * sn + mz * c;
          if (g.world.groundAt(s.pos.x + rx * probe, s.pos.z + rz * probe) - s.pos.y < PHYS.stepHeight) { mx = rx; mz = rz; break; }
        }
      }
    }
    if (this.hesitation > 0) { this.hesitation -= dt; mx *= 0.2; mz *= 0.2; }
    it.moveX = mx; it.moveZ = mz;
    it.boost = this.boost && d > 4;
  }

  private decide(g: Game) {
    const s = this.s;
    const ball = g.ball;
    this.boost = false;
    this.arrive = 1.5;
    if (s.state === 'stun') return;
    if (ball.owner === s) return this.carrier(g);
    if (ball.owner && ball.owner.team === s.team) return this.offBall(g);
    if (ball.owner) return this.defend(g);
    return this.loose(g);
  }

  // ---- with the ball ------------------------------------------------------
  private carrier(g: Game) {
    const s = this.s;
    const hoop = g.attackHoop(s.team);
    const d = hDist(s.pos, hoop.rim);
    const defenders = g.skaters.filter((o) => o.team !== s.team);
    const nearest = defenders.reduce((m, o) => Math.min(m, hDist(o.pos, s.pos)), 99);
    // nearest defender between me and the hoop?
    const inFront = defenders.some((o) => {
      const od = hDist(o.pos, s.pos);
      if (od > 3) return false;
      tmp.subVectors(hoop.rim, s.pos).setY(0).normalize();
      tmp2.subVectors(o.pos, s.pos).setY(0).normalize();
      return tmp.dot(tmp2) > 0.5;
    });
    const sk = s.def.stats;
    if (s.shooting || s.state === 'dunk') return;

    // human teammate asked for the ball
    const caller = g.callRequest;
    if (caller && caller.team === s.team && caller !== s && g.time - g.callTime < 1.2 && Math.random() < 0.85) {
      this.pressPass = caller; g.callRequest = null; return;
    }

    // shot clock panic
    if (g.shotClock < 3.2 && s.grounded) { this.shoot(d, nearest); return; }

    // dunk if the lane is open (bruisers go through people)
    const rimGuarded = defenders.some((o) => hDist(o.pos, hoop.rim) < 2.6 && o.state !== 'stun');
    if (s.canDunk(g) && ((!inFront && !rimGuarded) || (s.def.role === 'bruiser' && Math.random() < 0.4) || Math.random() < 0.12)) { this.pressShoot = true; return; }

    // open shot?
    const range = s.def.role === 'sniper' ? 9.8 : s.def.role === 'flash' ? 8 : 5.5;
    const openNeed = s.def.role === 'sniper' ? 1.9 : 2.3;
    if (d < range && d > 2.5 && nearest > openNeed && s.grounded && this.planT > 0.4 && Math.random() < 0.6 * sk.shooting) { this.shoot(d, nearest); return; }
    // contested pull-up when the lane is clogged near the rim
    if ((inFront || rimGuarded) && d < 6.5 && d > 2.2 && s.grounded && Math.random() < 0.2) { this.shoot(d, nearest); return; }

    // pass if pressured and someone is open
    if ((nearest < 1.9 || (inFront && d > 6)) && Math.random() < 0.45) {
      const mates = g.skaters.filter((o) => o.team === s.team && o !== s && o.state !== 'stun');
      let best: Skater | null = null, bestScore = -1;
      for (const m of mates) {
        const open = defenders.reduce((mm, o) => Math.min(mm, hDist(o.pos, m.pos)), 99);
        const md = hDist(m.pos, hoop.rim);
        const score = open * 1.2 - md * 0.25 + (m.isHuman ? 1.2 : 0);
        if (open > 2.2 && score > bestScore) { best = m; bestScore = score; }
      }
      if (best) { this.pressPass = best; return; }
    }

    // pick a plan
    if (this.plan === 'none' || this.planT > 4) {
      this.planT = 0;
      this.plan = 'drive';
      const kick = g.world.surfaces.find((x): x is Kicker => x instanceof Kicker && Math.sign(x.dir) === Math.sign(hoop.rim.x));
      if (kick && d > 9 && (s.def.role === 'flash' || Math.random() < 0.3)) { this.plan = 'kicker'; this.kicker = kick; }
    }

    if (this.plan === 'kicker' && this.kicker) {
      const k = this.kicker;
      const mid = (k.a0 + k.a1) / 2;
      const entry = new THREE.Vector3(k.start - k.dir * 3.5, 0, mid);
      const toEntry = hDist(s.pos, entry);
      const pastEntry = (s.pos.x - entry.x) * k.dir > 0 && Math.abs(s.pos.z - mid) < 1.2;
      if (pastEntry) {
        this.target.set(k.start + k.dir * 8, 0, mid);
        this.boost = true;
        this.arrive = 0.5;
        if ((s.pos.x - (k.start + k.dir * k.len)) * k.dir > 0 || (s.pos.x - k.start) * k.dir > k.len * 0.9) this.plan = 'drive';
      } else if (toEntry < 1.6) {
        this.target.set(k.start + k.dir * 3, 0, mid);
        this.boost = true;
      } else {
        this.target.copy(entry);
        this.boost = toEntry > 6;
      }
      if (!s.grounded && s.canDunk(g)) this.pressShoot = true;
      return;
    }

    // drive toward the hoop, weaving away from defenders
    this.target.copy(hoop.rim).setY(0);
    this.target.x += hoop.toCourt * 1.2;
    let ax = 0, az = 0;
    for (const o of defenders) {
      const od = hDist(o.pos, s.pos);
      if (od < 3.5) { ax += (s.pos.x - o.pos.x) / (od * od + 0.1); az += (s.pos.z - o.pos.z) / (od * od + 0.1); }
    }
    this.target.x += ax * 6; this.target.z += az * 6 + Math.sin(g.time * 0.8 + this.spotSeed * 6) * 2.5;
    this.boost = d > 10 && nearest > 2.5 && s.boost > 0.3;
    this.arrive = 0.5;
  }

  private shoot(d: number, nearest: number) {
    const s = this.s;
    this.pressShoot = true;
    // release timing: skill + composure under pressure
    const noise = (1 - this.skill * s.def.stats.shooting * 0.85) * 0.32 + (nearest < 2 ? 0.08 : 0) + d * 0.004;
    s.aiReleaseAt = SHOT_SWEET + rand(-noise, noise);
    this.plan = 'none';
  }

  // ---- teammate has the ball -----------------------------------------------
  private offBall(g: Game) {
    const s = this.s;
    const hoop = g.attackHoop(s.team);
    const t = hoop.toCourt;
    const carrier = g.ball.owner!;
    const spots: [number, number][] = s.def.role === 'sniper'
      ? [[7.2, 5.2], [7.6, -4.8], [2.2, 7.1], [2.2, -7.1], [8.4, 0]]
      : s.def.role === 'bruiser' ? [[2.2, 2.4], [2.6, -2.4], [4.5, 0], [5, 4]] : [[5.5, 6], [5.5, -6], [3, 3.5], [9, 3]];
    let idx = Math.floor(this.spotSeed * spots.length + Math.floor(g.time / 6)) % spots.length;
    // avoid sharing a spot with the carrier
    for (let k = 0; k < spots.length; k++) {
      const [sx, sz] = spots[idx];
      tmp.set(hoop.rim.x + t * sx, 0, sz);
      if (hDist(tmp, carrier.pos) > 4) break;
      idx = (idx + 1) % spots.length;
    }
    const [sx, sz] = spots[idx];
    this.target.set(hoop.rim.x + t * sx, 0, sz);
    // occasional basket cut
    if (this.cutT < 0) {
      this.target.set(hoop.rim.x + t * 2.2, 0, Math.sign(sz || 1) * 1.2);
      if (this.cutT < -1.6) this.cutT = rand(3, 7);
    }
    // if the carrier is far behind (transition), run the floor
    const carrierProgress = (carrier.pos.x - hoop.rim.x) * t;
    if (carrierProgress > 22) this.boost = true;
    this.arrive = 2;
    // incoming pass: go meet the ball
    if (g.ball.pass && g.ball.pass.to === s) this.target.copy(g.ball.pos).setY(0);
  }

  // ---- defence --------------------------------------------------------------
  private defend(g: Game) {
    const s = this.s;
    const hoop = g.defendHoop(s.team);
    const mark = g.markOf(s);
    const carrier = g.ball.owner!;
    if (!mark) { this.target.copy(hoop.rim).setY(0); this.target.x += hoop.toCourt * 3; return; }
    const markHas = mark === carrier;
    const carrierNearRim = hDist(carrier.pos, hoop.rim) < 7;
    const sag = markHas ? 1.1 : carrierNearRim ? 4.5 : 2.6 + (hDist(mark.pos, hoop.rim) > 10 ? 2 : 0);
    tmp.subVectors(hoop.rim, mark.pos).setY(0);
    const dl = tmp.length();
    tmp.normalize();
    this.target.copy(mark.pos).addScaledVector(tmp, Math.min(sag, dl * 0.6)).setY(0);
    // lead the mark a little
    this.target.addScaledVector(mark.vel, 0.25).setY(0);
    this.arrive = 0.8;
    const dm = hDist(s.pos, mark.pos);
    if (markHas) {
      this.boost = dm > 5;
      if (dm < 1.8 && Math.random() < 0.28 * s.def.stats.defense * (0.6 + this.skill * 0.5)) this.pressSteal = true;
      // body check: bruisers love it
      if (s.def.role === 'bruiser' && dm < 3.5 && s.boost > 0.3 && Math.random() < 0.15) { this.target.copy(mark.pos); this.boost = true; this.arrive = 0.2; }
      // contest shots
      if (mark.shooting && dm < 2.8 && s.grounded && Math.random() < 0.6 * this.skill) {
        this.pressJump = true;
        this.target.copy(mark.pos);
      }
    }
    // jump passing lanes
    const p = g.ball.pass;
    if (p && hDist(g.ball.pos, s.pos) < 3 && Math.random() < 0.5 * this.skill) this.target.copy(g.ball.pos).setY(0);
    // contest dunks: jump into the dunker's path
    const dc = hDist(s.pos, carrier.pos);
    if (carrier.state === 'dunk' && dc < 3.2) {
      this.target.copy(carrier.pos).setY(0);
      if (s.grounded) this.pressJump = true;
    }
    // help defence: the closest non-marking defender steps in front of a driving carrier
    if (!markHas && carrierNearRim && dc < 4 && Math.random() < 0.5) {
      tmp.subVectors(hoop.rim, carrier.pos).setY(0).normalize();
      this.target.copy(carrier.pos).addScaledVector(tmp, 1.4).setY(0);
      this.boost = true;
    }
  }

  // ---- loose ball -----------------------------------------------------------
  private loose(g: Game) {
    const s = this.s;
    const b = g.ball;
    // predict where the ball will be reachable
    const p = g.predictBall(1.1);
    const mine = g.skaters.filter((o) => o.team === s.team).sort((a, c) => hDist(a.pos, p) - hDist(c.pos, p));
    const rank = mine.indexOf(s);
    if (rank <= (g.skaters.length > 4 ? 1 : 0)) {
      this.target.copy(p).setY(0);
      this.arrive = 0.3;
      this.boost = hDist(s.pos, p) > 5;
      // rebound jump
      const hd = hDist(s.pos, b.pos);
      const above = b.pos.y - s.pos.y;
      if (hd < 1.8 && above > 2.2 && above < 4.5 && s.grounded && b.vel.y < 2) this.pressJump = true;
    } else {
      // get back on defence-ish
      const hoop = g.defendHoop(s.team);
      this.target.set(hoop.rim.x + hoop.toCourt * 6, 0, (rank === 2 ? 1 : -1) * 4);
      this.arrive = 2;
    }
  }
}

export { HOOP };
