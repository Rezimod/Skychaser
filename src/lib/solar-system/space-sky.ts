// The deep sky as a sphere at infinity round the camera: the painted image
// (space-sky-paint.ts) drawn additively behind everything, in the Milky Way
// band's own frame so it lies under the resolved stars that crowd the band.
// Painted once per page per size, in a worker where there is one; every
// scene gets its own texture over the shared pixels. Balanced and up only:
// `performance` keeps the old ribbon, and draws nothing more.

import * as THREE from 'three';
import { paintSpaceSky, type SpaceSkyRequest } from '@/lib/solar-system/space-sky-paint';

const SEED = 7;
const painted = new Map<string, Promise<Uint8ClampedArray>>();

function paintOffThread(req: SpaceSkyRequest): Promise<Uint8ClampedArray> {
  return new Promise((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./space-sky.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      resolve(paintSpaceSky(req));
      return;
    }
    const fallback = () => { worker.terminate(); resolve(paintSpaceSky(req)); };
    worker.onmessage = (e: MessageEvent<Uint8ClampedArray>) => { worker.terminate(); resolve(e.data); };
    worker.onerror = fallback;
    worker.postMessage(req);
  });
}

/** The pixels for a size, painted at most once per page. */
export function spaceSkyPixels(width: number, height: number): Promise<Uint8ClampedArray> {
  const key = `${width}x${height}`;
  let p = painted.get(key);
  if (!p) {
    const req = { width, height, seed: SEED };
    p = typeof Worker !== 'undefined' ? paintOffThread(req) : Promise.resolve(paintSpaceSky(req));
    painted.set(key, p);
  }
  return p;
}

/** How many sizes have been painted: tests check a rebuild adds none. */
export function spaceSkyPaintCount(): number {
  return painted.size;
}

const VERT = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = position;
    // At infinity: turned with the mesh, never moved by it or by the camera.
    vec3 d = normalize((modelMatrix * vec4(position, 0.0)).xyz);
    gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * d, 1.0);
    gl_Position.z = gl_Position.w;
  }
`;

const FRAG = /* glsl */`
  uniform sampler2D uMap;
  uniform float uGain;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, acos(clamp(d.y, -1.0, 1.0)) / 3.14159265);
    vec3 c = texture2D(uMap, uv).rgb;
    // Stored as a square root for 8-bit headroom in the dark: back to linear.
    gl_FragColor = vec4(c * c * uGain, 1.0);
  }
`;

export interface SpaceSkyHandle {
  mesh: THREE.Mesh;
  /** Resolves once the painting is on the mesh. */
  ready: Promise<void>;
  setFade: (k: number) => void;
  dispose: () => void;
}

/** `size` from spaceSkySize. Hidden until its pixels arrive. */
export function makeSpaceSky([width, height]: [number, number], gain = 0.55): SpaceSkyHandle {
  const geom = new THREE.SphereGeometry(1, 48, 24);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: null }, uGain: { value: gain } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'spaceSky';
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.visible = false;
  let fade = 1;
  let tex: THREE.DataTexture | null = null;
  let disposed = false;
  const ready = spaceSkyPixels(width, height).then((px) => {
    if (disposed) return;
    // Its own texture over the shared pixels; no mips, so the wrap at the
    // seam never picks a tiny level, and a 1K image is magnified anyway.
    tex = new THREE.DataTexture(px, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.flipY = false;
    tex.wrapS = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    mat.uniforms.uMap.value = tex;
    mesh.visible = fade > 0.01;
  });
  return {
    mesh,
    ready,
    setFade(k) {
      fade = k;
      mat.uniforms.uGain.value = gain * k;
      mesh.visible = !!tex && k > 0.01;
    },
    dispose() {
      disposed = true;
      geom.dispose();
      mat.dispose();
      tex?.dispose();
    },
  };
}
