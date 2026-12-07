import { useId, useRef, useState } from 'react';
import { Laptop, RefreshCw, ShieldCheck } from 'lucide-react';
import { registerAttendanceKioskDevice } from '../services/dataService';
import { loadCurrentFacilityDevice, type CurrentFacilityDevice } from '../services/facilityDeviceSetup';
import { DEVICE_STORAGE_UNAVAILABLE, getAccessDeviceLabel } from '../utils/accessDevice';
import { SAME_BROWSER_NOTE } from '../utils/deviceSetup';

type Props = {
  onRegistered?: () => void;
  loadDevice?: () => Promise<CurrentFacilityDevice>;
  registerDevice?: (label: string) => Promise<string>;
};

function setupError(error: unknown, action: 'check' | 'register') {
  const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : '';
  if (message === DEVICE_STORAGE_UNAVAILABLE) return message;
  if (message.includes('ATTENDANCE_KIOSK_MANAGE_REQUIRED')) return '施設共用端末の登録には、管理者または児発管本人のログインが必要です。';
  if (error && typeof error === 'object' && 'code' in error && error.code === '23505') return '同じ名前の端末が登録済みです。別の端末名を入力してください。';
  return action === 'check'
    ? '端末の登録状況を確認できませんでした。通信とログイン状態を確認し、もう一度「登録状況を確認」を押してください。'
    : '端末の登録結果を確認できませんでした。通信状況を確認してから「登録状況を確認」を押してください。';
}

export function FacilityDeviceSetup({ onRegistered, loadDevice = loadCurrentFacilityDevice, registerDevice = registerAttendanceKioskDevice }: Props) {
  const sectionId = useId();
  const [open, setOpen] = useState(false);
  const [device, setDevice] = useState<CurrentFacilityDevice>();
  const [working, setWorking] = useState<'check' | 'register' | null>(null);
  const [label, setLabel] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const [registered, setRegistered] = useState(false);
  const inFlight = useRef(false);

  const check = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setWorking('check'); setDevice(undefined); setConfirmed(false); setError('');
    try {
      const current = await loadDevice();
      setDevice(current);
      if (current.kind === 'unregistered' && !label) setLabel(getAccessDeviceLabel());
    } catch (cause) { setError(setupError(cause, 'check')); }
    finally { inFlight.current = false; setWorking(null); }
  };
  const register = async () => {
    const name = label.trim();
    if (inFlight.current || !confirmed || !name || device?.kind !== 'unregistered') return;
    inFlight.current = true;
    setWorking('register'); setError('');
    try {
      // The old kiosk RPC also changes already-registered devices. Only offer
      // initial setup here; changes belong in the existing management list.
      const current = await loadDevice();
      if (current.kind !== 'unregistered') { setDevice(current); setConfirmed(false); return; }
      const id = await registerDevice(name);
      if (!id) throw new Error('Missing device registration result');
      setDevice({ kind: 'facility_shared', status: 'approved', label: name });
      setRegistered(true);
      setConfirmed(false);
      onRegistered?.();
    } catch (cause) {
      const message = setupError(cause, 'register');
      setError(message);
      if (message.includes('登録結果')) { setDevice(undefined); setConfirmed(false); }
    } finally { inFlight.current = false; setWorking(null); }
  };

  return <section aria-label="施設共用端末の初回設定" className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-slate-950">
    <h3 className="flex items-center gap-2 font-black"><Laptop aria-hidden="true" className="h-5 w-5 shrink-0 text-sky-800" />施設共用端末の初回設定</h3>
    <p className="mt-1 text-xs leading-relaxed text-slate-700">事業所に置いて複数の職員が使うPC・タブレット向けです。設定する端末を手元に用意し、普段使う画面から操作してください。</p>
    <button type="button" aria-expanded={open} aria-controls={sectionId} className="mt-2 min-h-11 rounded-xl border border-sky-300 bg-white px-3 text-sm font-bold text-sky-900" disabled={!!working}
      onClick={() => { setOpen(!open); if (!open) void check(); }}>
      {open ? '設定を閉じる' : 'この端末の登録を設定'}
    </button>
    <div id={sectionId} hidden={!open} className="mt-3 space-y-3">
      {working && <p role="status" className="flex items-center gap-2 font-bold"><RefreshCw aria-hidden="true" className="h-4 w-4 animate-spin" />{working === 'check' ? '端末の登録状況を確認中…' : '施設共用端末として登録中…'}</p>}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 font-bold text-rose-800">{error}</p>}
      {!device && !working && <button type="button" className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 font-bold" onClick={() => void check()}>登録状況を確認</button>}
      {device?.kind === 'unregistered' && <>
        <p className="font-bold">このブラウザーは未登録です。</p>
        <label className="block font-bold">施設共用端末の名前<input value={label} onChange={event => setLabel(event.target.value)} maxLength={160} disabled={!!working} placeholder="例：受付のiPad" className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base" /></label>
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} disabled={!!working} className="h-5 w-5 shrink-0" />この端末は事業所の共用端末で、職員個人の端末ではありません。</label>
        <button type="button" disabled={!!working || !confirmed || !label.trim()} onClick={() => void register()} className="min-h-11 rounded-xl bg-sky-700 px-4 font-black text-white disabled:opacity-50">この端末を施設共用端末として登録</button>
      </>}
      {device?.kind === 'facility_shared' && device.status === 'approved' && <div role="status" className="rounded-xl bg-emerald-50 p-3 text-emerald-900">
        <p className="flex items-center gap-2 font-black"><ShieldCheck aria-hidden="true" className="h-5 w-5 shrink-0" />{registered ? '施設共用端末として登録しました' : 'この端末は施設共用として登録済みです'}</p>
        <p className="mt-1 break-words">{device.label}</p>
        <p className="mt-1">ログアウト後、同じ画面の開き方で施設IDログインや本人用QRの読み取りを行えます。</p>
      </div>}
      {device && device.kind !== 'unregistered' && (device.kind !== 'facility_shared' || device.status !== 'approved') && <p role="status" className="rounded-xl bg-amber-50 p-3 text-amber-950">
        このブラウザーにはすでに{device.kind === 'personal' ? '個人端末' : '施設共用端末'}の登録があります（{device.status === 'revoked' ? '利用停止' : device.status === 'pending' ? '承認待ち' : '承認済み'}）。初回設定では上書きしません。「端末・アクセス」の登録端末一覧で内容を確認してください。
      </p>}
      <p className="text-xs leading-relaxed text-slate-600">{SAME_BROWSER_NOTE}</p>
    </div>
  </section>;
}
