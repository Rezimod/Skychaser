// The look: which tone curve a scene is drawn through, and the grade and the
// lens on top of it. One record per scene (space, the Earth by day, at the
// golden hour and by night, the Moon, Mars by day and at its blue dusk, the
// giants), blended by where the Sun stands, then the preset's lens flags,
// then whatever photo mode asks for (`setLook`). Pure numbers: both post
// chains read the result into the one grade pass they already draw.
//
// The tone curves, scene by scene. ACES keeps space and the Moon: the deep
// toe gives a true black sky and the hot shoulder keeps the Sun white-hot
// rather than grey. AgX takes the lit atmospheres (the Earth, Mars, the
// giants): ACES skews saturated orange to yellow and a blue sky to cyan as
// they brighten, which is exactly the sunset and the rust it should keep;
// AgX keeps the hue and the grade puts back the contrast and colour it
// gives up. Neutral is left for photo mode's own filters.

import * as THREE from 'three';
import type { QualityProfile } from '@/game/quality';

export type ToneName = 'aces' | 'agx' | 'neutral';
export type Vec3 = [number, number, number];

export interface Look {
  tone: ToneName;
  /** Stops on top of the scene's own exposure, before the tone curve. */
  ev: number;
  contrast: number;
  saturation: number;
  lift: Vec3;
  gamma: Vec3;
  gain: Vec3;
  /** The split tone: cool into the shadows, warm into the highlights. */
  shadowTint: Vec3;
  highlightTint: Vec3;
  split: number;
  /** The lens, 0 for none of each. */
  vignette: number;
  grain: number;
  chroma: number;
  dirt: number;
  streak: number;
  sharpen: number;
}

export type LookOverride = Partial<Look>;

/** What a scene passes to its chain. */
export type LookScene = 'space' | 'earth' | 'moon' | 'mars' | 'giant' | 'world';
export type LookPreset = 'space' | 'earthDay' | 'earthGolden' | 'earthNight' | 'moon' | 'mars' | 'marsDusk' | 'giant' | 'world';

const LENS = { vignette: 0.3, grain: 0.022, chroma: 0.006, dirt: 0.5, streak: 0.32, sharpen: 0.22 };

