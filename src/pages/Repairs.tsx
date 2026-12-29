import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { api, type Item, type Karigar, type Me, type Person, type Repair, type RepairStage, type RepairStep, type Work } from '../api.ts';
import { addDays, day, dayOf, money, time, today, when } from '../time.ts';
import { Btn, ErrorNote, Field, Icon, Pick, Waiting, onSubmit, useLoad, useSave, useToast } from '../ui.tsx';
import { DateField } from '../calendar.tsx';
import { CustomerPick } from '../customer.tsx';
import { Area, Buttons, Drawer, PhotoPicker, Photos, Sort, Status, Switch, branchesOf, post, showProblem, useLive, usePeople, where, type Tone, WorkBtn } from '../work.tsx';
import { t, type Key } from '../words.ts';
import type { Place } from './Entry.tsx';
import './repairs.css';

const ITEMS: Item[] = ['ring', 'necklace', 'earrings', 'bangles', 'chain', 'mangalsutra', 'pendant', 'other'], WORKS: Work[] = ['polish', 'resize', 'tighten', 'join', 'clean', 'other'];
const OPEN = ['give', 'karigar', 'check', 'call', 'deliver'] as const;
/** The six steps. A stage is the step to do next, so a new repair is already on step 2. */
const STEP: Record<RepairStage, number> = { give: 2, karigar: 3, check: 4, call: 5, deliver: 6, delivered: 7, cancelled: 0 };
export const grams = (n: number) => n.toFixed(3) + ' g';
export const itemName = (r: Pick<Repair, 'item' | 'itemNote'>) => r.itemNote ?? t(`item.${r.item}`);
const workWords = (r: Repair) => [...r.work.filter(w => w !== 'other').map(w => t(`work.${w}`)), r.workNote].filter(Boolean).join(', ');
export const daysLate = (d: string) => Math.round((Date.parse(today()) - Date.parse(d)) / 86_400_000);
/** The word and colour of a repair. A late one always says what is late. */
export function repairStatus(r: Repair): [Tone, string] {
  const now = today();
  if (r.stage === 'delivered') return ['good', t('delivered')]; if (r.stage === 'cancelled') return ['plain', t('cancelled')];
  if (r.promisedOn < now) { const n = daysLate(r.promisedOn); return ['late', t(n === 1 ? 'dayLate' : 'daysLate', { n })]; }
  if (r.stage === 'karigar' && r.karigarDue! < now) return ['late', t('karigarLate')]; if (r.stage === 'call' && r.callOn && r.callOn < now) return ['late', t('callLate')];
  if (r.promisedOn === now) return ['due', t('dueToday')]; if (r.stage === 'karigar' && r.karigarDue === now) return ['due', t('backToday')];
  return ['good', t('onTime')];
}
export const okWeight = (s: string) => /^\d{1,6}(\.\d{1,3})?$/.test(s) && Number(s) > 0;
export const Weight = ({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string }) =>
  <Field label={label} value={value} onChange={e => onChange(e.target.value.replace(/[^\d.]/g, ''))} error={error} inputMode="decimal" placeholder="0.000" maxLength={10} autoComplete="off" />;

