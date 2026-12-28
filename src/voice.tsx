import { useEffect, useRef, useState } from 'react';
import { BASE, api, type Voice } from './api.ts';
import { usedNow } from './Idle.tsx';
import { when } from './time.ts';
import { Btn, Confirm, Icon, useSave } from './ui.tsx';
import { post } from './work.tsx';
import { t, type Key } from './words.ts';
import './voice.css';

const MOST = 120, MANY = 10; // seconds, and updates for one task: the server refuses more
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** A recording that is not sent yet. */
export interface Clip { sound: Blob; seconds: number; url: string }
export const sendVoice = (task: string, c: Clip) => api('POST', `/tasks/${task}/voices?seconds=${c.seconds}`, c.sound);

let playing: HTMLAudioElement | undefined; // one sound at a time
function Player({ src, seconds, name }: { src: string; seconds: number; name: string }) {
  const ref = useRef<HTMLAudioElement>(null), [on, setOn] = useState(false), [at, setAt] = useState(0), [bad, setBad] = useState(false);
  useEffect(() => () => ref.current?.pause(), []);
  const press = () => {
    const a = ref.current!; if (on) return a.pause();
    if (playing !== a) playing?.pause(); playing = a; setBad(false); if (bad) a.load();
    a.play().catch((e: Error) => { if (e.name !== 'AbortError') setBad(true); });
  };
  return <div className="player"><audio ref={ref} src={src} preload="none" onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => { setOn(false); setAt(0); }} onTimeUpdate={e => { setAt(e.currentTarget.currentTime); usedNow(); }} />
    <button type="button" className="play" aria-label={`${t(on ? 'pause' : 'play')}, ${name}`} onClick={press}><Icon name={on ? 'pause' : 'play'} /></button>
    {bad ? <span className="error" role="alert">{t('voiceBad')}</span> : <><progress max={seconds} value={Math.min(at, seconds)} aria-label={name} /><span className="len">{clock(on || at ? Math.min(at, seconds) : seconds)}</span></>}</div>;
}

/** Voice updates of a task, and the recorder for the person who does it. A finished recording is kept by the task, so Complete can send it too. */
export function Voices({ task, voices, canAdd, clip, onClip, onRecording, onChanged }: { task: string; voices: Voice[]; canAdd: boolean; clip?: Clip; onClip: (c?: Clip) => void; onRecording: (on: boolean) => void; onChanged: () => Promise<unknown> }) {
  const { busy, error, setError, save } = useSave(), [state, setState] = useState<'' | 'asking' | 'on'>(''), [at, setAt] = useState(0), [removing, setRemoving] = useState<string>(), rec = useRef<{ stop: (keep: boolean) => void }>(undefined), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (rec.current) { rec.current.stop(false); onRecording(false); } }; }, []);
  const record = async () => {
    setError(undefined); if (clip) { URL.revokeObjectURL(clip.url); onClip(undefined); }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return setError(isSecureContext ? 'mic_old' : 'mic_link');
    setState('asking'); playing?.pause();
    let mic: MediaStream;
    try { mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { if (alive.current) { setState(''); const n = (e as Error).name; setError(n === 'NotAllowedError' || n === 'SecurityError' ? 'mic_blocked' : n === 'NotFoundError' ? 'mic_missing' : 'mic_busy'); } return; }
    const free = () => mic.getTracks().forEach(x => x.stop()); if (!alive.current) return free();
    // mp4 first, because every phone can play it.
    const type = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(x => MediaRecorder.isTypeSupported(x));
    let r: MediaRecorder; try { r = new MediaRecorder(mic, { ...(type && { mimeType: type }), audioBitsPerSecond: 48_000 }); r.start(); } catch { free(); setState(''); return setError('mic_old'); }
    const parts: Blob[] = [], from = performance.now(), past = () => (performance.now() - from) / 1000; let keep = true, length = 0, over = false;
    const stop = (k: boolean) => { if (over) return; over = true; keep = k; length = past(); if (r.state !== 'inactive') r.stop(); };
    const tick = setInterval(() => { setAt(past()); usedNow(); if (past() >= MOST) stop(true); }, 200);
    r.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    r.onstop = () => { // also when a phone call takes the microphone
      if (!over) { over = true; length = past(); } clearInterval(tick); free(); rec.current = undefined; if (!alive.current) return;
      setState(''); onRecording(false); if (!keep) return; if (length < 1 || !parts.length) return setError('voice_short');
      const sound = new Blob(parts, { type: (r.mimeType || type || 'audio/webm').split(';')[0] }); onClip({ sound, seconds: Math.min(MOST, Math.max(1, Math.round(length))), url: URL.createObjectURL(sound) });
    };
    rec.current = { stop }; setAt(0); setState('on'); onRecording(true);
  };
  const drop = () => { if (clip) URL.revokeObjectURL(clip.url); onClip(undefined); setError(undefined); };
  const send = () => void save(async () => { await sendVoice(task, clip!); drop(); await onChanged(); });
  const remove = (id: string) => void save(async () => { try { await post(`/voices/${id}/remove`); } finally { setRemoving(undefined); await onChanged(); } });
  if (!voices.length && !canAdd) return null;
  return <section className="voices"><b>{t('voiceUpdates')}</b>
    {voices.length > 0 && <ul>{voices.map(v => <li key={v.id}><div><b>{v.who}</b><small>{when(v.at)}</small></div><Player src={`${BASE}/voices/${v.id}`} seconds={v.seconds} name={`${v.who}, ${when(v.at)}`} />{v.canDelete && <button type="button" className="bin" aria-label={t('voiceDelete')} disabled={busy} onClick={() => setRemoving(v.id)}><Icon name="trash" /></button>}</li>)}</ul>}
    {canAdd && (state === 'on' ? <div className="recbox live"><i /><span role="status">{t('recording')}</span><span className="len">{clock(at)} / {clock(MOST)}</span><Btn type="button" kind="quiet" onClick={() => rec.current?.stop(false)}>{t('cancel')}</Btn><Btn type="button" kind="main" icon="stop" onClick={() => rec.current?.stop(true)}>{t('stop')}</Btn></div>
      : clip ? <div className="recbox"><Player key={clip.url} src={clip.url} seconds={clip.seconds} name={t('yourRecording')} /><p className="help">{t('voiceListen')}</p><div className="recbtns"><Btn type="button" kind="quiet" icon="trash" disabled={busy} onClick={drop}>{t('voiceDelete')}</Btn><Btn type="button" disabled={busy} onClick={() => void record()}>{t('recordAgain')}</Btn><Btn type="button" kind="main" busy={busy} onClick={send}>{t('voiceSend')}</Btn></div></div>
      : voices.length >= MANY ? <p className="help">{t('voice_full')}</p> : <div className="recstart"><Btn type="button" icon="mic" busy={state === 'asking'} onClick={() => void record()}>{t('recordVoice')}</Btn><span className="help">{t(state === 'asking' ? 'micAllow' : 'voiceHelp')}</span></div>)}
    {error && <p className="error" role="alert">{t(error as Key)}</p>}
    {removing && <Confirm icon="trash" title={t('voiceDeleteAsk')} text={t('voiceDeleteHelp')} yes={t('voiceDelete')} busy={busy} onYes={() => remove(removing)} onClose={() => setRemoving(undefined)} />}</section>;
}
