import { useEffect, useState } from 'react';
import { api } from '../api.ts';
import { fullDay } from '../time.ts';
import { Btn, Confirm, ErrorNote, Field, Icon, Menu, MenuItem, Waiting, onSubmit, useLoad, useSave, useToast, useUnsaved } from '../ui.tsx';
import { Area, Drawer, Status, Switch, post } from '../work.tsx';
import { BranchStatus, ChoiceFields, Logo, LogoPick, MODULES, PeriodFields, Renew, Secret, badPeriod, count, firmLogo, logoUrl, newPeriod, stateOf, type AdminBranch, type Module, type Profile, type ShopDetail, type ShopRow, type ShopStatus } from './parts.tsx';
import { Details, DueTable, ShopTable, dueOf } from './Due.tsx';
import { Payments } from './Pages.tsx';

const ALL: Module[] = MODULES.map(m => m[0]);
const STATUS = { active: 'Active', suspended: 'Suspended', archived: 'Archived' } as const;
type View = 'all' | 'soon' | 'ended' | 'suspended' | 'archived';
const VIEWS: [View, string][] = [['all', 'All'], ['soon', 'Ending soon'], ['ended', 'Ended'], ['suspended', 'Suspended'], ['archived', 'Archived']];
const isDue = (v: View): v is 'soon' | 'ended' => v === 'soon' || v === 'ended';

/* ---------- The list ---------- */
export function Shops() {
  const { data, error, reload } = useLoad<ShopRow[]>('/shops'), [view, setView] = useState<View>('all'), [find, setFind] = useState('');
  if (!data) return <Waiting error={error} retry={reload} />;
  const open = data.filter(s => s.status === 'active'), branches = open.flatMap(s => s.branches), due = dueOf(data), of = (s: string) => due.filter(x => stateOf(x.b) === s).length, words = find.trim().toLowerCase();
  const isIn = (s: ShopRow, v: View) => v === 'all' ? s.status !== 'archived' : s.status === v, has = (...x: (string | null)[]) => x.join(' ').toLowerCase().includes(words);
  const rows = data.filter(s => isIn(s, view) && has(s.name, s.shopId, s.contact, s.mobile, ...s.companies.map(c => c.name), ...s.branches.map(b => b.name)));
  // Ending soon and Ended show each branch, because one jeweller can have many companies and branches.
  const late = due.filter(x => stateOf(x.b) === view && has(x.s.name, x.s.shopId, x.s.contact, x.s.mobile, x.firm, x.b.name));
  return <><section className="card sums">{([['Active jewellers', open.length], ['Branches', branches.length], ['Ending in 30 days', of('soon')], ['Ended', of('ended')], ['Active employees', branches.reduce((n, b) => n + b.used, 0)]] as const).map(([k, n]) => <div key={k}><span>{k}</span><b>{n}</b></div>)}
      <a className="btn main" href="#shops/add"><Icon name="plus" />Add jeweller</a></section>
    <section className="card flush"><div className="filters" role="group" aria-label="Show">{VIEWS.map(([v, word]) => { const n = isDue(v) ? of(v) : data.filter(s => isIn(s, v)).length; return <button key={v} type="button" aria-pressed={view === v} className={v === 'ended' && n ? 'alarm' : ''} onClick={() => setView(v)}>{word}<b>{n}</b></button>; })}</div>
      <div className="tools" role="search"><label className="find"><span className="hidden">Search jewellers</span><Icon name="search" /><input type="search" value={find} onChange={e => setFind(e.target.value)} placeholder="Name, branch or mobile" /></label></div>
      {isDue(view) ? late.length ? <DueTable rows={late} reload={reload} /> : <p className="nomatch">{words ? 'No branch matches.' : view === 'ended' ? 'No branch has ended.' : 'No branch ends in the next 30 days.'}</p>
        : !rows.length ? <p className="nomatch">{data.length ? 'No jeweller matches.' : 'No jewellers yet.'}</p> : <ShopTable shops={rows} searching={!!words} reload={reload} />}</section></>;
}

