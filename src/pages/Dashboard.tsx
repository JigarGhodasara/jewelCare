import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { hasModule, type Call, type Item, type Me, type Reason } from '../api.ts';
import { DayStrip, greeting, type Tile } from '../day.tsx';
import { day, longDay, today, when } from '../time.ts';
import { Avatar, Btn, Icon, Waiting, useLoad } from '../ui.tsx';
import { DayPick, Sort, Status, useLive, where, WorkBtn } from '../work.tsx';
import { t, type Key } from '../words.ts';
import { CallDrawer, Calls } from './Inquiries.tsx';
import type { Place } from './Entry.tsx';
import { OrderDrawer } from './Orders.tsx';
import { RepairDrawer, itemName } from './Repairs.tsx';
import { TaskDrawer, TaskForm } from './Tasks.tsx';
import './dashboard.css';

/* The Owner's day on one screen. The server counts every number from saved visits and tasks. */
export interface Count { all: number; bought: number; not: number; open: number; finished: number; rate: number | null }
export interface Row extends Count { id: string; name: string; reason: Reason | null; followUpSales: number; tasks: number; onTime: number }
interface Need { kind: 'task' | 'repair' | 'order'; id: string; title: string; who: string; state: 'late' | 'check' | 'not_done'; at: string; reason?: string | null }
interface Load { id: string; name: string; tasks: number; finished: number; calls: number; repairs: number; orders: number; late: number }
interface Collect { kind: 'repair' | 'order'; id: string; number: string; item: Item; itemNote: string | null; name: string; who: string; on: string; stage: string }
/** Today's work. Empty for any other day. */
interface Plan { tasks: { n: number; late: number; finished: number }; calls: { n: number; late: number }; repairs: { n: number; late: number; today: number }; orders: { n: number; late: number; today: number }; people: Load[]; collect: Collect[] }
interface Board { plan?: Plan | null;  day: string; hasCustomers: boolean; hasTasks: boolean; hasRepairs: boolean; hasOrders: boolean; count: Count; before: Count; followUpSales: number; hours: (Count & { hour: number })[]; reasons: { reason: Reason; n: number }[]; team: Row[]; attention: Need[] }
const RESULTS = ['bought', 'not', 'open'] as const;
export const Panel = ({ title, side, className = '', children }: { title: string; side?: ReactNode; className?: string; children: ReactNode }) => <section className={'panel ' + className}><header><h2>{title}</h2>{side}</header>{children}</section>;
export const hourWord = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

function Hours({ rows }: { rows: Board['hours'] }) {
  const [table, setTable] = useState(false), most = Math.max(...rows.map(r => r.all)), step = Math.max(1, Math.ceil(most / 3)), top = step * 3;
  return <div className="hours"><div className="keys"><h3>{t('byHour')}</h3><span>{RESULTS.map(r => <small key={r}><i className={r} />{t(r)}</small>)}</span><button type="button" className="link" onClick={() => setTable(!table)}>{t(table ? 'showChart' : 'showTable')}</button></div>
    {table ? <table className="plain"><thead><tr><th>{t('hour')}</th>{RESULTS.map(r => <th key={r}>{t(r)}</th>)}<th>{t('all')}</th></tr></thead><tbody>{rows.map(r => <tr key={r.hour}><td>{hourWord(r.hour)}</td><td>{r.bought}</td><td>{r.not}</td><td>{r.open}</td><td>{r.all}</td></tr>)}</tbody></table>
      : <div className="plot"><div className="grid" aria-hidden="true">{[3, 2, 1, 0].map(n => <span key={n} style={{ bottom: `${n / 3 * 100}%` }}>{n * step}</span>)}</div>
        {rows.map((r, i) => <div className="col" key={r.hour} tabIndex={0} role="img" aria-label={`${hourWord(r.hour)}: ${t(r.all === 1 ? 'oneInquiry' : 'manyInquiries', { n: r.all })}, ${RESULTS.map(k => `${r[k]} ${t(k)}`).join(', ')}`}><div className="stack">{(['open', 'not', 'bought'] as const).map(k => r[k] > 0 && <i key={k} className={k} style={{ height: `${r[k] / top * 100}%` }} />)}</div><small>{i % Math.ceil(rows.length / 11) === 0 && hourWord(r.hour)}</small>
          <div className="tip" aria-hidden="true"><b>{t(r.all === 1 ? 'oneInquiry' : 'manyInquiries', { n: r.all })}</b>{RESULTS.map(k => <span key={k}><i className={k} /><b>{r[k]}</b>{t(k)}</span>)}</div></div>)}</div>}</div>;
}

