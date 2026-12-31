import { useState } from 'react';
import { ApiError, api, type Me } from '../api.ts';
import { DateField } from '../calendar.tsx';
import { addMonths, fullDay, money, monthName, today } from '../time.ts';
import { Btn, Confirm, ErrorNote, Field, Icon, Tag, Waiting, onSubmit, useLoad, useSave, useToast } from '../ui.tsx';
import { Area, Buttons, Cancel, Drawer, LeaveBtn, Status, post, showProblem, useLive } from '../work.tsx';
import { t, type Key } from '../words.ts';
import type { Place } from './Entry.tsx';
import { SlipPaper, SlipPay, slipDay, type Fact } from '../Slip.tsx';
import '../product.css';
import './payroll.css';

/* The salary of the whole company, one month at a time. The Owner sees who is to be paid and how much, and marks it as paid.
   Days off come from Leave and attendance by themselves. An employee sees only their own slips. */
type Way = 'cash' | 'bank' | 'upi';
interface Pay { salary: number; days: number; counted: number; earned: number; unpaidDays: number; cut: number }
interface PaidSlip extends Pay { id: string; month: string; bonus: number; otherCut: number; advanceCut: number; net: number; note: string | null; paidOn: string; way: Way }
interface Row extends Pay { id: string; name: string; branch: string; active: boolean; unset: boolean; /** The first working day, when it is still to come. */ starts: string | null; live: boolean; absent: number; leave: number; balance: number; slip: PaidSlip | null }
interface Month { month: string; over: boolean; people: Row[] }
interface Advance { id: string; amount: number; on: string; note: string | null }
interface PersonPay { balance: number; salaries: { amount: number; from: string }[]; advances: Advance[]; slips: PaidSlip[] }
const thisMonth = () => today().slice(0, 7), numbers = (s: string) => s.replace(/\D/g, '').slice(0, 8), minus = (n: number) => n ? '− ' + money(n) : money(0);
/** What the list and the form suggest: the whole advance is cut, as far as the salary allows. */
const suggest = (r: Row) => Math.min(r.balance, r.earned - r.cut), toPay = (r: Row) => r.earned - r.cut - suggest(r);
const daysWord = (n: number) => n === 1 ? t('oneDay') : t('nDays', { n });

