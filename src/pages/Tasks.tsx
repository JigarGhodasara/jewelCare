import { useEffect, useState } from 'react';
import { api, type Me, type Priority, type Repeats, type Task, type Voice } from '../api.ts';
import { addDays, day, dayOf, inputTime, small, time, toIso, today, when } from '../time.ts';
import { Btn, Choice, Confirm, ErrorNote, Field, Icon, Pick, PickMany, Waiting, onSubmit, useLoad, useSave, useToast } from '../ui.tsx';
import { DateField } from '../calendar.tsx';
import { Area, Buttons, Cancel, Drawer, History, PhotoPicker, Photos, Sort, Status, showProblem, Switch, branchesOf, post, useLive, usePeople, where, withMe, type Step, type Tone, WorkBtn } from '../work.tsx';
import { t, type Key } from '../words.ts';
import { CallById } from './Inquiries.tsx';
import type { Place } from './Entry.tsx';
import { Voices, sendVoice, type Clip } from '../voice.tsx';
import './repairs.css';
import './orders.css';

type View = 'all' | 'open' | 'late' | 'check' | 'done'; type SortKey = 'due' | 'title' | 'who';
interface List { counts: Record<View, number>; tasks: Task[]; more: boolean }
const EVERY = { daily: 'everyDay', weekly: 'everyWeek', monthly: 'everyMonth' } as const;
const isOpen = (x: Task) => x.status === 'assigned' || x.status === 'started' || x.status === 'not_done';
/** The word and colour for a task. Overdue is worked out from the due time. */
export function stateOf(x: Task): [Tone, Key] {
  if (x.status === 'submitted') return ['check', 'submitted']; if (x.status === 'done') return ['good', 'done']; if (x.status === 'not_done') return ['late', 'not_done'];
  if (new Date(x.dueAt) < new Date()) return ['late', 'overdue']; return dayOf(x.dueAt) === today() ? ['due', 'dueToday'] : ['plain', x.status];
}
const dueWords = (x: Task) => x.kind === 'call' ? day(dayOf(x.dueAt)) : when(x.dueAt); // a call has a day, not a time

