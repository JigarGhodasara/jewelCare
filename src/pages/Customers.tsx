import { useEffect, useState } from 'react';
import { type Chosen, type Me, type Order, type Repair, type Visit } from '../api.ts';
import { NO_DETAILS, Fields, Used, detailsOf, mayAdd, nameOf, useDetails, type CustomerRow, type Details } from '../customer.tsx';
import { dayOf, fullDay, when } from '../time.ts';
import { Btn, Icon, Pick, Waiting, onSubmit, useLoad, useToast } from '../ui.tsx';
import { Drawer, More, Status, WorkBtn, branchesOf, showProblem, usePages, viewOnly } from '../work.tsx';
import { t, type Key } from '../words.ts';
import type { Place } from './Entry.tsx';
import { InquiryForm, RESULT_TONE, VisitDrawer, itemWords, outcomeOf } from './Inquiries.tsx';
import { OrderDrawer, orderStatus } from './Orders.tsx';
import { RepairDrawer, itemName, repairStatus } from './Repairs.tsx';

/* The Customer Master: everybody who came to any branch of the company, once. */
type At = { place: string | null };
type Full = { [K in keyof Details]: string | null } & { id: string; addedAt: string; canEdit: boolean; visits: (Visit & At)[]; repairs: (Repair & At)[]; orders: (Order & At)[] };
const AREAS = ['customers', 'repairs', 'orders'] as const, nil = <span className="nil">-</span>;

export function Customers({ me, place }: { me: Me; place: Place }) {
  const [typed, setTyped] = useState(''), [find, setFind] = useState(''), [sort, setSort] = useState<'new' | 'name'>('new'), [open, setOpen] = useState<string>(), [adding, setAdding] = useState(false);
  useEffect(() => { const wait = setTimeout(() => setFind(typed.trim()), 300); return () => clearTimeout(wait); }, [typed]);
  const { data, error, busy, more, reload } = usePages<CustomerRow>(`/customers?company=${place.company}&sort=${sort}${find && '&find=' + encodeURIComponent(find)}`), module = AREAS.find(a => me.rights[a].includes('add') && branchesOf(me, place, a).length), inquiries = me.rights.customers.includes('view');
  return <><div className="lead-row"><div><h2>{data && (find ? t('foundN', { n: data.total }) : data.total ? t(data.total === 1 ? 'oneInList' : 'manyInList', { n: data.total }) : t('noCustomersYet'))}</h2></div>
      <div className="actions">{mayAdd(me) && <WorkBtn me={me} place={place} module={module ?? 'customers'} kind="main" icon="plus" onClick={() => setAdding(true)}>{t('addCustomer')}</WorkBtn>}</div></div>
    {!data ? <Waiting error={error} retry={reload} /> : <section className="card flush custlist">
      <div className="tools" role="search"><label className="find"><span className="hidden">{t('searchMaster')}</span><Icon name="search" /><input type="search" maxLength={80} value={typed} onChange={e => setTyped(e.target.value)} placeholder={t('searchMaster')} /></label>
        <Pick label={t('sortWord')} value={sort} onChange={setSort} options={[{ value: 'new', label: t('newestFirst') }, { value: 'name', label: t('byName') }]} /></div>
      {!data.rows.length ? <div className="none-yet"><i className="tile"><Icon name="customers" /></i><h3>{t(find ? 'noSuchCustomer' : 'noCustomersYet')}</h3>{!find && <p>{t('noCustomersHelp')}</p>}</div>
        : <table className="list"><thead><tr><th scope="col">{t('name')}</th><th scope="col">{t('mobile')}</th><th scope="col">{t('co.city')}</th>{inquiries && <th scope="col">{t('inquiries')}</th>}<th scope="col">{t('lastVisit')}</th></tr></thead><tbody>
          {data.rows.map(c => <tr key={c.id}><th scope="row" className="c-name"><button type="button" className="open-row" onClick={() => setOpen(c.id)}>{c.name ?? t('noName')}</button></th><td className="c-tel">{c.mobile ?? nil}</td><td className="c-city">{c.city ?? nil}</td>{inquiries && <td className="c-n" data-l={t('inquiries')}>{c.inquiries}</td>}<td className="c-last">{c.lastAt ? fullDay(dayOf(c.lastAt)) : nil}</td></tr>)}</tbody></table>}
      <More shown={data.rows.length} total={data.total} busy={busy} onMore={more} /></section>}
    {adding && <CustomerForm place={place} branch={branchesOf(me, place, module ?? 'customers')[0]!.id} onClose={() => setAdding(false)} onUse={id => { setAdding(false); setOpen(id); }} onSaved={reload} />}
    {open && <CustomerDrawer key={open} id={open} me={me} place={place} onClose={() => setOpen(undefined)} onChanged={reload} onUse={setOpen} />}</>;
}

