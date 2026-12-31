import { useEffect, useState } from 'react';
import type { Call, Item, Reason } from '../api.ts';
import { day, smallWhen, time, today } from '../time.ts';
import { Avatar, Icon, Waiting, useLoad } from '../ui.tsx';
import { Status, where, type Tone } from '../work.tsx';
import { num, t, type Key } from '../words.ts';
import { Reasons, type Count } from './Dashboard.tsx';
import type { Place } from './Entry.tsx';
import { LeaveBox, type usePage } from './Leaves.tsx';
import { CallDrawer, itemWords } from './Inquiries.tsx';
import { Box, Lines, type Line } from './MyWork.tsx';
import { itemName } from './Repairs.tsx';

/* The Owner's page for today, made like the employee's page: what needs the Owner first, then deliveries and the team, with sales and calls beside it. */
export interface Need { kind: 'task' | 'repair' | 'order'; id: string; title: string; who: string; state: 'late' | 'check' | 'not_done'; at: string; reason?: string | null }
export interface Load { id: string; name: string; /** The Owner is not an employee, but their work is counted too. */ owner: boolean; tasks: number; finished: number; calls: number; repairs: number; orders: number; late: number }
export interface Collect { kind: 'repair' | 'order'; id: string; number: string; item: Item; itemNote: string | null; name: string; who: string; on: string; stage: string }
type Open = (kind: Need['kind'], id: string) => void;

const Calm = ({ title, help }: { title: Key; help: Key }) => <p className="calm"><i className="tile"><Icon name="check" /></i><span><b>{t(title)}</b><small>{t(help)}</small></span></p>;
/** Lists under small coloured headings. An empty one is left out. */
const Groups = ({ list }: { list: { key: string; word: string; className?: string; lines: Line[] }[] }) => <>{list.filter(g => g.lines.length).map(g => <section key={g.key} className={'taskgroup ' + (g.className ?? '')}><h3>{g.word}<span>{g.lines.length}</span></h3><Lines list={g.lines} few={5} /></section>)}</>;
const n = (x: number, one: Key, many: Key) => x > 0 && t(x === 1 ? one : many, { n: x });
const Sales = ({ title, count: c, reports, foot }: { title: Key; count: Count; reports: boolean; foot: (string | false)[] }) => <section className="card flush workbox day-box"><header><h2>{t(title)}</h2>{reports && <a className="seemore" href="#reports">{t('seeReports')}</a>}</header>
  <dl><div><dt>{t('inquiries')}</dt><dd>{c.all}</dd></div><div><dt>{t('bought')}</dt><dd>{c.bought}</dd></div><div><dt>{t('not')}</dt><dd>{c.not}</dd></div><div><dt>{t('open')}</dt><dd>{c.open}</dd></div></dl>
  <p className="foot">{foot.filter(Boolean).join(' ')}</p></section>;
const ICON = { task: 'tasks', repair: 'repairs', order: 'orders' } as const, stageOf = (kind: Need['kind'], stage: string) => t(`${kind === 'order' ? 'ostage' : 'stage'}.${stage}` as Key);

