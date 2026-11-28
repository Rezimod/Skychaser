// The touch HUD's layout: where every thumb control sits, how big it is and
// how solid, kept per device class (phone, tablet), per context (flight, on
// foot) and per orientation, in one versioned key. Plain TypeScript: the
// decks apply it to the DOM once per change (never per frame), the layout
// editor reads and writes it.
//
// A control's place is a point on the safe area (fractions of its width and
// height, so a layout carries across screen sizes) and the control's anchor
// on that point (its left, centre or right; its top, middle or bottom), so a
// block of text grows away from the edge it was put against. Round keys are
// always anchored by their centre.

export type HudContext = 'flight' | 'surface';
export type DeviceClass = 'phone' | 'tablet';
export type Orient = 'land' | 'port';
export type PresetId = 'classic' | 'left' | 'compact';
export type Anchor = 0 | 0.5 | 1;

export interface Place {
  /** The anchor point, as a fraction of the safe area's width (0 left … 1 right). */
  x: number;
  /** … and of its height (0 top … 1 bottom). */
  y: number;
  /** The control's own size, a multiple of its default. */
  s: number;
  /** Its opacity. */
  o: number;
  /** Which point of the control sits on (x, y): 0 its left/top, 0.5 its centre, 1 its right/bottom. */
  ax: Anchor;
  ay: Anchor;
}

export interface Rect { x: number; y: number; w: number; h: number }
export interface Size { w: number; h: number }

/** Every control the flight deck places, in paint order. */
export const FLIGHT_CONTROLS = ['head', 'radar', 'status', 'topkeys', 'side', 'land', 'move', 'fire', 'weapon', 'boost', 'brake', 'gear'] as const;
/** Every control the surfaces (Moon, Mars, Earth…) place. */
export const SURFACE_CONTROLS = ['head', 'compass', 'top', 'hands', 'suit', 'move', 'run', 'action', 'jump', 'jet', 'gear', 'throttle'] as const;
export type FlightControl = (typeof FLIGHT_CONTROLS)[number];
export type SurfaceControl = (typeof SURFACE_CONTROLS)[number];
export type HudControl = FlightControl | SurfaceControl;

export const controlsFor = (ctx: HudContext): readonly HudControl[] => (ctx === 'flight' ? FLIGHT_CONTROLS : SURFACE_CONTROLS);
/** What the editor offers to move: the throttle rides with the jump key (they never show together). */
export const editableControls = (ctx: HudContext): readonly HudControl[] => controlsFor(ctx).filter((id) => id !== 'throttle');

/** Keys a thumb presses: anchored by the centre, whatever side they are on. */
const ROUND = new Set<string>(['move', 'fire', 'weapon', 'boost', 'brake', 'gear', 'side', 'run', 'action', 'jump', 'jet', 'throttle']);
export const isRound = (id: string) => ROUND.has(id);

export const SIZE_RANGE: [number, number] = [0.7, 1.5];
export const OPACITY_RANGE: [number, number] = [0.3, 1];
export const SCALE_RANGE: [number, number] = [0.8, 1.25];

/** The size each control is drawn at (before its own size and the HUD
 *  scale): the decks size their round keys from this table, and the editor
 *  draws its stand-ins at the same size. Blocks of text are an estimate. */
