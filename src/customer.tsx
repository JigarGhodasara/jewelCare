import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { ApiError, api, type Chosen, type Me } from './api.ts';
import { DateField } from './calendar.tsx';
import { today } from './time.ts';
import { Avatar, Btn, ErrorNote, Field, Icon, useLoad, useSave, useToast } from './ui.tsx';
import { Cancel, Drawer } from './work.tsx';
import { t, type Key } from './words.ts';
import './customer.css';

/* Choosing a customer from the Customer Master, and adding a new one without leaving the form. */
export interface Details { name: string; mobile: string; phone2: string; address: string; city: string; birthday: string; anniversary: string; note: string }
export type CustomerRow = Chosen & { city: string | null; inquiries: number; /** What is still open with them. */ work: Record<'inquiries' | 'calls' | 'repairs' | 'orders', number> | null; lastAt: string | null };
export const NO_DETAILS: Details = { name: '', mobile: '', phone2: '', address: '', city: '', birthday: '', anniversary: '', note: '' };
/** Everybody who may add an inquiry, a repair or an order may add the customer too. */
export const mayAdd = (me: Me) => (['customers', 'repairs', 'orders'] as const).some(a => me.rights[a].includes('add'));
export const nameOf = (c: { name: string | null; mobile: string | null }) => c.name ?? c.mobile ?? t('customer');
export const detailsOf = (c: { [K in keyof Details]: string | null }): Details => Object.fromEntries(Object.keys(NO_DETAILS).map(k => [k, c[k as keyof Details] ?? ''])) as unknown as Details;

/** The details of one customer while they are typed. The same mobile number is refused, and "used" says who has it. */
export function useDetails({ id, start, company, branch, onSaved }: { id?: string; start: Details; company: string; branch: string; onSaved: (c: Chosen) => Promise<unknown> | void }) {
  const { busy, error, setError, save } = useSave(), [f, setF] = useState(start), [tried, setTried] = useState(false), [used, setUsed] = useState<Chosen>();
  const set = (change: Partial<Details>) => { setF(old => ({ ...old, ...change })); if (change.mobile !== undefined) { setUsed(undefined); setError(undefined); } };
  const problems = { name: !f.name.trim(), mobile: !/^\d{10}$/.test(f.mobile), phone2: !/^(\d{10})?$/.test(f.phone2),
    // Customers from before may have no city or date of birth. They can still be corrected without it.
    city: !f.city.trim() && (!id || !!start.city), birthday: !f.birthday && (!id || !!start.birthday) };
  // As soon as the number is complete, look whether somebody already has it. When this cannot be asked, saving still refuses the number.
  useEffect(() => {
    if (!/^\d{10}$/.test(f.mobile) || f.mobile === start.mobile) return; let old = false;
    void api<{ rows: Chosen[] }>('GET', `/customers?company=${company}&find=${f.mobile}`).then(d => { const who = d.rows.find(c => c.mobile === f.mobile && c.id !== id); if (!old && who) setUsed({ id: who.id, name: who.name, mobile: who.mobile }); }, () => {});
    return () => { old = true; };
  }, [f.mobile, start.mobile, company, id]);
  const send = () => { setTried(true); if (used || Object.values(problems).some(Boolean)) return; void save(async () => {
    try { const c = id ? (await api('PUT', '/customers/' + id, f), { id, name: f.name.trim(), mobile: f.mobile }) : await api<Chosen>('POST', '/customers', { company, branch, ...f }); await onSaved(c); }
    catch (e) { if (e instanceof ApiError && e.code === 'mobile_used') setUsed((e.data as { customer?: Chosen }).customer); throw e; }
  }); };
  return { f, set, busy, error, used, send, changed: JSON.stringify(f) !== JSON.stringify(start), bad: (k: keyof typeof problems, key: Key) => tried && problems[k] ? t(key) : undefined };
}
type Typing = ReturnType<typeof useDetails>;
export function Fields({ d, first, word, onUse }: { d: Typing; first?: 'name' | 'mobile'; word: Key; onUse: (c: Chosen) => void }) {
  const { f, set, bad } = d;
  const digits = (s: string) => s.replace(/\D/g, '').slice(0, 10), [open] = useState(!!(f.phone2 || f.address || f.anniversary || f.note));
  // "off" is not enough: Chrome would still offer the employee's own address and number. A name it does not know stops that.
  const own = { autoComplete: 'jewelcare-customer' };
  return <><div className="two"><Field {...own} label={t('customerName')} value={f.name} onChange={e => set({ name: e.target.value })} error={bad('name', 'required')} maxLength={80} data-first={first === 'name' || undefined} />
      <Field {...own} label={t('mobile')} value={f.mobile} onChange={e => set({ mobile: digits(e.target.value) })} error={bad('mobile', 'mobileRule')} inputMode="numeric" data-first={first === 'mobile' || undefined} /></div><Used d={d} word={word} onUse={onUse} />
    <div className="two"><Field {...own} label={t('co.city')} value={f.city} onChange={e => set({ city: e.target.value })} error={bad('city', 'required')} maxLength={60} /><DateField label={t('birthday')} min="1900-01-01" max={today()} value={f.birthday} onChange={birthday => set({ birthday })} error={bad('birthday', 'chooseDate')} /></div>
    <details className="extra" open={open || !!bad('phone2', 'mobile10') || undefined}><summary>{t('moreCustomer')}<Icon name="down" /></summary><div>
      <div className="two"><Field {...own} label={t('secondMobile')} value={f.phone2} onChange={e => set({ phone2: digits(e.target.value) })} error={bad('phone2', 'mobile10')} inputMode="numeric" /><DateField label={t('anniversary')} min="1900-01-01" max={today()} value={f.anniversary} onChange={anniversary => set({ anniversary })} /></div>
      <Field {...own} label={t('co.address')} value={f.address} onChange={e => set({ address: e.target.value })} maxLength={300} />
      <Field {...own} label={t('note')} value={f.note} onChange={e => set({ note: e.target.value })} maxLength={300} /></div></details></>;
}
/** The number is already in the list, so that customer can be opened or chosen instead. */
export const Used = ({ d, word, onUse }: { d: Typing; word: Key; onUse: (c: Chosen) => void }) => d.used ? <div className="usedby" role="alert"><p>{t('mobileOf', { name: nameOf(d.used) })}</p><Btn type="button" onClick={() => onUse(d.used!)}>{t(word)}</Btn></div> : null;

