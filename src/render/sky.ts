import * as THREE from 'three';
import { mulberry32 } from '../core/math';
import { toon, GRADIENT_3 } from './toon';
import { windowsTexture, neonSign, toTexture, FONT_JP, FONT_BLOCK } from './textures';

export interface SkyTheme {
  top: string; mid: string; horizon: string; sun: string; sunDir: THREE.Vector3;
  building: string; buildingAlt: string; fog: string;
  /** 0..1 star field */ stars?: number;
  /** retro sun stripes */ stripes?: boolean;
  /** sun/moon disc size (cosine threshold) */ sunSize?: number;
  /** window light fraction multiplier for the skyline */ windows?: number;
  /** cloud strength */ clouds?: number;
}

export const NIGHT: SkyTheme = {
  top: '#02030c', mid: '#121a46', horizon: '#46287a', sun: '#e8f4ff',
  sunDir: new THREE.Vector3(0.45, 0.42, -0.78).normalize(),
  building: '#1a1f45', buildingAlt: '#11153a', fog: '#1a1c42', stars: 1, stripes: false, sunSize: 0.9985, windows: 1.6, clouds: 0.35,
};

export const TWILIGHT: SkyTheme = {
  top: '#0a0a32', mid: '#4a2a96', horizon: '#ff6aa8', sun: '#fff0f6',
  sunDir: new THREE.Vector3(-0.5, 0.35, -0.8).normalize(),
  building: '#2a2470', buildingAlt: '#1c1856', fog: '#5a3a9a', stars: 0.7, stripes: false, sunSize: 0.9988, windows: 1.8, clouds: 0.5,
};

export const DAWN: SkyTheme = {
  top: '#3a5aa8', mid: '#e898b8', horizon: '#ffd49a', sun: '#fff2c8',
  sunDir: new THREE.Vector3(0.38, 0.09, -0.92).normalize(),
  building: '#8a7aa8', buildingAlt: '#6a5a90', fog: '#f0b8b8', stars: 0.12, stripes: false, sunSize: 0.9965, windows: 0.5, clouds: 0.9,
};

export const DAYSKY: SkyTheme = {
  top: '#1f6aff', mid: '#6ac0ff', horizon: '#fff2d0', sun: '#fffbe8',
  sunDir: new THREE.Vector3(0.4, 0.6, -0.7).normalize(),
  building: '#7a8ac8', buildingAlt: '#5a6ab0', fog: '#bfe4ff', stars: 0, stripes: false, sunSize: 0.997, windows: 0.2, clouds: 1,
};

export const EVENING: SkyTheme = {
  top: '#221a52', mid: '#c0507a', horizon: '#ffb46a', sun: '#ffe0a0',
  sunDir: new THREE.Vector3(-0.75, 0.1, 0.65).normalize(),
  building: '#4a3060', buildingAlt: '#38264e', fog: '#9a5a7a', stars: 0.25, stripes: false, sunSize: 0.996, windows: 1.3, clouds: 0.7,
};

export const DUSK: SkyTheme = {
  top: '#1a0838', mid: '#8a2266', horizon: '#ff7a33', sun: '#ffd27a',
  sunDir: new THREE.Vector3(0.62, 0.07, -0.78).normalize(),
  building: '#3a1f50', buildingAlt: '#2a1440', fog: '#6a2e62', stars: 0.4, stripes: true, sunSize: 0.9955, windows: 1.2, clouds: 0.8,
};

export const SUNSET: SkyTheme = {
  top: '#2b1d8f', mid: '#ff4fa3', horizon: '#ffc15e', sun: '#fff3b0',
  sunDir: new THREE.Vector3(-0.8, 0.16, -0.55).normalize(),
  building: '#5a3aa8', buildingAlt: '#3d2a85', fog: '#d4699e',
};