const SIZES: Record<DeviceClass, Record<HudContext, Record<string, Size>>> = {
  phone: {
    flight: {
      head: { w: 160, h: 44 }, radar: { w: 132, h: 46 }, status: { w: 150, h: 56 }, topkeys: { w: 200, h: 44 }, side: { w: 46, h: 46 },
      land: { w: 220, h: 46 }, move: { w: 116, h: 116 }, fire: { w: 78, h: 78 }, weapon: { w: 50, h: 50 }, boost: { w: 50, h: 50 }, brake: { w: 50, h: 50 }, gear: { w: 50, h: 50 },
    },
    surface: {
      head: { w: 200, h: 56 }, compass: { w: 200, h: 30 }, top: { w: 146, h: 44 }, hands: { w: 170, h: 30 }, suit: { w: 150, h: 38 },
      move: { w: 116, h: 116 }, run: { w: 50, h: 46 }, action: { w: 66, h: 66 }, jump: { w: 80, h: 80 }, jet: { w: 58, h: 58 }, gear: { w: 54, h: 46 }, throttle: { w: 80, h: 80 },
    },
  },
  tablet: {
    flight: {
      head: { w: 220, h: 70 }, radar: { w: 170, h: 58 }, status: { w: 190, h: 70 }, topkeys: { w: 212, h: 46 }, side: { w: 52, h: 52 },
      land: { w: 260, h: 50 }, move: { w: 140, h: 140 }, fire: { w: 92, h: 92 }, weapon: { w: 58, h: 58 }, boost: { w: 58, h: 58 }, brake: { w: 58, h: 58 }, gear: { w: 58, h: 58 },
    },
    surface: {
      head: { w: 280, h: 70 }, compass: { w: 280, h: 34 }, top: { w: 156, h: 48 }, hands: { w: 200, h: 32 }, suit: { w: 180, h: 44 },
      move: { w: 140, h: 140 }, run: { w: 58, h: 52 }, action: { w: 76, h: 76 }, jump: { w: 92, h: 92 }, jet: { w: 66, h: 66 }, gear: { w: 62, h: 52 }, throttle: { w: 92, h: 92 },
    },
  },
};

/** The size a control is drawn at, before its own size and the HUD scale.
 *  An upright deck stands its row of top keys in a column. */
export function nominalSize(ctx: HudContext, device: DeviceClass, id: string, orient: Orient = 'land'): Size {
  const s = SIZES[device][ctx][id] ?? { w: 48, h: 48 };
  if (orient === 'port' && (id === 'topkeys')) return { w: s.h, h: s.w };
  return s;
}

/** One default: a point on the safe area (rx, ry as fractions: 0, 0.5 or 1),
 *  an offset from it in pixels to the control's anchor point, and the anchor. */
interface Spot { rx: Anchor; ry: Anchor; dx: number; dy: number; ax: Anchor; ay: Anchor }
const spot = (rx: Anchor, ry: Anchor, dx: number, dy: number, ax: Anchor = 0.5, ay: Anchor = 0.5): Spot => ({ rx, ry, dx, dy, ax, ay });

/** Classic, the PUBG way round: the stick bottom left, fire big in the
 *  bottom-right corner with the other keys on an arc round it, what the
 *  ship is doing across the top, the menu keys top right. Offsets are for
 *  a phone; a tablet spreads them by its own factor. */
function classicSpots(ctx: HudContext, orient: Orient): Record<string, Spot> {
  if (ctx === 'flight') {
    const common: Record<string, Spot> = {
      head: spot(0, 0, 0, 0, 0, 0),
      radar: spot(0, 0, 0, 62, 0, 0),
      topkeys: spot(1, 0, 0, 0, 1, 0),
      move: spot(0, 1, 66, -66),
      fire: spot(1, 1, -50, -50),
      boost: spot(1, 1, -142, -40),
      gear: spot(1, 1, -122, -122),
      brake: spot(1, 1, -40, -142),
      weapon: spot(1, 1, -186, -113),
    };
    if (orient === 'land') {
      return {
        ...common,
        status: spot(0.5, 0, 0, 0, 0.5, 0),
        side: spot(1, 0, -23, 54 + 23),
        land: spot(0.5, 1, -30, -28),
      };
    }
    return {
      ...common,
      status: spot(0, 0, 140, 62, 0, 0),
      side: spot(1, 0, -23, 210 + 23),
      land: spot(0, 1, 0, -150, 0, 1),
    };
  }
  const common: Record<string, Spot> = {
    top: spot(1, 0, 0, 0, 1, 0),
    hands: spot(1, 0, 0, 54, 1, 0),
    move: spot(0, 1, 66, -66),
    run: spot(0, 1, 33, -155),
    jump: spot(1, 1, -48, -48),
    throttle: spot(1, 1, -48, -48),
    jet: spot(1, 1, -128, -36),
    action: spot(1, 1, -48, -133),
    gear: spot(1, 1, -128, -112),
  };
  if (orient === 'land') {
    return {
      ...common,
      head: spot(0, 0, 0, 0, 0, 0),
      compass: spot(0.5, 0, 0, 0, 0.5, 0),
      suit: spot(0, 1, 70, -132, 0, 1),
    };
  }
  return {
    ...common,
    compass: spot(0, 0, 0, 0, 0, 0),
    head: spot(0, 0, 0, 40, 0, 0),
    hands: spot(1, 0, 0, 106, 1, 0),
    suit: spot(0, 1, 0, -190, 0, 1),
  };
}