/* ---------- The Owner's list ---------- */
export function Payroll({ me, place }: { me: Me; place: Place }) {
  const [month, showMonth] = useState(() => { const m = location.hash.split('/')[1] ?? ''; return /^20\d\d-(0[1-9]|1[0-2])$/.test(m) && m <= thisMonth() ? m : thisMonth(); }), setMonth = (m: string) => { showMonth(m); history.replaceState(null, '', '#payroll' + (m === thisMonth() ? '' : '/' + m)); }, query = `company=${place.company}&month=${month}`, { data: d, error, reload } = useLoad<Month>(`/payroll?${query}`), [open, setOpen] = useState<string>(); useLive(reload);
  const company = me.companies.find(c => c.id === place.company)!, rows = d?.people ?? [], set = rows.filter(r => !r.unset && !r.starts), paid = set.filter(r => r.slip), left = set.filter(r => !r.slip).reduce((n, r) => n + toPay(r), 0), given = paid.reduce((n, r) => n + r.slip!.net, 0), shown = rows.find(r => r.id === open), none = <span className="nil">-</span>;
  return <><div className="lead-row"><div><h2>{!d ? monthName(month) : !set.length ? t('noSalarySet') : paid.length === set.length ? t('allPaidUp') : t('toPayTotal', { n: money(left) })}</h2>
      <p>{d && set.length > 0 && `${t('paidCount', { n: paid.length, all: set.length })}${given ? `, ${money(given)}` : ''}. `}{d && !d.over && t('monthRuns')}</p></div>
      <div className="actions">{set.length > 0 && <a className="btn file" href={`/api/v1/tenant/payroll-file?${query}`} download>{t('exportExcel')}</a>}<div className="monthpick" role="group" aria-label={t('monthWord')}><button type="button" aria-label={t('payMonthBefore')} onClick={() => setMonth(addMonths(month, -1))}><Icon name="back" /></button><b aria-live="polite">{monthName(month)}</b><button type="button" className="next" aria-label={t('payMonthAfter')} disabled={month >= thisMonth()} onClick={() => setMonth(addMonths(month, 1))}><Icon name="back" /></button></div></div></div>
    {!d ? <Waiting error={error} retry={reload} /> : <section className="card flush prodlist paylist">{!rows.length ? <div className="none-yet"><i className="tile"><Icon name="payroll" /></i><h3>{t('nobodyMonth')}</h3><p>{t('nobodyMonthHelp')}</p></div>
      : <table className="list"><thead><tr>{(['employeeWord', 'salaryWord', 'cutWord', 'advance', 'toPay', 'status'] as Key[]).map(k => <th key={k} scope="col">{t(k)}</th>)}</tr></thead><tbody>{rows.map(r => { const s = r.slip, p = s ?? r, adv = s ? s.advanceCut : suggest(r), still = r.balance - (s ? 0 : adv); return <tr key={r.id}>
        <th scope="row" className="c-who"><button type="button" className="open-row" onClick={() => setOpen(r.id)}>{r.name}</button><small className="extra-line">{r.branch}{!r.active && <> <Tag kind="off">{t('switchedOff')}</Tag></>}</small></th>
        <td className="c-sal" data-l={t('salaryWord')}>{r.unset ? none : r.starts ? <small className="extra-line">{t('startsOnDay', { day: fullDay(r.starts) })}</small> : <>{money(p.salary)}{p.counted < p.days && <small className="extra-line">{t('daysOf', { n: p.counted, all: p.days })}</small>}</>}</td><td className="c-cut" data-l={t('cutWord')}>{p.cut ? <>{minus(p.cut)}<small className="extra-line">{daysWord(p.unpaidDays)}</small></> : none}</td><td className="c-adv" data-l={t('advance')}>{adv || still ? <>{adv > 0 && minus(adv)}{still > 0 && <small className="extra-line">{t(adv ? 'advanceStillMore' : 'advanceStill', { n: money(still) })}</small>}</> : none}</td>
        <td className="c-net" data-l={t(s ? 'paidAmount' : 'toPay')}>{r.unset || r.starts ? none : <b>{money(s ? s.net : toPay(r))}</b>}</td>
        <td className="c-act">{s ? <Status tone="good">{t('isPaid')}</Status> : <Btn type="button" disabled={!r.live} title={r.live ? undefined : t('ended')} onClick={() => setOpen(r.id)}>{t(r.unset ? 'setSalary' : r.starts ? 'changeSalary' : 'payBtn')}</Btn>}</td></tr>; })}</tbody></table>}</section>}
    {shown && d && <PersonDialog key={shown.id + month} r={shown} month={d.month} over={d.over} company={place.company} shop={company.name} onClose={() => setOpen(undefined)} onChanged={reload} />}</>;
}