/** Why customers did not buy, as bars. */
export const Reasons = ({ list }: { list: { reason: Reason; n: number }[] }) => <div className="bars">{list.map(r => <div key={r.reason}><span>{t(`reason.${r.reason}`)}</span><i><u style={{ width: r.n / Math.max(...list.map(x => x.n)) * 100 + '%' }} /></i><b>{r.n}</b></div>)}</div>;

type SortKey = 'name' | 'all' | 'bought' | 'not' | 'open' | 'rate' | 'followUpSales' | 'onTime';
/** Each employee's result. The reports show two more columns than the dashboard. */
export function Team({ list, customers, tasks, full }: { list: Row[]; customers: boolean; tasks: boolean; full?: boolean }) {
  const [[sort, down], setSort] = useState<[SortKey, boolean]>([customers ? 'rate' : 'onTime', true]), value = (r: Row) => sort === 'onTime' ? r.tasks ? r.onTime / r.tasks : -1 : r[sort] ?? -1;
  // Fewer than 10 finished visits is too few to compare, so that person always stays below the others.
  const rows = [...list].sort((a, b) => sort === 'rate' && (a.finished < 10) !== (b.finished < 10) ? (a.finished < 10 ? 1 : -1) : (sort === 'name' ? a.name.localeCompare(b.name) : Number(value(a)) - Number(value(b))) * (down ? -1 : 1) || a.name.localeCompare(b.name));
  const head = (k: SortKey, label: Key) => <Sort k={k} now={sort} down={down} onSort={k => setSort([k, sort === k ? !down : k !== 'name'])}>{t(label)}</Sort>;
  return <table className="team list"><thead><tr>{head('name', 'employee')}{customers && <>{head('all', 'inquiries')}{head('bought', 'bought')}{head('not', 'not')}{!full && head('open', 'open')}{head('rate', 'conversion')}{full && <><th scope="col">{t('mainReason')}</th>{head('followUpSales', 'laterSales')}</>}</>}{tasks && head('onTime', 'tasksOnTime')}</tr></thead>
    <tbody>{rows.map(r => <tr key={r.id}><td><Avatar name={r.name} /><b>{r.name}</b></td>{customers && <><td data-l={t('inquiries')}>{r.all}{full && r.open > 0 && <small>{t('stillOpenN', { n: r.open })}</small>}</td><td data-l={t('bought')}>{r.bought}</td><td data-l={t('not')}>{r.not}</td>{!full && <td data-l={t('open')}>{r.open}</td>}
      <td className="rated" data-l={t('conversion')}>{r.rate === null ? '-' : <><span className="rate"><b>{r.rate}%</b><i><u style={{ width: r.rate + '%' }} /></i></span><small>{r.finished < 10 ? t('notRanked') : t('xOfY', { n: r.bought, all: r.finished })}</small></>}</td>{full && <><td data-l={t('mainReason')}>{r.reason ? t(`reason.${r.reason}`) : '-'}</td><td data-l={t('laterSales')}>{r.followUpSales}</td></>}</>}{tasks && <td data-l={t('tasksOnTime')}>{r.tasks ? t('xOfY', { n: r.onTime, all: r.tasks }) : '-'}</td>}</tr>)}</tbody></table>;
}

/** Who has how much to do today. */
const Loads = ({ list, d }: { list: Load[]; d: Board }) => { const cols = ([['tasks', 'tasksToday', d.hasTasks], ['finished', 'tasksFinished', d.hasTasks], ['calls', 'callsToMake', d.hasCustomers], ['repairs', 'openRepairs', d.hasRepairs], ['orders', 'openOrders', d.hasOrders]] as [keyof Load, Key, boolean][]).filter(c => c[2]);
  return <table className="team list load"><thead><tr><th scope="col">{t('employee')}</th>{cols.map(([k, w]) => <th scope="col" key={k}>{t(w)}</th>)}<th scope="col">{t('late')}</th></tr></thead><tbody>{list.map(p => <tr key={p.id}><td><Avatar name={p.name} /><b>{p.name}</b></td>{cols.map(([k, w]) => <td key={k} data-l={t(w)}><b className={p[k] ? '' : 'none'}>{p[k]}</b></td>)}<td data-l={t('late')}><b className={p.late ? 'lateword' : 'none'}>{p.late}</b></td></tr>)}</tbody></table>; };

