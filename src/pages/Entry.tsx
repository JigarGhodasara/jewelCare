import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ADMIN, api, enter, type Me } from '../api.ts';
import { canSeeAll } from '../App.tsx';
import { FacetPlan, Gem } from '../Gem.tsx';
import { Mark, Name } from '../Logo.tsx';
import { t } from '../words.ts';
import { Btn, ErrorNote, Field, Icon, Pick, onSubmit, useSave } from '../ui.tsx';

/** Where the person is working. branch is "all" only for an Owner. */
export interface Place { company: string; branch: string }

/* This computer remembers the shop, so staff type only their username and password. No person's details are kept. */
interface Shop { id?: string }
const savedShop = (): Shop => { try { return JSON.parse(localStorage.getItem('shop') ?? '{}'); } catch { return {}; } };
export const rememberShop = (change: Shop) => localStorage.setItem('shop', JSON.stringify(change));

/* On a phone the keyboard should not jump up and cover the page. */
const roomy = matchMedia('(min-width: 861px)').matches;

/** The bronze frame with the diamond, and a white tray for the form. */
export function Frame({ children, corner }: { children: ReactNode; corner?: ReactNode }) {
  return <div className={ADMIN ? 'entry' : 'entry half'}><div className="story"><FacetPlan /><Gem /><p className="brand"><Mark /><Name /></p>
    <div className="tale"><p className="title">{t(ADMIN ? 'adminTitle' : 'storyTitle')}</p><p>{t(ADMIN ? 'adminText' : 'storyText')}</p></div></div>
    <main className="tray">{corner && <div className="corner">{corner}</div>}<div className="inner">{children}</div></main></div>;
}

export function Login({ why, onDone }: { /** Logged out by the app or by the Owner. */ why?: 'idle' | 'owner_out'; onDone: () => void }) {
  const { busy, error, save } = useSave(), [shop, setKnown] = useState(savedShop), known = !!shop.id;
  const [shopId, setShop] = useState(shop.id ?? ''), [username, setUser] = useState(''), [password, setPass] = useState(''), [tried, setTried] = useState(false);
  const missing = (v: string) => tried && !v.trim() ? t('required') : undefined;
  const submit = () => { setTried(true); if (shopId.trim() && username.trim() && password) void save(async () => { await api('POST', '/login', { shopId, username, password }); rememberShop({ id: shopId.trim().toUpperCase() }); onDone(); }); };
  return <Frame>
    <form noValidate onSubmit={onSubmit(submit)}><div><h1>{t(known ? 'welcomeBack' : 'loginTitle')}</h1>{!known && <p className="lead">{t('loginHelp')}</p>}</div>
      {why && <p className="notes" role="status"><Icon name={why === 'idle' ? 'clock' : 'logout'} /><span>{t(why)}</span></p>}
      {known ? <div className="shop"><i className="tile"><Icon name="store" /></i><p><small>{t('shopId')}</small><b>{shop.id}</b></p><button type="button" className="link" onClick={() => { localStorage.removeItem('shop'); setKnown({}); setShop(''); }}>{t('otherShop')}</button></div>
        : <Field icon="store" label={t('shopId')} value={shopId} onChange={e => setShop(e.target.value)} error={missing(shopId)} autoCapitalize="characters" autoComplete="organization" maxLength={20} autoFocus={roomy} />}
      <Field icon="customers" label={t('username')} value={username} onChange={e => setUser(e.target.value)} error={missing(username)} autoCapitalize="none" spellCheck={false} autoComplete="username" maxLength={30} autoFocus={known && roomy} />
      <Field icon="lock" label={t('password')} type="password" value={password} onChange={e => setPass(e.target.value)} error={missing(password)} autoComplete="current-password" maxLength={128} />
      <ErrorNote code={error} /><Btn kind="main" busy={busy}>{t('login')}<Icon name="arrow" /></Btn><p className="help">{t('forgot')}</p></form></Frame>;
}