export const LOOKS: Record<LookPreset, Look> = {
  // Black that is black, a faint blue in the toe, a warm Sun.
  space: {
    tone: 'aces', ev: 0, contrast: 1.1, saturation: 1.08,
    lift: [-0.016, -0.009, 0.01], gamma: [1, 1, 1.01], gain: [1.04, 1, 0.96],
    shadowTint: [-0.06, 0.015, 0.09], highlightTint: [0.08, 0.03, -0.05], split: 0.55,
    ...LENS,
  },
  earthDay: {
    tone: 'agx', ev: 0.55, contrast: 1.18, saturation: 1.28,
    lift: [-0.008, -0.004, 0.008], gamma: [1, 1, 1], gain: [1.03, 1.01, 0.98],
    shadowTint: [-0.05, 0.02, 0.08], highlightTint: [0.07, 0.03, -0.04], split: 0.6,
    ...LENS, vignette: 0.22, grain: 0.035, chroma: 0.004, dirt: 0.35, streak: 0.2,
  },
  earthGolden: {
    tone: 'agx', ev: 0.5, contrast: 1.18, saturation: 1.3,
    lift: [-0.006, -0.008, 0.016], gamma: [0.98, 1, 1.03], gain: [1.08, 1, 0.9],
    shadowTint: [-0.07, 0.015, 0.11], highlightTint: [0.12, 0.045, -0.07], split: 0.8,
    ...LENS, grain: 0.035, dirt: 0.6, streak: 0.35,
  },
  earthNight: {
    tone: 'agx', ev: 0.45, contrast: 1.08, saturation: 0.92,
    lift: [-0.01, -0.004, 0.02], gamma: [1, 1, 1], gain: [0.97, 1, 1.05],
    shadowTint: [-0.05, 0.01, 0.09], highlightTint: [0.05, 0.03, -0.02], split: 0.5,
    ...LENS, vignette: 0.35, grain: 0.04, dirt: 0.6, streak: 0.4,
  },
  // Hard light on grey dust: contrast, a touch under neutral saturation so
  // the gold foil and the suit's colours are what carries.
  moon: {
    tone: 'aces', ev: 0, contrast: 1.12, saturation: 0.97,
    lift: [-0.015, -0.01, 0.005], gamma: [1, 1, 1], gain: [1.03, 1, 0.97],
    shadowTint: [-0.04, 0.01, 0.07], highlightTint: [0.06, 0.03, -0.03], split: 0.5,
    ...LENS, vignette: 0.35, grain: 0.045, chroma: 0.005, dirt: 0.45, streak: 0.35,
  },
  // Rust in the light, teal in the shade.
  mars: {
    tone: 'agx', ev: 0.5, contrast: 1.1, saturation: 1.12,
    lift: [-0.004, -0.01, 0.004], gamma: [0.99, 1, 1.02], gain: [1.06, 0.99, 0.92],
    shadowTint: [-0.03, 0.02, 0.07], highlightTint: [0.09, 0.03, -0.05], split: 0.6,
    ...LENS, grain: 0.04,
  },
  // A Martian sunset is blue around the Sun.
  marsDusk: {
    tone: 'agx', ev: 0.5, contrast: 1.1, saturation: 1.02,
    lift: [-0.004, -0.008, 0.012], gamma: [1, 1, 1], gain: [0.97, 1, 1.07],
    shadowTint: [-0.03, 0, 0.06], highlightTint: [-0.02, 0.03, 0.08], split: 0.55,
    ...LENS, grain: 0.04, dirt: 0.6,
  },
  giant: {
    tone: 'agx', ev: 0.45, contrast: 1.08, saturation: 1.15,
    lift: [-0.01, -0.006, 0.012], gamma: [1, 1, 1], gain: [1.04, 1, 0.96],
    shadowTint: [-0.05, 0.02, 0.08], highlightTint: [0.08, 0.03, -0.04], split: 0.55,
    ...LENS, grain: 0.04,
  },
  // Every other world: the grade the game had, on ACES.
  world: {
    tone: 'aces', ev: 0, contrast: 1.05, saturation: 1.1,
    lift: [-0.012, -0.004, 0.018], gamma: [1, 1, 1], gain: [1.03, 1, 0.965],
    shadowTint: [-0.05, 0.02, 0.08], highlightTint: [0.06, 0.02, -0.04], split: 0.5,
    ...LENS, grain: 0.045,
  },
};

/** The look a world's surface takes, by its id (world-profiles.ts). */
export function lookSceneForWorld(id: string): LookScene {
  if (id === 'earth') return 'earth';
  if (id === 'mars') return 'mars';
  if (id === 'jupiter' || id === 'saturn' || id === 'uranus' || id === 'neptune') return 'giant';
  return 'world';
}

export function makeLook(): Look {
  return { ...LOOKS.world, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], shadowTint: [0, 0, 0], highlightTint: [0, 0, 0] };
}

const VEC_KEYS = ['lift', 'gamma', 'gain', 'shadowTint', 'highlightTint'] as const;
const NUM_KEYS = ['ev', 'contrast', 'saturation', 'split', 'vignette', 'grain', 'chroma', 'dirt', 'streak', 'sharpen'] as const;

export function copyLook(src: Look, out: Look): Look {
  out.tone = src.tone;
  for (const k of NUM_KEYS) out[k] = src[k];
  for (const k of VEC_KEYS) { out[k][0] = src[k][0]; out[k][1] = src[k][1]; out[k][2] = src[k][2]; }
  return out;
}

/** `a` toward `b` by `t`, into `out` (which may be `a`). The tone curve is
 *  not blended: a scene keeps one, and `b`'s wins past the half. */
