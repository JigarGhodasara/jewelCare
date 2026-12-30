import { useState } from 'react';
import { api, type Maker, type Me } from '../api.ts';
import { okMobile } from '../karigar.tsx';
import { Btn, Confirm, ErrorNote, Field, Icon, Waiting, onSubmit, useLoad, useSave, useToast } from '../ui.tsx';
import { Drawer, Status, Switch, WorkBtn, branchesOf, post, useLive } from '../work.tsx';
import { t, type Key } from '../words.ts';
import type { Place } from './Entry.tsx';
import '../product.css';

/* The karigars of the company, one list for Repairs and Orders. */
export function Karigars({ me, place }: { me: Me; place: Place }) {
  const { data, error, reload } = useLoad<Maker[]>(`/makers?company=${place.company}`), [find, setFind] = useState(''), [open, setOpen] = useState<Maker | 'new'>(); useLive(reload);
  const module = branchesOf(me, place, 'repairs').length ? 'repairs' : 'orders', off = !branchesOf(me, place, module).length, areas = (['repairs', 'orders'] as const).filter(a => me.companies.find(c => c.id === place.company)!.branches.some(b => b.modules.includes(a)));
  const words = find.trim().toLowerCase(), all = data?.length ?? 0, rows = (data ?? []).filter(m => `${m.name} ${m.mobile ?? ''}`.toLowerCase().includes(words)), nil = <span className="nil">-</span>;
  return <><div className="lead-row"><div><h2>{data && (!all ? t('noKarigarsYet') : rows.length !== all ? t('foundN', { n: rows.length }) : t(all === 1 ? 'oneKarigar' : 'manyKarigars', { n: all }))}</h2></div><div className="actions"><WorkBtn me={me} place={place} module={module} kind="main" icon="plus" onClick={() => setOpen('new')}>{t('addKarigar')}</WorkBtn></div></div>
    {!data ? <Waiting error={error} retry={reload} /> : <section className="card flush prodlist karlist">{all > 0 && <div className="tools" role="search"><label className="find"><span className="hidden">{t('searchKarigars')}</span><Icon name="search" /><input type="search" maxLength={80} value={find} onChange={e => setFind(e.target.value)} placeholder={t('searchKarigars')} /></label></div>}
      {!rows.length ? <div className="none-yet"><i className="tile"><Icon name="karigars" /></i><h3>{t(all ? 'noSuchKarigar' : 'noKarigarsYet')}</h3>{!all && <p>{t('noKarigarsHelp')}</p>}</div>
        : <table className="list"><thead><tr><th scope="col">{t('nameWord')}</th><th scope="col">{t('mobile')}</th>{areas.map(a => <th key={a} scope="col">{t(a === 'repairs' ? 'repairsWithThem' : 'ordersWithThem')}</th>)}<th scope="col">{t('status')}</th></tr></thead><tbody>
          {rows.map(m => <tr key={m.id} className={m.active ? undefined : 'off'}><th scope="row" className="c-name">{off ? m.name : <button type="button" className="open-row" onClick={() => setOpen(m)}>{m.name}</button>}{m.kind === 'supplier' && <small className="extra-line">{t('supplier')}</small>}</th><td className="c-kind">{m.mobile ?? nil}</td>
            {areas.map(a => <td key={a} className={'c-held ' + a} data-l={t(a)}>{m[a] || nil}</td>)}<td className="c-state"><Status tone={m.active ? 'good' : 'plain'}>{t(m.active ? 'active' : 'switchedOff')}</Status></td></tr>)}</tbody></table>}</section>}
    {open && <KarigarDialog company={place.company} start={open === 'new' ? undefined : open} onClose={() => setOpen(undefined)} onSaved={reload} />}</>;
}

/** Add, correct, switch off, or delete one who never had an item. */
function KarigarDialog({ company, start, onClose, onSaved }: { company: string; start?: Maker; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const say = useToast(), { busy, error, setError, save } = useSave(), [f, setF] = useState({ name: start?.name ?? '', mobile: start?.mobile ?? '', active: start?.active ?? true }), [tried, setTried] = useState(false), [removing, setRemoving] = useState(false);
  const set = (change: Partial<typeof f>) => { setF(old => ({ ...old, ...change })); setError(undefined); }, changed = f.name !== (start?.name ?? '') || f.mobile !== (start?.mobile ?? '') || f.active !== (start?.active ?? true), kind = start?.kind ?? 'karigar';
  const send = () => { setTried(true); if (!f.name.trim() || !okMobile(f.mobile)) return; void save(async () => { await (start ? api('PUT', '/makers/' + start.id, { kind, ...f }) : post('/makers', { company, kind, name: f.name, mobile: f.mobile })); await onSaved(); say('saved'); onClose(); }); };
  const remove = () => void save(async () => { try { await post(`/makers/${start!.id}/remove`, { kind }); await onSaved(); say('deleted'); onClose(); } finally { setRemoving(false); } });
  return <Drawer title={start ? start.name : t('addKarigar')} dirty={changed && !busy} onClose={onClose}><form noValidate onSubmit={onSubmit(send)}>
    <Field label={t('karigarName')} value={f.name} onChange={e => set({ name: e.target.value })} error={tried && !f.name.trim() ? t('required') : undefined} maxLength={80} autoComplete="off" data-first />
    <Field label={t('mobileOptional')} value={f.mobile} onChange={e => set({ mobile: e.target.value.replace(/\D/g, '') })} error={tried && !okMobile(f.mobile) ? t('mobile10') : undefined} type="tel" inputMode="numeric" maxLength={10} autoComplete="off" />
    {start && <Switch label={t('karigarOn')} help={t('karigarOnHelp')} checked={f.active} onChange={active => set({ active })} />}{start?.used && <p className="help">{t('usedKarigarHelp')}</p>}
    <footer>{start && !start.used && <Btn type="button" kind="danger" className="left" icon="trash" disabled={busy} onClick={() => setRemoving(true)}>{t('deleteWord')}</Btn>}<ErrorNote code={error} /><Btn type="button" disabled={busy} onClick={onClose}>{t('cancel')}</Btn><Btn kind="main" busy={busy} disabled={!!start && !changed}>{t(start ? 'saveChanges' : 'addKarigar' as Key)}</Btn></footer></form>
    {removing && <Confirm icon="trash" title={t('deleteAsk', { name: start!.name })} text={t('deleteHelp')} yes={t('deleteWord')} busy={busy} onYes={remove} onClose={() => setRemoving(false)} />}</Drawer>;
}
