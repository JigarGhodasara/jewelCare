import { useState } from 'react';
import { api } from '../api.ts';
import { t } from '../words.ts';
import { fullDay } from '../time.ts';
import { Btn, ErrorNote, Field, Icon, onSubmit, useSave, useToast } from '../ui.tsx';
import { Area, Drawer, Status } from '../work.tsx';
import { Logo, Renew, count, stateOf, type AdminBranch, type ShopRow } from './parts.tsx';

/* Branches that have ended or end within 30 days, with everything needed to call and renew. Used by Jewellers and Renewals. */
export interface Due { b: AdminBranch; s: ShopRow; firm: string }
export const dueOf = (shops: ShopRow[]): Due[] => shops.filter(s => s.status === 'active').flatMap(s => s.branches.filter(b => stateOf(b) !== 'active').map(b => ({ b, s, firm: s.companies.find(c => c.id === b.company)!.name }))).sort((x, y) => x.b.endsOn! < y.b.endsOn! ? -1 : 1);

export function DueTable({ rows, reload, onRenewed }: { rows: Due[]; reload: () => Promise<unknown>; onRenewed?: () => void }) {
  const [open, setOpen] = useState<Due>();
  return <><table className="list due"><thead><tr><th>Branch</th><th>Company</th><th>Jeweller</th><th>Mobile number</th><th>Ends on</th><th>Status</th><th><span className="hidden">Renew</span></th></tr></thead><tbody>{rows.map(x => <tr key={x.b.id}><th scope="row">{x.b.name}</th><td data-l="Company">{x.firm}</td><td data-l="Jeweller"><a href={'#shops/' + x.s.id}>{x.s.name}</a><small>{x.s.shopId}</small></td>
      <td data-l="Mobile number"><Mobile shop={x.s} number={x.s.companies.find(c => c.id === x.b.company)?.mobile} reload={reload} /></td><td className="date" data-l="Ends on">{fullDay(x.b.endsOn!)}</td><td className="stat"><State b={x.b} /></td><td className="act"><Btn onClick={() => setOpen(x)}>Renew</Btn></td></tr>)}</tbody></table>
    {open && <Renew branch={open.b} shop={`${open.s.name}, ${open.firm}`} onClose={() => setOpen(undefined)} onDone={async () => { onRenewed?.(); await reload(); }} />}</>;
}
/** One plain word, and under it the detail. */
function State({ b }: { b: AdminBranch }) {
  const s = stateOf(b), n = b.daysLeft!;
  if (s === 'ended') return <><Status tone="late">Ended</Status><small>{b.cleared ? 'Data deleted' : `Data deletes ${fullDay(b.deleteOn!)}`}</small></>;
  return s === 'soon' ? <><Status tone="due">Ending soon</Status><small>{n === 0 ? 'Ends today' : `${count(n, 'day')} left`}</small></> : <Status tone="good">Active</Status>;
}
const RANK = { ended: 0, soon: 1, active: 2 }, FIRST = 5;
/** One line for every jeweller. The arrow opens its branches, those that need renewing first. Closed at first; a search opens what it finds. */
export function ShopTable({ shops, searching, reload }: { shops: ShopRow[]; searching: boolean; reload: () => Promise<unknown> }) {
  const [open, setOpen] = useState<Due>(), [all, setAll] = useState<string[]>([]), [chosen, setChosen] = useState<Record<string, boolean>>({});
  return <><table className="list shops"><colgroup><col /><col /><col /><col /><col /><col className="last" /></colgroup>{shops.map(s => {
      const rows = s.branches.map(b => ({ b, s, firm: s.companies.find(c => c.id === b.company)!.name })).sort((x, y) => RANK[stateOf(x.b)] - RANK[stateOf(y.b)] || (x.b.endsOn ?? '9').localeCompare(y.b.endsOn ?? '9')), few = all.includes(s.id) || rows.length <= FIRST + 1 ? rows : rows.slice(0, FIRST);
      const n = (state: string) => rows.filter(x => stateOf(x.b) === state).length, sums = ([['late', n('ended'), 'ended'], ['due', n('soon'), 'ending soon'], ['good', n('active'), 'active']] as const).filter(x => x[1]);
      const key = s.id + searching, shown = chosen[key] ?? searching;
      return <tbody key={s.id}><tr className="firmrow"><th scope="rowgroup" colSpan={6}><div><span className="person"><Logo shop={s} /><span><a href={'#shops/' + s.id}>{s.name}</a><small>{s.shopId}{!s.problem && `, ${count(rows.length, 'branch', 'branches')}`}</small></span></span>
          <span className="call"><Mobile shop={s} reload={reload} /></span><span className="tally">{s.problem ? <Status tone="late">Cannot be opened</Status> : s.status === 'active' ? sums.map(([tone, k, word]) => <Status key={word} tone={tone}>{k} {word}</Status>) : <Status tone="plain">{s.status === 'archived' ? 'Archived' : 'Suspended'}</Status>}</span>
          <button type="button" className="unfold" aria-expanded={shown} aria-label={`${shown ? 'Hide' : 'Show'} the branches of ${s.name}`} onClick={() => setChosen({ ...chosen, [key]: !shown })}><Icon name="down" /></button></div></th></tr>
        {shown && s.problem && <tr className="restrow"><td colSpan={6}>{t('shop_problem')}</td></tr>}
        {shown && !s.problem && <tr className="subhead"><th scope="col">Branch</th><th scope="col">Company</th><th scope="col">Employees</th><th scope="col">End date</th><th scope="col">Status</th><th scope="col"><span className="hidden">Renew</span></th></tr>}
        {shown && few.map(x => <tr key={x.b.id}><th scope="row">{x.b.name}</th><td data-l="Company">{x.firm}</td><td data-l="Employees">{x.b.used} of {x.b.limit}</td><td className="date" data-l="End date">{x.b.endsOn ? fullDay(x.b.endsOn) : 'No end date'}</td><td className="stat"><State b={x.b} /></td><td className="act">{s.status === 'active' ? <Btn onClick={() => setOpen(x)}>Renew</Btn> : <span className="nil">-</span>}</td></tr>)}
        {shown && few.length < rows.length && <tr className="restrow"><td colSpan={6}><button type="button" className="link" onClick={() => setAll([...all, s.id])}>Show all {rows.length} branches</button></td></tr>}</tbody>; })}</table>
    {open && <Renew branch={open.b} shop={`${open.s.name}, ${open.firm}`} onClose={() => setOpen(undefined)} onDone={reload} />}</>;
}
/** The number to call, with the contact person. When there is none yet, it can be added here. */
export function Mobile({ shop, number, reload }: { shop: ShopRow; /** The number of one company, when it has its own. */ number?: string | null; reload: () => Promise<unknown> }) {
  const [adding, setAdding] = useState(false), tel = number || shop.mobile;
  return <>{tel ? <a className="tel" href={'tel:+91' + tel}>{tel}</a> : <button type="button" className="link tel" onClick={() => setAdding(true)}>Add number</button>}{shop.contact && <small>{shop.contact}</small>}
    {adding && <Details shop={shop} onClose={() => setAdding(false)} onDone={reload} />}</>;
}
export function Details({ shop: s, onClose, onDone }: { shop: Pick<ShopRow, 'id' | 'shopId' | 'name' | 'contact' | 'mobile' | 'address'>; onClose: () => void; onDone: () => Promise<unknown> }) {
  const say = useToast(), start = { name: s.name, contact: s.contact ?? '', mobile: s.mobile ?? '', address: s.address ?? '' }, [f, setF] = useState(start), { busy, error, save, setError } = useSave(), changed = JSON.stringify(f) !== JSON.stringify(start);
  const submit = () => { if (!f.name.trim() || f.mobile && f.mobile.length !== 10) return setError('check_form'); void save(async () => { await api('PUT', '/shops/' + s.id, f); say('saved'); await onDone(); onClose(); }); };
  return <Drawer title="Shop details" sub={`Shop ID ${s.shopId}`} dirty={changed} onClose={onClose}><form noValidate onSubmit={onSubmit(submit)}><Field label="Jeweller name" value={f.name} maxLength={120} onChange={e => setF({ ...f, name: e.target.value })} error={f.name.trim() ? undefined : 'Fill this in.'} /><Field label="Contact person" value={f.contact} maxLength={80} onChange={e => setF({ ...f, contact: e.target.value })} />
    <Field label="Mobile number" inputMode="numeric" value={f.mobile} maxLength={10} onChange={e => setF({ ...f, mobile: e.target.value.replace(/\D/g, '') })} error={f.mobile && f.mobile.length !== 10 && error ? 'Enter 10 numbers.' : undefined} /><Area label="Address" value={f.address} maxLength={300} onChange={e => setF({ ...f, address: e.target.value })} />
    <ErrorNote code={error} /><footer><Btn type="button" onClick={onClose}>Cancel</Btn><Btn kind="main" busy={busy} disabled={!changed}>Save changes</Btn></footer></form></Drawer>;
}