export function blendLook(a: Look, b: Look, t: number, out: Look): Look {
  const s = THREE.MathUtils.clamp(t, 0, 1);
  out.tone = s < 0.5 ? a.tone : b.tone;
  for (const k of NUM_KEYS) out[k] = a[k] + (b[k] - a[k]) * s;
  for (const k of VEC_KEYS) for (let i = 0; i < 3; i++) out[k][i] = a[k][i] + (b[k][i] - a[k][i]) * s;
  return out;
}

/** Photo mode's overrides on top, into `out`. Only finite numbers and
 *  three-long vectors take; anything else is ignored, never thrown on. */
export function applyOverride(over: LookOverride | null, out: Look): Look {
  if (!over) return out;
  if (over.tone === 'aces' || over.tone === 'agx' || over.tone === 'neutral') out.tone = over.tone;
  for (const k of NUM_KEYS) {
    const v = over[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  for (const k of VEC_KEYS) {
    const v = over[k];
    if (Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x))) {
      out[k][0] = v[0]; out[k][1] = v[1]; out[k][2] = v[2];
    }
  }
  return out;
}

/**
 * The scene's look for where its key light stands: `elevation` the light's
 * direction's height (sin of its altitude), `light` its intensity against
 * the scene's full Sun (the Earth's key light is the Moon at night, a
 * fraction of it). The Earth runs day → golden hour → night, Mars day →
 * its blue dusk; the rest hold one look.
 */
export function sceneLook(scene: LookScene, elevation: number, light: number, out: Look): Look {
  const golden = 1 - THREE.MathUtils.smoothstep(elevation, 0.06, 0.32);
  if (scene === 'earth') {
    blendLook(LOOKS.earthDay, LOOKS.earthGolden, golden, out);
    const night = 1 - THREE.MathUtils.smoothstep(light, 0.15, 0.45);
    return night > 0 ? blendLook(out, LOOKS.earthNight, night, out) : out;
  }
  if (scene === 'mars') return blendLook(LOOKS.mars, LOOKS.marsDusk, golden, out);
  if (scene === 'space') return copyLook(LOOKS.space, out);
  if (scene === 'moon') return copyLook(LOOKS.moon, out);
  if (scene === 'giant') return copyLook(LOOKS.giant, out);
  return copyLook(LOOKS.world, out);
}

/** The lens the preset pays for: off on `performance`, the cheap part on
 *  `balanced`, everything from `high`. Applied before photo mode's own
 *  overrides, which may switch any of it back on. */
export function lensForQuality(q: Pick<QualityProfile, 'lensFx' | 'chroma' | 'sharpen'>, out: Look): Look {
  if (q.lensFx < 1) { out.vignette = 0; out.grain = 0; out.dirt = 0; }
  if (q.lensFx < 2) out.streak = 0;
  if (!q.chroma) out.chroma = 0;
  if (!q.sharpen) out.sharpen = 0;
  return out;
}

export function toneMappingOf(tone: ToneName): THREE.ToneMapping {
  return tone === 'agx' ? THREE.AgXToneMapping : tone === 'neutral' ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
}

/* ─────────────────────────────── depth of field ─────────────────────────────── */

export interface DofSettings {
  enabled: boolean;
  /** Distance to the focal plane, in the scene's units (metres on the surfaces). */
  focus: number;
  /** Blur per unit of distance off the focal plane: bigger is a wider aperture. */
  aperture: number;
  /** The widest the blur may get, as a fraction of the frame's height. */
  maxBlur: number;
}

export const DOF_DEFAULT: DofSettings = { enabled: false, focus: 10, aperture: 0.002, maxBlur: 0.01 };

