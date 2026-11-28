// What the hull reflects in flight, baked from where the ship is: the stock
// dark sky with its galaxy band and nebula glows (ship-mesh's
// shipEnvironment), plus the Sun as a warm glow that grows as the ship
// closes on it, and the nearest world as a disc of its own colour, lit from
// the Sun's side, filling as much of the sky as it really does. So a hull
// over the Earth's day side takes a blue-white sheen from below, and one
// over its night side does not.
//
// Baked rarely, never per frame: one sphere drawn into a 256² cube, then
// prefiltered into a target that is reused, at the stock map's size so a
// material that had the stock one keeps its program. A bake only happens
// when the nearest world, its size on the sky or the Sun's direction has
// moved enough to see, and at most once a second.

import * as THREE from 'three';

/** A world's colour as the hull would see it: its albedo in the round. */
export function bodyTint(id: string): [number, number, number] {
  switch (id) {
    case 'earth': return [0.3, 0.42, 0.62];
    case 'moon': return [0.42, 0.41, 0.4];
    case 'mars': return [0.62, 0.34, 0.2];
    case 'venus': return [0.78, 0.7, 0.52];
    case 'mercury': return [0.45, 0.43, 0.41];
    case 'jupiter': return [0.66, 0.56, 0.44];
    case 'saturn': return [0.72, 0.64, 0.46];
    case 'uranus': return [0.5, 0.7, 0.74];
    case 'neptune': return [0.28, 0.42, 0.72];
    case 'sun': return [0, 0, 0];
    default: return [0.4, 0.38, 0.36];
  }
}

const ENV_FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 uSunDir; uniform float uSunGlow;
  uniform vec3 uBodyDir; uniform float uBodyDist; uniform vec3 uBodyTint; uniform float uBodyOn;
  float blob(vec3 d, vec3 c, float w) { return pow(max(0.0, dot(d, normalize(c))), w); }
  void main() {
    vec3 d = normalize(vDir);
    vec3 col = mix(vec3(0.012, 0.014, 0.022), vec3(0.09, 0.11, 0.17), smoothstep(-0.3, 1.0, d.y));
    col += vec3(0.22, 0.2, 0.18) * exp(-pow(d.y * 7.0 + d.x * 1.5, 2.0));
    col += vec3(0.16, 0.3, 0.62) * blob(d, vec3(0.7, 0.35, -0.6), 6.0);
    col += vec3(0.5, 0.26, 0.12) * blob(d, vec3(-0.8, -0.1, 0.55), 8.0);
    col += vec3(0.35, 0.38, 0.42) * blob(d, vec3(0.0, 1.0, 0.0), 3.0) * 0.6;
    // The Sun: a wide warm glow, no disc (the light itself makes the highlight).
    col += vec3(1.0, 0.86, 0.66) * pow(max(0.0, dot(d, uSunDir)), 24.0) * uSunGlow;
    // The nearest world, in units of its radius: a ray from the ship against its sphere.
    if (uBodyOn > 0.5) {
      vec3 c = uBodyDir * uBodyDist;
      float b = dot(d, c);
      float h = b * b - (dot(c, c) - 1.0);
      if (b > 0.0 && h > 0.0) {
        vec3 n = normalize(d * (b - sqrt(h)) - c);
        float lit = max(0.0, dot(n, uSunDir));
        float rim = pow(1.0 - max(0.0, dot(n, -d)), 3.0);
        col = uBodyTint * (0.02 + 0.9 * lit) + uBodyTint * rim * lit * 0.6;
      }
    }
    gl_FragColor = vec4(col, 1.0);
  }`;

export interface SpaceEnvBody {
  id: string;
  position: THREE.Vector3;
  radius: number;
}

export interface SpaceEnv {
  readonly texture: THREE.Texture;
  /** Bake again if the view has moved on (see the head of the file). Returns whether it did. */
  update: (now: number, ship: THREE.Vector3, sun: THREE.Vector3, sunRadius: number, body: SpaceEnvBody | null) => boolean;
  dispose: () => void;
}

const _sun = new THREE.Vector3();
const _body = new THREE.Vector3();

export function makeSpaceEnvironment(renderer: THREE.WebGLRenderer): SpaceEnv {
  const scene = new THREE.Scene();
  const geom = new THREE.SphereGeometry(10, 48, 24);
  const uniforms = {
    uSunDir: { value: new THREE.Vector3(1, 0, 0) }, uSunGlow: { value: 0 },
    uBodyDir: { value: new THREE.Vector3(0, -1, 0) }, uBodyDist: { value: 4 }, uBodyTint: { value: new THREE.Vector3() }, uBodyOn: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms,
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: ENV_FRAG,
  });
  scene.add(new THREE.Mesh(geom, mat));
  const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(0.1, 100, cubeRT);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let target: THREE.WebGLRenderTarget | null = null;
  const bake = () => {
    cubeCam.update(renderer, scene);
    target = pmrem.fromCubemap(cubeRT.texture, target);
  };
  bake();
  let lastBake = -Infinity;
  let bakedId = '';
  const bakedSun = new THREE.Vector3();
  const bakedBody = new THREE.Vector3();
  let bakedDist = 0;
  let bakedGlow = 0;
  return {
    get texture() { return target!.texture; },
    update(now, ship, sun, sunRadius, body) {
      if (now - lastBake < 1000) return false;
      _sun.copy(sun).sub(ship);
      const sunDist = Math.max(1e-6, _sun.length());
      _sun.divideScalar(sunDist);
      // Brighter as the Sun grows on the sky: its angular size, squared.
      const glow = THREE.MathUtils.clamp(Math.pow((sunRadius / sunDist) / 0.0047, 2) * 0.35, 0.05, 3);
      const id = body ? body.id : '';
      let dist = 0;
      if (body) {
        _body.copy(body.position).sub(ship);
        dist = Math.max(1.0005, _body.length() / Math.max(1e-6, body.radius));
        _body.normalize();
      }
      const moved = id !== bakedId
        || _sun.dot(bakedSun) < 0.9986
        || Math.abs(glow - bakedGlow) > bakedGlow * 0.15 + 0.01
        || (body && (_body.dot(bakedBody) < 0.9986 || Math.abs(dist - bakedDist) > bakedDist * 0.08));
      if (!moved) return false;
      lastBake = now;
      bakedId = id;
      bakedSun.copy(_sun);
      bakedBody.copy(_body);
      bakedDist = dist;
      bakedGlow = glow;
      uniforms.uSunDir.value.copy(_sun);
      uniforms.uSunGlow.value = glow;
      uniforms.uBodyOn.value = body && body.id !== 'sun' ? 1 : 0;
      if (body) {
        uniforms.uBodyDir.value.copy(_body);
        uniforms.uBodyDist.value = dist;
        uniforms.uBodyTint.value.fromArray(bodyTint(body.id));
      }
      bake();
      return true;
    },
    dispose() {
      target?.dispose();
      cubeRT.dispose();
      pmrem.dispose();
      geom.dispose();
      mat.dispose();
    },
  };
}
