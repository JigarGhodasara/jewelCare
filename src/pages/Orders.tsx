import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api, type Me, type Order, type OrderStage, type OrderStep, type Person, type Shown } from '../api.ts';
import { day, dayOf, money, small, today, when } from '../time.ts';
import { FourSteps, KarigarPick } from '../karigar.tsx';
import { Btn, ErrorNote, Field, Icon, Pick, Waiting, onSubmit, useLoad, useSave, useToast } from '../ui.tsx';
import { DateField } from '../calendar.tsx';
import { CustomerPick } from '../customer.tsx';
import { ProductPick } from '../product.tsx';
import { Area, Cancel, Drawer, LeaveBtn, LeaveLink, PhotoPicker, Photos, Sort, Status, branchesOf, post, showProblem, useLive, usePeople, where, withMe, type Tone, WorkBtn } from '../work.tsx';
import { t, type Key } from '../words.ts';
import type { Place } from './Entry.tsx';
import { SlipItems, SlipMaker, SlipPaper, slipDay } from '../Slip.tsx';
import { Weight, daysLate, grams, itemName, okWeight } from './Repairs.tsx';
import './orders.css';

const OPEN = ['send', 'maker', 'deliver'] as const; type OpenStage = (typeof OPEN)[number];
/** The four steps. A stage is the step to do next, so a new order is already on step 2. */
const STEP: Record<OrderStage, number> = { send: 2, maker: 3, deliver: 4, delivered: 5, cancelled: 0 }, STEPS: Key[] = ['way.entry', 'way.sent', 'way.received', 'way.delivered'];
/** Together it is still "about" while one of them is not made yet. */
const slipSum = (all: Order[]) => { const n = grams(Math.round(all.reduce((n, x) => n + (x.weightMade ?? x.weight), 0) * 1000) / 1000); return all.some(x => x.weightMade === null) ? t('about', { n }) : n; };
const purityOf = (o: Order) => o.purityNote ?? t(`purity.${o.purity}`), weightOf = (o: Order) => o.weightMade === null ? t('about', { n: grams(o.weight) }) : grams(o.weightMade);
/** The word and colour of an order. A late one always says what is late. */
export function orderStatus(o: Order): [Tone, string] {
  const now = today();
  if (o.stage === 'delivered') return ['good', t('delivered')]; if (o.stage === 'cancelled') return ['plain', t('cancelled')];
  if (o.deliverOn < now) { const n = daysLate(o.deliverOn); return ['late', t(n === 1 ? 'dayLate' : 'daysLate', { n })]; }
  if (o.stage === 'maker' && o.makerDue && o.makerDue < now) return ['late', t('makerLate')];
  if (o.deliverOn === now) return ['due', t('dueToday')]; if (o.stage === 'maker' && o.makerDue === now) return ['due', t('backToday')]; if (o.stage === 'send') return ['due', t('sendToday')];
  return ['good', t('onTime')];
}

/** The button in the list opens the next step at once, for those who may do it. */
const BTN = { send: 'sendBtn', maker: 'receiveBtn', deliver: 'deliverBtn' } as const, nextOf = (o: Order) => o.stage in NEXT && o.can[NEXT[o.stage as OpenStage]];

