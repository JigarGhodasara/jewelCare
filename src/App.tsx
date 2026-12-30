import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ApiError, api, enter, whenFull, type Full, hasModule, whenSignedOut, type Company, type Me } from './api.ts';
import { t, type Key } from './words.ts';
import { Login, NewPassword, Select, rememberShop, type Place } from './pages/Entry.tsx';
import { Mark } from './Logo.tsx';
import { Customers } from './pages/Customers.tsx';
import { Inquiries } from './pages/Inquiries.tsx';
import { Products } from './pages/Products.tsx';
import { IdleWatch, idleOver, usedNow } from './Idle.tsx';
import { BranchProfile, CompanyProfile, logoOf } from './pages/Company.tsx';
import { ChangePassword } from './pages/Password.tsx';
import { Settings } from './pages/Settings.tsx';
import { Log } from './pages/Log.tsx';
import { Dashboard } from './pages/Dashboard.tsx';
import { Karigars } from './pages/Karigars.tsx';
import { Leaves } from './pages/Leaves.tsx';
import { MySalary, Payroll } from './pages/Payroll.tsx';
import { Orders } from './pages/Orders.tsx';
import { Reports } from './pages/Reports.tsx';
import { Repairs } from './pages/Repairs.tsx';
import { MyWork } from './pages/MyWork.tsx';
import { Tasks } from './pages/Tasks.tsx';
import { AddStaff, Staff } from './pages/Staff.tsx';
import { FullDialog, Notices } from './Notices.tsx';
import './look.css';
import './panel.css';
import { useToast, Avatar, Confirm, FindBox, Icon, Menu, MenuItem, Pick, Toasts, Waiting, unsaved, type IconName } from './ui.tsx';

const savedPlace = (): Place | null => { try { return JSON.parse(sessionStorage.getItem('place') ?? 'null'); } catch { return null; } };
export const canSeeAll = (me: Me, c: Company) => me.user.role === 'Owner' && c.branches.length > 1;
const isBoss = (me: Me) => me.user.role === 'Owner' || me.user.role === 'Admin';

/** The address after # decides the page: #staff, #staff/add, #staff/<id>. While something is not saved, the address goes back until the person agrees to leave. */
export function useHash(leave: (go: () => void) => void) {
  const [hash, set] = useState(location.hash.slice(1)), at = useRef(location.hash);
  useEffect(() => {
    const f = () => {
      const to = location.hash; if (to === at.current) return;
      if (unsaved.any()) { history.replaceState(null, '', location.pathname + at.current); return leave(() => { location.hash = to; }); }
      at.current = to; set(to.slice(1)); document.querySelector('.shell > .tray')?.scrollTo(0, 0);
    };
    addEventListener('hashchange', f); return () => removeEventListener('hashchange', f);
  }, [leave]);
  return hash;
}

