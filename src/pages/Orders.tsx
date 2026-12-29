import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api, type Maker, type MakerKind, type Me, type Order, type OrderStage, type OrderStep, type Person, type Shown } from '../api.ts';
import { addDays, day, money, today, when } from '../time.ts';
import { Btn, Confirm, ErrorNote, Field, Icon, Pick, Waiting, onSubmit, useLoad, useSave, useToast } from '../ui.tsx';
import { DateField } from '../calendar.tsx';
import { CustomerPick } from '../customer.tsx';
import { ProductPick } from '../product.tsx';
import { Area, Buttons, Drawer, PhotoPicker, Photos, Sort, Status, Switch, branchesOf, post, showProblem, useLive, usePeople, where, type Tone, WorkBtn } from '../work.tsx';
import { t, type Key } from '../words.ts';
import type { Place } from './Entry.tsx';
import { SlipPaper, Weight, daysLate, grams, itemName, okWeight, slipDay, slipTime } from './Repairs.tsx';
import './orders.css';

const OPEN = ['send', 'maker', 'verify', 'purchase', 'hallmark', 'call', 'deliver'] as const; type OpenStage = (typeof OPEN)[number];
/** The eight steps. A stage is the step to do next, so a new order is already on step 2. */
const STEP: Record<OrderStage, number> = { send: 2, maker: 3, verify: 4, purchase: 5, hallmark: 6, call: 7, deliver: 8, delivered: 9, cancelled: 0 };
const small = (d: string) => day(d).replace(/^To|^Ye/, w => w.toLowerCase()), purityOf = (o: Order) => o.purityNote ?? t(`purity.${o.purity}`), weightOf = (o: Order) => o.weightMade === null ? t('about', { n: grams(o.weight) }) : grams(o.weightMade);
/** The word and colour of an order. A late one always says what is late. */
export function orderStatus(o: Order): [Tone, string] {
  const now = today();
  if (o.stage === 'delivered') return ['good', t('delivered')]; if (o.stage === 'cancelled') return ['plain', t('cancelled')];
  if (o.deliverOn < now) { const n = daysLate(o.deliverOn); return ['late', t(n === 1 ? 'dayLate' : 'daysLate', { n })]; }
  if (o.stage === 'maker' && o.makerDue && o.makerDue < now) return ['late', t('makerLate')]; if (o.stage === 'call' && o.callOn && o.callOn < now) return ['late', t('callLate')];
  if (o.deliverOn === now) return ['due', t('dueToday')]; if (o.stage === 'maker' && o.makerDue === now) return ['due', t('backToday')]; if (o.stage === 'send') return ['due', t('sendToday')];
  return ['good', t('onTime')];
}