/** Gradient sky dome with a banded cel sun and stylised streak clouds. */
export function makeSky(theme: SkyTheme): THREE.Mesh {
  const geo = new THREE.SphereGeometry(900, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(theme.top) },
      uMid: { value: new THREE.Color(theme.mid) },
      uHor: { value: new THREE.Color(theme.horizon) },
      uSun: { value: new THREE.Color(theme.sun) },
      uSunDir: { value: theme.sunDir.clone() },
      uTime: { value: 0 },
      uStars: { value: theme.stars ?? 0 },
      uStripes: { value: theme.stripes === false ? 0 : 1 },
      uSunSize: { value: theme.sunSize ?? 0.9965 },
      uClouds: { value: theme.clouds ?? 0.55 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uMid, uHor, uSun, uSunDir;
      uniform float uTime, uStars, uStripes, uSunSize, uClouds;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      void main() {
        float h = vDir.y;
        // posterised gradient: a few hard steps like painted cels
        float t = clamp(h * 1.6 + 0.08, 0.0, 1.0);
        float steps = 7.0;
        float tq = floor(t * steps) / steps;
        vec3 col = mix(uHor, uMid, smoothstep(0.0, 0.45, tq));
        col = mix(col, uTop, smoothstep(0.4, 1.0, tq));
        // sun with rings
        float sd = dot(normalize(vDir), uSunDir);
        float sun = step(uSunSize, sd);
        float ring1 = step(0.992, sd) * (1.0 - step(0.9945, sd));
        float glow = smoothstep(0.93, 1.0, sd);
        col = mix(col, uSun, glow * 0.35);
        col = mix(col, uSun, ring1 * 0.6);
        col = mix(col, uSun, sun);
        // sun stripes (retro bands across lower half)
        if (uStripes > 0.5 && sun > 0.5 && vDir.y < uSunDir.y) {
          float band = step(0.5, fract((uSunDir.y - vDir.y) * 140.0));
          col = mix(col, uMid, band * 0.85 * smoothstep(0.0, 0.03, uSunDir.y - vDir.y));
        }
        // streak clouds
        float az = atan(vDir.z, vDir.x);
        float cy = h * 12.0;
        float row = floor(cy);
        float fr = fract(cy);
        float off = hash(vec2(row, 3.0)) * 6.28 + uTime * 0.004 * (1.0 + hash(vec2(row, 7.0)));
        float len = 0.3 + hash(vec2(row, 11.0)) * 0.5;
        float seg = fract((az + off) / 1.3);
        float cloud = step(seg, len) * step(0.35, fr) * step(fr, 0.62) * step(0.08, h) * step(h, 0.55);
        cloud *= step(0.45, hash(vec2(row, floor((az + off) / 1.3))));
        col = mix(col, mix(uSun, uMid, 0.35), cloud * uClouds);
        // stars
        if (uStars > 0.0) {
          vec2 sp = vec2(atan(vDir.z, vDir.x) * 120.0, h * 160.0);
          vec2 cell = floor(sp);
          float r = hash(cell);
          float tw = 0.6 + 0.4 * sin(uTime * 2.0 + r * 40.0);
          float st = step(0.985, r) * step(length(fract(sp) - 0.5), 0.18) * smoothstep(0.08, 0.35, h);
          col += vec3(st * tw * uStars);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = -10;
  m.frustumCulled = false;
  m.name = 'sky';
  return m;
}

/**
 * Distant Tokyo-ish skyline: three instanced building batches + neon billboards +
 * a lattice radio tower. All low-poly, one draw call per batch.
 */
export function makeSkyline(theme: SkyTheme, innerR = 68, outerR = 270, heightScale = 1, tower_ = true): THREE.Group {
  const g = new THREE.Group();
  g.name = 'skyline';
  const rnd = mulberry32(1337);
  const box = new THREE.BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0);
  const batches = [
    { tex: windowsTexture(1, 6, 12, Math.min(0.9, 0.35 * (theme.windows ?? 1))), color: theme.building, count: 70 },
    { tex: windowsTexture(2, 10, 24, Math.min(0.9, 0.28 * (theme.windows ?? 1)), '#b8f6ff'), color: theme.buildingAlt, count: 70 },
    { tex: windowsTexture(3, 4, 8, Math.min(0.9, 0.5 * (theme.windows ?? 1)), '#ffb35c'), color: theme.building, count: 50 },
  ];
  const dummy = new THREE.Object3D();
  for (const b of batches) {
    const mat = new THREE.MeshToonMaterial({
      color: b.color, gradientMap: GRADIENT_3, emissive: 0xffffff, emissiveMap: b.tex, emissiveIntensity: 0.9,
    });
    const inst = new THREE.InstancedMesh(box, mat, b.count);
    for (let i = 0; i < b.count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = innerR + Math.pow(rnd(), 0.7) * (outerR - innerR);
      const w = 8 + rnd() * 18;
      const d = 8 + rnd() * 18;
      const far = (r - innerR) / (outerR - innerR);
      const hgt = (12 + rnd() * 45 + far * 70 * rnd()) * heightScale;
      dummy.position.set(Math.cos(a) * r, -14, Math.sin(a) * r);
      dummy.rotation.set(0, Math.round(rnd() * 4) * (Math.PI / 2) + (rnd() - 0.5) * 0.3, 0);
      dummy.scale.set(w, hgt, d);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    g.add(inst);
  }

  // neon billboards on stilts at mid distance
  const signs: [string, string, string][] = [
    ['ファンク', '#ff2e88', FONT_JP], ['RIOT', '#ffd400', FONT_BLOCK], ['ローラー', '#1ee3ff', FONT_JP],
    ['24H', '#5cff6a', FONT_BLOCK], ['ビート', '#ff9de0', FONT_JP], ['RADIO 88.8', '#ffe600', FONT_BLOCK],
    ['渋谷', '#ff6a00', FONT_JP], ['DUNK', '#1ee3ff', FONT_BLOCK],
  ];
  signs.forEach(([txt, col, font], i) => {
    const tex = toTexture(neonSign(txt, col, 512, 160, font));
    const mat = new THREE.MeshBasicMaterial({ map: tex, fog: false });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(16, 5), mat);
    const a = (i / signs.length) * Math.PI * 2 + 0.3;
    const r = 70 + rnd() * 40;
    plane.position.set(Math.cos(a) * r, 14 + rnd() * 22, Math.sin(a) * r);
    plane.lookAt(0, plane.position.y * 0.6, 0);
    g.add(plane);
  });

  // lattice radio tower (original design: tapered, two decks, red/white)
  const tower = new THREE.Group();
  const red = toon('#ff4d2e', { bands: 3, side: THREE.DoubleSide });
  const white = toon('#fff4ea', { bands: 3, side: THREE.DoubleSide });
  const segs = 8;
  for (let i = 0; i < segs; i++) {
    const r0 = 6 * (1 - i / segs) + 0.6;
    const r1 = 6 * (1 - (i + 1) / segs) + 0.6;
    const geo = new THREE.CylinderGeometry(r1, r0, 12, 4, 1, true);
    const seg = new THREE.Mesh(geo, i % 2 ? red : white);
    seg.position.y = i * 12 + 6;
    tower.add(seg);
    if (i === 3 || i === 6) {
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(r1 + 1.6, r1 + 1.6, 2.2, 8), white);
      deck.position.y = (i + 1) * 12;
      tower.add(deck);
    }
  }
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.5, 20, 4), red);
  spire.position.y = segs * 12 + 10;
  tower.add(spire);
  tower.position.set(-150, -14, -120);
  if (tower_) g.add(tower);
  return g;
}
