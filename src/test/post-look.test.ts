import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { QUALITY_LEVELS, qualityProfile, type QualityProfile } from '@/game/quality';
import {
  applyOverride, blendLook, chainBudget, copyLook, DOF_DEFAULT, lensForQuality, LOOKS, lookSceneForWorld, makeLook,
  makeLookControl, mergeDof, motionFeel, sceneLook, toneMappingOf, type Look,
} from '@/lib/solar-system/post-look';
import { makeGradePass } from '@/lib/solar-system/post-flare';
import { makePostFx } from '@/lib/solar-system/post-processing';
import { makeMoonPost } from '@/lib/solar-system/moon-post';
import { aoSamples, AOPass, MotionBlurPass } from '@/lib/solar-system/post-scene';

/** The grade's arithmetic on one display value, as the shader does it. */
function graded(l: Look, v: [number, number, number]): [number, number, number] {
  const c = v.map((x, i) => {
    let y = (x - 0.5) * l.contrast + 0.5;
    y = Math.max(y * l.gain[i] + l.lift[i], 0);
    return Math.pow(y, 1 / l.gamma[i]);
  });
  let lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const sw = THREE.MathUtils.smoothstep(lum, 0, 0.06) * (1 - THREE.MathUtils.smoothstep(lum, 0.06, 0.5));
  const hw = THREE.MathUtils.smoothstep(lum, 0.35, 0.8) * (1 - THREE.MathUtils.smoothstep(lum, 0.85, 1));
  for (let i = 0; i < 3; i++) c[i] += (l.shadowTint[i] * sw + l.highlightTint[i] * hw) * l.split;
  lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return c.map((x) => Math.min(1, Math.max(0, lum + (x - lum) * l.saturation))) as [number, number, number];
}

/** A renderer that answers what the chains ask while they are built: no GL behind it. */
function fakeRenderer(): THREE.WebGLRenderer {
  return {
    getSize: (v: THREE.Vector2) => v.set(800, 450),
    getPixelRatio: () => 1,
    capabilities: { maxSamples: 4 },
    toneMapping: THREE.ACESFilmicToneMapping,
    toneMappingExposure: 1,
  } as unknown as THREE.WebGLRenderer;
}

const camera = () => new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000);