/** Adds or corrects a customer in the middle of the screen. It can open on top of another form, so it is put outside of that form. */
export function CustomerDialog({ id, start = NO_DETAILS, first = 'name', title, word = 'openThis', onClose, onUse, onSaved, ...place }: { id?: string; start?: Details; first?: 'name' | 'mobile'; title: Key; word?: Key; company: string; branch: string; onClose: () => void; onUse: (c: Chosen) => void; onSaved?: () => Promise<unknown> }) {
  const say = useToast(), d = useDetails({ id, start, ...place, onSaved: async c => { await onSaved?.(); say(id ? 'saved' : 'customerAdded'); onUse(c); } });
  return createPortal(<Drawer title={t(title)} dirty={d.changed && !d.busy} onClose={onClose}><form noValidate onSubmit={e => { e.stopPropagation(); e.preventDefault(); d.send(); }}><Fields d={d} first={first} word={word} onUse={onUse} />
    <footer><ErrorNote code={d.used ? undefined : d.error} /><Cancel disabled={d.busy} onClick={onClose} /><Btn kind="main" busy={d.busy}>{t(id ? 'saveChanges' : 'addCustomer')}</Btn></footer></form></Drawer>, document.body);
}

function Found({ id, company, find, at, setAt, add, onPick, picks }: { id: string; company: string; find: string; at: number; setAt: (n: number) => void; add: boolean; onPick: (c: Chosen | 'new') => void; picks: { current: (Chosen | 'new')[] } }) {
  const { data, error } = useLoad<{ total: number; rows: CustomerRow[] }>(`/customers?company=${company}${find ? '&find=' + encodeURIComponent(find) : '&sort=new'}`), [last, setLast] = useState(data);
  useEffect(() => { if (data) setLast(data); }, [data]); // the old names stay until the new ones arrive
  const shown = data ?? (error ? undefined : last), rows = shown?.rows.slice(0, 6) ?? []; picks.current = [...rows, ...(add ? ['new' as const] : [])];
  const option = (n: number) => ({ id: `${id}-${n}`, role: 'option' as const, 'aria-selected': n === at, onMouseEnter: () => setAt(n), onClick: () => onPick(picks.current[n]!) });
  return <div className="foundbox" onMouseDown={e => e.preventDefault()}>{error ? <ErrorNote code={error} /> : shown && <p>{!rows.length ? t(find ? 'noSuchCustomer' : 'noCustomersYet') : find ? t('foundN', { n: shown.total }) : t('newestCustomers')}</p>}
    <ul role="listbox" id={id} aria-label={t('customers')}>{rows.map((c, n) => <li key={c.id} {...option(n)}><Avatar name={nameOf(c)} /><span><b>{nameOf(c)}</b><small>{[c.name && c.mobile, c.city].filter(Boolean).join(', ') || t('noMobile')}</small></span></li>)}
      {add && shown && <li key="new" className="addnew" {...option(rows.length)}><i className="tile"><Icon name="plus" /></i><span><b>{t('addCustomer')}</b>{find && !rows.length && <small>{find}</small>}</span></li>}</ul></div>;
}

