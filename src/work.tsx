import { useEffect, useRef, useState, type ReactNode, type TextareaHTMLAttributes, useId } from 'react';
import { ApiError, api, upload, type Area as Module, type Me, type Person } from './api.ts';
import { DateBox } from './calendar.tsx';
import type { Place } from './pages/Entry.tsx';
import { addDays, today, when } from './time.ts';
import { Btn, Confirm, Icon, unsaved, useLoad, useUnsaved } from './ui.tsx';
import { t, type Key } from './words.ts';
import './work.css';

/* Parts shared by Inquiries, Tasks and the Dashboard. */
export const where = (p: Place) => `company=${p.company}&branch=${p.branch}`;
/** The open branches that have this module, for forms that ask which branch. */
export const branchesOf = (me: Me, p: Place, module: Module) => me.companies.find(c => c.id === p.company)!.branches.filter(b => (p.branch === 'all' || b.id === p.branch) && b.modules.includes(module) && !b.ended);
/** True when the branch open now can only be viewed. */
export const viewOnly = (me: Me, p: Place) => me.companies.find(c => c.id === p.company)!.branches.every(b => b.ended || p.branch !== 'all' && b.id !== p.branch);
/** A button that adds or changes work. On an ended branch it stays in its place but is switched off, and says why. */
export function WorkBtn({ me, place, module, ...rest }: { me: Me; place: Place; module: Module } & Parameters<typeof Btn>[0]) {
  const off = !branchesOf(me, place, module).length; return <Btn {...rest} disabled={off || rest.disabled} title={off ? t('ended') : undefined} />;
}
export const usePeople = (place: Place, area: 'tasks' | 'customers' | 'repairs' | 'orders') => useLoad<Person[]>(`/people?${where(place)}&area=${area}`);
/** Loads again every half minute and when the person comes back to this window, so everyone sees the same work. */
export function useLive(reload: () => Promise<void>) {
  useEffect(() => {
    const f = () => { if (!document.hidden) void reload(); }, id = setInterval(f, 30_000);
    document.addEventListener('visibilitychange', f); return () => { clearInterval(id); document.removeEventListener('visibilitychange', f); };
  }, [reload]);
}

/** After a form is refused, shows the first problem even when it is above or below the screen. */
export const showProblem = () => setTimeout(() => document.querySelector('.drawer .error, .assign .error')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);