describe('the looks', () => {
  it('every preset keeps a white white and a black near black: no filter-app crush or wash', () => {
    for (const [name, l] of Object.entries(LOOKS)) {
      const w = graded(l, [1, 1, 1]);
      expect(Math.min(...w), name).toBeGreaterThan(0.95);
      const k = graded(l, [0, 0, 0]);
      expect(Math.max(...k), name).toBeLessThan(0.06);
      // Mid grey stays mid: the grade shapes, the exposure is the tone map's.
      const g = graded(l, [0.5, 0.5, 0.5]);
      const lum = 0.2126 * g[0] + 0.7152 * g[1] + 0.0722 * g[2];
      expect(lum, name).toBeGreaterThan(0.42);
      expect(lum, name).toBeLessThan(0.6);
    }
  });

  it('teal and orange: the shadows lean cool and the highlights warm, everywhere but Mars at dusk', () => {
    for (const [name, l] of Object.entries(LOOKS)) {
      const sh = graded(l, [0.12, 0.12, 0.12]);
      expect(sh[2], name).toBeGreaterThan(sh[0]);
      if (name === 'marsDusk' || name === 'earthNight') continue;
      const hi = graded(l, [0.62, 0.62, 0.62]);
      expect(hi[0], name).toBeGreaterThan(hi[2]);
    }
    // A Martian sunset is blue around the Sun.
    const d = graded(LOOKS.marsDusk, [0.62, 0.62, 0.62]);
    expect(d[2]).toBeGreaterThan(d[0]);
  });

  it('space and the Moon keep ACES, the lit atmospheres take AgX, one curve per scene', () => {
    expect(LOOKS.space.tone).toBe('aces');
    expect(LOOKS.moon.tone).toBe('aces');
    for (const k of ['earthDay', 'earthGolden', 'earthNight', 'mars', 'marsDusk', 'giant'] as const) expect(LOOKS[k].tone).toBe('agx');
    expect(toneMappingOf('agx')).toBe(THREE.AgXToneMapping);
    expect(toneMappingOf('aces')).toBe(THREE.ACESFilmicToneMapping);
    expect(toneMappingOf('neutral')).toBe(THREE.NeutralToneMapping);
  });

  it('the worlds find their look by id', () => {
    expect(lookSceneForWorld('earth')).toBe('earth');
    expect(lookSceneForWorld('mars')).toBe('mars');
    expect(lookSceneForWorld('saturn')).toBe('giant');
    expect(lookSceneForWorld('proximaB')).toBe('world');
  });

  it('the Earth runs day → golden hour → night with the key light; Mars goes blue at dusk', () => {
    const out = makeLook();
    expect(sceneLook('earth', 0.8, 1, out).gain).toEqual(LOOKS.earthDay.gain);
    sceneLook('earth', 0.02, 1, out);
    expect(out.gain[0]).toBeCloseTo(LOOKS.earthGolden.gain[0]);
    sceneLook('earth', 0.15, 1, out);
    expect(out.highlightTint[0]).toBeGreaterThan(LOOKS.earthDay.highlightTint[0]);
    expect(out.highlightTint[0]).toBeLessThan(LOOKS.earthGolden.highlightTint[0]);
    // The Moon as the key light: night.
    sceneLook('earth', 0.6, 0.1, out);
    expect(out.saturation).toBeCloseTo(LOOKS.earthNight.saturation);
    sceneLook('mars', 0.03, 1, out);
    expect(out.gain[2]).toBeCloseTo(LOOKS.marsDusk.gain[2]);
  });

  it('a blend writes in place without touching its sources, and keeps one tone curve', () => {
    const a = copyLook(LOOKS.space, makeLook());
    const before = JSON.stringify(LOOKS.earthDay);
    blendLook(a, LOOKS.earthDay, 0.25, a);
    expect(JSON.stringify(LOOKS.earthDay)).toBe(before);
    expect(a.tone).toBe('aces');
    expect(a.contrast).toBeCloseTo(LOOKS.space.contrast + (LOOKS.earthDay.contrast - LOOKS.space.contrast) * 0.25);
  });

  it('overrides take numbers and three-vectors and ignore anything else', () => {
    const l = copyLook(LOOKS.space, makeLook());
    applyOverride({ ev: 0.5, tone: 'neutral', gain: [1.1, 1, 0.9], contrast: Number.NaN, lift: [1, 2] as unknown as [number, number, number], tone2: 1 } as never, l);
    expect(l.ev).toBe(0.5);
    expect(l.tone).toBe('neutral');
    expect(l.gain).toEqual([1.1, 1, 0.9]);
    expect(l.contrast).toBe(LOOKS.space.contrast);
    expect(l.lift).toEqual(LOOKS.space.lift);
    expect(applyOverride(null, l)).toBe(l);
  });

  it('the lens is off on performance, light on balanced, whole from high; sharpening is ultra\'s', () => {
    const per = (lv: Parameters<typeof qualityProfile>[0]) => lensForQuality(qualityProfile(lv), copyLook(LOOKS.space, makeLook()));
    expect(per('performance')).toMatchObject({ vignette: 0, grain: 0, dirt: 0, streak: 0, chroma: 0, sharpen: 0 });
    const b = per('balanced');
    expect(b.vignette).toBeGreaterThan(0);
    expect(b.dirt).toBeGreaterThan(0);
    expect(b).toMatchObject({ streak: 0, chroma: 0, sharpen: 0 });
    const h = per('high');
    expect(h.streak).toBeGreaterThan(0);
    expect(h.chroma).toBeGreaterThan(0);
    expect(h.sharpen).toBe(0);
    expect(per('ultra').sharpen).toBeGreaterThan(0);
  });
});

