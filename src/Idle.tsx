import { useEffect, useId, useRef, useState } from 'react';
import { Btn, Icon } from './ui.tsx';
import { t } from './words.ts';

/* Logs out when nobody uses the app. The time of the last use is shared by all tabs of this browser, so work in one tab keeps the others open. */
const KEY = 'lastUse', USES = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
export const usedNow = () => localStorage.setItem(KEY, String(Date.now()));
const quietFor = () => { const at = Number(localStorage.getItem(KEY)); return at ? Math.max(0, Date.now() - at) : 0; };
export const idleOver = (minutes: number) => quietFor() >= minutes * 60_000;

export function IdleWatch({ minutes, out }: { minutes: number; out: () => Promise<void> }) {
  const [left, setLeft] = useState<number>();
  useEffect(() => {
    // The warning comes one minute before, or half-way when the time is only one minute.
    const total = minutes * 60_000, warnAt = total - Math.min(60_000, total / 2); let gone = false, wrote = 0;
    const check = () => {
      const quiet = quietFor(); if (gone) return;
      if (quiet >= total) { gone = true; void out(); return; }
      setLeft(quiet >= warnAt ? Math.ceil((total - quiet) / 1000) : undefined);
    };
    // Once the warning is open, only its button counts. A computer that slept is checked before the first movement counts.
    const used = () => { if (Date.now() - wrote < 1000) return; if (quietFor() >= warnAt) return check(); wrote = Date.now(); usedNow(); };
    if (!localStorage.getItem(KEY)) usedNow();
    check(); const id = setInterval(check, 1000);
    for (const e of USES) addEventListener(e, used, { passive: true, capture: true });
    return () => { clearInterval(id); for (const e of USES) removeEventListener(e, used, { capture: true }); };
  }, [minutes, out]);
  return left === undefined ? null : <Warning left={left} onStay={() => { usedNow(); setLeft(undefined); }} onOut={() => void out()} />;
}
function Warning({ left, onStay, onOut }: { left: number; onStay: () => void; onOut: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog className="renewal idle" ref={ref} role="alertdialog" aria-labelledby={id} aria-describedby={id + 't'} onCancel={e => { e.preventDefault(); onStay(); }}>
    <header className="warn"><Icon name="clock" /><div><h2 id={id}>{t('idleTitle')}</h2><p id={id + 't'}>{t('idleText', { n: left })}</p></div></header>
    <footer><Btn type="button" kind="quiet" onClick={onOut}>{t('logout')}</Btn><Btn type="button" kind="main" autoFocus onClick={onStay}>{t('stayIn')}</Btn></footer></dialog>;
}