/** True while the window is at least this wide, for pages that then show a second column. */
export function useWide(px: number) {
  const [wide, set] = useState(() => matchMedia(`(min-width: ${px}px)`).matches);
  useEffect(() => { const m = matchMedia(`(min-width: ${px}px)`), f = () => set(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [px]);
  return wide;
}

export type Tone = 'late' | 'due' | 'good' | 'check' | 'plain';
export const Status = ({ tone, children }: { tone: Tone; children: ReactNode }) => <span className={'status ' + tone}>{children}</span>;

/** A dialog in the middle of the screen. It asks before closing when something is not saved. */
export function Drawer({ title, sub, dirty = false, onClose, children }: { title: string; sub?: ReactNode; dirty?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), [asking, setAsking] = useState(false), id = useId();
  useUnsaved(dirty); // A form can mark the box to start in with data-first. Otherwise the browser would start at the close button.
  useEffect(() => { ref.current?.showModal(); ref.current?.querySelector<HTMLElement>('[data-first]')?.focus(); }, []);
  const leave = () => dirty ? setAsking(true) : onClose();
  // The scroll bar belongs to the dialog itself, so only a press outside its edges closes it.
  const outside = (e: { target: unknown; clientX: number; clientY: number }) => { const d = ref.current; if (!d || e.target !== d) return false; const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  return <><dialog className="drawer" ref={ref} aria-labelledby={id} onCancel={e => { if (e.target === ref.current) { e.preventDefault(); leave(); } }} onMouseDown={e => { if (outside(e)) leave(); }}>
      <div className="sheet"><header><div><h2 id={id}>{title}</h2>{sub && <div className="sub">{sub}</div>}</div><button type="button" className="close" aria-label={t('close')} onClick={leave}><Icon name="close" /></button></header>{children}</div>
      {asking && <Confirm icon="alert" title={t('leaveTitle')} text={t('leaveHelp')} yes={t('leaveYes')} no={t('stay')} onYes={() => { unsaved.clear(); onClose(); }} onClose={() => setAsking(false)} />}</dialog></>;
}
export function Area({ label, error, ...rest }: { label: string; error?: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label><div className="input"><textarea {...rest} id={id} rows={rest.rows ?? 3} aria-invalid={!!error} aria-describedby={error ? id + 'n' : undefined} /></div>{error && <p id={id + 'n'} className="error">{error}</p>}</div>;
}
/** Large buttons, for choosing one thing or several. */
export function Buttons<V extends string>({ label, options, value, onChange, many, error, look = '' }: { label: string; options: { value: V; label: string }[]; value: V[]; onChange: (v: V[]) => void; many?: boolean; error?: string; look?: string }) {
  const name = useId();
  return <fieldset className={'buttons ' + look}><legend>{label}</legend><div>{options.map(o => <label key={o.value}><input type={many ? 'checkbox' : 'radio'} name={name} checked={value.includes(o.value)} onChange={e => onChange(!many ? [o.value] : e.target.checked ? [...value, o.value] : value.filter(x => x !== o.value))} /><span>{o.label}</span></label>)}</div>{error && <p className="error">{error}</p>}</fieldset>;
}
export const Switch = ({ label, help, checked, onChange }: { label: string; help?: string; checked: boolean; onChange: (on: boolean) => void }) =>
  <label className="switch"><span>{label}{help && <small>{help}</small>}</span><input type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)} /></label>;

export const Photos = ({ ids }: { ids: string[] }) => <div className="photos">{ids.map((id, i) => <a key={id} href={'/api/v1/tenant/photos/' + id} target="_blank" rel="noreferrer"><img src={'/api/v1/tenant/photos/' + id} alt={t('photoN', { n: i + 1 })} loading="lazy" /></a>)}</div>;
/** Makes the picture smaller before sending, so it is quick on a phone. */
export async function smaller(file: File) {
  let picture: ImageBitmap; try { picture = await createImageBitmap(file); } catch { throw new ApiError('bad_photo', 400); }
  const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height)), canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale)); canvas.height = Math.max(1, Math.round(picture.height * scale));
  const pen = canvas.getContext('2d')!; pen.fillStyle = '#fff'; pen.fillRect(0, 0, canvas.width, canvas.height); pen.drawImage(picture, 0, 0, canvas.width, canvas.height); picture.close();
  return new Promise<Blob>((done, fail) => canvas.toBlob(b => b ? done(b) : fail(new ApiError('bad_photo', 400)), 'image/jpeg', .82));
}
export function PhotoPicker({ label, ids, onChange, error }: { label: string; ids: string[]; onChange: (ids: string[]) => void; error?: string }) {
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<string>(), latest = useRef(ids); latest.current = ids;
  const add = async (files: File[]) => {
    setBusy(true); setProblem(undefined);
    try { for (const f of files.slice(0, 6 - latest.current.length)) { const id = await upload(await smaller(f)); onChange(latest.current = [...latest.current, id]); } } catch (e) { setProblem(e instanceof ApiError ? e.code : 'server'); } finally { setBusy(false); }
  };
  const note = problem ? t(problem as Key) : error;
  return <div className="field"><b>{label}</b><div className="photos">{ids.map((id, i) => <span key={id}><img src={'/api/v1/tenant/photos/' + id} alt={t('photoN', { n: i + 1 })} /><button type="button" aria-label={t('removePhoto', { n: i + 1 })} onClick={() => onChange(ids.filter(x => x !== id))}><Icon name="close" /></button></span>)}
    {ids.length < 6 && <label className="addphoto" aria-busy={busy}><input type="file" accept="image/*" multiple disabled={busy} onChange={e => { const files = [...e.target.files ?? []]; e.target.value = ''; void add(files); }} />{busy ? <span className="spin" /> : <Icon name="camera" />}<span>{t('addPhoto')}</span></label>}</div>{note && <p className="error" role="alert">{note}</p>}</div>;
}