describe('the look control', () => {
  it('compiles the bare grade on performance and the whole lens on ultra, and resolves only when something moved', () => {
    const g = makeGradePass(true);
    let writes = 0;
    const sink = { setLens: g.setLens, setValues: (v: Look) => { writes++; g.setValues(v); } };
    const c = makeLookControl(sink, 'space', qualityProfile('performance'), false);
    c.update();
    expect(g.pass.lens).toBe('000000');
    expect(Object.keys(g.pass.material.defines)).toEqual([]);
    c.update(); c.update();
    expect(writes).toBe(1);
    c.setQuality(qualityProfile('ultra'));
    c.update();
    expect(g.pass.lens).toBe('111111');
    expect(g.pass.material.defines).toMatchObject({ CHROMA: '', SHARPEN: '', LENS: '', STREAK: '', VIGNETTE: '', GRAIN: '' });
    // No bloom, nothing to light the dirt with.
    c.setBloom(false);
    c.update();
    expect(g.pass.lens).toBe('110011');
    g.dispose();
  });

  it('on the surfaces the film pass keeps the grain and the vignette; photo mode can still ask for any of it on a phone', () => {
    const g = makeGradePass(true);
    const c = makeLookControl(g, 'moon', qualityProfile('ultra'), true);
    c.update();
    expect(g.pass.lens).toBe('111100');
    c.setQuality(qualityProfile('performance'));
    c.update();
    expect(g.pass.lens).toBe('000000');
    c.setOverride({ chroma: 0.01 });
    c.setOverride({ saturation: 0 });
    const l = c.update();
    expect(g.pass.lens).toBe('100000');
    expect(l.saturation).toBe(0);
    expect(l.chroma).toBe(0.01);
    c.setOverride(null);
    expect(c.update().saturation).toBe(LOOKS.moon.saturation);
    g.dispose();
  });

  it('the Sun only re-resolves a scene whose look follows it', () => {
    let writes = 0;
    const g = makeGradePass(true);
    const c = makeLookControl({ setLens: g.setLens, setValues: () => { writes++; } }, 'moon', qualityProfile('high'), true);
    c.update();
    c.setSun(0.1, 1); c.update();
    expect(writes).toBe(1);
    c.setScene('earth'); c.update();
    c.setSun(0.05, 1); c.update();
    expect(writes).toBe(3);
    g.dispose();
  });
});

describe('depth of field and motion', () => {
  it('merges partial requests and refuses nonsense', () => {
    expect(DOF_DEFAULT.enabled).toBe(false);
    const a = mergeDof(DOF_DEFAULT, { enabled: true, focus: 4 });
    expect(a).toEqual({ ...DOF_DEFAULT, enabled: true, focus: 4 });
    expect(mergeDof(a, { focus: -1, aperture: Number.NaN, maxBlur: 1 })).toEqual({ ...a, maxBlur: 0.05 });
    expect(mergeDof(a, null)).toEqual(a);
  });

  it('the speed blur is nothing in cruise, builds through fast, most in ultra and the jump', () => {
    expect(motionFeel('cruise', 1, true)).toBe(0);
    expect(motionFeel('fast', 0.1, false)).toBe(0);
    expect(motionFeel('fast', 1, false)).toBeCloseTo(0.5);
    expect(motionFeel('ultra', 1, false)).toBeGreaterThan(motionFeel('fast', 1, false));
    expect(motionFeel('jump', 1, true)).toBe(1);
  });

  it('the motion blur draws nothing while the camera is still, and on a cut', () => {
    const cam = camera();
    const p = new MotionBlurPass(cam);
    const targets: unknown[] = [];
    const renderer = { setRenderTarget: (t: unknown) => targets.push(t), render: () => undefined } as unknown as THREE.WebGLRenderer;
    const read = new THREE.WebGLRenderTarget(4, 4, { depthTexture: new THREE.DepthTexture(4, 4) });
    const write = new THREE.WebGLRenderTarget(4, 4);
    p.setMotion(0, true, 1);
    p.render(renderer, write, read, 0.016); // the warm-up frame draws
    expect(p.needsSwap).toBe(true);
    p.render(renderer, write, read, 0.016);
    expect(p.needsSwap).toBe(false);
    cam.rotation.y = 0.02; cam.updateMatrixWorld();
    p.render(renderer, write, read, 0.016);
    expect(p.needsSwap).toBe(true);
    cam.rotation.y = 1.5; cam.updateMatrixWorld();
    p.render(renderer, write, read, 0.016);
    expect(p.needsSwap).toBe(false);
    // Not the flight camera: never.
    p.setMotion(1, false, 1);
    cam.rotation.y = 1.52; cam.updateMatrixWorld();
    p.render(renderer, write, read, 0.016);
    expect(p.needsSwap).toBe(false);
    p.dispose();
  });

  it('the AO passes through untouched when the target carries no depth, and sizes its own target by the preset', () => {
    const a = new AOPass(camera(), 0.5);
    a.setSize(800, 400);
    const renderer = { setRenderTarget: () => undefined, render: () => undefined } as unknown as THREE.WebGLRenderer;
    a.render(renderer, new THREE.WebGLRenderTarget(4, 4), new THREE.WebGLRenderTarget(4, 4));
    expect(a.needsSwap).toBe(false);
    expect(a.compositeMaterial.uniforms.uAOTexel.value.x).toBeCloseTo(1 / 400);
    a.setScale(1);
    expect(a.compositeMaterial.uniforms.uAOTexel.value.x).toBeCloseTo(1 / 800);
    expect(a.aoMaterial.defines.SAMPLES).toBe(aoSamples(1));
    a.dispose();
  });
});