/* ---------- The page ---------- */
/** One row of tabs: all orders, or those at one step. */
const TABS = ['', ...OPEN, 'delivered'] as const; type Tab = (typeof TABS)[number]; type SortKey = 'number' | 'name' | 'deliver';
interface List { counts: Record<'all' | 'open' | 'late' | 'due' | 'orders', number>; stages: Record<Exclude<Tab, ''>, number>; orders: Order[]; more: boolean }
export function Orders({ me, place }: { me: Me; place: Place }) {
  const [stage, setStage] = useState<Tab>(''), [who, setWho] = useState(''), [text, setText] = useState(''), [find, setFind] = useState(''), [sort, setSort] = useState<[SortKey, boolean]>(['deliver', false]), [page, setPage] = useState(0);
  const [open, setOpen] = useState<string>(), [adding, setAdding] = useState(false), team = me.scope === 'team', { data: people = [] } = usePeople(place, 'orders');
  useEffect(() => { const id = setTimeout(() => { setFind(text.trim()); setPage(0); }, 250); return () => clearTimeout(id); }, [text]);
  const down = stage === 'delivered' && sort[0] === 'deliver' ? !sort[1] : sort[1], query = `${where(place)}&view=${!stage ? 'all' : stage === 'delivered' ? 'closed' : 'open'}${stage && '&stage=' + stage}${who && '&who=' + who}${find && '&find=' + encodeURIComponent(find)}&sort=${sort[0]}${down ? '&down=1' : ''}`;
  const list = useLoad<List>(`/orders?${query}&page=${page}`), [last, setLast] = useState<List>(); useEffect(() => { if (list.data) setLast(list.data); }, [list.data]); // the old rows stay until the new ones arrive
  const data = list.data ?? (list.error ? undefined : last); useLive(list.reload);
  const show = (s: Tab) => { setStage(s); setPage(0); }, head = (k: SortKey, label: Key) => <Sort k={k} now={sort[0]} down={down} onSort={k => { setSort([k, k === sort[0] ? !sort[1] : false]); setPage(0); }}>{t(label)}</Sort>;
  const n = data?.counts.orders ?? 0, items = data?.counts.open ?? 0, asked = !!(find || who), acts = !!data?.orders.some(nextOf);
  return <><div className="lead-row"><div><h2>{data && [n ? t(n === 1 ? 'oneOrder' : 'manyOrders', { n }) : t('noOpenOrders'), items > n && t('nItems', { n: items }), data.counts.late > 0 && t('nLate', { n: data.counts.late }), data.counts.due > 0 && t('nDeliverToday', { n: data.counts.due })].filter(Boolean).join(', ')}</h2></div>
      <div className="actions">{me.rights.orders.includes('add') && <WorkBtn me={me} place={place} module="orders" kind="main" icon="plus" onClick={() => setAdding(true)}>{t('newOrder')}</WorkBtn>}</div></div>
    {!data ? <Waiting error={list.error} retry={list.reload} /> : <>
      <section className="card flush repairs ordertabs">
        <div className="bar"><div className="filters" role="group" aria-label={t('stage')}>{TABS.map(s => <button key={s} type="button" aria-pressed={stage === s} onClick={() => show(s)}>{t(s ? `ostage.${s}` : 'all')}<b>{s ? data.stages[s] : data.counts.all}</b></button>)}</div>
          <div className="tools" role="search"><label className="find"><span className="hidden">{t('searchOrders')}</span><Icon name="search" /><input type="search" maxLength={80} value={text} onChange={e => setText(e.target.value)} placeholder={t('searchOrders')} /></label>
            {team && withMe(me, people).length > 1 && <Pick end label={t('employee')} value={who} onChange={v => { setWho(v); setPage(0); }} options={[{ value: '', label: t('any') }, ...withMe(me, people)]} />}{(text || who) && <button type="button" className="link" onClick={() => { setText(''); setWho(''); setPage(0); }}>{t('clearFilters')}</button>}
            {team && data.orders.length > 0 && <a className="btn file" href={`/api/v1/tenant/orders-file?${query}`} download>{t('exportExcel')}</a>}</div></div>
        {!data.orders.length ? <div className="none-yet"><i className="tile"><Icon name="orders" /></i><h3>{t(asked ? 'noOrdersMatch' : stage ? 'noOrdersHere' : 'noOrdersYet')}</h3>{!asked && !stage && me.rights.orders.includes('add') && branchesOf(me, place, 'orders').length > 0 && <p>{t('noOrdersHelp')}</p>}</div>
          : <table className="list rlist"><thead><tr>{head('number', 'order')}{head('name', 'customer')}<th scope="col">{t('stage')}</th><th scope="col">{t('employee')}</th><th scope="col">{t('weight')}</th>{head('deliver', 'delivery')}<th scope="col">{t('status')}</th>{acts && <th scope="col">{t('nextStep')}</th>}</tr></thead><tbody>
            {data.orders.map(o => { const [tone, word] = orderStatus(o); return <tr key={o.id}><th scope="row" className="no"><button type="button" className="open-row" onClick={() => setOpen(o.id)}>{o.number}</button><small className="extra-line">{itemName(o)}</small></th>
              <td className="cust"><b>{o.name}</b><small>{o.mobile}</small></td><td className="stg">{t(`ostage.${o.stage}`)}{o.stage === 'maker' && o.maker && <small>{o.maker.name}</small>}</td><td className="has">{o.who.name}</td><td className="wt">{o.weightMade === null ? <><small>{t('aboutWord')}</small>{grams(o.weight)}</> : grams(o.weightMade)}</td><td className="pro">{day(o.deliverOn)}</td><td className="stat"><Status tone={tone}>{word}</Status></td>{acts && <td className="act">{nextOf(o) ? <Btn type="button" onClick={() => setOpen(o.id + '/next')}>{t(BTN[o.stage as OpenStage])}</Btn> : <span className="nil">-</span>}</td>}</tr>; })}</tbody></table>}
        {(page > 0 || data.more) && <div className="morerow"><Btn disabled={!page} onClick={() => setPage(page - 1)}>{t('pageBack')}</Btn><span className="help">{t('pageOnly', { n: page + 1 })}</span><Btn disabled={!data.more} onClick={() => setPage(page + 1)}>{t('pageNext')}</Btn></div>}</section></>}
    {adding && <OrderForm me={me} place={place} onClose={() => setAdding(false)} onDone={async id => { show(''); await list.reload(); setOpen(id); }} />}
    {open && <OrderDrawer key={open} id={open.split('/')[0]!} toStep={open.endsWith('/next')} me={me} place={place} onClose={() => setOpen(undefined)} onChanged={list.reload} />}</>;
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
  const inputs = (p: Piece) => <div className="pair"><div className="instack"><div className="two"><Weight label={t('weightAbout')} value={p.weight} onChange={weight => put(p.key, { weight })} error={tried && !okWeight(p.weight) ? t('need_weight') : undefined} /><Field label={t('sizeOptional')} value={p.size} onChange={e => put(p.key, { size: e.target.value })} maxLength={40} autoComplete="off" /></div>
    <PhotoPicker label={t('designPhoto')} ids={p.photos} onChange={photos => put(p.key, { photos })} /></div><Area label={t('designDetails')} value={p.details} rows={5} maxLength={500} onChange={e => put(p.key, { details: e.target.value })} /></div>;
  return <Drawer title={o ? t('editRepair', { n: o.number }) : t('newOrder')} dirty={JSON.stringify(f) !== JSON.stringify(start) && !busy} wide onClose={onClose}><form noValidate onSubmit={onSubmit(submit)}>
    <div className="pair">{places.length > 1 && !o && <div className="field"><b>{t('branch')}</b><Pick bare label={t('branch')} value={branch} onChange={b => { setBranch(b); set({ userId: me.user.id }); }} options={places.map(b => ({ value: b.id, label: b.name, icon: 'pin' as const }))} /></div>}
    <CustomerPick called me={me} company={place.company} branch={branch} label={t('customer')} value={f.customer} onChange={customer => set({ customer })} error={bad('customer', 'chooseCustomer')} />
    <ProductPick one={!!o} company={place.company} label={t(o ? 'product' : 'products')} value={chosen} onChange={choose} error={bad('products', o ? 'chooseProductError' : 'chooseProductsError')} /></div>
    {o ? f.pieces.map(p => <div key={p.key} className="plainpiece">{inputs(p)}</div>) : f.pieces.length > 0 && <ol className="pieces">{f.pieces.map((p, i) => <li key={p.key}><header><span><b>{f.pieces.length > 1 && `${i + 1}. `}{p.product.name}</b><small>{p.product.category}, {p.product.purity}</small></span>
      {f.pieces.length < MOST && <button type="button" className="link" onClick={() => again(p)}>{t('oneMoreOf')}</button>}<button type="button" className="takeout" aria-label={t('takeOut', { name: p.product.name })} onClick={() => set({ pieces: f.pieces.filter(x => x !== p) })}><Icon name="close" /></button></header>{inputs(p)}</li>)}</ol>}
    <div className="trio"><DateField label={t('deliveryDate')} min={today()} value={f.deliverOn} onChange={deliverOn => set({ deliverOn })} error={bad('deliverOn', 'chooseDate')} /><Field label={t('advanceOptional')} value={f.advance} onChange={e => set({ advance: e.target.value.replace(/[^\d.]/g, '') })} help={t(o?.line ? 'advanceWhole' : 'advanceHelp')} error={bad('advance', 'invalid')} inputMode="decimal" maxLength={13} autoComplete="off" />
      {me.rights.orders.includes('assign') && <div className="field"><b>{t('whoFollowsOrder')}</b><Pick bare label={t('whoFollowsOrder')} value={f.userId} onChange={userId => set({ userId })} options={choices.map(p => ({ value: p.id, label: p.id === me.user.id ? `${p.name} (${t('me')})` : p.name }))} /></div>}</div>
    {(o?.billNo || o?.huid) && <div className="two">{o.billNo && <Field label={t('billNumber')} value={f.billNo} onChange={e => set({ billNo: e.target.value })} error={bad('billNo', 'need_bill')} maxLength={40} autoComplete="off" />}{o.huid && <Field label={t('huid')} value={f.huid} onChange={e => set({ huid: e.target.value.toUpperCase() })} maxLength={100} autoComplete="off" />}</div>}
    <footer><ErrorNote code={error} /><Cancel disabled={busy} onClick={onClose} /><Btn kind="main" busy={busy}>{t(o ? 'saveChanges' : 'saveOrder')}</Btn></footer></form></Drawer>;
}

