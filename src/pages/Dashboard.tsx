import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { hasModule, type Call, type Me, type Reason } from '../api.ts';
import { DayStrip, greeting, type Tile } from '../day.tsx';
import { longDay, today, when } from '../time.ts';
import { Avatar, Btn, Icon, Waiting, useLoad } from '../ui.tsx';
import { toAnswer, usePage } from './Leaves.tsx';
import { DayPick, Sort, Status, useLive, where, WorkBtn } from '../work.tsx';
import { t, type Key } from '../words.ts';
import { CallDrawer, Calls } from './Inquiries.tsx';
import type { Place } from './Entry.tsx';
import { OrderDrawer } from './Orders.tsx';
import { OwnerDay, PastDay, type Collect, type Done, type Load, type Need } from './OwnerDay.tsx';
import { RepairDrawer } from './Repairs.tsx';
import { TaskDrawer, TaskForm } from './Tasks.tsx';
import './dashboard.css';

/* The Owner's day on one screen. The server counts every number from saved visits and tasks. */
export interface Count { all: number; bought: number; not: number; open: number; finished: number; rate: number | null }
export interface Row extends Count { id: string; name: string; /** Has their own line below the employees, so the lines add up to the total. */ owner: boolean; reason: Reason | null; followUpSales: number; tasks: number; onTime: number }
/** Today's work. Empty for any other day. */
interface Plan { tasks: { n: number; late: number; finished: number }; calls: { n: number; late: number }; repairs: { n: number; items: number; late: number; today: number }; orders: { n: number; items: number; late: number; today: number }; people: Load[]; collect: Collect[] }
interface Board { plan?: Plan | null; done?: Done | null; day: string; hasCustomers: boolean; hasTasks: boolean; hasRepairs: boolean; hasOrders: boolean; count: Count; before: Count; followUpSales: number; hours: (Count & { hour: number })[]; reasons: { reason: Reason; n: number }[]; team: Row[]; attention: Need[] }
export const Panel = ({ title, side, className = '', children }: { title: string; side?: ReactNode; className?: string; children: ReactNode }) => <section className={'panel ' + className}><header><h2>{title}</h2>{side}</header>{children}</section>;
export const hourWord = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

/** Why customers did not buy, as bars. */
export const Reasons = ({ list }: { list: { reason: Reason; n: number }[] }) => <div className="bars">{list.map(r => <div key={r.reason}><span>{t(`reason.${r.reason}`)}</span><i><u style={{ width: r.n / Math.max(...list.map(x => x.n)) * 100 + '%' }} /></i><b>{r.n}</b></div>)}</div>;

type SortKey = 'name' | 'all' | 'bought' | 'not' | 'open' | 'rate' | 'followUpSales' | 'onTime';
/** Each employee's result. The reports show two more columns than the dashboard. */
export function Team({ list, customers, tasks, full }: { list: Row[]; customers: boolean; tasks: boolean; full?: boolean }) {
  const [[sort, down], setSort] = useState<[SortKey, boolean]>([customers ? 'rate' : 'onTime', true]), value = (r: Row) => sort === 'onTime' ? r.tasks ? r.onTime / r.tasks : -1 : r[sort] ?? -1;
  // Fewer than 10 finished visits is too few to compare, so that person always stays below the others.
  const rows = [...list].sort((a, b) => Number(a.owner) - Number(b.owner) || (sort === 'rate' && (a.finished < 10) !== (b.finished < 10) ? (a.finished < 10 ? 1 : -1) : (sort === 'name' ? a.name.localeCompare(b.name) : Number(value(a)) - Number(value(b))) * (down ? -1 : 1)) || a.name.localeCompare(b.name));
  const head = (k: SortKey, label: Key) => <Sort k={k} now={sort} down={down} onSort={k => setSort([k, sort === k ? !down : k !== 'name'])}>{t(label)}</Sort>;
  return <table className="team list"><thead><tr>{head('name', 'employee')}{customers && <>{head('all', 'inquiries')}{head('bought', 'bought')}{head('not', 'not')}{!full && head('open', 'open')}{head('rate', 'conversion')}{full && <><th scope="col">{t('mainReason')}</th>{head('followUpSales', 'laterSales')}</>}</>}{tasks && head('onTime', 'tasksOnTime')}</tr></thead>
    <tbody>{rows.map(r => <tr key={r.id}><td><Avatar name={r.name} /><b>{r.name}{r.owner && ` (${t('Owner')})`}</b></td>{customers && <><td data-l={t('inquiries')}>{r.all}{full && r.open > 0 && <small>{t('stillOpenN', { n: r.open })}</small>}</td><td data-l={t('bought')}>{r.bought}</td><td data-l={t('not')}>{r.not}</td>{!full && <td data-l={t('open')}>{r.open}</td>}
      <td className="rated" data-l={t('conversion')}>{r.rate === null ? '-' : <><span className="rate"><b>{r.rate}%</b><i><u style={{ width: r.rate + '%' }} /></i></span><small>{r.finished < 10 && !r.owner ? t('notRanked') : t('xOfY', { n: r.bought, all: r.finished })}</small></>}</td>{full && <><td data-l={t('mainReason')}>{r.reason ? t(`reason.${r.reason}`) : '-'}</td><td data-l={t('laterSales')}>{r.followUpSales}</td></>}</>}{tasks && <td data-l={t('tasksOnTime')}>{r.tasks ? t('xOfY', { n: r.onTime, all: r.tasks }) : '-'}</td>}</tr>)}</tbody></table>;
}

