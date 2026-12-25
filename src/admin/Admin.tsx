import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ApiError, api, whenSignedOut } from '../api.ts';
import { useHash } from '../App.tsx';
import { Mark, Name } from '../Logo.tsx';
import { Frame, NewPassword } from '../pages/Entry.tsx';
import { Avatar, Btn, Confirm, ErrorNote, Field, Icon, Toasts, Waiting, onSubmit, unsaved, useSave, type IconName } from '../ui.tsx';
import '../work.css';
import { AddShop, Shop, Shops } from './Shops.tsx';
import { Log, News, Renewals, Team } from './Pages.tsx';
import './admin.css';

/* Super Admin, at /admin. Only for our own team. */
interface Who { id: string; name: string; username: string; mustChange: boolean }
const PAGES: { id: string; icon: IconName; name: string; info: string }[] = [
  { id: 'shops', icon: 'store', name: 'Jewellers', info: 'Every jeweller, with their branches' }, { id: 'renewals', icon: 'slip', name: 'Renewals', info: 'What ends soon, and past payments' },
  { id: 'news', icon: 'chat', name: 'Announcements', info: 'Send a message to jewellers' }, { id: 'log', icon: 'log', name: 'Activity log', info: 'Who changed what, and when' }, { id: 'team', icon: 'staff', name: 'Our team', info: 'Who can use Super Admin' }];

export function Admin() {
  const [who, setWho] = useState<Who | null>(), [failed, setFailed] = useState<string>();
  const load = useCallback(async () => { setFailed(undefined); try { setWho(await api<Who>('GET', '/me')); } catch (e) { if (e instanceof ApiError && e.status === 401) setWho(null); else setFailed(e instanceof ApiError ? e.code : 'server'); } }, []);
  useEffect(() => { document.title = 'JewelCare Super Admin'; whenSignedOut(() => setWho(null)); void load(); }, [load]);
  const logout = async () => { try { await api('POST', '/logout'); } catch { /* the session is already gone, or will expire */ } setWho(null); history.replaceState(null, '', location.pathname); };
  return <Toasts>{failed || who === undefined ? <main className="alone"><Waiting error={failed} retry={load} /></main> : who === null ? <Login onDone={load} /> : who.mustChange ? <NewPassword onDone={load} onLogout={logout} /> : <Shell who={who} logout={logout} />}</Toasts>;
}
function Login({ onDone }: { onDone: () => void }) {
  const { busy, error, save } = useSave(), [username, setUser] = useState(''), [password, setPass] = useState(''), [tried, setTried] = useState(false), missing = (v: string) => tried && !v.trim() ? 'Fill this in.' : undefined;
  return <Frame><form noValidate onSubmit={onSubmit(() => { setTried(true); if (username.trim() && password) void save(async () => { await api('POST', '/login', { username, password }); onDone(); }); })}><div><h1>SUPER ADMIN</h1><p className="lead">Only for the JewelCare team.</p></div>
    <Field icon="customers" label="Username" value={username} onChange={e => setUser(e.target.value)} error={missing(username)} autoCapitalize="none" spellCheck={false} autoComplete="username" maxLength={30} /><Field icon="lock" label="Password" type="password" value={password} onChange={e => setPass(e.target.value)} error={missing(password)} autoComplete="current-password" maxLength={128} />
    <ErrorNote code={error} /><Btn kind="main" busy={busy}>Sign in<Icon name="arrow" /></Btn></form></Frame>;
}
function Shell({ who, logout }: { who: Who; logout: () => void }) {
  const [leaving, setLeaving] = useState<() => void>(), leave = useCallback((go: () => void) => { if (unsaved.any()) setLeaving(() => go); else go(); }, []), [open, setOpen] = useState(false), [at, sub] = useHash(leave).split('/');
  const page = PAGES.find(p => p.id === at) ?? PAGES[0]!, adding = page.id === 'shops' && sub === 'add';
  useEffect(() => { if (!open) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [open]);
  const content: ReactNode = page.id === 'renewals' ? <Renewals /> : page.id === 'news' ? <News /> : page.id === 'log' ? <Log /> : page.id === 'team' ? <Team /> : adding ? <AddShop /> : sub ? <Shop key={sub} id={sub} /> : <Shops />;
  const title = <div className="now"><div><h1>{adding ? 'Add jeweller' : page.name}</h1><p>{page.info}</p></div></div>;
  return <div className={`shell admin${open ? ' open' : ''}`}><aside className="side"><p className="brand"><Mark small /><Name /></p>
      <nav aria-label="Menu">{PAGES.map(p => <a key={p.id} href={'#' + p.id} title={p.name} aria-current={p === page ? 'page' : undefined} onClick={() => setOpen(false)}><Icon name={p.icon} /><span>{p.name}</span></a>)}</nav>
      <button type="button" className="exit" aria-label="Log out" title="Log out" onClick={() => leave(logout)}><Icon name="logout" /><span>Log out</span></button><div className="me" title={who.name}><Avatar name={who.name} /><p><b>{who.name}</b><small>Super Admin</small></p></div></aside>
    {open && <button type="button" className="veil" aria-label="Close menu" onClick={() => setOpen(false)} />}
    <div className="tray"><header className="top"><button type="button" className="burger" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}><Icon name="menu" /></button>{title}<span className="badge">Super Admin</span></header><main className="body">{title}{content}</main></div>
    {leaving && <Confirm icon="alert" title="Leave without saving?" text="What you typed here will be lost." yes="Leave" no="Stay here" onYes={() => { unsaved.clear(); setLeaving(undefined); leaving(); }} onClose={() => setLeaving(undefined)} />}</div>;
}