export function App() {
  const [me, setMe] = useState<Me | null>(), [why, setWhy] = useState<'idle' | 'owner_out'>(), [failed, setFailed] = useState<string>();
  const [place, setPlaceState] = useState(savedPlace);
  const setPlace = useCallback((p: Place | null) => { if (p) sessionStorage.setItem('place', JSON.stringify(p)); else { sessionStorage.removeItem('place'); sessionStorage.removeItem('renewalSeen'); } setPlaceState(p); }, []);
  const load = useCallback(async () => {
    setFailed(undefined);
    try {
      const m = await api<Me>('GET', '/me'), p = savedPlace();
      if (!m.openedBy) { if (idleOver(m.idle)) { await api('POST', '/logout?why=idle').catch(() => { /* the server ends it too */ }); setWhy('idle'); setPlace(null); return setMe(null); } usedNow(); }
      if (p && !m.mustChange) await enter(p.branch).catch(e => { if (e instanceof ApiError && e.code === 'logins_full') setPlace(null); });
      setMe(m); if (!m.openedBy) rememberShop({ name: m.companies[0]?.name }); }
    catch (e) { if (e instanceof ApiError && e.status === 401) setMe(null); else setFailed(e instanceof ApiError ? e.code : 'server'); }
  }, [setPlace]);
  const [full, setFull] = useState<Full>(), out = useCallback(async () => { try { await api('POST', '/logout?why=idle'); } catch { /* the server ends it too */ } setWhy('idle'); setFull(undefined); setMe(null); setPlace(null); }, [setPlace]);
  useEffect(() => { whenFull(f => setFull(old => ({ ...f, lost: f.lost || !!old?.lost }))); whenSignedOut(code => { if (code === 'idle' || code === 'owner_out') setWhy(code); setFull(undefined); setMe(null); setPlace(null); }); void load(); }, [load, setPlace]);
  // Every five minutes, and when the person comes back to this window: a subscription may have ended or been renewed.
  const inside = !!me && !me.mustChange;
  useEffect(() => {
    if (!inside) return; let last = Date.now();
    // Also while the window is in the background: this keeps the person's login in the branch.
    const read = () => { last = Date.now(); api<Me>('GET', '/me').then(setMe, () => { /* the pages show it when the connection is gone */ }); }, id = setInterval(read, 300_000);
    const back = () => { if (!document.hidden && Date.now() - last > 60_000) read(); };
    // Every half minute, so a login ended by the Owner closes soon.
    const here = setInterval(() => { api('GET', '/here').catch(() => { /* a login that ended is handled in api.ts */ }); }, 30_000);
    document.addEventListener('visibilitychange', back); return () => { clearInterval(here); clearInterval(id); document.removeEventListener('visibilitychange', back); };
  }, [inside]);
  const refresh = useCallback(() => { api<Me>('GET', '/me').then(setMe, () => { /* the pages show it when the connection is gone */ }); }, []);
  const logout = async () => { setFull(undefined); try { await api('POST', '/logout'); } catch { /* the session is already gone, or will expire */ } if (me?.openedBy) { setPlace(null); location.href = '/admin'; return; } setMe(null); setPlace(null); history.replaceState(null, '', location.pathname); };

  let page: ReactNode;
  if (failed) page = <main className="alone"><Waiting error={failed} retry={load} /></main>;
  else if (me === undefined) page = <main className="alone"><Waiting retry={load} /></main>;
  else if (me === null) page = <Login why={why} onDone={() => { usedNow(); setWhy(undefined); setPlace(null); void load(); }} />;
  else if (me.mustChange) page = <NewPassword onDone={load} onLogout={logout} />;
  else {
    const company = me.companies.find(c => c.id === place?.company);
    const valid = company && place && (place.branch === 'all' ? canSeeAll(me, company) : company.branches.some(b => b.id === place.branch));
    page = valid ? <Shell me={me} company={company} place={place} setPlace={setPlace} logout={logout} reload={load} refresh={refresh} /> : <Select me={me} onPick={setPlace} onLogout={logout} />;
  }
  // After a long pause the login may be gone. What was typed stays on the page behind the dialog.
  const again = async () => { try { await enter(place?.branch ?? 'all'); } catch { return; } setFull(undefined); if (!unsaved.any()) location.reload(); };
  return <Toasts>{page}{me && !me.openedBy && <IdleWatch key={me.idle} minutes={me.idle} out={out} />}{full && <FullDialog key={String(full.lost)} full={full} onClose={() => setFull(undefined)} onAgain={again} onLogout={() => void logout()} onOther={me && me.companies.flatMap(c => c.branches).length > 1 ? () => { setFull(undefined); setPlace(null); } : undefined} />}</Toasts>;
}