/* ---------- One employee ---------- */
function PersonDialog({ r, month, over, company, shop, onClose, onChanged }: { r: Row; month: string; over: boolean; company: string; shop: string; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const { data: p, reload } = useLoad<PersonPay>(`/payroll/person/${r.id}?company=${company}`), [mode, setMode] = useState<'pay' | 'salary' | 'advance'>(r.unset || r.starts ? 'salary' : 'pay'), changed = async () => { await Promise.all([reload(), onChanged()]); }, back = () => setMode('pay');
  if (mode === 'salary') return p ? <SalaryDialog key="salary" r={r} month={month} company={company} salaries={p.salaries} paid={p.slips.length > 0} onClose={r.unset || r.starts ? onClose : back} onSaved={async () => { onClose(); await changed(); }} /> : null;
  if (mode === 'advance') return <AdvanceDialog key="advance" r={r} company={company} list={p?.advances ?? []} onClose={back} onChanged={changed} onSaved={back} />;
  const more = r.live && <div className="payside"><LeaveBtn onClick={() => setMode('advance')}>{t('giveAdvance')}</LeaveBtn><LeaveBtn onClick={() => setMode('salary')}>{t('changeSalary')}</LeaveBtn></div>;
  if (r.slip) return <SlipDialog key="slip" s={r.slip} name={r.name} branch={r.branch} shop={shop} company={company} onClose={onClose} onUndo={r.live ? changed : undefined}>{r.balance > 0 && <p className="note warn">{t('advanceNext', { n: money(r.balance) })}</p>}{more}</SlipDialog>;
  return <PayDialog key={`${r.earned}-${r.cut}-${r.balance}`} r={r} month={month} over={over} company={company} more={more} onClose={onClose} onChanged={changed} />;
}
/** The salary, line by line, down to what is to be paid. */
function PayDialog({ r, month, over, company, more, onClose, onChanged }: { r: Row; month: string; over: boolean; company: string; more: React.ReactNode; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const say = useToast(), { busy, error, setError, save } = useSave(), first = { cut: String(r.unpaidDays), bonus: '', other: '', advance: String(suggest(r) || ''), note: '' }, [f, setF] = useState(first), [way, setWay] = useState<Way>('cash'), [on, setOn] = useState(today), [tried, setTried] = useState(false);
  const set = (change: Partial<typeof f>) => { setF(o => ({ ...o, ...change })); setError(undefined); }, cutDays = Number(f.cut), cut = Math.min(r.earned, Math.round(cutDays * r.salary / r.days)), bonus = Number(f.bonus), other = Number(f.other), advance = Number(f.advance), net = r.earned - cut + bonus - other - advance, problems = { cut: f.cut === '' || cutDays > r.unpaidDays || cutDays * 2 % 1 !== 0, advance: advance > r.balance, note: other > 0 && !f.note.trim(), on: !on };
  const send = () => { setTried(true); if (Object.values(problems).some(Boolean) || net < 0) return void showProblem(); void save(async () => { try { await post('/payroll/pay', { company, user: r.id, month, offDays: r.unpaidDays, cutDays, bonus, otherCut: other, advanceCut: advance, balance: r.balance, note: f.note, paidOn: on, way, net }); } catch (e) { if (e instanceof ApiError && e.status === 409) { say(e.code as Key); await onChanged(); } throw e; } say('markedPaid'); onClose(); await onChanged(); }); };
  const why = [r.absent > 0 && t('monthAbsent', { n: r.absent }), r.leave > 0 && t('monthLeave', { n: r.leave })].filter(Boolean).join(', ');
  return <Drawer title={r.name} sub={t('paySalary', { month: monthName(month) })} dirty={(JSON.stringify(f) !== JSON.stringify(first) || way !== 'cash' || on !== today()) && !busy} onClose={onClose}><form noValidate onSubmit={onSubmit(send)}>
    <dl className="paysum"><div><dt>{t('monthlySalary')}</dt><dd>{money(r.salary)}</dd></div>
      {r.earned !== r.salary && <div><dt>{t('workedDays', { n: r.counted, all: r.days })}</dt><dd>{money(r.earned)}</dd></div>}
      {r.unpaidDays > 0 && <div><dt>{t('cutWord')}<small>{t('cutHow', { days: daysWord(cutDays), rate: money(Math.round(r.salary / r.days)) })}</small></dt><dd>{minus(cut)}</dd></div>}
      {bonus > 0 && <div><dt>{t('bonusWord')}</dt><dd>+ {money(bonus)}</dd></div>}{other > 0 && <div><dt>{t('otherCutWord')}</dt><dd>{minus(other)}</dd></div>}{advance > 0 && <div><dt>{t('advanceCutWord')}</dt><dd>{minus(advance)}</dd></div>}
      <div className="total"><dt>{t('toPay')}</dt><dd aria-live="polite">{net < 0 ? '− ' + money(-net) : money(net)}</dd></div></dl>
    {net < 0 && <p className="error" role="alert">{t('pay_negative')}</p>}{!over && <p className="help">{t('monthRuns')}</p>}
    {r.unpaidDays > 0 && <Field label={t('daysToCut')} help={t('daysToCutHelp', { list: why })} error={problems.cut ? t('cutBad', { n: r.unpaidDays }) : undefined} inputMode="decimal" maxLength={4} autoComplete="off" value={f.cut} onChange={e => { if (/^\d{0,2}(\.\d?)?$/.test(e.target.value)) set({ cut: e.target.value }); }} />}
    {r.balance > 0 && <Field label={t('advanceCutNow')} help={advance < suggest(r) ? t('advanceKept', { n: money(r.balance - advance) }) : t('advanceLeft', { n: money(r.balance) })} error={problems.advance ? t('advance_more') : undefined} inputMode="numeric" autoComplete="off" value={f.advance} onChange={e => set({ advance: numbers(e.target.value) })} />}
    <div className="two"><Field label={t('bonus')} inputMode="numeric" autoComplete="off" value={f.bonus} onChange={e => set({ bonus: numbers(e.target.value) })} /><Field label={t('otherCut')} inputMode="numeric" autoComplete="off" value={f.other} onChange={e => set({ other: numbers(e.target.value) })} /></div>
    {(bonus > 0 || other > 0) && <Field label={t('whyExtra')} help={t('whyExtraHelp')} maxLength={200} autoComplete="off" value={f.note} onChange={e => set({ note: e.target.value })} error={tried && problems.note ? t('payNote') : undefined} />}
    <div className="two"><Buttons<Way> look="threeways" label={t('payWay')} options={(['cash', 'bank', 'upi'] as const).map(value => ({ value, label: t(`pway.${value}`) }))} value={[way]} onChange={([v]) => setWay(v!)} /><DateField label={t('payDate')} min={`${month}-01`} max={today()} value={on} onChange={setOn} error={tried && problems.on ? t('chooseDate') : undefined} /></div>
    <p className="help">{t('onlyRecord')}</p>
    <footer>{more}<ErrorNote code={error} /><Btn kind="main" busy={busy} disabled={!r.live}>{t('markPaid')}</Btn></footer></form></Drawer>;
}
const slipLines = (s: PaidSlip): [Key, string][] => [['monthlySalary', money(s.salary)], ...(s.earned !== s.salary ? [['salaryWord', `${money(s.earned)} (${t('workedDays', { n: s.counted, all: s.days })})`] as [Key, string]] : []), ...(s.cut ? [['cutWord', `${minus(s.cut)} (${daysWord(s.unpaidDays)})`] as [Key, string]] : []),
  ...(s.bonus ? [['bonusWord', '+ ' + money(s.bonus)] as [Key, string]] : []), ...(s.otherCut ? [['otherCutWord', minus(s.otherCut)] as [Key, string]] : []), ...(s.advanceCut ? [['advanceCutWord', minus(s.advanceCut)] as [Key, string]] : []), ...(s.note ? [['whyExtra', s.note] as [Key, string]] : [])];
/** A paid month, to look at and to print. Only the Owner can take the payment back. */
function SlipDialog({ s, name, branch, shop, company, onClose, onUndo, children }: { s: PaidSlip; name: string; branch: string; shop: string; company: string; onClose: () => void; onUndo?: () => Promise<unknown>; children?: React.ReactNode }) {
  const say = useToast(), { busy, error, save } = useSave(), [printing, setPrinting] = useState(false), [asking, setAsking] = useState(false), paidBy = `${fullDay(s.paidOn)}, ${t(`pway.${s.way}`)}`;
  return <Drawer title={name} sub={<><Status tone="good">{t('isPaid')}</Status>{t('paySalary', { month: monthName(s.month) })}</>} onClose={onClose}><form onSubmit={onSubmit(() => setPrinting(true))}>
    <dl className="paysum">{slipLines(s).map(([k, v]) => <div key={k}><dt>{t(k)}</dt><dd>{v}</dd></div>)}<div><dt>{t('payDate')}</dt><dd>{paidBy}</dd></div><div className="total"><dt>{t('paidAmount')}</dt><dd>{money(s.net)}</dd></div></dl>
    {children}
    <footer>{onUndo && <Btn type="button" kind="danger" className="left" disabled={busy} onClick={() => setAsking(true)}>{t('undoPay')}</Btn>}<ErrorNote code={error} /><Btn kind="main">{t('printSlip')}</Btn></footer></form>
    {asking && onUndo && <Confirm icon="payroll" title={t('undoPayAsk')} text={t('undoPayHelp')} yes={t('undoPay')} no={t('goBack')} busy={busy} onClose={() => setAsking(false)} onYes={() => void save(async () => { try { await post(`/payroll/slips/${s.id}/undo`); } finally { setAsking(false); } say('payUndone'); await onUndo(); })} />}
    {printing && <SlipPaper title={t('salarySlip')} number={monthName(s.month)} file={name} shop={shop} company={company} note={t('salarySlipNote')} sign="signEmployee" onDone={() => setPrinting(false)} paid={{ label: t('slipNet'), amount: s.net }}
      info={[{ label: t('employeeWord'), value: name }, { label: t('branch'), value: branch || '-' }, { label: t('payDate'), value: `${slipDay(s.paidOn)}, ${t(`pway.${s.way}`)}` }, { label: t('slipPaidDays'), value: t('slipDaysOf', { n: s.counted - s.unpaidDays, all: s.days }) }]}>
      <SlipPay plus={[[t('monthlySalary') + (s.earned !== s.salary ? ` (${t('workedDays', { n: s.counted, all: s.days })})` : ''), money(s.earned)], ...(s.bonus ? [[t('bonusWord'), money(s.bonus)] as Fact] : [])]}
        less={[...(s.cut ? [[`${t('slipDaysOff')} (${daysWord(s.unpaidDays)})`, money(s.cut)] as Fact] : []), ...(s.advanceCut ? [[t('advance'), money(s.advanceCut)] as Fact] : []), ...(s.otherCut ? [[t('otherCutWord'), money(s.otherCut)] as Fact] : [])]} sums={[money(s.earned + s.bonus), money(s.cut + s.advanceCut + s.otherCut)]} reason={s.note} /></SlipPaper>}</Drawer>;
}
function SalaryDialog({ r, month, company, salaries, paid, onClose, onSaved }: { r: Row; month: string; company: string; salaries: PersonPay['salaries']; /** With a paid month the first working day is settled. */ paid: boolean; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const say = useToast(), { busy, error, setError, save } = useSave(), now = salaries[0]?.amount, first = r.unset ? `${month}-01` : r.slip ? `${addMonths(month, 1)}-01` : r.starts ?? '', [amount, setAmount] = useState(''), [from, setFrom] = useState(first), [tried, setTried] = useState(false);
  // A new day can mean two things, with a different salary for this month, so the Owner says which one it is.
  const [kind, setKind] = useState<'joined' | 'raise' | ''>(r.unset || r.starts ? 'joined' : paid ? 'raise' : ''), joined = kind === 'joined', pay = amount === '' && joined && now ? now : Number(amount), bad = amount === '' && !(joined && now) || joined && !pay;
  const days = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate(), worked = !from || from.slice(0, 7) > month ? 0 : from.slice(0, 7) < month ? days : days - +from.slice(8) + 1;
  return <Drawer title={t(r.unset ? 'setSalary' : 'changeSalary')} sub={`${r.name}${now ? `. ${t('monthlySalary')}: ${money(now)}` : ''}`} dirty={(!!amount || from !== first) && !busy} onClose={onClose}><form noValidate onSubmit={onSubmit(() => { setTried(true); if (bad || !from || !kind) return void showProblem(); void save(async () => { await api('PUT', '/payroll/salary', { company, user: r.id, amount: pay, from, ...(joined && !r.unset && { joined }) }); say('salarySaved'); await onSaved(); }); })}>
    {!r.unset && !r.starts && !paid && <Buttons<'joined' | 'raise'> label={t('whatChange')} options={[{ value: 'joined', label: t('joinedDay') }, { value: 'raise', label: t('raiseDay') }]} value={kind ? [kind] : []} onChange={([v]) => { setKind(v!); setError(undefined); }} error={tried && !kind ? t('chooseOne') : undefined} />}
    <Field label={t('salaryAmount')} data-first="" inputMode="numeric" autoComplete="off" placeholder={joined && now ? String(now) : undefined} value={amount} onChange={e => { setAmount(numbers(e.target.value)); setError(undefined); }} error={tried && bad ? t('enterAmount') : undefined} />
    <DateField label={t(joined ? 'firstWorkDay' : 'salaryFrom')} value={from} onChange={d => { setFrom(d); setError(undefined); }} error={tried && !from ? t('chooseDate') : undefined} />
    {joined && from && pay > 0 && <p className="note" aria-live="polite">{worked ? t('joinedPay', { month: monthName(month), n: worked, all: days, pay: money(Math.round(pay * worked / days)) }) : t('joinedLater', { month: monthName(month) })}</p>}
    {!joined && kind && <p className="help">{t('raiseHelp')} {t('salaryStop')}</p>}
    <footer><ErrorNote code={error} /><Cancel word={r.unset || r.starts ? 'cancel' : 'goBack'} disabled={busy} onClick={onClose} /><Btn kind="main" busy={busy}>{t('save')}</Btn></footer></form></Drawer>;
}
function AdvanceDialog({ r, company, list, onClose, onChanged, onSaved }: { r: Row; company: string; list: Advance[]; onClose: () => void; onChanged: () => Promise<unknown>; onSaved: () => void }) {
  const say = useToast(), { busy, error, setError, save } = useSave(), [amount, setAmount] = useState(''), [on, setOn] = useState(today), [note, setNote] = useState(''), [tried, setTried] = useState(false), [gone, setGone] = useState<Advance>();
  return <Drawer title={t('giveAdvance')} sub={r.balance > 0 ? `${r.name}. ${t('advanceLeft', { n: money(r.balance) })}` : r.name} dirty={!!(amount || note || on !== today()) && !busy} onClose={onClose}><form noValidate onSubmit={onSubmit(() => { setTried(true); if (!Number(amount) || !on) return void showProblem(); void save(async () => { await post('/payroll/advances', { company, user: r.id, amount: Number(amount), on, note }); await onChanged(); say('advanceSaved'); onSaved(); }); })}>
    <div className="two"><Field label={t('advanceAmount')} data-first="" inputMode="numeric" autoComplete="off" value={amount} onChange={e => { setAmount(numbers(e.target.value)); setError(undefined); }} error={tried && !Number(amount) ? t('enterAmount') : undefined} /><DateField label={t('advanceGiven')} max={today()} value={on} onChange={setOn} error={tried && !on ? t('chooseDate') : undefined} /></div>
    <Area label={t('noteOptional')} rows={2} maxLength={200} value={note} onChange={e => setNote(e.target.value)} /><p className="help">{t('advanceCutHelp')}</p>
    {list.length > 0 && <Advances list={list} onRemove={setGone} />}
    <footer><ErrorNote code={error} /><Cancel word="goBack" disabled={busy} onClick={onClose} /><Btn kind="main" busy={busy}>{t('save')}</Btn></footer></form>
    {gone && <Confirm icon="payroll" title={t('removeAdvanceAsk', { n: money(gone.amount) })} text={t('removeAdvanceHelp')} yes={t('removeAdvance')} no={t('goBack')} busy={busy} onClose={() => setGone(undefined)} onYes={() => void save(async () => { try { await post(`/payroll/advances/${gone.id}/remove`); } finally { setGone(undefined); } await onChanged(); say('deleted'); })} />}</Drawer>;
}
const Advances = ({ list, onRemove }: { list: Advance[]; onRemove?: (a: Advance) => void }) => <div className="advances"><h3>{t('advancesWord')}</h3><ul>{list.map(a => <li key={a.id}><span><b>{money(a.amount)}</b><small>{fullDay(a.on)}{a.note && `, ${a.note}`}</small></span>{onRemove && <Btn type="button" kind="quiet" aria-label={`${t('removeAdvance')} ${money(a.amount)}`} onClick={() => onRemove(a)}>{t('removeAdvance')}</Btn>}</li>)}</ul></div>;

/* ---------- What an employee sees ---------- */
export function MySalary({ me, place }: { me: Me; place: Place }) {
  const { data: d, error, reload } = useLoad<{ salary: number; balance: number; advances: Advance[]; slips: PaidSlip[] }>(`/my-pay?company=${place.company}`), [open, setOpen] = useState<string>(); useLive(reload); if (!d) return <Waiting error={error} retry={reload} />;
  const company = me.companies.find(c => c.id === place.company)!, shown = d.slips.find(s => s.id === open), none = <span className="nil">-</span>;
  return <><div className="lead-row"><div><h2>{d.salary ? t('salaryNow', { n: money(d.salary) }) : t('mySalary')}</h2><p>{d.balance > 0 ? t('advanceOwed', { n: money(d.balance) }) : t('noAdvanceOwed')}</p></div></div>
    <section className="card flush prodlist paylist mine">{!d.slips.length ? <div className="none-yet"><i className="tile"><Icon name="mySalary" /></i><h3>{t('noMyPay')}</h3><p>{t('noMyPayHelp')}</p></div>
      : <table className="list"><thead><tr>{(['monthWord', 'salaryWord', 'cutWord', 'advance', 'paidAmount', 'payDate'] as Key[]).map(k => <th key={k} scope="col">{t(k)}</th>)}</tr></thead><tbody>{d.slips.map(s => <tr key={s.id}><th scope="row" className="c-who"><button type="button" className="open-row" onClick={() => setOpen(s.id)}>{monthName(s.month)}</button></th>
        <td className="c-sal" data-l={t('salaryWord')}>{money(s.salary)}</td><td className="c-cut" data-l={t('cutWord')}>{s.cut ? <>{minus(s.cut)}<small className="extra-line">{daysWord(s.unpaidDays)}</small></> : none}</td><td className="c-adv" data-l={t('advance')}>{s.advanceCut ? minus(s.advanceCut) : none}</td><td className="c-net" data-l={t('paidAmount')}><b>{money(s.net)}</b></td><td className="c-act">{fullDay(s.paidOn)}</td></tr>)}</tbody></table>}</section>
    {d.advances.length > 0 && <section className="card"><Advances list={d.advances} /></section>}
    {shown && <SlipDialog s={shown} name={me.user.name} branch={company.branches.filter(b => place.branch === 'all' || b.id === place.branch).map(b => b.name).join(', ')} shop={company.name} company={company.id} onClose={() => setOpen(undefined)} />}</>;
}
