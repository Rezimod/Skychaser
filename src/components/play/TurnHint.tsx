'use client';

import { useEffect, useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

const SEEN = 'stellar_explore_turn_hint';
const SHOW_MS = 7000;

/** Upright on a phone the game plays, but sideways is the cockpit it was
 *  laid out for: one line, once, that says so — out of the way of the
 *  thumbs, gone by itself. A deck the player has turned already says nothing. */
export function TurnHint({ turned }: { turned: boolean }) {
  const t = useTranslations('play');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (turned) { setOpen(false); return; }
    const upright = window.matchMedia('(orientation: portrait) and (pointer: coarse) and (max-width: 599px)');
    const check = () => {
      if (!upright.matches) { setOpen(false); return; }
      try {
        if (localStorage.getItem(SEEN)) return;
        localStorage.setItem(SEEN, '1');
      } catch { /* private mode: shown, not remembered */ }
      setOpen(true);
    };
    check();
    upright.addEventListener('change', check);
    return () => upright.removeEventListener('change', check);
  }, [turned]);
  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => setOpen(false), SHOW_MS);
    return () => window.clearTimeout(id);
  }, [open]);
  if (!open) return null;
  return (
    <div className="turn-hint" role="status">
      <Smartphone size={18} aria-hidden className="turn-hint__icon" />
      <p>{t('turnHint')}</p>
      <button type="button" onClick={() => setOpen(false)} aria-label={t('back')}><X size={16} aria-hidden /></button>
    </div>
  );
}
