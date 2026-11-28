'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Aperture, Eye, EyeOff, RotateCcw, X } from 'lucide-react';
import { photo, PHOTO_EXPOSURE, PHOTO_FOCUS, PHOTO_FOV, PHOTO_ROLL } from '@/game/photo-mode';
import { PHOTO_FILTERS } from '@/game/photo-fx';
import { unlockPointer } from '@/game/console';

interface PhotoModeProps {
  /** The game is being played (not paused, loading or on the title): P is listened for. */
  playing: boolean;
  /** The shell is drawn a quarter turn round: a drag is turned back with it. */
  turned?: boolean;
}

/** Keys that fly the camera's pivot: right, up, forward. */
const PAN_KEYS: Record<string, [number, number, number]> = {
  KeyA: [-1, 0, 0], KeyD: [1, 0, 0], ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0],
  KeyW: [0, 0, 1], KeyS: [0, 0, -1], ArrowUp: [0, 0, 1], ArrowDown: [0, 0, -1],
  KeyE: [0, 1, 0], KeyQ: [0, -1, 0],
};
/** Of the framing distance, per second. */
const PAN_SPEED = 0.6;

/** The photo mode panel and the glass over the scene that takes the drags. */
export function PhotoMode({ playing, turned }: PhotoModeProps) {
  const t = useTranslations('play.photo');
  const s = useSyncExternalStore(photo.subscribe, photo.get, photo.get);
  const [panel, setPanel] = useState(true);
  const [note, setNote] = useState<'' | 'saved' | 'failed'>('');
  const [touch, setTouch] = useState(false);
  // The tap that opened photo mode is still coming up: it must not land on
  // the panel's keys (the exit sits where the HUD's photo key was).
  const [armed, setArmed] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; x: number; y: number } | null>(null);
  const turnedRef = useRef(turned);
  turnedRef.current = turned;
  const playingRef = useRef(playing);
  playingRef.current = playing;

  useEffect(() => { setTouch(window.matchMedia('(pointer: coarse)').matches); }, []);

  // P asks for photo mode while playing; inside it, the keys are its own.
  useEffect(() => {
    const held = new Set<string>();
    let raf = 0;
    let last = 0;
    const fly = (now: number) => {
      raf = 0;
      if (!held.size || !photo.get().active) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      let r = 0; let u = 0; let f = 0;
      for (const k of held) { const v = PAN_KEYS[k]; if (v) { r += v[0]; u += v[1]; f += v[2]; } }
      photo.pan(r * PAN_SPEED * dt, u * PAN_SPEED * dt, f * PAN_SPEED * dt);
      raf = requestAnimationFrame(fly);
    };
    const onKey = (e: KeyboardEvent) => {
      const active = photo.get().active;
      if (!active) {
        if (e.code === 'KeyP' && !e.repeat && playingRef.current && !e.metaKey && !e.ctrlKey && !(e.target instanceof HTMLInputElement)) {
          photo.request();
          e.preventDefault();
          e.stopImmediatePropagation();
        }
        return;
      }
      // Browser chords (reload, devtools, zoom) go through.
      if (e.metaKey || e.ctrlKey) return;
      if (e.target instanceof HTMLInputElement && e.code !== 'Escape' && e.code !== 'KeyP') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') photo.exit();
      else if (e.code === 'KeyR') photo.resetView();
      else if (e.code === 'KeyH') setPanel((v) => !v);
      else if (e.code === 'Enter') void photo.capture();
      else if (PAN_KEYS[e.code]) {
        held.add(e.code);
        if (!raf) { last = 0; raf = requestAnimationFrame(fly); }
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (!held.delete(e.code)) return;
      e.stopPropagation();
    };
    const onBlur = () => held.clear();
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onUp, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onUp, true);
      window.removeEventListener('blur', onBlur);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // In photo mode the pointer is free (a held lock is let go, and one taken
  // late is let go again), the HUD is hidden, and leaving play leaves it.
  useEffect(() => {
    if (!s.active) return;
    unlockPointer();
    const onLock = () => { if (document.pointerLockElement) unlockPointer(); };
    document.addEventListener('pointerlockchange', onLock);
    document.body.dataset.photo = '1';
    setArmed(false);
    const arm = window.setTimeout(() => setArmed(true), 450);
    return () => {
      window.clearTimeout(arm);
      document.removeEventListener('pointerlockchange', onLock);
      delete document.body.dataset.photo;
    };
  }, [s.active]);
  useEffect(() => { if (!playing && photo.get().active) photo.exit(); }, [playing]);
  useEffect(() => () => photo.exit(), []);
  useEffect(() => {
    if (!note) return;
    const id = window.setTimeout(() => setNote(''), 1800);
    return () => window.clearTimeout(id);
  }, [note]);

  if (!s.active) return null;

  const turn = (dx: number, dy: number): [number, number] => (turnedRef.current ? [dy, -dx] : [dx, dy]);
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* no live pointer */ }
    pinch.current = null;
    e.stopPropagation();
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = pointers.current.get(e.pointerId);
    if (!p) return;
    e.stopPropagation();
    const dx = e.clientX - p.x; const dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.current.size === 1) {
      const [x, y] = turn(dx, dy);
      photo.orbit(x, y);
      return;
    }
    // Two fingers: the spread zooms, the pair moving together flies the pivot.
    const [a, b] = [...pointers.current.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    const mx = (a.x + b.x) / 2; const my = (a.y + b.y) / 2;
    const prev = pinch.current;
    pinch.current = { d, x: mx, y: my };
    if (!prev || d < 1) return;
    photo.zoom(prev.d / d);
    const span = Math.max(window.innerWidth, window.innerHeight);
    const [x, y] = turn(mx - prev.x, my - prev.y);
    photo.pan((-x / span) * 1.5, (y / span) * 1.5, 0);
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    pinch.current = null;
  };
  const capture = async () => {
    const ok = await photo.capture();
    setNote(ok ? 'saved' : 'failed');
  };
  const range = (id: string, label: string, value: number, [min, max]: [number, number], step: number, shown: string, on: (v: number) => void) => (
    <div className="photo-mode__row">
      <label htmlFor={id}>{label} <b>{shown}</b></label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => on(Number(e.target.value))} />
    </div>
  );

  return (
    <div className="photo-mode" data-panel={panel} data-touch={touch} data-armed={armed}>
      <div className="photo-mode__glass" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onWheel={(e) => { e.stopPropagation(); photo.zoom(e.deltaY > 0 ? 1.1 : 1 / 1.1); }}
        onContextMenu={(e) => e.preventDefault()} aria-hidden />
      <div className="photo-mode__bar">
        <span className="photo-mode__title"><Aperture size={16} aria-hidden />{t('title')}</span>
        <button type="button" className="photo-mode__icon" onClick={() => setPanel((v) => !v)} aria-label={t(panel ? 'hidePanel' : 'showPanel')} title={t(panel ? 'hidePanel' : 'showPanel')}>
          {panel ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
        </button>
        <button type="button" className="photo-mode__icon" onClick={() => photo.resetView()} aria-label={t('reset')} title={t('reset')}><RotateCcw size={17} aria-hidden /></button>
        <button type="button" className="photo-mode__icon photo-mode__exit" onClick={() => photo.exit()} aria-label={t('exit')} title={t('exit')}><X size={18} aria-hidden /></button>
      </div>
      {panel && (
        <div className="photo-mode__panel" role="dialog" aria-label={t('title')}>
          <div className="photo-mode__filters" role="radiogroup" aria-label={t('filter')}>
            {PHOTO_FILTERS.map((f) => (
              <button key={f} type="button" role="radio" aria-checked={s.filter === f} data-filter={f} className="photo-mode__chip" onClick={() => photo.set({ filter: f })}>{t(`filters.${f}`)}</button>
            ))}
          </div>
          {range('pm-fov', t('fov'), s.fov, PHOTO_FOV, 1, `${Math.round(s.fov)}°`, (v) => photo.set({ fov: v }))}
          {range('pm-roll', t('roll'), s.roll, [-PHOTO_ROLL, PHOTO_ROLL], 1, `${Math.round(s.roll)}°`, (v) => photo.set({ roll: v }))}
          {range('pm-exp', t('exposure'), s.exposure, PHOTO_EXPOSURE, 0.1, `${s.exposure > 0 ? '+' : ''}${s.exposure.toFixed(1)}`, (v) => photo.set({ exposure: v }))}
          {range('pm-focus', t('focus'), s.focus, PHOTO_FOCUS, 0.05, `${s.focus.toFixed(2)}×`, (v) => photo.set({ focus: v }))}
          {range('pm-ap', t('aperture'), s.aperture, [0, 1], 0.05, `${Math.round(s.aperture * 100)}%`, (v) => photo.set({ aperture: v }))}
          <p className="photo-mode__hint">{t(touch ? 'hintTouch' : 'hint')}</p>
        </div>
      )}
      <button type="button" className="photo-mode__capture" onClick={() => void capture()} disabled={s.saving} aria-label={t('capture')} title={t('capture')}>
        <span className="photo-mode__shutter" aria-hidden />
        <span className="photo-mode__capture-label">{s.saving ? t('saving') : t('capture')}</span>
      </button>
      {note && <p className="photo-mode__note" role="status" data-tone={note}>{t(note)}</p>}
    </div>
  );
}