const DEVICE_SPREAD: Record<DeviceClass, number> = { phone: 1, tablet: 1.2 };
/** Compact: every key a little smaller and pulled in towards its corner. */
const COMPACT = 0.86;

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const snapAnchor = (v: unknown): Anchor => (v === 0 || v === 1 ? v : 0.5);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The anchor a dragged block takes from where it is: the third of the
 *  safe area its centre is in, so it grows away from the nearest edge. */
export const anchorFor = (frac: number): Anchor => (frac < 1 / 3 ? 0 : frac > 2 / 3 ? 1 : 0.5);

/** A preset's places on this safe area. `scale` is the HUD scale: offsets
 *  grow with it, so a bigger HUD stays an untangled one. */
export function presetPlaces(ctx: HudContext, device: DeviceClass, orient: Orient, safe: Size, preset: PresetId, scale = 1): Record<string, Place> {
  const spots = classicSpots(ctx, orient);
  const k = DEVICE_SPREAD[device] * scale * (preset === 'compact' ? COMPACT : 1);
  const s = preset === 'compact' ? COMPACT : 1;
  const out: Record<string, Place> = {};
  for (const id of controlsFor(ctx)) {
    const sp = spots[id];
    if (!sp) continue;
    const w = Math.max(1, safe.w);
    const h = Math.max(1, safe.h);
    let p: Place = {
      x: clamp((sp.rx * w + sp.dx * k) / w, 0, 1),
      y: clamp((sp.ry * h + sp.dy * k) / h, 0, 1),
      s, o: 1, ax: sp.ax, ay: sp.ay,
    };
    if (preset === 'left') p = mirrorPlace(p);
    out[id] = p;
  }
  return out;
}

/** The same place on the other side of the screen. */
export function mirrorPlace(p: Place): Place {
  return { ...p, x: clamp(1 - p.x, 0, 1), ax: (1 - p.ax) as Anchor };
}

/** A whole layout mirrored left for right. */
export function mirrorLayout(places: Record<string, Place>): Record<string, Place> {
  const out: Record<string, Place> = {};
  for (const [id, p] of Object.entries(places)) out[id] = mirrorPlace(p);
  return out;
}

/** Whatever was read back, made safe: on the screen, in range, a known anchor. */
export function sanitizePlace(raw: unknown, id?: string): Place | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Record<keyof Place, unknown>>;
  if (!finite(r.x) || !finite(r.y)) return null;
  const round = id !== undefined && isRound(id);
  return {
    x: clamp(r.x, 0, 1),
    y: clamp(r.y, 0, 1),
    s: finite(r.s) ? clamp(r.s, SIZE_RANGE[0], SIZE_RANGE[1]) : 1,
    o: finite(r.o) ? clamp(r.o, OPACITY_RANGE[0], OPACITY_RANGE[1]) : 1,
    ax: round ? 0.5 : snapAnchor(r.ax),
    ay: round ? 0.5 : snapAnchor(r.ay),
  };
}

/** Where a control's box lands: its anchor point on the safe area, then
 *  pulled back inside it so nothing is ever cut off. `size` is the
 *  control's own box before scaling; `scale` is its size times the HUD's. */
