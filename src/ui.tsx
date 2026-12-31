import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type FormEvent, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { ApiError, api } from './api.ts';
import { t, type Key } from './words.ts';

const PATHS = {
  settings: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5M8 14.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5',
  clock: 'M12 3a9 9 0 100 18 9 9 0 000-18M12 7v5l3.500 2',
  changePassword: 'M7 11h10a1.500 1.500 0 011.500 1.500v6A1.500 1.500 0 0117 20H7a1.500 1.500 0 01-1.500-1.500v-6A1.500 1.500 0 017 11zM8.500 11V8a3.500 3.500 0 017 0v3',
  branchProfile: 'M12 21s7-6 7-11.500a7 7 0 10-14 0C5 15 12 21 12 21zM12 12a2.500 2.500 0 100-5 2.500 2.500 0 000 5z',
  profile: 'M5 20V5a1 1 0 011-1h8a1 1 0 011 1v15M15 10h3a1 1 0 011 1v9M3 20h18M8.500 8h3M8.500 12h3M8.500 16h3',
  dashboard: 'M4 11l8-7 8 7v8a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z',
  customers: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4.500 20c.6-3.500 3.600-5 7.500-5s6.900 1.500 7.500 5',
  inquiries: 'M5 5h14a1 1 0 011 1v9a1 1 0 01-1 1h-7l-4.500 4v-4H5a1 1 0 01-1-1V6a1 1 0 011-1zM8 9h8M8 12h5',
  products: 'M12 21a6.500 6.500 0 100-13 6.500 6.500 0 000 13zM9.500 3h5L16 5.500 12 8.500 8 5.500z',
  tasks: 'M4 6.500l1.500 1.500L8 5M4 16.500l1.500 1.500L8 15M12 7h8M12 17h8',
  repairs: 'M14.700 6.300a1 1 0 000 1.400l1.600 1.600a1 1 0 001.400 0l3.200-3.200a5.500 5.500 0 01-7.300 7.300l-6.200 6.200a2 2 0 01-2.900-2.900l6.200-6.200a5.500 5.500 0 017.300-7.300z',
  karigars: 'M4 20l8.500-8.500M10 5l9 9-2.500 2.500-9-9zM10 5l2-2 9 9-2 2',
  orders: 'M7 4h10l4 5.500L12 20 3 9.500zM3 9.500h18M9 9.500L12 20l3-10.500L12 4z',
  reports: 'M4 20h16M7 16v-5M12 16V6M17 16v-8',
  payroll: 'M4 7h15a1 1 0 011 1v10a1 1 0 01-1 1H5a1 1 0 01-1-1zM4 7l11-3v3M16.500 13h.01',
  mySalary: 'M7 5h10M7 9h10M10 5c5 0 5 8 0 8H7l7 7',
  leave: 'M5 6h14a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1zM4 10h16M8 3.500v4M16 3.500v4M9 15l2 2 4-4',
  staff: 'M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM3 19c.4-3 2.800-4.500 6-4.500s5.600 1.500 6 4.500M16 4.500a3.500 3.500 0 010 6M18 15c1.700.6 2.800 1.900 3 4',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4.500 4.500', lock: 'M7 11h10a1.500 1.500 0 011.500 1.500v6A1.500 1.500 0 0117 20H7a1.500 1.500 0 01-1.500-1.500v-6A1.500 1.500 0 017 11zM8.500 11V8a3.500 3.500 0 017 0v3', arrow: 'M5 12h14M13 6l6 6-6 6',
  plus: 'M12 5v14M5 12h14', panel: 'M5 5h14a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1zM9.500 5v14', back: 'M15 5l-7 7 7 7', check: 'M5 12.500l4.500 4.500L19 7.500', updown: 'M8 10l4-4 4 4M8 14l4 4 4-4', down: 'M6 9l6 6 6-6',
  eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
  eyeOff: 'M4 4l16 16M9.900 5.700A9 9 0 0112 5.500c6 0 9.500 6.500 9.500 6.500a17 17 0 01-2.600 3.300M6.300 7.400A16 16 0 002.500 12S6 18.500 12 18.500c1.500 0 2.900-.4 4.100-1M10 10a3 3 0 004.100 4.100',
  sun: 'M12 16.500a4.500 4.500 0 100-9 4.500 4.500 0 000 9zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400', moon: 'M20 14.200A8.200 8.200 0 019.800 4 8.200 8.200 0 1020 14.200z',
  store: 'M4 10v9a1 1 0 001 1h14a1 1 0 001-1v-9M3 9l1.700-4.400A1 1 0 015.600 4h12.800a1 1 0 01.9.600L21 9a3 3 0 01-6 0 3 3 0 01-6 0 3 3 0 01-6 0zM10 20v-5h4v5',
  pin: 'M12 21s7-6 7-11.500a7 7 0 10-14 0C5 15 12 21 12 21zM12 12a2.500 2.500 0 100-5 2.500 2.500 0 000 5z',
  log: 'M12 8v4.500l3 2M4.500 9A8 8 0 114 12.500M4 5v4h4', layers: 'M12 4l9 5-9 5-9-5zM4 13.500l8 4.500 8-4.500', logout: 'M14 4h4a2 2 0 012 2v12a2 2 0 01-2 2h-4M10 8l-4 4 4 4M6 12h10', menu: 'M4 7h16M4 12h16M4 17h16', close: 'M6 6l12 12M18 6L6 18',
  shield: 'M12 3l7.500 3v5.500c0 4.500-3 8-7.500 9.500-4.500-1.500-7.500-5-7.500-9.500V6zM8.800 12l2.200 2.200 4.200-4.400', key: 'M8 19a4.500 4.500 0 100-9 4.500 4.500 0 000 9zM11.200 11.300L20 3M16 6.800l2.500 2.500', camera: 'M4 8h3.500L9 5.500h6L16.500 8H20a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1zM12 16.500a3.500 3.500 0 100-7 3.500 3.500 0 000 7z', phone: 'M6.500 4h3l1.500 4-2 1.500a11 11 0 005.500 5.500l1.500-2 4 1.500v3a2 2 0 01-2.200 2A16 16 0 014.500 6.200 2 2 0 016.500 4z', trash: 'M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7M10.500 11v5M13.500 11v5', chat: 'M12 4a8 8 0 00-7 11.900L4 20l4.200-1A8 8 0 1012 4z', slip: 'M7 3.500h7l4 4V20a.5.5 0 01-.5.5h-11A.5.5 0 016 20V4.500a1 1 0 011-1zM14 3.500V8h4M9 12.500h6M9 16h6', mic: 'M12 14.500a3 3 0 003-3v-5a3 3 0 10-6 0v5a3 3 0 003 3zM6 11.500a6 6 0 0012 0M12 17.500V21', play: 'M8 5.500v13l10.500-6.500z', pause: 'M8 6h2.500v12H8zM13.500 6H16v12h-2.500z', stop: 'M7 7h10v10H7z', power: 'M12 4v8M7 6.500a8 8 0 1010 0', alert: 'M12 8v5M12 16.500v.01M12 21a9 9 0 100-18 9 9 0 000 18z'
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name }: { name: IconName }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;