function menuFor(me: Me, company: Company, branch: string): IconName[] {
  const works = (['tasks', 'customers', 'repairs', 'orders'] as const).some(a => me.rights[a].includes('view') && hasModule(company, branch, a)), list: IconName[] = isBoss(me) || works ? ['dashboard'] : [];
  // Everybody who works with inquiries, repairs or orders uses the same list of customers.
  if ((['customers', 'repairs', 'orders'] as const).some(a => me.rights[a].includes('view') && hasModule(company, branch, a))) list.push('customers');
  for (const area of ['customers', 'products', 'tasks', 'repairs', 'orders', 'reports'] as const)
    if (me.rights[area].includes('view') && (area === 'products' ? hasModule(company, branch, 'customers') || hasModule(company, branch, 'orders') || hasModule(company, branch, 'repairs') : hasModule(company, branch, area === 'reports' ? 'customers' : area))) list.push(area === 'customers' ? 'inquiries' : area);
  // One list of karigars for Repairs and Orders, for people who see the whole team's work.
  if (me.scope === 'team' && (['repairs', 'orders'] as const).some(a => me.rights[a].includes('edit') && hasModule(company, branch, a))) list.push('karigars');
  list.push(me.user.role === 'Owner' ? 'payroll' : 'mySalary', 'leave'); // everybody: an employee asks for leave, the Owner answers
  if (me.user.role === 'Owner') list.push('profile', 'branchProfile');
  if (isBoss(me)) list.push('staff');
  if (me.user.role === 'Owner') list.push('log');
  list.push('settings');
  if (me.user.role === 'Owner' && !me.openedBy) list.push('changePassword');
  return list;
}
const ORDER: IconName[] = ['dashboard', 'customers', 'inquiries', 'products', 'tasks', 'repairs', 'orders', 'karigars', 'reports', 'profile', 'branchProfile', 'staff', 'payroll', 'mySalary', 'leave', 'log', 'changePassword', 'settings'];
/** The menu in groups, so it stays short. Only one group is open at a time. */
const GROUPS: { id: 'groupCompany' | 'groupSales' | 'groupWork' | 'groupPayroll'; icon: IconName; pages: IconName[] }[] = [
  { id: 'groupCompany', icon: 'profile', pages: ['profile', 'branchProfile', 'staff', 'log', 'changePassword', 'settings'] },
  { id: 'groupSales', icon: 'store', pages: ['customers', 'inquiries', 'products'] },
  { id: 'groupWork', icon: 'tasks', pages: ['tasks', 'repairs', 'orders', 'karigars'] },
  { id: 'groupPayroll', icon: 'payroll', pages: ['payroll', 'mySalary', 'leave'] },
];
/** The five buttons at the bottom of a phone. The other pages stay in the menu. */
const TABS: IconName[] = ['dashboard', 'inquiries', 'tasks', 'repairs', 'orders', 'customers', 'products', 'reports', 'settings'];
/** Pages that work today. The others are marked "Soon" in the menu. */
const BUILT: IconName[] = ORDER;

/** Someone with only a few pages sees them all at once. A group with one page is shown as that page; Settings alone stays at the bottom. */
function SideMenu({ menu, page, onGo }: { menu: IconName[]; page?: IconName; onGo: () => void }) {
  const mine = GROUPS.find(g => page && g.pages.includes(page))?.id, [open, setOpen] = useState<string | undefined>(mine);
  useEffect(() => { if (mine) setOpen(mine); }, [mine, page]);
  const link = (m: IconName) => <a key={m} href={'#' + m} title={t(m as Key)} aria-current={m === page ? 'page' : undefined} onClick={onGo}><Icon name={m} /><span>{t(m as Key)}</span>{!BUILT.includes(m) && <small className="soon">{t('soon')}</small>}</a>;
  const pages = ORDER.filter(m => menu.includes(m));
  const lone = !pages.includes('staff') && !pages.includes('profile');
  if (pages.length <= 6) return <nav aria-label={t('menu')}>{pages.map(link)}</nav>;
  return <nav aria-label={t('menu')}>{pages.includes('dashboard') && link('dashboard')}
    {GROUPS.map(g => { if ((g.id === 'groupCompany' || g.id === 'groupPayroll') && lone) return null; const own = g.pages.filter(m => pages.includes(m)), shown = open === g.id; if (own.length < 2) return own.map(link);
      return <div key={g.id} className={`navgroup${shown ? '' : ' shut'}${mine === g.id ? ' here' : ''}`}>
        <button type="button" aria-expanded={shown} aria-controls={g.id} onClick={() => setOpen(shown ? undefined : g.id)}><Icon name={g.icon} /><span>{t(g.id)}</span><Icon name="down" /></button>
        <div id={g.id} role="group" aria-label={t(g.id)}>{own.map(link)}</div></div>; })}{pages.includes('reports') && link('reports')}{lone && link('mySalary')}{lone && link('leave')}{lone && link('settings')}</nav>;
}

