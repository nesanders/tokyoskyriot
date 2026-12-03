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
  private oopPhase = 0; // 0 none, 1 line up behind a launch pad, 2 charge over it
  private oopT = 0;
  private oopPad = new THREE.Vector3();
  private sideQuestT = rand(4, 9);
  private padPlan = false;
  private kicker: Kicker | null = null;
  private pressShoot = false;
  private pressPass: Skater | null = null;
  private pressSteal = false;
  private blockJitter = 0;
  private pressBlock = false;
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
    // the player is flying at the rim: don't wait for the next think tick to throw the lob
    if (s.hasBall(g) && !s.shooting && s.state !== 'dunk' && !this.pressPass) {
      const f = this.oopFlyer(g);
      if (f?.isHuman) this.pressPass = f;
    }
    // fire queued button presses
    if (this.pressShoot) { if (s.hasBall(g)) { it.shootPressed = true; it.shoot = true; } this.pressShoot = false; }
    // a block leap is the shoot button without the ball: never let a queued block turn into a shot
    if (this.pressBlock) { if (!s.hasBall(g)) it.shootPressed = true; this.pressBlock = false; }
    if (this.pressPass) { it.passPressed = true; it.passTarget = this.pressPass; this.pressPass = null; }
    if (this.pressSteal) { it.stealPressed = true; this.pressSteal = false; }
    if (this.pressJump) { it.jumpPressed = true; it.jump = true; this.pressJump = false; } else it.jump = false;
    if (!s.shooting) it.shoot = false;

    // air tricks when there's time in the air
    if (s.state === 'air' && !s.shooting && !s.hasBall(g) && s.pos.y - g.world.groundAt(s.pos.x, s.pos.z) > 2.2 && s.vel.y > 0) {
      this.trickT -= dt;
      if (this.trickT <= 0 && Math.random() < 0.5 * this.skill) { it.trickPressed = true; this.trickT = 1; }
    }
    // don't get stuck riding rails (the centre ring loops forever): hop off when it leads away
    if (s.state === 'grind' && s.rail && s.grindTime > 0.5) {
      const dx = this.target.x - s.pos.x, dz = this.target.z - s.pos.z;
      const dl = Math.hypot(dx, dz) || 1;
      const along = (s.vel.x * dx + s.vel.z * dz) / dl / Math.max(1, Math.hypot(s.vel.x, s.vel.z));
      if (along < 0.35 || s.grindTime > 1.8) { it.jumpPressed = true; it.jump = true; }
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
    // rails are solid: hop low ones when moving fast (often landing a grind), otherwise steer round
    if (mag > 0.1 && s.grounded && s.state === 'skate') {
      const probe = 2.6;
      const hit = railAhead(g, s.pos, mx, mz, probe);
      if (hit) {
        const hs = Math.hypot(s.vel.x, s.vel.z);
        // flash players hop rails for style now and then; everyone else takes a small detour
        const styleHop = s.def.role === 'flash' && (this.spotSeed + Math.floor(g.time / 5) * 0.29) % 1 < 0.35;
        let detoured = false;
        if (!(styleHop && hit.low && hs > 4.5)) {
          for (const ang of [0.5, -0.5, 1.0, -1.0, 1.6, -1.6]) {
            const c = Math.cos(ang), sn = Math.sin(ang);
            const rx = mx * c - mz * sn, rz = mx * sn + mz * c;
            if (!railAhead(g, s.pos, rx, rz, probe)) { mx = rx; mz = rz; detoured = true; break; }
          }
        }
        if (!detoured && hit.low && hs > 4.5 && hit.dist < 1.7) { it.jumpPressed = true; it.jump = true; }
      }
    }
    // stay off the launch pads unless we mean it
    if (this.oopPhase !== 2 && !this.padPlan) {
      for (const pd of g.arena.inter.pads) {
        const dx2 = s.pos.x - pd.pos.x, dz2 = s.pos.z - pd.pos.z;
        const dd = Math.hypot(dx2, dz2);
        if (dd < 2.6 && dd > 0.01 && hDist(this.target, pd.pos) > 1.5) { const k = (2.6 - dd) / 2.6 * 1.4; mx += (dx2 / dd) * k; mz += (dz2 / dd) * k; }
      }
    }
    // keep clear of patrol drones
    for (const d of g.arena.inter.drones) {
      const dx2 = s.pos.x - d.pos.x, dz2 = s.pos.z - d.pos.z;
      const dd = Math.hypot(dx2, dz2);
      if (dd < 4.2 && dd > 0.01) { const k = (4.2 - dd) / 4.2 * 2.0; mx += (dx2 / dd) * k; mz += (dz2 / dd) * k; }
    }
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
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

  /** A teammate in the air heading for the rim, worth an alley-oop lob. The player gets a much
   *  bigger window: any real air toward the rim earns the lob. */
  oopFlyer(g: Game): Skater | null {
    const s = this.s, hoop = g.attackHoop(s.team);
    return g.skaters.find((m) => {
      if (m.team !== s.team || m === s || (m.state !== 'air' && m.state !== 'wall')) return false;
      const ground = g.world.groundAt(m.pos.x, m.pos.z);
      if (m.pos.y - ground < (m.isHuman ? 0.45 : 0.8)) return false;
      // where they'll be when the lob arrives: must be in front of the board and close to the rim
      tmp.copy(m.pos).addScaledVector(m.vel, 0.45);
      return (tmp.x - hoop.boardX) * hoop.toCourt > 0.4 && hDist(tmp, hoop.rim) < (m.isHuman ? 8.5 : 6.5);
    }) ?? null;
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

    // a teammate is flying at the rim: throw the lob
    const flyer = this.oopFlyer(g);
    if (flyer && Math.random() < (flyer.isHuman ? 1 : 0.75)) { this.pressPass = flyer; return; }
    // grab a nearby power-up if nobody is on us
    const pw = g.arena.inter.powers.find((p) => p.type && hDist(p.pos, s.pos) < 4.5);
    if (pw && nearest > 2.5) { this.target.copy(pw.pos); this.arrive = 0.2; this.boost = false; return; }

    // human teammate asked for the ball
    const caller = g.callRequest;
    if (caller && caller.team === s.team && caller !== s && g.time - g.callTime < 1.2 && Math.random() < 0.85) {
      this.pressPass = caller; g.callRequest = null; return;
    }

    // shot clock panic
    if (g.shotClock < 3.2 && s.grounded) { this.shoot(d, nearest); return; }

    // dunk if the lane is open (bruisers go through people)
    const rimGuarded = defenders.some((o) => hDist(o.pos, hoop.rim) < 2.6 && o.state !== 'stun');
    if (s.canDunk(g) && ((!inFront && !rimGuarded) || (s.def.role === 'bruiser' && Math.random() < 0.25) || Math.random() < 0.05)) { this.pressShoot = true; return; }

    // snipers love an open three
    if (s.def.role === 'sniper' && d > HOOP.threePointRadius && d < 9.8 && nearest > 2.0 && s.grounded && Math.random() < 0.7) { this.shoot(d, nearest); return; }
    // open shot?
    const range = s.def.role === 'sniper' ? 9.8 : s.def.role === 'flash' ? 8.5 : 6.5;
    const openNeed = s.def.role === 'sniper' ? 1.7 : 2.0;
    if (d < range && d > 2.5 && nearest > openNeed && s.grounded && this.planT > 0.3 && Math.random() < 0.75 * sk.shooting) { this.shoot(d, nearest); return; }
    // contested pull-up when the lane is clogged near the rim
    if ((inFront || rimGuarded) && d < 7 && d > 2.2 && s.grounded && Math.random() < 0.35) { this.shoot(d, nearest); return; }

    // pass if pressured and someone is open
    if ((nearest < 1.9 || (inFront && d > 6)) && Math.random() < 0.45) {
      const mates = g.skaters.filter((o) => o.team === s.team && o !== s && o.state !== 'stun');
      let best: Skater | null = null, bestScore = -1;
      for (const m of mates) {
        const open = defenders.reduce((mm, o) => Math.min(mm, hDist(o.pos, m.pos)), 99);
        const md = hDist(m.pos, hoop.rim);
        const score = open * 1.2 - md * 0.25 - Math.max(0, hDist(m.pos, s.pos) - 14) * 0.4 + (m.isHuman ? 1.2 : 0);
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

    // flash players sometimes ride a launch pad into an air dunk
    this.padPlan = false;
    if (s.def.role === 'flash' || s.def.role === 'bruiser') {
      const pad = g.arena.inter.pads.find((pd) => Math.abs(pd.pos.x - hoop.rim.x) < 6 && hDist(pd.pos, s.pos) < 7 && hDist(pd.pos, s.pos) > 1.5);
      if (pad && (this.spotSeed + Math.floor(g.time / 8) * 0.37) % 1 < 0.2) {
        tmp.subVectors(pad.pos, s.pos).setY(0).normalize();
        tmp2.subVectors(hoop.rim, s.pos).setY(0).normalize();
        if (tmp.dot(tmp2) > 0.5) { this.padPlan = true; this.target.copy(pad.pos).addScaledVector(tmp, 3).setY(0); this.arrive = 0.2; this.boost = true; return; }
      }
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
    // alley-oop run: line up behind a launch pad by the rim and charge over it
    this.oopT -= 0.15;
    if (this.oopPhase === 0 && s.def.role !== 'sniper' && Math.random() < (carrier.isHuman ? 0.12 : 0.05) * this.skill && hDist(carrier.pos, hoop.rim) > 6) {
      const pads = g.arena.inter.pads.filter((p) => Math.abs(p.pos.x - hoop.rim.x) < 6);
      if (pads.length) {
        const pad = pads.reduce((a, b) => (hDist(a.pos, s.pos) < hDist(b.pos, s.pos) ? a : b));
        this.oopPad.copy(pad.pos);
        this.oopPhase = 1;
        this.oopT = 6;
      }
    }
    if (this.oopPhase > 0) {
      if (this.oopT <= 0 || !s.grounded && this.oopPhase === 2) { this.oopPhase = 0; }
      else {
        tmp.subVectors(this.oopPad, hoop.rim).setY(0).normalize();
        const lineUp = tmp2.copy(this.oopPad).addScaledVector(tmp, 4.5);
        if (this.oopPhase === 1) {
          this.target.copy(lineUp).setY(0); this.arrive = 1;
          if (hDist(s.pos, lineUp) < 1.6) this.oopPhase = 2;
        } else {
          this.target.copy(hoop.rim).setY(0); this.arrive = 0.2; this.boost = true;
        }
        return;
      }
    }
    // side quest: snag a nearby power-up
    this.sideQuestT -= 0.15;
    if (this.sideQuestT < 0) {
      const pw = g.arena.inter.powers.find((p) => p.type && hDist(p.pos, s.pos) < 9);
      const goal = pw ? pw.pos : null;
      if (goal) { this.target.copy(goal).setY(0); this.arrive = 0.2; this.boost = true; }
      if (!goal || hDist(s.pos, goal) < 0.8 || this.sideQuestT < -3) this.sideQuestT = rand(5, 10);
      else return;
    }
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
      this.boost = dm > 3;
      if (dm < 2.1 && Math.random() < 0.4 * s.def.stats.defense * (0.6 + this.skill * 0.5)) this.pressSteal = true;
      // body check: bruisers love it
      if (s.def.role === 'bruiser' && dm < 3.5 && s.boost > 0.3 && Math.random() < 0.15) { this.target.copy(mark.pos); this.boost = true; this.arrive = 0.2; }
      // contest shots
      // contest shots: get a hand up. Block leaps are timed off the shooter's gather.
      if (mark.shooting && dm < 2.6 && s.grounded && s.blockCd <= 0) {
        const react = 0.1 + (1 - this.skill) * 0.22 + this.blockJitter;
        if (mark.shootT > react) {
          if (Math.random() < 0.45 + 0.4 * this.skill * s.def.stats.defense) this.pressBlock = true;
          this.blockJitter = rand(-0.05, 0.12);
        }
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
      if (s.grounded && s.blockCd <= 0) this.pressBlock = true;
    }
    // rim protector: the defender furthest from the ball parks under the rim when the ball is coming
    const team = g.skaters.filter((o) => o.team === s.team && !o.isHuman && o.state !== 'stun');
    const far = team.reduce((a, b) => (hDist(a.pos, g.ball.pos) > hDist(b.pos, g.ball.pos) ? a : b), team[0]);
    if (far === s && !markHas && hDist(carrier.pos, hoop.rim) < 12 && team.length > 1) {
      this.target.copy(hoop.rim).setY(0);
      this.target.x += hoop.toCourt * 1.6;
      this.arrive = 0.6;
      if ((carrier.state === 'dunk' || (carrier.airborne && hDist(carrier.pos, hoop.rim) < 5)) && s.grounded && s.blockCd <= 0) this.pressBlock = true;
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

/** First solid rail crossing the probe segment ahead of p (in xz), if any. */
function railAhead(g: Game, p: THREE.Vector3, dx: number, dz: number, len: number): { dist: number; low: boolean } | null {
  const l = Math.hypot(dx, dz) || 1;
  const ex = (dx / l) * len, ez = (dz / l) * len;
  let best: { dist: number; low: boolean } | null = null;
  for (const r of g.world.rails) {
    if (r.kind === 'coping') continue;
    const rx = r.b.x - r.a.x, rz = r.b.z - r.a.z;
    const den = ex * rz - ez * rx;
    if (Math.abs(den) < 1e-6) continue;
    const qx = r.a.x - p.x, qz = r.a.z - p.z;
    const t = (qx * rz - qz * rx) / den; // along probe
    const u = (qx * ez - qz * ex) / den; // along rail
    if (t < 0 || t > 1 || u < 0 || u > 1) continue;
    const above = r.a.y + (r.b.y - r.a.y) * u - p.y;
    if (above < 0.1 || above > 1.7) continue;
    const dist = t * len;
    if (!best || dist < best.dist) best = { dist, low: above < 1.05 };
  }
  return best;
}