function CustomerForm({ place, branch, customer: c, onClose, onSaved, onUse }: { place: Place; branch: string; customer?: Full; onClose: () => void; onSaved: () => Promise<unknown>; onUse: (id: string) => void }) {
  const say = useToast(), d = useDetails({ id: c?.id, start: c ? detailsOf(c) : NO_DETAILS, company: place.company, branch, onSaved: async (x: Chosen) => { await onSaved(); say(c ? 'saved' : 'customerAdded'); onUse(x.id); } });
  return <Drawer title={t(c ? 'editCustomer' : 'addCustomer')} dirty={d.changed && !d.busy} onClose={onClose}><form noValidate onSubmit={onSubmit(() => { d.send(); showProblem(); })}><Fields d={d} first="name" />
    <footer><Used d={d} word="openThis" onUse={x => onUse(x.id)} /><Btn type="button" disabled={d.busy} onClick={onClose}>{t('cancel')}</Btn><Btn kind="main" busy={d.busy}>{t(c ? 'saveChanges' : 'addCustomer')}</Btn></footer></form></Drawer>;
}

/** One customer with all inquiries, repairs and orders this person may see. */
function CustomerDrawer({ id, me, place, onClose, onChanged, onUse }: { id: string; me: Me; place: Place; onClose: () => void; onChanged: () => Promise<unknown>; onUse: (id: string) => void }) {
  const { data: c, error, reload } = useLoad<Full>('/customers/' + id), [mode, setMode] = useState<'edit' | 'inquiry' | ''>(''), [see, setSee] = useState<['visit' | 'repair' | 'order', string]>();
  if (!c) return <Drawer title={t('customer')} onClose={onClose}><div className="content"><Waiting error={error} retry={reload} /></div></Drawer>;
  const refresh = async () => { await Promise.all([reload(), onChanged()]); }, close = () => setSee(undefined);
  if (mode === 'edit') return <CustomerForm place={place} branch="" customer={c} onClose={() => setMode('')} onSaved={refresh} onUse={x => x === id ? setMode('') : onUse(x)} />;
  if (mode === 'inquiry') return <InquiryForm me={me} place={place} customer={{ id: c.id, name: c.name, mobile: c.mobile }} onClose={() => setMode('')} onSaved={refresh} />;
  const day = (d: string | null) => d && fullDay(d), tel = (n: string | null) => n && <a href={'tel:+91' + n}>{n}</a>;
  const facts: [Key, React.ReactNode][] = [['mobile', tel(c.mobile)], ['secondMobile', tel(c.phone2)], ['co.city', c.city], ['co.address', c.address], ['birthday', day(c.birthday)], ['anniversary', day(c.anniversary)], ['note', c.note], ['inListSince', day(dayOf(c.addedAt))]];
  const line = (key: string, kind: 'visit' | 'repair' | 'order', title: string, small: (string | null | false)[], state: React.ReactNode) => <li key={key}><button type="button" onClick={() => setSee([kind, key])}><span><b>{title}</b><small>{small.filter(Boolean).join(', ')}</small></span>{state}</button></li>;
  const mayAsk = me.rights.customers.includes('add'), off = viewOnly(me, place), empty = !c.visits.length && !c.repairs.length && !c.orders.length;
  return <Drawer title={c.name ?? t('noName')} sub={c.mobile ?? t('noMobile')} onClose={onClose}><div className="content one-cust"><dl>{facts.map(([k, v]) => v && <div key={k}><dt>{t(k)}</dt><dd>{v}</dd></div>)}</dl>
      {empty && <p className="help">{t('nothingWithUs')}</p>}
      {c.visits.length > 0 && <section className="past"><h3>{t('inquiries')}<span>{c.visits.length}</span></h3><ul>{c.visits.map(v => line(v.id, 'visit', itemWords(v.items) || t('inquiry'), [when(v.startedAt), outcomeOf(v), v.place], <Status tone={RESULT_TONE[v.result]}>{t(v.result)}</Status>))}</ul></section>}
      {c.repairs.length > 0 && <section className="past"><h3>{t('repairs')}<span>{c.repairs.length}</span></h3><ul>{c.repairs.map(r => { const [tone, word] = repairStatus(r); return line(r.id, 'repair', itemName(r), [r.number, fullDay(dayOf(r.createdAt)), r.place], <Status tone={tone}>{word}</Status>); })}</ul></section>}
      {c.orders.length > 0 && <section className="past"><h3>{t('orders')}<span>{c.orders.length}</span></h3><ul>{c.orders.map(o => { const [tone, word] = orderStatus(o); return line(o.id, 'order', itemName(o), [o.number, fullDay(dayOf(o.createdAt)), o.place], <Status tone={tone}>{word}</Status>); })}</ul></section>}</div>
    {(c.canEdit || mayAsk) && <footer>{c.canEdit && <Btn type="button" disabled={off} title={off ? t('ended') : undefined} onClick={() => setMode('edit')}>{t('edit')}</Btn>}{mayAsk && <WorkBtn me={me} place={place} module="customers" type="button" kind="main" icon="plus" onClick={() => setMode('inquiry')}>{t('newInquiry')}</WorkBtn>}</footer>}
    {see?.[0] === 'visit' && <VisitDrawer id={see[1]} me={me} place={place} onClose={close} onChanged={refresh} />}{see?.[0] === 'repair' && <RepairDrawer id={see[1]} me={me} place={place} onClose={close} onChanged={refresh} />}{see?.[0] === 'order' && <OrderDrawer id={see[1]} me={me} place={place} onClose={close} onChanged={refresh} />}</Drawer>;
}
