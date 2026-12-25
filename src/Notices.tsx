import { useEffect, useId, useRef, useState } from 'react';
import type { Branch, Company, Full, Me } from './api.ts';
import type { Place } from './pages/Entry.tsx';
import { fullDay, today, when } from './time.ts';
import { Avatar, Btn, Icon, useSave } from './ui.tsx';
import { post } from './work.tsx';
import { t } from './words.ts';
import './notices.css';

/* Everything an Owner must not miss, above every page: a subscription that ends within 10 days or has ended, and messages from us. */
const WARN_DAYS = 10;
function words(b: Branch, boss: boolean) {
  if (b.ended) return { tone: 'bad', title: t('viewOnlyTitle', { name: b.name }), text: !boss ? t('viewOnlyText') : t(b.cleared ? 'clearedBoss' : 'viewOnlyBoss', { end: fullDay(b.endsOn!), date: fullDay(b.deleteOn!) }) };
  const n = b.daysLeft; if (!boss || n == null || n > WARN_DAYS) return;
  return { tone: 'warn', title: t('endsTitle', { name: b.name, end: fullDay(b.endsOn!) }), text: `${n === 0 ? t('endsToday') : n === 1 ? t('endsTomorrow') : t('endsIn', { n })} ${t('endsHelp')}` };
}
export function Notices({ me, company, place, reload, logout }: { me: Me; company: Company; place: Place; reload: () => Promise<void>; logout: () => void }) {
  const { busy, save } = useSave(), boss = me.user.role === 'Owner' || me.user.role === 'Admin', news = me.news ?? [];
  const open = company.branches.filter(b => place.branch === 'all' || b.id === place.branch).flatMap(b => { const w = words(b, boss); return w ? [{ id: b.id, ...w }] : []; });
  return <><RenewalDialog me={me} place={place} boss={boss} />{(open.length > 0 || news.length > 0 || me.openedBy) && <div className="notices">
    {me.openedBy && <div className="notice info"><Icon name="key" /><p>{t('openedBy', { name: me.openedBy })}</p><Btn type="button" onClick={logout}>{t('closeAccount')}</Btn></div>}
    {open.map(n => <div key={n.id} className={'notice ' + n.tone} role="status"><Icon name="alert" /><p><b>{n.title}</b>{n.text}</p></div>)}
    {news.map(n => <div key={n.id} className="notice"><Icon name="chat" /><p><b>{n.title}</b>{n.message}<small>{t('fromUs')}, {when(n.at)}</small></p>{!me.openedBy && <Btn type="button" busy={busy} onClick={() => void save(async () => { await post(`/news/${n.id}/read`); await reload(); })}>{t('gotIt')}</Btn>}</div>)}
  </div>}</>;
}

