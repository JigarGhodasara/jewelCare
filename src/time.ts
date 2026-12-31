/* Every date and time is shown in India time, whatever the computer is set to. */
const zone = { timeZone: 'Asia/Kolkata' } as const;
const make = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...zone, ...o });
const clock = make({ hour: 'numeric', minute: '2-digit', hour12: true }), short = make({ day: 'numeric', month: 'short' }), long = make({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), full = make({ day: 'numeric', month: 'short', year: 'numeric' }), iso = new Intl.DateTimeFormat('en-CA', { ...zone, year: 'numeric', month: '2-digit', day: '2-digit' }), h24 = new Intl.DateTimeFormat('en-GB', { ...zone, hour: '2-digit', minute: '2-digit' });

export const dayOf = (at: string | Date) => iso.format(typeof at === 'string' ? new Date(at) : at);
export const today = () => dayOf(new Date());
export const addDays = (day: string, n: number) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
export const time = (at: string) => clock.format(new Date(at));
export const inputTime = (at: string) => h24.format(new Date(at));
export const toIso = (day: string, time: string) => new Date(`${day}T${time}:00+05:30`).toISOString();
const noon = (day: string) => new Date(day + 'T12:00:00+05:30');
export const longDay = (day: string) => long.format(noon(day));
/** 5 Jan 2027 */
export const fullDay = (day: string) => full.format(noon(day));
/** Today, Yesterday, Tomorrow, or 26 Dec. The year is added when it is not this year. */
export function day(d: string) {
  const now = today(); if (d === now) return 'Today'; if (d === addDays(now, 1)) return 'Tomorrow'; if (d === addDays(now, -1)) return 'Yesterday';
  return (d.slice(0, 4) === now.slice(0, 4) ? short : full).format(noon(d));
}
const lower = (s: string) => s.replace(/^To|^Ye/, w => w.toLowerCase());
/** The same day in the middle of a sentence: today, tomorrow, or 26 Dec. */
export const small = (d: string) => lower(day(d));
/** today, 5:30 pm or 26 Dec, 5:30 pm */
export const smallWhen = (at: string) => lower(when(at));
export const when = (at: string) => `${day(dayOf(at))}, ${time(at)}`;
const months = make({ month: 'long', year: 'numeric' });
/** December 2026, from 2026-12 */
export const monthName = (m: string) => months.format(noon(m + '-01'));
export const addMonths = (m: string, n: number) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)).toISOString().slice(0, 7);
export const money = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
