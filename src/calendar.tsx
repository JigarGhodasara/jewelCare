import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { addDays, longDay, today } from './time.ts';
import { Icon } from './ui.tsx';
import { t } from './words.ts';

/* The date box used everywhere: type 24/12/2026, or click and choose from the calendar. Days are kept as 2026-12-24. */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const show = (d: string) => d && d.split('-').reverse().join('/');
const two = (n: number) => String(n).padStart(2, '0');
/** Reads 24/12/2026, 24-12-26, 24.12.2026 or 24122026. Returns undefined when it is not a real day. */
function read(text: string, finished: boolean, min = '2000', max = '9999') {
  const m = /^\s*(\d{1,2})\D(\d{1,2})\D(\d{4}|\d{2})\s*$/.exec(text) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(text.trim());
  if (!m || (m[3]!.length === 2 && !finished)) return;
  // A birthday typed as 12/04/85 is in 1985, because 2085 is still to come.
  const rest = `-${two(+m[2]!)}-${two(+m[1]!)}`, day = m[3]!.length === 4 ? m[3] + rest : (min < '2000' && '20' + m[3] + rest > max ? '19' : '20') + m[3] + rest, real = new Date(day + 'T00:00:00Z');
  return day.slice(0, 4) >= min.slice(0, 4) && !isNaN(+real) && real.toISOString().slice(0, 10) === day ? day : undefined;
}
const addMonths = (day: string, n: number) => {
  const first = new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1 + n, 1)), last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return first.toISOString().slice(0, 8) + two(Math.min(+day.slice(8), last));
};