/** A partial request onto the current settings; nonsense is ignored. */
export function mergeDof(cur: DofSettings, req: Partial<DofSettings> | null | undefined): DofSettings {
  const next = { ...cur };
  if (!req) return next;
  if (typeof req.enabled === 'boolean') next.enabled = req.enabled;
  if (typeof req.focus === 'number' && Number.isFinite(req.focus) && req.focus > 0) next.focus = req.focus;
  if (typeof req.aperture === 'number' && Number.isFinite(req.aperture) && req.aperture >= 0) next.aperture = req.aperture;
  if (typeof req.maxBlur === 'number' && Number.isFinite(req.maxBlur) && req.maxBlur >= 0) next.maxBlur = Math.min(0.05, req.maxBlur);
  return next;
}

/* ─────────────────────────────── motion ─────────────────────────────── */

/** How much speed blur the flight shows (0…1) for where the ship is in its
 *  regimes: nothing in cruise, building through `fast`, most of it in
 *  `ultra` and the jump, a little more on boost. Pure, so it is tested. */
export function motionFeel(mode: string, speedFrac: number, boost: boolean): number {
  const s = THREE.MathUtils.clamp(speedFrac, 0, 1.2);
  const k = mode === 'jump' ? 1 : mode === 'ultra' ? 0.85 : mode === 'fast' ? 0.5 : 0;
  return THREE.MathUtils.clamp(k * THREE.MathUtils.smoothstep(s, 0.25, 1) + (boost && k > 0 ? 0.15 : 0), 0, 1);
}

/* ─────────────────────────────── budget ─────────────────────────────── */

export interface ChainBudget {
  /** Full-screen draws per frame with the Sun in view (each a quad), the scene's own draw not counted. */
  passes: number;
  /** Bytes the post chain's render targets hold, MSAA storage included. */
  bytes: number;
}

/**
 * What a chain costs at a drawing-buffer size, per preset: an estimate for
 * the report and a test that `performance` adds nothing. Counts the
 * composer's two targets (half-float colour, depth, the samples), bloom's
 * bright pass and its five mips, the god rays' two quarter-res targets,
 * the AO target and the depth textures the scene passes read.
 */
export function chainBudget(q: QualityProfile, kind: 'flight' | 'surface', w: number, h: number): ChainBudget {
  const px = w * h;
  let passes = 0;
  // Colour (RGBA16F) and a depth renderbuffer on both composer targets.
  let bytes = 2 * px * (8 + 4);
  if (q.msaa > 0) bytes += 2 * px * q.msaa * (8 + 4);
  const depthTex = kind === 'surface' ? q.ao > 0 : q.motionBlur;
  if (depthTex) bytes += 2 * px * 4;
  if (kind === 'surface' && q.ao > 0) {
    bytes += px * q.ao * q.ao * 8;
    passes += 2;
  }
  if (kind === 'flight' && q.motionBlur) passes += 1;
  if (q.godRays) {
    bytes += 2 * (px / 16) * 8;
    passes += 3;
  }
  if (q.bloom) {
    const b = px * q.bloomScale * q.bloomScale;
    bytes += b * 8;
    let m = b;
    for (let i = 0; i < 5; i++) { m /= 4; bytes += 2 * m * 8; }
    // The bright pass, two blurs a mip, the composite.
    passes += 1 + 10 + 1;
  }
  if (q.flare) passes += 1;
  passes += 1; // the tone map
  if (q.grade) passes += 1;
  if (kind === 'surface') passes += 1; // film
  return { passes, bytes };
}

/* ─────────────────────────────── the control ─────────────────────────────── */

/** What the control needs of a chain's grade pass (post-flare's GradeHandle). */
export interface GradeSink {
  setValues: (v: Look) => void;
  setLens: (l: { chroma: boolean; sharpen: boolean; dirt: boolean; streak: boolean; vignette: boolean; grain: boolean }) => void;
}