/** One row of tabs, as in Orders and Repairs. */
const TABS = ['all', 'open', 'late', 'check', 'done'] as const;
export function Tasks({ me, place }: { me: Me; place: Place }) {
  const [view, setView] = useState<View>('all'), [who, setWho] = useState(''), [text, setText] = useState(''), [find, setFind] = useState(''), [sort, setSort] = useState<[SortKey, boolean]>(['due', false]), [page, setPage] = useState(0);
  const [open, setOpen] = useState<Task>(), [adding, setAdding] = useState(false), team = me.scope === 'team', { data: people = [] } = usePeople(place, 'tasks');
  useEffect(() => { const id = setTimeout(() => { setFind(text.trim()); setPage(0); }, 250); return () => clearTimeout(id); }, [text]);
  const down = view === 'done' && sort[0] === 'due' ? !sort[1] : sort[1], list = useLoad<List>(`/tasks?${where(place)}&view=${view}&page=${page}${who && '&who=' + who}${find && '&find=' + encodeURIComponent(find)}&sort=${sort[0]}${down ? '&down=1' : ''}`);
  const [last, setLast] = useState<List>(); useEffect(() => { if (list.data) setLast(list.data); }, [list.data]); // the old rows stay until the new ones arrive
  const data = list.data ?? (list.error ? undefined : last), n = data?.counts, asked = !!(find || who); useLive(list.reload);
  const go = (v: View) => { setView(v); setPage(0); }, head = (k: SortKey, label: Key) => <Sort k={k} now={sort[0]} down={down} onSort={k => { setSort([k, k === sort[0] ? !sort[1] : false]); setPage(0); }}>{t(label)}</Sort>;
  return <><div className="lead-row"><div><h2>{n && [!n.open ? t('noTasksToDo') : t(n.open === 1 ? 'oneTask' : 'manyTasks', { n: n.open }), n.check > 0 && t('toCheckN', { n: n.check }), n.late > 0 && t('overdueN', { n: n.late })].filter(Boolean).join(', ')}</h2></div>
      <div className="actions">{me.rights.tasks.includes('add') && <WorkBtn me={me} place={place} module="tasks" kind="main" icon="plus" onClick={() => setAdding(true)}>{t('assignTask')}</WorkBtn>}</div></div>
    {!data ? <Waiting error={list.error} retry={list.reload} /> : <section className="card flush repairs ordertabs">
      <div className="bar"><div className="filters" role="group" aria-label={t('status')}>{TABS.map(v => <button key={v} type="button" aria-pressed={view === v} onClick={() => go(v)}>{t(v === 'all' ? 'all' : `view.${v}`)}<b>{data.counts[v]}</b></button>)}</div>
        <div className="tools" role="search"><label className="find"><span className="hidden">{t('searchTasks')}</span><Icon name="search" /><input type="search" maxLength={80} value={text} onChange={e => setText(e.target.value)} placeholder={t('searchTasks')} /></label>
          {team && withMe(me, people).length > 1 && <Pick end label={t('employee')} value={who} onChange={v => { setWho(v); setPage(0); }} options={[{ value: '', label: t('any') }, ...withMe(me, people)]} />}{(text || who) && <button type="button" className="link" onClick={() => { setText(''); setWho(''); setPage(0); }}>{t('clearFilters')}</button>}</div></div>
      {!data.tasks.length ? <div className="none-yet"><i className="tile"><Icon name="tasks" /></i><h3>{t(asked ? 'noTasksMatch' : 'noTasks')}</h3>{!asked && view === 'all' && <p>{t('noTasksHelp')}</p>}</div>
        : <table className="list rlist tlist"><thead><tr>{head('title', 'task')}{head('who', 'employee')}<th scope="col">{t('priority')}</th>{head('due', 'due')}<th scope="col">{t('status')}</th></tr></thead><tbody>
          {data.tasks.map(x => { const [tone, word] = stateOf(x), extra = [x.repeats !== 'never' && t(EVERY[x.repeats]), x.photoNeeded && isOpen(x) && t('photoNeededShort'), x.status === 'not_done' && x.reason].filter(Boolean).join(', '); return <tr key={x.id}>
            <th scope="row" className="no"><button type="button" className="open-row" onClick={() => setOpen(x)}>{x.title}{x.voice && <span className="hasvoice" role="img" aria-label={t('hasVoice')} title={t('hasVoice')}><Icon name="mic" /></span>}</button>{extra && <small className="extra-line">{extra}</small>}</th>
            <td className="cust"><b>{x.who.name}</b></td><td className={`stg ${x.priority}`}>{t(x.priority)}</td><td className="pro">{dueWords(x)}</td><td className="stat"><Status tone={tone}>{t(word)}</Status></td></tr>; })}</tbody></table>}
      {(page > 0 || data.more) && <div className="morerow"><Btn disabled={!page} onClick={() => setPage(page - 1)}>{t('pageBack')}</Btn><span className="help">{t('pageN', { n: page + 1, all: Math.ceil(data.counts[view] / 50) })}</span><Btn disabled={!data.more} onClick={() => setPage(page + 1)}>{t('pageNext')}</Btn></div>}</section>}
    {adding && <TaskForm me={me} place={place} onClose={() => setAdding(false)} onDone={async () => { go('all'); await list.reload(); }} />}
    {open && (open.kind === 'call' && isOpen(open) ? <CallById id={open.id} place={{ company: place.company, branch: open.branch }} onClose={() => setOpen(undefined)} onChanged={list.reload} /> : <TaskDrawer key={open.id} id={open.id} me={me} place={place} onClose={() => setOpen(undefined)} onChanged={list.reload} />)}</>;
}