/* The same warning in a dialog, so nobody can overlook it: after every login, once a day while the app stays open, and when a branch ends, for every branch of the person. Each switch to another branch shows it again for that branch. */
const marks = (store: Storage) => (store.getItem('renewalSeen') ?? '').split('|');
const daysUntil = (day: string) => Math.max(0, Math.round((Date.parse(day) - Date.parse(today())) / 86_400_000));
const inDays = (n: number) => n === 0 ? t('today') : n === 1 ? t('tomorrow') : t('inDays', { n });
/** All logins of a branch are in use. It says who is logged in, so staff can ask that person. */
export function FullDialog({ full, onClose, onAgain, onLogout, onOther }: { full: Full; onClose: () => void; onAgain: () => Promise<void>; onLogout: () => void; onOther?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId(), [busy, setBusy] = useState(false), { lost, people } = full, names = [...new Set(people)];
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog className="renewal full" ref={ref} role="alertdialog" aria-labelledby={id} aria-describedby={id + 't'} onKeyDown={e => { if (lost && e.key === 'Escape') e.preventDefault(); }} onCancel={e => { if (lost) e.preventDefault(); }} onClose={onClose}>
    <header className="warn"><Icon name="lock" /><div><h2 id={id}>{t('fullTitle')}</h2><p id={id + 't'}>{t(lost ? 'fullLost' : 'fullText', { branch: full.branch, used: people.length, n: full.limit })}</p></div></header>
    <div className="inside"><h3>{t('loggedInNow')}</h3><ul>{names.map(n => { const many = people.filter(p => p === n).length; return <li key={n}><Avatar name={n} /><b>{n}</b>{many > 1 && <small>{t('devices', { n: many })}</small>}</li>; })}</ul><p className="help">{t('fullHelp')}</p></div>
    <footer>{lost ? <><Btn type="button" kind="quiet" onClick={onLogout}>{t('logout')}</Btn>{onOther && <Btn type="button" onClick={onOther}>{t('otherBranch')}</Btn>}<Btn type="button" kind="main" busy={busy} autoFocus onClick={async () => { setBusy(true); await onAgain(); setBusy(false); }}>{t('tryAgain')}</Btn></>
      : <Btn type="button" kind="main" autoFocus onClick={onClose}>{t('okWord')}</Btn>}</footer></dialog>;
}
function RenewalDialog({ me, place, boss }: { me: Me; place: Place; boss: boolean }) {
  const here = place.company + place.branch, [at, setAt] = useState(here), [switched, setSwitched] = useState(false), [, again] = useState(0);
  if (here !== at) { setAt(here); setSwitched(true); }
  // A branch whose data is already deleted is told once, not at every login.
  const due = me.openedBy ? [] : me.companies.flatMap(c => c.branches.flatMap(b => { const w = words(b, boss); if (!w) return [];
    const store = b.cleared ? localStorage : sessionStorage, mark = [me.user.id, b.id, w.tone, b.cleared ? b.endsOn : today()].join();
    const now = switched && c.id === place.company && (place.branch === 'all' || place.branch === b.id);
    return !now && marks(store).includes(mark) ? [] : [{ b, company: c.name, bad: w.tone === 'bad', store, mark }]; }));
  if (!due.length) return null;
  const close = () => { for (const d of due) d.store.setItem('renewalSeen', [...marks(d.store), d.mark].join('|')); setSwitched(false); again(n => n + 1); };
  return <Renewal key={due.map(d => d.mark).join()} due={due} boss={boss} companies={me.companies.length > 1} onClose={close} />;
}
function Renewal({ due, boss, companies, onClose }: { due: { b: Branch; company: string; bad: boolean }[]; boss: boolean; companies: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId(), bad = due.some(d => d.bad), deletes = due.some(d => d.bad && !d.b.cleared);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog className="renewal" ref={ref} role="alertdialog" aria-labelledby={id} aria-describedby={id + 't'} onKeyDown={e => { if (e.key === 'Escape') e.preventDefault(); }} onCancel={e => e.preventDefault()} onClose={onClose}>
    <header className={bad ? 'bad' : 'warn'}><Icon name="alert" /><div><h2 id={id}>{t(bad ? 'renewalEnded' : 'renewalSoon')}</h2><p id={id + 't'}>{t(!boss ? 'renewalStaff' : deletes ? 'renewalDelete' : bad ? 'renewalGone' : 'renewalSoonText')}</p></div></header>
    <ul>{due.map(({ b, company, bad }) => <li key={b.id}><div><b>{b.name}</b>{companies && <small>{company}</small>}</div><span className={bad ? 'state bad' : 'state warn'}>{t(bad ? 'viewOnly' : 'endingSoon')}</span>
      {boss && <dl><div><dt>{t(bad ? 'endedOn' : 'endsOnDay')}</dt><dd>{fullDay(b.endsOn!)}{!bad && <small>{inDays(b.daysLeft!)}</small>}</dd></div>
        <div><dt>{t(b.cleared ? 'dataWord' : 'dataDeletes')}</dt><dd className={bad ? 'bad' : ''}>{b.cleared ? t('dataGone') : <>{fullDay(b.deleteOn!)}<small>{inDays(daysUntil(b.deleteOn!))}</small></>}</dd></div></dl>}</li>)}</ul>
    <footer>{boss && <p>{t('renewalContact')}</p>}<Btn type="button" kind="main" autoFocus onClick={onClose}>{t('iUnderstand')}</Btn></footer></dialog>;
}
