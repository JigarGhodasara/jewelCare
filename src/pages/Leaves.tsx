import { useState } from 'react';
import { api, type Me, type Person } from '../api.ts';
import { DateField } from '../calendar.tsx';
import { addDays, day, fullDay, today, when } from '../time.ts';
import { Avatar, Btn, Confirm, ErrorNote, Icon, Pick, Waiting, onSubmit, useLoad, useSave, useToast } from '../ui.tsx';
import { Area, Buttons, DayPick, Drawer, Status, post, showProblem, useLive, viewOnly, type Tone } from '../work.tsx';
import { t, type Key } from '../words.ts';
import type { Place } from './Entry.tsx';
import { Box, Lines, type Line } from './MyWork.tsx';
import '../product.css';
import './leaves.css';

/* Leave and attendance of the whole company. An employee asks and sees the answer. The Owner accepts or rejects, and marks who was not present. */
type State = 'waiting' | 'accepted' | 'rejected' | 'cancelled';
interface Leave { id: string; who: Person; branch: string; from: string; to: string; half: boolean; days: number; reason: string; state: State; answer: string | null; askedAt: string; answeredAt: string | null; others: string[]; can: { answer: boolean; cancel: boolean } }
interface Month { present: number; absent: number; leave: number; off: number }
interface Page { rules: { off: number | null }; team: boolean; decide: boolean; mine: { month: Month; leaves: Leave[] } | null; leaves: Leave[]; away: { id: string; name: string; branch: string; half: boolean }[] }
const TONE: Record<State, Tone> = { waiting: 'due', accepted: 'good', rejected: 'late', cancelled: 'plain' };
const daysWord = (l: { days: number; half: boolean }) => l.half ? t('halfADay') : l.days === 1 ? t('oneDay') : t('nDays', { n: l.days });
const dates = (l: Leave) => l.from === l.to ? day(l.from) : `${day(l.from)} ${t('to')} ${day(l.to).replace(/^To|^Ye/, w => w.toLowerCase())}`;
export const usePage = (place: Place) => useLoad<Page>(`/leaves?company=${place.company}`);

/* ---------- The page ---------- */
type Tab = 'mine' | 'requests' | 'attendance';
/** The tab and the day are part of the address, so a refresh shows the same again. */
export function Leaves({ me, place, sub }: { me: Me; place: Place; sub?: string }) {
  const { data: d, error, reload } = usePage(place), [open, setOpen] = useState<string>(), [asking, setAsking] = useState(false), [ruling, setRuling] = useState(false), off = viewOnly(me, place); useLive(reload);
  if (!d) return <Waiting error={error} retry={reload} />;
  const tabs: Tab[] = [...(d.mine ? ['mine' as const] : []), ...(d.team ? ['requests' as const, 'attendance' as const] : [])], now = tabs.find(x => x === sub) ?? tabs[0]!, waiting = d.leaves.filter(l => l.state === 'waiting').length, list = now === 'mine' ? d.mine!.leaves : d.leaves, shown = [...d.leaves, ...(d.mine?.leaves ?? [])].find(l => l.id === open);
  return <>{tabs.length > 1 && <div className="bar"><nav className="tabs" aria-label={t('leave')}>{tabs.map(x => <a key={x} href={'#leave/' + x} aria-current={x === now ? 'page' : undefined}>{t(x === 'mine' ? 'myLeave' : x === 'requests' ? 'leaveRequests' : 'attendance')}{x === 'requests' && waiting > 0 && ` (${waiting})`}</a>)}</nav></div>}
    {now === 'attendance' ? <Attendance place={place} /> : <>
      <div className="lead-row"><div><h2>{now === 'mine' ? t('myLeave') : t(!waiting ? 'noneWait' : waiting === 1 ? 'oneWaits' : 'manyWait', { n: waiting })}</h2>{now === 'mine' ? <p>{monthLine(d.mine!.month)}</p> : d.away.length > 0 && <p>{t('awayToday')}: {d.away.map(a => a.name + (a.half ? ` (${t('awayHalf')})` : '')).join(', ')}</p>}</div>
        <div className="actions">{now === 'mine' ? <Btn kind="main" icon="plus" disabled={off} title={off ? t('ended') : undefined} onClick={() => setAsking(true)}>{t('askLeave')}</Btn> : d.decide && <Btn icon="settings" disabled={off} title={off ? t('ended') : undefined} onClick={() => setRuling(true)}>{t('weeklyOff')}</Btn>}</div></div>
      <section className="card flush prodlist leavelist">{!list.length ? <div className="none-yet"><i className="tile"><Icon name="leave" /></i><h3>{t(now === 'mine' ? 'noMyLeaves' : 'noLeaves')}</h3><p>{t(now === 'mine' ? 'noMyLeavesHelp' : d.decide ? 'noLeavesHelp' : 'noLeavesHelpTeam')}</p></div>
        : <table className="list"><thead><tr>{now !== 'mine' && <th scope="col">{t('employee')}</th>}<th scope="col">{t('datesWord')}</th><th scope="col">{t('reasonWord')}</th><th scope="col">{t('status')}</th></tr></thead><tbody>
          {list.map(l => { const see = (word: string) => <button type="button" className="open-row" onClick={() => setOpen(l.id)}>{word}</button>; return <tr key={l.id}>{now !== 'mine' && <th scope="row" className="c-who">{see(l.who.name)}<small className="extra-line">{l.branch}</small></th>}<td className="c-when">{now === 'mine' ? see(dates(l)) : dates(l)}<small className="extra-line">{daysWord(l)}</small></td><td className="c-why">{l.reason}</td><td className="c-state"><Status tone={TONE[l.state]}>{t(`leave.${l.state}`)}</Status></td></tr>; })}</tbody></table>}</section></>}
    {shown && <LeaveDialog key={shown.id} l={shown} own={shown.who.id === me.user.id} onClose={() => setOpen(undefined)} onChanged={reload} />}
    {asking && <AskDialog place={place} onClose={() => setAsking(false)} onSaved={reload} />}
    {ruling && <RulesDialog company={place.company} name={me.companies.find(c => c.id === place.company)!.name} rules={d.rules} onClose={() => setRuling(false)} onSaved={reload} />}</>;
}
const monthLine = (m: Month) => `${t('thisMonth')}: ${[`${t('att.present')} ${m.present}`, `${t('att.leave')} ${m.leave}`, `${t('att.absent')} ${m.absent}`].join(', ')}`;

