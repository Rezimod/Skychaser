// A great comet crossing the sky now and then: a bright head and two tails,
// the ion tail straight and blue, the dust tail broader, warmer and curved,
// both pointing away from the star. One quad in the sky group, turned each
// frame toward the camera; nothing is allocated after it is built. It
// drifts across over a couple of minutes, fades out, and comes back
// somewhere else a few minutes later.

import * as THREE from 'three';

const VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

const FRAG = /* glsl */`
  uniform float uTime;
  uniform float uGain;
  varying vec2 vUv;
  float h1(float n) { return fract(sin(n) * 43758.5453); }
  float n1(float x) { float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
  void main() {
    // x: 0 at the head, 1 at the tail's end; y: across, 0.5 on the axis.
    float x = vUv.x;
    float y = vUv.y - 0.5;
    float head = exp(-((x - 0.04) * (x - 0.04) * 2600.0 + y * y * 2600.0));
    float coma = exp(-((x - 0.05) * (x - 0.05) * 260.0 + y * y * 380.0));
    // The ion tail: narrow, straight, streaked along its length.
    float iw = 0.012 + x * 0.03;
    float streak = 0.6 + 0.4 * n1(y * 90.0 + uTime * 0.2) * n1(x * 6.0 - uTime * 0.6);
    float ion = exp(-y * y / (iw * iw)) * exp(-x * 2.6) * smoothstep(0.02, 0.08, x) * streak;
    // The dust tail: wider, bending off to one side.
    float bend = y - x * x * 0.22;
    float dw = 0.02 + x * 0.09;
    float dust = exp(-bend * bend / (dw * dw)) * exp(-x * 3.4) * smoothstep(0.03, 0.1, x);
    vec3 col = vec3(1.0, 0.97, 0.9) * (head * 2.4 + coma * 0.6)
      + vec3(0.45, 0.7, 1.0) * ion * 0.55
      + vec3(1.0, 0.86, 0.62) * dust * 0.45;
    float edge = smoothstep(1.0, 0.75, x);
    gl_FragColor = vec4(col * edge * uGain, 1.0);
  }
`;

export interface SkyComet {
  mesh: THREE.Mesh;
  /** `starDir` is the unit vector toward the star; `gain` scales with how dark the sky is. */
  update: (dt: number, starDir: THREE.Vector3, gain: number) => void;
  dispose: () => void;
}

/** When the next pass starts, s after the last ended: soon on the first visit. */
export function cometWait(first: boolean, roll: number): number {
  return first ? 25 + roll * 20 : 150 + roll * 180;
}

/** `dist` is the sky shell's radius round the camera, m. */
export function makeSkyComet(dist: number, seed = 1): SkyComet {
  const geom = new THREE.PlaneGeometry(1, 1);
  // Head at x = 0: shift the quad so its left edge is the origin.
  geom.translate(0.5, 0, 0);
  const uniforms = { uTime: { value: 0 }, uGain: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'sky-comet';
  mesh.frustumCulled = false;
  mesh.renderOrder = -8;
  mesh.visible = false;

  let s = seed >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  let wait = cometWait(true, rnd());
  let life = 0;
  let span = 0;
  let t = 0;
  // The pass: a start direction and a turn axis, high in the sky.
  const start = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const tail = new THREE.Vector3();
  const side = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const arm = () => {
    const az = rnd() * Math.PI * 2;
    const el = 0.35 + rnd() * 0.6;
    start.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    axis.set(rnd() - 0.5, 1, rnd() - 0.5).normalize().cross(start).normalize();
    span = 100 + rnd() * 60;
    life = span;
  };
  return {
    mesh,
    update(dt, starDir, gain) {
      t += dt;
      uniforms.uTime.value = t;
      if (life <= 0) {
        wait -= dt;
        if (wait <= 0) arm();
        mesh.visible = false;
        return;
      }
      life -= dt;
      if (life <= 0) { wait = cometWait(false, rnd()); mesh.visible = false; return; }
      const k = 1 - life / span;
      // About twenty degrees over the pass.
      q.setFromAxisAngle(axis, k * 0.35);
      dir.copy(start).applyQuaternion(q);
      // The tail points from the star, flattened onto the sky at the head.
      tail.copy(dir).sub(starDir);
      tail.addScaledVector(dir, -tail.dot(dir));
      if (tail.lengthSq() < 1e-6) tail.set(1, 0, 0).addScaledVector(dir, -dir.x);
      tail.normalize();
      side.crossVectors(dir, tail);
      m.makeBasis(tail, side, dir);
      mesh.quaternion.setFromRotationMatrix(m);
      mesh.position.copy(dir).multiplyScalar(dist);
      const len = dist * 0.42;
      mesh.scale.set(len, len * 0.5, 1);
      const fade = Math.min(1, k * 8, (1 - k) * 8);
      uniforms.uGain.value = gain * fade;
      mesh.visible = gain * fade > 0.002;
    },
    dispose() {
      geom.dispose();
      mat.dispose();
    },
  };
}
