// The passes that read the scene's depth, both chains: ambient occlusion
// on the surfaces, camera motion blur in flight, and depth of field for
// photo mode. They sit straight after the Render step, before the Sun
// passes and bloom, while the depth the scene was drawn with is still the
// one on the composer's read target (`syncDepthTextures` gives both targets
// a depth texture when a preset wants these; the MSAA resolve blits the
// depth into it with the colour). Each draws only what it reads from its
// own targets and the read buffer, so none of them samples a texture it is
// drawing into.
//
// The AO is depth-only: normals come from the depth's own derivatives, so
// there is no second draw of the scene (three's GTAOPass and SAOPass each
// draw it again for normals, and GTAOPass adds a 16-tap denoise and a
// full-screen copy). It runs at the preset's scale into one small target,
// and a 3×3 depth-aware blur folds it into the colour on the way through.

import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { DOF_DEFAULT, type DofSettings } from '@/lib/solar-system/post-look';

const VERTEX = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Give the composer's two targets a depth texture, or take it away. Each
 *  one changed is dropped and comes back on the next frame. */
export function syncDepthTextures(composer: EffectComposer, want: boolean): boolean {
  let changed = false;
  for (const rt of [composer.renderTarget1, composer.renderTarget2]) {
    if (!!rt.depthTexture === want) continue;
    if (want) {
      const d = new THREE.DepthTexture(rt.width, rt.height);
      d.name = 'Composer.depth';
      rt.depthTexture = d;
    } else {
      rt.depthTexture?.dispose();
      rt.depthTexture = null;
    }
    rt.dispose();
    changed = true;
  }
  return changed;
}

/* ─────────────────────────────── ambient occlusion ─────────────────────────────── */

const AO_FRAG = /* glsl */ `
  #include <packing>
  uniform sampler2D tDepth; uniform mat4 uInvProj; uniform float uProjY; uniform float uAspect;
  uniform vec2 uDepthSize; uniform float uRadius; uniform float uFadeNear; uniform float uFadeFar; uniform float uStrength;
  varying vec2 vUv;
  vec3 viewPos(vec2 uv, float d) {
    vec4 p = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }
  void main() {
    float d = texture2D(tDepth, vUv).x;
    vec3 P = viewPos(vUv, d);
    // Before any branch: the derivatives need the whole quad.
    vec3 N = normalize(cross(dFdx(P), dFdy(P)));
    float dist = -P.z;
    if (d >= 0.999999 || dist > uFadeFar) { gl_FragColor = vec4(1.0, dist, 0.0, 1.0); return; }
    // The radius in metres, on the screen at this depth, capped so a wall
    // at the visor does not sample the whole frame.
    float r = min(uRadius * uProjY * 0.5 / dist, 0.1);
    float ang = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float occ = 0.0;
    float r2 = uRadius * uRadius;
    for (int i = 0; i < SAMPLES; i++) {
      // Denser near the pixel: the contact is what reads.
      float t = (float(i) + 0.5) / float(SAMPLES);
      t *= t;
      float a = ang + float(i) * 2.3999632;
      // On a texel centre, so the depth read and the position agree: off
      // it, a sloped floor reads as occluding itself.
      vec2 suv = (floor((vUv + vec2(cos(a) / uAspect, sin(a)) * r * t) * uDepthSize) + 0.5) / uDepthSize;
      vec3 S = viewPos(suv, texture2D(tDepth, suv).x);
      vec3 v = S - P;
      float vv = dot(v, v);
      occ += max(0.0, dot(v, N) * inversesqrt(vv + 1e-6) - 0.15) * max(0.0, 1.0 - vv / r2);
    }
    float ao = clamp(1.0 - occ / float(SAMPLES) * uStrength, 0.0, 1.0);
    ao = mix(ao, 1.0, smoothstep(uFadeNear, uFadeFar, dist));
    gl_FragColor = vec4(ao, dist, 0.0, 1.0);
  }`;

