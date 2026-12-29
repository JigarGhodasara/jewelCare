import { inputTime } from './time.ts';
import { Icon, type IconName } from './ui.tsx';
import { t } from './words.ts';
import './day.css';

/** Good morning, afternoon or evening, by the clock in India. */
export const greeting = (name: string) => { const h = Number(inputTime(new Date().toISOString()).slice(0, 2)); return t(h < 12 ? 'goodMorning' : h < 17 ? 'goodAfternoon' : 'goodEvening', { name }); };

export interface Tile { key: string; icon: IconName; label: string; n: number; note?: string; late?: boolean; /** Without it the number is only shown. */ go?: () => void }
/** The whole day in one row of numbers. Today's numbers open their own list. */
export const DayStrip = ({ tiles }: { tiles: Tile[] }) => <ul className="daystrip" aria-label={t('dayAtAGlance')}>{tiles.map(x => { const inside = <><span className="cap"><Icon name={x.icon} />{x.label}</span><b>{x.n}</b><small className={x.late ? 'late' : ''}>{x.note ?? ' '}</small></>; return <li key={x.key}>{x.go ? <button type="button" onClick={x.go}>{inside}</button> : <div>{inside}</div>}</li>; })}</ul>;
