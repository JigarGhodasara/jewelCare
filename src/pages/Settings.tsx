import { useState, type CSSProperties } from 'react';
import { api, type Me } from '../api.ts';
import { usedNow } from '../Idle.tsx';
import { DEFAULT_LOOK, THEMES, savedLook, showLook, themeName, type Look, type Theme } from '../look.ts';
import { Btn, ErrorNote, Field, Icon, onSubmit, useSave, useToast, useUnsaved, type IconName } from '../ui.tsx';
import { t, type Key } from '../words.ts';
import { CompanyProfile } from './Company.tsx';
import type { Place } from './Entry.tsx';
import './settings.css';

/* Everything a person can set, on one page. The Company profile is only for the Owner; theme and idle log out are for everybody, each for themselves. */
type Tab = 'company' | 'theme' | 'idle';
const ICON: Record<Tab, IconName> = { company: 'store', theme: 'sun', idle: 'clock' }, NAME: Record<Tab, Key> = { company: 'profile', theme: 'theme', idle: 'idleSet' };

export function Settings({ me, place, sub, refresh }: { me: Me; place: Place; sub?: string; refresh: () => void }) {
  const tabs: Tab[] = [...(me.user.role === 'Owner' ? ['company'] as const : []), 'theme', ...(me.openedBy ? [] : ['idle'] as const)], tab = tabs.find(x => x === sub) ?? tabs[0]!;
  return <><div className="bar"><nav className="tabs" aria-label={t('settings')}>{tabs.map(x => <a key={x} href={'#settings/' + x} aria-current={x === tab ? 'page' : undefined}><Icon name={ICON[x]} />{t(NAME[x])}</a>)}</nav></div>
    {tab === 'company' ? <CompanyProfile key={place.company} me={me} place={place} refresh={refresh} /> : tab === 'theme' ? <ThemeCard /> : <IdleCard key={me.idle} minutes={me.idle} refresh={refresh} />}</>;
}
/** Shown at once and kept in this browser, so there is no Save button. */
function ThemeCard() {
  const [look, setLook] = useState(savedLook), change = (part: Partial<Look>) => { const next = { ...look, ...part }; setLook(next); showLook(next); };
  return <section className="card looks"><p className="help">{t('themeHelp')}</p>
    <fieldset><legend>{t('mode')}</legend><div className="choices">{(['light', 'dark'] as const).map(m => <label key={m}><input type="radio" name="mode" checked={look.mode === m} onChange={() => change({ mode: m })} /><span><Icon name={m === 'dark' ? 'moon' : 'sun'} /><b>{t(m === 'dark' ? 'darkMode' : 'lightMode')}</b><Icon name="check" /></span></label>)}</div></fieldset>
    <fieldset><legend>{t('themeColour')}</legend><div className="choices">{(Object.keys(THEMES) as Theme[]).map(k => <label key={k}><input type="radio" name="theme" checked={look.theme === k} onChange={() => change({ theme: k })} /><span><i className="sample" style={{ '--a': THEMES[k][0], '--b': THEMES[k][1] } as CSSProperties} /><b>{t(themeName[k])}{k === DEFAULT_LOOK.theme && <small>{t('defaultWord')}</small>}</b><Icon name="check" /></span></label>)}</div></fieldset></section>;
}
function IdleCard({ minutes, refresh }: { minutes: number; refresh: () => void }) {
  const say = useToast(), { busy, error, save } = useSave(), [value, setValue] = useState(String(minutes)), [tried, setTried] = useState(false), bad = !(+value >= 1 && +value <= 720), changed = value !== String(minutes);
  useUnsaved(changed);
  const submit = () => { setTried(true); if (!bad) void save(async () => { await api('PUT', '/me/idle', { minutes: +value }); usedNow(); say('saved'); refresh(); }); };
  return <form className="card flush sheetcard idlecard" noValidate onSubmit={onSubmit(submit)}><div className="pad"><p className="help">{t('idleSetText')}</p>
    <Field label={t('idleMinutes')} inputMode="numeric" value={value} maxLength={3} autoComplete="off" onChange={e => setValue(e.target.value.replace(/\D/g, ''))} error={tried && bad ? t('idleBad') : undefined} help={t('idleHelp')} /><ErrorNote code={error} /></div>
    <div className={changed ? 'foot changed' : 'foot'}><p className="help">{changed ? t('unsaved') : ''}</p>{changed && <Btn type="button" kind="quiet" disabled={busy} onClick={() => { setValue(String(minutes)); setTried(false); }}>{t('discard')}</Btn>}<Btn kind="main" busy={busy} disabled={!changed}>{t('saveChanges')}</Btn></div></form>;
}
