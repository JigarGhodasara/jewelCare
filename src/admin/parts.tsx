import { useEffect, useRef, useState } from 'react';
import { ApiError, BASE, api } from '../api.ts';
import { DateField } from '../calendar.tsx';
import { addDays, fullDay, today } from '../time.ts';
import { Avatar, Btn, Field, Icon, onSubmit, useSave, useToast, ErrorNote } from '../ui.tsx';
import { Area, Buttons, Cancel, Drawer, Status, Switch, smaller, type Tone } from '../work.tsx';
import type { Key } from '../words.ts';

/* Parts shared by the Super Admin pages. */
export const MODULES = [['customers', 'Inquiries'], ['tasks', 'Tasks'], ['repairs', 'Repairs'], ['orders', 'Orders']] as const;
export type Module = (typeof MODULES)[number][0];
export interface AdminBranch { /** What the Owner added in Branch profile. Only on the page of one jeweller. */ profile?: Profile; id: string; /** The jeweller. */ tenant: string; company: string; name: string; startsOn: string | null; endsOn: string | null; deleteOn: string | null; cleared: boolean; daysLeft: number | null; used: number; limit: number; /** Logged in now, and the most at the same time. */ loggedIn: number; loginLimit: number; modules: Module[] }
export type ShopStatus = 'active' | 'suspended' | 'archived';
export interface ShopRow { id: string; /** Their database could not be opened or updated. */ problem: boolean; shopId: string; name: string; status: ShopStatus; logo: string | null; contact: string | null; mobile: string | null; address: string | null; companies: { id: string; name: string; mobile: string | null }[]; branches: AdminBranch[] }
export interface ShopDetail { id: string; shopId: string; name: string; status: ShopStatus; contact: string | null; mobile: string | null; address: string | null; logo: string | null; /** The Owner added this logo, so only they change it. */ ownerLogo: boolean; createdAt: string; owner: { name: string; username: string; waiting: boolean }; companies: Firm[] }
/** The Owner fills in this profile in Settings. */
export type Firm = { id: string; name: string; logo: string | null; branches: AdminBranch[] } & Profile;
export type Profile = Partial<Record<'contact' | 'mobile' | 'phone2' | 'email' | 'website' | 'gst' | 'address' | 'city' | 'state' | 'pin', string | null>>;

/** We see an end coming 30 days before; the Owner is warned from 10 days before. */
export const SOON = 30;
export type State = 'active' | 'soon' | 'ended';
export const stateOf = (b: AdminBranch): State => b.daysLeft === null || b.daysLeft > SOON ? 'active' : b.daysLeft < 0 ? 'ended' : 'soon';
export const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export function BranchStatus({ b }: { b: AdminBranch }) {
  const s = stateOf(b), n = b.daysLeft!;
  const [tone, word]: [Tone, string] = s === 'active' ? ['good', b.endsOn ? 'Active' : 'Active, no end date'] : s === 'soon' ? ['due', n === 0 ? 'Ends today' : `${count(n, 'day')} left`] : ['late', b.cleared ? 'Data deleted' : `Ended, data deletes ${fullDay(b.deleteOn!)}`];
  return <Status tone={tone}>{word}</Status>;
}
/** The end of the address changes with the picture, so a new logo is shown at once. */
/** Browsers allow the clipboard only with HTTPS. Without it the text is copied the old way, inside the open dialog. */
async function copy(text: string, inside: HTMLElement) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  const box = document.createElement('textarea'); box.value = text; box.style.cssText = 'position:fixed;opacity:0'; inside.append(box); box.select();
  const done = document.execCommand('copy'); box.remove(); if (!done) throw new Error('not copied');
}
export const logoUrl = (shop: { id: string; logo: string | null }) => `${BASE}/shops/${shop.id}/logo?${encodeURIComponent(shop.logo!.slice(-20))}`;
export const firmLogo = (shop: string, c: { id: string; logo: string | null }) => `${BASE}/shops/${shop}/companies/${c.id}/logo?${encodeURIComponent(c.logo!.slice(-20))}`;
export const Logo = ({ shop }: { shop: { id: string; name: string; logo: string | null } }) => shop.logo ? <img className="logo" src={logoUrl(shop)} alt="" /> : <Avatar name={shop.name} />;

