// What hangs in the air round the crew, from `balanced` up: Mars's fine
// dust, Proxima b's drifting spores that glow in the biosphere's colours,
// and the ice crystals that glitter over the giants' cloud decks. One
// points draw. The points live in a box that wraps round the camera in the
// vertex shader, so nothing moves on the CPU after the build; each one is
// lit by the star, far brighter looking toward it (forward scattering, the
// beams-of-light look of dusty air against the sun), and fades out near the
// box's edges so the wrap never shows.

import * as THREE from 'three';
import type { WorldId } from '@/lib/solar-system/world-profiles';

export interface MoteLook {
  color: [number, number, number];
  /** Points at density 1. */
  count: number;
  /** Point size, m, and the box edge, m. */
  size: number;
  box: number;
  /** Drift, m/s. */
  wind: [number, number, number];
  /** Back-lit gain toward the star, and the lobe's tightness. */
  forward: number;
  lobe: number;
  /** 0 dust; 1 glows and pulses in its own colours (spores); 2 glints (ice). */
  kind: 0 | 1 | 2;
  base: number;
}

export const MOTES: Partial<Record<WorldId, MoteLook>> = {
  mars: { color: [1, 0.72, 0.5], count: 900, size: 0.035, box: 36, wind: [1.4, 0.05, 0.6], forward: 2.4, lobe: 10, kind: 0, base: 0.08 },
  proximaB: { color: [0.35, 1, 0.85], count: 700, size: 0.07, box: 40, wind: [0.25, 0.12, 0.15], forward: 1.2, lobe: 6, kind: 1, base: 0.35 },
  jupiter: { color: [1, 0.92, 0.8], count: 800, size: 0.03, box: 34, wind: [3.5, -0.2, 0.8], forward: 1.6, lobe: 14, kind: 2, base: 0.05 },
  saturn: { color: [1, 0.95, 0.85], count: 800, size: 0.03, box: 34, wind: [4, -0.2, 0.5], forward: 1.6, lobe: 14, kind: 2, base: 0.05 },
  uranus: { color: [0.8, 0.97, 1], count: 800, size: 0.03, box: 34, wind: [2.5, -0.15, 1.2], forward: 1.8, lobe: 14, kind: 2, base: 0.06 },
  neptune: { color: [0.75, 0.86, 1], count: 800, size: 0.03, box: 34, wind: [5, -0.2, 1.5], forward: 1.8, lobe: 14, kind: 2, base: 0.06 },
};

/** Points for a world at a preset: none on `performance` (lite), scaled by prop density above it. */
export function moteCount(look: MoteLook | undefined, lite: boolean, density: number): number {
  if (!look || lite) return 0;
  return Math.round(look.count * Math.min(1.6, Math.max(0.5, density)));
}

const VERT = /* glsl */`
  uniform float uTime;
  uniform float uBox;
  uniform float uSize;
  uniform float uPx;
  uniform vec3 uWind;
  uniform vec3 uSun;
  uniform float uForward;
  uniform float uLobe;
  uniform float uBase;
  attribute float aSeed;
  varying float vLight;
  varying float vSeed;
  void main() {
    // Wrapped round the camera: the box rides with it, the motes do not.
    vec3 p = position + uWind * uTime;
    p += vec3(sin(uTime * 0.31 + aSeed * 6.3), sin(uTime * 0.23 + aSeed * 4.1), cos(uTime * 0.27 + aSeed * 5.2)) * 0.6;
    vec3 rel = mod(p - cameraPosition, uBox) - 0.5 * uBox;
    vec3 world = cameraPosition + rel;
    vec4 mv = viewMatrix * vec4(world, 1.0);
    gl_Position = projectionMatrix * mv;
    float d = length(rel);
    float edge = 1.0 - smoothstep(0.3, 0.5, d / uBox);
    float near = smoothstep(0.4, 1.4, d);
    vec3 v = normalize(rel);
    float toward = pow(max(dot(v, uSun), 0.0), uLobe);
    vLight = (uBase + uForward * toward) * edge * near;
    vSeed = aSeed;
    gl_PointSize = clamp(uSize * uPx * 900.0 / max(-mv.z, 0.1), 1.0, 9.0);
  }
`;

const FRAG = /* glsl */`
  uniform vec3 uColor;
  uniform float uTime;
  uniform int uKind;
  varying float vLight;
  varying float vSeed;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.1, r);
    vec3 c = uColor;
    float k = vLight;
    if (uKind == 1) {
      // Spores: each its own hue between teal and magenta, breathing slowly.
      c = mix(uColor, vec3(1.0, 0.35, 0.85), step(0.6, vSeed));
      k *= 0.55 + 0.45 * sin(uTime * 1.3 + vSeed * 40.0);
    } else if (uKind == 2) {
      // Ice: a crystal flashes as it turns face-on to the star.
      k *= 0.3 + 2.5 * pow(max(sin(uTime * (1.5 + vSeed * 3.0) + vSeed * 60.0), 0.0), 24.0);
    }
    gl_FragColor = vec4(c * k * a, 1.0);
  }
`;

export interface AirMotes {
  points: THREE.Points;
  update: (dt: number, pixelRatio: number) => void;
  dispose: () => void;
}

/** `sunDir` is read each frame (a world's star may be moved by the scene). */
export function makeAirMotes(look: MoteLook, count: number, sunDir: THREE.Vector3, seed = 1): AirMotes {
  const pos = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  let s = seed >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  for (let i = 0; i < count; i++) {
    pos[i * 3] = rnd() * look.box;
    pos[i * 3 + 1] = rnd() * look.box;
    pos[i * 3 + 2] = rnd() * look.box;
    seeds[i] = rnd();
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  const uniforms = {
    uTime: { value: 0 }, uBox: { value: look.box }, uSize: { value: look.size }, uPx: { value: 1 },
    uWind: { value: new THREE.Vector3(...look.wind) }, uSun: { value: sunDir },
    uForward: { value: look.forward }, uLobe: { value: look.lobe }, uBase: { value: look.base },
    uColor: { value: new THREE.Color(...look.color) }, uKind: { value: look.kind },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geom, mat);
  points.name = 'air-motes';
  points.frustumCulled = false;
  return {
    points,
    update(dt, pixelRatio) {
      uniforms.uTime.value += dt;
      uniforms.uPx.value = pixelRatio;
    },
    dispose() {
      geom.dispose();
      mat.dispose();
    },
  };
}
