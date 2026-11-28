'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import {
  AlertTriangle, ArrowDownToLine, Backpack, Check, ChevronDown, ChevronUp, ChevronsUp, Compass, Crosshair, Flame, Gauge, Gem, GripHorizontal, Hand,
  LayoutGrid, MapPin, Menu, Move, Orbit, Pause, Radar, Rocket, RotateCcw, Shield, Wind, X, Zap, type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  clamp, deviceClass, editableControls, dragBox, getHudPrefs, isRound, layoutKey, nominalSize, OPACITY_RANGE, orientOf,
  overlapping, placeBox, placeFromBox, presetIds, resolvePlaces, SCALE_RANGE, setHudPrefs, SIZE_RANGE,
  type HudContext, type HudPrefs, type PresetId, type Rect, type StoredLayout,
} from '@/game/hud-layout';
import { safeRect } from '@/components/solar-system/useHudLayout';

const ICONS: Record<HudContext, Record<string, LucideIcon>> = {
  flight: {
    head: MapPin, radar: Radar, status: Gauge, topkeys: Menu, side: Orbit, land: ArrowDownToLine, move: Move,
    fire: Crosshair, weapon: Rocket, boost: ChevronsUp, brake: Pause, gear: Zap,
  },
  surface: {
    head: MapPin, compass: Compass, top: Menu, hands: Gem, suit: Shield, move: Move, run: ChevronsUp,
    action: Hand, jump: Wind, jet: Backpack, gear: Gauge, throttle: Flame,
  },
};

interface HudEditorProps {
  /** Which deck to open on: the one being played, or flight from the title. */
  context: HudContext;
  onClose: () => void;
}

/** "Customize controls": every thumb control of the touch HUD as a stand-in
 *  over the dimmed scene (or the title's sky), to drag where the thumbs want
 *  it, size and fade; presets, a HUD-wide scale, labels on or off. Saved
 *  per device class, deck and orientation (game/hud-layout). */
