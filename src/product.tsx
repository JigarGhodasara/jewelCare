import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { api, type Shown } from './api.ts';
import { Btn, Confirm, ErrorNote, Field, Icon, Pick, onSubmit, useLoad, useSave, useToast } from './ui.tsx';
import { Cancel, Drawer, PhotoPicker, Switch, post } from './work.tsx';
import { t } from './words.ts';
import './product.css';

/* The product list of a company, choosing products in an inquiry, and adding one without leaving the form. */
export interface Product extends Shown { categoryId: string; purityId: string; active: boolean; /** Was shown in an inquiry, so it cannot be deleted. */ used: boolean }
export interface Listed { id: string; name: string; active: boolean; products: number }
export interface Products { can: Record<'add' | 'edit' | 'delete' | 'lists', boolean>; products: Product[]; categories: Listed[]; purities: Listed[] }
export const useProducts = (company: string) => useLoad<Products>(`/products?company=${company}`);
/** The small picture of a product, or the product sign when it has none. */
export const Face = ({ p }: { p: { photo?: string | null } }) => <i className="face">{p.photo ? <img src={'/api/v1/tenant/photos/' + p.photo} alt="" loading="lazy" /> : <Icon name="products" />}</i>;
export const kindOf = (p: Shown) => `${p.category}, ${p.purity}`;

/** Adds or changes a product. It can open on top of the inquiry, so it is put outside of that form. */
export function ProductDialog({ data, company, start, name = '', onClose, onSaved }: { data: Products; company: string; start?: Product; name?: string; onClose: () => void; onSaved: (p?: Shown) => Promise<unknown> | void }) {
  const only = (list: Listed[]) => { const on = list.filter(x => x.active); return on.length === 1 ? on[0]!.id : ''; };
  const [first] = useState(() => ({ name: start?.name ?? name, categoryId: start?.categoryId ?? only(data.categories), purityId: start?.purityId ?? only(data.purities), active: start?.active ?? true, photos: start?.photo ? [start.photo] : [] as string[] })), [f, setF] = useState(first), set = (change: Partial<typeof f>) => { setF(old => ({ ...old, ...change })); setError(undefined); };
  const say = useToast(), { busy, error, setError, save } = useSave(), [tried, setTried] = useState(false), [removing, setRemoving] = useState(false), changed = JSON.stringify(f) !== JSON.stringify(first);
  const send = () => { setTried(true); if (!f.name.trim() || !f.categoryId || !f.purityId) return; void save(async () => { const { active, ...rest } = f, made = start ? (await api('PUT', '/products/' + start.id, f), undefined) : await post<Shown>('/products', { company, ...rest }); await onSaved(made); say(start ? 'saved' : 'productAdded'); onClose(); }); };
  const remove = () => void save(async () => { try { await post(`/products/${start!.id}/remove`); await onSaved(); say('productRemoved'); onClose(); } finally { setRemoving(false); } });
  const choice = (label: 'category' | 'purity', list: Listed[], value: string, onChange: (id: string) => void) => <div className="field"><b>{t(label)}</b><Pick bare label={t(label)} value={value} onChange={onChange} options={[...(value ? [] : [{ value: '', label: t('chooseWord') }]), ...list.filter(x => x.active || x.id === start?.[`${label}Id`]).map(x => ({ value: x.id, label: x.name }))]} />{tried && !value && <p className="error">{t('chooseOne')}</p>}</div>;
  return createPortal(<Drawer title={t(start ? 'editProduct' : 'addProduct')} dirty={changed && !busy} onClose={onClose}><form noValidate onSubmit={e => { e.stopPropagation(); onSubmit(send)(e); }}>
    <Field label={t('productName')} placeholder={t('productHint')} value={f.name} onChange={e => set({ name: e.target.value })} error={tried && !f.name.trim() ? t('required') : undefined} maxLength={80} autoComplete="off" data-first />
    <div className="two">{choice('category', data.categories, f.categoryId, categoryId => set({ categoryId }))}{choice('purity', data.purities, f.purityId, purityId => set({ purityId }))}</div>
    <PhotoPicker label={t('productPhoto')} ids={f.photos} most={1} size={800} onChange={photos => set({ photos })} />
    {start && <Switch label={t('productOn')} help={t('productOnHelp')} checked={f.active} onChange={active => set({ active })} />}
    {start?.used && data.can.delete && <p className="help">{t('usedHelp')}</p>}
    <footer>{start && !start.used && data.can.delete && <Btn type="button" kind="danger" className="left" icon="trash" disabled={busy} onClick={() => setRemoving(true)}>{t('deleteWord')}</Btn>}<ErrorNote code={error} /><Cancel disabled={busy} onClick={onClose} /><Btn kind="main" busy={busy} disabled={!!start && !changed}>{t(start ? 'saveChanges' : 'addProduct')}</Btn></footer></form>
    {removing && <Confirm icon="trash" title={t('deleteAsk', { name: start!.name })} text={t('deleteHelp')} yes={t('deleteWord')} busy={busy} onYes={remove} onClose={() => setRemoving(false)} />}</Drawer>, document.body);
}

