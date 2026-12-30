import { useState } from 'react';
import { api } from '../api.ts';
import { Btn, ErrorNote, Field, onSubmit, useSave, useToast, useUnsaved } from '../ui.tsx';
import { t, type Key } from '../words.ts';
import './settings.css';

/* Only for the Owner: a new password for their own login. */
/** The server checks the current password. An error is shown at the box it belongs to. */
const AT: Record<string, 'old' | 'next' | 'again'> = { wrong_old: 'old', old_locked: 'old', weak_password: 'next', same_as_old: 'next', notSame: 'again' };
export function ChangePassword({ username }: { username: string }) {
  const say = useToast(), { busy, error, save, setError } = useSave(), empty = { old: '', next: '', again: '' }, [f, setF] = useState(empty), typed = Object.values(f).some(Boolean), at = error ? AT[error] : undefined;
  useUnsaved(typed);
  const box = (k: keyof typeof f, label: Key, auto: string, help?: string) => <Field icon="lock" label={t(label)} type="password" value={f[k]} maxLength={128} autoComplete={auto} help={help} error={at === k ? t(error as Key) : undefined} onChange={e => { setF({ ...f, [k]: e.target.value }); if (at === k) setError(undefined); }} />;
  const submit = () => {
    if (!f.old) return setError('wrong_old'); if (f.next.length < 8) return setError('weak_password'); if (f.next !== f.again) return setError('notSame');
    void save(async () => { await api('PUT', '/me/password', { old: f.old, password: f.next }); setF(empty); say('passwordSaved'); });
  };
  return <form className="card flush sheetcard idlecard" noValidate onSubmit={onSubmit(submit)}><div className="pad"><p className="help">{t('passwordText')}</p><input type="text" className="hidden" name="username" autoComplete="username" value={username} readOnly tabIndex={-1} aria-hidden="true" />
    {box('old', 'oldPassword', 'current-password')}{box('next', 'newPassword', 'new-password', t('passwordRule'))}{box('again', 'repeatPassword', 'new-password')}{!at && <ErrorNote code={error} />}</div>
    <div className={typed ? 'foot changed' : 'foot'}><p className="help" />{typed && <Btn type="button" kind="quiet" disabled={busy} onClick={() => { setF(empty); setError(undefined); }}>{t('discard')}</Btn>}<Btn kind="main" busy={busy} disabled={!typed}>{t('savePassword')}</Btn></div></form>;
}
