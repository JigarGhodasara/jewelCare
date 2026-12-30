import { useEffect, useState } from 'react';
import type { Area, Person, Right } from '../api.ts';
import { DateBox } from '../calendar.tsx';
import { addDays, dayOf, fullDay, money, monthName, today, when } from '../time.ts';
import { Icon, Pick, Waiting } from '../ui.tsx';
import { More, usePages, where } from '../work.tsx';
import { areaWord, t, type Key } from '../words.ts';
import type { Place } from './Entry.tsx';
import { grams } from './Repairs.tsx';
import { SignIns } from './SignIns.tsx';
import './log.css';

/* Only for the Owner: who changed what, with the values before and after. */
type Values = Record<string, unknown>;
type LogArea = 'master' | 'customers' | 'tasks' | 'repairs' | 'orders' | 'products' | 'makers' | 'staff' | 'leave' | 'payroll' | 'profile';
interface Line { id: string; at: string; who: string | null; area: LogArea; action: string; what: string | null; branch: string | null; before: Values | null; after: Values | null }
const AREAS: LogArea[] = ['master', 'customers', 'tasks', 'repairs', 'orders', 'products', 'makers', 'staff', 'leave', 'payroll', 'profile'];

/* ---------- Saved values in plain words ---------- */
const LABEL: Record<string, Key> = { salary: 'monthlySalary', month: 'monthWord', net: 'amountWord', paid_on: 'payDate', pay_way: 'payWay', given_on: 'advanceGiven', from_on: 'fromDay', to_on: 'toDay', half_day: 'halfDay', mark_day: 'day', mark: 'attendance', paid_leaves: 'paidLeaves', weekly_off: 'weeklyOff', result: 'result', reason: 'reasonWord', note: 'noteWord', bill: 'billWord', bill_no: 'billWord', amount: 'amountWord', tag: 'tagNumber', helper: 'helpedBy', customer: 'customer', customer_id: 'customer', items: 'shown', products: 'shown', product: 'product', category: 'category', status: 'status', stage: 'stage', to: 'assignedTo', assigned_to: 'assignedTo', user: 'employee', user_id: 'employee', due: 'dueWord', due_at: 'dueWord', on: 'callDate', call_on: 'callDate',
  priority: 'priority', repeats: 'repeatsWord', title: 'titleWord', description: 'detailsWord', photo_needed: 'photoNeededShort', check_needed: 'checkNeededWord', weight: 'weight', weight_given: 'weightGivenWord', weight_back: 'weightBackWord', weight_made: 'weightMadeWord', promised_on: 'promisedDate', deliver_on: 'deliveryDate', karigar_id: 'karigar', supplier_id: 'supplier', karigar_due: 'returnWord', maker_due: 'returnWord', mark_sent: 'hallmarkSent',
  huid: 'huidWord', item: 'item', item_note: 'detailsWord', purity: 'purity', purity_note: 'purity', size: 'size', details: 'design', advance: 'advance', work: 'workNeeded', work_note: 'workNote', photos: 'photosWord', name: 'nameWord', username: 'username', mobile: 'mobile', role: 'role', branches: 'branch', active: 'status', scope: 'seesWord', contact: 'co.contact', phone2: 'co.phone2', email: 'co.email', website: 'co.website', gst: 'co.gst', address: 'co.address', city: 'co.city', state: 'co.state', pin: 'co.pin', order_terms: 'orderTerms', repair_terms: 'repairTerms', birthday: 'birthday', anniversary: 'anniversary' };
const word = (group: string, v: string) => t((group + v) as Key);
/** The words for one saved value, or nothing when it is empty. */
function say(k: string, v: unknown, area: LogArea): string {
  if (v === null || v === undefined || v === '') return '';
  if (k === 'weekly_off') return v === -1 ? t('noWeeklyOff') : t(`week.${v as 0}`); if (k === 'mark') return t(`att.${v as 'present'}`);
  if (Array.isArray(v)) return v.map(x => k === 'items' ? word('item.', x) : k === 'work' ? word('work.', x) : String(x)).join(', ');
  if (typeof v === 'boolean' || k === 'active' || k.endsWith('_needed')) return k === 'active' ? t(v ? 'active' : 'switchedOff') : t(v ? 'yes' : 'noWord');
  if (typeof v === 'number') return k.startsWith('weight') ? grams(v) : ['amount', 'advance', 'salary', 'net'].includes(k) ? money(v) : String(v);
  const s = String(v);
  if (k === 'pay_way') return t(`pway.${s as 'cash'}`); if (/^\d{4}-\d\d$/.test(s) && k === 'month') return monthName(s);
  if (/^\d{4}-\d\d-\d\d$/.test(s)) return fullDay(s); if (/^\d{4}-\d\d-\d\dT/.test(s)) return `${fullDay(dayOf(s))}, ${when(s).split(', ').pop()}`;
  if (k === 'stage') return word(area === 'orders' ? 'ostage.' : 'stage.', s); if (k === 'reason' && area === 'customers') return word('reason.', s);
  if (area !== 'products' && (k === 'item' || k === 'purity')) return word(k + '.', s); if (['result', 'status', 'priority', 'repeats', 'scope', 'role'].includes(k)) return t(s as Key);
  return s;
}
/** Values that repeat another value of the same change, or that only the program needs. */
const hidden = (k: string, v: Values) => !(k in LABEL) || k === 'note' && [v.reason, v.huid, v.bill_no].includes(v.note) || k === 'weight' && ['weight_given', 'weight_back', 'weight_made'].some(w => w in v);
type Pair = [string, string];
function rightsLines(a: Values | null, b: Values | null): [Pair[], Pair[]] {
  const list = (v: Values | null) => (v?.rights ?? {}) as Partial<Record<Area, Right[]>>, of = (r?: Right[]) => r?.length ? r.map(x => t(x)).join(', ') : t('levelNone');
  const areas = (['customers', 'tasks', 'repairs', 'orders', 'products', 'reports'] as Area[]).filter(x => of(list(a)[x]) !== of(list(b)[x])); return [areas.map(x => [t(areaWord(x)), of(list(a)[x])]), areas.map(x => [t(areaWord(x)), of(list(b)[x])])];
}
/** Only what is different, so the Owner does not have to compare. */
function changes({ before: a, after: b, area }: Line): [Pair[], Pair[]] {
  const first: Pair[] = [], last: Pair[] = [];
  for (const k of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) {
    if (hidden(k, b ?? a!)) continue;
    const x = say(k, a?.[k], area), y = say(k, b?.[k], area), label = t(LABEL[k]!);
    if (a && k in a && (x || !b || y) && x !== y && (x || Object.keys(a).length < 4)) first.push([label, x || '-']);
    if (b && k in b && x !== y) last.push([label, y || '-']);
  }
  const [ra, rb] = a?.rights || b?.rights ? rightsLines(a, b) : [[], []]; return [[...first, ...ra], [...last, ...rb]];
}
const did = ({ action, after }: Line) => { const who = after?.karigar_id ?? after?.supplier_id; return t(('did.' + action) as Key, { karigar: String(who ?? t('karigar')), maker: String(who ?? t('maker')) }); };
const Pairs = ({ list }: { list: Pair[] }) => list.length ? <ul>{list.map(([k, v]) => <li key={k + v}><span>{k}:</span> {v}</li>)}</ul> : <span className="nil">-</span>;

