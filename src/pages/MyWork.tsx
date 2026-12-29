import { useState, type ReactNode } from 'react';
import type { Call, Me, Order, OrderStage, Priority, Repair, Task, Visit } from '../api.ts';
import { DayStrip, greeting, type Tile } from '../day.tsx';
import { day, dayOf, longDay, time, today, when } from '../time.ts';
import { Btn, Icon, Waiting, useLoad, useSave, useToast, type IconName } from '../ui.tsx';
import { Status, post, useLive, where, type Tone, WorkBtn } from '../work.tsx';
import { t, type Key } from '../words.ts';
import { CallDrawer, NewInquiry, VisitDrawer, itemWords } from './Inquiries.tsx';
import type { Place } from './Entry.tsx';
import { OrderDrawer, orderStatus } from './Orders.tsx';
import { RepairDrawer, itemName, repairStatus } from './Repairs.tsx';
import { TaskDrawer, TaskForm } from './Tasks.tsx';
import './mywork.css';

/* An employee's first page: the tasks by priority, then the other work to do now, with one button on each line. */
interface Work { mine: boolean; hasTasks: boolean; hasCustomers: boolean; hasRepairs: boolean; repairs: Repair[]; teamRepairs: Repair[]; hasOrders: boolean; orders: Order[]; teamOrders: Order[]; tasks: Task[]; visits: Visit[]; calls: Call[]; again: Task[]; waiting: Task[]; check: Task[]; late: Task[]; day: { customers: number; bought: number; followUpSales: number; tasks: number } }
const ORDER_ACT = { send: 'sendBtn', receive: 'receiveBtn', verify: 'checkIt', purchase: 'billBtn', hallmark: 'hallmarkBtn', call: 'callBtn', deliver: 'deliverBtn' } as const;
/** One line in any of the lists. */
interface Line { key: string; rank: number; at: string; icon: IconName; tone: Tone; title: string; info: string; state: string; open: () => void; act?: { word: Key; go: () => void } }
const Box = ({ title, count, className = '', id, children }: { title: string; count?: number; className?: string; id?: string; children: ReactNode }) =>
  <section id={id} className={'card flush workbox ' + className}><header><h2>{title}</h2>{!!count && <span className="count">{count}</span>}</header>{children}</section>;
const PRIORITIES: Priority[] = ['urgent', 'high', 'normal'], sayDay = (d: string) => day(d).replace(/^To|^Ye/, w => w.toLowerCase());

function Lines({ list, busy, few = 8 }: { list: Line[]; busy?: string; few?: number }) {
  const [all, setAll] = useState(false);
  return <><ul>{(all ? list : list.slice(0, few)).map(l => <li key={l.key}><i className={'tile ' + l.tone}><Icon name={l.icon} /></i>
      <span className="what"><button type="button" className="open-row" onClick={l.open}>{l.title}</button><small>{l.info}</small></span>
      <Status tone={l.tone}>{l.state}</Status>{l.act && <Btn type="button" busy={busy === l.key} disabled={!!busy} aria-label={`${t(l.act.word)}: ${l.title}`} onClick={l.act.go}>{t(l.act.word)}</Btn>}</li>)}</ul>
    {list.length > few && <button type="button" className="more" onClick={() => setAll(!all)}>{all ? t('showFewer') : t('showAllN', { n: list.length })}</button>}</>;
}