const firstLetter = (word: string) => [...new Intl.Segmenter().segment(word)][0]?.segment ?? '';
export const Avatar = ({ name }: { name: string }) =>
  <span className="avatar" aria-hidden="true">{name.trim().split(/\s+/).slice(0, 2).map(firstLetter).join('').toUpperCase()}</span>;

export function Btn({ busy, kind = '', icon, className = '', children, ...rest }: { busy?: boolean; kind?: '' | 'main' | 'danger' | 'quiet'; icon?: IconName } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...rest} className={`btn ${kind} ${className}`} disabled={rest.disabled || busy} aria-busy={busy || undefined}>{busy ? <span className="spin" /> : icon && <Icon name={icon} />}{children}</button>;
}

export function Field({ label, help, error, icon, ...input }: { label: string; help?: string; error?: string; icon?: IconName } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId(), [shown, setShown] = useState(false), secret = input.type === 'password', note = error ?? help;
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <div className={icon ? 'input with' : 'input'}>{icon && <Icon name={icon} />}<input {...input} id={id} type={secret && shown ? 'text' : input.type} aria-invalid={!!error} aria-describedby={note ? id + 'n' : undefined} />
      {secret && <button type="button" className="peek" aria-label={t(shown ? 'hidePassword' : 'showPassword')} title={t(shown ? 'hidePassword' : 'showPassword')} onClick={() => setShown(!shown)}><Icon name={shown ? 'eyeOff' : 'eye'} /></button>}</div>
    {note && <p id={id + 'n'} className={error ? 'error' : 'help'}>{note}</p>}
  </div>;
}

