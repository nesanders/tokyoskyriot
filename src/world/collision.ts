import * as THREE from 'three';
import { clamp } from '../core/math';

// The arena is a height field built from analytic surfaces: the ground height at any
// (x,z) is the max of every surface covering that point. Vertical discontinuities act as
// walls. Rails are separate 3D segments. Cheap, deterministic and easy to author.

export interface Surface {
  height(x: number, z: number): number; // -Infinity when not covering the point
  /** surfaces tagged as vert ramps launch skaters straight up at the lip */
  vert?: boolean;
  name?: string;
}

export class Box implements Surface {
  constructor(public minX: number, public maxX: number, public minZ: number, public maxZ: number, public top: number, public name = 'box') {}
  height(x: number, z: number) {
    return x >= this.minX && x <= this.maxX && z >= this.minZ && z <= this.maxZ ? this.top : -Infinity;
  }
}

/**
 * Quarter pipe. `axis` is the horizontal axis the ramp climbs along ('x' or 'z');
 * `start` is that coordinate where the curve begins; `dir` (+1/-1) is the climb direction.
 * The ramp spans [a0, a1] along the other axis. A flat deck of `deck` metres sits behind the lip.
 */
export class QuarterPipe implements Surface {
  vert = true;
  readonly dmax: number;
  constructor(
    public axis: 'x' | 'z', public start: number, public dir: 1 | -1,
    public a0: number, public a1: number, public R: number, public H: number, public deck: number, public name = 'qp',
  ) {
    this.dmax = Math.sqrt(R * R - (R - H) * (R - H));
  }
  height(x: number, z: number) {
    const c = this.axis === 'x' ? x : z;
    const o = this.axis === 'x' ? z : x;
    if (o < this.a0 || o > this.a1) return -Infinity;
    const d = (c - this.start) * this.dir;
    if (d < 0) return -Infinity;
    if (d <= this.dmax) return this.R - Math.sqrt(this.R * this.R - d * d);
    if (d <= this.dmax + this.deck) return this.H;
    return -Infinity;
  }
  /** World coordinate (along climb axis) of the lip. */
  get lip() { return this.start + this.dir * this.dmax; }
}

/** Kicker / launch ramp with a concave profile and a vertical back face. */
export class Kicker implements Surface {
  constructor(
    public axis: 'x' | 'z', public start: number, public dir: 1 | -1,
    public a0: number, public a1: number, public len: number, public H: number, public pow = 1.6, public name = 'kicker',
  ) {}
  height(x: number, z: number) {
    const c = this.axis === 'x' ? x : z;
    const o = this.axis === 'x' ? z : x;
    if (o < this.a0 || o > this.a1) return -Infinity;
    const d = (c - this.start) * this.dir;
    if (d < 0 || d > this.len) return -Infinity;
    return this.H * Math.pow(d / this.len, this.pow);
  }
}

/** Pyramid-ish funbox: flat top with linear slopes on all four sides. */
export class Funbox implements Surface {
  constructor(public cx: number, public cz: number, public hx: number, public hz: number, public slope: number, public H: number, public name = 'funbox') {}
  height(x: number, z: number) {
    const e = Math.max(Math.abs(x - this.cx) - this.hx, Math.abs(z - this.cz) - this.hz);
    if (e <= 0) return this.H;
    if (e < this.slope) return this.H * (1 - e / this.slope);
    return -Infinity;
  }
}

export class Rail {
  readonly dir = new THREE.Vector3();
  readonly len: number;
  constructor(public a: THREE.Vector3, public b: THREE.Vector3, public name = 'rail', public kind: 'rail' | 'coping' = 'rail') {
    this.dir.subVectors(b, a);
    this.len = this.dir.length();
    this.dir.normalize();
  }
  pointAt(t: number, out: THREE.Vector3) {
    return out.copy(this.a).addScaledVector(this.dir, t * this.len);
  }
}

/** Vertical board you can wall-ride along. Runs along `axis`, its face plane is at `c` ± t. */
export class WallPanel {
  constructor(public axis: 'x' | 'z', public c: number, public t: number, public a0: number, public a1: number, public h: number, public name = 'wall') {}
  /** along-axis coordinate */
  along(p: THREE.Vector3) { return this.axis === 'x' ? p.x : p.z; }
  /** across coordinate (perpendicular to the board) */
  across(p: THREE.Vector3) { return this.axis === 'x' ? p.z : p.x; }
}

export class World {
  surfaces: Surface[] = [];
  rails: Rail[] = [];
  walls: WallPanel[] = [];
  /** overhead structures (bridges, roofs) a raised camera must stay below: footprint and underside height */
  ceilings: { minX: number; maxX: number; minZ: number; maxZ: number; y: number }[] = [];
  /** the lowest ceiling over (x, z), or Infinity */
  ceilingAt(x: number, z: number) {
    let y = Infinity;
    for (const c of this.ceilings) if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) y = Math.min(y, c.y);
    return y;
  }
  /** Hard outer bounds: beyond these the ground is a tall wall. */
  constructor(public minX: number, public maxX: number, public minZ: number, public maxZ: number) {}

  add<T extends Surface>(s: T): T { this.surfaces.push(s); this._boxes = null; return s; }
  private _boxes: Box[] | null = null;
  /** the axis-aligned solid blocks (posts, pillars, walls, corners, vending machines) */
  get boxes(): Box[] { return (this._boxes ??= this.surfaces.filter((x): x is Box => x instanceof Box)); }
  addRail(r: Rail) { this.rails.push(r); return r; }
  addWall(w: WallPanel) { this.walls.push(w); return w; }

  /** A rail whose end touches point p (for chained grinds), other than `not`. */
  railAt(p: THREE.Vector3, not: Rail | null, eps = 0.35): { rail: Rail; atStart: boolean } | null {
    for (const r of this.rails) {
      if (r === not) continue;
      if (r.a.distanceTo(p) < eps) return { rail: r, atStart: true };
      if (r.b.distanceTo(p) < eps) return { rail: r, atStart: false };
    }
    return null;
  }

  groundAt(x: number, z: number): number {
    if (x < this.minX || x > this.maxX || z < this.minZ || z > this.maxZ) return 40;
    let h = 0;
    const ss = this.surfaces;
    for (let i = 0; i < ss.length; i++) {
      const v = ss[i].height(x, z);
      if (v > h) h = v;
    }
    return h;
  }

  /** Which surface is topmost at a point (for vert detection). */
  surfaceAt(x: number, z: number): Surface | null {
    let best: Surface | null = null;
    let h = 0.0001;
    for (const s of this.surfaces) {
      const v = s.height(x, z);
      if (v >= h) { h = v; best = s; }
    }
    return best;
  }

  /**
   * Surface normal using one-sided differences that avoid stepping across walls.
   */
  normalAt(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const e = 0.04;
    const h0 = this.groundAt(x, z);
    const hxp = this.groundAt(x + e, z) - h0;
    const hxm = h0 - this.groundAt(x - e, z);
    const hzp = this.groundAt(x, z + e) - h0;
    const hzm = h0 - this.groundAt(x, z - e);
    const gx = Math.abs(hxp) < Math.abs(hxm) ? hxp : hxm;
    const gz = Math.abs(hzp) < Math.abs(hzm) ? hzp : hzm;
    const sx = clamp(gx / e, -6, 6), sz = clamp(gz / e, -6, 6);
    return out.set(-sx, 1, -sz).normalize();
  }
}
