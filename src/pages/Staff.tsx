import { useState } from 'react';
import { AREAS, EDITABLE_ROLES, RIGHTS, api, type Area, type EditableRole, type Me, type Right, type RightsMap, type RoleRights, type StaffDetail, type StaffItem, type StaffList, type StaffPlace, type StaffRole } from '../api.ts';
import { areaWord, t } from '../words.ts';
import { Avatar, Btn, Choice, Confirm, ErrorNote, Field, Icon, Pick, Tag, Waiting, onSubmit, useLoad, useSave, useToast, useUnsaved, unsaved } from '../ui.tsx';
import { viewOnly } from '../work.tsx';
import type { Place } from './Entry.tsx';

const branchNames = (me: Me, ids: string[]) => me.companies.flatMap(c => c.branches).filter(b => ids.includes(b.id)).map(b => b.name);
const sameRights = (a: RightsMap, b: RightsMap) => AREAS.every(x => RIGHTS.every(r => a[x].includes(r) === b[x].includes(r)));
const BackLink = () => { return <a className="backlink" href="#staff"><Icon name="back" />{t('back')}</a>; };

/** One person works at one branch. A branch that has no place left says so. */
function BranchPick({ companies, places, value, now = [], onChange }: { companies: Me['companies']; places: StaffPlace[]; value: string; now?: string[]; onChange: (id: string) => void }) {
  const help = (id: string, firm: string) => { const p = places.find(x => x.branch === id); return [companies.length > 1 && firm, companies.some(c => c.branches.some(b => b.id === id && b.ended)) ? t('viewOnly') : p && !now.includes(id) && (p.used >= p.limit ? t('branchFull') : t('placesUsed', { used: p.used, limit: p.limit }))].filter(Boolean).join(', ') || undefined; };
  return <div className="field"><b>{t('worksAt')}</b><Pick bare label={t('worksAt')} value={value} onChange={onChange} options={[...(value ? [] : [{ value: '', label: t('chooseABranch') }]), ...companies.flatMap(c => c.branches.map(b => ({ value: b.id, label: b.name, help: help(b.id, c.name) })))]} /></div>;
}
/** Only the rights that mean something for a module are shown. */
const USED: Record<Area, Right[]> = { tasks: RIGHTS, repairs: RIGHTS.filter(r => r !== 'verify'), orders: RIGHTS.filter(r => r !== 'verify'), customers: ['view', 'add', 'edit', 'delete'], products: ['view', 'add', 'edit', 'delete'], reports: ['view'] };
const LEVELS: Record<'levelNone' | 'view' | 'levelWork' | 'levelFull', Right[]> = { levelNone: [], view: ['view'], levelWork: ['view', 'add', 'edit'], levelFull: RIGHTS };
type Level = keyof typeof LEVELS | 'levelCustom';
const levelsFor = (a: Area) => (Object.keys(LEVELS) as (keyof typeof LEVELS)[]).filter(l => a !== 'reports' || l === 'levelNone' || l === 'view');
const sameFor = (a: Area, x: Right[], y: Right[]) => USED[a].every(r => x.includes(r) === y.includes(r));
/** Every module on one line: a quick level, and the exact rights beside it. */
function RightsTable({ rights, base, onChange }: { rights: RightsMap; base?: RightsMap; onChange: (r: RightsMap) => void }) {
  const toggle = (a: Area, r: Right, on: boolean) => {
    let next = on ? [...rights[a], r] : rights[a].filter(x => x !== r);
    if (r === 'view' && !on) next = []; else if (on && !next.includes('view')) next.push('view'); // nothing works without View
    onChange({ ...rights, [a]: next });
  };
  return <table className="matrix"><thead><tr><th scope="col">{t('module')}</th><th scope="col">{t('access')}</th>{RIGHTS.map(r => <th scope="col" key={r}>{t(r)}</th>)}</tr></thead><tbody>
    {AREAS.map(a => { const level = levelsFor(a).find(l => sameFor(a, LEVELS[l], rights[a])) ?? 'levelCustom', special = base && !sameFor(a, base[a], rights[a]); return <tr key={a}>
      <th scope="row"><span className="module"><i className="tile"><Icon name={areaWord(a)} /></i><span><b>{t(areaWord(a))}</b><small>{special ? <Tag kind="gold">{t('specialRights')}</Tag> : t(`${areaWord(a)}Info`)}</small></span></span></th>
      <td><Pick<Level> bare label={`${t(areaWord(a))}: ${t('access')}`} value={level} options={[...levelsFor(a).map((value: Level) => ({ value, label: t(value), help: t(`${value}Help`) })), ...(level === 'levelCustom' ? [{ value: level as Level, label: t(level), help: t('levelCustomHelp') }] : [])]} onChange={l => { if (l !== 'levelCustom') onChange({ ...rights, [a]: LEVELS[l] }); }} /></td>
      {RIGHTS.map(r => { const on = rights[a].includes(r); return <td key={r} data-l={t(r)} className={USED[a].includes(r) ? '' : 'none'}>{USED[a].includes(r) && <label className={base && base[a].includes(r) !== on ? 'box differs' : 'box'}><input type="checkbox" checked={on} onChange={e => toggle(a, r, e.target.checked)} aria-label={`${t(areaWord(a))}: ${t(r)}`} /></label>}</td>; })}</tr>; })}</tbody></table>;
}
/** Save works only when something has changed. */
function SaveRow({ changed, busy, onDiscard }: { changed: boolean; busy: boolean; onDiscard: () => void }) {
  return <div className={changed ? 'foot changed' : 'foot'}><p className="help">{t(changed ? 'unsaved' : 'appliesNow')}</p>{changed && <Btn type="button" kind="quiet" disabled={busy} onClick={onDiscard}>{t('discard')}</Btn>}<Btn kind="main" busy={busy} disabled={!changed}>{t('saveChanges')}</Btn></div>;
}

