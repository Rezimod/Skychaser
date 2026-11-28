import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  _resetHudCache, anchorFor, boxesOverlap, controlsFor, deviceClass, dragBox, getHudPrefs, layoutKey, mirrorLayout, mirrorPlace,
  nominalSize, onHudPrefsChange, orientOf, overlapping, parsePrefs, placeBox, placeFromBox, presetPlaces, resetHudPrefs,
  resolvePlaces, sanitizePlace, serializePrefs, setHudPrefs,
  type DeviceClass, type HudContext, type Orient, type PresetId, type Rect,
} from '@/game/hud-layout';

/** The safe areas the layout has to hold on: phones on their side (with and
 *  without a notch's insets), the smallest phone, tablets, an upright phone. */
const SCREENS: Array<{ name: string; w: number; h: number; inset?: [number, number, number, number] }> = [
  { name: 'iPhone landscape', w: 844, h: 390, inset: [0, 47, 21, 47] },
  { name: 'big phone landscape', w: 932, h: 430, inset: [0, 59, 21, 59] },
  { name: 'small phone landscape', w: 667, h: 375 },
  { name: 'tablet', w: 1024, h: 768 },
  { name: 'big tablet', w: 1180, h: 820 },
  { name: 'iPhone portrait', w: 390, h: 844, inset: [47, 0, 34, 0] },
];
const GUTTER = 12;
const safeOf = (s: (typeof SCREENS)[number]): Rect => {
  const [t, r, b, l] = s.inset ?? [0, 0, 0, 0];
  const g = deviceClass(s.w, s.h) === 'tablet' ? 20 : GUTTER;
  const top = Math.max(g, t), right = Math.max(g, r), bottom = Math.max(g, b), left = Math.max(g, l);
  return { x: left, y: top, w: s.w - left - right, h: s.h - top - bottom };
};

describe('hud layout: presets on every screen', () => {
  for (const screen of SCREENS) {
    for (const ctx of ['flight', 'surface'] as HudContext[]) {
      for (const preset of ['classic', 'left', 'compact'] as PresetId[]) {
        it(`${ctx} · ${preset} · ${screen.name}: every control on the glass, none overlapping, every key ≥ 44 px`, () => {
          const safe = safeOf(screen);
          const device = deviceClass(screen.w, screen.h);
          const orient = orientOf(screen.w, screen.h);
          const places = presetPlaces(ctx, device, orient, safe, preset);
          const boxes: Record<string, Rect> = {};
          for (const id of controlsFor(ctx)) {
            const p = places[id];
            expect(p, id).toBeDefined();
            const box = placeBox(p, nominalSize(ctx, device, id, orient), safe, p.s);
            boxes[id] = box;
            expect(box.x, `${id} left`).toBeGreaterThanOrEqual(safe.x - 0.01);
            expect(box.y, `${id} top`).toBeGreaterThanOrEqual(safe.y - 0.01);
            expect(box.x + box.w, `${id} right`).toBeLessThanOrEqual(safe.x + safe.w + 0.01);
            expect(box.y + box.h, `${id} bottom`).toBeLessThanOrEqual(safe.y + safe.h + 0.01);
            if (preset !== 'compact') expect(Math.min(box.w, box.h), `${id} size`).toBeGreaterThanOrEqual(30);
          }
          expect([...overlapping(boxes)]).toEqual([]);
          // A thumb's keys stay 44 px at the classic size.
          if (preset === 'classic') {
            for (const id of ['fire', 'boost', 'brake', 'gear', 'weapon', 'jump', 'jet', 'action', 'run'] as const) {
              if (!boxes[id]) continue;
              expect(Math.min(boxes[id].w, boxes[id].h), id).toBeGreaterThanOrEqual(44);
            }
          }
        });
      }
    }
  }

  it('puts the stick bottom left and fire bottom right (classic), the other way round left-handed', () => {
    const safe = { x: 0, y: 0, w: 800, h: 360 };
    const classic = presetPlaces('flight', 'phone', 'land', safe, 'classic');
    expect(classic.move.x).toBeLessThan(0.25);
    expect(classic.move.y).toBeGreaterThan(0.75);
    expect(classic.fire.x).toBeGreaterThan(0.75);
    expect(classic.fire.y).toBeGreaterThan(0.75);
    const left = presetPlaces('flight', 'phone', 'land', safe, 'left');
    expect(left.move.x).toBeCloseTo(1 - classic.move.x, 6);
    expect(left.fire.x).toBeCloseTo(1 - classic.fire.x, 6);
    // The heading block was anchored by its left; mirrored, by its right.
    expect(classic.head.ax).toBe(0);
    expect(left.head.ax).toBe(1);
  });

  it('compact is smaller and tighter to the corners than classic', () => {
    const safe = { x: 0, y: 0, w: 800, h: 360 };
    const classic = presetPlaces('surface', 'phone', 'land', safe, 'classic');
    const compact = presetPlaces('surface', 'phone', 'land', safe, 'compact');
    expect(compact.jump.s).toBeLessThan(1);
    expect(compact.action.x).toBeGreaterThan(classic.action.x);
    expect(compact.action.y).toBeGreaterThan(classic.action.y);
  });

  it('a bigger HUD scale spreads the defaults so they stay apart', () => {
    const screen = SCREENS[2];
    const safe = safeOf(screen);
    const places = presetPlaces('flight', 'phone', 'land', safe, 'classic', 1.25);
    const boxes: Record<string, Rect> = {};
    for (const id of controlsFor('flight')) boxes[id] = placeBox(places[id], nominalSize('flight', 'phone', id), safe, places[id].s * 1.25);
    const crossing = overlapping(Object.fromEntries(['fire', 'boost', 'brake', 'gear', 'weapon'].map((id) => [id, boxes[id]])));
    expect([...crossing]).toEqual([]);
  });
});

