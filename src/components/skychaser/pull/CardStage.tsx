'use client';

import { useEffect, useRef, useState } from 'react';
import { Expand, X } from 'lucide-react';
import CardFront, { artFor } from '../card/CardFront';
import CardBack from '../card/CardBack';
import '../card/skychaser-card.css';
import { plateFor } from '@/lib/skychaser/plate';

export type StagePhoto = { file: string; alt: string; caption: string; url?: string };

type View = 'item' | 'card' | 'back' | 'photo';

/**
 * The card, held up to look at: the thing itself first, then the printed card,
 * its back, and the real photograph where one exists. Thumbnails under it pick
 * the view; the corner button fills the screen with it.
 */
export default function CardStage({ designation, name, itemCaption, photo }: { designation: string; name: string; itemCaption?: string; photo?: StagePhoto }) {
  const plate = plateFor(designation);
  const [view, setView] = useState<View>('item');
  const [full, setFull] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const closer = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!full) return;
    closer.current?.focus();
    const back = opener.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFull(false);
      // One control in here: Tab stays on it.
      if (e.key === 'Tab') e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      back?.focus();
    };
  }, [full]);

  if (!plate) return null;

  const u = `st${designation.replace(/[^a-zA-Z0-9]/g, '')}`;
  const draw = (v: View) => {
    if (v === 'card') return <div className="gx-stage__card"><CardFront plate={plate} priority u={u} /></div>;
    if (v === 'back') return <div className="gx-stage__card"><CardBack plate={plate} priority u={`${u}b`} /></div>;
    if (v === 'photo' && photo) return <img className="gx-stage__photo" src={photo.file} alt={photo.alt} decoding="async" />;
    return <img className="gx-stage__item" src={artFor(designation)} alt={name} width={880} height={1168} fetchPriority="high" decoding="async" />;
  };
  const views: { key: View; label: string; thumb: string }[] = [
    { key: 'item', label: name, thumb: artFor(designation, true) },
    { key: 'card', label: 'The card', thumb: '' },
    { key: 'back', label: 'The back of the card', thumb: '' },
    ...(photo ? [{ key: 'photo' as const, label: 'The photograph', thumb: photo.file }] : []),
  ];
  const caption = view === 'photo' ? photo?.caption : view === 'item' ? itemCaption : undefined;

  return (
    <div className="gx-stagebox">
      <figure className="gx-stage" data-view={view}>
        {draw(view)}
        {caption && (
          <figcaption>
            {view === 'photo' && photo?.url ? (
              <a href={photo.url} target="_blank" rel="noopener noreferrer">
                {caption}
              </a>
            ) : (
              caption
            )}
          </figcaption>
        )}
        <button ref={opener} type="button" className="gx-stage__full" aria-label="See it full screen" onClick={() => setFull(true)}>
          <Expand size={17} aria-hidden="true" />
        </button>
      </figure>
      <div className="gx-thumbs" role="group" aria-label="Views of the card">
        {views.map((v) => (
          <button key={v.key} type="button" aria-label={v.label} aria-pressed={view === v.key} onClick={() => setView(v.key)}>
            {v.thumb ? (
              <img src={v.thumb} alt="" loading="lazy" decoding="async" />
            ) : (
              <span className="gx-thumbs__card">{v.key === 'card' ? <CardFront plate={plate} small u={`${u}t`} /> : <CardBack plate={plate} u={`${u}u`} />}</span>
            )}
          </button>
        ))}
      </div>
      {full && (
        <div className="gx-full" role="dialog" aria-modal="true" aria-label={name} onClick={() => setFull(false)}>
          {draw(view)}
          <button ref={closer} type="button" className="gx-full__close" aria-label="Close">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