/** A new task, or changes to one. Choosing several people makes a separate copy for each. */
export function TaskForm({ me, place, task, photos: had = [], onClose, onDone }: { me: Me; place: Place; task?: Task; photos?: string[]; onClose: () => void; onDone: () => Promise<unknown> }) {
  const say = useToast(), { busy, error, save } = useSave(), [tried, setTried] = useState(false), places = branchesOf(me, place, 'tasks'), [branch, setBranch] = useState(task?.branch ?? places[0]!.id), { data } = usePeople({ company: place.company, branch }, 'tasks');
  // The Owner is not in the list of employees, but can always take a task. "Me" is the first name.
  const again = task?.status === 'not_done', people = [me.user, ...(data ?? []).filter(p => p.id !== me.user.id)].filter(p => p.id === me.user.id ? me.user.role === 'Owner' || !!data?.some(x => x.id === p.id) : me.rights.tasks.includes('assign')).concat(task && !again && data && task.who.id !== me.user.id && !data.some(p => p.id === task.who.id) ? [task.who] : []), early = Number(inputTime(new Date().toISOString()).slice(0, 2)) < 16;
  const passed = again && new Date(task.dueAt) <= new Date(), kept = passed ? undefined : task; // given again: choose the person afresh, and a new time if the old one has passed
  const [start] = useState(() => ({ title: task?.title ?? '', description: task?.description ?? '', people: task && !again ? [task.who.id] : [] as string[], date: kept ? dayOf(kept.dueAt) : early ? today() : addDays(today(), 1), time: kept ? inputTime(kept.dueAt) : early ? '18:00' : '11:00', priority: task?.priority ?? 'normal' as Priority, repeats: task?.repeats ?? 'never' as Repeats, photoNeeded: task?.photoNeeded ?? false, checkNeeded: task?.checkNeeded ?? true, photos: had }));
  const [f, setF] = useState(start), set = (change: Partial<typeof f>) => setF(old => ({ ...old, ...change })), n = f.people.length, onlyMe = n === 1 && f.people[0] === me.user.id;
  const names = people.map(p => ({ value: p.id, label: p.id === me.user.id ? `${p.name} (${t('me')})` : p.name }));
  const problems = { title: !f.title.trim(), people: !n, date: !f.date, time: !f.time }, opts = <V extends string>(...v: V[]) => v.map(value => ({ value, label: t(value as Key) }));
  const submit = () => { setTried(true); if (Object.values(problems).some(Boolean)) return void showProblem(); void save(async () => {
    const { people, date, time, ...rest } = f, body = { ...rest, dueAt: kept && date === start.date && time === start.time ? kept.dueAt : toIso(date, time) };
    if (task) await api('PUT', '/tasks/' + task.id, { ...body, assignedTo: people[0] }); else await post('/tasks', { ...body, people, company: place.company, branch });
    await onDone(); say(task && !again ? 'saved' : 'taskAssigned'); onClose();
  }); };
  const dirty = JSON.stringify(f) !== JSON.stringify(start) && !busy;
  return <Drawer title={t(again ? 'assignAgain' : task ? 'editTask' : 'assignTask')} dirty={dirty} wide onClose={onClose}><form noValidate onSubmit={onSubmit(submit)}>
    {again && <p className="note bad"><b>{t('saidNotDone', { name: task.who.name })}</b><span className="words">{task.reason}</span></p>}
    <Field label={t('whatToDo')} value={f.title} onChange={e => set({ title: e.target.value })} placeholder={t('whatToDoHint')} error={tried && problems.title ? t('required') : undefined} maxLength={120} autoFocus={!task} autoComplete="off" />
    <div className="pair">{places.length > 1 && !task && <div className="field"><b>{t('branch')}</b><Pick bare label={t('branch')} value={branch} onChange={b => { setBranch(b); set({ people: [] }); }} options={places.map(b => ({ value: b.id, label: b.name, icon: 'pin' as const }))} /></div>}
    {data && !people.length ? <p className="note">{t('noPeople')}</p> : <div className="field"><b>{t('whoWill')}</b>{task ? <Pick bare label={t('whoWill')} value={f.people[0] ?? ''} onChange={id => set({ people: id ? [id] : [] })} options={[...(n ? [] : [{ value: '', label: t('chooseWho') }]), ...names]} />
      : <PickMany label={t('whoWill')} empty={t('chooseWho')} help={t('chooseSeveral')} options={names} value={f.people} onChange={people => set({ people })} />}{tried && problems.people && <p className="error">{t('choosePerson')}</p>}{n > 1 && <p className="help">{t('eachOwn')}</p>}</div>}
    <div className="two"><DateField label={t('dueDate')} min={today()} value={f.date} onChange={date => set({ date })} error={tried && problems.date ? t('chooseDate') : undefined} /><Field label={t('dueTime')} type="time" value={f.time} onChange={e => set({ time: e.target.value })} error={tried && problems.time ? t('chooseTime') : undefined} /></div></div>
    <div className="pair"><Choice<Priority> label={t('priority')} options={opts('normal', 'high', 'urgent')} value={f.priority} onChange={priority => set({ priority })} />
    {(!task || task.repeats === 'never' || task.stillRepeats) && <Choice<Repeats> label={t('repeat')} options={opts('never', 'daily', 'weekly', 'monthly')} value={f.repeats} onChange={repeats => set({ repeats })} />}</div>
    <div className="pair"><Switch label={t('photoNeeded')} help={t('photoNeededHelp')} checked={f.photoNeeded} onChange={photoNeeded => set({ photoNeeded })} />{!onlyMe && <Switch label={t('willCheck')} help={t('willCheckHelp')} checked={f.checkNeeded} onChange={checkNeeded => set({ checkNeeded })} />}</div>
    <div className="pair"><Area label={t('moreDetails')} value={f.description} onChange={e => set({ description: e.target.value })} maxLength={2000} /><PhotoPicker label={t('photos')} ids={f.photos} onChange={photos => set({ photos })} /></div>
    <footer><ErrorNote code={error} /><Cancel disabled={busy} onClick={onClose} /><Btn kind="main" busy={busy}>{task && !again ? t('saveChanges') : n > 1 ? t('assignN', { n }) : t('assign1')}</Btn></footer></form></Drawer>;
}