/* ---------- The page ---------- */
type View = 'open' | 'late' | 'closed'; type SortKey = 'number' | 'name' | 'promised';
interface List { counts: Record<View, number>; stages: Record<(typeof OPEN)[number], number>; repairs: Repair[]; more: boolean }
export function Repairs({ me, place }: { me: Me; place: Place }) {
  const [view, setView] = useState<View>('open'), [stage, setStage] = useState<RepairStage | ''>(''), [who, setWho] = useState(''), [text, setText] = useState(''), [find, setFind] = useState(''), [sort, setSort] = useState<[SortKey, boolean]>(['promised', false]), [page, setPage] = useState(0);
  const [open, setOpen] = useState<string>(), [adding, setAdding] = useState(false), [karigars, setKarigars] = useState(false), team = me.scope === 'team', { data: people = [] } = usePeople(place, 'repairs');
  useEffect(() => { const id = setTimeout(() => { setFind(text.trim()); setPage(0); }, 250); return () => clearTimeout(id); }, [text]);
  const down = view === 'closed' && sort[0] === 'promised' ? !sort[1] : sort[1], query = `${where(place)}&view=${view}${stage && '&stage=' + stage}${who && '&who=' + who}${find && '&find=' + encodeURIComponent(find)}&sort=${sort[0]}${down ? '&down=1' : ''}`;
  const list = useLoad<List>(`/repairs?${query}&page=${page}`), [last, setLast] = useState<List>(); useEffect(() => { if (list.data) setLast(list.data); }, [list.data]); // the old rows stay until the new ones arrive
  const data = list.data ?? (list.error ? undefined : last); useLive(list.reload);
  const show = (v: View, s: RepairStage | '' = '') => { setView(v); setStage(s); setPage(0); }, head = (k: SortKey, label: Key) => <Sort k={k} now={sort[0]} down={down} onSort={k => { setSort([k, k === sort[0] ? !sort[1] : false]); setPage(0); }}>{t(label)}</Sort>;
  const n = data?.counts.open ?? 0, nil = <span className="nil">-</span>;
  return <><div className="lead-row"><div><h2>{data && [n ? t(n === 1 ? 'oneRepair' : 'manyRepairs', { n }) : t('noOpenRepairs'), data.counts.late > 0 && t('nLate', { n: data.counts.late })].filter(Boolean).join(', ')}</h2></div>
      <div className="actions">{team && me.rights.repairs.includes('edit') && <WorkBtn me={me} place={place} module="repairs" icon="staff" onClick={() => setKarigars(true)}>{t('karigars')}</WorkBtn>}{me.rights.repairs.includes('add') && <WorkBtn me={me} place={place} module="repairs" kind="main" icon="plus" onClick={() => setAdding(true)}>{t('newRepair')}</WorkBtn>}</div></div>
    {!data ? <Waiting error={list.error} retry={list.reload} /> : <>
      <div className="card stages" role="group" aria-label={t('stage')}>{OPEN.map(s => <button key={s} type="button" aria-pressed={stage === s} className={data.stages[s] ? '' : 'none'} onClick={() => stage === s ? show('open') : show('open', s)}><b>{data.stages[s]}</b><span>{t(`stage.${s}`)}</span></button>)}</div>
      <section className="card flush repairs">
        <div className="bar"><div className="filters" role="group" aria-label={t('status')}>{(['open', 'late', 'closed'] as const).map(v => <button key={v} type="button" className={v === 'late' && data.counts.late ? 'alarm' : ''} aria-pressed={view === v} onClick={() => show(v)}>{t(`repairs.${v}`)}<b>{data.counts[v]}</b></button>)}</div>
          <div className="tools" role="search"><label className="find"><span className="hidden">{t('searchRepairs')}</span><Icon name="search" /><input type="search" maxLength={80} value={text} onChange={e => setText(e.target.value)} placeholder={t('searchRepairs')} /></label>
            {team && people.length > 1 && <Pick end label={t('employee')} value={who} onChange={v => { setWho(v); setPage(0); }} options={[{ value: '', label: t('any') }, ...people.map(p => ({ value: p.id, label: p.name }))]} />}{(text || who || stage) && <button type="button" className="link" onClick={() => { setText(''); setWho(''); show(view); }}>{t('clearFilters')}</button>}
            {team && data.repairs.length > 0 && <a className="btn file" href={`/api/v1/tenant/repairs-file?${query}`} download>{t('exportExcel')}</a>}</div></div>
        {!data.repairs.length ? <div className="none-yet"><i className="tile"><Icon name="repairs" /></i><h3>{t(find || who || stage ? 'noRepairsMatch' : view === 'open' ? 'noOpenRepairs' : view === 'late' ? 'noLateRepairs' : 'noClosedRepairs')}</h3>{!find && !who && !stage && view === 'open' && me.rights.repairs.includes('add') && branchesOf(me, place, 'repairs').length > 0 && <p>{t('noRepairsHelp')}</p>}</div>
          : <table className="list rlist"><thead><tr>{head('number', 'repair')}{head('name', 'customer')}<th scope="col">{t('stage')}</th><th scope="col">{t('whoHasIt')}</th><th scope="col">{t('weight')}</th>{head('promised', 'promised')}<th scope="col">{t('status')}</th></tr></thead><tbody>
            {data.repairs.map(r => { const [tone, word] = repairStatus(r); return <tr key={r.id}><th scope="row" className="no"><button type="button" className="open-row" onClick={() => setOpen(r.id)}>{r.number}</button><small className="extra-line">{itemName(r)}</small></th>
              <td className="cust"><b>{r.name}</b><small>{r.mobile}</small></td><td className="stg">{t(`stage.${r.stage}`)}</td><td className="has">{r.stage === 'karigar' && r.karigar ? <>{r.karigar.name}<small>{t('karigar')}</small></> : OPEN.includes(r.stage as 'give') ? r.who.name : nil}</td><td className="wt">{grams(r.weightBack ?? r.weightGiven ?? r.weight)}</td><td className="pro">{day(r.promisedOn)}</td><td className="stat"><Status tone={tone}>{word}</Status></td></tr>; })}</tbody></table>}
        {(page > 0 || data.more) && <div className="morerow"><Btn disabled={!page} onClick={() => setPage(page - 1)}>{t('pageBack')}</Btn><span className="help">{t('pageOnly', { n: page + 1 })}</span><Btn disabled={!data.more} onClick={() => setPage(page + 1)}>{t('pageNext')}</Btn></div>}</section></>}
    {adding && <RepairForm me={me} place={place} onClose={() => setAdding(false)} onDone={async id => { show('open'); await list.reload(); setOpen(id); }} />}
    {open && <RepairDrawer key={open} id={open} me={me} place={place} onClose={() => setOpen(undefined)} onChanged={list.reload} />}
    {karigars && <Karigars company={place.company} onClose={() => setKarigars(false)} onChanged={list.reload} />}</>;
}

