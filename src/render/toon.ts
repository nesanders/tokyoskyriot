import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COLORS } from '../config';

// ---------------------------------------------------------------------------
// Cel shading kit: hard-banded toon materials, rim light, inverted-hull ink.
// Everything here is cheap enough for integrated GPUs: no shadow maps, no
// post passes, just two draw calls per outlined mesh.
// ---------------------------------------------------------------------------

function makeGradient(steps: number[]): THREE.DataTexture {
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((s, i) => {
    const v = Math.round(s * 255);
    data[i * 4] = v; data[i * 4 + 1] = v; data[i * 4 + 2] = v; data[i * 4 + 3] = 255;
  });
  const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Two hard bands: classic early-2000s cel look. */
export const GRADIENT_2 = makeGradient([0.42, 1.0]);
/** Three bands for large environment surfaces so curvature still reads. */
export const GRADIENT_3 = makeGradient([0.38, 0.72, 1.0]);

export interface ToonOpts {
  map?: THREE.Texture | null;
  rim?: number; // rim light strength 0..1
  rimColor?: THREE.ColorRepresentation;
  bands?: 2 | 3;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  side?: THREE.Side;
  transparent?: boolean;
  vertexColors?: boolean;
}

const matCache = new Map<string, THREE.MeshToonMaterial>();

export function toon(color: THREE.ColorRepresentation, opts: ToonOpts = {}): THREE.MeshToonMaterial {
  const key = !opts.map && !opts.transparent
    ? `${new THREE.Color(color).getHex()}|${opts.rim ?? 0}|${opts.bands ?? 2}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? ''}|${opts.side ?? 0}|${opts.vertexColors ? 1 : 0}`
    : '';
  if (key && matCache.has(key)) return matCache.get(key)!;
  const m = new THREE.MeshToonMaterial({
    color,
    gradientMap: opts.bands === 3 ? GRADIENT_3 : GRADIENT_2,
    map: opts.map ?? null,
    side: opts.side ?? THREE.FrontSide,
    transparent: opts.transparent ?? false,
    vertexColors: opts.vertexColors ?? false,
  });
  if (opts.emissive !== undefined) {
    m.emissive = new THREE.Color(opts.emissive);
    m.emissiveIntensity = opts.emissiveIntensity ?? 1;
  }
  const rim = opts.rim ?? 0;
  if (rim > 0) {
    const rimColor = new THREE.Color(opts.rimColor ?? 0xffffff);
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uRim = { value: rim };
      shader.uniforms.uRimColor = { value: rimColor };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uRim;\nuniform vec3 uRimColor;')
        .replace(
          '#include <opaque_fragment>',
          `{
            float rimF = 1.0 - max(dot(normalize(vViewPosition), normal), 0.0);
            outgoingLight += uRimColor * smoothstep(0.62, 0.68, rimF) * uRim;
          }
          #include <opaque_fragment>`,
        );
    };
    m.customProgramCacheKey = () => `rim${rim}`;
  }
  if (key) matCache.set(key, m);
  return m;
}

// ---------------------------------------------------------------------------
// Inverted hull outlines
// ---------------------------------------------------------------------------

const outlineMats = new Map<string, THREE.ShaderMaterial>();

export function outlineMaterial(thickness = 0.022, color: THREE.ColorRepresentation = COLORS.ink): THREE.ShaderMaterial {
  const key = `${thickness}|${color}`;
  let m = outlineMats.get(key);
  if (m) return m;
  m = new THREE.ShaderMaterial({
    uniforms: { uThick: { value: thickness }, uColor: { value: new THREE.Color(color) } },
    vertexShader: /* glsl */ `
      uniform float uThick;
      #include <common>
      #include <skinning_pars_vertex>
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        // grow slightly with distance so far characters still read as inked
        float k = uThick * (1.0 + clamp(-mv.z * 0.035, 0.0, 2.5));
        mv.xyz += n * k;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() { gl_FragColor = vec4(uColor, 1.0); }`,
    side: THREE.BackSide,
  });
  outlineMats.set(key, m);
  return m;
}

const hullCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** Geometry with welded vertices + smooth normals so the hull has no cracks at hard edges. */
export function hullGeometry(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const cached = hullCache.get(src);
  if (cached) return cached;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', src.getAttribute('position').clone());
  if (src.index) g.setIndex(src.index.clone());
  const merged = mergeVertices(g, 1e-4);
  merged.computeVertexNormals();
  hullCache.set(src, merged);
  return merged;
}

/** Adds an ink outline child to the mesh. */
export function addOutline(mesh: THREE.Mesh, thickness = 0.022, color: THREE.ColorRepresentation = COLORS.ink): THREE.Mesh {
  const hull = new THREE.Mesh(hullGeometry(mesh.geometry), outlineMaterial(thickness, color));
  hull.name = 'outline';
  hull.renderOrder = -1;
  hull.frustumCulled = mesh.frustumCulled;
  mesh.add(hull);
  return hull;
}

/** Convenience: create a toon mesh with outline. */
export function inked(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  thickness = 0.022,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  if (thickness > 0) addOutline(m, thickness);
  return m;
}