export function OwnerDay({ leaves, place, attention, people, collect, count: c, before, followUpSales, has, reports, version, open, onChanged }: {
  leaves: ReturnType<typeof usePage>;
  place: Place; attention: Need[]; people: Load[]; collect: Collect[]; count: Count; before: Count; followUpSales: number; has: { customers: boolean; tasks: boolean; repairs: boolean; orders: boolean }; reports: boolean; version: number; open: Open; onChanged: () => Promise<unknown>;
}) {
  const needLine = (i: Need): Line => { const check = i.state === 'check', at = () => smallWhen(i.at), go = () => open(i.kind, i.id); return { key: i.id, rank: 0, at: i.at, icon: ICON[i.kind], tone: check ? 'check' : 'late', title: i.kind === 'task' ? i.title : `${t(i.kind)} ${i.title}`, open: go, act: { word: check ? 'checkIt' : 'view', go },
    state: t(check ? 'submitted' : i.state === 'not_done' ? 'not_done' : i.kind === 'task' ? 'overdue' : 'late'),
    info: i.kind !== 'task' ? t('lateRepair', { name: i.who, stage: stageOf(i.kind, i.reason!) }) : i.state === 'late' ? t('dueWas', { name: i.who, time: at() }) : check ? t('finishedAt', { name: i.who, time: at() }) : t('saidNot', { name: i.who, reason: i.reason ?? '' }) }; };
  const collectLine = (i: Collect): Line => { const ready = i.stage === 'deliver', go = () => open(i.kind, i.id), tone: Tone = ready ? 'good' : i.on === today() ? 'due' : 'plain'; return { key: i.id, rank: 0, at: i.on, icon: ICON[i.kind], tone, title: t('repairLine', { number: i.number, item: itemName(i) }), info: `${i.name}, ${t('withWho', { name: i.who })}`, state: ready ? t('readyWord') : stageOf(i.kind, i.stage), open: go, act: { word: 'view', go } }; };
  const needs = (state: Need['state']) => attention.filter(i => i.state === state).map(needLine);
  const team = [...people].sort((a, b) => Number(a.owner) - Number(b.owner) || b.late - a.late || a.name.localeCompare(b.name)), works = (p: Load) => [n(p.tasks, 'aTask', 'nTasks'), n(p.calls, 'aCall', 'nCalls'), n(p.repairs, 'aRepair', 'nRepairs'), n(p.orders, 'anOrder', 'nOrders')].filter(Boolean).join(', ');
  return <div className="workgrid"><div>
      <LeaveBox page={leaves} />
      {(has.tasks || has.repairs || has.orders) && <Box title={t('attention')} count={attention.length} className="now-box">{!attention.length ? <Calm title="noLateWork" help="allGoodHelp" /> : <Groups list={[{ key: 'late', word: t('late'), className: 'urgent', lines: needs('late') }, { key: 'not_done', word: t('couldNotDo'), className: 'high', lines: needs('not_done') }, { key: 'check', word: t('waitsForYou'), className: 'checks', lines: needs('check') }]} />}</Box>}
      {(has.repairs || has.orders) && <Box title={t('toDeliver')} count={collect.length}>{!collect.length ? <Calm title="nothingToCollect" help="nothingToCollectHelp" /> : <Groups list={[{ key: 'today', word: t('today'), className: 'high', lines: collect.filter(i => i.on === today()).map(collectLine) }, { key: 'next', word: t('tomorrow'), lines: collect.filter(i => i.on !== today()).map(collectLine) }]} />}</Box>}
    </div><div>
      {has.customers && <Sales title="salesToday" count={c} reports={reports} foot={[followUpSales > 0 && t('followUpSales', { n: followUpSales }) + '.', before.all ? t('yesterdayWas', { all: num(before.all, 'oneInquiry', 'manyInquiries'), n: before.bought }) : t('yesterdayNone')]} />}
      <Box title={t('teamToday')} count={people.filter(p => !p.owner).length}>{!team.length ? <p className="quiet">{t('noTeam')}</p> : <ul className="people">{team.map(p => <li key={p.id}><Avatar name={p.name} /><span className="what"><b>{p.name}{p.owner && ` (${t('Owner')})`}</b><small>{works(p) || t('noOpenWork')}{p.finished > 0 && `. ${t('finishedN', { n: p.finished })}`}</small></span><Status tone={p.late ? 'late' : works(p) ? 'good' : 'plain'}>{p.late ? t('nLate', { n: p.late }) : t(works(p) ? 'onTime' : 'freeWord')}</Status></li>)}</ul>}</Box>
      {has.customers && <Calls key={place.company + place.branch} place={place} version={version} onChanged={onChanged} />}
    </div></div>;
}

