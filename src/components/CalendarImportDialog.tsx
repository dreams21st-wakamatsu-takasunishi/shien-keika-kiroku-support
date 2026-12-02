import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Check, ClipboardPaste, LockKeyhole, Users, X } from 'lucide-react';
import type { CalendarEvent } from '../types';
import { buildCalendarImportEvents, CALENDAR_IMPORT_COLUMNS, CALENDAR_IMPORT_LIMIT, previewCalendarImport, type CalendarImportVisibility } from '../utils/calendarImport';

const EXAMPLE = [
  CALENDAR_IMPORT_COLUMNS.join('\t'),
  ['2027-01-14', '職員研修', '', '13:00', '14:30', '研修', '会議室', '資料を持参'].join('\t'),
  ['2027-01-18', '学校行事', '2027-01-20', '', '', '学校行事', '', ''].join('\t'),
].join('\n');

const STEPS = ['貼り付け', '予定確認', '公開設定'] as const;
type ImportStep = 1 | 2 | 3;
const secondary = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50';
const primary = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-45';

export function CalendarImportDialog({ events, onClose, onImport, onImported }: {
  events: CalendarEvent[];
  onClose: () => void;
  onImport: (events: CalendarEvent[]) => Promise<number>;
  onImported: (count: number, date: string) => void;
}) {
  const [step, setStep] = useState<ImportStep>(1);
  const [showIssues, setShowIssues] = useState(false);
  const [input, setInput] = useState('');
  const [previewInput, setPreviewInput] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [visibility, setVisibility] = useState<CalendarImportVisibility | ''>('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);
  const result = useMemo(() => previewInput === null ? null : previewCalendarImport(previewInput, events), [previewInput, events]);
  const ready = result?.rows.filter((row) => row.status === 'ready') || [];
  const selectedRows = ready.filter((row) => selected.has(row.line));
  const invalid = result?.rows.filter((row) => row.status === 'invalid').length || 0;
  const duplicate = result?.rows.filter((row) => row.status === 'existing' || row.status === 'repeated').length || 0;
  const previewRows = result?.rows.filter((row) => !showIssues || row.status !== 'ready') || [];
  const setText = (value: string) => {
    setInput(value);
    setPreviewInput(null);
    setSelected(new Set());
    setMessage('');
    setError('');
  };
  const preview = () => {
    setError('');
    setMessage('');
    const next = previewCalendarImport(input, events);
    if (input !== previewInput) {
      setVisibility('');
      setPreviewInput(input);
      setSelected(new Set(next.rows.filter((row) => row.status === 'ready').map((row) => row.line)));
    }
    setShowIssues(false);
    if (!next.error) setStep(2);
  };
  const save = async () => {
    if (!selectedRows.length || !visibility || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const entries = selectedRows.flatMap((row) => row.status === 'ready' ? [row.entry] : []);
      const batch = buildCalendarImportEvents(entries, visibility, new Date().toISOString(), () => crypto.randomUUID());
      const count = await onImport(batch);
      const skipped = entries.length - count;
      setSelected((previous) => new Set([...previous].filter((line) => !selectedRows.some((row) => row.line === line))));
      setMessage(`${count}件を登録しました。${skipped ? ` 保存時の再確認で${skipped}件を除外しました。` : ''}`);
      if (count) onImported(count, entries.map((entry) => entry.date).sort()[0]);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : '一括登録に失敗しました。入力内容は残しています。');
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  return createPortal(<div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/55 sm:items-center sm:p-4">
    <div role="dialog" aria-modal="true" aria-labelledby="calendar-import-title" onKeyDown={(event) => { if (event.key === 'Escape' && !saving) onClose(); }} className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:rounded-2xl">
      <header className="shrink-0 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-6 sm:py-4">
        <div className="flex items-center justify-between gap-3">
          <h3 id="calendar-import-title" ref={headingRef} tabIndex={-1} className="flex items-center gap-2 text-lg font-black text-slate-900 outline-none"><ClipboardPaste aria-hidden="true" className="h-5 w-5 text-teal-700" />予定を一括登録</h3>
          <button type="button" aria-label="一括登録を閉じる" disabled={saving} onClick={onClose} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"><X aria-hidden="true" className="h-5 w-5" /></button>
        </div>
        <ol aria-label="一括登録の手順" className="mt-3 grid grid-cols-3 gap-1.5 sm:gap-2">
          {STEPS.map((label, index) => <li key={label} aria-current={step === index + 1 ? 'step' : undefined} className={`flex min-h-10 min-w-0 items-center gap-1 rounded-lg border px-1.5 py-1 text-xs leading-tight font-bold sm:gap-2 sm:px-2 ${step === index + 1 ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-200 bg-white text-slate-700'}`}>
            <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${step === index + 1 ? 'bg-white/20' : 'bg-slate-100 text-slate-700'}`}>{step > index + 1 ? <Check className="h-3 w-3 text-teal-800" /> : index + 1}</span>{label}
          </li>)}
        </ol>
      </header>
      <div ref={bodyRef} className="min-h-0 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
        {step === 1 && <div className="space-y-3">
          <div>
            <label htmlFor="calendar-import-text" className="text-base font-bold text-slate-900">見出しと予定を貼り付ける</label>
            <p id="calendar-import-hint" className="mt-1 text-sm leading-relaxed text-slate-600">タブ区切りかCSVで、最大{CALENDAR_IMPORT_LIMIT}件。<strong className="text-slate-800">開始日・予定名</strong>が必須です。時刻が空欄の予定は終日になります。</p>
          </div>
          <textarea id="calendar-import-text" aria-describedby="calendar-import-hint" maxLength={150_001} value={input} onChange={(event) => setText(event.target.value)} rows={5} placeholder={'開始日\t予定名\n2027-01-14\t職員研修'} className="block min-h-28 w-full rounded-xl border border-teal-300 bg-teal-50/50 p-3 font-mono text-sm leading-relaxed text-slate-900 placeholder:text-slate-500 focus:border-teal-700 focus:outline-2 focus:outline-teal-700" />
          {result?.error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm font-bold text-rose-800">{result.error}</p>}
          <details className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
            <summary className="cursor-pointer font-bold text-teal-900">入力例・使える列を見る</summary>
            <p className="mt-2">開始日／予定名／終了日／開始時刻／終了時刻／種類／場所／補足</p>
            <p className="mt-1 text-xs">種類：{['会議', '外出', '朝礼', '研修', '保護者面談', '学校行事', '事業所行事', '提出期限', 'その他'].join('・')}。職員休みは個別に登録します。</p>
            <pre className="mt-2 max-w-full overflow-x-auto rounded-lg bg-white p-2 text-xs leading-relaxed">{EXAMPLE}</pre>
            {!input.trim() && <button type="button" onClick={() => setText(EXAMPLE)} className="mt-2 min-h-9 text-sm font-bold text-teal-800 underline">入力例を欄に入れる</button>}
          </details>
        </div>}
        {step === 2 && <div className="space-y-3">
          <div>
            <h4 className="text-base font-bold text-slate-900">登録する予定を確認</h4>
            <p className="mt-1 text-sm text-slate-600">登録しない行はチェックを外します。重複と入力要確認の行は登録されません。</p>
          </div>
          <div role="status" className="grid grid-cols-3 gap-1.5 sm:gap-2">
            <CountTile label="選択中" count={selectedRows.length} tone="teal" />
            <CountTile label="重複" count={duplicate} tone="amber" />
            <CountTile label="入力要確認" count={invalid} tone="rose" />
          </div>
          {!!(invalid || duplicate) && <div role="group" aria-label="確認する行" className="flex gap-1.5">
            <button type="button" aria-pressed={!showIssues} onClick={() => setShowIssues(false)} className={`${secondary} !min-h-9 !px-3 !text-xs ${!showIssues ? '!border-teal-400 !bg-teal-50' : ''}`}>すべて</button>
            <button type="button" aria-pressed={showIssues} onClick={() => setShowIssues(true)} className={`${secondary} !min-h-9 !px-3 !text-xs ${showIssues ? '!border-teal-400 !bg-teal-50' : ''}`}>重複・要確認のみ</button>
          </div>}
          <div className="space-y-1.5">
            {previewRows.map((row) => <div key={row.line} className={`rounded-lg border px-3 py-2 text-sm ${row.status === 'invalid' ? 'border-rose-200 bg-rose-50/70' : row.status === 'ready' ? 'border-slate-200 bg-white' : 'border-amber-200 bg-amber-50/70'}`}>
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-600">{row.line}行目</span>
                {row.status === 'ready' && <label className="inline-flex min-h-7 cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-700">
                  <input type="checkbox" aria-label={`${row.line}行目を登録する`} className="h-4 w-4 shrink-0 accent-teal-700" checked={selected.has(row.line)} onChange={(event) => setSelected((previous) => { const next = new Set(previous); if (event.target.checked) next.add(row.line); else next.delete(row.line); return next; })} />登録する
                </label>}
                {row.status === 'invalid' && <span className="text-xs font-bold text-rose-800">要確認</span>}
                {(row.status === 'existing' || row.status === 'repeated') && <span className="text-xs font-bold text-amber-900">{row.status === 'existing' ? '登録済み' : '貼り付け内の重複'}</span>}
              </div>
              {row.status === 'invalid' ? <span className="text-rose-800">{row.error}</span> : <div className="min-w-0 flex-1 break-words">
                <p className="font-bold text-slate-900">{row.entry.title}</p>
                <p className="text-xs text-slate-600">{row.entry.date}{row.entry.endDate && row.entry.endDate !== row.entry.date && ` 〜 ${row.entry.endDate}`} ・ {row.entry.allDay ? '終日' : [row.entry.startTime, row.entry.endTime].filter(Boolean).join('〜')} ・ {row.entry.eventType}{row.entry.location && ` ・ ${row.entry.location}`}</p>
                {row.entry.note && <p className="mt-1 whitespace-pre-wrap text-xs text-slate-600">{row.entry.note}</p>}
              </div>}
            </div>)}
          </div>
        </div>}
        {step === 3 && <div className="space-y-3">
          {message ? <p role="status" className="flex items-start gap-2 rounded-xl bg-teal-50 p-3 text-sm leading-relaxed font-bold text-teal-900"><Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />{message}</p> : <>
            <fieldset disabled={saving} className="space-y-2">
              <legend className="text-base font-bold text-slate-900">{selectedRows.length}件の公開範囲を選ぶ</legend>
              <p className="text-sm text-slate-600">児童や職員の個別情報が含まれる場合は、閲覧できる職員を確認してください。</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <ScopeOption value="管理者のみ" current={visibility} onChange={setVisibility} label="カレンダー管理権限のある職員のみ" description="業務カレンダーを管理できる職員だけが閲覧できます。" />
                <ScopeOption value="全体" current={visibility} onChange={setVisibility} label="事業所の職員全体" description="業務カレンダーを利用する職員が閲覧できます。" />
              </div>
            </fieldset>
            <p className="rounded-lg bg-slate-100 p-2.5 text-xs leading-relaxed text-slate-700">公開範囲が異なる予定は分けて登録してください。一括登録では事前通知・繰り返し・シフトへの反映は行いません。</p>
          </>}
          {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm font-bold text-rose-800">{error}</p>}
        </div>}
      </div>
      <footer className="flex shrink-0 flex-wrap justify-between gap-2 border-t border-slate-200 bg-white p-3 sm:px-6">
        {step === 1 && <><button type="button" onClick={onClose} className={secondary}>閉じる</button><button type="button" disabled={!input.trim()} onClick={preview} className={primary}>内容を確認 <ArrowRight aria-hidden="true" className="h-4 w-4" /></button></>}
        {step === 2 && <><button type="button" onClick={() => setStep(1)} className={secondary}><ArrowLeft aria-hidden="true" className="h-4 w-4" />入力に戻る</button><button type="button" disabled={!selectedRows.length} onClick={() => { setVisibility(''); setMessage(''); setError(''); setStep(3); }} className={primary}>公開範囲へ <ArrowRight aria-hidden="true" className="h-4 w-4" /></button></>}
        {step === 3 && <><button type="button" disabled={saving} onClick={() => setStep(2)} className={secondary}><ArrowLeft aria-hidden="true" className="h-4 w-4" />確認に戻る</button>{message ? <button type="button" onClick={onClose} className={primary}>カレンダーへ戻る</button> : <button type="button" disabled={saving || !selectedRows.length || !visibility} onClick={save} className={primary}>{saving ? '登録中…' : `${selectedRows.length}件を登録`}</button>}</>}
      </footer>
    </div>
  </div>, document.body);
}

function CountTile({ label, count, tone }: { label: string; count: number; tone: 'teal' | 'amber' | 'rose' }) {
  const colors = tone === 'teal' ? 'border-teal-200 bg-teal-50 text-teal-900' : tone === 'amber' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-rose-200 bg-rose-50 text-rose-900';
  return <div className={`rounded-lg border px-2 py-1.5 text-xs font-bold sm:px-3 ${colors}`}><span className="block">{label}</span><span className="text-lg tabular-nums">{count}</span>件</div>;
}

function ScopeOption({ value, current, onChange, label, description }: { value: CalendarImportVisibility; current: CalendarImportVisibility | ''; onChange: (value: CalendarImportVisibility) => void; label: string; description: string }) {
  const Icon = value === '管理者のみ' ? LockKeyhole : Users;
  return <label className={`flex min-w-0 cursor-pointer items-start gap-2 rounded-xl border p-3 ${current === value ? 'border-teal-600 bg-teal-50 ring-1 ring-teal-500' : 'border-slate-300 bg-white hover:bg-slate-50'}`}>
    <input type="radio" name="calendar-import-visibility" value={value} checked={current === value} onChange={() => onChange(value)} className="mt-0.5 h-4 w-4 shrink-0 accent-teal-700" />
    <span className="min-w-0"><span className="flex items-start gap-1 text-sm font-bold text-slate-900"><Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />{label}</span><span className="mt-1 block text-xs text-slate-600">{description}</span></span>
  </label>;
}
