'use client';

import { useEffect, type RefObject } from 'react';
import {
  controlsFor, deviceClass, getHudPrefs, isRound, nominalSize, onHudPrefsChange, orientOf, placeBox, resolvePlaces,
  type HudContext, type Rect,
} from '@/game/hud-layout';

/** The safe area of a HUD root, read off its probe (an empty box inset by
 *  the root's own edges, so a turned deck's swapped edges are honoured). */
export function safeRect(root: HTMLElement): Rect {
  const probe = root.querySelector<HTMLElement>(':scope > .hud-safe');
  if (probe && probe.offsetWidth > 0) return { x: probe.offsetLeft, y: probe.offsetTop, w: probe.offsetWidth, h: probe.offsetHeight };
  return { x: 0, y: 0, w: root.clientWidth, h: root.clientHeight };
}

const STYLE_KEYS = ['position', 'left', 'top', 'right', 'bottom', 'margin', 'transform-origin', 'scale', 'opacity'] as const;

/** Lay the player's touch layout onto a HUD root: every `[data-hud-id]`
 *  inside it is put where the layout says, at its size and opacity. Runs
 *  once on mount and again only when something changes size or the layout
 *  is edited — never per frame, and never through a React render. */
export function useHudLayout(rootRef: RefObject<HTMLElement | null>, ctx: HudContext, enabled: boolean, deps: readonly unknown[] = []) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !enabled) return;
    let raf = 0;
    const observed = new Set<Element>();
    const ro = new ResizeObserver(() => schedule());
    const apply = () => {
      raf = 0;
      const W = root.clientWidth;
      const H = root.clientHeight;
      if (W === 0 || H === 0) return;
      const prefs = getHudPrefs();
      const safe = safeRect(root);
      const orient = orientOf(W, H);
      const device = deviceClass(window.innerWidth, window.innerHeight);
      root.dataset.hudLayout = 'on';
      root.dataset.hudOrient = orient;
      root.dataset.hudDevice = device;
      root.dataset.hudLabels = prefs.hideLabels ? 'off' : 'on';
      for (const id of controlsFor(ctx)) {
        if (!isRound(id)) continue;
        const n = nominalSize(ctx, device, id, orient);
        root.style.setProperty(`--hz-${id}-w`, `${n.w}px`);
        root.style.setProperty(`--hz-${id}-h`, `${n.h}px`);
      }
      const places = resolvePlaces(ctx, device, orient, safe, prefs);
      // Which thumb steers: the look area is the other side of the glass.
      root.dataset.hudHand = (places.move?.x ?? 0) > 0.5 ? 'left' : 'right';
      for (const el of root.querySelectorAll<HTMLElement>('[data-hud-id]')) {
        const id = el.dataset.hudId ?? '';
        const p = places[id];
        if (!p) continue;
        if (!observed.has(el)) { observed.add(el); ro.observe(el); }
        const own = el.offsetWidth > 0 ? { w: el.offsetWidth, h: el.offsetHeight } : nominalSize(ctx, device, id, orient);
        const s = p.s * prefs.scale;
        const box = placeBox(p, own, safe, s);
        const st = el.style;
        st.position = 'absolute';
        st.left = `${Math.round(box.x)}px`;
        st.top = `${Math.round(box.y)}px`;
        st.right = 'auto';
        st.bottom = 'auto';
        st.margin = '0';
        st.transformOrigin = '0 0';
        st.setProperty('scale', s === 1 ? 'none' : s.toFixed(3));
        st.opacity = p.o >= 0.999 ? '' : p.o.toFixed(2);
        el.dataset.hudAx = String(p.ax);
        el.dataset.hudAy = String(p.ay);
      }
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(apply); };
    ro.observe(root);
    apply();
    const off = onHudPrefsChange(schedule);
    window.addEventListener('orientationchange', schedule);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      off();
      window.removeEventListener('orientationchange', schedule);
      for (const el of root.querySelectorAll<HTMLElement>('[data-hud-id]')) {
        for (const k of STYLE_KEYS) el.style.removeProperty(k);
        delete el.dataset.hudAx;
        delete el.dataset.hudAy;
      }
      for (const k of ['hudLayout', 'hudOrient', 'hudDevice', 'hudLabels', 'hudHand'] as const) delete root.dataset[k];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ctx, ...deps]);
}
