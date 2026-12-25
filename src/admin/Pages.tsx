import { useState } from 'react';
import { DateBox } from '../calendar.tsx';
import { addDays, dayOf, fullDay, money, today, when } from '../time.ts';
import { api } from '../api.ts';
import { Avatar, Btn, Choice, Confirm, ErrorNote, Field, Icon, Pick, Tag, Waiting, onSubmit, useLoad, useSave, useToast, useUnsaved } from '../ui.tsx';
import { Area, Drawer, More, post, usePages } from '../work.tsx';
import { DueTable, dueOf } from './Due.tsx';
import { Secret, count, type ShopRow } from './parts.tsx';

/* ---------- Renewals ---------- */
interface Payment { id: string; at: string; shop: string; shopId: string; company: string; branch: string; startsOn: string; endsOn: string; amount: number; paidBy: 'cash' | 'upi' | 'bank'; note: string | null; who: string }
const PAID = { cash: 'Cash', upi: 'UPI', bank: 'Bank' };
/** Every past renewal. It is never changed afterwards. */
export function Payments({ shop }: { shop?: string }) {
  const { data, error, busy, more, reload } = usePages<Payment>('/renewals' + (shop ? '?shop=' + shop : ''));
  return <section className="card flush sheetcard"><header><h2>Past renewals</h2></header>{!data ? <Waiting error={error} retry={reload} /> : !data.rows.length ? <p className="nomatch">No renewals recorded yet.</p> : <><table className="list payments"><thead><tr><th>Date</th><th>{shop ? 'Branch' : 'Jeweller'}</th><th>Period</th><th>Amount</th><th>Paid by</th><th>Recorded by</th></tr></thead><tbody>
    {data.rows.map(r => <tr key={r.id}><td className="date" data-l="Date">{fullDay(dayOf(r.at))}</td><th scope="row">{shop ? r.branch : r.shop}<small>{shop ? r.company : `${r.company}, ${r.branch}`}</small></th><td className="date" data-l="Period">{fullDay(r.startsOn)} to {fullDay(r.endsOn)}</td><td data-l="Amount">{money(r.amount)}</td><td data-l="Paid by">{PAID[r.paidBy]}{r.note && <small>{r.note}</small>}</td><td data-l="Recorded by">{r.who}</td></tr>)}</tbody></table><More shown={data.rows.length} total={data.total} busy={busy} onMore={more} /></>}</section>;
}
export function Renewals() {
  const { data, error, reload } = useLoad<ShopRow[]>('/shops'), [paid, setPaid] = useState(0);
  if (!data) return <Waiting error={error} retry={reload} />;
  const due = dueOf(data);
  return <><section className="card flush sheetcard"><header><h2>{due.length ? `${count(due.length, 'branch', 'branches')} to renew` : 'Nothing to renew now'}</h2><p className="help">Ended, or ending in the next 30 days</p></header>{due.length > 0 && <DueTable rows={due} reload={reload} onRenewed={() => setPaid(n => n + 1)} />}</section>
    <Payments key={paid} /></>;
}

