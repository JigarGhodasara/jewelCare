import { useEffect, useState } from 'react';
import type { Me, Reason } from '../api.ts';
import { DateBox } from '../calendar.tsx';
import { addDays, today } from '../time.ts';
import { Icon, Waiting, useLoad } from '../ui.tsx';
import { useLive, where } from '../work.tsx';
import { num, t } from '../words.ts';
import { Panel, Reasons, Team, hourWord, type Count, type Row } from './Dashboard.tsx';
import type { Place } from './Entry.tsx';
import './reports.css';

/* Sales and employees over any period. The server counts every number from saved visits, calls and tasks. */
interface Bar { from: string; to: string; hour: number | null; bought: number; not: number; open: number; finished: number; rate: number | null }
interface Report { from: string; to: string; own: boolean; hasTasks: boolean; count: Count; followUpSales: number; unit: 'hour' | 'day' | 'week' | 'month'; bars: Bar[]; reasons: { reason: Reason; n: number }[]; team: Row[] }
const part = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
/** 1 to 7 Dec, or 29 Nov to 5 Dec. The year is added only when asked for or when it changes. */
function period(from: string, to: string, year = false) {
  const s = { day: 'numeric', month: 'short' } as const, full = { ...s, year: 'numeric' } as const, end = part(to, year ? full : s);
  if (from === to) return end; if (from.slice(0, 4) !== to.slice(0, 4)) return `${part(from, full)} to ${part(to, full)}`;
  return `${from.slice(0, 7) === to.slice(0, 7) ? +from.slice(8) : part(from, s)} to ${end}`;
}
const barWord = (b: Bar, unit: Report['unit']) => b.hour !== null ? hourWord(b.hour) : unit === 'month' ? part(b.from, { month: 'short', year: 'numeric' }) : period(b.from, b.to);

function Bars({ r }: { r: Report }) {
  const [table, setTable] = useState(false), most = Math.max(1, ...r.bars.map(b => b.finished)), n = r.bars.length;
  return <><div className="keys"><span>{(['bought', 'not'] as const).map(k => <small key={k}><i className={k} />{t(k)}</small>)}</span><button type="button" className="link" onClick={() => setTable(!table)}>{t(table ? 'showChart' : 'showTable')}</button></div>
    {table ? <table className="plain"><thead><tr><th>{t(r.unit === 'hour' ? 'hour' : 'period')}</th><th>{t('bought')}</th><th>{t('not')}</th><th>{t('conversion')}</th></tr></thead><tbody>{r.bars.map(b => <tr key={b.from + b.hour}><td>{barWord(b, r.unit)}</td><td>{b.bought}</td><td>{b.not}</td><td>{b.rate === null ? '-' : b.rate + '%'}</td></tr>)}</tbody></table>
      : <div className={`bigbars${n > 7 ? ' many' : ''}`}>{r.bars.map(b => <div className="col" key={b.from + b.hour} tabIndex={0} role="img" aria-label={`${barWord(b, r.unit)}: ${b.bought} ${t('bought')}, ${b.not} ${t('not')}`}>
        <div className="stack"><em>{b.rate === null ? '' : b.rate + '%'}</em>{(['not', 'bought'] as const).map(k => b[k] > 0 && <i key={k} className={k} style={{ height: `${b[k] / most * 86}%` }}>{b[k] / most > .12 && <span>{b[k]}</span>}</i>)}</div><small>{barWord(b, r.unit)}</small>
        <div className="tip" aria-hidden="true"><b>{barWord(b, r.unit)}</b>{(['bought', 'not'] as const).map(k => <span key={k}><i className={k} /><b>{b[k]}</b>{t(k)}</span>)}</div></div>)}</div>}</>;
}