describe('hud layout: geometry', () => {
  const safe: Rect = { x: 20, y: 10, w: 600, h: 300 };

  it('places a box by its anchor and clamps it inside the safe area', () => {
    const centre = placeBox({ x: 0.5, y: 0.5, s: 1, o: 1, ax: 0.5, ay: 0.5 }, { w: 100, h: 50 }, safe, 1);
    expect(centre).toEqual({ x: 20 + 300 - 50, y: 10 + 150 - 25, w: 100, h: 50 });
    const corner = placeBox({ x: 1, y: 1, s: 1, o: 1, ax: 0.5, ay: 0.5 }, { w: 100, h: 50 }, safe, 1);
    expect(corner.x + corner.w).toBe(620);
    expect(corner.y + corner.h).toBe(310);
    const topLeft = placeBox({ x: 0, y: 0, s: 1, o: 1, ax: 0, ay: 0 }, { w: 100, h: 50 }, safe, 2);
    expect(topLeft).toEqual({ x: 20, y: 10, w: 200, h: 100 });
    // Bigger than the safe area: pinned to its start rather than off both sides.
    const huge = placeBox({ x: 0.5, y: 0.5, s: 1, o: 1, ax: 0.5, ay: 0.5 }, { w: 900, h: 50 }, safe, 1);
    expect(huge.x).toBe(20);
  });

  it('a dragged box stays inside, snaps to the edges and the centre line', () => {
    const box: Rect = { x: 100, y: 100, w: 60, h: 60 };
    expect(dragBox(box, -500, 0, safe).x).toBe(20);
    expect(dragBox(box, 0, 900, safe).y).toBe(310 - 60);
    expect(dragBox(box, -75, 0, safe).x).toBe(20); // 5 px off the edge: snapped onto it
    const nearCentre = dragBox(box, 186, 0, safe);
    expect(nearCentre.x + nearCentre.w / 2).toBe(20 + 300);
  });

  it('a box turned back into a place lands where it was, anchored by its third', () => {
    const prev = { x: 0, y: 0, s: 1.2, o: 0.8, ax: 0 as const, ay: 0 as const };
    for (const box of [{ x: 20, y: 10, w: 120, h: 40 }, { x: 260, y: 140, w: 120, h: 40 }, { x: 500, y: 270, w: 120, h: 40 }]) {
      const p = placeFromBox(box, safe, prev, 'head');
      expect(p.s).toBe(1.2);
      expect(p.o).toBe(0.8);
      const back = placeBox(p, { w: 100, h: 33.333333 }, safe, 1.2);
      expect(back.x).toBeCloseTo(box.x, 3);
      expect(back.y).toBeCloseTo(box.y, 3);
    }
    expect(placeFromBox({ x: 500, y: 270, w: 120, h: 40 }, safe, prev, 'head').ax).toBe(1);
    // A round key is always held by its centre.
    expect(placeFromBox({ x: 20, y: 10, w: 60, h: 60 }, safe, prev, 'fire').ax).toBe(0.5);
  });

  it('anchors by thirds, mirrors cleanly and twice is the same', () => {
    expect(anchorFor(0.1)).toBe(0);
    expect(anchorFor(0.5)).toBe(0.5);
    expect(anchorFor(0.9)).toBe(1);
    const p = { x: 0.2, y: 0.7, s: 1, o: 1, ax: 0 as const, ay: 1 as const };
    expect(mirrorPlace(p)).toEqual({ ...p, x: 0.8, ax: 1 });
    const l = { a: p, b: { ...p, x: 0.5, ax: 0.5 as const } };
    const twice = mirrorLayout(mirrorLayout(l));
    expect(twice.a.x).toBeCloseTo(p.x, 9);
    expect(twice.a.ax).toBe(p.ax);
    expect(twice.b.ax).toBe(0.5);
  });

  it('overlap ignores keys that never show together', () => {
    const a: Rect = { x: 0, y: 0, w: 50, h: 50 };
    expect(boxesOverlap(a, { x: 50, y: 0, w: 50, h: 50 })).toBe(false);
    expect(boxesOverlap(a, { x: 40, y: 40, w: 50, h: 50 })).toBe(true);
    expect([...overlapping({ jump: a, throttle: a })]).toEqual([]);
    expect([...overlapping({ jump: a, run: a })].sort()).toEqual(['jump', 'run']);
  });

  it('classes devices by the short side and orientations by the long one', () => {
    expect(deviceClass(844, 390)).toBe('phone');
    expect(deviceClass(390, 844)).toBe('phone');
    expect(deviceClass(1024, 768)).toBe('tablet');
    expect(orientOf(844, 390)).toBe<Orient>('land');
    expect(orientOf(390, 844)).toBe<Orient>('port');
  });
});

