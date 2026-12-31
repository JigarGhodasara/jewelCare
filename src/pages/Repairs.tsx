import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, type Item, type Me, type Person, type Repair, type RepairStage, type RepairStep, type Shown, type Work } from '../api.ts';
import { day, dayOf, money, small, time, today, when } from '../time.ts';
import { FourSteps, KarigarPick } from '../karigar.tsx';
import { ProductPick } from '../product.tsx';
import { SlipItems, SlipMaker, SlipPaper, slipDay } from '../Slip.tsx';
import { Btn, ErrorNote, Field, Icon, Pick, Waiting, onSubmit, useLoad, useSave, useToast } from '../ui.tsx';
import { DateField } from '../calendar.tsx';
import { CustomerPick } from '../customer.tsx';
import { Area, Buttons, Cancel, Drawer, LeaveBtn, LeaveLink, PhotoPicker, Photos, Sort, Status, branchesOf, post, showProblem, useLive, usePeople, where, withMe, type Tone, WorkBtn } from '../work.tsx';
import { t, type Key } from '../words.ts';
import type { Place } from './Entry.tsx';
import './repairs.css';
import './orders.css';

const WORKS: Work[] = ['polish', 'resize', 'tighten', 'join', 'clean', 'other'];
const OPEN = ['give', 'karigar', 'deliver'] as const; type OpenStage = (typeof OPEN)[number];
/** The four steps, as in Orders. A stage is the step to do next, so a new repair is already on step 2. */
const STEP: Record<RepairStage, number> = { give: 2, karigar: 3, deliver: 4, delivered: 5, cancelled: 0 }, STEPS: Key[] = ['rway.received', 'rway.given', 'way.received', 'way.delivered'];
export const grams = (n: number) => n.toFixed(3) + ' g';
export const itemName = (r: Pick<Repair, 'item' | 'itemNote'>) => r.itemNote ?? t(`item.${r.item}`);
/** The product with its purity. A repair from before the product list has only a kind of item. */
const fullItem = (r: Repair) => [itemName(r), r.purityNote].filter(Boolean).join(', ');
const workWords = (r: Repair) => [...r.work.filter(w => w !== 'other').map(w => t(`work.${w}`)), r.workNote].filter(Boolean).join(', ');
export const daysLate = (d: string) => Math.round((Date.parse(today()) - Date.parse(d)) / 86_400_000);
/** The word and colour of a repair. A late one always says what is late. */
export function repairStatus(r: Repair): [Tone, string] {
  const now = today();
  if (r.stage === 'delivered') return ['good', t('delivered')]; if (r.stage === 'cancelled') return ['plain', t('cancelled')];
  if (r.promisedOn < now) { const n = daysLate(r.promisedOn); return ['late', t(n === 1 ? 'dayLate' : 'daysLate', { n })]; }
  if (r.stage === 'karigar' && r.karigarDue && r.karigarDue < now) return ['late', t('karigarLate')];
  if (r.promisedOn === now) return ['due', t('dueToday')]; if (r.stage === 'karigar' && r.karigarDue === now) return ['due', t('backToday')];
  return ['good', t('onTime')];
}
export const okWeight = (s: string) => /^\d{1,6}(\.\d{1,3})?$/.test(s) && Number(s) > 0;
export const Weight = ({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string }) =>
  <Field label={label} value={value} onChange={e => onChange(e.target.value.replace(/[^\d.]/g, ''))} error={error} inputMode="decimal" placeholder="0.000" maxLength={10} autoComplete="off" />;

/** The button in the list opens the next step at once, for those who may do it. */
const BTN = { give: 'giveBtn', karigar: 'receiveBtn', deliver: 'deliverBtn' } as const, nextOf = (r: Repair) => r.stage in NEXT && r.can[NEXT[r.stage as OpenStage]];

