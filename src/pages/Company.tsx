import { useState, type ReactNode } from 'react';
import { ApiError, BASE, api, type Me } from '../api.ts';
import { Btn, Confirm, ErrorNote, Field, Icon, Pick, Waiting, onSubmit, useLoad, useSave, useToast, useUnsaved, unsaved } from '../ui.tsx';
import { Area, smaller, viewOnly } from '../work.tsx';
import { t, type Key } from '../words.ts';
import type { Place } from './Entry.tsx';
import './company.css';

/* Only for the Owner. JewelCare adds the names and the number, the Owner adds the rest. */
const FIELDS = ['contact', 'mobile', 'phone2', 'email', 'website', 'gst', 'address', 'city', 'state', 'pin'] as const;
type Name = (typeof FIELDS)[number];
type Values = Record<Name, string>;
type Profile = Values & { id: string; name: string; states: string[] };
type Firm = Profile & { /** Changes with the picture. */ signature: string | null; orderTerms: string; repairTerms: string };
/** The server checks every value. Its answer is shown at the field it belongs to. */
const FIELD_OF: Record<string, Name> = { bad_mobile: 'mobile', bad_phone2: 'phone2', bad_email: 'email', bad_website: 'website', bad_gst: 'gst', bad_pin: 'pin' };

/** One for the whole company, with its logo. */
export function CompanyProfile({ me, place, refresh }: { me: Me; place: Place; refresh: () => void }) {
  const { data, error, reload } = useLoad<Firm>('/companies/' + place.company), off = viewOnly(me, { ...place, branch: 'all' });
  return data ? <><Form key={version(data)} saved={data} path="/companies/" off={off} reload={reload} head={<><LogoBox me={me} company={data.id} off={off} refresh={refresh} /><div><h2>{data.name}</h2><p className="help">{t('companyHelp')}{me.companies.length > 1 && ' ' + t('otherCompany')}</p></div></>} />
    <OnSlips key={data.orderTerms + '/' + data.repairTerms} firm={data} off={off} reload={reload} /></> : <Waiting error={error} retry={reload} />;
}
/** One for each branch, without a logo. With "All branches" open the Owner chooses here which one. */
export function BranchProfile({ me, place }: { me: Me; place: Place }) {
  const company = me.companies.find(c => c.id === place.company)!, all = place.branch === 'all', [picked, setPicked] = useState(all ? company.branches[0]!.id : place.branch), [asked, setAsked] = useState<string>();
  const { data, error, reload } = useLoad<Profile>('/branches/' + picked), now = data?.id === picked ? data : undefined;
  const pick = (id: string) => { if (id === picked) return; if (unsaved.any()) setAsked(id); else setPicked(id); };
  return <>{all && <div className="branchpick"><b>{t('branch')}</b><Pick label={t('branch')} icon="pin" value={picked} onChange={pick} options={company.branches.map(b => ({ value: b.id, label: b.name }))} /></div>}
    {now ? <Form key={version(now)} saved={now} path="/branches/" off={viewOnly(me, { ...place, branch: picked })} reload={reload} head={<div><h2>{now.name}</h2><p className="help">{t('branchHelp')}</p></div>} /> : <Waiting error={error} retry={reload} />}
    {asked && <Confirm icon="alert" title={t('leaveTitle')} text={t('leaveHelp')} yes={t('leaveYes')} no={t('stay')} onYes={() => { unsaved.clear(); setPicked(asked); setAsked(undefined); }} onClose={() => setAsked(undefined)} />}</>;
}
const version = (p: Profile) => p.id + FIELDS.map(k => p[k]).join();
function Form({ saved, path, head, off, reload }: { saved: Profile; path: string; head: ReactNode; off: boolean; reload: () => Promise<void> }) {
  const say = useToast(), { busy, error, save, setError } = useSave(), start = Object.fromEntries(FIELDS.map(k => [k, saved[k]])) as Values, [f, setF] = useState(start);
  const changed = FIELDS.some(k => f[k].trim() !== start[k]), wrong = error ? FIELD_OF[error] : undefined; useUnsaved(changed);
  const set = (k: Name, v: string) => { setF({ ...f, [k]: v }); if (wrong === k) setError(undefined); };
  const box = (k: Name, max: number, more: Partial<Parameters<typeof Field>[0]> = {}) => <Field label={t(('co.' + k) as Key)} value={f[k]} maxLength={max} onChange={e => set(k, e.target.value)} error={wrong === k ? t(error as Key) : undefined} autoComplete="off" {...more} />;
  const digits = (k: Name) => ({ inputMode: 'numeric' as const, onChange: (e: { target: { value: string } }) => set(k, e.target.value.replace(/\D/g, '')) });
  const submit = () => void save(async () => {
    try { await api('PUT', path + saved.id, Object.fromEntries(FIELDS.map(k => [k, f[k].trim()]))); } catch (e) { if (e instanceof ApiError && FIELD_OF[e.code]) requestAnimationFrame(() => document.querySelector<HTMLElement>('.company [aria-invalid=true]')?.focus()); throw e; }
    say('saved'); await reload();
  });
  return <form className="card flush sheetcard company" noValidate onSubmit={onSubmit(submit)}>
    <header><div className="firmhead">{head}</div></header>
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
/** What is printed at the bottom of the slips: the signature, saved as soon as it is chosen, and the terms. */
function OnSlips({ firm, off, reload }: { firm: Firm; off: boolean; reload: () => Promise<void> }) {
  const say = useToast(), sign = useSave(), terms = useSave(), [f, setF] = useState({ orderTerms: firm.orderTerms, repairTerms: firm.repairTerms }), [asking, setAsking] = useState(false), changed = f.orderTerms.trim() !== firm.orderTerms || f.repairTerms.trim() !== firm.repairTerms; useUnsaved(changed);
  const at = `/companies/${firm.id}/signature`, pick = (file: File) => void sign.save(async () => { await api('PUT', at, await onlyInk(file)); say('saved'); await reload(); });
  const box = (k: 'orderTerms' | 'repairTerms', sample: Key) => <div className="termsbox"><Area label={t(k)} value={f[k]} rows={5} maxLength={1000} onChange={e => setF({ ...f, [k]: e.target.value })} />{!f[k].trim() && !off && <button type="button" className="link" onClick={() => setF({ ...f, [k]: t(sample) })}>{t('sampleTerms')}</button>}</div>;
  return <form className="card flush sheetcard company onslips" noValidate onSubmit={onSubmit(() => void terms.save(async () => { await api('PUT', `/companies/${firm.id}/terms`, f); say('saved'); await reload(); }))}>
    <header><div><h2>{t('onSlips')}</h2><p className="help">{t('onSlipsHelp')}</p></div></header>
    <fieldset className="plainset" disabled={off}>
      <section className="pad"><h3>{t('signatureWord')}</h3><div className="signbox"><i>{sign.busy ? <span className="spin" /> : firm.signature ? <img src={`${BASE}${at}?${encodeURIComponent(firm.signature)}`} alt={t('signatureWord')} /> : <span>{t('signCompany')}</span>}</i>
        <div><p className="help">{t(firm.signature ? 'signaturePrinted' : 'signatureHelp')}</p><div className="row"><label className={off || sign.busy ? 'btn off' : 'btn'}><Icon name="camera" />{t(firm.signature ? 'changeSignature' : 'addSignature')}<input type="file" accept="image/*" disabled={sign.busy || off} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) pick(file); }} /></label>
          {firm.signature && <Btn type="button" kind="quiet" disabled={sign.busy} onClick={() => setAsking(true)}>{t('removeSignature')}</Btn>}</div><ErrorNote code={sign.error} /></div></div></section>
      <section className="pad"><h3>{t('slipTerms')}</h3><p className="help">{t('termsHelp')}</p><div className="duo">{box('orderTerms', 'sampleOrderTerms')}{box('repairTerms', 'sampleRepairTerms')}</div></section>
    </fieldset>
    {terms.error && <div className="pad"><ErrorNote code={terms.error} /></div>}
    <div className={changed ? 'foot changed' : 'foot'}><p className="help">{changed ? t('unsaved') : ''}</p>{changed && <Btn type="button" kind="quiet" disabled={terms.busy} onClick={() => setF({ orderTerms: firm.orderTerms, repairTerms: firm.repairTerms })}>{t('discard')}</Btn>}<Btn kind="main" busy={terms.busy} disabled={!changed || off}>{t('saveChanges')}</Btn></div>
    {asking && <Confirm icon="alert" title={t('removeSignatureAsk')} text={t('removeSignatureText')} yes={t('removeSignature')} no={t('goBack')} busy={sign.busy} onClose={() => setAsking(false)} onYes={() => void sign.save(async () => { try { await api('DELETE', at); } finally { setAsking(false); } say('saved'); await reload(); })} />}</form>;
}
/** Keeps only the ink of a photographed signature: what is darker than the paper around it, cut to its size. */
async function onlyInk(file: File) {
  let picture: ImageBitmap; try { picture = await createImageBitmap(file); } catch { throw new ApiError('bad_photo', 400); }
  const scale = Math.min(1, 1200 / Math.max(picture.width, picture.height)), w = Math.max(1, Math.round(picture.width * scale)), h = Math.max(1, Math.round(picture.height * scale));
  const paint = (from: CanvasImageSource, w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const pen = c.getContext('2d', { willReadFrequently: true })!; pen.imageSmoothingQuality = 'high'; pen.fillStyle = '#fff'; pen.fillRect(0, 0, w, h); pen.drawImage(from, 0, 0, w, h); return { c, pen }; };
  const { c, pen } = paint(picture, w, h); picture.close();
  // The paper is never fully white in a photo, and has shadows. A very small copy, made large again, is the paper at each place.
  const paper = paint(paint(c, 16, Math.max(2, Math.round(16 * h / w))).c, w, h).pen.getImageData(0, 0, w, h).data, all = pen.getImageData(0, 0, w, h), d = all.data, light = (x: Uint8ClampedArray, i: number) => x[i]! * .3 + x[i + 1]! * .59 + x[i + 2]! * .11;
  let left = w, right = -1, top = h, bottom = -1, ink = 0;
  for (let i = 0; i < d.length; i += 4) {
    const a = Math.max(0, Math.min(1, (light(paper, i) - light(d, i) - 28) / 45)); d[i + 3] = Math.round(a * 255);
    if (a > .5) { const x = i / 4 % w, y = Math.floor(i / 4 / w); ink++; left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
  }
  if (ink < 60 || ink > w * h * .4) throw new ApiError('no_signature', 400);
  pen.putImageData(all, 0, 0); const gap = 6, x = Math.max(0, left - gap), y = Math.max(0, top - gap), cut = document.createElement('canvas'); cut.width = Math.min(w, right + gap) - x; cut.height = Math.min(h, bottom + gap) - y; cut.getContext('2d')!.drawImage(c, -x, -y);
  return new Promise<Blob>((done, fail) => cut.toBlob(b => b ? done(b) : fail(new ApiError('bad_photo', 400)), 'image/png'));
}