/** People at the branch chosen at the top. "All branches" means every branch of that company. */
const worksHere = (me: Me, place: Place, branch: string) => { const ids = me.companies.find(c => c.id === place.company)?.branches.map(b => b.id) ?? []; return (p: StaffItem) => p.branches.some(b => branch ? b === branch : ids.includes(b)); };
/** The staff limit belongs to each branch. */
const placeOf = (data: StaffList, id: string): StaffPlace => data.places.find(p => p.branch === id) ?? { branch: id, used: 0, limit: 0 }, leftOf = (p: StaffPlace) => Math.max(0, p.limit - p.used);
const branchOf = (place: Place) => place.branch === 'all' ? '' : place.branch;

export function Staff({ me, sub, place }: { me: Me; sub?: string; place: Place }) {
  const list = useLoad<StaffList>('/staff'), { data } = list, roles = sub === 'rights';
  if (sub && !roles) return <><BackLink /><Person key={sub} id={sub} me={me} places={data?.places ?? []} changed={list.reload} /></>;
  const here = data?.people.filter(p => p.active && worksHere(me, place, branchOf(place))(p)).length ?? 0, room = me.companies.find(c => c.id === place.company)!.branches.filter(b => place.branch === 'all' || b.id === place.branch).reduce((n, b) => n + (data ? leftOf(placeOf(data, b.id)) : 0), 0);
  return <><div className="lead-row"><div><h2>{data && `${t(here === 1 ? 'employees1' : 'employeesN', { n: here })}, ${t(room === 1 ? 'placesLeft1' : 'placesLeftN', { n: room })}`}</h2></div>
      <div className="actions">{viewOnly(me, place) ? <Btn kind="main" icon="plus" disabled title={t('ended')}>{t('addEmployee')}</Btn> : <a className="btn main" href="#staff/add"><Icon name="plus" />{t('addEmployee')}</a>}</div></div>
    <div className="bar stafftabs"><nav className="tabs" aria-label={t('staff')}><a href="#staff" aria-current={roles ? undefined : 'page'}><Icon name="staff" />{t('employees')}</a><a href="#staff/rights" aria-current={roles ? 'page' : undefined}><Icon name="shield" />{t('roleRights')}</a></nav></div>
    {!data ? <Waiting error={list.error} retry={list.reload} /> : <div className={`staffpage ${roles ? 'on-roles' : 'on-people'}`}><People key={place.company + place.branch} me={me} place={place} data={data} /><RoleCard people={data.people} off={viewOnly(me, place)} /></div>}</>;
}
const NONE = { find: '', branch: '', role: '' as StaffRole | '', status: '' as 'active' | 'switchedOff' | '' };
function People({ me, place, data }: { me: Me; place: Place; data: StaffList }) {
  const start = { ...NONE, branch: branchOf(place) }, [f, setF] = useState(start), set = (change: Partial<typeof NONE>) => setF({ ...f, ...change }), all = { value: '' as const, label: t('any') };
  const people = data.people.filter(p => p.name.toLowerCase().includes(f.find.trim().toLowerCase()) && worksHere(me, place, f.branch)(p) && (!f.role || p.role === f.role) && (!f.status || p.active === (f.status === 'active')));
  const [every, setEvery] = useState(false), few = 8, branches = me.companies.find(c => c.id === place.company)!.branches, counted = branches.filter(b => place.branch === 'all' || b.id === place.branch).map(b => ({ name: b.name, ...placeOf(data, b.id) }));
  return <section className="card flush peoplecard"><header><h2>{t('employees')}</h2>{counted.map(r => <div className="usage" key={r.branch}><span>{counted.length > 1 && <b>{r.name}: </b>}{t('placesUsed', { used: r.used, limit: r.limit })}</span><progress max={r.limit} value={Math.min(r.used, r.limit)} aria-hidden="true" /></div>)}</header>
    {!data.people.length ? <p className="nomatch">{t('noStaff')}</p> : <><div className="tools" role="search">
    <label className="find"><span className="hidden">{t('searchStaff')}</span><Icon name="search" /><input type="search" value={f.find} onChange={e => set({ find: e.target.value })} placeholder={t('searchStaff')} /></label>
    {branches.length > 1 && <Pick label={t('branch')} value={f.branch} onChange={branch => set({ branch })} options={[all, ...branches.map(b => ({ value: b.id, label: b.name }))]} />}
    <Pick<StaffRole | ''> label={t('role')} value={f.role} onChange={role => set({ role })} options={[all, ...([...(data.people.some(p => p.role === 'Admin') ? ['Admin'] : []), ...EDITABLE_ROLES] as StaffRole[]).map(value => ({ value, label: t(value) }))]} />
    <Pick<'active' | 'switchedOff' | ''> label={t('status')} value={f.status} onChange={status => set({ status })} options={[all, { value: 'active', label: t('active') }, { value: 'switchedOff', label: t('switchedOff') }]} />
    {(f.find || f.branch !== start.branch || f.role || f.status) && <button type="button" className="link" onClick={() => setF(start)}>{t('clearFilters')}</button>}
    <p className="hidden" role="status">{t('showing', { n: people.length, all: data.people.length })}</p></div>
    {!people.length ? <p className="nomatch">{t('noMatch')}</p> : <ul>{(every ? people : people.slice(0, few)).map(p => <li key={p.id} className={p.active ? '' : 'dim'}><span className="grow"><b>{p.name}</b><small>{[t(p.role), p.ownRights && t('specialRights').toLowerCase(), !f.branch && branchNames(me, p.branches).join(', '), !p.active && t('switchedOff').toLowerCase()].filter(Boolean).join(', ')}</small></span>{p.canEdit && <a className="btn" href={'#staff/' + p.id} aria-label={`${t('edit')}: ${p.name}`}>{t('edit')}</a>}</li>)}</ul>}
    {people.length > few && <button type="button" className="more" onClick={() => setEvery(!every)}>{every ? t('showFewer') : t('seeN', { n: people.length })}</button>}</>}</section>;
}
function RoleCard({ people, off }: { people: StaffItem[]; off: boolean }) {
  const say = useToast(), { data, error, reload } = useLoad<RoleRights>('/roles'), { busy, error: problem, save } = useSave();
  const [role, setRole] = useState<EditableRole>('Manager'), [drafts, setDrafts] = useState<Partial<RoleRights>>({});
  const differs = (x: EditableRole) => { const d = drafts[x]; return !!data && !!d && (d.scope !== data[x].scope || !sameRights(d.rights, data[x].rights)); };
  useUnsaved(EDITABLE_ROLES.some(differs));
  if (!data) return <Waiting error={error} retry={reload} />;
  const r = drafts[role] ?? data[role], set = (change: Partial<typeof r>) => setDrafts({ ...drafts, [role]: { ...r, ...change } });
  const discard = () => setDrafts(d => ({ ...d, [role]: undefined })), n = (x: EditableRole) => people.filter(p => p.active && p.role === x).length;
  return <div className="roles"><form className="card flush sheetcard" onSubmit={onSubmit(() => void save(async () => { await api('PUT', '/roles/' + role, r); await reload(); discard(); say('saved'); }))}>
      <header><div><h2>{t('roleCan', { role: t(role) })}</h2><p className="help">{t(`${role}Help`)} {t(n(role) === 1 ? 'onePerson' : 'manyPeople', { n: n(role) })}.</p></div>
        <fieldset className="segment"><legend className="hidden">{t('role')}</legend><div>{EDITABLE_ROLES.map(x => <label key={x}><input type="radio" name="role" checked={x === role} onChange={() => setRole(x)} /><span title={differs(x) ? t('notSaved') : undefined}>{t(x)}{differs(x) && <i className="dot"><em className="hidden">{t('notSaved')}</em></i>}</span></label>)}</div></fieldset></header>
      <fieldset className="plainset" disabled={off}><RightsTable rights={r.rights} onChange={rights => set({ rights })} />
      <div className="scope"><div><h3>{t('whoseWork')}</h3><p className="help">{t(r.scope === 'own' ? 'ownHelp' : 'teamHelp')}</p></div><Choice hideLabel label={t('whoseWork')} options={[{ value: 'own', label: t('own') }, { value: 'team', label: t('team') }]} value={r.scope} onChange={scope => set({ scope })} /></div></fieldset>
      {problem && <div className="pad"><ErrorNote code={problem} /></div>}<SaveRow changed={differs(role)} busy={busy} onDiscard={discard} /></form>
    <p className="rolenote"><Icon name="shield" />{t('bossRights')}</p></div>;
}