export interface Option<V extends string> { value: V; label: string; help?: string; icon?: IconName }
/** One choice from a few. "segment" is a compact switch, "cards" shows larger cards. All are real radio inputs. */
export function Choice<V extends string>({ label, hideLabel, options, value, onChange, look = 'segment' }: { label: string; hideLabel?: boolean; options: Option<V>[]; value: V | ''; onChange: (v: V) => void; look?: 'segment' | 'cards' }) {
  const name = useId();
  return <fieldset className={look}><legend className={hideLabel ? 'hidden' : ''}>{label}</legend><div>
    {options.map(o => <label key={o.value}><input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
      {look !== 'cards' ? <span>{o.label}</span> : <span className="pickcard">{o.icon && <i className="tile"><Icon name={o.icon} /></i>}<span><b>{o.label}</b>{o.help && <small>{o.help}</small>}</span><i className="tick"><Icon name="check" /></i></span>}</label>)}
  </div></fieldset>;
}
/** A card that can be switched on or off, for choosing several things. */
/** A button that opens a menu. Arrow keys, Home, End and Escape work, and it closes on an outside click. */
export function Menu({ button, label, className = '', children }: { button: ReactNode; label: string; className?: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), id = useId();
  const items = () => [...box.current!.querySelectorAll<HTMLElement>('[role^=menuitem]')];
  const close = useCallback(() => { setOpen(false); box.current?.querySelector('button')?.focus(); }, []);
  // Keep the whole list inside the window: open upwards when there is more room there, and scroll inside when it is long.
  useLayoutEffect(() => {
    const pop = box.current?.querySelector<HTMLElement>('.pop');
    if (!open || !pop) return;
    // Inside a dialog the list floats above it. Otherwise a short dialog would cut it off.
    if (box.current!.closest('dialog')) {
      const float = () => {
        if (!box.current) return; const a = box.current.getBoundingClientRect(), below = innerHeight - a.bottom - 16, above = a.top - 16;
        Object.assign(pop.style, { position: 'fixed', right: 'auto', bottom: 'auto', minWidth: a.width + 'px', maxHeight: 'none' }); const up = pop.scrollHeight > below && above > below, most = Math.max(120, Math.min(420, up ? above : below)); pop.style.maxHeight = most + 'px';
        pop.style.left = Math.max(8, Math.min(a.left, innerWidth - pop.offsetWidth - 8)) + 'px'; pop.style.top = (up ? a.top - 8 - pop.offsetHeight : a.bottom + 8) + 'px';
      };
      float(); addEventListener('resize', float); addEventListener('scroll', float, true); return () => { removeEventListener('resize', float); removeEventListener('scroll', float, true); };
    }
    if (!pop.offsetParent) return;
    const fit = () => {
      if (!box.current || !pop.offsetParent) return; // hidden after the window was made smaller
      const area = box.current.closest('.tray')?.getBoundingClientRect(), bar = document.querySelector('.side')?.getBoundingClientRect(), a = pop.offsetParent.getBoundingClientRect();
      const bottom = Math.min(innerHeight, area?.bottom ?? innerHeight, bar && bar.top > innerHeight / 2 ? bar.top : innerHeight), below = bottom - a.bottom - 18, above = a.top - Math.max(0, area?.top ?? 0) - 18;
      pop.style.maxHeight = 'none'; const up = pop.scrollHeight > below && above > below;
      pop.classList.toggle('up', up); pop.style.maxHeight = Math.max(120, Math.min(420, up ? above : below)) + 'px';
    };
    fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const all = items(); (box.current!.querySelector<HTMLElement>('.pop input') ?? all.find(i => i.getAttribute('aria-checked') === 'true') ?? all[0])?.focus({ preventScroll: true }); box.current!.querySelector('[aria-checked=true]')?.scrollIntoView({ block: 'nearest' });
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener('pointerdown', away); return () => removeEventListener('pointerdown', away);
  }, [open]);
  const keys = (e: KeyboardEvent) => {
    if (!open) { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); } return; }
    if (e.key === 'Escape') { e.preventDefault(); return close(); }
    if (e.key === 'Tab') return setOpen(false);
    const all = items(); if (!all.length) return; const at = all.indexOf(document.activeElement as HTMLElement);
    if ((e.target as HTMLElement).tagName === 'INPUT' && !e.key.startsWith('Arrow')) { if (e.key === 'Enter') { e.preventDefault(); all[0]?.click(); } return; }
    const to = { ArrowDown: at + 1, ArrowUp: at < 0 ? all.length - 1 : at - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); all[(to + all.length) % all.length]?.focus(); }
  };
  return <div className={`menu ${className}`} ref={box} onKeyDown={keys}>
    <button type="button" className="menubtn" aria-label={label} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>{button}</button>
    {open && <div className="pop" role="menu" id={id} aria-label={label}>{children(close)}</div>}</div>;
}
export const MenuItem = ({ checked, icon, help, onPick, children }: { checked?: boolean; icon?: IconName; help?: string; onPick: () => void; children: ReactNode }) =>
  <button type="button" className="item" role={checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={checked} tabIndex={-1} onClick={onPick}>{icon && <Icon name={icon} />}<span>{children}{help && <small>{help}</small>}</span>{checked && <Icon name="check" />}</button>;

/** A dropdown for choosing one thing, with the current choice shown on the button. "big" is for a main choice on a page. */
export function Pick<V extends string>({ label, options, value, onChange, icon, end, big, bare }: { bare?: boolean; label: string; options: Option<V>[]; value: V; onChange: (v: V) => void; icon?: IconName; end?: boolean; big?: boolean }) {
  const now = options.find(o => o.value === value) ?? options[0], face = now?.icon ?? icon;
  return <Menu className={`pick${end ? ' end' : ''}${big ? ' big' : ''}`} label={`${label}: ${now?.label}`} button={big ? <>{face && <i className="tile"><Icon name={face} /></i>}<span><b>{now?.label}</b>{now?.help && <small>{now.help}</small>}</span><Icon name="down" /></> : <>{icon ? <Icon name={icon} /> : !bare && <small>{label}</small>}<b>{now?.label}</b><Icon name="down" /></>}>
    {close => <PickList options={options} value={value} pick={v => { onChange(v); close(); }} />}</Menu>;
}
/** A search box appears once the list is long. */
function PickList<V extends string>({ options, value, pick }: { options: Option<V>[]; value: V; pick: (v: V) => void }) {
  const [find, setFind] = useState(''), shown = options.filter(o => `${o.label} ${o.help ?? ''}`.toLowerCase().includes(find.trim().toLowerCase()));
  return <>{options.length > 8 && <FindBox value={find} onChange={setFind} />}
    {shown.map(o => <MenuItem key={o.value} icon={o.icon} help={o.help} checked={o.value === value} onPick={() => pick(o.value)}>{o.label}</MenuItem>)}{!shown.length && <p className="grouphead">{t('nothingFound')}</p>}</>;
}
/** A dropdown for choosing several things. It stays open until the person clicks somewhere else. */
export function PickMany<V extends string>({ label, empty, help, options, value, onChange }: { label: string; /** Shown while nothing is chosen. */ empty: string; help: string; options: Option<V>[]; value: V[]; onChange: (v: V[]) => void }) {
  const names = options.filter(o => value.includes(o.value)).map(o => o.label).join(', ') || empty, [find, setFind] = useState(''), shown = options.filter(o => o.label.toLowerCase().includes(find.trim().toLowerCase()));
  return <Menu className="pick" label={`${label}: ${names}`} button={<><b>{names}</b><Icon name="down" /></>}>
    {() => <>{options.length > 8 && <FindBox value={find} onChange={setFind} />}<p className="grouphead">{help}</p>
      {shown.map(o => { const on = value.includes(o.value); return <button key={o.value} type="button" className="item" role="menuitemcheckbox" aria-checked={on} tabIndex={-1} onClick={() => onChange(on ? value.filter(v => v !== o.value) : [...value, o.value])}><span>{o.label}</span>{on && <Icon name="check" />}</button>; })}{!shown.length && <p className="grouphead">{t('nothingFound')}</p>}</>}</Menu>;
}
export const FindBox = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => { return <label className="find"><span className="hidden">{t('find')}</span><Icon name="search" /><input value={value} onChange={e => onChange(e.target.value)} placeholder={t('find')} /></label>; };

export const ErrorNote = ({ code }: { code?: string }) => { return <div role="alert" className="alertbox">{code && <p><Icon name="alert" />{t(code as Key)}</p>}</div>; };
export const Tag = ({ kind, children }: { kind: 'off' | 'info' | 'good' | 'gold'; children: ReactNode }) => <span className={`tag ${kind}`}>{children}</span>;

/* A short message at the bottom after saving. */
const ToastContext = createContext<(key: Key) => void>(() => {});
export const useToast = () => useContext(ToastContext);
export function Toasts({ children }: { children: ReactNode }) {
  const [m, set] = useState<{ key: Key }>(), say = useCallback((key: Key) => set({ key }), []);
  useEffect(() => { if (!m) return; const id = setTimeout(() => set(undefined), 4000); return () => clearTimeout(id); }, [m]);
  // An open dialog lies above the page, so the message goes above the dialog.
  const box = useRef<HTMLDivElement>(null); useEffect(() => { const b = box.current; if (!b?.showPopover) return; if (b.matches(':popover-open')) b.hidePopover(); if (m) b.showPopover(); }, [m]);
  return <ToastContext value={say}>{children}<div className="toasts" role="status" popover="manual" ref={box}>{m && <p><Icon name="check" />{t(m.key)}</p>}</div></ToastContext>;
}

/** Runs a save: blocks double clicks, and keeps the form filled in if it fails. */
export function useSave() {
  const [busy, setBusy] = useState(false), [error, setError] = useState<string>();
  const save = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setError(undefined);
    try { await work(); } catch (e) { setError(e instanceof ApiError ? e.code : 'server'); if (!(e instanceof ApiError)) console.error(e); } finally { setBusy(false); }
  };
  return { busy, error, setError, save };
}
/* Forms that hold changes which are not saved yet. The page asks before leaving while there are any. */
const waiting = new Set<object>();
export const unsaved = { any: () => waiting.size > 0, clear: () => waiting.clear() };
addEventListener('beforeunload', e => { if (waiting.size) e.preventDefault(); });
export function useUnsaved(changed: boolean) {
  const [key] = useState(() => ({}));
  useEffect(() => { if (changed) waiting.add(key); return () => { waiting.delete(key); }; }, [changed, key]);
}
export const onSubmit = (fn: () => void) => (e: FormEvent) => { e.preventDefault(); fn(); };