describe('hud layout: the store', () => {
  beforeEach(() => { localStorage.clear(); _resetHudCache(); });
  afterEach(() => { localStorage.clear(); _resetHudCache(); });

  it('defaults with nothing stored, or anything broken stored', () => {
    expect(getHudPrefs()).toEqual({ scale: 1, hideLabels: false, layouts: {} });
    expect(parsePrefs('{nope')).toEqual({ scale: 1, hideLabels: false, layouts: {} });
    expect(parsePrefs(JSON.stringify({ v: 99, scale: 1.2 })).scale).toBe(1);
    expect(parsePrefs('null').layouts).toEqual({});
  });

  it('saves and loads per device class, deck and orientation', () => {
    const key = layoutKey('phone', 'flight', 'land');
    const seen: number[] = [];
    const off = onHudPrefsChange((p) => seen.push(p.scale));
    setHudPrefs({ scale: 1.1, hideLabels: true, layouts: { [key]: { preset: 'left', controls: { fire: { x: 0.2, y: 0.8, s: 1.3, o: 0.6, ax: 0.5, ay: 0.5 } } } } });
    off();
    expect(seen).toEqual([1.1]);
    _resetHudCache();
    const back = getHudPrefs();
    expect(back.scale).toBe(1.1);
    expect(back.hideLabels).toBe(true);
    expect(back.layouts[key].preset).toBe('left');
    expect(back.layouts[key].controls.fire).toEqual({ x: 0.2, y: 0.8, s: 1.3, o: 0.6, ax: 0.5, ay: 0.5 });
    expect(back.layouts[layoutKey('tablet', 'flight', 'land')]).toBeUndefined();
    expect(JSON.parse(localStorage.getItem('stellar_explore_hud')!).v).toBe(1);
  });

  it('clamps what it loads: off-screen places come back on, sizes and opacities into range, unknown keys dropped', () => {
    const raw = serializePrefs({
      scale: 9, hideLabels: false,
      layouts: {
        'phone.surface.land': { preset: 'compact', controls: {
          jump: { x: 4, y: -3, s: 40, o: 0, ax: 0, ay: 1 },
          head: { x: 0.5, y: 0.5, s: 1, o: 1, ax: 0.3 as never, ay: 1 },
          nonsense: { x: 0.5, y: 0.5, s: 1, o: 1, ax: 0.5, ay: 0.5 },
        } },
        'laptop.flight.land': { preset: 'classic', controls: {} },
        'phone.flight.port': { preset: 'weird' as never, controls: { fire: { x: Number.NaN, y: 0.5 } as never } },
      },
    });
    const p = parsePrefs(raw);
    expect(p.scale).toBe(1.25);
    const surface = p.layouts['phone.surface.land'];
    expect(surface.preset).toBe('compact');
    expect(surface.controls.jump).toEqual({ x: 1, y: 0, s: 1.5, o: 0.3, ax: 0.5, ay: 0.5 });
    expect(surface.controls.head.ax).toBe(0.5);
    expect(surface.controls.head.ay).toBe(1);
    expect(surface.controls).not.toHaveProperty('nonsense');
    expect(p.layouts).not.toHaveProperty('laptop.flight.land');
    expect(p.layouts['phone.flight.port']).toEqual({ preset: 'classic', controls: {} });
    expect(sanitizePlace('x')).toBeNull();
  });

  it('resolves the preset with the player’s own moves over it', () => {
    const safe = { w: 800, h: 360 };
    const key = layoutKey('phone', 'surface', 'land');
    const moved = { x: 0.5, y: 0.5, s: 1, o: 0.5, ax: 0.5 as const, ay: 0.5 as const };
    const places = resolvePlaces('surface', 'phone', 'land', safe, { scale: 1, hideLabels: false, layouts: { [key]: { preset: 'left', controls: { jump: moved } } } });
    const left = presetPlaces('surface', 'phone', 'land', safe, 'left');
    expect(places.jump).toEqual(moved);
    expect(places.move).toEqual(left.move);
  });

  it('survives a storage that throws', () => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error('quota'); };
    try {
      expect(() => setHudPrefs({ scale: 1, hideLabels: true, layouts: {} })).not.toThrow();
      expect(getHudPrefs().hideLabels).toBe(true);
    } finally {
      Storage.prototype.setItem = real;
    }
    expect(resetHudPrefs().hideLabels).toBe(false);
  });

  it('every device and orientation has a full set of defaults', () => {
    for (const device of ['phone', 'tablet'] as DeviceClass[]) {
      for (const orient of ['land', 'port'] as Orient[]) {
        for (const ctx of ['flight', 'surface'] as HudContext[]) {
          const places = presetPlaces(ctx, device, orient, { w: 700, h: 360 }, 'classic');
          expect(Object.keys(places).sort()).toEqual([...controlsFor(ctx)].sort());
        }
      }
    }
  });
});