/* ---------- The subscription ---------- */
export interface Period { startsOn: string; endsOn: string }
/** One year: 24 Dec 2026 to 23 Dec 2027. */
export const oneYear = (from: string) => { const [y, m, d] = from.split('-'); return addDays(`${+y! + 1}-${m}-${m === '02' && d === '29' ? '28' : d}`, -1); };
export const newPeriod = (from = today()): Period => ({ startsOn: from, endsOn: oneYear(from) });
export const badPeriod = (p: Period) => !p.startsOn || !p.endsOn || p.endsOn < p.startsOn || p.endsOn < today();
export function PeriodFields({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  return <div className="two"><DateField label="Starts on" value={value.startsOn} onChange={startsOn => onChange({ ...value, startsOn, endsOn: startsOn ? oneYear(startsOn) : value.endsOn })} /><DateField label="Ends on" value={value.endsOn} min={today()} onChange={endsOn => onChange({ ...value, endsOn })} /></div>;
}
export function ChoiceFields({ modules, limit, logins, onModules, onLimit, onLogins, tried }: { modules: Module[]; limit: string; logins: string; onModules: (m: Module[]) => void; onLimit: (n: string) => void; onLogins: (n: string) => void; tried: boolean }) {
  return <><Field label="Staff limit" inputMode="numeric" value={limit} maxLength={4} onChange={e => onLimit(e.target.value.replace(/\D/g, ''))} error={tried && !+limit ? 'Enter 1 or more.' : undefined} help="The most active employees this branch can have. The Owner is not counted." />
    <Field label="Logins at the same time" inputMode="numeric" value={logins} maxLength={4} onChange={e => onLogins(e.target.value.replace(/\D/g, ''))} error={tried && !+logins ? 'Enter 1 or more.' : undefined} help="How many people can be logged in to this branch together. The Owner counts in the branch they have open." />
    <fieldset className="switches"><legend>Modules</legend>{MODULES.map(([m, word]) => <Switch key={m} label={word} checked={modules.includes(m)} onChange={on => onModules(on ? [...modules, m] : modules.filter(x => x !== m))} />)}</fieldset></>;
}

export function Renew({ branch: b, shop, onClose, onDone }: { branch: AdminBranch; shop: string; onClose: () => void; onDone: () => Promise<unknown> }) {
  const say = useToast(), { busy, error, save, setError } = useSave(), [start] = useState(() => newPeriod(b.endsOn && b.daysLeft! >= 0 ? addDays(b.endsOn, 1) : today())), [p, setP] = useState(start);
  const [amount, setAmount] = useState(''), [paidBy, setPaidBy] = useState<'cash' | 'upi' | 'bank' | ''>(''), [note, setNote] = useState(''), [tried, setTried] = useState(false);
  const submit = () => { setTried(true); if (badPeriod(p)) return setError('bad_dates'); if (!amount || !paidBy) return setError('check_form'); void save(async () => { await api('POST', `/shops/${b.tenant}/branches/${b.id}/renew`, { ...p, amount: +amount, paidBy, note }); say('renewed'); await onDone(); onClose(); }); };
  return <Drawer title={`Renew ${b.name}`} sub={<>{shop}<BranchStatus b={b} /></>} dirty={!!(amount || paidBy || note) || p.startsOn !== start.startsOn || p.endsOn !== start.endsOn} onClose={onClose}><form noValidate onSubmit={onSubmit(submit)}>
    {b.cleared && <p className="note warn">The data of this branch was deleted. After renewing, it starts empty; its employees are still there.</p>}
    <PeriodFields value={p} onChange={setP} />
    <Field label="Amount received (₹)" inputMode="decimal" value={amount} maxLength={12} onChange={e => { if (/^\d*\.?\d{0,2}$/.test(e.target.value)) setAmount(e.target.value); }} error={tried && !amount ? 'Enter the amount. Use 0 if nothing was paid.' : undefined} />
    <Buttons label="Paid by" value={paidBy ? [paidBy] : []} onChange={([v]) => setPaidBy(v!)} options={[{ value: 'cash', label: 'Cash' }, { value: 'upi', label: 'UPI' }, { value: 'bank', label: 'Bank' }]} error={tried && !paidBy ? 'Choose one.' : undefined} />
    <Area label="Note (optional)" value={note} onChange={e => setNote(e.target.value)} maxLength={300} rows={2} />
    <ErrorNote code={error} /><footer><Cancel onClick={onClose} /><Btn kind="main" busy={busy}>Save renewal</Btn></footer></form></Drawer>;
}

/** A first password. It is shown once, because only a scrambled copy is kept. */
export function Secret({ title, rows, onClose }: { title: string; rows: [string, string][]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), say = useToast(); useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="secret" onClose={onClose} onCancel={e => e.preventDefault()}><div><h2>{title}</h2><p className="help">Give these details to the person now. The password is shown only once, and they must choose their own at the first login.</p></div>
    <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <div className="row end"><Btn onClick={e => void copy(rows.map(r => r.join(': ')).join('\n'), e.currentTarget.parentElement!).then(() => say('copied' as Key), () => {})}>Copy</Btn><Btn kind="main" onClick={() => ref.current?.close()}>Done</Btn></div></dialog>;
}
/** Chooses a logo. The picture is made smaller before it is sent. */
export function LogoPick({ picture, onPick, onError }: { picture?: string; onPick: (b: Blob) => void; onError: (code: string) => void }) {
  return <label className="logopick">{picture ? <img src={picture} alt="" /> : <><Icon name="camera" /><span>Add logo</span></>}<input type="file" accept="image/*" aria-label="Logo" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) smaller(f).then(onPick, x => onError(x instanceof ApiError ? x.code : 'server')); }} /></label>;
}