/* ---------- Add a jeweller ---------- */
export function AddShop() {
  const { busy, error, save, setError } = useSave(), [f, setF] = useState({ name: '', contact: '', mobile: '', address: '', shopId: '', ownerName: '', username: '', company: '' }), [branches, setBranches] = useState(['']);
  const [p, setP] = useState(() => newPeriod()), [modules, setModules] = useState<Module[]>(ALL), [limit, setLimit] = useState('3'), [logins, setLogins] = useState('2'), [logo, setLogo] = useState<Blob>(), [tried, setTried] = useState(false), [done, setDone] = useState<{ id: string; shopId: string; username: string; password: string }>();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }), missing = (v: string) => tried && !v.trim() ? 'Fill this in.' : undefined;
  const [picture, setPicture] = useState<string>(); useEffect(() => { if (!logo) return; const r = new FileReader(); r.onload = () => setPicture(String(r.result)); r.readAsDataURL(logo); }, [logo]);
  useUnsaved(!done && (Object.values(f).some(Boolean) || branches.some(Boolean) || !!logo));
  const badShop = !/^[A-Za-z0-9]{3,20}$/.test(f.shopId.trim()), badUser = !/^[A-Za-z0-9._-]{3,30}$/.test(f.username.trim()), badMobile = !!f.mobile && f.mobile.length !== 10;
  const submit = () => { setTried(true);
    if (!f.name.trim() || !f.ownerName.trim() || !f.company.trim() || badShop || badUser || badMobile || branches.some(b => !b.trim()) || !+limit || !+logins) return setError('check_form');
    if (!modules.length) return setError('no_modules'); if (badPeriod(p)) return setError('bad_dates');
    void save(async () => { const r = await post<{ id: string; shopId: string; username: string; password: string }>('/shops', { ...f, shopId: f.shopId.trim(), username: f.username.trim(), branches: branches.map(b => b.trim()), subscription: p, modules, staffLimit: +limit, loginLimit: +logins }); setDone(r); if (logo) await api('PUT', `/shops/${r.id}/logo`, logo).catch(() => { /* it can be added on the next page */ }); });
  };
  return <><a className="backlink" href="#shops"><Icon name="back" />Back to jewellers</a><form noValidate className="cols addshop" onSubmit={onSubmit(submit)}><div className="card"><section><h2>Shop</h2><div className="shoprow"><LogoPick picture={picture} onPick={setLogo} onError={setError} /><div className="two">
      <Field label="Jeweller name" value={f.name} maxLength={120} onChange={e => setF({ ...f, name: e.target.value, company: f.company === f.name ? e.target.value : f.company })} error={missing(f.name)} /><Field label="Shop ID, used to log in" value={f.shopId} maxLength={20} autoCapitalize="characters" onChange={e => setF({ ...f, shopId: e.target.value.toUpperCase() })} error={tried && badShop ? '3 to 20 letters and numbers.' : undefined} />
      <Field label="Contact person (optional)" value={f.contact} maxLength={80} onChange={set('contact')} /><Field label="Mobile number (optional)" inputMode="numeric" value={f.mobile} maxLength={10} onChange={e => setF({ ...f, mobile: e.target.value.replace(/\D/g, '') })} error={badMobile && tried ? 'Enter 10 numbers.' : undefined} /></div></div>
      <Field label="Address (optional)" value={f.address} maxLength={300} onChange={set('address')} /></section>
    <section><h2>Owner login</h2><div className="two"><Field label="Owner name" value={f.ownerName} maxLength={80} onChange={set('ownerName')} error={missing(f.ownerName)} /><Field label="Username" value={f.username} maxLength={30} autoCapitalize="none" spellCheck={false} autoComplete="off" onChange={set('username')} error={tried && badUser ? '3 to 30 letters, numbers, dot, dash or underscore.' : undefined} /></div><p className="help">The first password is made for you and shown after saving.</p></section>
    <section><h2>Company and branches</h2><Field label="Company name" value={f.company} maxLength={120} onChange={set('company')} error={missing(f.company)} />
      {branches.map((b, i) => <div className="branchrow" key={i}><Field label={branches.length > 1 ? `Branch ${i + 1}` : 'Branch name'} value={b} maxLength={120} onChange={e => setBranches(branches.map((x, j) => j === i ? e.target.value : x))} error={missing(b)} />{branches.length > 1 && <Btn type="button" kind="quiet" icon="close" aria-label={`Remove branch ${i + 1}`} onClick={() => setBranches(branches.filter((_, j) => j !== i))} />}</div>)}
      <Btn type="button" icon="plus" className="start" onClick={() => setBranches([...branches, ''])}>Add another branch</Btn><p className="help">More companies can be added later.</p></section></div>
    <div className="card"><h2>For every branch</h2><p className="help">Each branch can be changed on its own afterwards.</p><PeriodFields value={p} onChange={setP} /><ChoiceFields modules={modules} limit={limit} logins={logins} onModules={setModules} onLimit={setLimit} onLogins={setLogins} tried={tried} /><ErrorNote code={error} /><Btn kind="main" busy={busy}>Save jeweller</Btn></div></form>
    {done && <Secret title="Jeweller added" rows={[['Shop ID', done.shopId], ['Username', done.username], ['First password', done.password]]} onClose={() => { location.hash = 'shops/' + done.id; }} />}</>;
}