export function placeBox(p: Place, size: Size, safe: Rect, scale: number): Rect {
  const w = size.w * scale;
  const h = size.h * scale;
  const px = safe.x + p.x * safe.w;
  const py = safe.y + p.y * safe.h;
  const left = w >= safe.w ? safe.x : clamp(px - p.ax * w, safe.x, safe.x + safe.w - w);
  const top = h >= safe.h ? safe.y : clamp(py - p.ay * h, safe.y, safe.y + safe.h - h);
  return { x: left, y: top, w, h };
}

/** The place that puts a box (already inside the safe area) where it is,
 *  anchored by the third it sits in — what a drag in the editor stores. */
export function placeFromBox(box: Rect, safe: Rect, prev: Place, id: string): Place {
  const cx = (box.x + box.w / 2 - safe.x) / Math.max(1, safe.w);
  const cy = (box.y + box.h / 2 - safe.y) / Math.max(1, safe.h);
  const ax: Anchor = isRound(id) ? 0.5 : anchorFor(cx);
  const ay: Anchor = isRound(id) ? 0.5 : anchorFor(cy);
  return {
    ...prev,
    x: clamp((box.x + ax * box.w - safe.x) / Math.max(1, safe.w), 0, 1),
    y: clamp((box.y + ay * box.h - safe.y) / Math.max(1, safe.h), 0, 1),
    ax, ay,
  };
}

/** A dragged box: moved by (dx, dy), kept inside the safe area, and pulled
 *  onto the safe area's edge (or its centre line) when within `snap` px. */
export function dragBox(box: Rect, dx: number, dy: number, safe: Rect, snap = 10): Rect {
  let x = clamp(box.x + dx, safe.x, Math.max(safe.x, safe.x + safe.w - box.w));
  let y = clamp(box.y + dy, safe.y, Math.max(safe.y, safe.y + safe.h - box.h));
  if (x - safe.x < snap) x = safe.x;
  if (safe.x + safe.w - (x + box.w) < snap) x = Math.max(safe.x, safe.x + safe.w - box.w);
  if (Math.abs(x + box.w / 2 - (safe.x + safe.w / 2)) < snap) x = safe.x + safe.w / 2 - box.w / 2;
  if (y - safe.y < snap) y = safe.y;
  if (safe.y + safe.h - (y + box.h) < snap) y = Math.max(safe.y, safe.y + safe.h - box.h);
  return { ...box, x, y };
}

/** Do two boxes cross (touching edges do not count)? */
export const boxesOverlap = (a: Rect, b: Rect, slack = 0.5) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > slack && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > slack;

/** Which of these boxes cross another. Controls that are never on the glass
 *  together (the jump key and the descent's throttle) may share a place. */
const EXCLUSIVE: ReadonlyArray<[string, string]> = [['jump', 'throttle'], ['action', 'throttle'], ['jet', 'throttle'], ['gear', 'throttle'], ['run', 'throttle']];
export function overlapping(boxes: Record<string, Rect>): Set<string> {
  const ids = Object.keys(boxes);
  const out = new Set<string>();
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i], b = ids[j];
      if (EXCLUSIVE.some(([p, q]) => (p === a && q === b) || (p === b && q === a))) continue;
      if (boxesOverlap(boxes[a], boxes[b])) { out.add(a); out.add(b); }
    }
  }
  return out;
}

// ── The store ──

export interface StoredLayout {
  preset: PresetId;
  /** Controls the player moved or resized, over the preset. */
  controls: Record<string, Place>;
}
export interface HudPrefs {
  /** The whole HUD's size. */
  scale: number;
  /** Words under the keys off: icons only. */
  hideLabels: boolean;
  /** By `${device}.${context}.${orient}`. */
  layouts: Record<string, StoredLayout>;
}

const KEY = 'stellar_explore_hud';
const VERSION = 1;
const PRESETS: PresetId[] = ['classic', 'left', 'compact'];
export const presetIds = (): readonly PresetId[] => PRESETS;

