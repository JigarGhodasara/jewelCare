import { useEffect, useMemo, useState } from 'react';
import { api, type Call, type Chosen, type Item, type Me, type Person, type Reason, type Result, type Shown, type Visit } from '../api.ts';
import { addDays, day, dayOf, longDay, money, small, time, today, when } from '../time.ts';
import { Avatar, Btn, Confirm, ErrorNote, Field, Icon, Pick, Waiting, onSubmit, useLoad, useSave, useToast } from '../ui.tsx';
import { DateField } from '../calendar.tsx';
import { CustomerPick } from '../customer.tsx';
import { ProductPick } from '../product.tsx';
import { Buttons, DayPick, Drawer, History, PhotoPicker, Photos, Sort, Status, showProblem, branchesOf, post, useLive, usePeople, useWide, where, WorkBtn, type Step, type Tone } from '../work.tsx';
import { t, type Key } from '../words.ts';
import type { Place } from './Entry.tsx';

const REASONS: Reason[] = ['price', 'design', 'size', 'stock', 'looking', 'back', 'other'];
export const RESULT_TONE: Record<Result, Tone> = { bought: 'good', not: 'plain', open: 'due' };
/** What was shown: products of the list, or in old inquiries only the kind of item. */
export const itemWords = (v: { items: Item[]; products: Shown[] }) => [...v.items.map(i => t(`item.${i}`)), ...v.products.map(p => `${p.name} ${p.purity} ${p.category}`)].join(', ');
/** In the list each product has its own line, and only the first few are written. */
function ShownList({ v }: { v: Visit }) {
  if (!v.products.length) return <>{itemWords(v) || NONE}</>;
  const few = v.products.length > 3 ? 2 : 3; return <span className="prodlines" title={itemWords(v)}>{v.items.length > 0 && <span>{itemWords({ ...v, products: [] })}</span>}{v.products.slice(0, few).map(p => <span key={p.id}>{p.name} <small>{p.purity} {p.category}</small></span>)}{v.products.length > few && <small>{t('andMore', { n: v.products.length - few })}</small>}</span>;
}
export const dueTone = (on: string): Tone => on < today() ? 'late' : on === today() ? 'due' : 'plain';
/** The list shows the amount in its own column, so the details hold only the bill number, or the reason and the next step. */
/** Shown in a column that has no value. */
const NONE = <span className="nil">-</span>;
const detailOf = (v: Visit): [string, string?] => v.result === 'bought' ? [v.billNo ? t('bill', { n: v.billNo }) : ''] : !v.reason ? [''] : [v.reason === 'other' ? v.reasonNote ?? '' : t(`reason.${v.reason}`), v.call ? v.call.outcome === 'bought' ? t('followUpSale') : v.call.outcome === 'came' ? t('cameBought') : v.call.outcome ? t('notInterested') : t('callOnDay', { day: small(v.call.on) }) : undefined];
export const outcomeOf = (v: Visit) => v.result === 'bought' ? [v.billNo && t('bill', { n: v.billNo }), v.amount !== null && money(v.amount)].filter(Boolean).join(', ')
  : v.reason ? [v.reason === 'other' ? v.reasonNote : t(`reason.${v.reason}`), v.call && (v.call.outcome === 'bought' ? t('followUpSale') : v.call.outcome === 'came' ? t('cameBought') : v.call.outcome ? t('notInterested') : t('callOnDay', { day: day(v.call.on) }))].filter(Boolean).join(', ') : '';