export function DateBox({ id, label, value, onChange, min, max, invalid, describedBy, disabled }: { id?: string; label?: string; value: string; onChange: (day: string) => void; min?: string; max?: string; invalid?: boolean; describedBy?: string; disabled?: boolean }) {
  const now = today(), fits = (d: string) => (!min || d >= min) && (!max || d <= max), near = (d: string) => min && d < min ? min : max && d > max ? max : d;
  const [open, setOpen] = useState(false), [draft, setDraft] = useState<string>(), [at, setAt] = useState(value || near(now)), [months, setMonths] = useState(false);
  const box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null), pop = useRef<HTMLDivElement>(null), move = useRef(false), own = useId();
  const typed = draft === undefined ? undefined : read(draft, true, min && min < '2000' ? min : undefined, max), wrong = draft !== undefined && draft.length >= 8 && (!typed || !fits(typed));
  // On a phone a date of birth is quicker to type, so the keyboard opens too, and the calendar makes room for it while typing. Other dates are near today: there the calendar is enough.
  const touch = matchMedia('(pointer: coarse)').matches, long = !!min && min < '2000', quiet = touch && draft !== undefined;
  const problem = !typed ? 'badDate' : max && typed > max ? 'noFuture' : 'past_date';
  const start = () => { if (open || disabled) return; setAt(value || near(now)); setMonths(false); setOpen(true); };
  const close = () => { setOpen(false); setDraft(undefined); };
  const choose = (d: string) => { if (d !== value) onChange(d); close(); input.current?.focus({ preventScroll: true }); };
  /** Leaving the box keeps a correct date and puts the old one back when the text is not a date that can be used. */
  const finish = () => { if (draft !== undefined) { if (!draft.trim()) onChange(''); else if (typed && fits(typed) && typed !== value) onChange(typed); } close(); };
  /** Only the digits are needed: 21112001 becomes 21/11/2001 while typing. */
  const type = (text: string) => {
    let next = text.replace(/[^\d/.\- ]/g, '').replace(/[.\- ]/g, '/').replace(/^(\d{2})(?=\d)/, '$1/').replace(/^(\d{1,2}\/\d{2})(?=\d)/, '$1/').slice(0, 10);
    if (next.length > (draft ?? show(value)).length && /^(\d{2}|\d{1,2}\/\d{2})$/.test(next)) next += '/';
    setDraft(next); setMonths(false); if (!open) setOpen(true);
    const d = read(next, false, min && min < '2000' ? min : undefined, max); if (d) { setAt(near(d)); if (fits(d) && d !== value) onChange(d); }
  };

  // The calendar sits above everything else, centred under its box, and always inside the window.
  useLayoutEffect(() => {
    const p = pop.current; if (!open || !p) return;
    if (p.showPopover && !p.matches(':popover-open')) p.showPopover();
    const place = () => {
      const b = box.current!.getBoundingClientRect(), high = window.visualViewport?.height ?? innerHeight, up = b.bottom + 8 + p.offsetHeight > high - 8 && b.top - 8 - p.offsetHeight >= 8;
      p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, b.left + b.width / 2 - p.offsetWidth / 2)) + 'px';
      p.style.top = Math.max(8, up ? b.top - 8 - p.offsetHeight : Math.min(b.bottom + 8, high - p.offsetHeight - 8)) + 'px';
    };
    place(); addEventListener('resize', place); window.visualViewport?.addEventListener('resize', place); addEventListener('scroll', place, true);
    return () => { removeEventListener('resize', place); window.visualViewport?.removeEventListener('resize', place); removeEventListener('scroll', place, true); };
  }, [open, value, quiet]);
  const latest = useRef(finish); latest.current = finish;
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) latest.current(); };
    addEventListener('pointerdown', away, true); return () => removeEventListener('pointerdown', away, true);
  }, [open]);
  useEffect(() => { if (move.current) { move.current = false; pop.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true }); } }, [at, months]);

  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); close(); input.current?.focus({ preventScroll: true }); return; }
    if (e.target === input.current) {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) start(); move.current = true; setTimeout(() => { move.current = false; pop.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true }); }); }
      else if (e.key === 'Tab' && open && !wrong) finish(); // on to the next box, not into the calendar
      else if (e.key === 'Enter' && open) { e.preventDefault(); if (!wrong) finish(); }
      return;
    }
    if (!(e.target as HTMLElement).closest('.days, .months')) return;
    const week = new Date(at + 'T00:00:00Z').getUTCDay();
    const next = months ? { ArrowLeft: addMonths(at, -1), ArrowRight: addMonths(at, 1), ArrowUp: addMonths(at, -3), ArrowDown: addMonths(at, 3), PageUp: addMonths(at, -12), PageDown: addMonths(at, 12) }[e.key]
      : { ArrowLeft: addDays(at, -1), ArrowRight: addDays(at, 1), ArrowUp: addDays(at, -7), ArrowDown: addDays(at, 7), Home: addDays(at, -week), End: addDays(at, 6 - week), PageUp: addMonths(at, -1), PageDown: addMonths(at, 1) }[e.key];
    if (next) { e.preventDefault(); const d = near(next); if (d !== at) { move.current = true; setAt(d); } }
  };

  const year = at.slice(0, 4), month = at.slice(0, 7), first = month + '-01', from = addDays(first, -new Date(first + 'T00:00:00Z').getUTCDay());
  const step = months ? 12 : 1, before = addMonths(first, -step), after = addMonths(first, step);
  const canBack = !min || (months ? before.slice(0, 4) >= min.slice(0, 4) : before.slice(0, 7) >= min.slice(0, 7)), canNext = !max || (months ? after.slice(0, 4) <= max.slice(0, 4) : after.slice(0, 7) <= max.slice(0, 7));
  return <div className="datebox" ref={box} onKeyDown={keys} onBlur={e => { if (e.relatedTarget && !box.current?.contains(e.relatedTarget)) finish(); }}>
    <input ref={input} id={id} type="text" role="combobox" aria-label={label} aria-haspopup="dialog" aria-expanded={open} aria-controls={open && !quiet ? own : undefined} aria-invalid={invalid || wrong || undefined} aria-describedby={wrong ? own + 'n' : describedBy}
      inputMode={touch && !long ? 'none' : 'numeric'} autoComplete="off" placeholder="DD/MM/YYYY" disabled={disabled} value={draft ?? show(value)} onChange={e => type(e.target.value)} onClick={e => { if (!open) { e.currentTarget.select(); start(); } }} />
    {open && !quiet && <div ref={pop} id={own} className="cal" popover="manual" role="dialog" aria-label={t('chooseADate')} onMouseDown={e => e.preventDefault()}>
      <header><button type="button" aria-label={t(months ? 'yearBefore' : 'monthBefore')} disabled={!canBack} onClick={() => setAt(near(addMonths(at, -step)))}><Icon name="back" /></button>
        <button type="button" className="which" aria-live="polite" aria-expanded={months} aria-label={`${months ? year : `${MONTHS[+at.slice(5, 7) - 1]} ${year}`}, ${t(months ? 'showDays' : 'showMonths')}`} onClick={() => setMonths(!months)}>{months ? year : `${MONTHS[+at.slice(5, 7) - 1]} ${year}`}<Icon name="down" /></button>
        <button type="button" className="fwd" aria-label={t(months ? 'yearAfter' : 'monthAfter')} disabled={!canNext} onClick={() => setAt(near(addMonths(at, step)))}><Icon name="back" /></button></header>
      {months ? <div className="months">{MONTHS.map((name, i) => { const m = `${year}-${two(i + 1)}`; return <button key={name} type="button" aria-label={`${name} ${year}`} tabIndex={m === month ? 0 : -1} aria-pressed={m === value.slice(0, 7)} aria-current={m === now.slice(0, 7) ? 'date' : undefined} disabled={(!!min && m < min.slice(0, 7)) || (!!max && m > max.slice(0, 7))} onClick={() => { move.current = pop.current!.contains(document.activeElement); setAt(near(addMonths(at, i + 1 - +at.slice(5, 7)))); setMonths(false); }}>{name.slice(0, 3)}</button>; })}</div>
        : <div className="days">{WEEK.map(w => <span key={w} aria-hidden="true">{w}</span>)}{Array.from({ length: 42 }, (_, i) => addDays(from, i)).map(d => <button key={d} type="button" className={d.slice(0, 7) === month ? '' : 'other'} aria-label={longDay(d)} tabIndex={d === at ? 0 : -1} aria-pressed={d === value} aria-current={d === now ? 'date' : undefined} disabled={!fits(d)} onClick={() => choose(d)}>{+d.slice(8)}</button>)}</div>}
      <footer>{wrong ? <p id={own + 'n'} role="alert">{t(problem)}</p> : <><small>{t('typeDate')}</small>{fits(now) && <button type="button" onClick={() => choose(now)}>{t('today')}</button>}</>}</footer>
    </div>}{quiet && wrong && <p id={own + 'n'} role="alert" className="error">{t(problem)}</p>}</div>;
}
/** The date box with its name above it, for forms. */
export function DateField({ label, error, ...rest }: { label: string; error?: string; value: string; onChange: (day: string) => void; min?: string; max?: string; disabled?: boolean }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label><div className="input"><DateBox {...rest} id={id} invalid={!!error} describedBy={error ? id + 'n' : undefined} /></div>{error && <p id={id + 'n'} className="error">{error}</p>}</div>;
}