const AO_COMPOSITE_FRAG = /* glsl */ `
  #include <packing>
  uniform sampler2D tDiffuse; uniform sampler2D tAO; uniform sampler2D tDepth;
  uniform vec2 uAOTexel; uniform float uIntensity; uniform float uNear; uniform float uFar;
  varying vec2 vUv;
  void main() {
    vec4 col = texture2D(tDiffuse, vUv);
    float dist = -perspectiveDepthToViewZ(texture2D(tDepth, vUv).x, uNear, uFar);
    float sum = 0.0; float wsum = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 s = texture2D(tAO, vUv + vec2(float(x), float(y)) * uAOTexel).rg;
      float w = exp(-abs(s.g - dist) / (dist * 0.04 + 0.04));
      sum += s.r * w; wsum += w;
    }
    float ao = wsum > 1e-4 ? sum / wsum : 1.0;
    gl_FragColor = vec4(col.rgb * mix(1.0, ao, uIntensity), col.a);
  }`;

/** AO samples by render scale: more where there are fewer pixels to pay for. */
export function aoSamples(scale: number): number {
  return scale >= 1 ? 14 : 10;
}

/** Depth-only ambient occlusion, tuned in metres: a contact shadow under a
 *  boot, a rock, a wheel, the foot of a wall, gone by a hundred metres. */
export class AOPass extends Pass {
  private scale: number;
  private readonly rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
  readonly aoMaterial: THREE.ShaderMaterial;
  readonly compositeMaterial: THREE.ShaderMaterial;
  private readonly quad: FullScreenQuad;
  private width = 1;
  private height = 1;