/** Opens an empty form. The inquiry is added only when the form is saved. */
export function NewInquiry({ me, place, onSaved }: { me: Me; place: Place; onSaved: () => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  return <div className="new"><WorkBtn me={me} place={place} module="customers" kind="main" icon="plus" onClick={() => setOpen(true)}>{t('newInquiry')}</WorkBtn>{open && <InquiryForm me={me} place={place} customer={null} onClose={() => setOpen(false)} onSaved={onSaved} />}</div>;
}
/** A new inquiry, also for a customer who is already chosen. */
export function InquiryForm({ me, place, customer, onClose, onSaved }: { me: Me; place: Place; customer: Chosen | null; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const [draft] = useState<Full>(() => ({ id: '', branch: branchesOf(me, place, 'customers')[0]!.id, who: me.user, helper: null, startedAt: new Date().toISOString(), closedAt: null, result: 'open', reason: null, reasonNote: null, tagNo: null, billNo: null, amount: null, items: [], products: [], customer, name: customer?.name ?? null, mobile: customer?.mobile ?? null, call: null, canEdit: true, canRemove: false, photos: [], history: [] }));
  return <VisitForm v={draft} me={me} place={place} onClose={onClose} onChanged={onSaved} />;
}
/** The Owner and an Admin can add an inquiry that someone else attends. For everyone else it is always themselves. */
function Attends({ me, place, branch, userId, onChange }: { me: Me; place: Place; branch: string; userId: string; onChange: (branch: string, userId: string) => void }) {
  const places = branchesOf(me, place, 'customers'), { data = [] } = usePeople({ company: place.company, branch }, 'customers'), boss = me.user.role === 'Owner' || me.user.role === 'Admin';
  if (places.length < 2 && !boss) return null;
  return <div className={places.length > 1 && boss ? 'two' : ''}>{places.length > 1 && <div className="field"><b>{t('branch')}</b><Pick bare label={t('branch')} value={branch} onChange={b => onChange(b, me.user.id)} options={places.map(b => ({ value: b.id, label: b.name, icon: 'pin' as const }))} /></div>}
    {boss && <div className="field"><b>{t('whoAttends')}</b><Pick bare label={t('whoAttends')} value={userId} onChange={id => onChange(branch, id)} options={[me.user, ...data.filter(p => p.id !== me.user.id)].map(p => ({ value: p.id, label: p.id === me.user.id ? `${p.name} (${t('me')})` : p.name }))} /></div>}</div>;
}

type SortKey = 'time' | 'who' | 'name';
export function Inquiries({ me, place }: { me: Me; place: Place }) {
  const [on, setOn] = useState(today), { data, error, reload } = useLoad<Visit[]>(`/visits?${where(place)}&day=${on}`), calls = useLoad<Call[]>(`/calls?${where(place)}`);
  const [result, setResult] = useState<Result | ''>(''), [who, setWho] = useState(''), [find, setFind] = useState(''), [sort, setSort] = useState<[SortKey, boolean]>(['time', true]), [most, setMost] = useState(50);
  const [visit, setVisit] = useState<string>(), [call, setCall] = useState<Call>();
  const refresh = useMemo(() => async () => { await Promise.all([reload(), calls.reload()]); }, [reload, calls.reload]); useLive(refresh);
  const people = useMemo(() => [...new Map((data ?? []).map(v => [v.who.id, v.who])).values()].sort((a, b) => a.name.localeCompare(b.name)), [data]), team = me.scope === 'team', wide = useWide(1400);
  const words = find.trim().toLowerCase(), some = (data ?? []).filter(v => (!who || v.who.id === who) && [v.name, v.mobile, v.billNo, v.tagNo, itemWords(v)].join(' ').toLowerCase().includes(words)), n = (r: Result) => some.filter(v => v.result === r).length;
  const key = (v: Visit) => sort[0] === 'time' ? v.startedAt : sort[0] === 'who' ? v.who.name : (v.name ?? '').toLowerCase() || '\uffff';
  const rows = some.filter(v => !result || v.result === result).sort((a, b) => key(a).localeCompare(key(b)) * (sort[1] ? -1 : 1)), head = (k: SortKey, label: Key) => <Sort k={k} now={sort[0]} down={sort[1]} onSort={(k, d) => setSort([k, d])}>{t(label)}</Sort>;
  const all = data?.length ?? 0, open = (data ?? []).filter(v => v.result === 'open').length;
  return <><div className="lead-row"><div><h2>{!all ? t('noInquiries') : t(all === 1 ? 'oneInquiry' : 'manyInquiries', { n: all })}{open > 0 && `, ${t('stillOpenN', { n: open })}`}</h2><p>{longDay(on)}</p></div>
      <div className="actions">{me.rights.customers.includes('add') && <NewInquiry me={me} place={place} onSaved={async () => { setOn(today()); await refresh(); }} />}</div></div>
    {!wide && <CallRow list={calls.data} team={team} onOpen={setCall} />}
    <div className="split">    {!data ? <Waiting error={error} retry={reload} /> : <section className="card flush visits">
        <div className="bar"><div className="filters" role="group" aria-label={t('result')}>{([['', 'all', some.length], ['bought', 'bought', n('bought')], ['not', 'not', n('not')], ['open', 'open', n('open')]] as const).map(([value, label, c]) => <button key={value} type="button" aria-pressed={result === value} onClick={() => setResult(value)}>{t(label)}<b>{c}</b></button>)}</div><DayPick value={on} onChange={d => { setOn(d); setMost(50); }} /></div>
        <div className="tools" role="search"><label className="find"><span className="hidden">{t('searchInquiries')}</span><Icon name="search" /><input type="search" value={find} onChange={e => setFind(e.target.value)} placeholder={t('searchInquiries')} /></label>
          {team && people.length > 1 && <Pick label={t('employee')} value={who} onChange={setWho} options={[{ value: '', label: t('any') }, ...people.map(p => ({ value: p.id, label: p.name }))]} />}{(find || who) && <button type="button" className="link" onClick={() => { setFind(''); setWho(''); }}>{t('clearFilters')}</button>}</div>
        {!rows.length ? <div className="none-yet"><i className="tile"><Icon name="inquiries" /></i><h3>{t(all ? 'noVisitsMatch' : 'noVisits')}</h3>{!all && on === today() && <p>{t('noVisitsHelp')}</p>}</div>
          : <table className="list"><thead><tr>{head('time', 'time')}{head('name', 'customer')}<th scope="col">{t('shown')}</th><th scope="col">{t('result')}</th><th scope="col">{t('details')}</th><th scope="col" className="sum">{t('amountRs')}</th>{team && head('who', 'employee')}</tr></thead><tbody>
            {rows.slice(0, most).map(v => { const [main, next] = detailOf(v); return <tr key={v.id}><th scope="row" className="at"><button type="button" className="open-row time" onClick={() => setVisit(v.id)}>{time(v.startedAt)}</button></th>
              <td className="cust">{v.name || v.mobile ? <><b>{v.name ?? v.mobile}</b>{v.name && v.mobile && <small>{v.mobile}</small>}</> : <span className="faint">{t('walkIn')}</span>}</td><td className="what"><ShownList v={v} /></td>
              <td className="stat"><Status tone={RESULT_TONE[v.result]}>{t(v.result)}</Status></td><td className="why">{v.result === 'open' ? !v.canEdit ? NONE : <span className="next">{t('finishVisit')}<Icon name="arrow" /></span> : <>{main || (next ? null : NONE)}{next && <small>{next}</small>}{v.amount !== null && <small className="amt">{money(v.amount)}</small>}</>}</td>
              <td className="sum">{v.amount !== null ? money(v.amount) : NONE}</td>{team && <td className="by">{v.who.name}{v.helper && <small>{t('withHelper', { name: v.helper.name })}</small>}</td>}</tr>; })}</tbody></table>}
        {rows.length > most && <div className="morerow"><span className="help">{t('showing', { n: most, all: rows.length })}</span><Btn onClick={() => setMost(most + 50)}>{t('showMore')}</Btn></div>}</section>}
      {wide && <Calls list={calls.data} error={calls.error} retry={calls.reload} team={team} onOpen={setCall} />}</div>
    {visit && <VisitDrawer key={visit} id={visit} place={place} me={me} onClose={() => setVisit(undefined)} onChanged={refresh} />}
    {call && <CallDrawer call={call} onClose={() => setCall(undefined)} onChanged={refresh} />}</>;
}
/** Follow-up calls in a row above the list. The first few are shown, with the most urgent first. */
function CallRow({ list = [], team, onOpen }: { list?: Call[]; team: boolean; onOpen: (c: Call) => void }) {
  const [all, setAll] = useState(false), few = innerWidth <= 640 ? 2 : 4;
  return list.length > 0 && <section className="callrow"><header><h2>{t('callsToMake')}</h2><span className="count">{list.length}</span>{list.length > few && <button type="button" className="link" onClick={() => setAll(!all)}>{t(all ? 'showFewer' : 'showAllCalls')}</button>}</header>
    <ul>{(all ? list : list.slice(0, few)).map(c => <li key={c.id}><button type="button" onClick={() => onOpen(c)}><i className={'tile ' + dueTone(c.on)}><Icon name="phone" /></i><span><b>{c.name ?? c.mobile}</b><small>{[itemWords(c), team && c.who.name].filter(Boolean).join(', ')}</small></span><Status tone={dueTone(c.on)}>{day(c.on)}</Status></button></li>)}</ul></section>;
}
export function Calls({ list, error, retry, team, onOpen }: { list?: Call[]; error?: string; retry: () => void; team: boolean; onOpen: (c: Call) => void }) {
  if (!list) return <Waiting error={error} retry={retry} />;
  return <section className="card sidecard"><header><h2>{t('callsToMake')}</h2>{list.length > 0 && <span className="help">{list.length}</span>}</header>{!list.length ? <p className="help">{t('noCalls')}</p>
    : <ul>{list.map(c => <li key={c.id}><button type="button" onClick={() => onOpen(c)}><span><b>{c.name ?? c.mobile}</b><small>{[itemWords(c), team && c.who.name].filter(Boolean).join(', ')}</small></span><Status tone={dueTone(c.on)}>{day(c.on)}</Status></button></li>)}</ul>}</section>;
}

type Full = Visit & { photos: string[]; history: Step[] };
/** Everything about one visit on one screen, made to be finished in a few taps. */
export function VisitDrawer({ id, me, place, onClose, onChanged }: { id: string; me: Me; place: Place; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const { data: v, error, reload } = useLoad<Full>('/visits/' + id);
  if (!v) return <Drawer title={t('inquiry')} onClose={onClose}><div className="content"><Waiting error={error} retry={reload} /></div></Drawer>;
  return v.canEdit ? <VisitForm v={v} me={me} place={place} onClose={onClose} onChanged={onChanged} /> : <VisitFacts v={v} me={me} onClose={onClose} />;
}
const heading = (v: Visit) => v.name ?? (v.result === 'open' ? t('newInquiry') : t('inquiry'));
const subline = (v: Visit) => <>{t('startedBy', { name: v.who.name, time: when(v.startedAt) })}<Status tone={RESULT_TONE[v.result]}>{t(v.result)}</Status></>;
function VisitFacts({ v, me, onClose }: { v: Full; me: Me; onClose: () => void }) {
  const facts: [Key, string | null | undefined][] = [['shown', itemWords(v)], ['name', v.name], ['mobile', v.mobile], ['reasonOrBill', outcomeOf(v)], ['helper', v.helper?.name], ['tagNo', v.tagNo]];
  return <Drawer title={heading(v)} sub={subline(v)} onClose={onClose}><div className="content">{dayOf(v.startedAt) !== today() && !me.companies.some(c => c.branches.some(b => b.id === v.branch && b.ended)) && me.rights.customers.includes('add') && <p className="note">{t('dayClosedNote')}</p>}<dl>{facts.map(([k, value]) => value && <div key={k}><dt>{t(k)}</dt><dd>{value}</dd></div>)}</dl>{v.photos.length > 0 && <Photos ids={v.photos} />}<History steps={v.history} /></div></Drawer>;
}
function VisitForm({ v, me, place, onClose, onChanged }: { v: Full; me: Me; place: Place; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const say = useToast(), { busy, error, save } = useSave(), [tried, setTried] = useState(false), [removing, setRemoving] = useState(false), isNew = !v.id, [at, setAt] = useState({ branch: v.branch, userId: v.who.id }), { data: people = [] } = usePeople({ company: place.company, branch: at.branch }, 'customers');
  const [start] = useState(() => ({ items: v.items, products: v.products, tagNo: v.tagNo ?? '', customer: v.customer, helperId: v.helper?.id ?? '', result: v.result, reason: v.reason, reasonNote: v.reasonNote ?? '', callOn: v.call?.on ?? addDays(today(), 2), billNo: v.billNo ?? '', amount: v.amount === null ? '' : String(v.amount), photos: v.photos }));
  const [f, setF] = useState(start), set = (change: Partial<typeof f>) => setF(old => ({ ...old, ...change })), changed = JSON.stringify(f) !== JSON.stringify(start), back = f.result === 'not' && f.reason === 'back';
  const kept = v.result !== 'open' && v.result === f.result;
  // Every inquiry has a customer. Only an old one that was finished without a customer may stay so.
  const problems = { customer: !f.customer && (v.result === 'open' || !!v.customer), reason: f.result === 'not' && !f.reason, note: f.result === 'not' && f.reason === 'other' && !f.reasonNote.trim(), callOn: back && !!f.customer?.mobile && !f.callOn,
    // A finished inquiry says what was shown, and a sale has its bill and amount. An old one that was finished without them may stay so.
    products: f.result !== 'open' && !f.products.length && !f.items.length && !(kept && !v.products.length && !v.items.length), billNo: f.result === 'bought' && !f.billNo.trim() && !(kept && !v.billNo), amount: f.result === 'bought' && !okAmount(f.amount) && !(kept && !v.amount && !f.amount) };
  const submit = () => {
    setTried(true); if (Object.values(problems).some(Boolean)) return void showProblem();
    void save(async () => { const { customer, products, ...rest } = f, form = { ...rest, products: products.map(p => p.id), customerId: customer?.id ?? null, helperId: f.helperId || null, reason: f.result === 'not' ? f.reason : null, callOn: back && customer?.mobile ? f.callOn : null, amount: okAmount(f.amount) ? Number(f.amount) : null }; await (isNew ? post('/visits', { company: place.company, ...at, startedAt: v.startedAt, form }) : api('PUT', '/visits/' + v.id, form)); await onChanged(); say('visitSaved'); onClose(); });
  };
  const remove = () => void save(async () => { try { await post(`/visits/${v.id}/remove`); await onChanged(); onClose(); } finally { setRemoving(false); } });
  return <Drawer title={isNew ? t('newInquiry') : heading(v)} sub={isNew ? time(v.startedAt) : subline(v)} dirty={changed && !busy} wide onClose={onClose}><form noValidate onSubmit={onSubmit(submit)}>
    {isNew && <Attends me={me} place={place} {...at} onChange={(branch, userId) => { setAt({ branch, userId }); set({ helperId: '' }); }} />}
    <div className="pair"><CustomerPick me={me} company={place.company} branch={at.branch} label={t('customer')} value={f.customer} onChange={customer => set({ customer })} error={tried && problems.customer ? t('chooseCustomer') : undefined} />
    <ProductPick company={place.company} label={t('whatShown')} value={f.products} onChange={products => set({ products })} old={f.items.map(i => ({ label: t(`item.${i}`), remove: () => set({ items: f.items.filter(x => x !== i) }) }))} error={tried && problems.products ? t('need_products') : undefined} /></div>
    <Buttons<Result> look="two-big" label={t('didBuy')} options={[{ value: 'bought', label: t('buy') }, { value: 'not', label: t('notBuy') }]} value={[f.result]} onChange={([result]) => set({ result })} />
    {f.result === 'bought' && <div className="two"><Field label={t('billNo')} value={f.billNo} onChange={e => set({ billNo: e.target.value })} error={tried && problems.billNo ? t('need_bill') : undefined} maxLength={40} autoComplete="off" /><Field label={t('amount')} value={f.amount} onChange={e => set({ amount: e.target.value.replace(/[^\d.]/g, '') })} error={tried && problems.amount ? t('need_amount') : undefined} inputMode="decimal" maxLength={13} autoComplete="off" /></div>}
    {f.result === 'not' && <Buttons<Reason> look="why" label={t('whyNot')} options={REASONS.map(value => ({ value, label: t(`reason.${value}`) }))} value={f.reason ? [f.reason] : []} onChange={([reason]) => set({ reason })} error={tried && problems.reason ? t('need_reason') : undefined} />}
    {f.result === 'not' && f.reason === 'other' && <Field label={t('whyNotOther')} value={f.reasonNote} onChange={e => set({ reasonNote: e.target.value })} error={tried && problems.note ? t('need_note') : undefined} maxLength={200} autoFocus />}
    {back && <div className="remind"><h3>{t('remindMe')}</h3>{f.customer?.mobile ? <DateField label={t('callOn')} min={today()} value={f.callOn} onChange={callOn => set({ callOn })} error={tried && problems.callOn ? t('need_date') : undefined} disabled={!!v.call?.outcome} /> : <p className="help">{t('remindHelp')}</p>}</div>}
    <details className="extra" open={!!(v.helper || v.tagNo || v.photos.length)}><summary>{t('addMore')}<Icon name="down" /></summary><div>
      <div className="field"><b>{t('helper')}</b><Pick bare label={t('helper')} value={f.helperId} onChange={helperId => set({ helperId })} options={[{ value: '', label: t('nobody') }, ...(v.helper && !people.some(p => p.id === v.helper!.id) ? [v.helper] : []).concat(people).filter(p => p.id !== at.userId).map(p => ({ value: p.id, label: p.id === me.user.id ? `${p.name} (${t('me')})` : p.name }))]} /></div>
      <Field label={t('tagNo')} value={f.tagNo} onChange={e => set({ tagNo: e.target.value })} maxLength={40} autoComplete="off" /><PhotoPicker label={t('photos')} ids={f.photos} onChange={photos => set({ photos })} /></div></details>
    {me.scope === 'team' && !isNew && <History steps={v.history} />}
    <footer>{v.canRemove && <Btn type="button" kind="danger" className="left" icon="trash" disabled={busy} onClick={() => setRemoving(true)}>{t('removeVisit')}</Btn>}<ErrorNote code={error} /><Btn kind="main" busy={busy} disabled={v.result !== 'open' && !changed}>{t(v.result !== 'open' ? 'saveChanges' : f.result === 'open' ? 'finishLater' : 'finishVisit')}</Btn></footer></form>
    {removing && <Confirm icon="trash" title={t('removeVisitAsk')} text={t('removeVisitHelp')} yes={t('removeVisit')} busy={busy} onYes={remove} onClose={() => setRemoving(false)} />}</Drawer>;
}

/** An amount above zero, with at most two decimals. */
const okAmount = (s: string) => /^\d{1,10}(\.\d{0,2})?$/.test(s) && Number(s) > 0;
type Outcome = 'bought' | 'not_interested' | 'later';
/** A follow-up call: bought, not interested, or call again on another day. */
export function CallDrawer({ call: c, onClose, onChanged }: { call: Call; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const say = useToast(), { busy, error, save } = useSave(), [tried, setTried] = useState(false), [f, setF] = useState({ outcome: undefined as Outcome | undefined, on: addDays(today(), 2), note: '', billNo: '', amount: '' }), set = (change: Partial<typeof f>) => setF({ ...f, ...change }), sold = f.outcome === 'bought';
  const submit = () => { setTried(true); if (!f.outcome || f.outcome === 'later' && !f.on || sold && (!f.billNo.trim() || !okAmount(f.amount))) return void showProblem(); void save(async () => { await api('PUT', '/calls/' + c.id, { ...f, on: f.outcome === 'later' ? f.on : null, amount: Number(f.amount) > 0 ? Number(f.amount) : null }); await onChanged(); say('callSaved'); onClose(); }); };
  return <Drawer title={c.name ?? c.mobile ?? t('customer')} sub={<><Status tone={dueTone(c.on)}>{t('callOn')} {small(c.on)}</Status>{c.who.name}</>} dirty={!!(f.outcome || f.note) && !busy} onClose={onClose}><form noValidate onSubmit={onSubmit(submit)}>
    {c.mobile && <a className="callto" href={'tel:+91' + c.mobile}><Icon name="phone" />{t('callNow', { mobile: c.mobile })}</a>}
    <dl>{itemWords(c) && <div><dt>{t('shown')}</dt><dd>{itemWords(c)}</dd></div>}<div><dt>{t('visited')}</dt><dd>{when(c.visitedAt)}</dd></div>{c.note && <div><dt>{t('lastNote')}</dt><dd>{c.note}</dd></div>}</dl>
    {c.canDo && <><Buttons<Outcome> look="why" label={t('whatHappened')} options={[{ value: 'bought', label: t('bought') }, { value: 'not_interested', label: t('notInterested') }, { value: 'later', label: t('callLater') }]} value={f.outcome ? [f.outcome] : []} onChange={([outcome]) => set({ outcome })} error={tried && !f.outcome ? t('chooseOne') : undefined} />
      {f.outcome === 'later' && <DateField label={t('callOn')} min={today()} value={f.on} onChange={on => set({ on })} error={tried && !f.on ? t('need_date') : undefined} />}
      {f.outcome === 'bought' && <><div className="two"><Field label={t('billNo')} value={f.billNo} onChange={e => set({ billNo: e.target.value })} error={tried && !f.billNo.trim() ? t('need_bill') : undefined} maxLength={40} autoComplete="off" /><Field label={t('amount')} value={f.amount} onChange={e => set({ amount: e.target.value.replace(/[^\d.]/g, '') })} error={tried && !okAmount(f.amount) ? t('need_amount') : undefined} inputMode="decimal" maxLength={13} autoComplete="off" /></div><p className="help">{t('saleHelp')}</p></>}
      <Field label={t('noteOptional')} value={f.note} onChange={e => set({ note: e.target.value })} maxLength={200} autoComplete="off" />
      <footer><ErrorNote code={error} /><Btn kind="main" busy={busy}>{t('save')}</Btn></footer></>}</form></Drawer>;
}
/** Opens a follow-up call from another page, where only its ID is known. */
export function CallById({ id, place, onClose, onChanged }: { id: string; place: Place; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const { data } = useLoad<Call[]>(`/calls?${where(place)}`), call = data?.find(c => c.id === id);
  useEffect(() => { if (data && !call) onClose(); }, [data, call, onClose]);
  return call ? <CallDrawer call={call} onClose={onClose} onChanged={onChanged} /> : null;
}
