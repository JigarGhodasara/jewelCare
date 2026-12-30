import { useEffect, useMemo, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BASE } from './api.ts';
import { dayOf, money } from './time.ts';
import { useLoad } from './ui.tsx';
import { t, type Key } from './words.ts';
import './slip.css';

/** What the Owner fills in under Company profile and Branch profile. */
interface Letterhead { name: string; branch: string | null; logo: string | null; address: string; phones: string[]; email: string; website: string; gst: string; signature: string | null; terms: { orders: string[]; repairs: string[] } }
export type Fact = [label: string, value: string];
const phone = (p: string) => /^\d{10}$/.test(p) ? `+91 ${p.slice(0, 5)} ${p.slice(5)}` : p;

/** A heading, a value and small lines under it. */
export type Info = { label: string; value: string; lines?: (string | null)[] };
/** The one paper for repairs, orders and salaries. Only seen on paper: the print window can also save it as a PDF. */
export function SlipPaper({ title, number, file, shop, company, branch, info, children, paid, terms, note, sign = 'signCustomer', onDone }: { title: string; number: string; /** The name of the PDF. */ file: string; shop: string; company: string; branch?: string; /** The strip under the heading. The first one is who the slip is for. */ info: Info[]; children: ReactNode; /** The amount at the bottom, also written in words. */ paid?: { label: string; amount: number }; terms?: 'orders' | 'repairs'; note: string; sign?: Key; onDone: () => void }) {
  const root = useMemo(() => { const e = document.createElement('div'); e.className = 'slip'; return e; }, []), { data, error } = useLoad<Letterhead>(`/letterhead?company=${company}${branch ? '&branch=' + branch : ''}`), ready = !!(data || error);
  useEffect(() => {
    if (!ready) return; let off = false; document.body.append(root); const page = document.title; document.title = `${number} ${file}`;
    void Promise.all([...root.querySelectorAll('img')].map(i => i.decode().catch(() => { i.hidden = true; }))).then(() => { if (!off) { window.print(); onDone(); } });
    return () => { off = true; document.title = page; root.remove(); };
  }, [ready]); // eslint-disable-line
  const name = data?.name ?? shop, rules = terms && data?.terms[terms] || [], reach = data ? [data.phones.map(phone).join(', '), data.email, data.website.replace(/^https?:\/\//i, '').replace(/\/$/, ''), data.gst && `${t('slipGst')} ${data.gst}`].filter(Boolean) : [];
  return createPortal(<article>
    <header>{data?.logo && <img src={BASE + data.logo} alt="" />}<div className="shopname"><h1>{name}</h1>{(data?.branch || data?.address) && <p>{data.branch && <span className="at">{data.branch}</span>}{data.address && <span>{data.address}</span>}</p>}{reach.length > 0 && <p>{reach.map(x => <span key={x}>{x}</span>)}</p>}</div><div className="sliptitle"><h2>{title}</h2><b>{number}</b></div></header>
    <section className="slipinfo">{info.map(x => <div key={x.label}><small>{x.label}</small>{x.value ? <b>{x.value}</b> : <i />}{x.lines?.filter(l => !!l).map(l => <p key={l}>{phone(l!)}</p>)}</div>)}</section>
    {children}
    {rules.length > 0 && <section className="terms"><h3>{t('slipTerms')}</h3><ol>{rules.map((r, i) => <li key={i}>{r}</li>)}</ol></section>}
    <footer><div className="signs">{paid && <div className="paid"><small>{paid.label}</small><b>{money(paid.amount)}</b><p>{rupeesInWords(paid.amount)}</p></div>}<div><span>{t(sign)}</span></div><div>{data?.signature && <img src={BASE + data.signature} alt="" />}<span>{t('signFor', { name })}</span></div></div><p className="slipnote">{note}</p></footer></article>, root);
}

/** The slip that goes with one product to its karigar. The customer, the money and the other products are not on it. What is not known yet is left open, to write by hand. */
export function SlipMaker({ number, shop, company, branch, maker, given, due, children, onDone }: { number: string; shop: string; company: string; branch: string; maker: { name: string; mobile: string | null } | null; given?: { at: string; who: string }; due: string | null; children: ReactNode; onDone: () => void }) {
  return <SlipPaper title={t('karigarSlip')} number={number} file={maker?.name ?? t('karigarSlip')} shop={shop} company={company} branch={branch} note={t('karigarSlipNote')} sign="signKarigar" onDone={onDone}
    info={[{ label: t('karigar'), value: maker?.name ?? '', lines: [maker?.mobile ?? null] }, { label: t('slipGivenOn'), value: given ? slipDay(dayOf(given.at)) : '' }, { label: t('slipReturnBy'), value: due ? slipDay(due) : '' }, { label: t('slipGivenBy'), value: given?.who ?? '' }]}>{children}</SlipPaper>;
}

export interface SlipItem { id: string; photo?: string; name: string; /** Small lines under the name. */ lines: (string | null | false | undefined)[]; cells: string[]; weight: string }
/** The products of a repair or an order, with their total weight. */
export function SlipItems({ heads, items, total }: { heads: Key[]; items: SlipItem[]; total: string }) {
  const photos = items.some(x => x.photo);
  return <table className={items.length < 3 ? 'large' : undefined}><thead><tr><th className="no">{t('slipNo')}</th>{photos && <th className="pic">{t('slipPhoto')}</th>}<th>{t('slipProduct')}</th>{heads.map(h => <th key={h}>{t(h)}</th>)}<th className="num">{t('weight')}</th></tr></thead>
    <tbody>{items.map((x, i) => <tr key={x.id}><td className="no">{i + 1}</td>{photos && <td className="pic">{x.photo && <img src={`${BASE}/photos/${x.photo}`} alt="" />}</td>}<td><b>{x.name}</b>{x.lines.filter(Boolean).map((l, n) => <small key={n}>{l}</small>)}</td>{x.cells.map((c, n) => <td key={n}>{c || '-'}</td>)}<td className="num">{x.weight}</td></tr>)}
      <tr className="sum"><td colSpan={2 + (photos ? 1 : 0) + heads.length}>{t(items.length > 1 ? 'slipTotal' : 'slipTotalOne', { n: items.length })}</td><td className="num">{total}</td></tr></tbody></table>;
}
/** What is added and what is cut, side by side in one table. */
export function SlipPay({ plus, less, sums, reason }: { plus: Fact[]; less: Fact[]; sums: [string, string]; reason?: string | null }) {
  const cuts = less.length ? less : [[t('slipNothing'), '-'] as Fact];
  return <><table className="pay"><thead><tr><th>{t('slipEarned')}</th><th className="num">{t('slipAmount')}</th><th>{t('slipCuts')}</th><th className="num">{t('slipAmount')}</th></tr></thead>
    <tbody>{Array.from({ length: Math.max(plus.length, cuts.length) }, (_, i) => <tr key={i}><td>{plus[i]?.[0]}</td><td className="num">{plus[i]?.[1]}</td><td>{cuts[i]?.[0]}</td><td className="num">{cuts[i]?.[1]}</td></tr>)}
      <tr className="sum"><td>{t('slipEarnedSum')}</td><td className="num">{sums[0]}</td><td>{t('slipCutsSum')}</td><td className="num">{sums[1]}</td></tr></tbody></table>{reason && <p className="reason">{t('slipReason')}: {reason}</p>}</>;
}

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
/** Whole rupees in words, counted in lakh and crore. */
function rupeesInWords(n: number) {
  const say = (x: number): string => x >= 1e7 ? `${say(Math.floor(x / 1e7))} crore ${say(x % 1e7)}` : x >= 1e5 ? `${say(Math.floor(x / 1e5))} lakh ${say(x % 1e5)}` : x >= 1000 ? `${say(Math.floor(x / 1000))} thousand ${say(x % 1000)}` : x >= 100 ? `${ONES[Math.floor(x / 100)]} hundred ${say(x % 100)}` : x >= 20 ? `${TENS[Math.floor(x / 10)]} ${ONES[x % 10]}` : ONES[x]!;
  return `Rupees ${say(Math.round(n)).replace(/\s+/g, ' ').trim() || 'zero'} only`;
}
export const slipDay = (d: string) => new Date(d + 'T12:00:00+05:30').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