/* ---------- The page ---------- */
type View = 'open' | 'late' | 'closed'; type SortKey = 'number' | 'name' | 'deliver';
interface List { counts: Record<View | 'due' | 'orders', number>; stages: Record<OpenStage, number>; orders: Order[]; more: boolean }
export function Orders({ me, place }: { me: Me; place: Place }) {
  const [view, setView] = useState<View>('open'), [stage, setStage] = useState<OpenStage | ''>(''), [who, setWho] = useState(''), [text, setText] = useState(''), [find, setFind] = useState(''), [sort, setSort] = useState<[SortKey, boolean]>(['deliver', false]), [page, setPage] = useState(0);
  const [open, setOpen] = useState<string>(), [adding, setAdding] = useState(false), [makers, setMakers] = useState(false), team = me.scope === 'team', { data: people = [] } = usePeople(place, 'orders');
  useEffect(() => { const id = setTimeout(() => { setFind(text.trim()); setPage(0); }, 250); return () => clearTimeout(id); }, [text]);
  const down = view === 'closed' && sort[0] === 'deliver' ? !sort[1] : sort[1], query = `${where(place)}&view=${view}${stage && '&stage=' + stage}${who && '&who=' + who}${find && '&find=' + encodeURIComponent(find)}&sort=${sort[0]}${down ? '&down=1' : ''}`;
  const list = useLoad<List>(`/orders?${query}&page=${page}`), [last, setLast] = useState<List>(); useEffect(() => { if (list.data) setLast(list.data); }, [list.data]); // the old rows stay until the new ones arrive
  const data = list.data ?? (list.error ? undefined : last); useLive(list.reload);
  const show = (v: View, s: OpenStage | '' = '') => { setView(v); setStage(s); setPage(0); }, head = (k: SortKey, label: Key) => <Sort k={k} now={sort[0]} down={down} onSort={k => { setSort([k, k === sort[0] ? !sort[1] : false]); setPage(0); }}>{t(label)}</Sort>;
  const n = data?.counts.orders ?? 0, items = data?.counts.open ?? 0, asked = !!(find || who || stage);
  return <><div className="lead-row"><div><h2>{data && [n ? t(n === 1 ? 'oneOrder' : 'manyOrders', { n }) : t('noOpenOrders'), items > n && t('nItems', { n: items }), data.counts.late > 0 && t('nLate', { n: data.counts.late }), data.counts.due > 0 && t('nDeliverToday', { n: data.counts.due })].filter(Boolean).join(', ')}</h2></div>
      <div className="actions">{team && me.rights.orders.includes('edit') && <WorkBtn me={me} place={place} module="orders" icon="staff" onClick={() => setMakers(true)}>{t('makers')}</WorkBtn>}{me.rights.orders.includes('add') && <WorkBtn me={me} place={place} module="orders" kind="main" icon="plus" onClick={() => setAdding(true)}>{t('newOrder')}</WorkBtn>}</div></div>
    {!data ? <Waiting error={list.error} retry={list.reload} /> : <>
      <div className="card stages seven" role="group" aria-label={t('stage')}>{OPEN.map(s => <button key={s} type="button" aria-pressed={stage === s} className={data.stages[s] ? '' : 'none'} onClick={() => stage === s ? show('open') : show('open', s)}><b>{data.stages[s]}</b><span>{t(`ostage.${s}`)}</span></button>)}</div>
      <section className="card flush repairs">
        <div className="bar"><div className="filters" role="group" aria-label={t('status')}>{(['open', 'late', 'closed'] as const).map(v => <button key={v} type="button" className={v === 'late' && data.counts.late ? 'alarm' : ''} aria-pressed={view === v} onClick={() => show(v)}>{t(`repairs.${v}`)}<b>{data.counts[v]}</b></button>)}</div>
          <div className="tools" role="search"><label className="find"><span className="hidden">{t('searchOrders')}</span><Icon name="search" /><input type="search" maxLength={80} value={text} onChange={e => setText(e.target.value)} placeholder={t('searchOrders')} /></label>
            {team && people.length > 1 && <Pick end label={t('employee')} value={who} onChange={v => { setWho(v); setPage(0); }} options={[{ value: '', label: t('any') }, ...people.map(p => ({ value: p.id, label: p.name }))]} />}{(text || who || stage) && <button type="button" className="link" onClick={() => { setText(''); setWho(''); show(view); }}>{t('clearFilters')}</button>}
            {team && data.orders.length > 0 && <a className="btn file" href={`/api/v1/tenant/orders-file?${query}`} download>{t('exportExcel')}</a>}</div></div>
        {!data.orders.length ? <div className="none-yet"><i className="tile"><Icon name="orders" /></i><h3>{t(asked ? 'noOrdersMatch' : view === 'open' ? 'noOpenOrders' : view === 'late' ? 'noLateOrders' : 'noClosedOrders')}</h3>{!asked && view === 'open' && me.rights.orders.includes('add') && branchesOf(me, place, 'orders').length > 0 && <p>{t('noOrdersHelp')}</p>}</div>
          : <table className="list rlist"><thead><tr>{head('number', 'order')}{head('name', 'customer')}<th scope="col">{t('stage')}</th><th scope="col">{t('employee')}</th><th scope="col">{t('weight')}</th>{head('deliver', 'delivery')}<th scope="col">{t('status')}</th></tr></thead><tbody>
            {data.orders.map(o => { const [tone, word] = orderStatus(o); return <tr key={o.id}><th scope="row" className="no"><button type="button" className="open-row" onClick={() => setOpen(o.id)}>{o.number}</button><small className="extra-line">{itemName(o)}</small></th>
              <td className="cust"><b>{o.name}</b><small>{o.mobile}</small></td><td className="stg">{t(`ostage.${o.stage}`)}{o.stage === 'maker' && o.maker && <small>{o.maker.name}</small>}</td><td className="has">{o.who.name}</td><td className="wt">{weightOf(o)}</td><td className="pro">{day(o.deliverOn)}</td><td className="stat"><Status tone={tone}>{word}</Status></td></tr>; })}</tbody></table>}
        {(page > 0 || data.more) && <div className="morerow"><Btn disabled={!page} onClick={() => setPage(page - 1)}>{t('pageBack')}</Btn><span className="help">{t('pageOnly', { n: page + 1 })}</span><Btn disabled={!data.more} onClick={() => setPage(page + 1)}>{t('pageNext')}</Btn></div>}</section></>}
    {adding && <OrderForm me={me} place={place} onClose={() => setAdding(false)} onDone={async id => { show('open'); await list.reload(); setOpen(id); }} />}
    {open && <OrderDrawer key={open} id={open} me={me} place={place} onClose={() => setOpen(undefined)} onChanged={list.reload} />}
    {makers && <Makers company={place.company} onClose={() => setMakers(false)} onChanged={list.reload} />}</>;
}

