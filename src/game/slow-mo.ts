// Slow-motion moments: a big kill, a boss going up, a near miss. Time eases
// down to a fraction of itself, holds for a beat and eases back, measured in
// real seconds so the moment is the same length at any frame rate. One clock
// for the whole flight: the canvas scales the step it hands the ship and
// the aliens by `scale`, and the ship's audio is muffled by `muffle`.
//
// Never in a room (the others' ships would not slow with it), never with the
// setting off, never through the automatic landing (its timing is fixed).

import { getSettings } from './settings';

export type SlowMoKind = 'kill' | 'boss' | 'nearMiss';

export interface SlowMoShape {
  /** The time scale at the bottom of the dip. */
  scale: number;
  /** Real seconds, in, held, out. */
  ease: number;
  hold: number;
  out: number;
}

export const SLOW_MO: Record<SlowMoKind, SlowMoShape> = {
  kill: { scale: 0.3, ease: 0.08, hold: 0.32, out: 0.2 },
  nearMiss: { scale: 0.35, ease: 0.06, hold: 0.3, out: 0.24 },
  boss: { scale: 0.22, ease: 0.1, hold: 0.75, out: 0.4 },
};
/** Real seconds after a moment ends before another may start: a fight is not a slide show. */
export const SLOW_MO_COOLDOWN = 3.5;

const smooth = (t: number) => t * t * (3 - 2 * t);

/** The scale `t` real seconds into a moment of this shape; 1 once it is over. */
export function slowMoScaleAt(shape: SlowMoShape, t: number): number {
  if (t < 0) return 1;
  const { scale, ease, hold, out } = shape;
  if (t < ease) return 1 + (scale - 1) * smooth(t / ease);
  if (t < ease + hold) return scale;
  if (t < ease + hold + out) return scale + (1 - scale) * smooth((t - ease - hold) / out);
  return 1;
}

export const slowMoLength = (s: SlowMoShape) => s.ease + s.hold + s.out;

export interface SlowMoClock {
  /** Ask for a moment. False when it was refused (off, in a room, cooling down, landing). */
  trigger: (kind: SlowMoKind) => boolean;
  /** Advance by a real step; returns the step the simulation should take. */
  step: (realDt: number) => number;
  /** The time scale now, 1 = normal. */
  scale: () => number;
  /** 0..1: how far into the dip — the audio's low-pass follows it. */
  muffle: () => number;
  /** In a room or flying the landing: refuse new moments, and end the one running. */
  block: (blocked: boolean) => void;
  reset: () => void;
}

export function makeSlowMo(enabled: () => boolean = () => getSettings().slowMo): SlowMoClock {
  let shape: SlowMoShape | null = null;
  let t = 0;
  let cool = 0;
  let blocked = false;
  let current = 1;
  return {
    trigger(kind) {
      if (blocked || !enabled() || cool > 0) return false;
      // A boss outranks a moment already running; anything else waits its turn.
      if (shape && kind !== 'boss') return false;
      shape = SLOW_MO[kind];
      t = 0;
      return true;
    },
    step(realDt) {
      const dt = Math.max(0, realDt);
      if (cool > 0) cool = Math.max(0, cool - dt);
      if (!shape) { current = 1; return dt; }
      if (blocked || !enabled()) { shape = null; current = 1; return dt; }
      // The scale is sampled in the middle of the step, so an uneven frame cannot skip the dip.
      current = slowMoScaleAt(shape, t + dt * 0.5);
      t += dt;
      if (t >= slowMoLength(shape)) {
        shape = null;
        cool = SLOW_MO_COOLDOWN;
      }
      return dt * current;
    },
    scale: () => current,
    muffle() {
      return shape ? (1 - current) / (1 - shape.scale) : 0;
    },
    block(on) {
      blocked = on;
      if (on) { shape = null; current = 1; }
    },
    reset() {
      shape = null;
      t = 0;
      cool = 0;
      blocked = false;
      current = 1;
    },
  };
}

/** The flight's clock. */
export const slowMo = makeSlowMo();
