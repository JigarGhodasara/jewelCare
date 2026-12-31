import { useState } from 'react';
import { api, type Me } from '../api.ts';
import { Face, ProductDialog, useProducts, type Listed, type Product, type Products as All } from '../product.tsx';
import { Btn, Confirm, ErrorNote, Field, Icon, Pick, Waiting, onSubmit, useSave, useToast } from '../ui.tsx';
import { Cancel, Drawer, Status, Switch, WorkBtn, post, viewOnly } from '../work.tsx';
import { t } from '../words.ts';
import type { Place } from './Entry.tsx';

/* What the showroom sells. Only the Owner sees the lists of purities and categories. */
const TABS = ['products', 'purity', 'category'] as const; type Tab = (typeof TABS)[number];
export function Products({ me, place, sub }: { me: Me; place: Place; sub?: string }) {
  const { data, error, reload } = useProducts(place.company), owner = me.user.role === 'Owner', tab: Tab = owner && TABS.find(x => x === sub) || 'products';
  return <>{owner && <div className="bar"><nav className="tabs" aria-label={t('products')}>{TABS.map(x => <a key={x} href={x === 'products' ? '#products' : '#products/' + x} aria-current={x === tab ? 'page' : undefined}>{t(x)}</a>)}</nav></div>}
    {!data ? <Waiting error={error} retry={reload} /> : tab === 'products' ? <List me={me} place={place} data={data} reload={reload} /> : <Names key={tab} kind={tab} me={me} place={place} data={data} reload={reload} />}</>;
}
type Common = { me: Me; place: Place; data: All; reload: () => Promise<void> };
const State = ({ on }: { on: boolean }) => <Status tone={on ? 'good' : 'plain'}>{t(on ? 'active' : 'switchedOff')}</Status>;

function List({ me, place, data, reload }: Common) {
  const [find, setFind] = useState(''), [category, setCategory] = useState(''), [purity, setPurity] = useState(''), [open, setOpen] = useState<Product | 'new'>(), [most, setMost] = useState(50);
  const words = find.trim().toLowerCase().split(/\s+/), rows = data.products.filter(p => (!category || p.categoryId === category) && (!purity || p.purityId === purity) && words.every(w => `${p.name} ${p.category} ${p.purity}`.toLowerCase().includes(w))), all = data.products.length, off = viewOnly(me, place), may = data.can.edit && !off;
  const pick = (list: Listed[]) => [{ value: '', label: t('any') }, ...list.map(x => ({ value: x.id, label: x.name }))];
  const add = me.rights.products.includes('add') && <WorkBtn me={me} place={place} module="customers" kind="main" icon="plus" onClick={() => setOpen('new')}>{t('addProduct')}</WorkBtn>;
  return <><div className="lead-row"><div><h2>{!all ? t('noProducts') : rows.length !== all ? t('foundN', { n: rows.length }) : t(all === 1 ? 'oneProduct' : 'manyProducts', { n: all })}</h2></div><div className="actions">{add}</div></div>
    <section className="card flush prodlist">{all > 0 && <div className="tools" role="search"><label className="find"><span className="hidden">{t('searchProducts')}</span><Icon name="search" /><input type="search" maxLength={80} value={find} onChange={e => { setFind(e.target.value); setMost(50); }} placeholder={t('searchProducts')} /></label>
        <Pick label={t('category')} value={category} onChange={setCategory} options={pick(data.categories)} /><Pick label={t('purity')} value={purity} onChange={setPurity} options={pick(data.purities)} /></div>}
      {!rows.length ? <div className="none-yet"><i className="tile"><Icon name="products" /></i><h3>{t(all ? 'noSuchProduct' : 'noProducts')}</h3>{!all && <p>{t(add ? 'noProductsHelp' : 'askForProducts')}</p>}</div>
        : <table className="list"><thead><tr><th scope="col">{t('product')}</th><th scope="col">{t('category')}</th><th scope="col">{t('purity')}</th><th scope="col">{t('status')}</th></tr></thead><tbody>
          {rows.slice(0, most).map(p => <tr key={p.id} className={p.active ? undefined : 'off'}><th scope="row" className="c-name"><span className="pictured"><Face p={p} />{may || data.can.delete && !off ? <button type="button" className="open-row" onClick={() => setOpen(p)}>{p.name}</button> : p.name}</span></th><td className="c-kind">{p.category}</td><td className="c-pure">{p.purity}</td><td className="c-state"><State on={p.active} /></td></tr>)}</tbody></table>}
      {rows.length > most && <div className="morerow"><span className="help">{t('showing', { n: most, all: rows.length })}</span><Btn onClick={() => setMost(most + 50)}>{t('showMore')}</Btn></div>}</section>
    {open && <ProductDialog data={data} company={place.company} start={open === 'new' ? undefined : open} onClose={() => setOpen(undefined)} onSaved={reload} />}</>;
}