/* ---------- The page ---------- */
export function Log({ place, sub }: { place: Place; sub?: string }) {
  const logins = sub === 'signins';
  return <><div className="bar"><nav className="tabs" aria-label={t('log')}><a href="#log" aria-current={logins ? undefined : 'page'}><Icon name="log" />{t('changesTab')}</a><a href="#log/signins" aria-current={logins ? 'page' : undefined}><Icon name="key" />{t('signInLog')}</a></nav></div>{logins ? <SignIns place={place} /> : <Changes place={place} />}</>;
}
function Changes({ place }: { place: Place }) {
  const now = today(), [from, setFrom] = useState(addDays(now, -6)), [to, setTo] = useState(now), [who, setWho] = useState(''), [area, setArea] = useState<LogArea | ''>(''), [typed, setTyped] = useState(''), [find, setFind] = useState('');
  useEffect(() => { const id = setTimeout(() => setFind(typed.trim()), 300); return () => clearTimeout(id); }, [typed]);
  const { data, error, busy, more, reload } = usePages<Line, { people: Person[]; team: boolean }>(`/log?${where(place)}&from=${from}&to=${to}${who && '&who=' + who}${area && '&area=' + area}${find && '&find=' + encodeURIComponent(find)}`), all = place.branch === 'all';
  return <section className="card flush log-page"><div className="tools" role="search"><label className="find"><span className="hidden">{t('searchLog')}</span><Icon name="search" /><input type="search" maxLength={60} value={typed} onChange={e => setTyped(e.target.value)} placeholder={t('searchLog')} /></label>
      <Pick label={t('employee')} value={who} onChange={setWho} options={[{ value: '', label: t('any') }, ...(data?.people ?? []).map(p => ({ value: p.id, label: p.name })), ...(data?.team ? [{ value: 'team', label: 'JewelCare' }] : [])]} />
      <Pick label={t('kind')} value={area} onChange={setArea} options={[{ value: '' as const, label: t('any') }, ...AREAS.map(a => ({ value: a, label: t(a === 'profile' ? 'profiles' : areaWord(a)) }))]} />
      <div className="range"><div className="input"><DateBox label={t('fromDate')} value={from} max={now} onChange={d => { if (d) { setFrom(d); if (d > to) setTo(d); } }} /></div><span>{t('to')}</span><div className="input"><DateBox label={t('toDate')} value={to} max={now} onChange={d => { if (d) { setTo(d); if (d < from) setFrom(d); } }} /></div></div></div>
    {!data ? <Waiting error={error} retry={reload} /> : !data.rows.length ? <p className="nomatch">{t('noChanges')}</p> : <><table className="list log"><thead><tr><th>{t('whenWord')}</th><th>{t('employee')}</th><th>{t('whatChanged')}</th><th>{t('recordWord')}</th><th>{t('beforeWord')}</th><th>{t('afterWord')}</th></tr></thead><tbody>{data.rows.map(l => { const [a, b] = changes(l);
      return <tr key={l.id}><td className="date">{when(l.at)}</td><td data-l={t('employee')}>{l.who ?? t('automatic')}</td><th scope="row">{did(l)}<small>{t(l.area === 'profile' ? 'profiles' : areaWord(l.area))}</small></th><td data-l={t('recordWord')}>{l.action === 'role.rights' ? t(l.what as Key) : l.what ?? (l.area === 'customers' ? t('walkIn') : '-')}{all && l.branch && <small>{l.branch}</small>}</td><td className="pairs" data-l={t('beforeWord')}><Pairs list={a} /></td><td className="pairs" data-l={t('afterWord')}><Pairs list={b} /></td></tr>; })}</tbody></table>
      <More shown={data.rows.length} total={data.total} busy={busy} onMore={more} /></>}</section>;
}