/* ---------- The page ---------- */
/** One row of tabs, as in Orders: all repairs, or those at one step. */
const TABS = ['', ...OPEN, 'delivered'] as const; type Tab = (typeof TABS)[number]; type SortKey = 'number' | 'name' | 'promised';
interface List { counts: Record<'all' | 'open' | 'late' | 'due' | 'repairs', number>; stages: Record<Exclude<Tab, ''>, number>; repairs: Repair[]; more: boolean }
export function Repairs({ me, place }: { me: Me; place: Place }) {
  const [stage, setStage] = useState<Tab>(''), [who, setWho] = useState(''), [text, setText] = useState(''), [find, setFind] = useState(''), [sort, setSort] = useState<[SortKey, boolean]>(['promised', false]), [page, setPage] = useState(0);
  const [open, setOpen] = useState<string>(), [adding, setAdding] = useState(false), team = me.scope === 'team', { data: people = [] } = usePeople(place, 'repairs');
  useEffect(() => { const id = setTimeout(() => { setFind(text.trim()); setPage(0); }, 250); return () => clearTimeout(id); }, [text]);
  const down = stage === 'delivered' && sort[0] === 'promised' ? !sort[1] : sort[1], query = `${where(place)}&view=${!stage ? 'all' : stage === 'delivered' ? 'closed' : 'open'}${stage && '&stage=' + stage}${who && '&who=' + who}${find && '&find=' + encodeURIComponent(find)}&sort=${sort[0]}${down ? '&down=1' : ''}`;
  const list = useLoad<List>(`/repairs?${query}&page=${page}`), [last, setLast] = useState<List>(); useEffect(() => { if (list.data) setLast(list.data); }, [list.data]); // the old rows stay until the new ones arrive
  const data = list.data ?? (list.error ? undefined : last); useLive(list.reload);
  const show = (s: Tab) => { setStage(s); setPage(0); }, head = (k: SortKey, label: Key) => <Sort k={k} now={sort[0]} down={down} onSort={k => { setSort([k, k === sort[0] ? !sort[1] : false]); setPage(0); }}>{t(label)}</Sort>;
  const n = data?.counts.repairs ?? 0, items = data?.counts.open ?? 0, asked = !!(find || who), acts = !!data?.repairs.some(nextOf);
  return <><div className="lead-row"><div><h2>{data && [n ? t(n === 1 ? 'oneRepair' : 'manyRepairs', { n }) : t('noOpenRepairs'), items > n && t('nItems', { n: items }), data.counts.late > 0 && t('nLate', { n: data.counts.late }), data.counts.due > 0 && t('nDeliverToday', { n: data.counts.due })].filter(Boolean).join(', ')}</h2></div>
      <div className="actions">{me.rights.repairs.includes('add') && <WorkBtn me={me} place={place} module="repairs" kind="main" icon="plus" onClick={() => setAdding(true)}>{t('newRepair')}</WorkBtn>}</div></div>
    {!data ? <Waiting error={list.error} retry={list.reload} /> : <>
      <section className="card flush repairs ordertabs">
        <div className="bar"><div className="filters" role="group" aria-label={t('stage')}>{TABS.map(s => <button key={s} type="button" aria-pressed={stage === s} onClick={() => show(s)}>{t(s ? `stage.${s}` : 'all')}<b>{s ? data.stages[s] : data.counts.all}</b></button>)}</div>
          <div className="tools" role="search"><label className="find"><span className="hidden">{t('searchRepairs')}</span><Icon name="search" /><input type="search" maxLength={80} value={text} onChange={e => setText(e.target.value)} placeholder={t('searchRepairs')} /></label>
            {team && withMe(me, people).length > 1 && <Pick end label={t('employee')} value={who} onChange={v => { setWho(v); setPage(0); }} options={[{ value: '', label: t('any') }, ...withMe(me, people)]} />}{(text || who) && <button type="button" className="link" onClick={() => { setText(''); setWho(''); setPage(0); }}>{t('clearFilters')}</button>}
            {team && data.repairs.length > 0 && <a className="btn file" href={`/api/v1/tenant/repairs-file?${query}`} download>{t('exportExcel')}</a>}</div></div>
        {!data.repairs.length ? <div className="none-yet"><i className="tile"><Icon name="repairs" /></i><h3>{t(asked ? 'noRepairsMatch' : stage ? 'noRepairsHere' : 'noRepairsYet')}</h3>{!asked && !stage && me.rights.repairs.includes('add') && branchesOf(me, place, 'repairs').length > 0 && <p>{t('noRepairsHelp')}</p>}</div>
          : <table className="list rlist"><thead><tr>{head('number', 'repair')}{head('name', 'customer')}<th scope="col">{t('stage')}</th><th scope="col">{t('employee')}</th><th scope="col">{t('weight')}</th>{head('promised', 'delivery')}<th scope="col">{t('status')}</th>{acts && <th scope="col">{t('nextStep')}</th>}</tr></thead><tbody>
            {data.repairs.map(r => { const [tone, word] = repairStatus(r); return <tr key={r.id}><th scope="row" className="no"><button type="button" className="open-row" onClick={() => setOpen(r.id)}>{r.number}</button><small className="extra-line">{fullItem(r)}</small></th>
              <td className="cust"><b>{r.name}</b><small>{r.mobile}</small></td><td className="stg">{t(`stage.${r.stage}`)}{r.stage === 'karigar' && r.karigar && <small>{r.karigar.name}</small>}</td><td className="has">{r.who.name}</td><td className="wt">{grams(r.weightBack ?? r.weightGiven ?? r.weight)}</td><td className="pro">{day(r.promisedOn)}</td><td className="stat"><Status tone={tone}>{word}</Status></td>{acts && <td className="act">{nextOf(r) ? <Btn type="button" onClick={() => setOpen(r.id + '/next')}>{t(BTN[r.stage as OpenStage])}</Btn> : <span className="nil">-</span>}</td>}</tr>; })}</tbody></table>}
        {(page > 0 || data.more) && <div className="morerow"><Btn disabled={!page} onClick={() => setPage(page - 1)}>{t('pageBack')}</Btn><span className="help">{t('pageOnly', { n: page + 1 })}</span><Btn disabled={!data.more} onClick={() => setPage(page + 1)}>{t('pageNext')}</Btn></div>}</section></>}
    {adding && <RepairForm me={me} place={place} onClose={() => setAdding(false)} onDone={async id => { show(''); await list.reload(); setOpen(id); }} />}
    {open && <RepairDrawer key={open} id={open.split('/')[0]!} toStep={open.endsWith('/next')} me={me} place={place} onClose={() => setOpen(undefined)} onChanged={list.reload} />}</>;
}