export function AddStaff({ me, place }: { me: Me; place: Place }) {
  const say = useToast(), { data, error, reload } = useLoad<StaffList>('/staff'), { busy, error: problem, setError, save } = useSave(), [tried, setTried] = useState(false);
  const [f, setF] = useState({ name: '', mobile: '', username: '', password: '', role: 'User' as EditableRole, branch: '' });
  // A new employee works at the branch that is open. Only "All branches" has to ask, for this company.
  const company = me.companies.find(c => c.id === place.company)!, here = company.branches.find(b => b.id === place.branch), branch = here ?? company.branches.find(b => b.id === f.branch), room = data && branch && placeOf(data, branch.id), full = !!room && !leftOf(room);
  useUnsaved(!!(f.name || f.mobile || f.username || f.password));
  const set = (change: Partial<typeof f>) => setF({ ...f, ...change });
  const bad = { name: !f.name.trim(), mobile: !/^\d{10}$/.test(f.mobile), username: !/^[A-Za-z0-9._-]{3,30}$/.test(f.username), password: f.password.length < 8 };
  const submit = () => {
    setTried(true); setError(undefined);
    if (Object.values(bad).some(Boolean)) return;
    if (!branch) return setError('chooseBranch');
    void save(async () => { await api('POST', '/staff', { ...f, branch: undefined, branches: [branch.id] }); say('employeeAdded'); unsaved.clear(); location.hash = 'staff'; });
  };
  return <><BackLink />
    {!data ? <Waiting error={error} retry={reload} /> : <div className="cols"><form className="card" noValidate onSubmit={onSubmit(submit)}>
      <section><h2>{t('details')}</h2><div className="two">
        <Field label={t('fullName')} value={f.name} onChange={e => set({ name: e.target.value })} error={tried && bad.name ? t('required') : undefined} maxLength={80} autoComplete="off" />
        <Field label={t('mobile')} value={f.mobile} onChange={e => set({ mobile: e.target.value.replace(/\D/g, '') })} error={tried && bad.mobile ? t('mobileRule') : undefined} inputMode="numeric" maxLength={10} autoComplete="off" /></div></section>
      <section><h2>{t('loginDetails')}</h2><div className="two">
        <Field label={t('username')} value={f.username} onChange={e => set({ username: e.target.value.trim() })} help={t('usernameHelp')} error={tried && bad.username ? t('usernameHelp') : undefined} maxLength={30} autoCapitalize="none" spellCheck={false} autoComplete="off" />
        <Field label={t('firstPassword')} type="password" value={f.password} onChange={e => set({ password: e.target.value })} help={t('firstPasswordHelp')} error={tried && bad.password ? t('weak_password') : undefined} maxLength={128} autoComplete="new-password" /></div></section>
      <section><h2>{t('roleAndPlace')}</h2>
        <div className="rolepick"><Choice label={t('role')} options={EDITABLE_ROLES.map(value => ({ value, label: t(value) }))} value={f.role} onChange={role => set({ role })} /><p className="notes">{t(`${f.role}Help`)}</p></div>
        {here ? <div className="field"><b>{t('worksAt')}</b><p>{here.name}, {company.name}</p></div> : <BranchPick places={data.places} companies={[company]} value={f.branch} onChange={branch => set({ branch })} />}</section>
      <ErrorNote code={branch?.ended ? 'ended' : full ? 'staff_limit' : problem} /><div className="row end"><a className="btn quiet" href="#staff">{t('cancel')}</a><Btn kind="main" busy={busy} disabled={full || branch?.ended}>{t('addEmployee')}</Btn></div></form>
    <section className="card plan"><h2>{t('staffLimit')}</h2>{(branch ? [branch] : company.branches).map(b => { const r = placeOf(data, b.id); return <div key={b.id}><b className="big-n">{leftOf(r)}</b><p><b>{t('placesWord')}</b></p><small className="help">{b.name}, {t('placesUsed', { used: r.used, limit: r.limit })}</small><progress max={r.limit} value={Math.min(r.used, r.limit)} aria-hidden="true" /></div>; })}<p className="help">{t('leftHelp')}</p></section></div>}</>;
}