export interface LookControl {
  setScene: (scene: LookScene) => void;
  /** Merged onto what was asked before; null drops every override. */
  setOverride: (over: LookOverride | null) => void;
  setQuality: (q: Pick<QualityProfile, 'lensFx' | 'chroma' | 'sharpen'>) => void;
  /** The key light's height and strength (see sceneLook). */
  setSun: (elevation: number, light: number) => void;
  /** Whether bloom ran this frame: the dirt and the streak read its mips. */
  setBloom: (on: boolean) => void;
  /** The look for this frame, written to the grade when anything changed. */
  update: () => Look;
  readonly scene: LookScene;
  readonly override: LookOverride | null;
}

/** One chain's look: the scene's, the preset's lens, photo mode's
 *  overrides, resolved only when one of them moves. `film` is true on the
 *  surfaces, whose film pass draws the grain and the vignette itself. */
export function makeLookControl(grade: GradeSink, scene: LookScene, q: Pick<QualityProfile, 'lensFx' | 'chroma' | 'sharpen'>, film: boolean): LookControl {
  const look = makeLook();
  let sceneNow = scene;
  let over: LookOverride | null = null;
  let quality = q;
  let elevation = 1;
  let light = 1;
  let bloom = true;
  let dirty = true;
  const lens = { chroma: false, sharpen: false, dirt: false, streak: false, vignette: false, grain: false };
  return {
    setScene(s) { if (s !== sceneNow) { sceneNow = s; dirty = true; } },
    setOverride(o) { over = o ? { ...(over ?? {}), ...o } : null; dirty = true; },
    setQuality(next) { quality = next; dirty = true; },
    setSun(e, l) {
      if (Math.abs(e - elevation) < 0.002 && Math.abs(l - light) < 0.005) return;
      elevation = e; light = l;
      if (sceneNow === 'earth' || sceneNow === 'mars') dirty = true;
    },
    setBloom(on) { if (on !== bloom) { bloom = on; dirty = true; } },
    update() {
      if (!dirty) return look;
      dirty = false;
      sceneLook(sceneNow, elevation, light, look);
      lensForQuality(quality, look);
      applyOverride(over, look);
      lens.chroma = look.chroma > 0;
      lens.sharpen = look.sharpen > 0;
      lens.dirt = bloom && look.dirt > 0;
      lens.streak = bloom && look.streak > 0;
      lens.vignette = !film && look.vignette > 0;
      lens.grain = !film && look.grain > 0;
      grade.setLens(lens);
      grade.setValues(look);
      return look;
    },
    get scene() { return sceneNow; },
    get override() { return over; },
  };
}

/* ─────────────────────────────── the registry ─────────────────────────────── */

/** What either chain offers photo mode (post-processing's LookApi). */
export interface LookTarget {
  setLook: (over: LookOverride | null) => void;
  setDof: (req: Partial<DofSettings> | null) => void;
  look: () => Look;
  dof: () => DofSettings;
}

const live: LookTarget[] = [];

/** A chain says it is drawing; the returned function takes it off again.
 *  Scenes overlap on a handover (the next surface is built while the last
 *  one still draws), so this is a stack, not a slot. */
export function registerLook(t: LookTarget): () => void {
  live.push(t);
  return () => { const i = live.lastIndexOf(t); if (i >= 0) live.splice(i, 1); };
}

/** The chain made most recently and still alive: the one photo mode means. */
export function currentLook(): LookTarget | null {
  return live.length ? live[live.length - 1] : null;
}

declare global {
  interface Window {
    /** QA builds: the current chain's look (`currentLook`). */
    __stellarLook?: LookTarget;
  }
}

/** QA builds: one hook that always reaches the current chain. */
export function installLookHook() {
  if (typeof window === 'undefined' || window.__stellarLook) return;
  window.__stellarLook = {
    setLook: (o) => currentLook()?.setLook(o),
    setDof: (r) => currentLook()?.setDof(r),
    look: () => currentLook()?.look() ?? makeLook(),
    dof: () => currentLook()?.dof() ?? { ...DOF_DEFAULT },
  };
}