/** Search by name or mobile, choose, or add. "called" means the customer must have a mobile number, as repairs and orders need. */
export function CustomerPick({ me, company, branch, label, value, onChange, called, error }: { me: Me; company: string; branch: string; label: string; value: Chosen | null; onChange: (c: Chosen | null) => void; called?: boolean; error?: string }) {
  const id = useId(), [typed, setTyped] = useState(''), [find, setFind] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0), [form, setForm] = useState<{ id?: string; start: Details; first: 'name' | 'mobile' }>(), input = useRef<HTMLInputElement>(null), box = useRef<HTMLDivElement>(null), picks = useRef<(Chosen | 'new')[]>([]), back = useRef(false), { error: problem, save } = useSave();
  useEffect(() => { const wait = setTimeout(() => { setFind(typed.trim()); setAt(0); }, 250); return () => clearTimeout(wait); }, [typed]);
  // After "Change" the search box is ready to type in, and after choosing, the keyboard stays on the chosen customer.
  useEffect(() => { if (back.current) { back.current = false; (input.current ?? box.current?.querySelector<HTMLElement>('.chosen button'))?.focus(); } }, [value, form]);
  const use = (c: Chosen) => { back.current = true; setForm(undefined); setOpen(false); setTyped(''); setFind(''); onChange(c); };
  const pick = (c: Chosen | 'new') => {
    if (c === 'new') { const s = typed.trim(), number = /^[\d\s+-]+$/.test(s); setOpen(false); return setForm({ start: { ...NO_DETAILS, ...(s && (number ? { mobile: s.replace(/\D/g, '').slice(-10) } : { name: s.slice(0, 80) })) }, first: s && !number ? 'mobile' : 'name' }); }
    if (!called || c.name && c.mobile) return use(c);
    void save(async () => { const full = await api<{ [K in keyof Details]: string | null }>('GET', '/customers/' + c.id); setOpen(false); setForm({ id: c.id, start: detailsOf(full), first: c.name ? 'mobile' : 'name' }); });
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) return setOpen(true); const n = picks.current.length; if (n) setAt((at + (e.key === 'ArrowDown' ? 1 : n - 1)) % n); }
    else if (e.key === 'Enter') { e.preventDefault(); if (open && find === typed.trim() && picks.current[at]) pick(picks.current[at]); }
  };
  if (value) return <div className="field customerpick" ref={box}><b>{label}</b><div className="chosen"><Avatar name={nameOf(value)} /><span><b>{nameOf(value)}</b><small>{value.name && value.mobile || (value.mobile ? '' : t('noMobile'))}</small></span><button type="button" className="link" onClick={() => { back.current = true; onChange(null); }}>{t('changeWord')}</button></div>{error && <p className="error">{error}</p>}</div>;
  return <div className="field customerpick" ref={box} onBlur={e => { if (!box.current?.contains(e.relatedTarget)) setOpen(false); }}><label htmlFor={id}>{label}</label>
    <div className="input with"><Icon name="search" /><input ref={input} id={id} type="text" role="combobox" aria-expanded={open} aria-controls={open ? id + 'l' : undefined} aria-autocomplete="list" aria-activedescendant={open ? `${id}l-${at}` : undefined} aria-invalid={!!error} aria-describedby={error ? id + 'n' : undefined}
      value={typed} maxLength={80} autoComplete="off" placeholder={t('searchPick')} onChange={e => { setTyped(e.target.value); setOpen(true); }} onClick={() => setOpen(true)} onKeyDown={keys} /></div>
    {form && <CustomerDialog key={form.id ?? 'new'} {...form} title={form.id ? 'completeCustomer' : 'addCustomer'} word="useThis" company={company} branch={branch} onUse={c => { if (called && !(c.name && c.mobile)) { setForm(undefined); pick(c); } else use(c); }} onClose={() => { back.current = true; setForm(undefined); }} />}
    {open && <Found id={id + 'l'} company={company} find={find} at={at} setAt={setAt} add={mayAdd(me)} onPick={pick} picks={picks} />}<ErrorNote code={problem} />{error && <p id={id + 'n'} className="error">{error}</p>}</div>;
}
