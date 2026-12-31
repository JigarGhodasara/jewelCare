import { useState } from 'react';
import type { Maker } from './api.ts';
import { Btn, ErrorNote, Field, Icon, LeaveAsk, Pick, useLoad, useSave } from './ui.tsx';
import { post, useTyped } from './work.tsx';
import { t, type Key } from './words.ts';

/* Repairs and Orders use the same list of karigars. It is managed on the Karigars page. */
export const okMobile = (m: string) => /^(\d{10})?$/.test(m);

/** Choose who gets the item. A new karigar can be added without leaving the form. */
export function KarigarPick({ company, value, onChange, error, only = false }: { company: string; value: string; onChange: (m: Maker | undefined) => void; error?: string; /** Only karigars: a repair never goes to a supplier. */ only?: boolean }) {
  const list = useLoad<Maker[]>(`/makers?company=${company}`), [ask, setAsk] = useState(false), active = (list.data ?? []).filter(m => m.active && (!only || m.kind === 'karigar')), now = active.find(m => m.id === value);
  return <div className="field"><b>{t('whichKarigar')}</b>{active.length > 0 && <Pick bare label={t('whichKarigar')} value={now?.id ?? ''} onChange={id => onChange(active.find(m => m.id === id))} options={[...(now ? [] : [{ value: '', label: t('chooseKarigar') }]), ...active.map(m => ({ value: m.id, label: m.name, help: [m.kind === 'supplier' && t('supplier'), m.mobile].filter(Boolean).join(', ') || undefined }))]} />}
    {list.error && <ErrorNote code={list.error} />}{list.data && !active.length && !ask && <p className="help">{t('noKarigars')}</p>}{error && <p className="error">{error}</p>}
    {ask ? <NewKarigar company={company} onClose={() => setAsk(false)} onAdded={async m => { await list.reload(); onChange(m); setAsk(false); }} /> : <button type="button" className="link" onClick={() => setAsk(true)}>{t('addKarigar')}</button>}</div>;
}
/** Not a form of its own, because it is inside one. */
function NewKarigar({ company, onAdded, onClose }: { company: string; onAdded: (m: Maker) => Promise<void>; onClose: () => void }) {
  const { busy, error, save } = useSave(), [name, setName] = useState(''), [mobile, setMobile] = useState(''), [tried, setTried] = useState(false), [asking, setAsking] = useState(false), typed = !!(name || mobile); useTyped(typed && !busy);
  const add = () => { setTried(true); if (!name.trim() || !okMobile(mobile)) return; void save(async () => { const { id } = await post<{ id: string }>('/makers', { company, kind: 'karigar', name, mobile }); await onAdded({ id, kind: 'karigar', name: name.trim(), mobile: mobile || null, active: true, items: 0, repairs: 0, orders: 0, used: false }); }); };
  return <div className="newkarigar" onKeyDown={e => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); add(); } }}><div className="two"><Field label={t('karigarName')} value={name} onChange={e => setName(e.target.value)} error={tried && !name.trim() ? t('required') : undefined} maxLength={80} autoFocus autoComplete="off" /><Field label={t('mobileOptional')} value={mobile} onChange={e => setMobile(e.target.value.replace(/\D/g, ''))} error={tried && !okMobile(mobile) ? t('mobile10') : undefined} type="tel" inputMode="numeric" maxLength={10} autoComplete="off" /></div>
    <ErrorNote code={error} /><div className="row end"><Btn type="button" disabled={busy} onClick={() => typed ? setAsking(true) : onClose()}>{t('cancel')}</Btn><Btn type="button" kind="main" busy={busy} onClick={add}>{t('add')}</Btn></div>{asking && <LeaveAsk onYes={onClose} onClose={() => setAsking(false)} />}</div>;
}

/** The four steps with their names. "step" is the one to do next. */
export const FourSteps = ({ names, step }: { names: Key[]; step: number }) => <ol className="foursteps">{names.map((k, i) => <li key={k} className={i + 1 < step ? 'done' : i + 1 === step ? 'now' : ''} aria-current={i + 1 === step ? 'step' : undefined}><i>{i + 1 < step ? <Icon name="check" /> : i + 1}</i><span>{t(k)}</span></li>)}</ol>;