/* ---------- Take an order, or correct its details ---------- */
interface Piece { key: number; product: Shown; weight: string; size: string; details: string; photos: string[] }
const MOST = 20;
/** A new order can have several products, each with its own weight, size, design and photo. A saved product is corrected on its own. */
function OrderForm({ me, place, order: o, onClose, onDone }: { me: Me; place: Place; order?: Full; onClose: () => void; onDone: (id: string) => Promise<unknown> }) {
  const say = useToast(), { busy, error, save } = useSave(), [tried, setTried] = useState(false), places = branchesOf(me, place, 'orders'), [branch, setBranch] = useState(o?.branch ?? places[0]!.id), { data: people = [] } = usePeople({ company: place.company, branch }, 'orders'), keys = useRef(1);
  // An order from before the product list has only a kind of item, which is shown until a product is chosen.
  const [start] = useState(() => ({ pieces: o ? [{ key: 0, product: { id: o.product ?? '', name: itemName(o), category: '', purity: purityOf(o) }, weight: String(o.weight), size: o.size ?? '', details: o.details ?? '', photos: o.photos }] : [] as Piece[], customer: o?.customer ?? null, deliverOn: o?.deliverOn ?? '', advance: o?.advance == null ? '' : String(o.advance), userId: o?.who.id ?? me.user.id, billNo: o?.billNo ?? '', huid: o?.huid ?? '' }));
  const [f, setF] = useState(start), set = (change: Partial<typeof f>) => setF(old => ({ ...old, ...change })), put = (key: number, change: Partial<Piece>) => setF(old => ({ ...old, pieces: old.pieces.map(p => p.key === key ? { ...p, ...change } : p) }));
  const fresh = (product: Shown): Piece => ({ key: keys.current++, product, weight: '', size: '', details: '', photos: [] }), chosen = f.pieces.map(p => p.product).filter((p, i, all) => all.findIndex(x => x.id === p.id) === i);
  const choose = (list: Shown[]) => { if (o) return put(0, { product: list[0]! }); set({ pieces: [...f.pieces.filter(p => list.some(x => x.id === p.product.id)), ...list.filter(x => !chosen.some(c => c.id === x.id)).map(fresh)].slice(0, MOST) }); };
  const again = (p: Piece) => { const at = f.pieces.indexOf(p) + 1; set({ pieces: [...f.pieces.slice(0, at), fresh(p.product), ...f.pieces.slice(at)] }); };
  const problems = { customer: !f.customer, products: !f.pieces.length, weight: f.pieces.some(p => !okWeight(p.weight)), deliverOn: !f.deliverOn, advance: !/^(\d{1,10}(\.\d{0,2})?)?$/.test(f.advance), billNo: !!o?.billNo && !f.billNo.trim() };
  const bad = (k: keyof typeof problems, key: Key) => tried && problems[k] ? t(key) : undefined;
  const submit = () => { setTried(true); if (Object.values(problems).some(Boolean)) return void showProblem(); void save(async () => {
    const body = { customerId: f.customer!.id, deliverOn: f.deliverOn, advance: f.advance ? Number(f.advance) : null, userId: f.userId }, pieces = f.pieces.map(({ key: _, product, weight, ...rest }) => ({ ...rest, productId: product.id, weight: Number(weight) }));
    if (o) { const { productId, ...piece } = pieces[0]!; await api('PUT', '/orders/' + o.id, { ...body, ...piece, billNo: f.billNo, huid: f.huid, ...(productId ? { productId } : { item: o.item, itemNote: o.itemNote ?? '', purity: o.purity, purityNote: o.purityNote ?? '' }) }); await onDone(o.id); say('saved'); onClose(); }
    else { const { id } = await post<{ id: string }>('/orders', { ...body, products: pieces, company: place.company, branch }); onClose(); say('orderSaved'); await onDone(id); }
  }); };
  // The person who follows it is always in the list, even when they work somewhere else now.
  const choices: Person[] = [me.user, ...(o ? [o.who] : []), ...people].filter((p, i, all) => all.findIndex(x => x.id === p.id) === i);
  const inputs = (p: Piece) => <><div className="two"><Weight label={t('weightAbout')} value={p.weight} onChange={weight => put(p.key, { weight })} error={tried && !okWeight(p.weight) ? t('need_weight') : undefined} /><Field label={t('sizeOptional')} value={p.size} onChange={e => put(p.key, { size: e.target.value })} maxLength={40} autoComplete="off" /></div>
    <Area label={t('designDetails')} value={p.details} rows={2} maxLength={500} onChange={e => put(p.key, { details: e.target.value })} /><PhotoPicker label={t('designPhoto')} ids={p.photos} onChange={photos => put(p.key, { photos })} /></>;
  return <Drawer title={o ? t('editRepair', { n: o.number }) : t('newOrder')} dirty={JSON.stringify(f) !== JSON.stringify(start) && !busy} onClose={onClose}><form noValidate onSubmit={onSubmit(submit)}>
    {places.length > 1 && !o && <div className="field"><b>{t('branch')}</b><Pick bare label={t('branch')} value={branch} onChange={b => { setBranch(b); set({ userId: me.user.id }); }} options={places.map(b => ({ value: b.id, label: b.name, icon: 'pin' as const }))} /></div>}
    <CustomerPick called me={me} company={place.company} branch={branch} label={t('customer')} value={f.customer} onChange={customer => set({ customer })} error={bad('customer', 'chooseCustomer')} />
    <ProductPick one={!!o} company={place.company} label={t(o ? 'product' : 'products')} value={chosen} onChange={choose} error={bad('products', o ? 'chooseProductError' : 'chooseProductsError')} />
    {o ? f.pieces.map(p => <div key={p.key} className="plainpiece">{inputs(p)}</div>) : f.pieces.length > 0 && <ol className="pieces">{f.pieces.map((p, i) => <li key={p.key}><header><span><b>{f.pieces.length > 1 && `${i + 1}. `}{p.product.name}</b><small>{p.product.category}, {p.product.purity}</small></span>
      {f.pieces.length < MOST && <button type="button" className="link" onClick={() => again(p)}>{t('oneMoreOf')}</button>}<button type="button" className="takeout" aria-label={t('takeOut', { name: p.product.name })} onClick={() => set({ pieces: f.pieces.filter(x => x !== p) })}><Icon name="close" /></button></header>{inputs(p)}</li>)}</ol>}
    <div className="two"><DateField label={t('deliveryDate')} min={today()} value={f.deliverOn} onChange={deliverOn => set({ deliverOn })} error={bad('deliverOn', 'chooseDate')} /><Field label={t('advanceOptional')} value={f.advance} onChange={e => set({ advance: e.target.value.replace(/[^\d.]/g, '') })} help={t(o?.line ? 'advanceWhole' : 'advanceHelp')} error={bad('advance', 'invalid')} inputMode="decimal" maxLength={13} autoComplete="off" /></div>
    {(o?.billNo || o?.huid) && <div className="two">{o.billNo && <Field label={t('billNumber')} value={f.billNo} onChange={e => set({ billNo: e.target.value })} error={bad('billNo', 'need_bill')} maxLength={40} autoComplete="off" />}{o.huid && <Field label={t('huid')} value={f.huid} onChange={e => set({ huid: e.target.value.toUpperCase() })} maxLength={100} autoComplete="off" />}</div>}
    {me.rights.orders.includes('assign') && <div className="field"><b>{t('whoFollowsOrder')}</b><Pick bare label={t('whoFollowsOrder')} value={f.userId} onChange={userId => set({ userId })} options={choices.map(p => ({ value: p.id, label: p.id === me.user.id ? `${p.name} (${t('me')})` : p.name }))} /></div>}
    <footer><ErrorNote code={error} /><Btn type="button" disabled={busy} onClick={onClose}>{t('cancel')}</Btn><Btn kind="main" busy={busy}>{t(o ? 'saveChanges' : 'saveOrder')}</Btn></footer></form></Drawer>;
}