  constructor(public camera: THREE.PerspectiveCamera, scale: number) {
    super();
    this.scale = scale;
    this.rt.texture.name = 'AOPass.ao';
    this.aoMaterial = new THREE.ShaderMaterial({
      name: 'SceneAO',
      defines: { SAMPLES: aoSamples(scale) },
      uniforms: {
        tDepth: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uProjY: { value: 1 }, uAspect: { value: 1 },
        uDepthSize: { value: new THREE.Vector2(1, 1) }, uRadius: { value: 0.9 }, uFadeNear: { value: 45 }, uFadeFar: { value: 110 }, uStrength: { value: 2.6 },
      },
      vertexShader: VERTEX, fragmentShader: AO_FRAG, depthTest: false, depthWrite: false,
    });
    this.compositeMaterial = new THREE.ShaderMaterial({
      name: 'SceneAOComposite',
      uniforms: {
        tDiffuse: { value: null }, tAO: { value: this.rt.texture }, tDepth: { value: null },
        uAOTexel: { value: new THREE.Vector2(1, 1) }, uIntensity: { value: 0.85 }, uNear: { value: 0.1 }, uFar: { value: 1000 },
      },
      vertexShader: VERTEX, fragmentShader: AO_COMPOSITE_FRAG, depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.aoMaterial);
  }

  setScale(scale: number) {
    if (scale === this.scale) return;
    this.scale = scale;
    const n = aoSamples(scale);
    if (this.aoMaterial.defines.SAMPLES !== n) { this.aoMaterial.defines.SAMPLES = n; this.aoMaterial.needsUpdate = true; }
    this.setSize(this.width, this.height);
  }

  get renderScale() { return this.scale; }

  override setSize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    // The target is only allocated once the pass draws.
    const w = Math.max(1, Math.round(this.width * this.scale));
    const h = Math.max(1, Math.round(this.height * this.scale));
    this.rt.setSize(w, h);
    this.compositeMaterial.uniforms.uAOTexel.value.set(1 / w, 1 / h);
    this.aoMaterial.uniforms.uAspect.value = this.width / this.height;
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const depth = readBuffer.depthTexture;
    // No depth on the target (the preset changed this frame): pass through.
    this.needsSwap = !!depth;
    if (!depth) return;
    const cam = this.camera;
    const au = this.aoMaterial.uniforms;
    au.tDepth.value = depth;
    au.uDepthSize.value.set(readBuffer.width, readBuffer.height);
    au.uInvProj.value.copy(cam.projectionMatrixInverse);
    au.uProjY.value = cam.projectionMatrix.elements[5];
    const cu = this.compositeMaterial.uniforms;
    cu.tDiffuse.value = readBuffer.texture;
    cu.tDepth.value = depth;
    cu.uNear.value = cam.near;
    cu.uFar.value = cam.far;
    this.quad.material = this.aoMaterial;
    renderer.setRenderTarget(this.rt);
    this.quad.render(renderer);
    this.quad.material = this.compositeMaterial;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  override dispose() {
    this.rt.dispose();
    this.aoMaterial.dispose();
    this.compositeMaterial.dispose();
    this.quad.dispose();
  }
}

/* ─────────────────────────────── motion blur ─────────────────────────────── */

const MOTION_FRAG = /* glsl */ `
  #include <packing>
  uniform sampler2D tDiffuse; uniform sampler2D tDepth;
  uniform mat4 uInvViewProj; uniform mat4 uPrevViewProj;
  uniform float uShutter; uniform float uRadial; uniform float uMaxLen; uniform float uNear; uniform float uFar; uniform float uKeep;
  varying vec2 vUv;
  float keep(float d) {
    float dist = -perspectiveDepthToViewZ(d, uNear, uFar);
    return smoothstep(uKeep, uKeep * 2.5, dist);
  }
  void main() {
    float d = texture2D(tDepth, vUv).x;
    // Where this pixel's point was on last frame's glass.
    vec4 w = uInvViewProj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    w /= w.w;
    vec4 pc = uPrevViewProj * w;
    vec2 vel = (vUv - (pc.xy / pc.w * 0.5 + 0.5)) * uShutter;
    // A cut or a jump is not motion.
    if (pc.w <= 0.0 || dot(vel, vel) > 0.04 * uShutter * uShutter) vel = vec2(0.0);
    // The speed itself: everything streams out from the centre of the glass.
    vel += (vUv - 0.5) * uRadial;
    // The ship and whatever is beside it ride with the camera: kept sharp.
    vel *= keep(d);
    float len = length(vel);
    if (len > uMaxLen) vel *= uMaxLen / len;
    vec3 base = texture2D(tDiffuse, vUv).rgb;
    if (len < 0.0006) { gl_FragColor = vec4(base, 1.0); return; }
    float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
    vec3 acc = base; float wsum = 1.0;
    for (int i = 1; i < SAMPLES; i++) {
      float t = (float(i) + jit) / float(SAMPLES) - 0.5;
      vec2 s = vUv - vel * t;
      // Taps that land on the ship do not smear it into the stars.
      float wt = keep(texture2D(tDepth, s).x);
      acc += texture2D(tDiffuse, s).rgb * wt; wsum += wt;
    }
    gl_FragColor = vec4(acc / wsum, 1.0);
  }`;

/** Flight's motion blur: the camera's own motion reprojected per pixel from
 *  the depth and last frame's view-projection, plus a radial streak that
 *  grows with the speed. The ship and what is beside it stay sharp; a frame
 *  where nothing is moving draws nothing. */
export class MotionBlurPass extends Pass {
  readonly material: THREE.ShaderMaterial;
  private readonly quad: FullScreenQuad;
  private readonly viewProj = new THREE.Matrix4();
  private readonly prevViewProj = new THREE.Matrix4();
  private readonly prevQuat = new THREE.Quaternion();
  private readonly prevPos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly pos = new THREE.Vector3();
  private has = false;
  private feel = 0;
  private feelTarget = 0;
  private active = false;
  private keepDist = 1;
  private warmed = false;

