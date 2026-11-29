import * as THREE from 'three';
import { HOOP, COLORS } from '../config';
import { toon, inked } from '../render/toon';
import { canvas, toTexture, FONT_BLOCK } from '../render/textures';

/** A basket: rim, backboard, stanchion and an animated net. */
export class Hoop {
  readonly rim = new THREE.Vector3();
  /** unit vector (x only) pointing from the board toward the court */
  readonly toCourt: number;
  readonly boardX: number;
  readonly group = new THREE.Group();
  private net: THREE.LineSegments;
  private netBase: Float32Array;
  private netT = 10;
  private boardMat: THREE.MeshToonMaterial;
  private flashT = 0;
  private rimMesh: THREE.Mesh;

  constructor(public index: number, x: number, teamColor: number) {
    const s = Math.sign(x);
    this.toCourt = -s;
    this.rim.set(x, HOOP.rimHeight, 0);
    this.boardX = x + s * HOOP.boardOffset;

    const ink = toon(COLORS.ink);
    const pole = toon(0x2a1a6e, { bands: 3 });
    // stanchion: base pad + angled post + arm
    const base = inked(new THREE.BoxGeometry(1.2, 0.5, 1.6), toon(teamColor, { bands: 3 }), 0.03);
    base.position.set(this.boardX + s * 1.3, 0.25, 0);
    this.group.add(base);
    const post = inked(new THREE.BoxGeometry(0.28, 3.9, 0.28), pole, 0.025);
    post.position.set(this.boardX + s * 1.3, 2.2, 0);
    this.group.add(post);
    const arm = inked(new THREE.BoxGeometry(1.3, 0.22, 0.22), pole, 0.02);
    arm.position.set(this.boardX + s * 0.65, 3.5, 0);
    this.group.add(arm);

    // backboard with painted target + team stripe
    const [c, ctx] = canvas(256, 160);
    ctx.fillStyle = '#fffbe8';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#' + new THREE.Color(teamColor).getHexString();
    ctx.fillRect(0, 0, 256, 18);
    ctx.fillRect(0, 142, 256, 18);
    ctx.strokeStyle = '#ff2e88';
    ctx.lineWidth = 9;
    ctx.strokeRect(84, 70, 88, 64);
    ctx.font = `22px ${FONT_BLOCK}`;
    ctx.fillStyle = '#14082b';
    ctx.textAlign = 'center';
    ctx.fillText('OOP!', 128, 52);
    const tex = toTexture(c);
    this.boardMat = new THREE.MeshToonMaterial({ color: 0xffffff, map: tex, gradientMap: (toon(0xffffff).gradientMap) });
    const board = inked(new THREE.BoxGeometry(0.08, HOOP.boardHeight, HOOP.boardWidth), this.boardMat, 0.025);
    board.position.set(this.boardX + s * 0.04, HOOP.rimHeight + 0.38, 0);
    // texture faces the court on the +/-x face; BoxGeometry maps each face fully so this works
    this.group.add(board);

    // rim
    const rimGeo = new THREE.TorusGeometry(HOOP.rimRadius, 0.03, 6, 20);
    rimGeo.rotateX(Math.PI / 2);
    this.rimMesh = inked(rimGeo, toon(0xff4d2e, { rim: 0.4 }), 0.015);
    this.rimMesh.position.copy(this.rim);
    this.group.add(this.rimMesh);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(HOOP.boardOffset - HOOP.rimRadius, 0.06, 0.18), ink);
    bracket.position.set(x + s * (HOOP.rimRadius + (HOOP.boardOffset - HOOP.rimRadius) / 2), HOOP.rimHeight, 0);
    this.group.add(bracket);

    // net: rings of vertices connected in a diamond lattice
    const rings = 5, segs = 12;
    const pts: number[] = [];
    const ringPos = (r: number, i: number) => {
      const t = r / (rings - 1);
      const rad = HOOP.rimRadius * (1 - 0.38 * t);
      const a = (i / segs) * Math.PI * 2 + (r % 2) * (Math.PI / segs);
      return [Math.cos(a) * rad, -t * 0.5, Math.sin(a) * rad];
    };
    for (let r = 0; r < rings - 1; r++) {
      for (let i = 0; i < segs; i++) {
        const p = ringPos(r, i);
        const q1 = ringPos(r + 1, i);
        const q2 = ringPos(r + 1, (i + (r % 2 ? 1 : segs - 1)) % segs);
        pts.push(...p, ...q1, ...p, ...q2);
      }
    }
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.netBase = new Float32Array(pts);
    this.net = new THREE.LineSegments(ng, new THREE.LineBasicMaterial({ color: 0xffffff }));
    this.net.position.copy(this.rim);
    this.group.add(this.net);
  }

  swish() { this.netT = 0; this.flashT = 0.6; }

  update(dt: number) {
    this.netT += dt;
    const pos = this.net.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const k = this.netT < 1.2 ? Math.exp(-this.netT * 4) * Math.sin(this.netT * 28) : 0;
    for (let i = 0; i < arr.length; i += 3) {
      const y = this.netBase[i + 1];
      const depth = -y / 0.5;
      arr[i] = this.netBase[i] * (1 - k * 0.25 * depth);
      arr[i + 1] = y * (1 + k * 0.5);
      arr[i + 2] = this.netBase[i + 2] * (1 - k * 0.25 * depth);
    }
    pos.needsUpdate = true;
    if (this.flashT > 0) {
      this.flashT -= dt;
      const f = Math.max(0, this.flashT / 0.6);
      this.boardMat.emissive.setRGB(f, f * 0.4, f * 0.8);
    }
  }
}