export interface Step { at: string; action: string; who: string | null; reason: string | null }
const REASON_WORDS = ['price', 'design', 'size', 'stock', 'looking', 'back', 'other'];
export const History = ({ steps }: { steps: Step[] }) => <details className="history"><summary>{t('history')}<Icon name="down" /></summary><ol>{steps.map((s, i) => <li key={i}><b>{t(('did.' + s.action) as Key)}</b><small>{s.who ? `${s.who}, ` : ''}{when(s.at)}</small>{s.reason && <p>{REASON_WORDS.includes(s.reason) ? t(`reason.${s.reason}` as Key) : s.reason}</p>}</li>)}</ol></details>;

/** One day, with arrows to the day before and after. A day in the future cannot be chosen. */
export function DayPick({ value, onChange }: { value: string; onChange: (d: string) => void }) {
  const now = today();
  return <div className="daypick"><button type="button" aria-label={t('dayBefore')} onClick={() => onChange(addDays(value, -1))}><Icon name="back" /></button><DateBox label={t('day')} value={value} max={now} onChange={d => { if (d) onChange(d); }} /><button type="button" className="next" aria-label={t('dayAfter')} disabled={value >= now} onClick={() => onChange(addDays(value, 1))}><Icon name="back" /></button>
    {value !== now && <button type="button" className="now-link" onClick={() => onChange(now)}>{t('today')}</button>}</div>;
}
/** A column title that sorts the table. */
export function Sort<K extends string>({ k, now, down, onSort, children }: { k: K; now: K; down: boolean; onSort: (k: K, down: boolean) => void; children: ReactNode }) {
  return <th scope="col" aria-sort={now === k ? down ? 'descending' : 'ascending' : undefined}><button type="button" onClick={() => onSort(k, now === k ? !down : false)}>{children}<svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={now !== k ? 'M8 10l4-4 4 4M8 14l4 4 4-4' : down ? 'M12 6v12M7 13l5 5 5-5' : 'M12 18V6M7 11l5-5 5 5'} /></svg></button></th>;
}
export const post = <R,>(path: string, body: object = {}) => api<R>('POST', path, body);

export const More = ({ shown, total, busy, onMore }: { shown: number; total: number; busy: boolean; onMore: () => void }) => shown < total ? <div className="morerow"><span className="help">{t('showing', { n: shown, all: total })}</span><Btn type="button" busy={busy} onClick={onMore}>{t('showMore')}</Btn></div> : null;
/** A list that comes in pages of 50. */
export function usePages<R, X = object>(path: string) {
  type Got = { total: number; rows: R[] } & X;
  const [s, set] = useState<Got & { path: string; error?: string }>(), [busy, setBusy] = useState(false), turn = useRef(0), at = useRef(0);
  const load = async (page: number) => {
    const mine = ++turn.current; setBusy(true);
    try { const d = await api<Got>('GET', `${path}${path.includes('?') ? '&' : '?'}page=${page}`); if (mine === turn.current) { at.current = page; set(o => ({ ...d, path, rows: page && o?.path === path ? [...o.rows, ...d.rows] : d.rows })); } }
    catch (e) { if (mine === turn.current) set({ path, total: 0, rows: [] as R[], error: e instanceof ApiError ? e.code : 'server' } as unknown as Got & { path: string }); } finally { if (mine === turn.current) setBusy(false); }
  };
  useEffect(() => { void load(0); return () => { turn.current++; }; }, [path]);
  return { data: s && !s.error ? s : undefined, error: s?.path === path ? s.error : undefined, busy, more: () => void load(at.current + 1), reload: () => load(0) };
}
