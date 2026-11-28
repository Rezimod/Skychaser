// Photo mode's look, in one place: the named filters, the exposure and the
// depth of field. Photo mode only ever calls `applyPhotoFx`; what that does
// to the picture is decided here and nowhere else.
//
// Today the grade and the exposure are a CSS filter on the scene's canvas
// (cheap, and only while photo mode is up), and the capture draws through
// the same filter so the saved picture matches the screen. The depth of
// field is worked out (`dofFor`) but has nothing to drive yet. Once the post
// chains take `setDof` and `setLook`, this file calls them with `dofFor` and
// `lookFor` and drops the CSS filter (`photoCaptureFilter` then returns
// 'none'); nothing outside it changes.

import { currentLook } from '@/lib/solar-system/post-look';

export const PHOTO_FILTERS = ['natural', 'golden', 'noir', 'vivid', 'dream', 'retro'] as const;
export type PhotoFilter = (typeof PHOTO_FILTERS)[number];

export interface PhotoFxState {
  active: boolean;
  filter: PhotoFilter;
  /** Stops, -2..2. */
  exposure: number;
  /** Where the lens is focused, as a multiple of the distance to the subject (1 = on it). */
  focus: number;
  /** 0 (everything sharp) .. 1 (wide open). */
  aperture: number;
  /** Camera to subject, scene units: turns `focus` into a distance. */
  subjectDistance: number;
}

/** What a scene hands the adapter: the canvas it draws on, and its post chain. */
export interface PhotoFxTarget {
  canvas: HTMLCanvasElement | null;
  /** The scene's post chain (post-processing.ts / moon-post.ts). Unused until it has setDof / setLook. */
  post?: unknown;
}

export interface PhotoDof { enabled: boolean; focus: number; aperture: number; maxBlur: number }
export interface PhotoLook { exposure: number; saturation: number; contrast: number; warmth: number; vignette: number }

/** Each look as a grade (for setLook later) and as the CSS filter that stands in for it now. */
const LOOKS: Record<PhotoFilter, { css: string; look: Omit<PhotoLook, 'exposure'> }> = {
  natural: { css: '', look: { saturation: 1, contrast: 1, warmth: 0, vignette: 0 } },
  golden: { css: 'sepia(0.32) saturate(1.25) contrast(1.05) hue-rotate(-8deg)', look: { saturation: 1.2, contrast: 1.05, warmth: 0.45, vignette: 0.25 } },
  noir: { css: 'grayscale(1) contrast(1.35)', look: { saturation: 0, contrast: 1.35, warmth: 0, vignette: 0.45 } },
  vivid: { css: 'saturate(1.6) contrast(1.12)', look: { saturation: 1.6, contrast: 1.12, warmth: 0.05, vignette: 0.1 } },
  dream: { css: 'saturate(1.45) hue-rotate(28deg) contrast(0.92) brightness(1.06)', look: { saturation: 1.45, contrast: 0.92, warmth: -0.25, vignette: 0.3 } },
  retro: { css: 'sepia(0.55) contrast(0.9) saturate(0.85) brightness(1.04)', look: { saturation: 0.8, contrast: 0.9, warmth: 0.3, vignette: 0.5 } },
};

export const NEUTRAL_FX: PhotoFxState = { active: false, filter: 'natural', exposure: 0, focus: 1, aperture: 0, subjectDistance: 1 };

/** The depth of field the post chain will take: focus in scene units. */
export function dofFor(s: PhotoFxState): PhotoDof {
  const focus = Math.max(1e-6, s.focus * s.subjectDistance);
  const maxBlur = 0.012 * s.aperture;
  return {
    enabled: s.active && s.aperture > 0.01,
    focus,
    // The chain's aperture is blur per scene unit off the focal plane: reach
    // the widest blur half a subject-distance either side of focus.
    aperture: maxBlur / Math.max(1e-3, 0.5 * focus),
    maxBlur,
  };
}

/** The grade the post chain will take: exposure as a multiplier. */
export function lookFor(s: PhotoFxState): PhotoLook {
  const l = LOOKS[s.active ? s.filter : 'natural'].look;
  return { exposure: s.active ? 2 ** s.exposure : 1, ...l };
}

/** The CSS (and canvas 2D) filter for a state: the grade, then the exposure. */
export function photoCaptureFilter(s: PhotoFxState): string {
  if (!s.active) return 'none';
  const parts: string[] = [];
  const css = LOOKS[s.filter]?.css ?? '';
  if (css) parts.push(css);
  if (Math.abs(s.exposure) > 0.01) parts.push(`brightness(${(2 ** (s.exposure * 0.6)).toFixed(3)})`);
  return parts.length ? parts.join(' ') : 'none';
}

/** The one place photo mode's look reaches the scene. */
interface DofSink { setDof: (r: Partial<PhotoDof> | null) => void }

function dofSink(post: unknown): DofSink | null {
  if (post && typeof (post as DofSink).setDof === 'function') return post as DofSink;
  return currentLook();
}

let dofOn = false;

export function applyPhotoFx(state: PhotoFxState, target: PhotoFxTarget | null): void {
  // Depth of field is drawn by the post chain, so the captured frame has it
  // too. The grade stays a CSS filter that the capture draws through.
  const sink = dofSink(target?.post);
  const dof = dofFor(state);
  if (sink && (dof.enabled || dofOn)) {
    try { sink.setDof(dof.enabled ? dof : null); } catch { /* chain gone mid-handover */ }
  }
  dofOn = dof.enabled;
  const c = target?.canvas;
  if (!c) return;
  const f = photoCaptureFilter(state);
  const next = f === 'none' ? '' : f;
  if (c.style.filter !== next) c.style.filter = next;
}