export function Dashboard({ me, place }: { me: Me; place: Place }) {
  const [on, setOn] = useState(today), { data: d, error, reload } = useLoad<Board>(`/dashboard?${where(place)}&day=${on}`), company = me.companies.find(c => c.id === place.company)!, hasCustomers = hasModule(company, place.branch, 'customers');
  const [task, setTask] = useState<string>(), [repair, setRepair] = useState<string>(), [order, setOrder] = useState<string>(), [assign, setAssign] = useState(false), [version, setVersion] = useState(0), refresh = useMemo(() => async () => { setVersion(v => v + 1); await reload(); }, [reload]); useLive(refresh);
  const c = d?.count, change = d && c!.rate !== null && d.before.rate !== null ? c!.rate - d.before.rate : null, short = on === today() ? 'today' : undefined;
  const p = on === today() ? d?.plan : undefined, page = (name: string) => () => { location.hash = name; }, note = (late: number, word: Key, more?: string | false) => late ? { note: t(word, { n: late }), late: true } : { note: more || undefined };
  const tiles: Tile[] = !d || !p || !c ? [] : [d.hasCustomers && { key: 'inquiries', icon: 'inquiries' as const, label: t('inquiriesToday'), n: c.all, note: c.all ? t('nBought', { n: c.bought }) : undefined, go: page('inquiries') }, d.hasTasks && { key: 'tasks', icon: 'tasks' as const, label: t('tasksToday'), n: p.tasks.n, ...note(p.tasks.late, 'overdueN', p.tasks.finished > 0 && t('finishedN', { n: p.tasks.finished })), go: page('tasks') },
    d.hasCustomers && { key: 'calls', icon: 'phone' as const, label: t('callsToMake'), n: p.calls.n, ...note(p.calls.late, 'missedN'), go: page('inquiries') }, d.hasRepairs && { key: 'repairs', icon: 'repairs' as const, label: t('openRepairs'), n: p.repairs.n, ...note(p.repairs.late, 'nLate', p.repairs.today > 0 && t('nDeliverToday', { n: p.repairs.today })), go: page('repairs') }, d.hasOrders && { key: 'orders', icon: 'orders' as const, label: t('openOrders'), n: p.orders.n, ...note(p.orders.late, 'nLate', p.orders.today > 0 && t('nDeliverToday', { n: p.orders.today })), go: page('orders') }].filter(x => !!x);
  const needs = d && (d.hasTasks || d.hasRepairs || d.hasOrders) && <Panel key="needs" className="half attention" title={t('attention')} side={d.attention.length > 0 && <span className="muted">{t('nowN', { n: d.attention.length })}</span>}>{!d.attention.length ? <p className="calm"><i className="tile"><Icon name="check" /></i>{t('allGood')}</p> : <ul>{d.attention.slice(0, 6).map(i => { const open = () => i.kind === 'repair' ? setRepair(i.id) : i.kind === 'order' ? setOrder(i.id) : setTask(i.id), title = i.kind === 'task' ? i.title : `${t(i.kind)} ${i.title}`, check = i.state === 'check'; return <li key={i.id}><span className="grow"><Status tone={check ? 'check' : 'late'}>{t(check ? 'submitted' : i.state === 'late' ? i.kind !== 'task' ? 'late' : 'overdue' : 'not_done')}</Status><b>{title}</b><small>{i.kind !== 'task' ? t('lateRepair', { name: i.who, stage: t(`${i.kind === 'order' ? 'ostage' : 'stage'}.${i.reason}` as Key) }) : i.state === 'late' ? t('dueWas', { name: i.who, time: when(i.at).toLowerCase() }) : check ? t('finishedAt', { name: i.who, time: when(i.at).toLowerCase() }) : t('saidNot', { name: i.who, reason: i.reason ?? '' })}</small></span><Btn type="button" className="line" aria-label={`${t(check ? 'checkIt' : 'view')}: ${title}`} onClick={open}>{t(check ? 'checkIt' : 'view')}</Btn></li>; })}</ul>}{d.attention.length > 6 && <a className="link all" href="#tasks">{t('seeAll')}</a>}</Panel>;
  const due = d && (d.hasRepairs || d.hasOrders) && p && <Panel key="collect" className="half attention collect" title={t('collectSoon')} side={p.collect.length > 0 && <span className="muted">{p.collect.length}</span>}>{!p.collect.length ? <p className="calm"><i className="tile"><Icon name="check" /></i>{t('nothingToCollect')}</p> : <ul>{p.collect.map(i => { const ready = i.stage === 'deliver', title = t('repairLine', { number: i.number, item: itemName(i) }); return <li key={i.id}><span className="grow"><Status tone={ready ? 'good' : i.on === today() ? 'due' : 'plain'}>{t(ready ? 'readyWord' : `${i.kind === 'order' ? 'ostage' : 'stage'}.${i.stage}` as Key)}</Status><b>{title}</b><small>{day(i.on)}, {i.name}, {t('withWho', { name: i.who })}</small></span><Btn type="button" className="line" aria-label={`${t('view')}: ${title}`} onClick={() => i.kind === 'repair' ? setRepair(i.id) : setOrder(i.id)}>{t('view')}</Btn></li>; })}</ul>}</Panel>;
  const first = p ? <div className="pairs">{needs}{due}</div> : needs;
  return <div className="dash"><div className="lead-row"><div>{(d?.hasCustomers || p) && <p>{longDay(on)}</p>}<h2>{p ? greeting(me.user.name) : !d || !c || !d.hasCustomers ? longDay(on) : !c.all ? t(short ? 'noInquiriesToday' : 'noDay') : !c.bought ? t('boughtNone') : t(c.bought === 1 ? 'boughtOne' : 'boughtN', { n: c.bought }) + (short ? ' today' : '')}</h2></div>
      <div className="actions"><DayPick value={on} onChange={setOn} />{hasModule(company, place.branch, 'tasks') && <WorkBtn me={me} place={place} module="tasks" kind="main" icon="plus" onClick={() => setAssign(true)}>{t('assignTask')}</WorkBtn>}</div></div>
    {!d || !c ? <Waiting error={error} retry={reload} /> : <>{tiles.length > 0 && <DayStrip tiles={tiles} />}<div className="board">
      {p && first}
      {p && p.people.length > 0 && <Panel className="wide" title={t('whoHasWhat')}><Loads list={p.people} d={d} /></Panel>}
      {d.hasCustomers && <Panel className="wide day" title={p && !c.all ? t('customersToday') : t(c.all === 1 ? 'visitedOne' : 'visitedMany', { n: c.all })} side={<span className="muted">{[c.rate !== null && t('endedInSale', { n: c.rate, all: c.finished }), change !== null && (change ? t(change > 0 ? 'above' : 'below', { n: Math.abs(change) }) : t('same')), d.followUpSales > 0 && t('followUpSales', { n: d.followUpSales })].filter(Boolean).join(', ')}</span>}>
        {p && !c.all ? <p className="muted">{t('noneYetToday')} {d.before.all > 0 && t('yesterdayWas', { all: d.before.all, n: d.before.bought })}</p> : <dl className="daybar">{RESULTS.map(r => <div key={r} className={`${r}${c[r] ? '' : ' zero'}`} style={{ flexGrow: c[r] || (c.all ? 0 : 1) }}><dd>{c[r]}</dd><dt>{t(r)}</dt></div>)}</dl>}</Panel>}
      <div className="pairs">{!p && first}{hasCustomers && <DueCalls key={place.branch + place.company} place={place} version={version} onChanged={refresh} />}
      {d.hasCustomers && (!p || d.reasons.length > 0) && <Panel className="half" title={c.not ? t(c.not === 1 ? 'whyOne' : 'whyMany', { n: c.not }) : t('whyNotBuy')}>{!d.reasons.length ? <p className="muted">{t('noReasons')}</p> : <Reasons list={d.reasons} />}</Panel>}
      {d.hasCustomers && (!p || c.all > 0) && <section className="panel half sales"><Hours rows={d.hours} /></section>}</div>
      {(!p || d.team.some(r => r.all || r.tasks || r.followUpSales)) && <Panel className="wide" title={t('performance')}>{d.team.length ? <Team list={d.team} customers={d.hasCustomers} tasks={d.hasTasks} /> : <p className="muted">{t('noTeam')}</p>}</Panel>}
      </div></>}
    {repair && <RepairDrawer key={repair} id={repair} me={me} place={place} onClose={() => setRepair(undefined)} onChanged={refresh} />}
    {order && <OrderDrawer key={order} id={order} me={me} place={place} onClose={() => setOrder(undefined)} onChanged={refresh} />}
    {task && <TaskDrawer key={task} id={task} me={me} place={place} onClose={() => setTask(undefined)} onChanged={refresh} />}
    {assign && <TaskForm me={me} place={place} onClose={() => setAssign(false)} onDone={refresh} />}</div>;
}
/** Follow-up calls, the same list as on the Inquiries page. */
function DueCalls({ place, version, onChanged }: { place: Place; version: number; onChanged: () => Promise<unknown> }) {
  const list = useLoad<Call[]>(`/calls?${where(place)}`), [call, setCall] = useState<Call>(), { reload } = list; useEffect(() => { if (version) void reload(); }, [version, reload]);
  return <div className="half calls"><Calls list={list.data} error={list.error} retry={list.reload} team onOpen={setCall} />{call && <CallDrawer call={call} onClose={() => setCall(undefined)} onChanged={onChanged} />}</div>;
}