/* ---------- Receive an item, or correct its details ---------- */
function RepairForm({ me, place, repair: r, onClose, onDone }: { me: Me; place: Place; repair?: Full; onClose: () => void; onDone: (id: string) => Promise<unknown> }) {
  const say = useToast(), { busy, error, save } = useSave(), [tried, setTried] = useState(false), places = branchesOf(me, place, 'repairs'), [branch, setBranch] = useState(r?.branch ?? places[0]!.id), { data: people = [] } = usePeople({ company: place.company, branch }, 'repairs');
  const [start] = useState(() => ({ photos: [] as string[], customer: r?.customer ?? null, item: r?.item as Item | undefined, itemNote: r?.itemNote ?? '', work: r?.work ?? [] as Work[], workNote: r?.workNote ?? '', weight: r ? r.weight.toFixed(3) : '', promisedOn: r?.promisedOn ?? '', userId: r?.who.id ?? me.user.id }));
  const [f, setF] = useState(start), set = (change: Partial<typeof f>) => setF(old => ({ ...old, ...change })), otherWork = f.work.includes('other');
  const problems = { photos: !r && !f.photos.length, customer: !f.customer, item: !f.item, itemNote: f.item === 'other' && !f.itemNote.trim(), work: !f.work.length, workNote: otherWork && !f.workNote.trim(), weight: !okWeight(f.weight), promisedOn: !f.promisedOn };
  const bad = (k: keyof typeof problems, key: Key) => tried && problems[k] ? t(key) : undefined;
  const submit = () => { setTried(true); if (Object.values(problems).some(Boolean)) return void showProblem(); void save(async () => {
    const { photos, weight, customer, ...rest } = f, body = { ...rest, customerId: customer!.id, weight: Number(weight) };
    if (r) { await api('PUT', '/repairs/' + r.id, body); await onDone(r.id); say('saved'); onClose(); }
    else { const { id } = await post<{ id: string }>('/repairs', { ...body, photos, company: place.company, branch }); onClose(); say('repairSaved'); await onDone(id); }
  }); };
  // The person who follows it is always in the list, even when they work somewhere else now.
  const choices: Person[] = [me.user, ...(r ? [r.who] : []), ...people].filter((p, i, all) => all.findIndex(x => x.id === p.id) === i);
  return <Drawer title={r ? t('editRepair', { n: r.number }) : t('newRepair')} dirty={JSON.stringify(f) !== JSON.stringify(start) && !busy} onClose={onClose}><form noValidate onSubmit={onSubmit(submit)}>
    {!r && <PhotoPicker label={t('itemPhoto')} ids={f.photos} onChange={photos => set({ photos })} error={bad('photos', 'need_item_photo')} />}
    {places.length > 1 && !r && <div className="field"><b>{t('branch')}</b><Pick bare label={t('branch')} value={branch} onChange={b => { setBranch(b); set({ userId: me.user.id }); }} options={places.map(b => ({ value: b.id, label: b.name, icon: 'pin' as const }))} /></div>}
    <CustomerPick called me={me} company={place.company} branch={branch} label={t('customer')} value={f.customer} onChange={customer => set({ customer })} error={bad('customer', 'chooseCustomer')} />
    <Buttons<Item> label={t('item')} options={ITEMS.map(value => ({ value, label: t(`item.${value}`) }))} value={f.item ? [f.item] : []} onChange={([item]) => set({ item })} error={bad('item', 'chooseOne')} />
    <Field label={t(f.item === 'other' ? 'whichItem' : 'itemDetails')} value={f.itemNote} onChange={e => set({ itemNote: e.target.value })} placeholder={t('itemDetailsHint')} error={bad('itemNote', 'required')} maxLength={120} autoComplete="off" />
    <Buttons<Work> many label={t('workNeeded')} options={WORKS.map(value => ({ value, label: t(`work.${value}`) }))} value={f.work} onChange={work => set({ work })} error={bad('work', 'chooseWork')} />
    <Field label={t(otherWork ? 'whatWork' : 'workDetails')} value={f.workNote} onChange={e => set({ workNote: e.target.value })} error={bad('workNote', 'required')} maxLength={500} autoComplete="off" />
    <div className="two">{r?.given ? <div className="field"><b>{t('weightG')}</b><p className="fixed">{grams(r.weight)}</p><p className="help">{t('weightFixedHelp')}</p></div> : <Weight label={t('weightG')} value={f.weight} onChange={weight => set({ weight })} error={bad('weight', 'need_weight')} />}
      <DateField label={t('promisedDate')} min={today()} value={f.promisedOn} onChange={promisedOn => set({ promisedOn })} error={bad('promisedOn', 'chooseDate')} /></div>
    {me.rights.repairs.includes('assign') && <div className="field"><b>{t('whoFollows')}</b><Pick bare label={t('whoFollows')} value={f.userId} onChange={userId => set({ userId })} options={choices.map(p => ({ value: p.id, label: p.id === me.user.id ? `${p.name} (${t('me')})` : p.name }))} /></div>}
    <footer><ErrorNote code={error} /><Btn type="button" disabled={busy} onClick={onClose}>{t('cancel')}</Btn><Btn kind="main" busy={busy}>{t(r ? 'saveChanges' : 'saveRepair')}</Btn></footer></form></Drawer>;
}