type Mode = 'today' | 'month' | 'dates';
const monthStart = () => today().slice(0, 8) + '01';
/** The chosen period stays when another branch is opened, so branches can be compared. */
let last: { mode: Mode; from: string; to: string } | undefined;
export function Reports({ place }: { me: Me; place: Place }) {
  const now = today(), [mode, setMode] = useState<Mode>(last?.mode ?? 'month'), [dates, setDates] = useState({ from: last?.from ?? monthStart(), to: last?.to ?? now }); useEffect(() => { last = { mode, ...dates }; }, [mode, dates]);
  const { from, to } = mode === 'today' ? { from: now, to: now } : mode === 'month' ? { from: monthStart(), to: now } : dates, query = `${where(place)}&from=${from}&to=${to}`;
  const { data, error, reload } = useLoad<Report>('/report?' + query), [old, setOld] = useState<Report>(); useEffect(() => { if (data) setOld(data); }, [data]); useLive(reload);
  const r = data ?? (error ? undefined : old), c = r?.count, words = mode === 'today' ? t('today').toLowerCase() : mode === 'month' ? t('thisMonth').toLowerCase() : t('inDates');
  // A period is at most one year. Choosing one end moves the other when they no longer fit.
  const start = (d: string) => { if (d) setDates(o => { const end = o.to < d ? d : o.to; return { from: d, to: addDays(d, 365) < end ? addDays(d, 365) : end }; }); };
  const stop = (d: string) => { if (d) setDates(o => { const first = o.from > d ? d : o.from; return { from: addDays(d, -365) > first ? addDays(d, -365) : first, to: d }; }); };
  return <div className="dash report"><div className="lead-row"><div><h2>{!c ? t('reports') : c.rate === null ? t('noFinished', { when: words }) : t('rateBought', { n: c.rate, when: words })}</h2>
      {r && c && <p>{[period(r.from, r.to, true), t(c.all === 1 ? 'oneInquiry' : 'manyInquiries', { n: c.all }), c.open > 0 && t('stillOpenN', { n: c.open }), r.followUpSales > 0 && t('followUpSales', { n: r.followUpSales })].filter(Boolean).join(', ')}</p>}</div>
      <div className="actions"><div className="segment" role="group" aria-label={t('period')}>{(['today', 'month', 'dates'] as const).map(m => <button key={m} type="button" aria-pressed={mode === m} onClick={() => { if (m === 'dates' && mode !== 'dates') setDates({ from, to }); setMode(m); }}>{t(m === 'month' ? 'thisMonth' : m === 'dates' ? 'chooseDates' : 'today')}</button>)}</div>
        {mode === 'dates' && <div className="range"><div className="input"><DateBox label={t('fromDate')} value={dates.from} max={now} onChange={start} /></div><span>{t('to')}</span><div className="input"><DateBox label={t('toDate')} value={dates.to} max={now} onChange={stop} /></div></div>}
        <a className="btn file" href={'/api/v1/tenant/report-file?' + query} download>{t('exportExcel')}</a></div></div>
    {!r || !c ? <Waiting error={error} retry={reload} /> : <div className="board">
      <Panel className="chart" title={`${num(c.finished, 'oneFinished', 'manyFinished')}, ${num(c.bought, 'oneSale', 'manySales')}`}>{c.finished ? <Bars r={r} /> : <p className="calm"><i className="tile"><Icon name="reports" /></i>{t('nothingYet')}</p>}</Panel>
      <Panel className="why" title={c.not ? t(c.not === 1 ? 'whyOne' : 'whyMany', { n: c.not }) : t('whyNotBuy')}>{r.reasons.length ? <Reasons list={r.reasons} /> : <p className="muted">{t('noLost')}</p>}</Panel>
      <Panel className="wide" title={t(r.own ? 'myPerformance' : 'performance')} side={<span className="muted">{period(r.from, r.to, true)}</span>}>{r.team.length ? <Team list={r.team} customers tasks={r.hasTasks} full /> : <p className="muted">{t('noTeam')}</p>}</Panel></div>}</div>;
}