/* ---------- Announcements ---------- */
interface Sent { id: string; at: string; title: string; message: string; shop: string | null; who: string }
export function News() {
  const { data, error, reload } = useLoad<Sent[]>('/announcements'), { data: shops = [] } = useLoad<ShopRow[]>('/shops'), say = useToast(), { busy, error: problem, save, setError } = useSave();
  const [to, setTo] = useState<'all' | 'one'>('all'), [shop, setShop] = useState(''), [title, setTitle] = useState(''), [message, setMessage] = useState(''), [tried, setTried] = useState(false), [asking, setAsking] = useState(false);
  useUnsaved(!!(title || message)); const open = shops.filter(s => s.status === 'active'), name = open.find(s => s.id === shop)?.name, missing = (v: string) => tried && !v.trim() ? 'Fill this in.' : undefined;
  const submit = () => { setTried(true); if (!title.trim() || !message.trim() || to === 'one' && !shop) return setError('check_form'); setError(undefined); setAsking(true); };
  const send = () => save(async () => { try { await post('/announcements', { shop: to === 'one' ? shop : null, title, message }); setTitle(''); setMessage(''); setTried(false); say('sent'); await reload(); } finally { setAsking(false); } });
  return <div className="newscols"><form noValidate className="card" onSubmit={onSubmit(submit)}><h2>Send a message</h2><Choice label="Send to" value={to} onChange={setTo} options={[{ value: 'all', label: 'All jewellers' }, { value: 'one', label: 'One jeweller' }]} />
      {to === 'one' && <div className="field"><b>Jeweller</b><Pick bare label="Jeweller" value={shop} onChange={setShop} options={[...(shop ? [] : [{ value: '', label: 'Choose a jeweller' }]), ...open.map(s => ({ value: s.id, label: s.name, help: s.shopId }))]} />{tried && !shop && <p className="error">Choose a jeweller.</p>}</div>}
      <Field label="Title" value={title} maxLength={120} onChange={e => setTitle(e.target.value)} error={missing(title)} /><Area label="Message" value={message} maxLength={1000} rows={5} onChange={e => setMessage(e.target.value)} error={missing(message)} /><p className="help">The Owner sees it above every page until they close it.</p><ErrorNote code={problem} /><Btn kind="main" busy={busy}>Send message</Btn></form>
    <section className="card flush sheetcard"><header><h2>Sent</h2></header>{!data ? <Waiting error={error} retry={reload} /> : !data.length ? <p className="nomatch">No messages sent yet.</p> : <ul className="sent">{data.map(n => <li key={n.id}><div><b>{n.title}</b><small>{when(n.at)}</small></div><p>{n.message}</p><small>To {n.shop ?? 'all jewellers'}, by {n.who}</small></li>)}</ul>}</section>
    {asking && <Confirm icon="chat" title={to === 'all' ? `Send to all ${count(open.length, 'jeweller')}?` : `Send to ${name}?`} text="A sent message cannot be taken back." yes="Send message" busy={busy} onYes={() => void send()} onClose={() => setAsking(false)} />}</div>;
}

/* ---------- Activity log ---------- */
interface Line { id: string; at: string; who: string | null; shop: string; branch: string | null; action: string; before: string | null; after: string | null }
const value = (v: string | null) => !v ? '-' : v.replace(/\d{4}-\d{2}-\d{2}/g, d => fullDay(d));
export function Log() {
  const now = today(), [from, setFrom] = useState(addDays(now, -30)), [to, setTo] = useState(now), [typed, setTyped] = useState(''), [find, setFind] = useState('');
  const { data, error, busy, more, reload } = usePages<Line>(`/log?from=${from}&to=${to}&find=${encodeURIComponent(find)}`);
  return <section className="card flush"><form className="tools" role="search" onSubmit={onSubmit(() => setFind(typed.trim()))}><label className="find"><span className="hidden">Search the log</span><Icon name="search" /><input type="search" value={typed} maxLength={60} onChange={e => { setTyped(e.target.value); if (!e.target.value) setFind(''); }} placeholder="Jeweller, person or change" /></label><Btn>Search</Btn>
      <div className="range"><div className="input"><DateBox label="From" value={from} max={now} onChange={d => { if (d) { setFrom(d); if (d > to) setTo(d); } }} /></div><span>to</span><div className="input"><DateBox label="To" value={to} max={now} onChange={d => { if (d) { setTo(d); if (d < from) setFrom(d); } }} /></div></div></form>
    {!data ? <Waiting error={error} retry={reload} /> : !data.rows.length ? <p className="nomatch">Nothing was changed in this period.</p> : <><table className="list log"><thead><tr><th>When</th><th>Who</th><th>Jeweller</th><th>What changed</th><th>Before</th><th>After</th></tr></thead><tbody>{data.rows.map(l => <tr key={l.id}><td data-l="When">{when(l.at)}</td><td data-l="Who">{l.who ?? 'Automatic'}</td><td data-l="Jeweller">{l.shop}{l.branch && <small>{l.branch}</small>}</td><th scope="row">{l.action}</th><td data-l="Before">{value(l.before)}</td><td data-l="After">{value(l.after)}</td></tr>)}</tbody></table><More shown={data.rows.length} total={data.total} busy={busy} onMore={more} /></>}</section>;
}