/* ---------- Receive the items, or correct one ---------- */
interface Piece { key: number; product: Shown; work: Work[]; workNote: string; weight: string; estimate: string; photos: string[] }
const MOST = 20;
/** A new repair can have several products, each with its own work, weight and photo. A saved product is corrected on its own. */
function RepairForm({ me, place, repair: r, onClose, onDone }: { me: Me; place: Place; repair?: Full; onClose: () => void; onDone: (id: string) => Promise<unknown> }) {
  const say = useToast(), { busy, error, save } = useSave(), [tried, setTried] = useState(false), places = branchesOf(me, place, 'repairs'), [branch, setBranch] = useState(r?.branch ?? places[0]!.id), { data: people = [] } = usePeople({ company: place.company, branch }, 'repairs'), keys = useRef(1);
  // A repair from before the product list has only a kind of item, which is shown until a product is chosen.
  const [start] = useState(() => ({ pieces: r ? [{ key: 0, product: { id: r.product ?? '', name: itemName(r), category: '', purity: r.purityNote ?? '' }, work: r.work, workNote: r.workNote ?? '', weight: r.weight.toFixed(3), estimate: r.estimate === null ? '' : String(r.estimate), photos: r.photos }] : [] as Piece[], customer: r?.customer ?? null, promisedOn: r?.promisedOn ?? '', userId: r?.who.id ?? me.user.id }));
  const [f, setF] = useState(start), set = (change: Partial<typeof f>) => setF(old => ({ ...old, ...change })), put = (key: number, change: Partial<Piece>) => setF(old => ({ ...old, pieces: old.pieces.map(p => p.key === key ? { ...p, ...change } : p) }));
  const fresh = (product: Shown): Piece => ({ key: keys.current++, product, work: [], workNote: '', weight: '', estimate: '', photos: [] }), chosen = f.pieces.map(p => p.product).filter((p, i, all) => all.findIndex(x => x.id === p.id) === i);
  const choose = (list: Shown[]) => { if (r) return put(0, { product: list[0]! }); set({ pieces: [...f.pieces.filter(p => list.some(x => x.id === p.product.id)), ...list.filter(x => !chosen.some(c => c.id === x.id)).map(fresh)].slice(0, MOST) }); };
  const again = (p: Piece) => { const at = f.pieces.indexOf(p) + 1; set({ pieces: [...f.pieces.slice(0, at), fresh(p.product), ...f.pieces.slice(at)] }); };
  const wrong = (p: Piece) => ({ photos: !r && !p.photos.length, work: !p.work.length, workNote: p.work.includes('other') && !p.workNote.trim(), weight: !okWeight(p.weight), estimate: !/^(\d{1,10}(\.\d{0,2})?)?$/.test(p.estimate) });
  const problems = { customer: !f.customer, products: !f.pieces.length, pieces: f.pieces.some(p => Object.values(wrong(p)).some(Boolean)), promisedOn: !f.promisedOn }, bad = (k: keyof typeof problems, key: Key) => tried && problems[k] ? t(key) : undefined;
  const submit = () => { setTried(true); if (Object.values(problems).some(Boolean)) return void showProblem(); void save(async () => {
    const body = { customerId: f.customer!.id, promisedOn: f.promisedOn, userId: f.userId }, pieces = f.pieces.map(({ product, work, workNote, weight, estimate }) => ({ productId: product.id, work, workNote, weight: Number(weight), estimate: Number(estimate) || null }));
    if (r) { const { productId, ...piece } = pieces[0]!; await api('PUT', '/repairs/' + r.id, { ...body, ...piece, ...(productId ? { productId } : { item: r.item, itemNote: r.itemNote ?? '' }) }); await onDone(r.id); say('saved'); onClose(); }
    else { const { id } = await post<{ id: string }>('/repairs', { ...body, products: pieces.map((p, i) => ({ ...p, photos: f.pieces[i]!.photos })), company: place.company, branch }); onClose(); say('repairSaved'); await onDone(id); }
  }); };
  // The person who follows it is always in the list, even when they work somewhere else now.
  const choices: Person[] = [me.user, ...(r ? [r.who] : []), ...people].filter((p, i, all) => all.findIndex(x => x.id === p.id) === i);
  const inputs = (p: Piece) => { const w = wrong(p), other = p.work.includes('other'), bad = (k: keyof typeof w, key: Key) => tried && w[k] ? t(key) : undefined; return <>
    <div className="pair">{!r && <PhotoPicker label={t('itemPhoto')} ids={p.photos} onChange={photos => put(p.key, { photos })} error={bad('photos', 'need_item_photo')} />}
    <Buttons<Work> many label={t('workNeeded')} options={WORKS.map(value => ({ value, label: t(`work.${value}`) }))} value={p.work} onChange={work => put(p.key, { work })} error={bad('work', 'chooseWork')} /></div>
    <div className="trio">{r?.given ? <div className="field"><b>{t('weightG')}</b><p className="fixed">{grams(r.weight)}</p><p className="help">{t('weightFixedHelp')}</p></div> : <Weight label={t('weightG')} value={p.weight} onChange={weight => put(p.key, { weight })} error={bad('weight', 'need_weight')} />}
      <Field label={t('estimateOptional')} value={p.estimate} onChange={e => put(p.key, { estimate: e.target.value.replace(/[^\d.]/g, '') })} error={bad('estimate', 'invalid')} inputMode="decimal" maxLength={13} autoComplete="off" />
      <Field label={t(other ? 'whatWork' : 'workDetails')} value={p.workNote} onChange={e => put(p.key, { workNote: e.target.value })} error={bad('workNote', 'required')} maxLength={500} autoComplete="off" /></div></>; };
  return <Drawer title={r ? t('editRepair', { n: r.number }) : t('newRepair')} dirty={JSON.stringify(f) !== JSON.stringify(start) && !busy} wide onClose={onClose}><form noValidate onSubmit={onSubmit(submit)}>
    <div className="pair">{places.length > 1 && !r && <div className="field"><b>{t('branch')}</b><Pick bare label={t('branch')} value={branch} onChange={b => { setBranch(b); set({ userId: me.user.id }); }} options={places.map(b => ({ value: b.id, label: b.name, icon: 'pin' as const }))} /></div>}
    <CustomerPick called me={me} company={place.company} branch={branch} label={t('customer')} value={f.customer} onChange={customer => set({ customer })} error={bad('customer', 'chooseCustomer')} />
    <ProductPick one={!!r} company={place.company} label={t(r ? 'product' : 'products')} value={chosen} onChange={choose} error={bad('products', r ? 'chooseProductError' : 'chooseProductsError')} /></div>
    {r ? f.pieces.map(p => <div key={p.key} className="plainpiece">{inputs(p)}</div>) : f.pieces.length > 0 && <ol className="pieces">{f.pieces.map((p, i) => <li key={p.key}><header><span><b>{f.pieces.length > 1 && `${i + 1}. `}{p.product.name}</b><small>{p.product.category}, {p.product.purity}</small></span>
      {f.pieces.length < MOST && <button type="button" className="link" onClick={() => again(p)}>{t('oneMoreOf')}</button>}<button type="button" className="takeout" aria-label={t('takeOut', { name: p.product.name })} onClick={() => set({ pieces: f.pieces.filter(x => x !== p) })}><Icon name="close" /></button></header>{inputs(p)}</li>)}</ol>}
    <div className="pair"><DateField label={t('promisedDate')} min={today()} value={f.promisedOn} onChange={promisedOn => set({ promisedOn })} error={bad('promisedOn', 'chooseDate')} />
    {me.rights.repairs.includes('assign') && <div className="field"><b>{t('whoFollows')}</b><Pick bare label={t('whoFollows')} value={f.userId} onChange={userId => set({ userId })} options={choices.map(p => ({ value: p.id, label: p.id === me.user.id ? `${p.name} (${t('me')})` : p.name }))} /></div>}</div>
    <footer><ErrorNote code={error} /><Cancel disabled={busy} onClick={onClose} /><Btn kind="main" busy={busy}>{t(r ? 'saveChanges' : 'saveRepair')}</Btn></footer></form></Drawer>;
}