/* ---------- One order ---------- */
type Full = Order & { /** Empty for someone who may not see customers. */ address: string | null; photos: string[]; steps: OrderStep[]; /** The other products of the same order. */ others: (Order & { photo: string | null; mayOpen: boolean })[] };
const NEXT = { send: 'send', maker: 'receive', deliver: 'deliver' } as const;
/** One order: where it is, what was asked for, and only the next step this person may do. */
export function OrderDrawer({ id, ...rest }: { id: string; /** Shows the form of the next step first. */ toStep?: boolean; me: Me; place: Place; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const [now, setNow] = useState(id); return <OneProduct key={now} id={now} {...rest} onOpen={setNow} />;
}
function OneProduct({ id, toStep, me, place, onClose, onChanged, onOpen }: { onOpen: (id: string) => void; id: string; toStep?: boolean; me: Me; place: Place; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const say = useToast(), { data: o, error, reload } = useLoad<Full>('/orders/' + id), [mode, setMode] = useState<'' | 'edit' | 'cancel' | 'return'>(''), [dirty, setDirty] = useState(false), [slip, setSlip] = useState<'' | 'customer' | 'karigar'>('');
  if (!o) return <Drawer title={t('order')} onClose={onClose}><div className="content"><Waiting error={error} retry={reload} /></div></Drawer>;
  if (mode === 'edit') return <OrderForm me={me} place={place} order={o} onClose={() => setMode('')} onDone={async () => { await Promise.all([reload(), onChanged()]); }} />;
  const [tone, word] = orderStatus(o), step = STEP[o.stage], isOpen = step > 0 && step < 5, next = isOpen ? NEXT[o.stage as OpenStage] : undefined, shop = me.companies.find(c => c.id === place.company)!;
  const done = async () => { await Promise.all([reload(), onChanged()]); setMode(''); setDirty(false); say('saved'); }, missed = () => void reload(), change = (m: 'edit' | 'cancel' | 'return') => { setDirty(false); setMode(m); };
  const all = [o, ...o.others].sort((x, y) => x.line - y.line), live = all.filter(x => x.stage !== 'cancelled'), nameOf = (x: Order) => x.itemNote ?? itemName(x).toLowerCase();
  const ready = o.stage === 'deliver', message = t(ready ? 'waOrderReady' : 'waOrderTaken', { name: o.name, item: ready || !live.length ? nameOf(o) : live.map(nameOf).join(', '), number: ready ? o.number : o.orderNo, date: day(o.deliverOn), shop: shop.name });
  const pieces = o.others.length ? live.length ? live : all : [o], oneDay = pieces.every(x => x.deliverOn === pieces[0]!.deliverOn), out = o.stage !== 'send', given = out ? o.steps.findLast(s => s.step === 'sent') : undefined; // the customer gets one slip for the whole order
  const facts: [Key, string | null | false][] = [['design', o.details], ['approxWeight', o.weightMade !== null && grams(o.weight)], ['actualWeight', o.weightMade !== null && grams(o.weightMade)], ['advance', o.advance !== null && money(o.advance)], ['billNumber', o.billNo], ['huid', o.huid]];
  const stepInfo = (s: OrderStep) => [s.who, s.weight !== null && grams(s.weight), s.dueOn && t(s.step === 'sent' ? 'dueBack' : 'callOnDay', { day: small(s.dueOn) })].filter(Boolean).join(', '), acting = !!mode || !!next && o.can[next];
  const journey = <section className="journey"><h3>{t('journey')}</h3><ol>{o.steps.map(s => <li key={s.id} className={s.step === 'returned' || s.step === 'cancelled' ? 'bad' : ''}><div><b>{t(`did.order.${s.step}`, { maker: s.maker ?? '' })}</b><time>{when(s.at)}</time></div><small>{stepInfo(s)}</small>{s.note && <p className="words">{s.note}</p>}{s.photos.length > 0 && <Photos ids={s.photos} />}</li>)}</ol></section>;
  const family = o.others.length > 0 && <section className="past family"><h3>{t('alsoInOrder', { n: o.orderNo })}<span>{o.others.length}</span></h3><ul>{o.others.map(x => { const [tone, word] = orderStatus(x), inside = <><span><b>{itemName(x)}</b><small>{[x.number, purityOf(x), t(`ostage.${x.stage}`)].join(', ')}</small></span><Status tone={tone}>{word}</Status></>; return <li key={x.id}>{x.mayOpen ? <LeaveLink onClick={() => onOpen(x.id)}>{inside}</LeaveLink> : <div>{inside}</div>}</li>; })}</ul></section>;
  const more = <span className="left row">{o.can.cancel && <LeaveBtn kind="quiet" onClick={() => change('cancel')}>{t(o.line ? 'cancelProduct' : 'cancelOrder')}</LeaveBtn>}{o.can.edit && <LeaveBtn onClick={() => change('edit')}>{t('edit')}</LeaveBtn>}</span>;
  return <Drawer title={o.number} sub={<><Status tone={tone}>{word}</Status>{o.name}{isOpen && `, ${t('deliveryOn', { day: small(o.deliverOn) })}`}</>} dirty={dirty} top={o.stage} onClose={onClose}>
    <div className="content repair">
      {step > 0 && <FourSteps names={STEPS} step={step} />}
      <div className="piece">{o.photos[0] && <a href={'/api/v1/tenant/photos/' + o.photos[0]} target="_blank" rel="noreferrer"><img src={'/api/v1/tenant/photos/' + o.photos[0]} alt={t('designPhoto')} /></a>}<div><b>{itemName(o)}</b><p>{[purityOf(o), weightOf(o), o.size && `${t('size')} ${o.size}`].filter(Boolean).join(', ')}</p>{o.maker && <p>{t('makerIs', { name: o.maker.name })}{o.stage === 'maker' && o.makerDue && `, ${t('returnsOn', { day: small(o.makerDue) })}`}</p>}</div></div>
      {o.photos.length > 1 && <Photos ids={o.photos.slice(1)} />}
      {o.stage === 'send' && o.reason && <p className="note bad"><b>{t('orderReturned')}</b><span className="words">{o.reason}</span></p>}{o.stage === 'cancelled' && <p className="note bad"><b>{t('cancelled')}</b><span className="words">{o.reason}</span></p>}
      {facts.some(([, v]) => v) && <dl className="facts">{facts.map(([k, v]) => v && <div key={k}><dt>{t(k)}</dt><dd>{v}</dd></div>)}</dl>}
      <div className="tools3"><a className="btn" href={'tel:+91' + o.mobile}><Icon name="phone" />{t('callBtn')}</a><a className="btn" href={`https://wa.me/91${o.mobile}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" onClick={() => { if (o.can.edit) void post(`/orders/${id}/message`, {}).then(reload, () => {}); }}><Icon name="chat" />WhatsApp</a><Btn icon="slip" onClick={() => setSlip('customer')}>{t('customerSlip')}</Btn>{o.stage !== 'cancelled' && <Btn icon="slip" onClick={() => setSlip('karigar')}>{t('karigarSlip')}</Btn>}</div>
      {family}{!acting && journey}
    </div>
    {mode === 'cancel' || mode === 'return' ? <ReasonForm id={id} what={mode} word={mode === 'return' ? 'backToKarigar' : o.line ? 'cancelProduct' : 'cancelOrder'} onBack={() => { setMode(''); setDirty(false); }} onDirty={setDirty} onDone={done} onMissed={missed} />
      : next && o.can[next] ? <StepForm key={o.stage} start={toStep} onReturn={() => change('return')} o={o} place={place} shop={shop.name} onDirty={setDirty} onDone={done} onMissed={missed} onShared={reload} after={journey} more={more} />
      : isOpen && o.can.edit && <footer>{more}</footer>}
    {slip === 'customer' && <SlipPaper title={t('orderSlip')} number={pieces.length > 1 ? o.orderNo : o.number} file={o.name} shop={shop.name} company={shop.id} branch={o.branch} terms="orders" note={t('orderSlipNote')} onDone={() => setSlip('')} paid={o.advance ? { label: t('slipAdvance'), amount: o.advance } : undefined}
      info={[{ label: t('customer'), value: o.name, lines: [o.mobile, o.address] }, { label: t('takenOn'), value: slipDay(dayOf(o.createdAt)) }, ...(oneDay ? [{ label: t('deliveryDate'), value: slipDay(pieces[0]!.deliverOn) }] : []), { label: t('takenBy'), value: o.steps.find(s => s.step === 'taken')?.who ?? o.who.name }]}>
      <SlipItems heads={oneDay ? ['purity', 'size'] : ['purity', 'size', 'deliveryDate']} total={slipSum(pieces)} items={pieces.map(x => ({ id: x.id, photo: x.id === o.id ? o.photos[0] : o.others.find(y => y.id === x.id)?.photo ?? undefined, name: itemName(x), lines: [x.item !== 'other' && x.itemNote !== itemName(x) && x.itemNote, x.details, x.huid && `${t('huid')}: ${x.huid}`], cells: [purityOf(x), x.size ?? '', ...(oneDay ? [] : [slipDay(x.deliverOn)])], weight: weightOf(x) }))} />
    </SlipPaper>}
    {/* One product only: every product of an order can be with another karigar. */}
    {slip === 'karigar' && <SlipMaker number={o.number} shop={shop.name} company={shop.id} branch={o.branch} maker={out ? o.maker : null} given={given} due={out ? o.makerDue : null} onDone={() => setSlip('')}>
      <SlipItems heads={['purity', 'size']} total={t('about', { n: grams(o.weight) })} items={[{ id: o.id, photo: o.photos[0], name: itemName(o), lines: [o.item !== 'other' && o.itemNote !== itemName(o) && o.itemNote, o.details, given?.note], cells: [purityOf(o), o.size ?? ''], weight: t('about', { n: grams(o.weight) }) }]} />
    </SlipMaker>}</Drawer>;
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
function StepForm({ start: first, o, place, shop, more, after, onReturn, onDirty, onDone, onMissed, onShared }: { start?: boolean; o: Full; place: Place; shop: string; more: ReactNode; after: ReactNode; onReturn: () => void; onDirty: (d: boolean) => void; onDone: () => Promise<void>; onMissed: () => void; onShared: () => Promise<unknown> }) {
  const { busy, error, save } = useSave(), [tried, setTried] = useState(false), s = o.stage as OpenStage;
  const [start] = useState(() => ({ maker: o.maker as Contact | null, dueOn: '', weight: '', note: '', photos: [] as string[] })), [f, setF] = useState(start), set = (change: Partial<typeof f>) => setF(old => ({ ...old, ...change }));
  const form = useRef<HTMLFormElement>(null); useEffect(() => { if (first) form.current?.scrollIntoView({ block: 'start' }); }, []);
  const changed = JSON.stringify(f) !== JSON.stringify(start); useEffect(() => { onDirty(changed && !busy); }, [changed, busy, onDirty]);
  const maker = f.maker, problems = { maker: s === 'send' && !maker, weight: s === 'maker' && !okWeight(f.weight) };
  const send = () => { setTried(true); if (Object.values(problems).some(Boolean)) return void showProblem(); void save(async () => {
    const note = f.note, body = { send: { makerId: maker?.id ?? '', dueOn: f.dueOn || null, note }, maker: { weight: Number(f.weight), note, photos: f.photos }, deliver: { note } }[s];
    try { await post(`/orders/${o.id}/${NEXT[s]}`, body); } catch (e) { onMissed(); throw e; } await onDone();
  }); };
  const note = <Field label={t('noteOptional')} value={f.note} onChange={e => set({ note: e.target.value })} maxLength={300} autoComplete="off" />;
  return <form className="stepform" noValidate onSubmit={onSubmit(send)} ref={form}><h3>{t(`odo.${s}`)}</h3>
    {s === 'send' && <><KarigarPick company={place.company} value={maker?.id ?? ''} onChange={m => set({ maker: m ?? null })} error={tried && problems.maker ? t('chooseKarigar') : undefined} />
      {maker && <Share o={o} maker={maker} shop={shop} onShared={onShared} />}
      <div className="two"><DateField label={t('backBy')} min={today()} value={f.dueOn} onChange={dueOn => set({ dueOn })} />{note}</div></>}
    {s === 'maker' && <><div className="two"><Weight label={t('actualWeightG')} value={f.weight} onChange={weight => set({ weight })} error={tried && problems.weight ? t('need_weight') : undefined} />{note}</div><PhotoPicker label={t('photoReceived')} ids={f.photos} onChange={photos => set({ photos })} />{o.maker && <Share o={o} maker={o.maker} shop={shop} onShared={onShared} />}</>}
    {s === 'deliver' && <>{note}<p className="help">{t('somethingWrong')} <LeaveLink className="link" onClick={onReturn}>{t('backToKarigar')}</LeaveLink></p></>}
    {after}<footer>{more}<ErrorNote code={error} /><Btn kind="main" busy={busy}>{t(`oact.${s}`)}</Btn></footer></form>;
}
/** Asks why, before the order is cancelled or the item goes to the karigar again. */
function ReasonForm({ id, what, word, onBack, onDirty, onDone, onMissed }: { id: string; what: 'cancel' | 'return'; word: Key; onBack: () => void; onDirty: (d: boolean) => void; onDone: () => Promise<void>; onMissed: () => void }) {
  const { busy, error, save } = useSave(), [tried, setTried] = useState(false), [reason, setReason] = useState(''); useEffect(() => { onDirty(!!reason && !busy); }, [reason, busy, onDirty]);
  const send = () => { setTried(true); if (!reason.trim()) return void showProblem(); void save(async () => { try { await post(`/orders/${id}/${what}`, { reason }); } catch (e) { onMissed(); throw e; } await onDone(); }); };
  return <form className="stepform" noValidate onSubmit={onSubmit(send)}><h3>{t(word)}</h3><Area label={t(what === 'return' ? 'whatIsWrong' : 'whyCancel')} value={reason} rows={2} maxLength={300} autoFocus onChange={e => setReason(e.target.value)} error={tried && !reason.trim() ? t('need_note') : undefined} />
    <footer><ErrorNote code={error} /><Cancel word="goBack" disabled={busy} onClick={onBack} /><Btn kind={what === 'return' ? 'main' : 'danger'} busy={busy}>{t(word)}</Btn></footer></form>;
}
