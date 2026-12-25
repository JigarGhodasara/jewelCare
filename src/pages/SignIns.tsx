import { useState } from 'react';
import { api, type Person, type Role } from '../api.ts';
import { DateBox } from '../calendar.tsx';
import { addDays, today, when } from '../time.ts';
import { Btn, Confirm, Pick, Waiting, useSave, useToast } from '../ui.tsx';
import { More, Status, useLive, usePages, where } from '../work.tsx';
import { t, type Key } from '../words.ts';
import type { Place } from './Entry.tsx';

/* Only for the Owner: who logged in, when and on which device. An open login can be ended here. */
interface Row { id: string; at: string; name: string; role: Role; branch: string | null; wrong: boolean; device: string | null; ip: string; outAt: string | null; how: string | null; open: boolean; mine: boolean }
type Show = '' | 'now' | 'wrong';
const SHOW: Show[] = ['', 'now', 'wrong'], address = (ip: string) => ip === '127.0.0.1' || ip === '::1' ? t('thisComputer') : ip;

export function SignIns({ place }: { place: Place }) {
  const now = today(), say = useToast(), { busy: ending, error: failed, save } = useSave(), [from, setFrom] = useState(addDays(now, -6)), [to, setTo] = useState(now), [who, setWho] = useState(''), [show, setShow] = useState<Show>(''), [out, setOut] = useState<Row>();
  const { data, error, busy, more, reload } = usePages<Row, { counts: { all: number; now: number; wrong: number }; people: Person[] }>(`/sign-ins?${where(place)}&from=${from}&to=${to}${who && '&who=' + who}${show && '&show=' + show}`);
  useLive(async () => { if (data && data.rows.length <= 50) await reload(); });
  const end = () => void save(async () => { try { await api('POST', `/sign-ins/${out!.id}/end`); } finally { setOut(undefined); } say('loggedOut'); await reload(); });
  return <section className="card flush log-page"><div className="logbar"><div className="filters" role="group" aria-label={t('status')}>{SHOW.map(s => <button key={s} type="button" aria-pressed={show === s} className={s === 'wrong' && data?.counts.wrong ? 'alarm' : ''} onClick={() => setShow(s)}>{t(s === 'now' ? 'loggedInNow' : s === 'wrong' ? 'wrongPassword' : 'all')}<b>{data?.counts[s || 'all'] ?? 0}</b></button>)}</div>
      <div className="tools"><Pick label={t('employee')} value={who} onChange={setWho} options={[{ value: '', label: t('any') }, ...(data?.people ?? []).map(p => ({ value: p.id, label: p.name }))]} />
        {show !== 'now' && <div className="range"><div className="input"><DateBox label={t('fromDate')} value={from} max={now} onChange={d => { if (d) { setFrom(d); if (d > to) setTo(d); } }} /></div><span>{t('to')}</span><div className="input"><DateBox label={t('toDate')} value={to} max={now} onChange={d => { if (d) { setTo(d); if (d < from) setFrom(d); } }} /></div></div>}</div></div>
    {failed && <p className="error pad" role="alert">{t(failed as Key)}</p>}
    {!data ? <Waiting error={error} retry={reload} /> : !data.rows.length ? <p className="nomatch">{t(show === 'now' ? 'nobodyIn' : 'noSignIns')}</p> : <><table className="list signins"><thead><tr><th>{t('employee')}</th><th>{t('branch')}</th><th>{t('device')}</th><th>{t('signedIn')}</th><th>{t('signedOut')}</th><th><span className="hidden">{t('logout')}</span></th></tr></thead><tbody>{data.rows.map(r => <tr key={r.id}>
      <th scope="row">{r.name}<small>{t(r.role)}</small></th><td data-l={t('branch')}>{r.branch ?? '-'}</td><td data-l={t('device')}>{r.device ?? '-'}<small>{address(r.ip)}</small></td><td data-l={t(r.wrong ? 'triedAt' : 'signedIn')}>{when(r.at)}</td>
      <td data-l={t('signedOut')}>{r.wrong ? <Status tone="late">{t('wrongPassword')}</Status> : r.open ? <Status tone="good">{t('loggedInNow')}</Status> : <>{when(r.outAt!)}<small>{t(('out.' + r.how) as Key)}</small></>}</td>
      <td className="act">{r.open && (r.mine ? <small>{t('thisDevice')}</small> : <Btn type="button" icon="logout" aria-label={`${t('logout')}: ${r.name}`} onClick={() => setOut(r)}>{t('logout')}</Btn>)}</td></tr>)}</tbody></table>
      <More shown={data.rows.length} total={data.total} busy={busy} onMore={more} /></>}
    {out && <Confirm icon="logout" title={t('endTitle', { name: out.name })} text={t('endText', { device: out.device ?? '-' })} yes={t('logout')} busy={ending} onYes={end} onClose={() => setOut(undefined)} />}
    <p className="help keeps">{t('keepsLogins')}</p></section>;
}