/** One person: where they work, what they can do, and their login. */
function Person({ id, me, places, changed: listChanged }: { id: string; me: Me; places: StaffPlace[]; changed: () => Promise<void> }) {
  const say = useToast(), { data: p, error, reload } = useLoad<StaffDetail>('/staff/' + id), { busy, error: problem, setError, save } = useSave();
  const [newBranches, setBranches] = useState<string[]>(), [newRights, setRights] = useState<RightsMap>(), [asking, setAsking] = useState(false), [resetting, setResetting] = useState(false);
  useUnsaved(!!p && (!!newBranches && [...newBranches].sort().join() !== [...p.branches].sort().join() || !!newRights && !sameRights(newRights, p.rights)));
  if (!p) return <Waiting error={error} retry={reload} />;
  const branches = newBranches ?? p.branches, rights = newRights ?? p.rights, refresh = () => Promise.all([reload(), listChanged()]);
  const branchesChanged = [...branches].sort().join() !== [...p.branches].sort().join(), rightsChanged = !sameRights(rights, p.rights);
  const all = me.companies.flatMap(c => c.branches), off = p.branches.length > 0 && p.branches.every(id => all.find(b => b.id === id)?.ended);
  const discard = () => { setBranches(undefined); setRights(undefined); setError(undefined); };
  const saveAll = () => {
    if (!branches.length) return setError('chooseBranch');
    void save(async () => {
      let half = false;
      try {
        if (branchesChanged) { await api('PUT', `/staff/${id}/branches`, { branches }); half = true; }
        if (rightsChanged) await api('PUT', `/staff/${id}/rights`, { rights });
      } catch (e) { if (half) await refresh(); throw e; }
      await refresh(); discard(); say('saved');
    });
  };
  const normal = () => void save(async () => { await api('PUT', `/staff/${id}/rights`, { rights: null }); await refresh(); setRights(undefined); say('saved'); });
  const active = (on: boolean) => void save(async () => { try { await api('PUT', `/staff/${id}/active`, { active: on }); await refresh(); say('saved'); } finally { setAsking(false); } });
  const base = p.roleRights, name = (a: Area, r: Right) => `${t(r)} ${t(areaWord(a)).toLowerCase()}`, list = (test: (a: Area, r: Right) => boolean) => AREAS.flatMap(a => USED[a].filter(r => test(a, r)).map(r => name(a, r)));
  const more = base ? list((a, r) => rights[a].includes(r) && !base[a].includes(r)) : [], fewer = base ? list((a, r) => !rights[a].includes(r) && base[a].includes(r)) : [];
  return <><div className="lead-row"><div><h2>{p.name}</h2></div><div className="actions"><Btn icon="key" aria-expanded={resetting} onClick={() => setResetting(!resetting)}>{t('resetPassword')}</Btn>
        {p.active ? <Btn kind="danger" onClick={() => setAsking(true)}>{t('switchOffYes')}</Btn> : <Btn icon="power" busy={busy} disabled={off} title={off ? t('ended') : undefined} onClick={() => active(true)}>{t('switchOn')}</Btn>}</div></div>
    <div className="personpage"><section className="card" aria-label={p.name}><div><h2>{p.ownRights ? t('withSpecial', { role: t(p.role) }) : t(p.role)}</h2><p className="help">{t('onlyFor', { name: p.name })}</p></div>
      <dl><div><dt>{t('status')}</dt><dd><Tag kind={p.active ? 'good' : 'off'}>{t(p.active ? 'active' : 'switchedOff')}</Tag></dd></div><div><dt>{t('username')}</dt><dd>{p.username}</dd></div><div><dt>{t('mobile')}</dt><dd>{p.mobile}</dd></div></dl>
      {([['alsoAllowed', more], ['notAllowed', fewer]] as const).map(([k, l]) => l.length > 0 && <div className="special" key={k}><h3>{t(k)}</h3><ul>{l.map(x => <li key={x}>{x}</li>)}</ul></div>)}
      {p.ownRights && <Btn type="button" disabled={busy || off} onClick={normal}>{t('backToNormal')}</Btn>}
      {resetting && <ResetPassword id={id} done={() => setResetting(false)} />}</section>
    <form className="card flush sheetcard" onSubmit={onSubmit(saveAll)}><div className="pad"><BranchPick places={places} companies={me.companies} value={branches.length === 1 ? branches[0]! : ''} now={p.branches} onChange={b => setBranches([b])} />{branches.length > 1 && <p className="help">{t('worksAtNow', { names: branchNames(me, branches).join(', ') })}</p>}</div>
      <fieldset className="plainset" disabled={off}>{p.roleRights ? <><header><div><h2>{t('personCan', { name: p.name })}</h2>{p.ownRights && <p className="help">{t('different')}</p>}</div></header><RightsTable rights={rights} base={p.roleRights} onChange={setRights} /></>
        : <div className="pad"><p className="notes"><Icon name="shield" /><span><b>{t('adminAll')}</b><br />{t('adminAllHelp')}</span></p></div>}</fieldset>
      {problem && <div className="pad"><ErrorNote code={problem} /></div>}<SaveRow changed={branchesChanged || rightsChanged} busy={busy} onDiscard={discard} /></form></div>
    {asking && <Confirm title={t('switchOffAsk', { name: p.name })} text={t('switchOffHelp')} yes={t('switchOffYes')} busy={busy} onYes={() => active(false)} onClose={() => setAsking(false)} />}</>;
}
function ResetPassword({ id, done }: { id: string; done: () => void }) {
  const say = useToast(), { busy, error, setError, save } = useSave(), [password, setPassword] = useState('');
  return <form noValidate className="notes" onSubmit={onSubmit(() => { if (password.length < 8) return setError('weak_password'); void save(async () => { await api('PUT', `/staff/${id}/password`, { password }); say('passwordReset'); done(); }); })}>
    <Field label={t('firstPassword')} type="password" value={password} onChange={e => setPassword(e.target.value)} help={t('firstPasswordHelp')} autoComplete="new-password" maxLength={128} autoFocus /><ErrorNote code={error} /><Btn kind="main" busy={busy}>{t('savePassword')}</Btn></form>;
}