type Full = Task & { photos: string[]; proof: string[]; voices: Voice[]; history: Step[] };
/** One task: what to do, what was sent, and only the buttons this person may use. */
export function TaskDrawer({ id, give, back, me, place, onClose, onChanged }: { id: string; give?: boolean; /** Opens at the reason for sending it back. */ back?: boolean; me: Me; place: Place; onClose: () => void; onChanged: () => Promise<unknown> }) {
  const say = useToast(), { data: x, error, reload } = useLoad<Full>('/tasks/' + id), { busy, error: problem, setError, save } = useSave();
  const [mode, setMode] = useState<'' | 'edit' | 'back' | 'cannot' | 'remove'>(give ? 'edit' : back ? 'back' : ''), [note, setNote] = useState(''), [reason, setReason] = useState(''), [proof, setProof] = useState<string[]>(), [clip, setClip] = useState<Clip>(), [recording, setRecording] = useState(false);
  if (!x) return <Drawer title={t('task')} onClose={onClose}><div className="content"><Waiting error={error} retry={reload} /></div></Drawer>;
  if (mode === 'edit' && x.can.edit) return <TaskForm me={me} place={place} task={x} photos={x.photos} onClose={() => give ? onClose() : setMode('')} onDone={async () => { await Promise.all([reload(), onChanged()]); }} />;
  const [tone, word] = stateOf(x), sent = proof ?? x.proof, step = (name: string, body?: object, stay = false) => void save(async () => { try { if (clip && (name === 'complete' || name === 'not-done')) { await sendVoice(id, clip); setClip(undefined); } /* recorded but not sent yet */ await post(`/tasks/${id}/${name}`, body); } catch (e) { void reload(); throw e; } await Promise.all([reload(), onChanged()]); setMode(''); setReason(''); if (!stay) { say('saved'); onClose(); } });
  const why = (name: string, label: Key, button: Key, quick?: Key[]) => <form noValidate onSubmit={onSubmit(() => reason.trim() ? step(name, { reason }) : setError('need_reason'))}>{quick && <Buttons look="why small" label={t(label)} options={quick.map(k => ({ value: t(k), label: t(k) }))} value={[reason]} onChange={([r]) => setReason(r!)} />}<Area label={quick ? t('whyNotOther') : t(label)} value={reason} maxLength={300} autoFocus={!quick} onChange={e => { setReason(e.target.value); setError(undefined); }} /><footer><ErrorNote code={problem} /><Cancel disabled={busy} onClick={() => { setMode(''); setReason(''); setError(undefined); }} /><Btn kind={name === 'send-back' ? 'main' : 'danger'} busy={busy}>{t(button)}</Btn></footer></form>;
  const facts: [Key, string | false][] = [['assignedTo', x.who.name], ['givenBy', x.by.name], ['due', dueWords(x)], ['priority', x.priority !== 'normal' && t(x.priority)], ['repeat', x.repeats !== 'never' && t(EVERY[x.repeats])], ['photoNeeded', x.photoNeeded && t('yes')]];
  return <Drawer title={x.title} sub={<><Status tone={tone}>{t(word)}</Status>{isOpen(x) && word !== x.status && t(x.status)}</>} dirty={(mode === 'back' || mode === 'cannot' ? !!reason : !!(note || proof?.length || clip || recording)) && !busy && mode !== 'remove'} onClose={onClose}>
    {mode === 'back' ? why('send-back', 'whySendBack', 'sendBack') : mode === 'cannot' ? why('not-done', 'whyCannot', 'save', ['why.time', 'why.missing', 'why.help']) : <><div className="content">
      {x.reason && <p className={'note ' + (x.status === 'not_done' ? 'bad' : 'warn')}><b>{t(x.status === 'not_done' ? 'not_done' : 'sentBack')}</b><span className="words">{x.reason}</span></p>}
      {x.description && <p className="words">{x.description}</p>}{x.photos.length > 0 && <Photos ids={x.photos} />}
      <dl>{facts.map(([k, v]) => v && <div key={k}><dt>{t(k)}</dt><dd>{v}</dd></div>)}</dl>
      <Voices task={id} voices={x.voices} canAdd={x.can.voice} clip={clip} onClip={setClip} onRecording={setRecording} onChanged={() => Promise.all([reload(), onChanged()])} />
      {x.can.complete ? <><PhotoPicker label={t(x.photoNeeded ? 'photoProof' : 'photos')} ids={sent} onChange={ids => { setProof(ids); setError(undefined); }} /><Area label={t('noteOptional')} value={note} maxLength={500} rows={2} onChange={e => setNote(e.target.value)} /></>
        : (x.submittedAt || x.proof.length > 0) && <section className="note"><b>{t('whatWasDone')}{x.submittedAt && `, ${small(dayOf(x.submittedAt))} ${time(x.submittedAt)}`}</b>{x.note && <span className="words">{x.note}</span>}{x.proof.length > 0 && <Photos ids={x.proof} />}</section>}
      <History steps={x.history} /></div>
      {(problem || Object.values(x.can).some(Boolean)) && <footer><ErrorNote code={problem} />{(x.can.edit || x.can.remove) && <span className="left row">{x.can.remove && x.kind === 'work' && <Btn kind="quiet" icon="trash" disabled={busy} onClick={() => setMode('remove')}>{t('removeTask')}</Btn>}{x.can.edit && x.status !== 'not_done' && <Btn disabled={busy || recording} onClick={() => setMode('edit')}>{t('edit')}</Btn>}</span>}
        {x.can.notDone && <Btn disabled={busy || recording} onClick={() => setMode('cannot')}>{t('cannotDo')}</Btn>}{x.can.start && <Btn kind={x.status === 'not_done' && x.can.edit ? '' : 'main'} busy={busy} onClick={() => step('start', {}, true)}>{t(x.status === 'not_done' ? 'startAfterAll' : 'start')}</Btn>}{x.can.edit && x.status === 'not_done' && <Btn kind="main" disabled={busy} onClick={() => setMode('edit')}>{t('assignAgain')}</Btn>}{x.can.complete && <Btn kind="main" icon="check" disabled={recording} busy={busy} onClick={() => x.photoNeeded && !sent.length ? setError('need_photo') : step('complete', { note, photos: sent })}>{t('complete')}</Btn>}
        {x.can.check && <><Btn disabled={busy} onClick={() => setMode('back')}>{t('sendBack')}</Btn><Btn kind="main" icon="check" busy={busy} onClick={() => step('accept')}>{t('accept')}</Btn></>}</footer>}</>}
    {mode === 'remove' && <Confirm icon="trash" title={t('removeTaskAsk')} text={t('removeTaskHelp')} yes={t('removeTask')} busy={busy} onYes={() => step('remove')} onClose={() => setMode('')} />}</Drawer>;
}