export function NewPassword({ onDone, onLogout }: { onDone: () => void; onLogout: () => void }) {
  const { busy, error, setError, save } = useSave(), [a, setA] = useState(''), [b, setB] = useState('');
  const submit = () => { if (a !== b) return setError('notSame'); void save(async () => { await api('POST', '/first-password', { password: a || ' ' }); onDone(); }); };
  return <Frame><form noValidate onSubmit={onSubmit(submit)}><div><h1>{t('newPasswordTitle')}</h1><p className="lead">{t('newPasswordHelp')}</p></div>
    <Field icon="lock" label={t('newPassword')} type="password" value={a} onChange={e => setA(e.target.value)} help={t('passwordRule')} autoComplete="new-password" maxLength={128} autoFocus={roomy} />
    <Field icon="lock" label={t('repeatPassword')} type="password" value={b} onChange={e => setB(e.target.value)} autoComplete="new-password" maxLength={128} />
    <ErrorNote code={error} /><Btn kind="main" busy={busy}>{t('savePassword')}</Btn><Btn type="button" kind="quiet" onClick={onLogout}>{t('logout')}</Btn></form></Frame>;
}

/** The company first, then only that company's branches. The button stays in view. */
export function Select({ me, onPick, onLogout }: { me: Me; onPick: (p: Place) => void; onLogout: () => void }) {
  const { busy, error, save } = useSave(), companies = me.companies.filter(c => c.branches.length), [companyId, setCompany] = useState(companies[0]?.id ?? ''), [branchId, setBranch] = useState(companies[0]?.branches[0]?.id ?? '');
  const company = companies.find(c => c.id === companyId), out = <Btn type="button" kind="quiet" icon="logout" onClick={onLogout}>{t('logout')}</Btn>;
  // With only one place to go there is nothing to choose. The page shows only when that place cannot be opened.
  const only = companies.length === 1 && company && company.branches.length === 1 ? company.branches[0]!.id : undefined, went = useRef(false), go = (branch: string) => save(async () => { await enter(branch); onPick({ company: companyId, branch }); });
  useEffect(() => { if (only && !went.current) { went.current = true; void go(only); } }, []);
  if (only && !error) return <Frame corner={out}><div role="status"><span className="spin" /><span className="hidden">{t('loading')}</span></div></Frame>;
  if (!company) return <Frame corner={out}><h1>{t('noBranch')}</h1><p className="lead">{t('noBranchHelp')}</p></Frame>;
  const choose = (id: string) => { setCompany(id); setBranch(companies.find(c => c.id === id)?.branches[0]?.id ?? ''); };
  const count = (n: number) => t('branchCount', { n });
  const branches = [...company.branches.map(b => ({ value: b.id, label: b.name, icon: 'pin' as const })), ...(canSeeAll(me, company) ? [{ value: 'all', label: t('allBranches'), icon: 'layers' as const }] : [])];
  return <Frame corner={out}><form className="choose" onSubmit={onSubmit(() => void go(branchId))}><h1>{t('selectTitle')}</h1>
    {companies.length > 1 ? <div className="field"><b>{t('company')}</b><Pick big label={t('company')} icon="store" value={company.id} onChange={choose} options={companies.map(c => ({ value: c.id, label: c.name, help: count(c.branches.length) }))} /></div>
      : <div className="shop"><i className="tile"><Icon name="store" /></i><p><b>{company.name}</b><small>{count(company.branches.length)}</small></p></div>}
    <div className="field"><b>{t('branch')}</b><Pick big label={t('branch')} value={branchId} onChange={setBranch} options={branches} /></div>
    <ErrorNote code={error} /><div className="go"><Btn kind="main" busy={busy}>{t('openPlace', { name: branches.find(b => b.value === branchId)?.label ?? '' })}<Icon name="arrow" /></Btn></div></form></Frame>;
}