export function useLoad<R>(path: string) {
  const [state, setState] = useState<{ path: string; data?: R; error?: string }>({ path });
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const turn = ++latest.current;
    try { const data = await api<R>('GET', path); if (turn === latest.current) setState({ path, data }); }
    catch (e) { if (turn === latest.current) setState(s => s.path === path && s.data !== undefined && !(e instanceof ApiError && e.status >= 400) ? s : { path, error: e instanceof ApiError ? e.code : 'server' }); } // a short loss of connection keeps what is already on the screen
  }, [path]);
  useEffect(() => { void reload(); return () => { latest.current++; }; }, [reload]);
  return { data: state.path === path ? state.data : undefined, error: state.path === path ? state.error : undefined, reload };
}
export function Waiting({ error, retry }: { error?: string; retry: () => void }) {
  return error ? <div className="card empty"><ErrorNote code={error} /><Btn onClick={retry}>{t('tryAgain')}</Btn></div>
    : <div className="card bones" role="status"><span className="hidden">{t('loading')}</span><i /><i /><i /><i /></div>;
}
export function Confirm({ title, text, yes, no, icon = 'power', onYes, onClose, busy }: { title: string; text: string; yes: string; no?: string; icon?: IconName; onYes: () => void; onClose: () => void; busy?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} onClose={onClose} aria-labelledby={id}><i className="tile bad"><Icon name={icon} /></i><div><h2 id={id}>{title}</h2><p className="help">{text}</p></div>
    <div className="row end"><Btn type="button" onClick={() => ref.current?.close()}>{no ?? t('cancel')}</Btn><Btn type="button" kind="danger" busy={busy} onClick={onYes}>{yes}</Btn></div></dialog>;
}

let asked: (() => void) | undefined;
/** Asks before typed text is lost. Only one such question is open at a time: a new one takes the place of the old one. */
export function LeaveAsk({ onYes, onClose }: { onYes: () => void; onClose: () => void }) {
  const [shut] = useState(() => onClose); useEffect(() => { asked?.(); asked = shut; return () => { if (asked === shut) asked = undefined; }; }, [shut]);
  return <Confirm icon="alert" title={t('leaveTitle')} text={t('leaveHelp')} yes={t('leaveYes')} no={t('stay')} onYes={onYes} onClose={onClose} />;
}