/* ---------- Our team ---------- */
interface Mate { id: string; name: string; username: string; active: boolean; waiting: boolean; me: boolean }
export function Team() {
  const { data, error, reload } = useLoad<Mate[]>('/team'), say = useToast(), { busy, error: problem, save, setError } = useSave(), [adding, setAdding] = useState(false), [name, setName] = useState(''), [username, setUser] = useState(''), [tried, setTried] = useState(false), [secret, setSecret] = useState<[string, string][]>(), [ask, setAsk] = useState<{ what: 'off' | 'password'; mate: Mate }>();
  if (!data) return <Waiting error={error} retry={reload} />;
  const badUser = !/^[A-Za-z0-9._-]{3,30}$/.test(username.trim()), shut = () => { setAdding(false); setName(''); setUser(''); setTried(false); setError(undefined); };
  const add = () => { setTried(true); if (!name.trim() || badUser) return setError('check_form'); void save(async () => { const r = await post<{ username: string; password: string }>('/team', { name, username: username.trim() }); shut(); setSecret([['Username', r.username], ['First password', r.password]]); await reload(); }); };
  const turn = (m: Mate, active: boolean) => save(async () => { await api('PUT', `/team/${m.id}/active`, { active }); say('saved'); setAsk(undefined); await reload(); });
  const reset = (m: Mate) => save(async () => { const r = await post<{ username: string; password: string }>(`/team/${m.id}/password`); setAsk(undefined); setSecret([['Username', r.username], ['First password', r.password]]); await reload(); });
  return <><section className="card flush sheetcard"><header><div><h2>Our team</h2><p className="help">Everyone here can open and change every jeweller. Each person uses their own login.</p></div><Btn kind="main" icon="plus" onClick={() => setAdding(true)}>Add team member</Btn></header>
      <table className="list mates"><thead><tr><th>Name</th><th>Username</th><th>First login</th><th>Status</th><th>Actions</th></tr></thead><tbody>{data.map(m => <tr key={m.id}><th scope="row"><span className="person"><Avatar name={m.name} />{m.name}{m.me && ' (you)'}</span></th><td data-l="Username">{m.username}</td><td data-l="First login">{m.waiting ? 'Not done yet' : 'Done'}</td><td className="stat"><Tag kind={m.active ? 'good' : 'off'}>{m.active ? 'Active' : 'Switched off'}</Tag></td>
        <td className="act">{m.me ? <span className="nil">-</span> : <span className="row"><Btn disabled={busy} onClick={() => setAsk({ what: 'password', mate: m })}>Reset password</Btn>{m.active ? <Btn kind="danger" disabled={busy} onClick={() => setAsk({ what: 'off', mate: m })}>Switch off</Btn> : <Btn disabled={busy} onClick={() => void turn(m, true)}>Switch on</Btn>}</span>}</td></tr>)}</tbody></table></section>
    <ErrorNote code={adding ? undefined : problem} />
    {adding && <Drawer title="Add team member" dirty={!!(name || username)} onClose={shut}><form noValidate onSubmit={onSubmit(add)}><Field label="Full name" value={name} maxLength={80} onChange={e => setName(e.target.value)} error={tried && !name.trim() ? 'Fill this in.' : undefined} /><Field label="Username" value={username} maxLength={30} autoCapitalize="none" autoComplete="off" spellCheck={false} onChange={e => setUser(e.target.value)} error={tried && badUser ? '3 to 30 letters, numbers, dot, dash or underscore.' : undefined} /><p className="help">The first password is made for you and shown after saving.</p><ErrorNote code={problem} /><footer><Btn type="button" onClick={shut}>Cancel</Btn><Btn kind="main" busy={busy}>Add team member</Btn></footer></form></Drawer>}
    {ask && <Confirm icon={ask.what === 'off' ? 'power' : 'key'} title={ask.what === 'off' ? `Switch off ${ask.mate.name}?` : `Reset the password of ${ask.mate.name}?`} text={ask.what === 'off' ? 'They are logged out at once and cannot log in, also not in an account they opened.' : 'They are logged out at once and get a new first password, shown to you on the next screen.'} yes={ask.what === 'off' ? 'Switch off' : 'Reset password'} busy={busy} onYes={() => void (ask.what === 'off' ? turn(ask.mate, false) : reset(ask.mate))} onClose={() => setAsk(undefined)} />}
    {secret && <Secret title="Login details" rows={secret} onClose={() => setSecret(undefined)} />}</>;
}