export const layoutKey = (device: DeviceClass, ctx: HudContext, orient: Orient) => `${device}.${ctx}.${orient}`;
const KEY_RE = /^(phone|tablet)\.(flight|surface)\.(land|port)$/;

export const defaultPrefs = (): HudPrefs => ({ scale: 1, hideLabels: false, layouts: {} });

/** Parse what was stored, dropping anything unknown or broken. Pure, so it is tested. */
export function parsePrefs(raw: string | null): HudPrefs {
  const d = defaultPrefs();
  if (!raw) return d;
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return d; }
  if (!v || typeof v !== 'object') return d;
  const o = v as { v?: unknown; scale?: unknown; hideLabels?: unknown; layouts?: unknown };
  if (o.v !== VERSION) return d;
  const out: HudPrefs = {
    scale: finite(o.scale) ? clamp(o.scale, SCALE_RANGE[0], SCALE_RANGE[1]) : 1,
    hideLabels: o.hideLabels === true,
    layouts: {},
  };
  if (o.layouts && typeof o.layouts === 'object') {
    for (const [k, l] of Object.entries(o.layouts as Record<string, unknown>)) {
      const m = KEY_RE.exec(k);
      if (!m || !l || typeof l !== 'object') continue;
      const ctx = m[2] as HudContext;
      const sl = l as { preset?: unknown; controls?: unknown };
      const preset = PRESETS.includes(sl.preset as PresetId) ? (sl.preset as PresetId) : 'classic';
      const controls: Record<string, Place> = {};
      if (sl.controls && typeof sl.controls === 'object') {
        for (const id of controlsFor(ctx)) {
          const p = sanitizePlace((sl.controls as Record<string, unknown>)[id], id);
          if (p) controls[id] = p;
        }
      }
      out.layouts[k] = { preset, controls };
    }
  }
  return out;
}

export const serializePrefs = (p: HudPrefs) => JSON.stringify({ v: VERSION, ...p });

/** Every control's place: the stored preset on this safe area, the player's own moves over it. */
export function resolvePlaces(ctx: HudContext, device: DeviceClass, orient: Orient, safe: Size, prefs: HudPrefs): Record<string, Place> {
  const stored = prefs.layouts[layoutKey(device, ctx, orient)];
  const base = presetPlaces(ctx, device, orient, safe, stored?.preset ?? 'classic', prefs.scale);
  const out = { ...base, ...(stored?.controls ?? {}) };
  // The descent's throttle is never on the glass with the jump key: it takes
  // the jump key's place, wherever the player put it, unless placed itself.
  if (ctx === 'surface' && stored?.controls.jump && !stored.controls.throttle) out.throttle = out.jump;
  return out;
}

const listeners = new Set<(p: HudPrefs) => void>();
let current: HudPrefs | null = null;

export function getHudPrefs(): HudPrefs {
  if (current) return current;
  let raw: string | null = null;
  try { raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY); } catch { raw = null; }
  current = parsePrefs(raw);
  return current;
}

export function setHudPrefs(next: HudPrefs): HudPrefs {
  current = parsePrefs(serializePrefs(next));
  try { localStorage.setItem(KEY, serializePrefs(current)); } catch { /* private mode: this session only */ }
  for (const fn of listeners) fn(current);
  return current;
}

export function resetHudPrefs(): HudPrefs {
  try { localStorage.removeItem(KEY); } catch { /* nothing stored */ }
  current = defaultPrefs();
  for (const fn of listeners) fn(current);
  return current;
}

export function onHudPrefsChange(fn: (p: HudPrefs) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Tests only: forget the cached read. */
export function _resetHudCache() { current = null; }

// ── The device ──

/** A phone is a screen whose short side is under 600 CSS px. */
export function deviceClass(w: number, h: number): DeviceClass {
  return Math.min(w, h) < 600 ? 'phone' : 'tablet';
}
export const orientOf = (w: number, h: number): Orient => (w >= h ? 'land' : 'port');