/* ---------- One repair ---------- */
type Full = Repair & { photos: string[]; given: boolean; steps: RepairStep[] };
const NEXT = { give: 'give', karigar: 'back', check: 'check', call: 'call', deliver: 'deliver' } as const;
/** One repair: where it is, its weights, and only the next step this person may do. */
export function RepairDrawer({ id, me, place, onClose, onChanged }: { id: string; me: Me; place: Place; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const say = useToast(), { data: r, error, reload } = useLoad<Full>('/repairs/' + id), [mode, setMode] = useState<'' | 'edit' | 'cancel'>(''), [dirty, setDirty] = useState(false), [slip, setSlip] = useState(false);
  if (!r) return <Drawer title={t('repair')} onClose={onClose}><div className="content"><Waiting error={error} retry={reload} /></div></Drawer>;
  if (mode === 'edit') return <RepairForm me={me} place={place} repair={r} onClose={() => setMode('')} onDone={async () => { await Promise.all([reload(), onChanged()]); }} />;
  const [tone, word] = repairStatus(r), step = STEP[r.stage], isOpen = step > 0 && step < 7, next = isOpen ? NEXT[r.stage as (typeof OPEN)[number]] : undefined, shop = me.companies.find(c => c.id === place.company)!;
  const done = async () => { await Promise.all([reload(), onChanged()]); say('saved'); setDirty(false); onClose(); }, missed = () => void reload();
  const last = r.weightBack ?? r.weightGiven, gap = last === null ? 0 : Math.round((last - r.weight) * 1000) / 1000, gapNote = [...r.steps].reverse().find(s => (s.step === 'back' || s.step === 'given') && s.note)?.note;
  const ready = r.stage === 'call' || r.stage === 'deliver', message = t(ready ? 'waReady' : 'waReceived', { name: r.name, item: r.itemNote ?? itemName(r).toLowerCase(), number: r.number, date: day(r.promisedOn), shop: shop.name });
  const journey = <section className="journey"><h3>{t('journey')}</h3><ol>{r.steps.map(s => <li key={s.id} className={s.step === 'failed' || s.step === 'cancelled' ? 'bad' : ''}><div><b>{t(`did.repair.${s.step}`, { karigar: s.karigar ?? '' })}</b><time>{when(s.at)}</time></div><small>{[s.who, s.weight !== null && grams(s.weight), s.dueOn && t(s.step === 'given' ? 'dueBack' : 'callOnDay', { day: day(s.dueOn).replace(/^To|^Ye/, w => w.toLowerCase()) })].filter(Boolean).join(', ')}</small>{s.note && <p className="words">{s.note}</p>}{s.photos.length > 0 && <Photos ids={s.photos} />}</li>)}</ol></section>, acting = mode === 'cancel' || !!next && r.can[next];
  return <Drawer title={r.number} sub={<><Status tone={tone}>{word}</Status>{r.name}{isOpen && `, ${t('promisedOn', { day: day(r.promisedOn) })}`}</>} dirty={dirty} onClose={onClose}>
    <div className="content repair">
      {isOpen && <div className="way"><div className="track" aria-hidden="true">{[1, 2, 3, 4, 5, 6].map(n => <i key={n} className={n < step ? 'done' : n === step ? 'now' : ''} />)}</div><p><b>{t(`stage.${r.stage}`)}</b><span>{t('stepOf', { n: step })}</span></p></div>}
      <div className="piece">{r.photos[0] && <a href={'/api/v1/tenant/photos/' + r.photos[0]} target="_blank" rel="noreferrer"><img src={'/api/v1/tenant/photos/' + r.photos[0]} alt={t('itemPhoto')} /></a>}<div><b>{itemName(r)}</b><p>{workWords(r)}</p>{r.karigar && <p>{t('karigarIs', { name: r.karigar.name })}{r.stage === 'karigar' && `, ${t('returnsOn', { day: day(r.karigarDue!).replace(/^To|^Ye/, w => w.toLowerCase()) })}`}</p>}</div></div>
      {r.photos.length > 1 && <Photos ids={r.photos.slice(1)} />}
      <div className="weights"><p><span>{t('received')}</span><b>{grams(r.weight)}</b></p><p><span>{t('toKarigar')}</span><b>{r.weightGiven === null ? '-' : grams(r.weightGiven)}</b></p><p><span>{t('returned')}</span><b>{r.weightBack === null ? '-' : grams(r.weightBack)}</b></p></div>
      {gap !== 0 && <p className="note warn"><b>{t(gap < 0 ? 'less' : 'moreWeight', { n: grams(Math.abs(gap)) })}</b>{gapNote && <span className="words">{gapNote}</span>}</p>}
      {r.stage === 'give' && r.reason && <p className="note bad"><b>{t('didNotPass')}</b><span className="words">{r.reason}</span></p>}{r.stage === 'cancelled' && <p className="note bad"><b>{t('cancelled')}</b><span className="words">{r.reason}</span></p>}
      <div className="tools3"><a className="btn" href={'tel:+91' + r.mobile}><Icon name="phone" />{t('callBtn')}</a><a className="btn" href={`https://wa.me/91${r.mobile}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" onClick={() => { if (r.can.edit) void post(`/repairs/${id}/message`).then(reload, () => {}); }}><Icon name="chat" />WhatsApp</a><Btn icon="slip" onClick={() => setSlip(true)}>{t('slip')}</Btn></div>
      {r.stage === 'delivered' && r.amount !== null && <dl><div><dt>{t('charged')}</dt><dd>{money(r.amount)}</dd></div></dl>}
      {!acting && journey}
    </div>
    {mode === 'cancel' ? <CancelForm id={id} onBack={() => { setMode(''); setDirty(false); }} onDirty={setDirty} onDone={done} onMissed={missed} />
      : next && r.can[next] ? <StepForm key={r.stage} r={r} place={place} onDirty={setDirty} onDone={done} onMissed={missed} after={journey} more={<StepMore r={r} setMode={setMode} />} />
      : isOpen && <footer>{r.can.edit ? <StepMore r={r} setMode={setMode} /> : null}{r.stage === 'check' && r.can.edit && <p className="help grow">{t('waitsForCheck')}</p>}</footer>}
    {slip && <Slip r={r} shop={shop.name} branch={shop.branches.find(b => b.id === r.branch)?.name ?? ''} onDone={() => setSlip(false)} />}</Drawer>;
}
const StepMore = ({ r, setMode }: { r: Full; setMode: (m: 'edit' | 'cancel') => void }) => <span className="left row">{r.can.cancel && <Btn type="button" kind="quiet" onClick={() => setMode('cancel')}>{t('cancelRepair')}</Btn>}{r.can.edit && <Btn type="button" onClick={() => setMode('edit')}>{t('edit')}</Btn>}</span>;

/** The form for the next step, with what happened before below it. */
function StepForm({ r, place, more, after, onDirty, onDone, onMissed }: { r: Full; place: Place; more: ReactNode; after: ReactNode; onDirty: (d: boolean) => void; onDone: () => Promise<void>; onMissed: () => void }) {
  const before = r.stage === 'karigar' ? r.weightGiven! : r.weightBack ?? r.weight, { busy, error, save } = useSave(), [tried, setTried] = useState(false), [ask, setAsk] = useState(false);
  const [start] = useState(() => ({ karigarId: r.karigar?.id ?? '', weight: r.stage === 'give' ? before.toFixed(3) : '', dueOn: '', note: '', photos: [] as string[], result: '', on: addDays(today(), 1), amount: '' })), [f, setF] = useState(start), set = (change: Partial<typeof f>) => setF(old => ({ ...old, ...change }));
  const changed = JSON.stringify(f) !== JSON.stringify(start); useEffect(() => { onDirty(changed && !busy); }, [changed, busy, onDirty]);
  const list = useLoad<Karigar[]>(`/karigars?company=${place.company}`), active = (list.data ?? []).filter(k => k.active), gap = okWeight(f.weight) ? Math.round((Number(f.weight) - before) * 1000) / 1000 : 0;
  const s = r.stage, chosen = active.some(k => k.id === f.karigarId) ? f.karigarId : '';
  const problems = { karigar: s === 'give' && !chosen, weight: (s === 'give' || s === 'karigar') && !okWeight(f.weight), dueOn: s === 'give' && !f.dueOn, note: gap !== 0 && !f.note.trim(), result: (s === 'check' || s === 'call') && !f.result, reason: s === 'check' && f.result === 'failed' && !f.note.trim(), on: s === 'call' && f.result === 'later' && !f.on, amount: !/^\d{0,10}(\.\d{0,2})?$/.test(f.amount) };
  const send = () => { setTried(true); if (Object.values(problems).some(Boolean)) return void showProblem(); void save(async () => {
    const weight = Number(f.weight), body = s === 'give' ? { karigarId: chosen, weight, dueOn: f.dueOn, note: f.note } : s === 'karigar' ? { weight, note: f.note, photos: f.photos } : s === 'check' ? { ok: f.result === 'passed', reason: f.note } : s === 'call' ? { result: f.result, on: f.result === 'later' ? f.on : null, note: f.note } : { amount: f.amount && f.amount !== '.' ? Number(f.amount) : null, note: f.note };
    try { await post(`/repairs/${r.id}/${NEXT[s as (typeof OPEN)[number]]}`, body); } catch (e) { onMissed(); throw e; } await onDone();
  }); };
  const weight = <Weight label={t(s === 'give' ? 'weightGiven' : 'weightBack')} value={f.weight} onChange={v => set({ weight: v })} error={tried && problems.weight ? t('need_weight') : undefined} />;
  const why = gap !== 0 && <div className="remind"><h3>{t(gap < 0 ? 'less' : 'moreWeight', { n: grams(Math.abs(gap)) })}</h3><Field label={t('whyDifferent')} value={f.note} onChange={e => set({ note: e.target.value })} error={tried && problems.note ? t('need_weight_note') : undefined} maxLength={300} autoComplete="off" /></div>;
  const note = <Field label={t('noteOptional')} value={f.note} onChange={e => set({ note: e.target.value })} maxLength={300} autoComplete="off" />;
  return <form className="stepform" noValidate onSubmit={onSubmit(send)}><h3>{t(`do.${s as (typeof OPEN)[number]}`)}</h3>
    {s === 'give' && <><div className="field"><b>{t('whichKarigar')}</b>{active.length > 0 && <Pick bare label={t('whichKarigar')} value={chosen} onChange={karigarId => set({ karigarId })} options={[...(chosen ? [] : [{ value: '', label: t('chooseKarigar') }]), ...active.map(k => ({ value: k.id, label: k.name, help: k.mobile ?? undefined }))]} />}{list.data && !active.length && !ask && <p className="help">{t('noKarigars')}</p>}{tried && problems.karigar && <p className="error">{t('chooseKarigar')}</p>}
        {ask ? <NewKarigar company={place.company} onClose={() => setAsk(false)} onAdded={async id => { await list.reload(); set({ karigarId: id }); setAsk(false); }} /> : <button type="button" className="link" onClick={() => setAsk(true)}>{t('addKarigar')}</button>}</div>
      <div className="two">{weight}<DateField label={t('returnDate')} min={today()} value={f.dueOn} onChange={dueOn => set({ dueOn })} error={tried && problems.dueOn ? t('chooseDate') : undefined} /></div>{why || note}</>}
    {s === 'karigar' && <>{weight}{why || note}<PhotoPicker label={t('photoBack')} ids={f.photos} onChange={photos => set({ photos })} /></>}
    {s === 'check' && <><Buttons look="two-big" label={t('isItGood')} options={[{ value: 'passed', label: t('checkPass') }, { value: 'failed', label: t('checkFail') }]} value={f.result ? [f.result] : []} onChange={([result]) => set({ result })} error={tried && problems.result ? t('chooseOne') : undefined} />{f.result === 'failed' ? <Field label={t('whatIsWrong')} value={f.note} onChange={e => set({ note: e.target.value })} error={tried && problems.reason ? t('need_note') : undefined} maxLength={300} autoComplete="off" /> : f.result && note}</>}
    {s === 'call' && <><Buttons look="three" label={t('customerSaid')} options={[{ value: 'informed', label: t('informed') }, { value: 'no_answer', label: t('noAnswer') }, { value: 'later', label: t('callLater') }]} value={f.result ? [f.result] : []} onChange={([result]) => set({ result })} error={tried && problems.result ? t('chooseOne') : undefined} />{f.result === 'later' && <DateField label={t('callOn')} min={today()} value={f.on} onChange={on => set({ on })} error={tried && problems.on ? t('need_date') : undefined} />}{f.result && note}</>}
    {s === 'deliver' && <><Field label={t('chargedOptional')} value={f.amount} onChange={e => set({ amount: e.target.value.replace(/[^\d.]/g, '') })} error={tried && problems.amount ? t('invalid') : undefined} inputMode="decimal" maxLength={13} autoComplete="off" />{note}</>}
    {after}<footer>{more}<ErrorNote code={error} /><Btn kind="main" busy={busy}>{t(`act.${s as (typeof OPEN)[number]}`)}</Btn></footer></form>;
}
function CancelForm({ id, onBack, onDirty, onDone, onMissed }: { id: string; onBack: () => void; onDirty: (d: boolean) => void; onDone: () => Promise<void>; onMissed: () => void }) {
  const { busy, error, save } = useSave(), [tried, setTried] = useState(false), [reason, setReason] = useState(''), [photos, setPhotos] = useState<string[]>([]); useEffect(() => { onDirty(!!(reason || photos.length) && !busy); }, [reason, photos, busy, onDirty]);
  const send = () => { setTried(true); if (!reason.trim() || !photos.length) return void showProblem(); void save(async () => { try { await post(`/repairs/${id}/cancel`, { reason, photos }); } catch (e) { onMissed(); throw e; } await onDone(); }); };
  return <form className="stepform" noValidate onSubmit={onSubmit(send)}><h3>{t('cancelRepair')}</h3><Area label={t('whyCancel')} value={reason} rows={2} maxLength={300} autoFocus onChange={e => setReason(e.target.value)} error={tried && !reason.trim() ? t('need_note') : undefined} />
    <PhotoPicker label={t('proofReturned')} ids={photos} onChange={setPhotos} error={tried && !photos.length ? t('need_proof') : undefined} /><footer><ErrorNote code={error} /><Btn type="button" disabled={busy} onClick={onBack}>{t('goBack')}</Btn><Btn kind="danger" busy={busy}>{t('cancelRepair')}</Btn></footer></form>;
}

/* ---------- Karigars ---------- */
function NewKarigar({ company, onAdded, onClose }: { company: string; onAdded: (id: string) => Promise<void>; onClose: () => void }) {
  const { busy, error, save } = useSave(), [name, setName] = useState(''), [mobile, setMobile] = useState(''), [tried, setTried] = useState(false);
  const add = () => { setTried(true); if (!name.trim() || !/^(\d{10})?$/.test(mobile)) return; void save(async () => { const { id } = await post<{ id: string }>('/karigars', { company, name, mobile }); await onAdded(id); }); };
  // Not a form of its own, because it can be inside one.
  return <div className="newkarigar" onKeyDown={e => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); add(); } }}><div className="two"><Field label={t('karigarName')} value={name} onChange={e => setName(e.target.value)} error={tried && !name.trim() ? t('required') : undefined} maxLength={80} autoFocus autoComplete="off" /><Field label={t('mobileOptional')} value={mobile} onChange={e => setMobile(e.target.value.replace(/\D/g, ''))} error={tried && !/^(\d{10})?$/.test(mobile) ? t('mobile10') : undefined} type="tel" inputMode="numeric" maxLength={10} autoComplete="off" /></div>
    <ErrorNote code={error} /><div className="row end"><Btn type="button" disabled={busy} onClick={onClose}>{t('cancel')}</Btn><Btn type="button" kind="main" busy={busy} onClick={add}>{t('add')}</Btn></div></div>;
}
function Karigars({ company, onClose, onChanged }: { company: string; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const say = useToast(), { data, error, reload } = useLoad<Karigar[]>(`/karigars?company=${company}`), [adding, setAdding] = useState(false), [edit, setEdit] = useState<Karigar>(), { busy, error: problem, setError, save } = useSave();
  const store = () => { if (!edit!.name.trim() || !/^(\d{10})?$/.test(edit!.mobile ?? '')) return setError('invalid'); void save(async () => { await api('PUT', '/karigars/' + edit!.id, { name: edit!.name, mobile: edit!.mobile ?? '', active: edit!.active }); await Promise.all([reload(), onChanged()]); say('saved'); setEdit(undefined); }); };
  return <Drawer title={t('karigars')} sub={t('karigarsHelp')} dirty={!!edit && !busy && JSON.stringify(edit) !== JSON.stringify(data?.find(k => k.id === edit.id))} onClose={onClose}><div className="content">
    {adding ? <NewKarigar company={company} onClose={() => setAdding(false)} onAdded={async () => { await reload(); setAdding(false); say('saved'); }} /> : <div><Btn icon="plus" onClick={() => setAdding(true)}>{t('addKarigar')}</Btn></div>}
    {!data ? <Waiting error={error} retry={reload} /> : !data.length ? !adding && <p className="help">{t('noKarigars')}</p> : <ul className="karigars">{data.map(k => edit?.id === k.id ? <li key={k.id} className="editing"><div className="two"><Field label={t('karigarName')} value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} maxLength={80} autoComplete="off" /><Field label={t('mobileOptional')} value={edit.mobile ?? ''} onChange={e => setEdit({ ...edit, mobile: e.target.value.replace(/\D/g, '') })} type="tel" inputMode="numeric" maxLength={10} autoComplete="off" /></div>
        <Switch label={t('karigarOn')} help={t('karigarOnHelp')} checked={edit.active} onChange={active => setEdit({ ...edit, active })} /><ErrorNote code={problem} /><div className="row end"><Btn disabled={busy} onClick={() => { setEdit(undefined); setError(undefined); }}>{t('cancel')}</Btn><Btn kind="main" busy={busy} onClick={store}>{t('save')}</Btn></div></li>
      : <li key={k.id}><span><b>{k.name}</b><small>{[k.mobile, k.items ? t(k.items === 1 ? 'hasOneItem' : 'hasItems', { n: k.items }) : t('hasNoItems')].filter(Boolean).join(', ')}</small></span>{!k.active && <Status tone="plain">{t('switchedOff')}</Status>}<Btn aria-label={`${t('edit')}: ${k.name}`} disabled={!!edit} onClick={() => setEdit(k)}>{t('edit')}</Btn></li>)}</ul>}</div></Drawer>;
}

/* ---------- The slip for the customer ---------- */
function Slip({ r, shop, branch, onDone }: { r: Full; shop: string; branch: string; onDone: () => void }) {
  const receiver = r.steps.find(s => s.step === 'received');
  return <SlipPaper title={t('repairSlip')} number={r.number} name={r.name} shop={shop} branch={branch} photos={r.photos.slice(0, 1)} note={t('slipNote')} onDone={onDone} rows={[['receivedOn', slipTime(receiver?.at ?? r.createdAt)], ['customer', r.name], ['mobile', r.mobile],
    ['item', r.itemNote && r.item !== 'other' ? `${t(`item.${r.item}`)}, ${r.itemNote}` : itemName(r)], ['weight', grams(r.weight)], ['workNeeded', workWords(r)], ['promisedDate', slipDay(r.promisedOn)], ['receivedBy', receiver?.who ?? r.who.name]]} />;
}
/** Only seen on paper: the print window can also save it as a PDF. Used by repairs and orders. */
export function SlipPaper({ title, number, name, shop, branch, rows, photos, note, onDone }: { title: string; number: string; name: string; shop: string; branch: string; /** The number is for a word such as "Item 1". */ rows: [Key, string, number?][]; photos: string[]; note: string; onDone: () => void }) {
  const root = useMemo(() => { const e = document.createElement('div'); e.className = 'slip'; return e; }, []);
  useEffect(() => {
    let off = false; document.body.append(root); const page = document.title; document.title = `${number} ${name}`;
    void Promise.all([...root.querySelectorAll('img')].map(i => i.decode().catch(() => {}))).then(() => { if (!off) { window.print(); onDone(); } });
    return () => { off = true; document.title = page; root.remove(); };
  }, []); // eslint-disable-line
  return createPortal(<article><header><div><h1>{shop}</h1><p>{branch}</p></div><div><small>{title}</small><b>{number}</b></div></header>
    <div className="slipbody"><table><tbody>{rows.map(([k, v, n]) => <tr key={k + (n ?? '')}><th>{t(k, { n: n ?? '' })}</th><td>{v}</td></tr>)}</tbody></table>{photos.length > 0 && <div className="slipphotos">{photos.slice(0, 4).map(p => <img key={p} src={'/api/v1/tenant/photos/' + p} alt="" />)}</div>}</div>
    <footer><p>{note}</p><div><span>{t('signCustomer')}</span><span>{t('signShop')}</span></div></footer></article>, root);
}
export const slipDay = (d: string) => new Date(d + 'T12:00:00+05:30').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
export const slipTime = (iso: string) => `${slipDay(dayOf(iso))}, ${time(iso)}`;