export function Dashboard({ me, place }: { me: Me; place: Place }) {
  const [on, setOn] = useState(today), { data: d, error, reload } = useLoad<Board>(`/dashboard?${where(place)}&day=${on}`), leaves = usePage(place), company = me.companies.find(c => c.id === place.company)!, hasCustomers = hasModule(company, place.branch, 'customers');
  const reloadLeaves = leaves.reload, [task, setTask] = useState<string>(), [repair, setRepair] = useState<string>(), [order, setOrder] = useState<string>(), [assign, setAssign] = useState(false), [version, setVersion] = useState(0), refresh = useMemo(() => async () => { setVersion(v => v + 1); await Promise.all([reload(), reloadLeaves()]); }, [reload, reloadLeaves]); useLive(refresh);
  const c = d?.count;
  const p = d?.plan, done = d?.done, page = (name: string) => () => { location.hash = name; }, note = (late: number, word: Key, more?: string | false) => late ? { note: t(word, { n: late }), late: true } : { note: more || undefined };
  const past: Tile[] = !d || !done || !c ? [] : [d.hasCustomers && { key: 'inquiries', icon: 'inquiries' as const, label: t('inquiries'), n: c.all, note: c.all ? t('nBought', { n: c.bought }) : undefined }, d.hasTasks && { key: 'tasks', icon: 'tasks' as const, label: t('tasksFinished'), n: done.tasks.length }, d.hasCustomers && { key: 'calls', icon: 'phone' as const, label: t('callsFinished'), n: done.calls },
    d.hasRepairs && { key: 'repairs', icon: 'repairs' as const, label: t('repairsGiven'), n: done.repairs.length }, d.hasOrders && { key: 'orders', icon: 'orders' as const, label: t('ordersGiven'), n: done.orders.length }].filter(x => !!x);
  const tiles: Tile[] = !d || !p || !c ? past : [d.hasCustomers && { key: 'inquiries', icon: 'inquiries' as const, label: t('inquiriesToday'), n: c.all, note: c.all ? t('nBought', { n: c.bought }) : undefined, go: page('inquiries') }, d.hasTasks && { key: 'tasks', icon: 'tasks' as const, label: t('tasksToday'), n: p.tasks.n, ...note(p.tasks.late, 'overdueN', p.tasks.finished > 0 && t('finishedN', { n: p.tasks.finished })), go: page('tasks') },
    d.hasCustomers && { key: 'calls', icon: 'phone' as const, label: t('callsToMake'), n: p.calls.n, ...note(p.calls.late, 'missedN'), go: page('inquiries') }, d.hasRepairs && { key: 'repairs', icon: 'repairs' as const, label: t('openRepairs'), n: p.repairs.n, ...note(p.repairs.late, 'nLate', p.repairs.today > 0 ? t('nDeliverToday', { n: p.repairs.today }) : p.repairs.items > p.repairs.n && t('nItems', { n: p.repairs.items })), go: page('repairs') }, d.hasOrders && { key: 'orders', icon: 'orders' as const, label: t('openOrders'), n: p.orders.n, ...note(p.orders.late, 'nLate', p.orders.today > 0 ? t('nDeliverToday', { n: p.orders.today }) : p.orders.items > p.orders.n && t('nItems', { n: p.orders.items })), go: page('orders') }].filter(x => !!x);
  const open = (kind: Need['kind'], id: string) => kind === 'repair' ? setRepair(id) : kind === 'order' ? setOrder(id) : setTask(id), n = (d?.attention.length ?? 0) + toAnswer(leaves.data);
  const has = d && { customers: d.hasCustomers, tasks: d.hasTasks, repairs: d.hasRepairs, orders: d.hasOrders }, reports = hasCustomers && me.rights.reports.includes('view'), now = on === today();
  return <div className="mywork"><div className="lead-row"><div><h2>{now ? greeting(me.user.name) : longDay(on)}</h2><p>{now ? `${longDay(on)}. ${!d ? '' : n ? t(n === 1 ? 'oneNeedsYou' : 'manyNeedYou', { n }) : t('allGood')}` : t('doneThisDay')}</p></div>
      <div className="actions"><DayPick value={on} onChange={setOn} />{hasModule(company, place.branch, 'tasks') && <WorkBtn me={me} place={place} module="tasks" kind="main" icon="plus" onClick={() => setAssign(true)}>{t('assignTask')}</WorkBtn>}</div></div>
    {!d || !c || !has || !p && !done ? <Waiting error={error} retry={reload} /> : <><DayStrip tiles={tiles} />{p ? <OwnerDay leaves={leaves} place={place} attention={d.attention} people={p.people} collect={p.collect} count={c} before={d.before} followUpSales={d.followUpSales} has={has} reports={reports} version={version} open={open} onChanged={refresh} />
      : <PastDay done={done!} count={c} before={d.before} followUpSales={d.followUpSales} reasons={d.reasons} has={has} reports={reports} open={open} />}</>}
    {repair && <RepairDrawer key={repair} id={repair} me={me} place={place} onClose={() => setRepair(undefined)} onChanged={refresh} />}
    {order && <OrderDrawer key={order} id={order} me={me} place={place} onClose={() => setOrder(undefined)} onChanged={refresh} />}
    {task && <TaskDrawer key={task} id={task} me={me} place={place} onClose={() => setTask(undefined)} onChanged={refresh} />}
    {assign && <TaskForm me={me} place={place} onClose={() => setAssign(false)} onDone={refresh} />}</div>;
}