interface Given { kind: 'repair' | 'order'; id: string; number: string; item: Item; itemNote: string | null; name: string; who: string; at: string }
/** What was finished on an earlier day. */
export interface Done { calls: number; tasks: { id: string; title: string; who: string; at: string }[]; repairs: Given[]; orders: Given[]; people: { id: string; name: string; owner: boolean; inquiries: number; bought: number; tasks: number; calls: number; repairs: number; orders: number }[] }
/** An earlier day, in the same layout as today: what was finished, with sales and the team beside it. */
export function PastDay({ done: d, count: c, before, followUpSales, reasons, has, reports, open }: { done: Done; count: Count; before: Count; followUpSales: number; reasons: { reason: Reason; n: number }[]; has: { customers: boolean; tasks: boolean; repairs: boolean; orders: boolean }; reports: boolean; open: Open }) {
  const line = (kind: Need['kind'], id: string, title: string, info: string, at: string): Line => { const go = () => open(kind, id); return { key: id, rank: 0, at, icon: ICON[kind], tone: 'good', title, info, state: time(at), open: go, act: { word: 'view', go } }; };
  const gave = (i: Given) => line(i.kind, i.id, t('repairLine', { number: i.number, item: itemName(i) }), `${i.name}, ${t('withWho', { name: i.who })}`, i.at);
  const did = (p: Done['people'][number]) => [p.inquiries > 0 && n(p.inquiries, 'oneInquiry', 'manyInquiries') + (p.bought ? ` (${t('nBought', { n: p.bought })})` : ''), n(p.tasks, 'aTask', 'nTasks'), n(p.calls, 'aCall', 'nCalls'), n(p.repairs, 'aRepair', 'nRepairs'), n(p.orders, 'anOrder', 'nOrders')].filter(Boolean).join(', ');
  return <div className="workgrid"><div>
      {(has.tasks || has.repairs || has.orders) && <Box title={t('workFinished')} count={d.tasks.length + d.repairs.length + d.orders.length}>{!(d.tasks.length + d.repairs.length + d.orders.length) ? <p className="quiet">{t('noWorkThatDay')}</p>
        : <Groups list={[{ key: 'tasks', word: t('tasks'), lines: d.tasks.map(x => line('task', x.id, x.title, t('finishedBy', { name: x.who }), x.at)) }, { key: 'repairs', word: t('repairsGiven'), lines: d.repairs.map(gave) }, { key: 'orders', word: t('ordersGiven'), lines: d.orders.map(gave) }]} />}</Box>}
      <Box title={t('myTeam')} count={d.people.filter(p => !p.owner).length}>{!d.people.length ? <p className="quiet">{t('noTeam')}</p> : <ul className="people">{d.people.map(p => <li key={p.id}><Avatar name={p.name} /><span className="what"><b>{p.name}{p.owner && ` (${t('Owner')})`}</b><small>{did(p) || t('nothingRecorded')}</small></span></li>)}</ul>}</Box>
    </div><div>
      {has.customers && <Sales title="salesThatDay" count={c} reports={reports} foot={[followUpSales > 0 && t('followUpSales', { n: followUpSales }) + '.', before.all ? t('dayBeforeWas', { all: num(before.all, 'oneInquiry', 'manyInquiries'), n: before.bought }) : t('dayBeforeNone')]} />}
      {has.customers && reasons.length > 0 && <Box title={t('whyNotBuy')} count={c.not} className="whybox"><Reasons list={reasons} /></Box>}
    </div></div>;
}

/** The calls of today and the missed ones, the same calls as in the numbers above. */
function Calls({ place, version, onChanged }: { place: Place; version: number; onChanged: () => Promise<unknown> }) {
  const { data, error, reload } = useLoad<Call[]>(`/calls?${where(place)}`), [call, setCall] = useState<Call>(); useEffect(() => { if (version) void reload(); }, [version, reload]);
  const list = data?.filter(c => c.on <= today()).map((c): Line => ({ key: c.id, rank: 0, at: c.on, icon: 'phone', tone: c.on < today() ? 'late' : 'due', title: c.name ?? c.mobile ?? t('customer'), info: [t('byWho', { name: c.who.name }), itemWords(c)].filter(Boolean).join(', '), state: c.on < today() ? day(c.on) : t('today'), open: () => setCall(c) }));
  return <><Box title={t('callsToMake')} count={list?.length}>{!list ? <Waiting error={error} retry={reload} /> : list.length ? <Lines list={list} few={5} /> : <p className="quiet">{t('noCallsToday')}</p>}</Box>{call && <CallDrawer key={call.id} call={call} onClose={() => setCall(undefined)} onChanged={onChanged} />}</>;
}