export function HudEditor({ context, onClose }: HudEditorProps) {
  const t = useTranslations('play.hudEditor');
  const stageRef = useRef<HTMLDivElement>(null);
  const [ctx, setCtx] = useState<HudContext>(context);
  const [frame, setFrame] = useState<{ safe: Rect; w: number; h: number; rotated: boolean } | null>(null);
  const [prefs] = useState<HudPrefs>(getHudPrefs);
  const [scale, setScale] = useState(prefs.scale);
  const [hideLabels, setHideLabels] = useState(prefs.hideLabels);
  const [picked, setPicked] = useState<string | null>(null);
  /** Unsaved layouts, per deck, keyed like the store. */
  const [drafts, setDrafts] = useState<Record<string, StoredLayout>>({});
  const drag = useRef<{ id: string; pointer: number; x: number; y: number; box: Rect } | null>(null);
  const panelDrag = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const [panelAt, setPanelAt] = useState({ x: 0, y: 0 });
  /** The panel folded down to its title bar and keys, to see the whole deck. */
  const [folded, setFolded] = useState(false);
  /** A control is being dragged: the panel fades out of the way. */
  const [dragging, setDragging] = useState(false);

  // The stage is measured, not the window: inside a turned shell its width is the screen's height.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => setFrame({ safe: safeRect(stage), w: stage.clientWidth, h: stage.clientHeight, rotated: !!stage.closest('[data-rotate="cw"]') });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  const device = deviceClass(typeof window === 'undefined' ? 800 : window.innerWidth, typeof window === 'undefined' ? 400 : window.innerHeight);
  const orient = frame ? orientOf(frame.w, frame.h) : 'land';
  const key = layoutKey(device, ctx, orient);
  const stored: StoredLayout = drafts[key] ?? prefs.layouts[key] ?? { preset: 'classic', controls: {} };
  const ids = editableControls(ctx);
  const places = useMemo(
    () => frame ? resolvePlaces(ctx, device, orient, frame.safe, { scale, hideLabels, layouts: { [key]: stored } }) : {},
    [ctx, device, orient, frame, scale, hideLabels, key, stored],
  );
  const boxes = useMemo(() => {
    const out: Record<string, Rect> = {};
    if (!frame) return out;
    for (const id of ids) {
      const p = places[id];
      if (p) out[id] = placeBox(p, nominalSize(ctx, device, id, orient), frame.safe, p.s * scale);
    }
    return out;
  }, [frame, ids, places, ctx, device, orient, scale]);
  const clashes = useMemo(() => overlapping(boxes), [boxes]);

  const update = (fn: (l: StoredLayout) => StoredLayout) => setDrafts((d) => ({ ...d, [key]: fn(d[key] ?? stored) }));
  const setPlace = (id: string, patch: Partial<{ s: number; o: number }>) => {
    const p = places[id];
    if (!p) return;
    update((l) => ({ ...l, controls: { ...l.controls, [id]: { ...p, ...patch } } }));
  };
  /** The finger's travel in the stage's own axes (a turned shell turns it back). */
  const local = (dx: number, dy: number): [number, number] => (frame?.rotated ? [dy, -dx] : [dx, dy]);

  const grab = (id: string) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (drag.current || e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setPicked(id);
      const box = boxes[id];
      if (box) { drag.current = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, box }; setDragging(true); }
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!d || d.pointer !== e.pointerId || !frame) return;
      const [dx, dy] = local(e.clientX - d.x, e.clientY - d.y);
      const box = dragBox(d.box, dx, dy, frame.safe);
      const prev = places[id];
      if (!prev) return;
      const next = placeFromBox(box, frame.safe, prev, id);
      update((l) => ({ ...l, controls: { ...l.controls, [id]: next } }));
    },
    onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => { if (drag.current?.pointer === e.pointerId) { drag.current = null; setDragging(false); } },
    onPointerCancel: (e: ReactPointerEvent<HTMLDivElement>) => { if (drag.current?.pointer === e.pointerId) { drag.current = null; setDragging(false); } },
  });
  const panelGrip = {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      panelDrag.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY };
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      const d = panelDrag.current;
      if (!d || d.pointer !== e.pointerId || !frame) return;
      const [dx, dy] = local(e.clientX - d.x, e.clientY - d.y);
      d.x = e.clientX; d.y = e.clientY;
      setPanelAt((at) => ({ x: clamp(at.x + dx, -frame.w / 2 + 80, frame.w / 2 - 80), y: clamp(at.y + dy, -frame.h / 2 + 40, frame.h / 2 - 40) }));
    },
    onPointerUp: () => { panelDrag.current = null; },
    onPointerCancel: () => { panelDrag.current = null; },
  };

  const save = () => {
    const layouts = { ...prefs.layouts, ...drafts };
    setHudPrefs({ scale, hideLabels, layouts });
    onClose();
  };
  const sel = picked && places[picked] ? places[picked] : null;
  const label = (id: string) => t(`controls.${ctx}.${id}`);

  return (
    <div className="hud-editor" role="dialog" aria-label={t('title')} data-labels={hideLabels ? 'off' : 'on'} onPointerDown={(e) => { if (e.target === e.currentTarget) setPicked(null); }}>
      <div ref={stageRef} className="hud-editor__stage" onPointerDown={(e) => { if (e.target === e.currentTarget) setPicked(null); }}>
        <div className="hud-safe hud-editor__safe" aria-hidden />
        {frame && ids.map((id) => {
          const box = boxes[id];
          const p = places[id];
          if (!box || !p) return null;
          const n = nominalSize(ctx, device, id, orient);
          const Icon = ICONS[ctx][id] ?? LayoutGrid;
          const style = { left: box.x, top: box.y, width: n.w, height: n.h, scale: String(p.s * scale), opacity: Math.max(0.45, p.o) } as CSSProperties;
          return (
            <div key={id} className="hud-editor__ctl" data-id={id} data-round={isRound(id)} data-picked={picked === id} data-clash={clashes.has(id)} style={style}
              role="button" tabIndex={0} aria-label={label(id)} aria-pressed={picked === id} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setPicked(id); }} {...grab(id)}>
              <Icon size={isRound(id) ? Math.min(26, n.w * 0.36) : 16} aria-hidden />
              <span>{label(id)}</span>
            </div>
          );
        })}
      </div>

      <div className="hud-editor__panel" data-folded={folded} data-dragging={dragging} style={{ translate: `${panelAt.x}px ${panelAt.y}px` } as CSSProperties}>
        <div className="hud-editor__grip" {...panelGrip}>
          <GripHorizontal size={16} aria-hidden />
          <span className="hud-editor__title">{t('title')}</span>
          <span className="hud-editor__where">{t(`device.${device}`)} · {t(`orient.${orient}`)}</span>
          <button type="button" className="hud-editor__fold" onPointerDown={(e) => e.stopPropagation()} onClick={() => setFolded((f) => !f)}
            aria-expanded={!folded} aria-label={t(folded ? 'unfold' : 'fold')} title={t(folded ? 'unfold' : 'fold')}>
            {folded ? <ChevronDown size={18} aria-hidden /> : <ChevronUp size={18} aria-hidden />}
          </button>
        </div>
        <div className="hud-editor__cols">
        <div className="hud-editor__col">
        <div className="hud-editor__row" role="group" aria-label={t('context')}>
          {(['flight', 'surface'] as const).map((c) => (
            <button key={c} type="button" className="hud-editor__chip" aria-pressed={ctx === c} onClick={() => { setCtx(c); setPicked(null); }}>{t(`contexts.${c}`)}</button>
          ))}
        </div>
        <div className="hud-editor__row" role="group" aria-label={t('presets')}>
          {presetIds().map((id: PresetId) => (
            <button key={id} type="button" className="hud-editor__chip" aria-pressed={stored.preset === id && Object.keys(stored.controls).length === 0}
              onClick={() => { update(() => ({ preset: id, controls: {} })); setPicked(null); }}>{t(`preset.${id}`)}</button>
          ))}
        </div>
        </div>
        <div className="hud-editor__col">
        {sel && picked ? (
          <div className="hud-editor__sel">
            <p className="hud-editor__picked">{label(picked)}</p>
            <label className="hud-editor__slider">
              <span>{t('size')} <b>{Math.round(sel.s * 100)}%</b></span>
              <input type="range" min={SIZE_RANGE[0]} max={SIZE_RANGE[1]} step={0.05} value={sel.s} onChange={(e) => setPlace(picked, { s: Number(e.target.value) })} />
            </label>
            <label className="hud-editor__slider">
              <span>{t('opacity')} <b>{Math.round(sel.o * 100)}%</b></span>
              <input type="range" min={OPACITY_RANGE[0]} max={OPACITY_RANGE[1]} step={0.05} value={sel.o} onChange={(e) => setPlace(picked, { o: Number(e.target.value) })} />
            </label>
          </div>
        ) : (
          <div className="hud-editor__sel">
            <p className="hud-editor__hint">{t('hint')}</p>
            <label className="hud-editor__slider">
              <span>{t('hudScale')} <b>{Math.round(scale * 100)}%</b></span>
              <input type="range" min={SCALE_RANGE[0]} max={SCALE_RANGE[1]} step={0.05} value={scale} onChange={(e) => setScale(Number(e.target.value))} />
            </label>
            <label className="hud-editor__check">
              <input type="checkbox" checked={hideLabels} onChange={(e) => setHideLabels(e.target.checked)} />
              <span>{t('hideLabels')}</span>
            </label>
          </div>
        )}
        </div>
        </div>
        {clashes.size > 0 && <p className="hud-editor__warn" role="status"><AlertTriangle size={14} aria-hidden />{t('overlap', { n: clashes.size })}</p>}
        <div className="hud-editor__actions">
          <button type="button" className="hud-editor__btn" onClick={() => { update(() => ({ preset: 'classic', controls: {} })); setScale(1); setHideLabels(false); setPicked(null); }}>
            <RotateCcw size={16} aria-hidden /><span>{t('reset')}</span>
          </button>
          <button type="button" className="hud-editor__btn" onClick={onClose}><X size={16} aria-hidden /><span>{t('cancel')}</span></button>
          <button type="button" className="hud-editor__btn hud-editor__btn--save" onClick={save}><Check size={16} aria-hidden /><span>{t('save')}</span></button>
        </div>
      </div>
    </div>
  );
}