export function MyWork({ me, place }: { me: Me; place: Place }) {
  const { data: d, error, reload } = useLoad<Work>(`/work?${where(place)}`), say = useToast(), { error: problem, save } = useSave(), [starting, setStarting] = useState<string>();
  const [task, setTask] = useState<string>(), [repair, setRepair] = useState<string>(), [order, setOrder] = useState<string>(), [giving, setGiving] = useState<string>(), [visit, setVisit] = useState<string>(), [call, setCall] = useState<Call>(), [assign, setAssign] = useState(false); useLive(reload);
  const now = new Date().toISOString(), mine = d?.mine ?? true;
  const start = (x: Task) => { setStarting(x.id); void save(async () => { await post(`/tasks/${x.id}/start`); await reload(); say('taskStarted'); }).finally(() => setStarting(undefined)); };

  const ofTask = (x: Task): Line => {
    const late = x.dueAt < now, soon = dayOf(x.dueAt) === today(), begun = x.status === 'started';
    return { key: x.id, rank: late ? 0 : 3, at: x.dueAt, icon: 'tasks', tone: late ? 'late' : soon ? 'due' : 'plain', title: x.title, open: () => setTask(x.id),
      state: late ? t('overdue') : soon ? t('dueToday') : sayWhen(x), act: x.can.start ? { word: 'start', go: () => start(x) } : x.can.complete ? { word: 'complete', go: () => setTask(x.id) } : undefined,
      info: [!mine && x.who.name, begun && x.reason ? t('sentBackWhy', { reason: x.reason }) : begun && t('started'), t('dueAt', { time: soon ? time(x.dueAt) : late ? sayDay(dayOf(x.dueAt)) : `${sayDay(dayOf(x.dueAt))}, ${time(x.dueAt)}` }), x.photoNeeded && t('photoNeededShort')].filter(Boolean).join(', ') };
  };
  const sayWhen = (x: Task) => day(dayOf(x.dueAt));
  const ofVisit = (v: Visit): Line => ({ key: v.id, rank: 1, at: v.startedAt, icon: 'inquiries', tone: 'due', title: v.name ?? v.mobile ?? t('walkIn'), state: t('open'), open: () => setVisit(v.id),
    info: [!mine && v.who.name, t('cameAt', { time: time(v.startedAt) }), itemWords(v)].filter(Boolean).join(', '), act: v.canEdit ? { word: 'finishVisit', go: () => setVisit(v.id) } : undefined });
  const ofCall = (c: Call): Line => { const late = c.on < today(), soon = c.on === today(); return { key: c.id, rank: 2, at: c.on, icon: 'phone', tone: late ? 'late' : soon ? 'due' : 'plain', title: t('callName', { name: c.name ?? c.mobile ?? t('customer') }), state: late ? t('missed') : soon ? t('callToday') : day(c.on), open: () => setCall(c),
    info: [!mine && c.who.name, late && t('dueAt', { time: sayDay(c.on) }), c.name && c.mobile, itemWords(c), c.note].filter(Boolean).join(', '), act: c.canDo ? { word: 'callBtn', go: () => setCall(c) } : undefined }; };
  const ofDone = (x: Task, to: 'waiting' | 'check'): Line => ({ key: x.id, rank: 0, at: x.submittedAt!, icon: 'tasks', tone: 'check', title: x.title, state: t('submitted'), open: () => setTask(x.id),
    info: to === 'waiting' && mine ? t('youFinished', { time: when(x.submittedAt!).toLowerCase() }) : t('finishedAt', { name: x.who.name, time: when(x.submittedAt!).toLowerCase() }), act: to === 'check' ? { word: 'checkIt', go: () => setTask(x.id) } : undefined });
  const ofStuck = (x: Task, give: boolean): Line => ({ key: x.id, rank: 0, at: x.dueAt, icon: 'tasks', tone: 'late', title: x.title, state: t('not_done'), open: () => setTask(x.id),
    info: mine && x.who.id === me.user.id ? t('youSaid', { reason: x.reason ?? '' }) : t('saidNot', { name: x.who.name, reason: x.reason ?? '' }), act: give ? { word: 'assignAgain', go: () => setGiving(x.id) } : undefined });
  const ofOther = (x: Task): Line => ({ ...ofTask(x), act: undefined, info: t('dueWas', { name: x.who.name, time: when(x.dueAt).toLowerCase() }) });

  // The day the next step of a repair is due. What can be done now is due now, and the karigar, the call and the customer have their own days.
  const repairDay = (r: Repair) => r.late ? today() : r.stage === 'karigar' ? r.karigarDue! : r.stage === 'call' ? r.callOn ?? today() : r.stage === 'deliver' ? r.promisedOn : today();
  const ofRepair = (r: Repair, act = true): Line => {
    const [tone, word] = repairStatus(r), step = r.can.give ? 'giveBtn' : r.can.back ? 'takeBackBtn' : r.can.check ? 'checkIt' : r.can.call ? 'callBtn' : r.can.deliver ? 'deliverBtn' : undefined, on = repairDay(r);
    return { key: r.id, rank: r.late ? 0 : 2, at: r.promisedOn, icon: 'repairs', tone: tone === 'good' ? 'plain' : tone, title: t('repairLine', { number: r.number, item: itemName(r) }), state: tone !== 'good' ? word : on > today() ? day(on) : t('promisedShort', { day: day(r.promisedOn) }), open: () => setRepair(r.id),
      act: act && step ? { word: step, go: () => setRepair(r.id) } : undefined, info: [(!mine || r.who.id !== me.user.id) && r.who.name, t(`stage.${r.stage}`), r.name, r.stage === 'karigar' && r.karigar?.name].filter(Boolean).join(', ') };
  };
  const checked = (r: Repair) => mine && r.stage === 'check' && !r.can.check; // somebody else has to check it
  // An order that is away, at the maker or for hallmarking, waits for its own day.
  const orderDay = (o: Order) => o.late ? today() : o.stage === 'maker' ? o.makerDue ?? o.deliverOn : o.stage === 'hallmark' && o.markSent ? o.deliverOn : o.stage === 'call' ? o.callOn ?? today() : o.stage === 'deliver' ? o.deliverOn : today();
  const ofOrder = (o: Order, act = true): Line => {
    const [tone, word] = orderStatus(o), on = orderDay(o), able = Object.entries(ORDER_ACT).find(([k]) => o.can[k as keyof typeof ORDER_ACT]);
    return { key: o.id, rank: o.late ? 0 : 2, at: o.deliverOn, icon: 'orders', tone: tone === 'good' ? 'plain' : tone, title: t('repairLine', { number: o.number, item: itemName(o) }), state: tone !== 'good' ? word : on > today() ? day(on) : t('deliveryShort', { day: day(o.deliverOn) }), open: () => setOrder(o.id),
      act: act && able ? { word: able[1], go: () => setOrder(o.id) } : undefined, info: [(!mine || o.who.id !== me.user.id) && o.who.name, t(`ostage.${o.stage as OrderStage}`), o.name, o.stage === 'maker' && o.maker?.name].filter(Boolean).join(', ') };
  };
  const verified = (o: Order) => mine && o.stage === 'verify' && !o.can.verify; // somebody else has to verify it
  const sorted = (list: Line[]) => list.sort((a, b) => a.rank - b.rank || a.at.localeCompare(b.at)), byDay = (a: { on: string }, b: { on: string }) => a.on.localeCompare(b.on);
  // Every open task is in its own section, so it is not repeated in the other lists.
  const tasks = d ? PRIORITIES.map(p => ({ p, list: sorted(d.tasks.filter(x => x.priority === p).map(ofTask)) })).filter(g => g.list.length) : [], dueTasks = d?.tasks.filter(x => dayOf(x.dueAt) <= today()) ?? [], otherWork = !!d && (d.hasCustomers || d.hasRepairs || d.hasOrders);
  // The other work of today, each kind under its own heading.
  const nowRepairs = d?.repairs.filter(r => !checked(r) && repairDay(r) <= today()) ?? [], nowOrders = d?.orders.filter(o => !verified(o) && orderDay(o) <= today()) ?? [];
  const other = !d ? [] : ([['calls', 'callsToMake', d.calls.filter(c => c.on <= today()).map(ofCall)], ['visits', 'openInquiries', d.visits.map(ofVisit)], ['repairs', 'repairs', nowRepairs.map(r => ofRepair(r))], ['orders', 'orders', nowOrders.map(o => ofOrder(o))]] as [string, Key, Line[]][]).map(([key, word, list]) => ({ key, word, list: sorted(list) }));
  const today_ = d && other.flatMap(g => g.list);
  const next = d && [...d.calls.filter(c => c.on > today()).map(c => ({ on: dayOf(c.on + 'T00:00:00Z'), line: ofCall(c) })), ...d.repairs.filter(r => !checked(r) && repairDay(r) > today()).map(r => ({ on: repairDay(r), line: ofRepair(r) })), ...d.orders.filter(o => !verified(o) && orderDay(o) > today()).map(o => ({ on: orderDay(o), line: ofOrder(o) }))].sort(byDay).map(x => ({ ...x.line, tone: 'plain' as Tone }));
  const late = (today_?.filter(l => l.tone === 'late').length ?? 0) + dueTasks.filter(x => x.dueAt < now).length, team = d ? [...d.again.map(x => ofStuck(x, true)), ...d.check.map(x => ofDone(x, 'check')), ...d.teamRepairs.filter(r => r.can.check).map(r => ofRepair(r)), ...d.teamOrders.filter(o => o.can.verify).map(o => ofOrder(o)), ...d.teamOrders.filter(o => !o.can.verify).map(o => ofOrder(o, false)), ...d.teamRepairs.filter(r => !r.can.check).map(r => ofRepair(r, false)), ...d.late.map(ofOther)] : [];
  const n = (today_?.length ?? 0) + dueTasks.length, waiting = d ? [...d.waiting.map(x => x.status === 'not_done' ? ofStuck(x, false) : ofDone(x, 'waiting')), ...d.repairs.filter(checked).map(r => ({ ...ofRepair(r), tone: r.late ? 'late' as const : 'check' as const, state: r.late ? repairStatus(r)[1] : t('submitted') })), ...d.orders.filter(verified).map(o => ({ ...ofOrder(o), tone: o.late ? 'late' as const : 'check' as const, state: o.late ? orderStatus(o)[1] : t('submitted') }))] : [];
  const lateOf = (k: string) => other.find(g => g.key === k)!.list.filter(l => l.tone === 'late').length, count = (k: string) => other.find(g => g.key === k)!.list.length, show = (id: string) => () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const note = (late: number, word: Key, more?: string | false) => late ? { note: t(word, { n: late }), late: true } : { note: more || undefined }, collect = (n: number) => n > 0 && t('nDeliverToday', { n }), lateTasks = dueTasks.filter(x => x.dueAt < now).length;
  const tiles: Tile[] = !d ? [] : [d.hasTasks && { key: 'tasks', icon: 'tasks' as const, label: t('tasksToday'), n: dueTasks.length, ...note(lateTasks, 'overdueN', d.day.tasks > 0 && t('finishedN', { n: d.day.tasks })), go: show('work-tasks') },
    d.hasCustomers && { key: 'calls', icon: 'phone' as const, label: t('callsToMake'), n: count('calls'), ...note(lateOf('calls'), 'missedN'), go: show(count('calls') ? 'work-calls' : 'work-other') }, d.hasCustomers && { key: 'visits', icon: 'inquiries' as const, label: t('openInquiries'), n: count('visits'), note: count('visits') ? t('toFinish') : undefined, go: show(count('visits') ? 'work-visits' : 'work-other') },
    d.hasRepairs && { key: 'repairs', icon: 'repairs' as const, label: t('repairs'), n: count('repairs'), ...note(lateOf('repairs'), 'nLate', collect(nowRepairs.filter(r => r.promisedOn === today()).length)), go: show(count('repairs') ? 'work-repairs' : 'work-other') }, d.hasOrders && { key: 'orders', icon: 'orders' as const, label: t('orders'), n: count('orders'), ...note(lateOf('orders'), 'nLate', collect(nowOrders.filter(o => o.deliverOn === today()).length)), go: show(count('orders') ? 'work-orders' : 'work-other') }].filter(x => !!x);
  return <div className="mywork"><div className="lead-row"><div>{mine && <h2>{greeting(me.user.name)}</h2>}{!mine && <h2>{!d ? longDay(today()) : !mine ? t(!n ? 'teamNone' : n === 1 ? 'teamOne' : 'teamMany', { n }) : null}</h2>}{d && <p>{longDay(today())}{mine && <>. {!n ? t('allDone') : t(n === 1 ? 'oneNow' : 'manyNow', { n })}</>}{late > 0 && <>. <b className="lateword">{t('lateN', { n: late })}</b></>}</p>}</div>
      <div className="actions">{d?.hasTasks && me.rights.tasks.includes('add') && <WorkBtn me={me} place={place} module="tasks" icon="plus" onClick={() => setAssign(true)}>{t('assignTask')}</WorkBtn>}{d?.hasCustomers && me.rights.customers.includes('add') && <NewInquiry me={me} place={place} onSaved={reload} />}</div></div>
    {!d || !today_ || !next ? <Waiting error={error} retry={reload} /> : <><DayStrip tiles={tiles} /><div className="workgrid"><div>
      {problem && <p className="error" role="alert">{t(problem as Key)}</p>}
      {d.hasTasks && <Box title={t(mine ? 'myTasks' : 'teamTasks')} count={d.tasks.length} className="tasks-box" id="work-tasks">{tasks.length ? tasks.map(({ p, list }) => <section key={p} className={'taskgroup ' + p}><h3>{t(p)}<span>{list.length}</span></h3><Lines list={list} busy={starting} few={5} /></section>)
        : <p className="calm"><i className="tile"><Icon name="check" /></i><span><b>{t('noTasksNow')}</b><small>{t(mine ? 'noTasksNowHelp' : 'teamNothingHelp')}</small></span></p>}</Box>}
      {otherWork && <Box title={t(d.hasTasks ? 'otherWork' : mine ? 'doNow' : 'teamNow')} count={today_.length} className="now-box" id="work-other">{today_.length ? other.filter(g => g.list.length).map(g => <section key={g.key} id={'work-' + g.key} className="taskgroup"><h3>{t(g.word)}<span>{g.list.length}</span></h3><Lines list={g.list} few={5} /></section>) : <p className="calm"><i className="tile"><Icon name="check" /></i><span><b>{t(mine ? 'nothingNow' : 'teamNothing')}</b><small>{t(mine ? 'nothingOtherHelp' : 'teamNothingHelp')}</small></span></p>}</Box>}
      {team.length > 0 && <Box title={t('teamNeeds')} count={team.length}><Lines list={team} few={5} /></Box>}</div><div>
      <Box title={t('comingNext')} count={next.length}>{next.length ? <Lines list={next.map(l => ({ ...l, act: undefined }))} few={5} /> : <p className="quiet">{t('nothingNext')}</p>}</Box>
      {(d.hasTasks || d.hasRepairs || d.hasOrders) && <Box title={t('waitingFor')} count={waiting.length}>{waiting.length ? <Lines list={waiting} few={5} /> : <p className="quiet">{t('nothingWaiting')}</p>}</Box>}
      {(d.hasCustomers || d.hasTasks) && <section className="card flush workbox day-box"><header><h2>{t(mine ? 'myDay' : 'teamDay')}</h2></header><dl>{d.hasCustomers && <><div><dt>{t('inquiries')}</dt><dd>{d.day.customers}</dd></div><div><dt>{t('bought')}</dt><dd>{d.day.bought}</dd></div><div><dt>{t('followUpShort')}</dt><dd>{d.day.followUpSales}</dd></div></>}{d.hasTasks && <div><dt>{t('tasksFinished')}</dt><dd>{d.day.tasks}</dd></div>}</dl></section>}
    </div></div></>}
    {task && <TaskDrawer key={task} id={task} me={me} place={place} onClose={() => setTask(undefined)} onChanged={reload} />}
    {repair && <RepairDrawer key={repair} id={repair} me={me} place={place} onClose={() => setRepair(undefined)} onChanged={reload} />}
    {order && <OrderDrawer key={order} id={order} me={me} place={place} onClose={() => setOrder(undefined)} onChanged={reload} />}
    {giving && <TaskDrawer key={giving} id={giving} give me={me} place={place} onClose={() => setGiving(undefined)} onChanged={reload} />}
    {visit && <VisitDrawer key={visit} id={visit} me={me} place={place} onClose={() => setVisit(undefined)} onChanged={reload} />}
    {call && <CallDrawer key={call.id} call={call} onClose={() => setCall(undefined)} onChanged={reload} />}
    {assign && <TaskForm me={me} place={place} onClose={() => setAssign(false)} onDone={reload} />}</div>;
}