/* ---------- One jeweller ---------- */
type Open = { kind: 'renew' | 'branch'; branch: AdminBranch; company: string } | { kind: 'new'; company?: { id: string; name: string } } | { kind: 'details' } | { kind: 'company'; company: { id: string; name: string } } | { kind: 'ask'; what: 'suspended' | 'archived' | 'password' } | { kind: 'delete' } | { kind: 'remove'; what: Gone };
interface Gone { path: string; name: string; /** Set for a branch. */ firm?: string; /** The only one, so it cannot be deleted alone. */ last: boolean; branches: AdminBranch[] }
export function Shop({ id }: { id: string }) {
  const { data: s, error, reload } = useLoad<ShopDetail>('/shops/' + id), say = useToast(), { busy, error: problem, save } = useSave(), [open, setOpen] = useState<Open>(), [secret, setSecret] = useState<[string, string][]>(), [paid, setPaid] = useState(0);
  const back = <a className="backlink" href="#shops"><Icon name="back" />Back to jewellers</a>, close = () => setOpen(undefined);
  if (!s) return <>{back}<Waiting error={error} retry={reload} /></>;
  const status = (to: ShopStatus) => save(async () => { await post(`/shops/${s.id}/status`, { status: to }); say('saved'); close(); await reload(); });
  const enter = () => save(async () => { await post(`/shops/${s.id}/open`); sessionStorage.removeItem('place'); location.href = '/'; });
  const reset = () => save(async () => { const r = await post<{ shopId: string; username: string; password: string }>(`/shops/${s.id}/owner-password`); close(); setSecret([['Shop ID', r.shopId], ['Username', r.username], ['First password', r.password]]); await reload(); });
  const item = (icon: 'staff' | 'key' | 'power' | 'layers' | 'trash', word: string, go: () => void, done: () => void) => <MenuItem key={word} icon={icon} onPick={() => { done(); go(); }}>{word}</MenuItem>;
  return <>{back}<section className="card shophead"><LogoInput shop={s} done={reload} />
      <div className="names"><h2>{s.name}{s.status !== 'active' && <Status tone="plain">{STATUS[s.status]}</Status>}</h2><p>Shop ID <b>{s.shopId}</b></p></div>
      <div className="row acts">{s.status === 'active' ? <Btn kind="main" icon="key" busy={busy} onClick={enter}>Open this account</Btn> : <Btn kind="main" icon="power" busy={busy} onClick={() => status('active')}>Make active again</Btn>}
        <Menu className="end" label="More actions" button={<><b>More</b><Icon name="down" /></>}>{done => [item('staff', 'Edit shop details', () => setOpen({ kind: 'details' }), done), item('key', 'Reset Owner password', () => setOpen({ kind: 'ask', what: 'password' }), done),
          ...(s.status === 'active' ? [item('power', 'Suspend', () => setOpen({ kind: 'ask', what: 'suspended' }), done)] : []), ...(s.status !== 'archived' ? [item('layers', 'Archive', () => setOpen({ kind: 'ask', what: 'archived' }), done)] : [item('trash', 'Delete for good', () => setOpen({ kind: 'delete' }), done)])]}</Menu></div>
      <dl>{([['Owner', s.owner.name], ['Owner username', s.owner.username], ['Contact person', s.contact], ['Mobile number', s.mobile], ['Address', s.address], ['First login', s.owner.waiting ? 'Not done yet' : 'Done']] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v ?? '-'}</dd></div>)}</dl></section>
    <ErrorNote code={open ? undefined : problem} />
    {s.companies.map(c => <section className="card flush sheetcard" key={c.id}><header><div className="firmname">{c.logo && <img className="logo" src={firmLogo(s.id, c)} alt="" />}<h2>{c.name}</h2></div><div className="row"><Btn kind="quiet" onClick={() => setOpen({ kind: 'company', company: c })}>Rename</Btn><Btn kind="quiet" onClick={() => setOpen({ kind: 'remove', what: { path: `companies/${c.id}`, name: c.name, last: s.companies.length < 2, branches: c.branches } })}>Delete</Btn><Btn icon="plus" onClick={() => setOpen({ kind: 'new', company: c })}>Add branch</Btn></div></header>
      <ProfileInfo of={c} />
      <table className="list branchlist"><thead><tr><th>Branch</th><th>Ends on</th><th>Status</th><th>Employees</th><th>Logged in</th><th>Modules</th><th><span className="hidden">Renew</span></th></tr></thead><tbody>{c.branches.map(b => <tr key={b.id}><th scope="row"><button type="button" className="open-row" onClick={() => setOpen({ kind: 'branch', branch: b, company: c.name })}>{b.name}</button></th><td className="date" data-l="Ends on">{b.endsOn ? fullDay(b.endsOn) : '-'}</td><td className="stat"><BranchStatus b={b} /></td><td data-l="Employees">{b.used} of {b.limit}</td><td data-l="Logged in">{b.loggedIn} of {b.loginLimit}</td>
        <td data-l="Modules">{b.modules.length === ALL.length ? 'All' : MODULES.filter(m => b.modules.includes(m[0])).map(m => m[1]).join(', ') || '-'}</td><td className="act"><Btn onClick={() => setOpen({ kind: 'renew', branch: b, company: c.name })}>Renew</Btn></td></tr>)}</tbody></table></section>)}
    <Btn icon="plus" className="start" onClick={() => setOpen({ kind: 'new' })}>Add a company</Btn>
    <Payments key={paid} shop={s.id} />
    {open?.kind === 'renew' && <Renew branch={open.branch} shop={`${s.name}, ${open.company}`} onClose={close} onDone={async () => { setPaid(paid + 1); await reload(); }} />}
    {open?.kind === 'branch' && <EditBranch branch={open.branch} company={open.company} many={(s.companies.find(c => c.id === open.branch.company)?.branches.length ?? 1) > 1} onClose={close} onDone={reload} onDelete={last => setOpen({ kind: 'remove', what: { path: `branches/${open.branch.id}`, name: open.branch.name, firm: open.company, last, branches: [open.branch] } })} />}
    {open?.kind === 'new' && <NewBranch shop={s.id} company={open.company} onClose={close} onDone={reload} />}
    {open?.kind === 'details' && <Details shop={s} onClose={close} onDone={reload} />}
    {open?.kind === 'company' && <Rename shop={s.id} company={open.company} onClose={close} onDone={reload} />}
    {open?.kind === 'remove' && <Remove shop={s.id} what={open.what} onClose={close} onDone={reload} />}
    {open?.kind === 'delete' && <Delete shop={s} onClose={close} />}
    {open?.kind === 'ask' && open.what === 'password' && <Confirm icon="key" title="Reset the Owner password?" text={`${s.owner.name} is logged out at once and gets a new first password, shown to you on the next screen.`} yes="Reset password" busy={busy} onYes={reset} onClose={close} />}
    {open?.kind === 'ask' && open.what === 'suspended' && <Confirm title={`Suspend ${s.name}?`} text="Everyone is logged out at once and nobody can log in until you make it active again. All data stays, and nothing is deleted while it is suspended." yes="Suspend" busy={busy} onYes={() => status('suspended')} onClose={close} />}
    {open?.kind === 'ask' && open.what === 'archived' && <Confirm icon="layers" title={`Archive ${s.name}?`} text="Nobody can log in and it leaves the normal list. All data stays, and you can make it active again." yes="Archive" busy={busy} onYes={() => status('archived')} onClose={close} />}
    {secret && <Secret title="New Owner password" rows={secret} onClose={() => setSecret(undefined)} />}</>;
}
/** What the Owner added in Settings, Company profile or Branch profile. Only the filled details are shown. */
function ProfileInfo({ of: c }: { of: Profile }) {
  const place = [c.address, c.city, c.state, c.pin].filter(Boolean).join(', '), rows = ([['Contact person', c.contact], ['Mobile number', c.mobile], ['Second phone number', c.phone2], ['Email', c.email], ['Website', c.website], ['GST number', c.gst], ['Address', place]] as const).filter(r => r[1]);
  return rows.length ? <dl className="firminfo">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : null;
}
function LogoInput({ shop, done }: { shop: ShopDetail; done: () => Promise<void> }) {
  const say = useToast(), [error, setError] = useState<string>();
  if (shop.logo && shop.ownerLogo) return <span className="logopick set" title="Added by the Owner"><img src={logoUrl(shop)} alt="Logo" /></span>;
  return <div><LogoPick picture={shop.logo ? logoUrl(shop) : undefined} onError={setError} onPick={b => void api('PUT', `/shops/${shop.id}/logo`, b).then(async () => { setError(undefined); say('saved'); await done(); }, () => setError('server'))} /><ErrorNote code={error} /></div>;
}