function PlaceMenu({ me, company, place, setPlace }: { me: Me; company: Company; place: Place; setPlace: (p: Place) => void }) {
  const logo = logoOf(me, company.id), branch = place.branch === 'all' ? t('allBranches') : company.branches.find(b => b.id === place.branch)?.name;
  return <Menu className="place end" label={`${t('changePlace')}: ${company.name}, ${branch}`} button={<>{logo ? <img className="shoplogo" src={logo} alt="" /> : <Icon name="store" />}<span><small>{company.name}</small><b>{branch}</b></span><Icon name="down" /></>}>
    {close => <PlaceList me={me} place={place} pick={p => { setPlace(p); close(); }} />}</Menu>;
}
/** Companies with their branches. A search box appears once there are many. */
function PlaceList({ me, place, pick }: { me: Me; place: Place; pick: (p: Place) => void }) {
  const [find, setFind] = useState(''), words = find.trim().toLowerCase();
  const all = me.companies.map(c => ({ ...c, places: [...c.branches, ...(canSeeAll(me, c) ? [{ id: 'all', name: t('allBranches') }] : [])] }));
  const found = all.map(c => ({ ...c, places: c.places.filter(b => `${c.name} ${b.name}`.toLowerCase().includes(words)) })).filter(c => c.places.length);
  return <>{all.flatMap(c => c.places).length > 6 && <FindBox value={find} onChange={setFind} />}
    {found.map(c => <div key={c.id} role="group" aria-label={c.name}><p className="firm"><b>{c.name}</b><small>{t(c.branches.length === 1 ? 'oneBranch' : 'manyBranches', { n: c.branches.length })}</small></p>
      {c.places.map(b => <MenuItem key={b.id} checked={c.id === place.company && b.id === place.branch} onPick={() => pick({ company: c.id, branch: b.id })}>{b.name}</MenuItem>)}</div>)}
    {!found.length && <p className="grouphead">{t('nothingFound')}</p>}</>;
}