describe('the chains', () => {
  it('flight: setLook and setDof are safe before the first frame, between presets and after disposal', () => {
    const r = fakeRenderer();
    const fx = makePostFx(r, new THREE.Scene(), camera(), qualityProfile('performance'));
    fx.setLook({ ev: -1, tone: 'neutral' });
    expect(fx.look().ev).toBe(-1);
    expect(fx.dof().enabled).toBe(false);
    fx.setDof({ enabled: true, focus: 3 });
    expect(fx.dof()).toMatchObject({ enabled: true, focus: 3 });
    for (const lv of QUALITY_LEVELS) fx.setQuality(qualityProfile(lv));
    fx.setDof({ enabled: false });
    fx.setDof(null);
    fx.setLook(null);
    expect(fx.look().ev).toBe(LOOKS.space.ev);
    fx.setMotion(1, true, 2);
    fx.dispose();
    fx.setLook({ saturation: 0 });
    fx.setDof({ enabled: true });
  });

  it('surfaces: the same, with the look following the world and its Sun', () => {
    const r = fakeRenderer();
    const post = makeMoonPost(r, new THREE.Scene(), camera(), qualityProfile('ultra'), 'earth');
    post.setDof({ enabled: true, aperture: 0.004 });
    post.setSunLight(0.02, 1);
    expect(post.look().tone).toBe('agx');
    expect(post.look().gain[2]).toBeCloseTo(LOOKS.earthGolden.gain[2]);
    post.setLookScene('moon');
    expect(post.look().tone).toBe('aces');
    for (const lv of [...QUALITY_LEVELS].reverse()) post.setQuality(qualityProfile(lv));
    post.setLook({ vignette: 0.5 });
    post.dispose();
    post.setDof({ enabled: false });
  });

  it('performance adds no pass and no memory: what it costs is what the chain cost before the new flags', () => {
    const off = (q: QualityProfile): QualityProfile => ({ ...q, ao: 0, motionBlur: false, lensFx: 0, chroma: false, sharpen: false, ibl: false });
    const p = qualityProfile('performance');
    for (const kind of ['flight', 'surface'] as const) {
      expect(chainBudget(p, kind, 1920, 1080)).toEqual(chainBudget(off(p), kind, 1920, 1080));
      const b = qualityProfile('balanced');
      expect(chainBudget(b, kind, 1920, 1080)).toEqual(chainBudget(off(b), kind, 1920, 1080));
      const h = chainBudget(qualityProfile('high'), kind, 1920, 1080);
      const u = chainBudget(qualityProfile('ultra'), kind, 1920, 1080);
      expect(u.bytes).toBeGreaterThan(h.bytes);
      expect(h.passes).toBeGreaterThan(chainBudget(off(qualityProfile('high')), kind, 1920, 1080).passes);
    }
  });
});

describe('the current chain', () => {
  it('is the newest still alive: a handover overlaps two, and whichever goes first leaves the other', async () => {
    const { registerLook, currentLook } = await import('@/lib/solar-system/post-look');
    const t = (name: string) => ({ name, setLook: () => undefined, setDof: () => undefined, look: () => makeLook(), dof: () => DOF_DEFAULT });
    const a = t('flight'); const b = t('orbit'); const c = t('surface');
    const offA = registerLook(a); const offB = registerLook(b);
    expect(currentLook()).toBe(b);
    const offC = registerLook(c);
    offB();
    expect(currentLook()).toBe(c);
    offC();
    expect(currentLook()).toBe(a);
    offA();
    expect(currentLook()).toBe(null);
  });
});