  constructor(public camera: THREE.PerspectiveCamera, samples = 8) {
    super();
    this.material = new THREE.ShaderMaterial({
      name: 'MotionBlur',
      defines: { SAMPLES: samples },
      uniforms: {
        tDiffuse: { value: null }, tDepth: { value: null },
        uInvViewProj: { value: new THREE.Matrix4() }, uPrevViewProj: { value: this.prevViewProj },
        uShutter: { value: 0.5 }, uRadial: { value: 0 }, uMaxLen: { value: 0.035 },
        uNear: { value: 0.1 }, uFar: { value: 1000 }, uKeep: { value: 1 },
      },
      vertexShader: VERTEX, fragmentShader: MOTION_FRAG, depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  /** `feel` 0…1 (post-look's motionFeel), whether the flight camera is the
   *  one drawing (the orrery's own camera is not blurred), and the distance
   *  inside which everything rides with the camera. */
  setMotion(feel: number, active: boolean, keep: number) {
    this.feelTarget = active ? THREE.MathUtils.clamp(feel, 0, 1) : 0;
    this.active = active;
    if (keep > 0 && Number.isFinite(keep)) this.keepDist = keep;
  }

  setSamples(n: number) {
    if (this.material.defines.SAMPLES === n) return;
    this.material.defines.SAMPLES = n;
    this.material.needsUpdate = true;
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, deltaTime: number) {
    const cam = this.camera;
    this.feel += (this.feelTarget - this.feel) * (1 - Math.exp(-(deltaTime || 0) * 3));
    this.viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    cam.getWorldQuaternion(this.quat);
    const turn = this.has ? 2 * Math.acos(Math.min(1, Math.abs(this.quat.dot(this.prevQuat)))) : 0;
    this.pos.setFromMatrixPosition(cam.matrixWorld);
    const moved = this.has ? this.pos.distanceTo(this.prevPos) : 0;
    const depth = readBuffer.depthTexture;
    // A still camera, a paused frame, a cut (a quarter turn in one frame)
    // or no depth: nothing to draw. The first frame draws so it compiles.
    const draw = !this.warmed || (!!depth && this.active && this.has && deltaTime > 0 && turn < 0.6
      && (turn > 0.0015 || this.feel > 0.01 || moved > this.keepDist * 0.02));
    this.warmed = true;
    this.needsSwap = draw && !!depth;
    if (this.needsSwap) {
      const u = this.material.uniforms;
      u.tDiffuse.value = readBuffer.texture;
      u.tDepth.value = depth;
      u.uInvViewProj.value.copy(this.viewProj).invert();
      u.uRadial.value = 0.045 * this.feel * this.feel;
      u.uNear.value = cam.near;
      u.uFar.value = cam.far;
      u.uKeep.value = this.keepDist;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      this.quad.render(renderer);
    }
    this.prevViewProj.copy(this.viewProj);
    this.prevQuat.copy(this.quat);
    this.prevPos.copy(this.pos);
    this.has = true;
  }

  /** The eased speed feel, for tests and the overlay. */
  get speedFeel() { return this.feel; }

  override dispose() {
    this.material.dispose();
    this.quad.dispose();
  }
}

/* ─────────────────────────────── depth of field ─────────────────────────────── */

/** three's BokehPass, made only when photo mode first asks for it. It draws
 *  its own depth of the scene (a second draw: only while it is on), with
 *  the background taken out so a clear colour does not read as depth. */
class DofPass extends BokehPass {
  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, s: DofSettings) {
    super(scene, camera, { focus: s.focus, aperture: s.aperture, maxblur: s.maxBlur });
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, deltaTime: number, maskActive: boolean) {
    const bg = this.scene.background;
    this.scene.background = null;
    const u = this.materialBokeh.uniforms;
    const cam = this.camera as THREE.PerspectiveCamera;
    u.aspect.value = cam.aspect;
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    this.scene.background = bg;
  }
}

export interface DofHandle {
  /** Merge a request (see post-look's mergeDof) and apply it. */
  apply: (s: DofSettings) => void;
  /** Draw a different scene through it (the Moon's Backrooms). */
  setScene: (scene: THREE.Scene) => void;
  readonly settings: DofSettings;
  readonly pass: Pass | null;
  dispose: () => void;
}

/** Depth of field for a composer: nothing exists until it is first enabled;
 *  then the pass goes in at `index` (straight after the scene passes) and
 *  is only switched on and off from there. */
export function makeDof(composer: EffectComposer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, index: number): DofHandle {
  let settings: DofSettings = { ...DOF_DEFAULT };
  let pass: DofPass | null = null;
  let currentScene = scene;
  return {
    apply(s) {
      settings = { ...s };
      if (s.enabled && !pass) {
        pass = new DofPass(currentScene, camera, s);
        // The composer sizes it as it goes in.
        composer.insertPass(pass, index);
      }
      if (!pass) return;
      pass.enabled = s.enabled;
      const u = pass.materialBokeh.uniforms;
      u.focus.value = s.focus;
      u.aperture.value = s.aperture;
      u.maxblur.value = s.maxBlur;
    },
    setScene(next) { currentScene = next; if (pass) pass.scene = next; },
    get settings() { return settings; },
    get pass() { return pass; },
    dispose() { pass?.dispose(); },
  };
}
