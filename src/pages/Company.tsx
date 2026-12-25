import { useState } from 'react';
import { ApiError, BASE, api, type Me } from '../api.ts';
import { Btn, ErrorNote, Field, Icon, Pick, Waiting, onSubmit, useLoad, useSave, useToast, useUnsaved } from '../ui.tsx';
import { Area, smaller, viewOnly } from '../work.tsx';
import { t, type Key } from '../words.ts';
import type { Place } from './Entry.tsx';
import './company.css';

/* Only for the Owner. JewelCare adds the name and the number, the Owner adds the rest. Every company has its own profile. */
const FIELDS = ['contact', 'mobile', 'phone2', 'email', 'website', 'gst', 'address', 'city', 'state', 'pin'] as const;
type Name = (typeof FIELDS)[number];
type Values = Record<Name, string>;
type Profile = Values & { id: string; name: string; states: string[] };
/** The server checks every value. Its answer is shown at the field it belongs to. */
const FIELD_OF: Record<string, Name> = { bad_mobile: 'mobile', bad_phone2: 'phone2', bad_email: 'email', bad_website: 'website', bad_gst: 'gst', bad_pin: 'pin' };

export function CompanyProfile({ me, place, refresh }: { me: Me; place: Place; refresh: () => void }) {
  const { data, error, reload } = useLoad<Profile>('/companies/' + place.company);
  return data ? <Form key={data.id + FIELDS.map(k => data[k]).join()} saved={data} me={me} place={place} reload={reload} refresh={refresh} /> : <Waiting error={error} retry={reload} />;
}
function Form({ saved, me, place, reload, refresh }: { saved: Profile; me: Me; place: Place; reload: () => Promise<void>; refresh: () => void }) {
  const say = useToast(), { busy, error, save, setError } = useSave(), start = Object.fromEntries(FIELDS.map(k => [k, saved[k]])) as Values, [f, setF] = useState(start);
  const changed = FIELDS.some(k => f[k].trim() !== start[k]), off = viewOnly(me, { ...place, branch: 'all' }), wrong = error ? FIELD_OF[error] : undefined; useUnsaved(changed);
  const set = (k: Name, v: string) => { setF({ ...f, [k]: v }); if (wrong === k) setError(undefined); };
  const box = (k: Name, max: number, more: Partial<Parameters<typeof Field>[0]> = {}) => <Field label={t(('co.' + k) as Key)} value={f[k]} maxLength={max} onChange={e => set(k, e.target.value)} error={wrong === k ? t(error as Key) : undefined} autoComplete="off" {...more} />;
  const digits = (k: Name) => ({ inputMode: 'numeric' as const, onChange: (e: { target: { value: string } }) => set(k, e.target.value.replace(/\D/g, '')) });
  const submit = () => void save(async () => {
    try { await api('PUT', '/companies/' + saved.id, Object.fromEntries(FIELDS.map(k => [k, f[k].trim()]))); } catch (e) { if (e instanceof ApiError && FIELD_OF[e.code]) requestAnimationFrame(() => document.querySelector<HTMLElement>('.company [aria-invalid=true]')?.focus()); throw e; }
    say('saved'); await reload();
  });
  return <form className="card flush sheetcard company" noValidate onSubmit={onSubmit(submit)}>
    <header><div className="firmhead"><LogoBox me={me} company={saved.id} off={off} refresh={refresh} /><div><h2>{saved.name}</h2><p className="help">{t(me.companies.length > 1 ? 'nameByUsMany' : 'nameByUs')}</p></div></div></header>
    {off && <div className="pad"><p className="notes"><Icon name="alert" /><span>{t('ended')}</span></p></div>}
    <fieldset className="plainset" disabled={off}>
      <section className="pad"><h3>{t('contactWord')}</h3><div className="trio">{box('contact', 80)}{box('mobile', 10, digits('mobile'))}{box('phone2', 20, { inputMode: 'tel' })}{box('email', 120, { type: 'email' })}{box('website', 200, { inputMode: 'url', autoCapitalize: 'none' })}{box('gst', 15, { autoCapitalize: 'characters', spellCheck: false, onChange: e => set('gst', e.target.value.toUpperCase().replace(/\s/g, '')) })}</div></section>
      <section className="pad"><h3>{t('co.address')}</h3><Area label={t('streetWord')} value={f.address} maxLength={300} rows={2} onChange={e => set('address', e.target.value)} />
        <div className="trio">{box('city', 60)}<div className="field"><b>{t('co.state')}</b><Pick bare label={t('co.state')} value={f.state} onChange={v => set('state', v)} options={[{ value: '', label: t('chooseState') }, ...saved.states.map(s => ({ value: s, label: s }))]} /></div>{box('pin', 6, digits('pin'))}</div></section>
    </fieldset>
    {error && !wrong && <div className="pad"><ErrorNote code={error} /></div>}
    <div className={changed ? 'foot changed' : 'foot'}><p className="help">{changed ? t('unsaved') : ''}</p>{changed && <Btn type="button" kind="quiet" disabled={busy} onClick={() => { setF(start); setError(undefined); }}>{t('discard')}</Btn>}<Btn kind="main" busy={busy} disabled={!changed || off}>{t('saveChanges')}</Btn></div></form>;
}
/** The logo is saved as soon as a picture is chosen. */
function LogoBox({ me, company, off, refresh }: { me: Me; company: string; off: boolean; refresh: () => void }) {
  const say = useToast(), { busy, error, save } = useSave(), logo = logoOf(me, company);
  const pick = (file: File) => void save(async () => { await api('PUT', `/companies/${company}/logo`, await smaller(file)); say('saved'); refresh(); });
  return <div className="logobox"><label className={off ? 'off' : ''} aria-busy={busy}><i>{busy ? <span className="spin" /> : logo ? <img src={logo} alt="" /> : <Icon name="camera" />}</i><span>{t(logo ? 'changeLogo' : 'addLogo')}</span>
    <input type="file" accept="image/*" disabled={busy || off} aria-label={t(logo ? 'changeLogo' : 'addLogo')} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) pick(file); }} /></label>{error && <p className="error" role="alert">{t(error as Key)}</p>}</div>;
}
/** The logo of the company, or the one JewelCare added for the whole jeweller. */
export const logoOf = (me: Me, company: string) => { const own = me.companies.find(c => c.id === company)?.logo; return own ? `${BASE}/companies/${company}/logo?${encodeURIComponent(own)}` : me.logo ? BASE + '/logo' : undefined; };