/** Purities or categories: the Owner adds, renames, switches off, or deletes one that no product uses. */
function Names({ kind, me, place, data, reload }: Common & { kind: 'purity' | 'category' }) {
  const list = kind === 'purity' ? data.purities : data.categories, [open, setOpen] = useState<Listed | 'new'>(), off = viewOnly(me, place);
  return <><div className="lead-row"><div><h2>{t(kind === 'purity' ? 'purityN' : 'categoryN', { n: list.length })}</h2><p>{t(kind === 'purity' ? 'purityHelp' : 'categoryHelp')}</p></div><div className="actions"><WorkBtn me={me} place={place} module="customers" kind="main" icon="plus" onClick={() => setOpen('new')}>{t(kind === 'purity' ? 'addPurity' : 'addCategory')}</WorkBtn></div></div>
    <section className="card flush prodlist">{!list.length ? <div className="none-yet"><i className="tile"><Icon name="products" /></i><h3>{t('nothingInList')}</h3></div>
      : <table className="list"><thead><tr><th scope="col">{t(kind)}</th><th scope="col">{t('products')}</th><th scope="col">{t('status')}</th></tr></thead><tbody>
        {list.map(x => <tr key={x.id} className={x.active ? undefined : 'off'}><th scope="row" className="c-name">{off ? x.name : <button type="button" className="open-row" onClick={() => setOpen(x)}>{x.name}</button>}</th><td className="c-kind">{!x.products ? <span className="nil">-</span> : t(x.products === 1 ? 'oneProduct' : 'manyProducts', { n: x.products })}</td><td className="c-state"><State on={x.active} /></td></tr>)}</tbody></table>}</section>
    {open && <NameDialog kind={kind} company={place.company} start={open === 'new' ? undefined : open} onClose={() => setOpen(undefined)} onSaved={reload} />}</>;
}
function NameDialog({ kind, company, start, onClose, onSaved }: { kind: 'purity' | 'category'; company: string; start?: Listed; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const path = kind === 'purity' ? '/purities' : '/categories', say = useToast(), { busy, error, setError, save } = useSave(), [name, setName] = useState(start?.name ?? ''), [active, setActive] = useState(start?.active ?? true), [tried, setTried] = useState(false), [removing, setRemoving] = useState(false), changed = name !== (start?.name ?? '') || active !== (start?.active ?? true);
  const send = () => { setTried(true); if (!name.trim()) return; void save(async () => { await (start ? api('PUT', `${path}/${start.id}`, { name, active }) : post(path, { company, name })); await onSaved(); say('saved'); onClose(); }); };
  const remove = () => void save(async () => { try { await post(`${path}/${start!.id}/remove`); await onSaved(); say('deleted'); onClose(); } finally { setRemoving(false); } });
  return <Drawer title={start ? start.name : t(kind === 'purity' ? 'addPurity' : 'addCategory')} dirty={changed && !busy} onClose={onClose}><form noValidate onSubmit={onSubmit(send)}>
    <Field label={t(kind)} placeholder={t(kind === 'purity' ? 'purityHint' : 'categoryHint')} value={name} onChange={e => { setName(e.target.value); setError(undefined); }} error={tried && !name.trim() ? t('required') : undefined} maxLength={40} autoComplete="off" data-first />
    {start && <Switch label={t('listOn')} help={t('listOnHelp')} checked={active} onChange={setActive} />}{start && start.products > 0 && <p className="help">{t('usedListHelp')}</p>}
    <footer>{start && !start.products && <Btn type="button" kind="danger" className="left" icon="trash" disabled={busy} onClick={() => setRemoving(true)}>{t('deleteWord')}</Btn>}<ErrorNote code={error} /><Cancel disabled={busy} onClick={onClose} /><Btn kind="main" busy={busy} disabled={!!start && !changed}>{t(start ? 'saveChanges' : 'add')}</Btn></footer></form>
    {removing && <Confirm icon="trash" title={t('deleteAsk', { name: start!.name })} text={t('deleteHelp')} yes={t('deleteWord')} busy={busy} onYes={remove} onClose={() => setRemoving(false)} />}</Drawer>;
}