/** A dropdown with search. Several products can be chosen, and the list stays open until it is left. */
export function ProductPick({ company, label, value, onChange, old = [], one = false, error: wrong }: { company: string; label: string; value: Shown[]; onChange: (p: Shown[]) => void; /** Only one can be chosen, and the next choice takes its place. */ one?: boolean; error?: string; /** What an inquiry from before the product list holds. */ old?: { label: string; remove: () => void }[] }) {
  const id = useId(), { data, error, reload } = useProducts(company), [typed, setTyped] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0), [adding, setAdding] = useState(false), box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  const words = typed.trim().toLowerCase().split(/\s+/), offered = data?.products.filter(p => p.active) ?? [], found = offered.filter(p => words.every(w => `${p.name} ${p.category} ${p.purity}`.toLowerCase().includes(w))), last = found.length + (data?.can.add ? 1 : 0);
  const has = (p: Shown) => value.some(x => x.id === p.id), toggle = ({ id, name, category, purity, photo }: Shown) => { if (one) { onChange([{ id, name, category, purity, photo }]); setOpen(false); } else onChange(value.some(x => x.id === id) ? value.filter(x => x.id !== id) : [...value, { id, name, category, purity, photo }]); setTyped(''); setAt(0); input.current?.focus(); };
  const go = (n: number) => { setAt(n); document.getElementById(`${id}-${n}`)?.scrollIntoView({ block: 'nearest' }); };
  const choose = (n: number) => { if (n < found.length) toggle(found[n]!); else if (n < last) { setOpen(false); setAdding(true); } };
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) return setOpen(true); if (last) go((at + (e.key === 'ArrowDown' ? 1 : last - 1)) % last); }
    else if (e.key === 'Enter') { e.preventDefault(); if (open) choose(at); else setOpen(true); }
    else if (e.key === 'Backspace' && !typed && value.length && !one) onChange(value.slice(0, -1));
  };
  const pictured = data?.products.some(p => p.photo), photoOf = (id: string) => data?.products.find(p => p.id === id)?.photo;
  const chip = (key: string, name: string, small: string, remove: () => void) => <li key={key}>{photoOf(key) && <Face p={{ photo: photoOf(key) }} />}<span><b>{name}</b>{small && <small>{small}</small>}</span>{!one && <button type="button" aria-label={t('takeOut', { name })} onClick={remove}><Icon name="close" /></button>}</li>;
  const option = (n: number) => ({ id: `${id}-${n}`, role: 'option' as const, onMouseEnter: () => setAt(n), onClick: () => choose(n), 'data-at': n === at || undefined });
  return <div className="field productpick" ref={box} onBlur={e => { if (!box.current?.contains(e.relatedTarget)) setOpen(false); }}><label htmlFor={id}>{label}</label>
    {value.length + old.length > 0 && <ul className="prodchips">{old.map(o => chip(o.label, o.label, '', o.remove))}{value.map(p => chip(p.id, p.name, p.category ? kindOf(p) : p.purity, () => onChange(value.filter(x => x.id !== p.id))))}</ul>}
    <div className="input with drop"><Icon name="search" /><input ref={input} id={id} type="text" role="combobox" aria-expanded={open} aria-invalid={!!wrong || undefined} aria-controls={open ? id + 'l' : undefined} aria-autocomplete="list" aria-activedescendant={open && last ? `${id}-${at}` : undefined}
      value={typed} maxLength={80} autoComplete="off" placeholder={t(one ? value.length ? 'chooseOther' : 'chooseProduct' : value.length ? 'chooseMore' : 'chooseProducts')} onChange={e => { setTyped(e.target.value); setAt(0); setOpen(true); }} onClick={() => setOpen(true)} onKeyDown={keys} />
      <button type="button" tabIndex={-1} aria-label={t(open ? 'close' : 'chooseProducts')} onMouseDown={e => e.preventDefault()} onClick={() => { setOpen(!open); input.current?.focus(); }}><Icon name="down" /></button></div>
    {open && <div className="foundbox prodfound" onMouseDown={e => e.preventDefault()}>{error ? <ErrorNote code={error} /> : data && !found.length && <p>{t(offered.length ? 'noSuchProduct' : 'noProducts')}{!offered.length && !data.can.add && <>. {t('askForProducts')}</>}</p>}
      <ul role="listbox" id={id + 'l'} aria-label={label} aria-multiselectable={!one}>{found.map((p, n) => <li key={p.id} {...option(n)} aria-selected={has(p)}>{!one && <i className="tick">{has(p) && <Icon name="check" />}</i>}{pictured && <Face p={p} />}<span><b>{p.name}</b><small>{kindOf(p)}</small></span>{one && has(p) && <Icon name="check" />}</li>)}
        {data?.can.add && <li className="addnew" {...option(found.length)} aria-selected={false}><i className="tile"><Icon name="plus" /></i><span><b>{t('addProduct')}</b>{typed.trim() && !found.length && <small>{typed.trim()}</small>}</span></li>}</ul>{!one && found.length > 0 && <div className="pickdone"><span>{t(value.length === 1 ? 'oneChosen' : 'nChosen', { n: value.length })}</span><button type="button" className="btn" onClick={() => setOpen(false)}>{t('doneWord')}</button></div>}</div>}{wrong && <p className="error">{wrong}</p>}
    {adding && data && <ProductDialog data={data} company={company} name={typed.trim()} onClose={() => { setAdding(false); input.current?.focus(); }} onSaved={async p => { await reload(); if (p) toggle(p); }} />}</div>;
}