function Shell({ me, company, place, setPlace, logout, reload, refresh }: { reload: () => Promise<void>; refresh: () => void; me: Me; company: Company; place: Place; setPlace: (p: Place) => void; logout: () => void }) {
  const [leaving, setLeaving] = useState<() => void>(), leave = useCallback((go: () => void) => { if (unsaved.any()) setLeaving(() => go); else go(); }, []);
  const [wanted, sub] = useHash(leave).split('/'), menu = menuFor(me, company, place.branch), [open, setOpen] = useState(false), [small, setSmall] = useState(() => localStorage.getItem('menu') === 'small');
  // The Company profile was inside Settings before, so an old link still opens it.
  const page = menu.find(m => m === (wanted === 'settings' && sub === 'company' ? 'profile' : wanted)) ?? menu.find(m => m !== 'settings' && m !== 'leave' && m !== 'mySalary') ?? 'leave';
  const fold = () => { localStorage.setItem('menu', small ? '' : 'small'); setSmall(!small); };
  useEffect(() => { if (!open) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [open]);
  // Choosing a branch refreshes everything: the page starts again from the top with that branch, and modules, rights and subscription are read again.
  const say = useToast(), [turn, setTurn] = useState(0), where = place.company + place.branch + turn;
  const choose = (p: Place) => leave(async () => { try { await enter(p.branch); } catch (e) { if (!(e instanceof ApiError && e.code === 'logins_full')) say(e instanceof ApiError ? e.code as Key : 'server'); return; } setPlace(p); setTurn(n => n + 1); refresh(); document.querySelector('.shell > .tray')?.scrollTo(0, 0); if (page === 'staff' && sub && sub !== 'add' && sub !== 'rights') location.hash = 'staff'; });
  let content: ReactNode;
  if (page === 'dashboard') content = isBoss(me) ? <Dashboard key={where} me={me} place={place} /> : <MyWork key={where} me={me} place={place} />;
  else if (page === 'customers') content = <Customers key={where} me={me} place={place} />;
  else if (page === 'inquiries') content = <Inquiries key={where} me={me} place={place} />;
  else if (page === 'products') content = <Products key={where} me={me} place={place} sub={sub} />;
  else if (page === 'tasks') content = <Tasks key={where} me={me} place={place} />;
  else if (page === 'repairs') content = <Repairs key={where} me={me} place={place} />;
  else if (page === 'orders') content = <Orders key={where} me={me} place={place} />;
  else if (page === 'karigars') content = <Karigars key={where} me={me} place={place} />;
  else if (page === 'payroll') content = <Payroll key={where} me={me} place={place} />;
  else if (page === 'mySalary') content = <MySalary key={where} me={me} place={place} />;
  else if (page === 'leave') content = <Leaves key={where} me={me} place={place} sub={sub} />;
  else if (page === 'reports') content = <Reports key={where} me={me} place={place} />;
  else if (page === 'profile') content = <CompanyProfile key={where} me={me} place={place} refresh={refresh} />;
  else if (page === 'branchProfile') content = <BranchProfile key={where} me={me} place={place} />;
  else if (page === 'changePassword') content = <ChangePassword key={where} username={me.user.username} />;
  else if (page === 'settings') content = <Settings key={where} me={me} sub={sub} refresh={refresh} />;
  else if (page === 'log') content = <Log key={where} place={place} sub={sub} />;
  else if (page === 'staff') content = sub === 'add' ? <AddStaff key={where} me={me} place={place} /> : <Staff key={where} me={me} sub={sub} place={place} />;
  else content = <><div className="card empty"><i className="tile"><Icon name={page ?? 'shield'} /></i><div><h2>{t(page ? 'notBuilt' : 'nothing')}</h2><p>{t(page ? 'notBuiltHelp' : 'nothingHelp')}</p></div></div></>;
  // The name of the open page is in the top bar, and on a phone above the page. Only one of the two is shown.
  const title = page && <div className="now"><div><h1>{t(page === 'staff' && sub === 'add' ? 'addEmployee' : page as Key)}</h1><p>{t(page === 'dashboard' && !isBoss(me) ? me.user.role === 'Viewer' ? 'teamWorkInfo' : 'myWorkInfo' : `${page}Info` as Key)}</p></div></div>;
  return <div className={`shell app${small ? ' small' : ''}${open ? ' open' : ''}${page === 'settings' || page === 'profile' || page === 'branchProfile' || page === 'changePassword' || page === 'log' ? ' plain' : ''}`}>
    <aside className="side"><div className="firmtop"><span className="seal"><Mark small /></span><p><b>{company.name}</b><small>{t(me.user.role)}</small></p></div>
      <SideMenu menu={menu} page={page} onGo={() => setOpen(false)} />
      <button type="button" className="fold" aria-label={t(small ? 'openMenu' : 'foldMenu')} title={t(small ? 'openMenu' : 'foldMenu')} onClick={fold}><Icon name="panel" /><span>{t('foldMenu')}</span></button>
      <button type="button" className="exit" aria-label={t('logout')} title={t('logout')} onClick={() => leave(logout)}><Icon name="logout" /><span>{t('logout')}</span></button>
      <button type="button" className="me" disabled={!!me.openedBy} title={`${me.user.name}, ${t('logsInAs')} ${me.user.username}. ${t('idleNow', { n: me.idle })}`} onClick={() => { setOpen(false); location.hash = 'settings/idle'; }}><Avatar name={me.user.name} /><p><b>{me.user.name}</b><small>{t(me.user.role)}{!me.openedBy && <em><Icon name="clock" />{me.idle} min</em>}</small></p></button></aside>
    {open && <button type="button" className="veil" aria-label={t('foldMenu')} onClick={() => setOpen(false)} />}
    <div className="tray"><header className="top"><button type="button" className="burger" aria-label={t('openMenu')} aria-expanded={open} onClick={() => setOpen(true)}><Icon name="menu" /></button>
      {title}
      <PlaceMenu me={me} company={company} place={place} setPlace={choose} /></header>
      <main className="body">{title}<Notices me={me} company={company} place={place} reload={reload} logout={() => leave(logout)} />{content}</main></div>
    <nav className="tabbar" aria-label={t('menu')}>{TABS.filter(m => menu.includes(m)).slice(0, 5).map(m => <a key={m} href={'#' + m} aria-current={m === page ? 'page' : undefined}><Icon name={m} />{t(m !== 'dashboard' ? m as Key : isBoss(me) ? 'home' : 'todayTab')}</a>)}</nav>
    {leaving && <Confirm icon="alert" title={t('leaveTitle')} text={t('leaveHelp')} yes={t('leaveYes')} no={t('stay')} onYes={() => { unsaved.clear(); setLeaving(undefined); leaving(); }} onClose={() => setLeaving(undefined)} />}
  </div>;
}