/* ---------- One order ---------- */
type Full = Order & { photos: string[]; steps: OrderStep[]; /** The other products of the same order. */ others: (Order & { photo: string | null; mayOpen: boolean })[] };
const NEXT = { send: 'send', maker: 'receive', verify: 'verify', purchase: 'purchase', hallmark: 'hallmark', call: 'call', deliver: 'deliver' } as const;
/** One order: where it is, what was asked for, and only the next step this person may do. */
export function OrderDrawer({ id, ...rest }: { id: string; me: Me; place: Place; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const [now, setNow] = useState(id); return <OneProduct key={now} id={now} {...rest} onOpen={setNow} />;
}
function OneProduct({ id, me, place, onClose, onChanged, onOpen }: { onOpen: (id: string) => void;  id: string; me: Me; place: Place; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const say = useToast(), { data: o, error, reload } = useLoad<Full>('/orders/' + id), [mode, setMode] = useState<'' | 'edit' | 'cancel'>(''), [dirty, setDirty] = useState(false), [slip, setSlip] = useState(false), [leaving, setLeaving] = useState('');
  if (!o) return <Drawer title={t('order')} onClose={onClose}><div className="content"><Waiting error={error} retry={reload} /></div></Drawer>;
  if (mode === 'edit') return <OrderForm me={me} place={place} order={o} onClose={() => setMode('')} onDone={async () => { await Promise.all([reload(), onChanged()]); }} />;
  const [tone, word] = orderStatus(o), step = STEP[o.stage], isOpen = step > 0 && step < 9, next = isOpen ? NEXT[o.stage as OpenStage] : undefined, shop = me.companies.find(c => c.id === place.company)!;
  const done = async () => { await Promise.all([reload(), onChanged()]); say('saved'); setDirty(false); onClose(); }, missed = () => void reload();
  const all = [o, ...o.others].sort((x, y) => x.line - y.line), live = all.filter(x => x.stage !== 'cancelled'), nameOf = (x: Order) => x.itemNote ?? itemName(x).toLowerCase();
  const ready = o.stage === 'call' || o.stage === 'deliver', message = t(ready ? 'waOrderReady' : 'waOrderTaken', { name: o.name, item: ready || !live.length ? nameOf(o) : live.map(nameOf).join(', '), number: ready ? o.number : o.orderNo, date: day(o.deliverOn), shop: shop.name });
  const pieces = o.others.length ? live.length ? live : all : [o], oneDay = pieces.every(x => x.deliverOn === pieces[0]!.deliverOn); // one slip for the whole order
  const facts: [Key, string | null | false][] = [['design', o.details], ['approxWeight', o.weightMade !== null && grams(o.weight)], ['actualWeight', o.weightMade !== null && grams(o.weightMade)], ['advance', o.advance !== null && money(o.advance)], ['billNumber', o.billNo], ['huid', o.huid]];
  const stepInfo = (s: OrderStep) => [s.who, s.weight !== null && grams(s.weight), s.dueOn && t(s.step === 'sent' ? 'dueBack' : 'callOnDay', { day: small(s.dueOn) })].filter(Boolean).join(', '), acting = mode === 'cancel' || !!next && o.can[next];
  const journey = <section className="journey"><h3>{t('journey')}</h3><ol>{o.steps.map(s => <li key={s.id} className={s.step === 'returned' || s.step === 'cancelled' ? 'bad' : ''}><div><b>{t(`did.order.${s.step}`, { maker: s.maker ?? '' })}</b><time>{when(s.at)}</time></div><small>{stepInfo(s)}</small>{s.note && <p className="words">{s.note}</p>}{s.photos.length > 0 && <Photos ids={s.photos} />}</li>)}</ol></section>;
  const family = o.others.length > 0 && <section className="past family"><h3>{t('alsoInOrder', { n: o.orderNo })}<span>{o.others.length}</span></h3><ul>{o.others.map(x => { const [tone, word] = orderStatus(x), inside = <><span><b>{itemName(x)}</b><small>{[x.number, purityOf(x), t(`ostage.${x.stage}`)].join(', ')}</small></span><Status tone={tone}>{word}</Status></>; return <li key={x.id}>{x.mayOpen ? <button type="button" onClick={() => dirty ? setLeaving(x.id) : onOpen(x.id)}>{inside}</button> : <div>{inside}</div>}</li>; })}</ul></section>;
  const more = <span className="left row">{o.can.cancel && <Btn type="button" kind="quiet" onClick={() => setMode('cancel')}>{t(o.line ? 'cancelProduct' : 'cancelOrder')}</Btn>}{o.can.edit && <Btn type="button" onClick={() => setMode('edit')}>{t('edit')}</Btn>}</span>;
  return <Drawer title={o.number} sub={<><Status tone={tone}>{word}</Status>{o.name}{isOpen && `, ${t('deliveryOn', { day: small(o.deliverOn) })}`}</>} dirty={dirty} onClose={onClose}>
    <div className="content repair">
      {isOpen && <div className="way eight"><div className="track" aria-hidden="true">{[1, 2, 3, 4, 5, 6, 7, 8].map(n => <i key={n} className={n < step ? 'done' : n === step ? 'now' : ''} />)}</div><p><b>{t(`ostage.${o.stage}`)}</b><span>{t('stepOf8', { n: step })}</span></p></div>}
      <div className="piece">{o.photos[0] && <a href={'/api/v1/tenant/photos/' + o.photos[0]} target="_blank" rel="noreferrer"><img src={'/api/v1/tenant/photos/' + o.photos[0]} alt={t('designPhoto')} /></a>}<div><b>{itemName(o)}</b><p>{[purityOf(o), weightOf(o), o.size && `${t('size')} ${o.size}`].filter(Boolean).join(', ')}</p>{o.maker && <p>{t('makerIs', { name: o.maker.name })}{o.stage === 'maker' && o.makerDue && `, ${t('returnsOn', { day: small(o.makerDue) })}`}</p>}{o.stage === 'hallmark' && o.markSent && <p>{t('markSentOn', { day: small(o.markSent) })}</p>}</div></div>
      {o.photos.length > 1 && <Photos ids={o.photos.slice(1)} />}
      {o.stage === 'send' && o.reason && <p className="note bad"><b>{t('orderReturned')}</b><span className="words">{o.reason}</span></p>}{o.stage === 'cancelled' && <p className="note bad"><b>{t('cancelled')}</b><span className="words">{o.reason}</span></p>}
      {facts.some(([, v]) => v) && <dl className="facts">{facts.map(([k, v]) => v && <div key={k}><dt>{t(k)}</dt><dd>{v}</dd></div>)}</dl>}
      <div className="tools3"><a className="btn" href={'tel:+91' + o.mobile}><Icon name="phone" />{t('callBtn')}</a><a className="btn" href={`https://wa.me/91${o.mobile}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" onClick={() => { if (o.can.edit) void post(`/orders/${id}/message`, {}).then(reload, () => {}); }}><Icon name="chat" />WhatsApp</a><Btn icon="slip" onClick={() => setSlip(true)}>{t('slip')}</Btn></div>
      {family}{!acting && journey}
    </div>
    {mode === 'cancel' ? <CancelForm id={id} word={o.line ? 'cancelProduct' : 'cancelOrder'} onBack={() => { setMode(''); setDirty(false); }} onDirty={setDirty} onDone={done} onMissed={missed} />
      : next && o.can[next] ? <StepForm key={o.stage + !!o.markSent} o={o} place={place} shop={shop.name} onDirty={setDirty} onDone={done} onMissed={missed} onShared={reload} after={journey} more={more} />
      : isOpen && <footer>{o.can.edit ? more : null}{o.stage === 'verify' && o.can.edit && <p className="help grow">{t('waitsForVerify')}</p>}</footer>}
    {slip && <SlipPaper title={t('orderSlip')} number={pieces.length > 1 ? o.orderNo : o.number} name={o.name} shop={shop.name} branch={shop.branches.find(b => b.id === o.branch)?.name ?? ''} photos={pieces.length > 1 ? all.filter(x => pieces.includes(x)).flatMap(x => (x.id === o.id ? o.photos[0] : o.others.find(y => y.id === x.id)?.photo) ?? []) : o.photos.slice(0, 1)} note={t('orderSlipNote')} onDone={() => setSlip(false)}
      rows={([['takenOn', slipTime(o.createdAt)], ['customer', o.name], ['mobile', o.mobile],
        ...(pieces.length > 1 ? pieces.map((x, i) => ['itemNo', [itemName(x), purityOf(x), weightOf(x), x.size && `${t('size')} ${x.size}`, x.details, x.huid && `${t('huid')} ${x.huid}`, !oneDay && t('deliveryOn', { day: slipDay(x.deliverOn) })].filter(Boolean).join(', '), i + 1])
          : [['item', o.itemNote && o.item !== 'other' ? `${t(`item.${o.item}`)}, ${o.itemNote}` : itemName(o)], ['purity', purityOf(o)], ['weight', weightOf(o)], ['size', o.size], ['design', o.details], ['huid', o.huid]]),
        ['deliveryDate', oneDay ? slipDay(o.deliverOn) : null], ['advance', o.advance === null ? null : money(o.advance)], ['takenBy', o.steps.find(s => s.step === 'taken')?.who ?? o.who.name]] as [Key, string | null, number?][]).filter((r): r is [Key, string, number?] => !!r[1])} />}
    {leaving && <Confirm icon="alert" title={t('leaveTitle')} text={t('leaveHelp')} yes={t('leaveYes')} no={t('stay')} onYes={() => onOpen(leaving)} onClose={() => setLeaving('')} />}</Drawer>;
}

/** Opens WhatsApp for the maker. A phone can send the photo with the text; a computer can only open the text. */
function Share({ o, maker, shop, onShared }: { o: Full; maker: Contact; shop: string; onShared: () => Promise<unknown> }) {
  const phone = matchMedia('(pointer: coarse)').matches && !!navigator.canShare, [files, setFiles] = useState<File[]>([]);
  useEffect(() => { let off = false; if (phone) void Promise.all(o.photos.map(async (id, i) => { const b = await (await fetch('/api/v1/tenant/photos/' + id)).blob(); return new File([b], `${o.number}-${i + 1}.${b.type.split('/')[1]}`, { type: b.type }); })).then(f => { if (!off && navigator.canShare({ files: f })) setFiles(f); }, () => {}); return () => { off = true; }; }, [phone, o]);
  const text = [t('waMaker', { number: o.number, shop }), `${t('item')}: ${itemName(o)}`, `${t('purity')}: ${purityOf(o)}`, `${t('weight')}: ${t('about', { n: grams(o.weight) }).toLowerCase()}`, o.size && `${t('size')}: ${o.size}`, o.details && `${t('design')}: ${o.details}`, `${t('deliveryDate')}: ${slipDay(o.deliverOn)}`].filter(Boolean).join('\n');
  const seen = () => void post(`/orders/${o.id}/message`, { makerId: maker.id }).then(onShared, () => {}), label = <><Icon name="chat" />{t('shareWith', { name: maker.name })}</>;
  return <div className="share">{files.length ? <button type="button" className="btn" onClick={() => { void navigator.share({ files, text }).then(seen, () => {}); }}>{label}</button> : <a className="btn" href={`https://wa.me/${maker.mobile ? '91' + maker.mobile : ''}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" onClick={seen}>{label}</a>}<p className="help">{t(files.length ? 'shareHelpPhone' : 'shareHelp')}</p></div>;
}
type Contact = { id: string; name: string; mobile: string | null };

/** The form for the next step, with what happened before below it. */
function StepForm({ o, place, shop, more, after, onDirty, onDone, onMissed, onShared }: { o: Full; place: Place; shop: string; more: ReactNode; after: ReactNode; onDirty: (d: boolean) => void; onDone: () => Promise<void>; onMissed: () => void; onShared: () => Promise<unknown> }) {
  const { busy, error, save } = useSave(), [tried, setTried] = useState(false), [ask, setAsk] = useState(false), s = o.stage as OpenStage;
  const [start] = useState(() => ({ makerId: o.maker?.id ?? '', dueOn: '', weight: '', note: '', photos: [] as string[], result: '', on: addDays(today(), 1), billNo: '', huid: '' })), [f, setF] = useState(start), set = (change: Partial<typeof f>) => setF(old => ({ ...old, ...change }));
  const changed = JSON.stringify(f) !== JSON.stringify(start); useEffect(() => { onDirty(changed && !busy); }, [changed, busy, onDirty]);
  const list = useLoad<Maker[]>(`/makers?company=${place.company}`), active = (list.data ?? []).filter(m => m.active), maker = active.find(m => m.id === f.makerId), reasonFor = s === 'verify' && f.result === 'no' || s === 'hallmark' && f.result === 'skip';
  const problems = { maker: s === 'send' && !maker, weight: s === 'maker' && !okWeight(f.weight), result: (s === 'verify' || s === 'hallmark' || s === 'call') && !f.result, reason: reasonFor && !f.note.trim(), bill: s === 'purchase' && !f.billNo.trim(), huid: s === 'hallmark' && f.result === 'back' && !/^[A-Z0-9]{6}([\s,]+[A-Z0-9]{6})*$/.test(f.huid.trim()), on: s === 'call' && f.result === 'later' && !f.on };
  const send = () => { setTried(true); if (Object.values(problems).some(Boolean)) return void showProblem(); void save(async () => {
    const note = f.note, body = { send: { makerId: f.makerId, dueOn: f.dueOn || null, note }, maker: { weight: Number(f.weight), note, photos: f.photos }, verify: { ok: f.result === 'yes', reason: note }, purchase: { billNo: f.billNo }, hallmark: { result: f.result, huid: f.result === 'back' ? f.huid : '', reason: note }, call: { result: f.result, on: f.result === 'later' ? f.on : null, note }, deliver: { note } }[s];
    try { await post(`/orders/${o.id}/${NEXT[s]}`, body); } catch (e) { onMissed(); throw e; } await onDone();
  }); };
  const note = <Field label={t('noteOptional')} value={f.note} onChange={e => set({ note: e.target.value })} maxLength={300} autoComplete="off" />, why = (label: Key) => <Field label={t(label)} value={f.note} onChange={e => set({ note: e.target.value })} error={tried && problems.reason ? t('need_note') : undefined} maxLength={300} autoComplete="off" />;
  const choose = (label: Key, look: string, options: [string, Key][]) => <Buttons look={look} label={t(label)} options={options.map(([value, k]) => ({ value, label: t(k) }))} value={f.result ? [f.result] : []} onChange={([result]) => set({ result })} error={tried && problems.result ? t('chooseOne') : undefined} />;
  return <form className="stepform" noValidate onSubmit={onSubmit(send)}><h3>{t(`odo.${s}`)}</h3>
    {s === 'send' && <><div className="field"><b>{t('whoMakes')}</b>{active.length > 0 && <Pick bare label={t('whoMakes')} value={maker?.id ?? ''} onChange={makerId => set({ makerId })} options={[...(maker ? [] : [{ value: '', label: t('chooseMaker') }]), ...active.map(m => ({ value: m.id, label: m.name, help: [t(m.kind), m.mobile].filter(Boolean).join(', ') }))]} />}{list.data && !active.length && !ask && <p className="help">{t('noMakers')}</p>}{tried && problems.maker && <p className="error">{t('chooseMaker')}</p>}
        {ask ? <NewMaker company={place.company} onClose={() => setAsk(false)} onAdded={async id => { await list.reload(); set({ makerId: id }); setAsk(false); }} /> : <button type="button" className="link" onClick={() => setAsk(true)}>{t('addMaker')}</button>}</div>
      {maker && <Share o={o} maker={maker} shop={shop} onShared={onShared} />}
      <div className="two"><DateField label={t('backBy')} min={today()} value={f.dueOn} onChange={dueOn => set({ dueOn })} />{note}</div></>}
    {s === 'maker' && <><div className="two"><Weight label={t('actualWeightG')} value={f.weight} onChange={weight => set({ weight })} error={tried && problems.weight ? t('need_weight') : undefined} />{note}</div><PhotoPicker label={t('photoReceived')} ids={f.photos} onChange={photos => set({ photos })} />{o.maker && <Share o={o} maker={o.maker} shop={shop} onShared={onShared} />}</>}
    {s === 'verify' && <>{choose('matchesOrder', 'two-big', [['yes', 'matchYes'], ['no', 'matchNo']])}{f.result === 'no' ? why('whatIsWrong') : f.result && note}</>}
    {s === 'purchase' && <Field label={t('billNumber')} value={f.billNo} onChange={e => set({ billNo: e.target.value })} help={t('billHelp')} error={tried && problems.bill ? t('need_bill') : undefined} maxLength={40} autoComplete="off" />}
    {s === 'hallmark' && <>{o.markSent ? choose('markResult', 'two-big', [['back', 'markBack'], ['skip', 'markNone']]) : choose('whatNow', 'two-big', [['sent', 'markSend'], ['skip', 'markSkip']])}
      {f.result === 'back' && <Field label={t('huid')} value={f.huid} onChange={e => set({ huid: e.target.value.toUpperCase() })} help={t('huidHelp')} error={tried && problems.huid ? t('bad_huid') : undefined} maxLength={100} autoCapitalize="characters" autoComplete="off" />}{f.result === 'skip' ? why('whySkip') : f.result === 'sent' && note}</>}
    {s === 'call' && <>{choose('customerSaid', 'three', [['informed', 'informed'], ['no_answer', 'noAnswer'], ['later', 'callLater']])}{f.result === 'later' && <DateField label={t('callOn')} min={today()} value={f.on} onChange={on => set({ on })} error={tried && problems.on ? t('need_date') : undefined} />}{f.result && note}</>}
    {s === 'deliver' && note}
    {after}<footer>{more}<ErrorNote code={error} /><Btn kind="main" busy={busy}>{t(`oact.${s}`)}</Btn></footer></form>;
}
function CancelForm({ id, word, onBack, onDirty, onDone, onMissed }: { id: string; word: Key; onBack: () => void; onDirty: (d: boolean) => void; onDone: () => Promise<void>; onMissed: () => void }) {
  const { busy, error, save } = useSave(), [tried, setTried] = useState(false), [reason, setReason] = useState(''); useEffect(() => { onDirty(!!reason && !busy); }, [reason, busy, onDirty]);
  const send = () => { setTried(true); if (!reason.trim()) return void showProblem(); void save(async () => { try { await post(`/orders/${id}/cancel`, { reason }); } catch (e) { onMissed(); throw e; } await onDone(); }); };
  return <form className="stepform" noValidate onSubmit={onSubmit(send)}><h3>{t(word)}</h3><Area label={t('whyCancel')} value={reason} rows={2} maxLength={300} autoFocus onChange={e => setReason(e.target.value)} error={tried && !reason.trim() ? t('need_note') : undefined} />
    <footer><ErrorNote code={error} /><Btn type="button" disabled={busy} onClick={onBack}>{t('goBack')}</Btn><Btn kind="danger" busy={busy}>{t(word)}</Btn></footer></form>;
}

/* ---------- Makers ---------- */
const okMobile = (m: string) => /^(\d{10})?$/.test(m);
function NewMaker({ company, onAdded, onClose }: { company: string; onAdded: (id: string) => Promise<void>; onClose: () => void }) {
  const { busy, error, save } = useSave(), [kind, setKind] = useState<MakerKind>('karigar'), [name, setName] = useState(''), [mobile, setMobile] = useState(''), [tried, setTried] = useState(false);
  const add = () => { setTried(true); if (!name.trim() || !okMobile(mobile)) return; void save(async () => { const { id } = await post<{ id: string }>('/makers', { company, kind, name, mobile }); await onAdded(id); }); };
  // Not a form of its own, because it can be inside one.
  return <div className="newkarigar" onKeyDown={e => { const x = e.target as HTMLInputElement; if (e.key === 'Enter' && x.tagName === 'INPUT') { e.preventDefault(); if (x.type !== 'radio') add(); } }}><Buttons<MakerKind> look="two-big" label={t('karigarOrSupplier')} options={(['karigar', 'supplier'] as const).map(value => ({ value, label: t(value) }))} value={[kind]} onChange={([k]) => setKind(k!)} />
    <div className="two"><Field label={t('makerName')} value={name} onChange={e => setName(e.target.value)} error={tried && !name.trim() ? t('required') : undefined} maxLength={80} autoFocus autoComplete="off" /><Field label={t('mobileOptional')} value={mobile} onChange={e => setMobile(e.target.value.replace(/\D/g, ''))} error={tried && !okMobile(mobile) ? t('mobile10') : undefined} type="tel" inputMode="numeric" maxLength={10} autoComplete="off" /></div>
    <ErrorNote code={error} /><div className="row end"><Btn type="button" disabled={busy} onClick={onClose}>{t('cancel')}</Btn><Btn type="button" kind="main" busy={busy} onClick={add}>{t('add')}</Btn></div></div>;
}
function Makers({ company, onClose, onChanged }: { company: string; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const say = useToast(), { data, error, reload } = useLoad<Maker[]>(`/makers?company=${company}`), [adding, setAdding] = useState(false), [edit, setEdit] = useState<Maker>(), { busy, error: problem, setError, save } = useSave();
  const store = () => { if (!edit!.name.trim() || !okMobile(edit!.mobile ?? '')) return setError('invalid'); void save(async () => { await api('PUT', '/makers/' + edit!.id, { kind: edit!.kind, name: edit!.name, mobile: edit!.mobile ?? '', active: edit!.active }); await Promise.all([reload(), onChanged()]); say('saved'); setEdit(undefined); }); };
  return <Drawer title={t('makers')} sub={t('makersHelp')} dirty={!!edit && !busy && JSON.stringify(edit) !== JSON.stringify(data?.find(m => m.id === edit.id))} onClose={onClose}><div className="content">
    {adding ? <NewMaker company={company} onClose={() => setAdding(false)} onAdded={async () => { await reload(); setAdding(false); say('saved'); }} /> : <div><Btn icon="plus" onClick={() => setAdding(true)}>{t('addMaker')}</Btn></div>}
    {!data ? <Waiting error={error} retry={reload} /> : !data.length ? !adding && <p className="help">{t('noMakers')}</p> : <ul className="karigars">{data.map(m => edit?.id === m.id ? <li key={m.id} className="editing"><div className="two"><Field label={t('makerName')} value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} maxLength={80} autoComplete="off" /><Field label={t('mobileOptional')} value={edit.mobile ?? ''} onChange={e => setEdit({ ...edit, mobile: e.target.value.replace(/\D/g, '') })} type="tel" inputMode="numeric" maxLength={10} autoComplete="off" /></div>
        <Switch label={t('makerOn')} help={t('karigarOnHelp')} checked={edit.active} onChange={active => setEdit({ ...edit, active })} /><ErrorNote code={problem} /><div className="row end"><Btn disabled={busy} onClick={() => { setEdit(undefined); setError(undefined); }}>{t('cancel')}</Btn><Btn kind="main" busy={busy} onClick={store}>{t('save')}</Btn></div></li>
      : <li key={m.id}><span><b>{m.name}</b><small>{[t(m.kind), m.mobile, m.items ? t(m.items === 1 ? 'hasOneOrder' : 'hasOrdersN', { n: m.items }) : t('hasNoOrders')].filter(Boolean).join(', ')}</small></span>{!m.active && <Status tone="plain">{t('switchedOff')}</Status>}<Btn aria-label={`${t('edit')}: ${m.name}`} disabled={!!edit} onClick={() => setEdit(m)}>{t('edit')}</Btn></li>)}</ul>}</div></Drawer>;
}