/* ---------- One repair ---------- */
type Full = Repair & { /** Empty for someone who may not see customers. */ address: string | null; photos: string[]; given: boolean; steps: RepairStep[]; /** The other products of the same repair. */ others: (Repair & { photo: string | null; mayOpen: boolean })[] };
const NEXT = { give: 'give', karigar: 'back', deliver: 'deliver' } as const;
/** One repair: where it is, its weights, and only the next step this person may do. */
export function RepairDrawer({ id, ...rest }: { id: string; /** Shows the form of the next step first. */ toStep?: boolean; me: Me; place: Place; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const [now, setNow] = useState(id); return <OneRepair key={now} id={now} {...rest} onOpen={setNow} />;
}
function OneRepair({ id, toStep, me, place, onClose, onChanged, onOpen }: { onOpen: (id: string) => void; id: string; toStep?: boolean; me: Me; place: Place; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const say = useToast(), { data: r, error, reload } = useLoad<Full>('/repairs/' + id), [mode, setMode] = useState<'' | 'edit' | 'cancel' | 'return'>(''), [dirty, setDirty] = useState(false), [slip, setSlip] = useState<'' | 'customer' | 'karigar'>('');
  if (!r) return <Drawer title={t('repair')} onClose={onClose}><div className="content"><Waiting error={error} retry={reload} /></div></Drawer>;
  if (mode === 'edit') return <RepairForm me={me} place={place} repair={r} onClose={() => setMode('')} onDone={async () => { await Promise.all([reload(), onChanged()]); }} />;
  const [tone, word] = repairStatus(r), step = STEP[r.stage], isOpen = step > 0 && step < 5, next = isOpen ? NEXT[r.stage as OpenStage] : undefined, shop = me.companies.find(c => c.id === place.company)!;
  const done = async () => { await Promise.all([reload(), onChanged()]); setMode(''); setDirty(false); say('saved'); }, missed = () => void reload(), change = (m: 'edit' | 'cancel' | 'return') => { setDirty(false); setMode(m); };
  const last = r.weightBack ?? r.weightGiven, gap = last === null ? 0 : Math.round((last - r.weight) * 1000) / 1000, gapNote = [...r.steps].reverse().find(s => (s.step === 'back' || s.step === 'given') && s.note)?.note;
  const all = [r, ...r.others].sort((x, y) => x.line - y.line), live = all.filter(x => x.stage !== 'cancelled'), nameOf = (x: Repair) => x.itemNote ?? itemName(x).toLowerCase();
  const ready = r.stage === 'deliver', message = t(ready ? 'waReady' : 'waReceived', { name: r.name, item: ready || !live.length ? nameOf(r) : live.map(nameOf).join(', '), number: ready ? r.number : r.repairNo, date: day(r.promisedOn), shop: shop.name });
  const journey = <section className="journey"><h3>{t('journey')}</h3><ol>{r.steps.map(s => <li key={s.id} className={s.step === 'failed' || s.step === 'cancelled' ? 'bad' : ''}><div><b>{t(`did.repair.${s.step}`, { karigar: s.karigar ?? '' })}</b><time>{when(s.at)}</time></div><small>{[s.who, s.weight !== null && grams(s.weight), s.dueOn && t(s.step === 'given' ? 'dueBack' : 'callOnDay', { day: small(s.dueOn) })].filter(Boolean).join(', ')}</small>{s.note && <p className="words">{s.note}</p>}{s.photos.length > 0 && <Photos ids={s.photos} />}</li>)}</ol></section>, acting = !!mode || !!next && r.can[next];
  const family = r.others.length > 0 && <section className="past family"><h3>{t('alsoInRepair', { n: r.repairNo })}<span>{r.others.length}</span></h3><ul>{r.others.map(x => { const [tone, word] = repairStatus(x), inside = <><span><b>{itemName(x)}</b><small>{[x.number, x.purityNote, t(`stage.${x.stage}`)].filter(Boolean).join(', ')}</small></span><Status tone={tone}>{word}</Status></>; return <li key={x.id}>{x.mayOpen ? <LeaveLink onClick={() => onOpen(x.id)}>{inside}</LeaveLink> : <div>{inside}</div>}</li>; })}</ul></section>;
  return <Drawer title={r.number} sub={<><Status tone={tone}>{word}</Status>{r.name}{isOpen && `, ${t('deliveryOn', { day: small(r.promisedOn) })}`}</>} dirty={dirty} top={r.stage} onClose={onClose}>
    <div className="content repair">
      {step > 0 && <FourSteps names={STEPS} step={step} />}
      <div className="piece">{r.photos[0] && <a href={'/api/v1/tenant/photos/' + r.photos[0]} target="_blank" rel="noreferrer"><img src={'/api/v1/tenant/photos/' + r.photos[0]} alt={t('itemPhoto')} /></a>}<div><b>{fullItem(r)}</b><p>{workWords(r)}</p>{r.karigar && <p>{t('karigarIs', { name: r.karigar.name })}{r.stage === 'karigar' && r.karigarDue && `, ${t('returnsOn', { day: small(r.karigarDue) })}`}</p>}</div></div>
      {r.photos.length > 1 && <Photos ids={r.photos.slice(1)} />}
      <div className="weights"><p><span>{t('fromCustomer')}</span><b>{grams(r.weight)}</b></p><p><span>{t('fromKarigar')}</span><b>{r.weightBack === null ? '-' : grams(r.weightBack)}</b></p></div>
      {gap !== 0 && <p className="note warn"><b>{t(gap < 0 ? 'less' : 'moreWeight', { n: grams(Math.abs(gap)) })}</b>{gapNote && <span className="words">{gapNote}</span>}</p>}
      {r.stage === 'give' && r.reason && <p className="note bad"><b>{t('repairReturned')}</b><span className="words">{r.reason}</span></p>}{r.stage === 'cancelled' && <p className="note bad"><b>{t('cancelled')}</b><span className="words">{r.reason}</span></p>}
      <div className="tools3"><a className="btn" href={'tel:+91' + r.mobile}><Icon name="phone" />{t('callBtn')}</a><a className="btn" href={`https://wa.me/91${r.mobile}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" onClick={() => { if (r.can.edit) void post(`/repairs/${id}/message`).then(reload, () => {}); }}><Icon name="chat" />WhatsApp</a><Btn icon="slip" onClick={() => setSlip('customer')}>{t('customerSlip')}</Btn>{r.stage !== 'cancelled' && <Btn icon="slip" onClick={() => setSlip('karigar')}>{t('karigarSlip')}</Btn>}</div>
      {(r.estimate !== null || r.amount !== null) && <dl className="facts">{r.estimate !== null && <div><dt>{t('estimate')}</dt><dd>{money(r.estimate)}</dd></div>}{r.amount !== null && <div><dt>{t('charged')}</dt><dd>{money(r.amount)}</dd></div>}</dl>}
      {family}{!acting && journey}
    </div>
    {mode === 'return' ? <ReturnForm id={id} onBack={() => { setMode(''); setDirty(false); }} onDirty={setDirty} onDone={done} onMissed={missed} /> : mode === 'cancel' ? <CancelForm id={id} word={r.line ? 'cancelProduct' : 'cancelRepair'} onBack={() => { setMode(''); setDirty(false); }} onDirty={setDirty} onDone={done} onMissed={missed} />
      : next && r.can[next] ? <StepForm key={r.stage} start={toStep} r={r} place={place} onDirty={setDirty} onDone={done} onMissed={missed} after={journey} more={<StepMore r={r} setMode={change} />} onReturn={() => change('return')} />
      : isOpen && r.can.edit && <footer><StepMore r={r} setMode={change} /></footer>}
    {slip === 'customer' && <Slip r={r} shop={shop.name} company={shop.id} onDone={() => setSlip('')} />}
    {slip === 'karigar' && <KarigarSlip r={r} shop={shop.name} company={shop.id} onDone={() => setSlip('')} />}</Drawer>;
}
const StepMore = ({ r, setMode }: { r: Full; setMode: (m: 'edit' | 'cancel') => void }) => <span className="left row">{r.can.cancel && <LeaveBtn kind="quiet" onClick={() => setMode('cancel')}>{t(r.line ? 'cancelProduct' : 'cancelRepair')}</LeaveBtn>}{r.can.edit && <LeaveBtn onClick={() => setMode('edit')}>{t('edit')}</LeaveBtn>}</span>;

/** The form for the next step, with what happened before below it. */
function StepForm({ start: first, r, place, more, after, onReturn, onDirty, onDone, onMissed }: { start?: boolean; r: Full; place: Place; more: ReactNode; after: ReactNode; onReturn: () => void; onDirty: (d: boolean) => void; onDone: () => Promise<void>; onMissed: () => void }) {
  const { busy, error, save } = useSave(), [tried, setTried] = useState(false), s = r.stage as OpenStage;
  const [start] = useState(() => ({ karigarId: r.karigar?.id ?? '', weight: '', dueOn: '', note: '', photos: [] as string[], amount: '' })), [f, setF] = useState(start), set = (change: Partial<typeof f>) => setF(old => ({ ...old, ...change }));
  const form = useRef<HTMLFormElement>(null); useEffect(() => { if (first) form.current?.scrollIntoView({ block: 'start' }); }, []);
  const changed = JSON.stringify(f) !== JSON.stringify(start); useEffect(() => { onDirty(changed && !busy); }, [changed, busy, onDirty]);
  // The item belongs to the customer, so any difference in its weight needs a reason.
  const gap = s === 'karigar' && okWeight(f.weight) ? Math.round((Number(f.weight) - r.weightGiven!) * 1000) / 1000 : 0;
  const problems = { karigar: s === 'give' && !f.karigarId, weight: s === 'karigar' && !okWeight(f.weight), note: gap !== 0 && !f.note.trim(), amount: s === 'deliver' && !/^(\d{1,10}(\.\d{0,2})?)?$/.test(f.amount) };
  const send = () => { setTried(true); if (Object.values(problems).some(Boolean)) return void showProblem(); void save(async () => {
    const note = f.note, body = { give: { karigarId: f.karigarId, dueOn: f.dueOn || null, note }, karigar: { weight: Number(f.weight), note, photos: f.photos }, deliver: { amount: f.amount ? Number(f.amount) : null, note } }[s];
    try { await post(`/repairs/${r.id}/${NEXT[s]}`, body); } catch (e) { onMissed(); throw e; } await onDone();
  }); };
  const note = <Field label={t('noteOptional')} value={f.note} onChange={e => set({ note: e.target.value })} maxLength={300} autoComplete="off" />;
  return <form className="stepform" noValidate onSubmit={onSubmit(send)} ref={form}><h3>{t(`do.${s}`)}</h3>
    {s === 'give' && <><KarigarPick only company={place.company} value={f.karigarId} onChange={m => set({ karigarId: m?.id ?? '' })} error={tried && problems.karigar ? t('chooseKarigar') : undefined} />
      <div className="two"><DateField label={t('backBy')} min={today()} value={f.dueOn} onChange={dueOn => set({ dueOn })} />{note}</div></>}
    {s === 'karigar' && <><div className="two"><Weight label={t('actualWeightG')} value={f.weight} onChange={weight => set({ weight })} error={tried && problems.weight ? t('need_weight') : undefined} />{!gap && note}</div>
      {gap !== 0 && <div className="remind"><h3>{t(gap < 0 ? 'less' : 'moreWeight', { n: grams(Math.abs(gap)) })}</h3><Field label={t('whyDifferent')} value={f.note} onChange={e => set({ note: e.target.value })} error={tried && problems.note ? t('need_weight_note') : undefined} maxLength={300} autoComplete="off" /></div>}<PhotoPicker label={t('photoReceived')} ids={f.photos} onChange={photos => set({ photos })} /></>}
    {s === 'deliver' && <><div className="two"><Field label={t('chargedOptional')} help={r.estimate !== null ? t('estimateWas', { n: money(r.estimate) }) : undefined} value={f.amount} onChange={e => set({ amount: e.target.value.replace(/[^\d.]/g, '') })} error={tried && problems.amount ? t('invalid') : undefined} inputMode="decimal" maxLength={13} autoComplete="off" />{note}</div><p className="help">{t('somethingWrong')} <LeaveLink className="link" onClick={onReturn}>{t('backToKarigar')}</LeaveLink></p></>}
    {after}<footer>{more}<ErrorNote code={error} /><Btn kind="main" busy={busy}>{t(`act.${s}`)}</Btn></footer></form>;
}
/** The work is not good: asks why, before the item goes to the karigar again. */
function ReturnForm({ id, onBack, onDirty, onDone, onMissed }: { id: string; onBack: () => void; onDirty: (d: boolean) => void; onDone: () => Promise<void>; onMissed: () => void }) {
  const { busy, error, save } = useSave(), [tried, setTried] = useState(false), [reason, setReason] = useState(''); useEffect(() => { onDirty(!!reason && !busy); }, [reason, busy, onDirty]);
  const send = () => { setTried(true); if (!reason.trim()) return void showProblem(); void save(async () => { try { await post(`/repairs/${id}/return`, { reason }); } catch (e) { onMissed(); throw e; } await onDone(); }); };
  return <form className="stepform" noValidate onSubmit={onSubmit(send)}><h3>{t('backToKarigar')}</h3><Area label={t('whatIsWrong')} value={reason} rows={2} maxLength={300} autoFocus onChange={e => setReason(e.target.value)} error={tried && !reason.trim() ? t('need_note') : undefined} />
    <footer><ErrorNote code={error} /><Cancel word="goBack" disabled={busy} onClick={onBack} /><Btn kind="main" busy={busy}>{t('backToKarigar')}</Btn></footer></form>;
}
function CancelForm({ id, word, onBack, onDirty, onDone, onMissed }: { id: string; word: Key; onBack: () => void; onDirty: (d: boolean) => void; onDone: () => Promise<void>; onMissed: () => void }) {
  const { busy, error, save } = useSave(), [tried, setTried] = useState(false), [reason, setReason] = useState(''), [photos, setPhotos] = useState<string[]>([]); useEffect(() => { onDirty(!!(reason || photos.length) && !busy); }, [reason, photos, busy, onDirty]);
  const send = () => { setTried(true); if (!reason.trim() || !photos.length) return void showProblem(); void save(async () => { try { await post(`/repairs/${id}/cancel`, { reason, photos }); } catch (e) { onMissed(); throw e; } await onDone(); }); };
  return <form className="stepform" noValidate onSubmit={onSubmit(send)}><h3>{t(word)}</h3><Area label={t('whyCancel')} value={reason} rows={2} maxLength={300} autoFocus onChange={e => setReason(e.target.value)} error={tried && !reason.trim() ? t('need_note') : undefined} />
    <PhotoPicker label={t('proofReturned')} ids={photos} onChange={setPhotos} error={tried && !photos.length ? t('need_proof') : undefined} /><footer><ErrorNote code={error} /><Cancel word="goBack" disabled={busy} onClick={onBack} /><Btn kind="danger" busy={busy}>{t(word)}</Btn></footer></form>;
}

/* ---------- The slips ---------- */
/** One product only: every product of a repair can be with another karigar. */
function KarigarSlip({ r, shop, company, onDone }: { r: Full; shop: string; company: string; onDone: () => void }) {
  const out = r.stage !== 'give', given = out ? r.steps.findLast(s => s.step === 'given') : undefined;
  return <SlipMaker number={r.number} shop={shop} company={company} branch={r.branch} maker={out ? r.karigar : null} given={given} due={out ? r.karigarDue : null} onDone={onDone}>
    <SlipItems heads={['workNeeded']} total={grams(out ? r.weightGiven ?? r.weight : r.weightBack ?? r.weight)} items={[{ id: r.id, photo: r.photos[0], name: itemName(r), lines: [r.purityNote, r.item !== 'other' && r.itemNote !== itemName(r) && r.itemNote, given?.note], cells: [workWords(r)], weight: grams(out ? r.weightGiven ?? r.weight : r.weightBack ?? r.weight) }]} />
  </SlipMaker>;
}
/** For the customer: one slip for the whole repair, with all its products. */
function Slip({ r, shop, company, onDone }: { r: Full; shop: string; company: string; onDone: () => void }) {
  const receiver = r.steps.find(s => s.step === 'received'), all = [r, ...r.others].sort((x, y) => x.line - y.line), live = all.filter(x => x.stage !== 'cancelled'), pieces = r.others.length ? live.length ? live : all : [r], oneDay = pieces.every(x => x.promisedOn === pieces[0]!.promisedOn), /** Known once the items are delivered. */ charge = pieces.reduce((n, x) => n + (x.amount ?? 0), 0);
  return <SlipPaper title={t('repairSlip')} number={pieces.length > 1 ? r.repairNo : r.number} file={r.name} shop={shop} company={company} branch={r.branch} terms="repairs" note={t('slipNote')} onDone={onDone} paid={charge ? { label: t('slipCharge'), amount: charge } : undefined}
    info={[{ label: t('customer'), value: r.name, lines: [r.mobile, r.address] }, { label: t('receivedOn'), value: slipDay(dayOf(receiver?.at ?? r.createdAt)) }, ...(oneDay ? [{ label: t('promisedDate'), value: slipDay(pieces[0]!.promisedOn) }] : []), { label: t('receivedBy'), value: receiver?.who ?? r.who.name }]}>
    <SlipItems heads={oneDay ? ['workNeeded'] : ['workNeeded', 'promisedDate']} total={grams(Math.round(pieces.reduce((n, x) => n + x.weight, 0) * 1000) / 1000)} items={pieces.map(x => ({ id: x.id, photo: x.id === r.id ? r.photos[0] : r.others.find(y => y.id === x.id)?.photo ?? undefined, name: itemName(x), lines: [x.purityNote, x.item !== 'other' && x.itemNote !== itemName(x) && x.itemNote, x.estimate !== null && t('estimateWas', { n: money(x.estimate) })], cells: [workWords(x), ...(oneDay ? [] : [slipDay(x.promisedOn)])], weight: grams(x.weight) }))} />
  </SlipPaper>;
}