function EditBranch({ branch: b, company, many, onClose, onDone, onDelete }: { branch: AdminBranch; company: string; many: boolean; onDelete: (last: boolean) => void; onClose: () => void; onDone: () => Promise<void> }) {
  const say = useToast(), { busy, error, save, setError } = useSave(), [name, setName] = useState(b.name), [modules, setModules] = useState(b.modules), [limit, setLimit] = useState(String(b.limit)), [logins, setLogins] = useState(String(b.loginLimit)), [everywhere, setEverywhere] = useState(false), [tried, setTried] = useState(false);
  const changed = name.trim() !== b.name || limit !== String(b.limit) || logins !== String(b.loginLimit) || modules.length !== b.modules.length || modules.some(m => !b.modules.includes(m)) || everywhere;
  const submit = () => { setTried(true); if (!name.trim() || !+limit || !+logins) return setError('check_form'); void save(async () => { await api('PUT', `/shops/${b.tenant}/branches/${b.id}`, { name, modules, staffLimit: +limit, loginLimit: +logins, everywhere }); say('saved'); await onDone(); onClose(); }); };
  return <Drawer title={b.name} sub={<>{company}<BranchStatus b={b} /></>} dirty={changed} onClose={onClose}><form noValidate onSubmit={onSubmit(submit)}>{b.profile && <ProfileInfo of={b.profile} />}<Field label="Branch name" value={name} maxLength={120} onChange={e => setName(e.target.value)} error={tried && !name.trim() ? 'Fill this in.' : undefined} />
    <ChoiceFields modules={modules} limit={limit} logins={logins} onModules={setModules} onLimit={setLimit} onLogins={setLogins} tried={tried} />{+limit > 0 && +limit < b.used && <p className="note warn">{count(b.used, 'employee')} already active here. Nobody is switched off, but nobody can be added until the number is below the limit.</p>}{+logins > 0 && +logins < b.loggedIn && <p className="note warn">{b.loggedIn} are logged in now. Nobody is logged out, but nobody new can log in until the number is below the limit.</p>}
    {b.modules.some(m => !modules.includes(m)) && <p className="note">A module that is switched off is hidden. Its data stays.</p>}
    {many && <Switch label={`Use for every branch of ${company}`} help="The limits and modules, not the name." checked={everywhere} onChange={setEverywhere} />}
    <ErrorNote code={error} /><footer><span className="left row"><Btn type="button" kind="quiet" icon="trash" onClick={() => onDelete(!many)}>Delete branch</Btn></span><Btn type="button" onClick={onClose}>Cancel</Btn><Btn kind="main" busy={busy} disabled={!changed}>Save changes</Btn></footer></form></Drawer>;
}
function NewBranch({ shop, company, onClose, onDone }: { shop: string; company?: { id: string; name: string }; onClose: () => void; onDone: () => Promise<void> }) {
  const say = useToast(), { busy, error, save, setError } = useSave(), [firm, setFirm] = useState(''), [name, setName] = useState(''), [p, setP] = useState(() => newPeriod()), [modules, setModules] = useState<Module[]>(ALL), [limit, setLimit] = useState('3'), [logins, setLogins] = useState('2'), [tried, setTried] = useState(false);
  const submit = () => { setTried(true); if (!name.trim() || !company && !firm.trim() || !+limit || !+logins) return setError('check_form'); if (badPeriod(p)) return setError('bad_dates'); void save(async () => { await post(`/shops/${shop}/branches`, { ...(company ? { companyId: company.id } : { company: firm }), name, subscription: p, modules, staffLimit: +limit, loginLimit: +logins }); say('saved'); await onDone(); onClose(); }); };
  return <Drawer title={company ? 'Add branch' : 'Add a company'} sub={company?.name} dirty={!!(name || firm)} onClose={onClose}><form noValidate onSubmit={onSubmit(submit)}>{!company && <Field label="Company name" value={firm} maxLength={120} onChange={e => setFirm(e.target.value)} error={tried && !firm.trim() ? 'Fill this in.' : undefined} />}
    <Field label={company ? 'Branch name' : 'First branch'} value={name} maxLength={120} onChange={e => setName(e.target.value)} error={tried && !name.trim() ? 'Fill this in.' : undefined} /><PeriodFields value={p} onChange={setP} /><ChoiceFields modules={modules} limit={limit} logins={logins} onModules={setModules} onLimit={setLimit} onLogins={setLogins} tried={tried} />
    <ErrorNote code={error} /><footer><Btn type="button" onClick={onClose}>Cancel</Btn><Btn kind="main" busy={busy}>Save branch</Btn></footer></form></Drawer>;
}
function Rename({ shop, company, onClose, onDone }: { shop: string; company: { id: string; name: string }; onClose: () => void; onDone: () => Promise<void> }) {
  const say = useToast(), [name, setName] = useState(company.name), { busy, error, save } = useSave();
  return <Drawer title="Rename company" sub={company.name} dirty={name !== company.name} onClose={onClose}><form noValidate onSubmit={onSubmit(() => { if (name.trim()) void save(async () => { await api('PUT', `/shops/${shop}/companies/${company.id}`, { name }); say('saved'); await onDone(); onClose(); }); })}><Field label="Company name" value={name} maxLength={120} onChange={e => setName(e.target.value)} error={name.trim() ? undefined : 'Fill this in.'} /><ErrorNote code={error} /><footer><Btn type="button" onClick={onClose}>Cancel</Btn><Btn kind="main" busy={busy} disabled={name.trim() === company.name}>Save changes</Btn></footer></form></Drawer>;
}
function Delete({ shop: s, onClose }: { shop: ShopDetail; onClose: () => void }) {
  const say = useToast(), [typed, setTyped] = useState(''), { busy, error, save } = useSave();
  return <Drawer title={`Delete ${s.name}`} onClose={onClose}><form noValidate onSubmit={onSubmit(() => void save(async () => { await post(`/shops/${s.id}/delete`, { shopId: typed }); say('deleted'); location.hash = 'shops'; }))}><p className="note bad"><b>This cannot be undone here.</b>All companies, branches, employees, customers, tasks, repairs, orders, pictures and payments of this jeweller are deleted. A copy of the database is saved on the server first.</p>
    <Field label={`Type the shop ID ${s.shopId} to delete`} value={typed} maxLength={20} autoComplete="off" onChange={e => setTyped(e.target.value.toUpperCase())} /><ErrorNote code={error} /><footer><Btn type="button" onClick={onClose}>Cancel</Btn><Btn kind="danger" busy={busy} disabled={typed.trim() !== s.shopId}>Delete for good</Btn></footer></form></Drawer>;
}
/** Deletes one branch or one company with all its data. */
function Remove({ shop, what: w, onClose, onDone }: { shop: string; what: Gone; onClose: () => void; onDone: () => Promise<void> }) {
  const say = useToast(), [typed, setTyped] = useState(''), { busy, error, save } = useSave(), staff = w.branches.reduce((n, b) => n + b.used, 0), inside = w.branches.reduce((n, b) => n + b.loggedIn, 0), same = (x: string) => x.trim().toLowerCase();
  if (w.last) return <Drawer title={`Delete ${w.name}`} sub={w.firm} onClose={onClose}><div className="content"><p className="note">{w.firm ? <><b>This is the only branch of {w.firm}</b>A company needs at least one branch. To remove it, use Delete beside the company name.</> : <><b>This is the only company of this jeweller</b>To remove everything, use More, Archive, and then More, Delete for good.</>}</p></div><footer><Btn onClick={onClose}>Close</Btn></footer></Drawer>;
  return <Drawer title={`Delete ${w.name}`} sub={w.firm} onClose={onClose}><form noValidate onSubmit={onSubmit(() => void save(async () => { await post(`/shops/${shop}/${w.path}/delete`, { name: typed }); say('deleted'); await onDone(); onClose(); }))}>
    <p className="note bad"><b>This cannot be undone here.</b>{w.firm ? `This branch with its ${staff ? count(staff, 'employee') : 'employees'}, inquiries, tasks, repairs, orders, pictures and voice updates is deleted. Customers who also came to another branch stay.` : `This company with ${w.branches.length === 1 ? 'its branch' : `all its ${w.branches.length} branches`} (${w.branches.map(b => b.name).join(', ')}), ${staff ? count(staff, 'employee') : 'employees'}, customers, products, karigars, inquiries, tasks, repairs, orders, pictures and logo is deleted.`}{inside > 0 && ` ${inside === 1 ? '1 person is' : `${inside} people are`} logged in now and will be logged out at once.`} A copy of the database is saved on the server first.</p>
    <Field label={`Type ${w.name} to delete`} value={typed} maxLength={120} autoComplete="off" onChange={e => setTyped(e.target.value)} /><ErrorNote code={error} /><footer><Btn type="button" onClick={onClose}>Cancel</Btn><Btn kind="danger" busy={busy} disabled={same(typed) !== same(w.name)}>Delete for good</Btn></footer></form></Drawer>;
}