/* ---------- One request ---------- */
function LeaveDialog({ l, own, onClose, onChanged }: { l: Leave; own: boolean; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const say = useToast(), { busy, error, save } = useSave(), [mode, setMode] = useState<'' | 'reject' | 'cancel'>(''), [reason, setReason] = useState(''), [tried, setTried] = useState(false);
  const send = (step: 'accept' | 'reject' | 'cancel', word: Key) => void save(async () => { try { await post(`/leaves/${l.id}/${step}`, step === 'reject' ? { reason } : {}); } finally { setMode(m => m === 'cancel' ? '' : m); await onChanged(); } say(word); onClose(); });
  const reject = () => { setTried(true); if (!reason.trim()) return void showProblem(); send('reject', 'leaveRejected'); };
  const facts: [Key, string | null][] = [['datesWord', l.from === l.to ? fullDay(l.from) : `${fullDay(l.from)} ${t('to')} ${fullDay(l.to)}`], ['daysWord', daysWord(l)], ['reasonWord', l.reason], ['askedOn', when(l.askedAt)], ['alsoAway', l.others.join(', ') || null]];
  return <Drawer title={own ? t('myLeave') : l.who.name} sub={<><Status tone={TONE[l.state]}>{t(`leave.${l.state}`)}</Status>{!own && l.branch}</>} dirty={!!reason && !busy} onClose={onClose}>
    <form noValidate onSubmit={onSubmit(() => mode === 'reject' ? reject() : l.can.answer && send('accept', 'leaveAccepted'))}>
      <dl className="facts leavefacts">{facts.map(([k, v]) => v && <div key={k} className={k === 'alsoAway' ? 'also' : undefined}><dt>{t(k)}</dt><dd>{v}</dd></div>)}</dl>
      {l.answer && <p className={l.state === 'rejected' ? 'note bad' : 'note'}><b>{t('answerWord')}</b><span className="words">{l.answer}</span></p>}
      {mode === 'reject' && <Area label={t('rejectWhy')} rows={2} maxLength={300} autoFocus value={reason} onChange={e => setReason(e.target.value)} error={tried && !reason.trim() ? t('need_note') : undefined} />}
      {(l.can.answer || l.can.cancel) && <footer>{l.can.cancel && <Btn type="button" kind="danger" className="left" disabled={busy} onClick={() => setMode('cancel')}>{t(own ? 'cancelRequest' : 'cancelLeave')}</Btn>}<ErrorNote code={error} />
        {l.can.answer && (mode === 'reject' ? <><Btn type="button" disabled={busy} onClick={() => { setMode(''); setReason(''); }}>{t('goBack')}</Btn><Btn kind="danger" busy={busy}>{t('rejectLeave')}</Btn></> : <><Btn type="button" disabled={busy} onClick={() => setMode('reject')}>{t('rejectLeave')}</Btn><Btn kind="main" busy={busy}>{t('acceptLeave')}</Btn></>)}</footer>}</form>
    {mode === 'cancel' && <Confirm icon="leave" title={t('cancelLeaveAsk')} text={t(l.state === 'waiting' ? 'cancelRequestHelp' : 'cancelLeaveHelp')} yes={t(l.state === 'waiting' ? 'cancelRequest' : 'cancelLeave')} no={t('goBack')} busy={busy} onYes={() => send('cancel', 'leaveCancelled')} onClose={() => setMode('')} />}</Drawer>;
}
/** An employee asks for one day, half a day or several days. */
function AskDialog({ place, onClose, onSaved }: { place: Place; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const say = useToast(), { busy, error, setError, save } = useSave(), [f, setF] = useState({ from: '', to: '', half: false, reason: '' }), [tried, setTried] = useState(false), set = (change: Partial<typeof f>) => { setF(old => ({ ...old, ...change })); setError(undefined); };
  const single = !!f.from && f.from === f.to, problems = { from: !f.from, to: !f.to, reason: !f.reason.trim() };
  const send = () => { setTried(true); if (Object.values(problems).some(Boolean)) return void showProblem(); void save(async () => { await post('/leaves', { company: place.company, ...f, half: single && f.half }); await onSaved(); say('leaveSent'); onClose(); }); };
  return <Drawer title={t('askLeave')} dirty={!!(f.from || f.reason) && !busy} onClose={onClose}><form noValidate onSubmit={onSubmit(send)}>
    <div className="two"><DateField label={t('fromDay')} min={addDays(today(), -7)} value={f.from} onChange={from => set({ from, to: !f.to || f.to < from || f.to === f.from ? from : f.to })} error={tried && problems.from ? t('chooseDate') : undefined} /><DateField label={t('toDay')} min={f.from || addDays(today(), -7)} value={f.to} onChange={to => set({ to })} error={tried && problems.to ? t('chooseDate') : undefined} /></div>
    {single && <Buttons<'full' | 'half'> look="twoways" label={t('dayLength')} options={[{ value: 'full', label: t('fullDayWord') }, { value: 'half', label: t('halfDay') }]} value={[f.half ? 'half' : 'full']} onChange={([v]) => set({ half: v === 'half' })} />}
    <Area label={t('whyLeave')} rows={2} maxLength={300} value={f.reason} onChange={e => set({ reason: e.target.value })} error={tried && problems.reason ? t('need_note') : undefined} />
    <footer><ErrorNote code={error} /><Btn type="button" disabled={busy} onClick={onClose}>{t('cancel')}</Btn><Btn kind="main" busy={busy}>{t('sendRequest')}</Btn></footer></form></Drawer>;
}
function RulesDialog({ company, name, rules, onClose, onSaved }: { company: string; name: string; rules: Page['rules']; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const say = useToast(), { busy, error, save } = useSave(), [off, setOff] = useState(String(rules.off ?? '')), changed = off !== String(rules.off ?? '');
  return <Drawer title={t('weeklyOff')} sub={t('rulesFor', { name })} dirty={changed && !busy} onClose={onClose}><form noValidate onSubmit={onSubmit(() => { void save(async () => { await api('PUT', '/leave-rules', { company, off: off === '' ? null : Number(off) }); await onSaved(); say('saved'); onClose(); }); })}>
    <div className="field"><b>{t('weeklyOff')}</b><Pick bare label={t('weeklyOff')} value={off} onChange={setOff} options={[{ value: '', label: t('noWeeklyOff') }, ...([0, 1, 2, 3, 4, 5, 6] as const).map(n => ({ value: String(n), label: t(`week.${n}`) }))]} /></div>
    <footer><ErrorNote code={error} /><Btn type="button" disabled={busy} onClick={onClose}>{t('cancel')}</Btn><Btn kind="main" busy={busy} disabled={!changed}>{t('saveChanges')}</Btn></footer></form></Drawer>;
}

/* ---------- Attendance of one day ---------- */
type Mark = 'present' | 'half' | 'absent' | 'leave'; const MARKS: Mark[] = ['present', 'half', 'absent', 'leave'];
interface Row { id: string; name: string; branch: string; state: Mark | 'half_leave' | 'off'; month: Month; can: boolean; closed?: boolean }
function Attendance({ place }: { place: Place }) {
  const [on, setDay] = useState(() => { const d = location.hash.split('/')[2] ?? ''; return /^20\d\d-\d\d-\d\d$/.test(d) && d <= today() ? d : today(); }), setOn = (d: string) => { setDay(d); history.replaceState(null, '', '#leave/attendance' + (d === today() ? '' : '/' + d)); }, { data, error, reload } = useLoad<{ people: Row[] }>(`/attendance?company=${place.company}&day=${on}`), { error: problem, save } = useSave(), [busy, setBusy] = useState<string>(); useLive(reload);
  const mark = (p: Row, state: Mark) => { setBusy(p.id); void save(async () => { await api('PUT', '/attendance', { company: place.company, user: p.id, day: on, state }); await reload(); }).finally(() => setBusy(undefined)); };
  const missed = (m: Month) => [m.absent > 0 && t('monthAbsent', { n: m.absent }), m.leave > 0 && t('monthLeave', { n: m.leave })].filter(Boolean).join(', ');
  return <><div className="lead-row"><div><h2>{fullDay(on)}</h2><p>{t('everyonePresent')}</p></div><div className="actions"><DayPick value={on} onChange={setOn} /></div></div>
    {problem && <p className="error" role="alert">{t(problem as Key)}</p>}
    {!data ? <Waiting error={error} retry={reload} /> : <section className="card flush attlist">{!data.people.length ? <p className="nomatch">{t('nobodyThen')}</p> : <ul>{data.people.map(p => <li key={p.id} aria-busy={busy === p.id}><Avatar name={p.name} /><span className="what"><b>{p.name}</b><small>{p.branch}. {missed(p.month) ? `${t('thisMonth')}: ${missed(p.month)}` : t('monthClean')}{p.closed && ` ${t('salaryClosed')}`}</small></span>
      {(p.state === 'off' || p.state === 'half_leave') && <Status tone="plain">{t(`att.${p.state}`)}</Status>}
      <div className="marks" role="group" aria-label={p.name}>{MARKS.map(m => <button key={m} type="button" className={m} aria-pressed={p.state === m} disabled={!p.can || !!busy} onClick={() => mark(p, m)}>{t(`att.${m}`)}</button>)}</div></li>)}</ul>}</section>}</>;
}

/* ---------- On the dashboards ---------- */
/** How many requests this person must answer. */
export const toAnswer = (d?: Page) => d?.leaves.filter(l => l.can.answer).length ?? 0;
/** The Owner sees who waits for an answer and who is away. It is hidden when there is neither. */
export function LeaveBox({ page: { data: d, reload } }: { page: ReturnType<typeof usePage> }) {
  const [open, setOpen] = useState<string>();
  const waiting = d?.leaves.filter(l => l.state === 'waiting') ?? [], shown = d?.leaves.find(l => l.id === open); if (!d || !waiting.length && !d.away.length && !shown) return null;
  const lines = waiting.map((l): Line => ({ key: l.id, rank: 0, at: l.askedAt, icon: 'leave', tone: 'due', title: l.who.name, info: [dates(l), l.branch, l.reason].join(', '), state: daysWord(l), open: () => setOpen(l.id), act: { word: d.decide ? 'answerBtn' : 'view', go: () => setOpen(l.id) } }));
  return <Box title={t('leaveRequests')} count={waiting.length} className="now-box">{lines.length > 0 && <Lines list={lines} few={5} />}{d.away.length > 0 && <p className="quiet awayline"><b>{t('awayToday')}:</b> {d.away.map(a => a.name + (a.half ? ` (${t('awayHalf')})` : '')).join(', ')}</p>}
    {shown && <LeaveDialog l={shown} own={false} onClose={() => setOpen(undefined)} onChanged={reload} />}</Box>;
}
/** An employee sees this month, the answers of the last week and the leave that comes. */
export function MyLeaveBox({ me, place }: { me: Me; place: Place }) {
  const { data: d, reload } = usePage(place), [open, setOpen] = useState<string>(), [asking, setAsking] = useState(false); useLive(reload); if (!d?.mine) return null;
  const week = new Date(Date.now() - 7 * 86_400_000).toISOString(), list = d.mine.leaves.filter(l => l.state === 'waiting' || l.state !== 'cancelled' && (l.answeredAt! > week || l.state === 'accepted' && l.to >= today())), shown = d.mine.leaves.find(l => l.id === open);
  return <Box title={t('myLeave')} count={list.filter(l => l.state === 'waiting').length}><p className="quiet leftline"><span>{monthLine(d.mine.month)}</span><Btn type="button" disabled={viewOnly(me, place)} onClick={() => setAsking(true)}>{t('askLeave')}</Btn></p>
    {list.length > 0 && <Lines few={3} list={list.map(l => ({ key: l.id, rank: 0, at: l.from, icon: 'leave', tone: TONE[l.state], title: dates(l), info: l.answer ?? daysWord(l), state: t(`leave.${l.state}`), open: () => setOpen(l.id) }))} />}
    {shown && <LeaveDialog l={shown} own onClose={() => setOpen(undefined)} onChanged={reload} />}{asking && <AskDialog place={place} onClose={() => setAsking(false)} onSaved={reload} />}</Box>;
}
