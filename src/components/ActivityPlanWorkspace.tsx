import { ManualLinks } from './ManualLinks';
import {DeleteWorkspaceItem} from './WorkspaceLifecycle';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpenCheck, ChevronDown, Copy, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { EditorActionBar } from './EditorActionBar';
import { ActivityPlanSheet } from './ActivityPlanSheet';
import { listActivityPlans, saveActivityPlan } from '../services/activityPlanService';
import { ACTIVITY_MANUAL_DURATION_LIMIT, activityDuration, activityDurationLabel, activityFromCalendar, activityKinds, activityStatuses, activitySupportItem, activitySupportKind, activityTemplates, activityText, activityTimeline, copyActivity, emptyActivity, restoreActivityDraft, validateActivity, type ActivityContent, type ActivityPlan } from '../utils/activityPlans';
import { findActivityPlansForCalendar } from '../services/activityPlanService';
import type { CalendarEvent } from '../types';
import { activityDraftStorageKey, installActivityDraftCloseWarning } from '../utils/activityDraftWarning';
import { growTextareaToContent } from '../utils/textareaSizing';
import { ActivityTrafficWindow } from './ActivityTrafficWindow';

const field = 'mt-1 w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-950 focus:border-teal-500';
const button = 'min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700 disabled:opacity-40';
const editorSteps = [
  {id:'基本情報',description:'活動の内容・用意するもの・実施条件を決める'},
  {id:'活動の流れ',description:'順番・所要時間・支援を組み立てる'},
  {id:'準備・安全',description:'準備物・役割・安全を確認する'},
  {id:'振り返り',description:'実施後の気づきを次回につなげる'},
] as const;
type EditorStep = typeof editorSteps[number]['id'];
const tabForPreview = (key: string): EditorStep => {
  if (key.startsWith('step:') || key === 'addStep') return '活動の流れ';
  if (key.startsWith('prep:') || ['roles','considerations','safety'].includes(key)) return '準備・安全';
  if (key === 'reflection' || key === 'nextTime') return '振り返り';
  return '基本情報';
};
const previewKey = (key: string | null) => key === 'manualDuration' ? 'duration' : key;
type Props = { organizationId: string; userId: string; onDirtyChange: (dirty: boolean) => void; onOpenTrafficCost: () => void; onOpenCalendar: () => void; calendarEvent?: CalendarEvent };
export function ActivityPlanWorkspace({ organizationId, userId, onDirtyChange, onOpenCalendar, calendarEvent: sourceEvent }: Props) {
  const calendarEvent = sourceEvent?.visibility === '全体' ? sourceEvent : undefined;
  const [calendarLookup, setCalendarLookup] = useState<{ plans?: ActivityPlan[]; failed?: boolean; attempt: number }>({ attempt: 0 });
  const [calendarActionDone, setCalendarActionDone] = useState(false);
  useEffect(() => {
    if (!calendarEvent) return;
    let current = true;
    void findActivityPlansForCalendar(organizationId, calendarEvent).then(plans => {
      if (current) setCalendarLookup(state => ({ ...state, plans, failed: false }));
    }, () => { if (current) setCalendarLookup(state => ({ ...state, failed: true })); });
    return () => { current = false; };
  }, [organizationId, calendarEvent, calendarLookup.attempt]);
  const [trafficOpened,setTrafficOpened]=useState(false),[trafficVisible,setTrafficVisible]=useState(false);
  const trafficTrigger=useRef<HTMLButtonElement>(null);
  const storageKey = activityDraftStorageKey(organizationId, userId);
  const [restored] = useState(() => { try { return restoreActivityDraft(sessionStorage.getItem(storageKey)); } catch { return null; } });
  const [plan, setPlan] = useState<ActivityPlan>(restored || emptyActivity);
  const [dirty, setDirtyState] = useState(Boolean(restored));
  const dirtyRef = useRef(Boolean(restored));
  const setDirty = (next: boolean) => {
    // Close/reload can start immediately after an input/save event, before an
    // effect has run. Keep the native warning in sync within that same event.
    dirtyRef.current = next;
    setDirtyState(next);
    if (!next) { try { sessionStorage.removeItem(storageKey); } catch { setStorageError(true); } }
  };
  const [list, setList] = useState<ActivityPlan[]>([]);
  const [tab, setTab] = useState<EditorStep>('基本情報');
  const panelRef = useRef<HTMLDivElement>(null);
  const stepIndex = editorSteps.findIndex((step) => step.id === tab);
  const goStep = (next: EditorStep) => {
    setTab(next); setActiveField(null);
    requestAnimationFrame(() => {
      panelRef.current?.focus({preventScroll:true});
      panelRef.current?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    });
  };
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('活動案');
  const [error, setError] = useState('');
  const [message, setMessage] = useState(restored ? 'このタブに残っていた未保存の入力を復元しました。' : '');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState(true);
  const [activeField, setActiveField] = useState<string | null>(null);
  const [requestedInput, setRequestedInput] = useState<string | null>(null);
  const previewScrollRef = useRef<HTMLDivElement>(null);
  const highlightInput = (event: React.FocusEvent<HTMLFieldSetElement>) => {
    const control = event.target;
    if (!(control instanceof HTMLElement) || !control.matches('input,textarea,select')) return;
    const preparation = control.closest<HTMLElement>('[data-preview-preparation]')?.dataset.previewPreparation;
    setActiveField(previewKey(control.dataset.activityInput || (preparation ? `prep:${preparation}` : null)));
  };
  useLayoutEffect(() => {
    if (!requestedInput) return;
    const target = Array.from<HTMLElement>(panelRef.current?.querySelectorAll('[data-activity-input]') ?? [])
      .find(element => element.dataset.activityInput === requestedInput);
    if (target) {
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'center',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
      setActiveField(previewKey(requestedInput));
    }
    setRequestedInput(null);
  }, [tab, requestedInput]);
  useEffect(() => {
    if (!preview || !activeField) return;
    const frame = requestAnimationFrame(() => {
      const scroller = previewScrollRef.current;
      if (!scroller) return;
      const target = Array.from<HTMLElement>(scroller.querySelectorAll('[data-activity-preview]')).find(node => node.dataset.activityPreview === activeField);
      if (!target) return;
      const bounds = scroller.getBoundingClientRect(), rect = target.getBoundingClientRect();
      // Move only the paper viewport, never the page or the input.
      let delta = 0;
      if (rect.top < bounds.top + 12 || rect.height > scroller.clientHeight - 24) delta = rect.top - bounds.top - 12;
      else if (rect.bottom > bounds.bottom - 12) delta = rect.bottom - bounds.bottom + 12;
      if (delta) scroller.scrollTo({top:scroller.scrollTop + delta,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    });
    return () => cancelAnimationFrame(frame);
  }, [activeField, preview]);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setList(await listActivityPlans(organizationId)); }
    catch (e) { setError(describeError(e)); }
    finally { setLoading(false); }
  }, [organizationId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { onDirtyChange(dirty); return () => onDirtyChange(false); }, [dirty, onDirtyChange]);
  useEffect(() => {
    try { if (dirty) sessionStorage.setItem(storageKey, JSON.stringify(plan)); else sessionStorage.removeItem(storageKey); }
    catch { setStorageError(true); }
  }, [plan, dirty, storageKey]);
  useEffect(() => installActivityDraftCloseWarning(window, () => dirtyRef.current), []);
  const update = (patch: Partial<ActivityPlan>) => { setPlan((p) => ({ ...p, ...patch })); setDirty(true); setMessage(''); };
  const content = (patch: Partial<ActivityContent>) => update({ content: { ...plan.content, ...patch } });
  const addStep = () => {
    if (busy || plan.content.steps.length >= 40) return;
    const id = crypto.randomUUID();
    content({steps:[...plan.content.steps,{id,title:'',minutes:10,support:''}]});
    setTab('活動の流れ');
    setRequestedInput(`step:${id}:title`);
  };
  const selectPreviewField = (key: string) => {
    if (busy) return;
    if (key === 'addStep') { addStep(); return; }
    setTab(key === 'startTime' && tab === '活動の流れ' ? tab : tabForPreview(key));
    setRequestedInput(key === 'duration' && plan.content.durationMode === 'manual' ? 'manualDuration' : key);
  };
  const choose = (p: ActivityPlan) => {
    if (busy || (dirty && !window.confirm('未保存の入力を置き換えますか？保存する場合はキャンセルしてください。'))) return false;
    setPlan(structuredClone(p)); setDirty(!p.id || p.id.startsWith('builtin-')); setTab('基本情報'); setError(''); setMessage(''); setPreview(true); setActiveField(null); setLibraryOpen(false);
    return true;
  };
  const create = (template?: ActivityPlan) => { const p = template ? copyActivity(template) : emptyActivity(); if (template) p.title = template.title.replace(/（ひな形）$/, ''); choose(p); };
  const save = async () => {
    const errors = validateActivity(plan);
    if (errors.length) { setError(errors.join('\n')); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const saved = await saveActivityPlan(plan, organizationId);
      setPlan(saved); setList((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]); setDirty(false);
      setMessage(organizationId === 'local' ? 'このブラウザに保存しました（試用モード）。' : '事業所の活動・指導案として保存しました。');
    } catch (e) { setError(describeError(e)); }
    finally { setBusy(false); }
  };
  const filtered = useMemo(() => list.filter((p) => (filter === 'ひな形' ? p.isTemplate : !p.isTemplate && (filter === '保管' ? p.status === '保管' : p.status !== '保管')) && `${p.title} ${p.date} ${p.kind} ${activitySupportItem(p)} ${p.content.leader}`.normalize('NFKC').toLowerCase().includes(query.normalize('NFKC').toLowerCase())), [list, filter, query]);
  const times = activityTimeline(plan);
  const completed = plan.content.preparations.filter((p) => p.done).length;
  const text = activityText(plan);
  return <section className="activity-workspace space-y-4 pb-6" aria-label="活動・指導案">
    {calendarEvent && !calendarActionDone && <section className="space-y-2 rounded-xl border border-teal-200 bg-teal-50 p-3" aria-label="カレンダーから指導案へ">
      <p className="text-sm font-bold">業務カレンダー：{calendarEvent.date}　{calendarEvent.title}</p>
      {calendarLookup.failed ? <p role="alert" className="text-sm">既存の指導案を確認できませんでした。<button type="button" className="ml-2 underline" onClick={() => setCalendarLookup(s => ({ attempt: s.attempt + 1 }))}>再確認</button></p>
        : !calendarLookup.plans ? <p role="status" className="text-sm">関連する指導案を確認しています。</p>
        : calendarLookup.plans.length ? <div className="space-y-1">
          <p className="text-xs text-slate-700">保存済みの候補があります。新規作成せず、対象を開いてください。</p>
          {calendarLookup.plans.map(p => <button type="button" key={p.id} className={button} disabled={busy} onClick={() => { if (choose(p)) setCalendarActionDone(true); }}>{p.title}（{p.date}・{p.status}）を開く</button>)}
        </div> : <button type="button" className={button} disabled={busy} onClick={() => { if (choose(activityFromCalendar(calendarEvent))) setCalendarActionDone(true); }}>予定を引き継いで下書きを開く</button>}
    </section>}
    <ManualLinks screen="activity" className="activity-no-print" />
    <DeleteWorkspaceItem resource="activity_plans" id={plan.id} revision={plan.revision} disabled={busy||dirty||organizationId==='local'} onDeleted={()=>{setList(prev=>prev.filter(row=>row.id!==plan.id));setPlan(emptyActivity());setDirty(false);setMessage('削除済みに移しました。設定から復元できます。');}}/>
    <header className="activity-no-print flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-teal-200 bg-white p-4 sm:p-5">
      <div><h1 className="flex items-center gap-2 text-xl font-black"><BookOpenCheck className="h-6 w-6 text-teal-600" />活動・指導案</h1><p className="mt-1 text-sm text-slate-600">ひな形を選んで入力 → 準備を確認 → 実施後の振り返り。表の整形は不要です。</p></div>
      <div className="flex flex-wrap gap-2"><button className={button} onClick={onOpenCalendar}>業務カレンダーを開く</button><button ref={trafficTrigger} className={button} aria-expanded={trafficVisible} onClick={()=>{setTrafficOpened(true);setTrafficVisible(true);}}>交通費を計算</button></div>
    </header>
    <div className="activity-no-print space-y-4">
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4" aria-label="作成する案を選ぶ">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-black">作成する案を選ぶ</h2><p className="mt-1 text-xs text-slate-600">空白から入力、ひな形を利用、保存した案を再編集できます。</p></div><button className={`${button} text-teal-800`} aria-expanded={libraryOpen} aria-controls="activity-plan-library" onClick={() => setLibraryOpen(!libraryOpen)}>保存した案を{libraryOpen ? '収納' : '開く'}<ChevronDown className={`ml-1 inline h-4 w-4 ${libraryOpen?'rotate-180':''}`}/></button></div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"><button className={`${button} text-teal-800`} disabled={busy} onClick={() => create()}><Plus className="mr-1 inline h-4 w-4" />空白から作成</button>{activityTemplates.map((p) => <button key={p.id} disabled={busy} className={`${button} bg-teal-50`} onClick={() => create(p)}>{p.kind}のひな形</button>)}</div>
        <div id="activity-plan-library" hidden={!libraryOpen} className="space-y-3 border-t border-slate-200 pt-3">
        <div className="flex items-center justify-between"><h3 className="font-black">保存した案</h3><button className="min-h-11 text-sm font-bold text-teal-700" onClick={() => void load()} disabled={loading}>一覧を更新</button></div>
        <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)]"><label className="block text-sm font-bold">表示<select value={filter} onChange={(e) => setFilter(e.target.value)} className={field}><option>活動案</option><option>ひな形</option><option>保管</option></select></label>
        <label className="block text-sm font-bold"><Search className="mr-1 inline h-4 w-4" />案を検索<input type="search" className={field} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="活動名・日付・起案者名" /></label></div>
        {loading ? <p className="text-sm">読み込み中…</p> : <p className="text-xs text-slate-500">{filtered.length}件表示（最新500件から検索）</p>}
        <div className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">{filtered.map((p) => <div key={p.id} className={`rounded-xl border p-3 ${plan.id === p.id ? 'border-teal-400 bg-teal-50' : 'border-slate-200'}`}>
          <button className="w-full text-left" disabled={busy} onClick={() => choose(p)}><span className="block break-words font-bold">{p.title}</span><span className="mt-1 block break-words text-xs text-slate-600">{p.isTemplate ? 'ひな形' : p.date} · {activitySupportItem(p)} · {p.status}</span></button>
          <button className="mt-2 text-xs font-bold text-teal-700" disabled={busy} onClick={() => create(p)}>複製して新しい案を作る</button>
        </div>)}</div>
        </div>
      </section>
      <div className={`activity-edit-layout ${preview ? 'has-preview' : ''}`}>
        {preview && <aside className="activity-live-preview" aria-label="入力内容の仕上がりプレビュー">
          <div className="activity-preview-toolbar"><div><h2 className="text-sm font-black text-slate-900">仕上がりプレビュー</h2><p className="mt-1 text-xs text-slate-600">表の入力箇所を選ぶと、対応する入力欄へ移動します。</p></div><div className="flex flex-wrap gap-2"><button className={button} onClick={() => void navigator.clipboard.writeText(text).then(() => setMessage('指導案の文章をコピーしました。')).catch(() => setError('コピーできませんでした。ブラウザの権限を確認してください。'))}><Copy className="mr-1 inline h-4 w-4" />文章コピー</button><button className={button} onClick={() => window.print()}><Printer className="mr-1 inline h-4 w-4" />印刷・PDF保存</button></div></div>
          <div ref={previewScrollRef} className="activity-preview-scroll" tabIndex={0} aria-label="指導案プレビューのスクロール領域"><ActivityPlanSheet plan={plan} dirty={dirty} activeField={activeField} onSelectField={selectPreviewField} navigationDisabled={busy} /></div>
          <p className="border-t border-slate-200 bg-white p-3 text-xs text-slate-600">A4縦の表形式です。強調枠は印刷されません。長い内容は印刷時に続きのページへ表示します。</p>
        </aside>}
      <div className="activity-input-pane min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-teal-50 p-3 text-sm"><b>{dirty ? '未保存の変更があります' : plan.id ? '保存済み' : '新しい案・入力を開始できます'}</b><span className="break-words">活動時間：{activityDurationLabel(plan) || '未入力'} · 準備{completed}/{plan.content.preparations.length}件</span></div>
        <p className="text-xs text-slate-600">未保存の入力はこのタブに保持します。未保存のままタブ・ブラウザを閉じる、または再読み込みすると、ブラウザ標準の確認が表示されます。職員への共有は「保存」後です。個別支援計画・支援経過記録は自動で変更しません。</p>
        {storageError && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm">このブラウザでは未保存の入力を保持できません。画面を閉じる前に保存してください。</p>}
        {error && <p role="alert" className="whitespace-pre-wrap rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {message && <p role="status" className="rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{message}</p>}
        <fieldset disabled={busy} onFocusCapture={highlightInput} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <legend className="sr-only">活動案の編集</legend>
          <div role="tablist" aria-label="指導案の作成手順" className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2 sm:grid-cols-4">{editorSteps.map((step,index) => <button key={step.id} id={`activity-step-${index}`} aria-controls={`activity-panel-${index}`} type="button" role="tab" aria-selected={tab===step.id} tabIndex={tab===step.id?0:-1} className={`flex min-h-16 items-center gap-2 rounded-xl border px-3 py-2 text-left ${tab===step.id?'border-teal-700 bg-teal-700 text-white':'border-slate-200 bg-white text-slate-600'}`} onClick={() => setTab(step.id)} onKeyDown={event=>{let next=index;if(event.key==='ArrowRight')next=(index+1)%editorSteps.length;else if(event.key==='ArrowLeft')next=(index+editorSteps.length-1)%editorSteps.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=editorSteps.length-1;else return;event.preventDefault();setTab(editorSteps[next].id);document.getElementById(`activity-step-${next}`)?.focus();}}><span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-black ${tab===step.id?'bg-white text-teal-800':'bg-slate-100 text-slate-600'}`}>{index+1}</span><span className="text-sm font-bold">{step.id}</span></button>)}</div>
          <div ref={panelRef} tabIndex={-1} className="scroll-mt-28 outline-none">
          <div className="mb-4 border-b border-slate-200 pb-3"><p className="text-xs font-bold text-teal-700">手順 {stepIndex+1} / {editorSteps.length}{plan.title&&` · ${plan.title}`}</p><h2 className="mt-1 text-lg font-black">{tab}</h2><p className="mt-1 text-sm text-slate-600">{editorSteps[stepIndex].description}</p></div>
          {tab === '基本情報' && <div className="space-y-4" role="tabpanel" id="activity-panel-0" aria-labelledby="activity-step-0">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-bold">活動名（必須）<input data-activity-input="title" value={plan.title} maxLength={160} onChange={(e) => update({ title: e.target.value })} className={field} placeholder="例：秋の工作・公園での運動" /></label>
            <label className="text-sm font-bold">支援項目・種類<input data-activity-input="supportItem" list="activity-support-kinds" className={field} value={plan.content.supportItem || (plan.kind === 'その他' ? '' : plan.kind)} maxLength={160} placeholder="候補を選ぶか、自由に入力" onChange={e => {
              const supportItem = e.target.value;
              update({kind:activitySupportKind(supportItem),content:{...plan.content,supportItem}});
            }}/><datalist id="activity-support-kinds">{activityKinds.map(kind => <option key={kind} value={kind}/>)}</datalist></label>
            {!plan.isTemplate && <label className="text-sm font-bold">実施日（必須）<input data-activity-input="date" type="date" className={field} value={plan.date} onChange={(e) => update({ date: e.target.value })} /></label>}
            <label className="text-sm font-bold">状態<select data-activity-input="status" aria-label="状態" className={field} value={plan.status} onChange={(e) => update({ status: e.target.value as ActivityPlan['status'] })}>{activityStatuses.map((s) => <option key={s}>{s}</option>)}</select></label>
          </div>
            <h3 className="border-t border-slate-200 pt-4 text-sm font-black text-slate-800">ねらいと内容</h3>
            <TextArea inputKey="goal" label="活動のねらい" value={plan.content.goal} onChange={(goal) => content({ goal })} placeholder="どんな経験や力につなげたいか" />
            <TextArea inputKey="summary" label="内容（概要）" value={plan.content.summary || ''} maxLength={2000} onChange={(summary)=>content({summary})} placeholder="企画の概要" />
            <TextArea inputKey="preparationText" label="用意するもの" value={plan.content.preparationText || ''} onChange={preparationText => content({preparationText})} placeholder="例：色画用紙、はさみ、のり。数量や補足も自由に記入できます。" />
            <h3 className="border-t border-slate-200 pt-4 text-sm font-black text-slate-800">実施条件・担当</h3>
            <div className="grid gap-3 sm:grid-cols-2">{([['staffCount','職員人数（名）'],['childCount','児童人数（名）']] as const).map(([key,label]) => <label key={key} className="text-sm font-bold">{label}<input data-activity-input={key} className={field} type="number" min={0} max={1000} step={1} value={plan.content[key] || ''} onChange={(e) => content({ [key]: e.target.value })} /></label>)}</div>
            <div className="grid gap-3 sm:grid-cols-2">{([['location','targetLocation','活動場所','例：教室・近隣公園'],['leader','leader','起案者名','指導案を作成した職員名']] as const).map(([key,inputKey,label,placeholder]) => <label key={key} className="text-sm font-bold">{label}<input data-activity-input={inputKey} className={field} value={plan.content[key]} maxLength={160} placeholder={placeholder} onChange={(e) => content({ [key]: e.target.value })} /></label>)}<label className="text-sm font-bold">開始時刻<input data-activity-input="startTime" className={field} type="time" value={plan.content.startTime} onChange={(e) => content({ startTime: e.target.value })} /></label><label className="text-sm font-bold">往復時間（分）<input data-activity-input="travelMinutes" className={field} type="number" min={0} max={1440} step={1} value={plan.content.travelMinutes || ''} onChange={e => content({travelMinutes:e.target.value})}/></label></div>
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
              <label className="text-sm font-bold">活動時間の表示方法
                <select data-activity-input="duration" aria-label="活動時間の表示方法" aria-describedby="activity-duration-help" className={field}
                  value={plan.content.durationMode === 'manual' ? 'manual' : 'auto'}
                  onChange={e => content({durationMode:e.target.value === 'manual' ? 'manual' : 'auto'})}>
                  <option value="auto">自動計算（各段階の合計）</option>
                  <option value="manual">自由記入</option>
                </select>
              </label>
              {plan.content.durationMode === 'manual'
                ? <label className="text-sm font-bold">活動時間（自由記入）
                    <input data-activity-input="manualDuration" aria-describedby="activity-duration-help" className={field}
                      placeholder="例：約1時間（休憩を含む）" value={plan.content.manualDuration || ''}
                      maxLength={ACTIVITY_MANUAL_DURATION_LIMIT} onChange={e => content({manualDuration:e.target.value})}/>
                  </label>
                : <div className="self-center text-sm">活動時間：<b>{activityDurationLabel(plan)}</b></div>}
              <p id="activity-duration-help" className="text-xs text-slate-600 sm:col-span-2">帳票に表示する活動全体の時間です。各段階の時刻は、開始時刻と各段階の所要時間から引き続き計算します。</p>
            </div>
            {plan.content.target && <p className="whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-xs text-slate-700"><b>対象・人数の旧記載（参照のみ）</b><br/>{plan.content.target}</p>}
          </div>}
          {tab === '活動の流れ' && <div className="space-y-4" role="tabpanel" id="activity-panel-1" aria-labelledby="activity-step-1">
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2"><label className="text-sm font-bold">開始時刻<input data-activity-input="startTime" className={field} type="time" value={plan.content.startTime} onChange={(e) => content({startTime:e.target.value})}/></label><div className="self-center text-sm text-slate-600">開始時刻と所要時間から、各段階の時刻を自動表示します。</div></div>
            <h2 className="font-black">活動の流れ <span className="text-sm text-teal-700">各段階の合計 {activityDuration(plan)}分</span></h2>
            {plan.content.steps.map((s, i) => <div key={s.id} data-preview-step={s.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="mb-2 flex items-center justify-between gap-2"><b className="text-sm">{i + 1}. {times[i]}</b><div className="flex gap-1"><button className={button} disabled={!i} aria-label={`${i + 1}番目の流れを上へ`} onClick={() => { const steps = [...plan.content.steps]; [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]]; content({ steps }); }}>上へ</button><button className={button} aria-label={`${i + 1}番目の流れを削除`} onClick={() => content({ steps: plan.content.steps.filter((x) => x.id !== s.id) })}><Trash2 className="h-4 w-4" /></button></div></div>
              <label className="mb-2 block text-sm font-bold">段階<input data-activity-input={`step:${s.id}:stage`} className={field} value={s.stage || ''} maxLength={100} placeholder="例：導入・展開・まとめ" onChange={(e) => content({ steps: plan.content.steps.map((x) => x.id === s.id ? { ...x, stage: e.target.value } : x) })} /></label>
              <TextArea inputKey={`step:${s.id}:title`} label={`${i + 1}番目の活動内容`} value={s.title} maxLength={200} placeholder="活動の内容" onChange={(title) => content({ steps: plan.content.steps.map((x) => x.id === s.id ? { ...x, title } : x) })} /><label className="mt-2 block max-w-48 text-sm font-bold">所要時間（分）<input data-activity-input={`step:${s.id}:time`} className={field} type="number" min={1} max={600} value={s.minutes || ''} onChange={(e) => content({ steps: plan.content.steps.map((x) => x.id === s.id ? { ...x, minutes: Number(e.target.value) } : x) })} /></label>
              <div className="mt-2"><TextArea inputKey={`step:${s.id}:support`} label="支援・声かけ・配慮" value={s.support} maxLength={2000} placeholder="声かけ、見守り、個別の配慮" onChange={(support) => content({ steps: plan.content.steps.map((x) => x.id === s.id ? { ...x, support } : x) })} /></div>
            </div>)}
            <button type="button" className={button} disabled={plan.content.steps.length >= 40} onClick={addStep}><Plus className="mr-1 inline h-4 w-4" />流れを追加</button>
          </div>}
          {tab === '準備・安全' && <div className="space-y-4" role="tabpanel" id="activity-panel-2" aria-labelledby="activity-step-2">
            <h2 className="font-black">準備チェック <span className="text-sm text-teal-700">{completed}/{plan.content.preparations.length}件</span></h2>
            <p className="text-xs text-slate-600">品目ごとに準備状況を確認する場合に使います。用意するものの自由記入は「基本情報」にあります。</p>
            {plan.content.preparations.map((p, i) => <div key={p.id} data-preview-preparation={p.id} className={`rounded-xl border p-3 ${p.done ? 'border-teal-300 bg-teal-50' : 'border-slate-200'}`}>
              <div className="mb-2 flex justify-between"><label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" className="h-5 w-5 accent-teal-600" checked={p.done} onChange={(e) => content({ preparations: plan.content.preparations.map((x) => x.id === p.id ? { ...x, done: e.target.checked } : x) })} />{i + 1}. 準備済み</label><button className={button} aria-label={`${i + 1}番目の準備物を削除`} onClick={() => content({ preparations: plan.content.preparations.filter((x) => x.id !== p.id) })}><Trash2 className="h-4 w-4" /></button></div>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">{([['name','準備物・確認事項',200],['quantity','数量',100],['owner','担当',160]] as const).map(([key,label,maxLength]) => <label key={key} className="text-sm font-bold">{label}<input data-activity-input={key === 'name' ? `prep:${p.id}` : undefined} className={field} value={p[key]} maxLength={maxLength} onChange={(e) => content({ preparations: plan.content.preparations.map((x) => x.id === p.id ? { ...x, [key]: e.target.value } : x) })} /></label>)}</div>
            </div>)}
            <button className={button} disabled={plan.content.preparations.length >= 80} onClick={() => content({ preparations: [...plan.content.preparations, { id: crypto.randomUUID(), name: '', quantity: '', owner: '', done: false }] })}><Plus className="mr-1 inline h-4 w-4" />準備物・確認事項を追加</button>
            <TextArea inputKey="roles" label="職員の役割分担" value={plan.content.roles} onChange={(roles) => content({ roles })} placeholder="進行、見守り、個別対応、写真、片付けなど" />
            <TextArea inputKey="considerations" label="参加しやすくする配慮" value={plan.content.considerations} onChange={(considerations) => content({ considerations })} placeholder="手順の見える化、休憩場所、難易度調整など" />
            <TextArea inputKey="safety" label="安全確認・緊急時の対応" value={plan.content.safety} onChange={(safety) => content({ safety })} placeholder="活動に応じて確認・追記してください。ひな形だけで安全確認が完了するものではありません。" />
          </div>}
          {tab === '振り返り' && <div className="space-y-4" role="tabpanel" id="activity-panel-3" aria-labelledby="activity-step-3"><TextArea inputKey="reflection" label="実施後の振り返り" value={plan.content.reflection} onChange={(reflection) => content({ reflection })} placeholder="実施した内容、参加の様子、うまくいった工夫、課題" /><TextArea inputKey="nextTime" label="次回に活かすこと" value={plan.content.nextTime} onChange={(nextTime) => content({ nextTime })} placeholder="次回変更する手順、準備物、支援の工夫" /><p className="text-sm text-slate-600">ここに入力した内容は活動全体の振り返りです。児童ごとの支援経過記録は、実際の観察を確認して別途記録してください。</p></div>}
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4"><button type="button" className={button} disabled={stepIndex===0} onClick={()=>goStep(editorSteps[stepIndex-1].id)}><ArrowLeft className="mr-1 inline h-4 w-4"/>前の手順</button>{stepIndex<editorSteps.length-1?<button type="button" className="min-h-12 rounded-xl bg-teal-700 px-4 text-sm font-black text-white" onClick={()=>goStep(editorSteps[stepIndex+1].id)}>次へ：{editorSteps[stepIndex+1].id}<ArrowRight className="ml-1 inline h-4 w-4"/></button>:<button type="button" className={button} onClick={()=>setPreview(true)}>全体をプレビューで確認</button>}</div>
        </fieldset>
        <EditorActionBar busy={busy} preview={preview} onPreview={() => setPreview(!preview)} onSave={() => void save()} secondary={[
          { label: '別の案として複製', onClick: () => choose(copyActivity(plan)) },
          { label: 'ひな形として再利用', onClick: () => choose(copyActivity(plan, true)) },
        ]} />
      </div>
      </div>
    </div>
    <article className="activity-print-only"><ActivityPlanSheet plan={plan} dirty={dirty} /></article>
    {trafficOpened&&<ActivityTrafficWindow scopeKey={`${organizationId}:${userId}`} visible={trafficVisible} onClose={()=>{setTrafficVisible(false);trafficTrigger.current?.focus({preventScroll:true});}}/>}
  </section>;
}
function TextArea({ inputKey, label, value, onChange, placeholder, maxLength = 10000 }: { inputKey: string; label: string; value: string; onChange: (value: string) => void; placeholder: string; maxLength?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const grow = useCallback(() => {
    const element = ref.current;
    if (element) growTextareaToContent(element);
  }, []);
  useLayoutEffect(grow, [value, grow]);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let lastWidth: number | undefined;
    const observer = new ResizeObserver(entries => {
      const width = entries[0]?.contentRect.width;
      if (width === undefined || width === lastWidth) return;
      lastWidth = width;
      // Height changes include our own writes and manual resizing. Only a
      // changed width can reflow text and needs another content measurement.
      grow();
    }); observer.observe(element);
    return () => observer.disconnect();
  }, [grow]);
  return <label className="block text-sm font-bold">{label}<textarea ref={ref} aria-label={label} data-activity-input={inputKey} rows={4} className={`${field} activity-auto-textarea min-h-28 resize-y font-normal leading-relaxed`} value={value} maxLength={maxLength} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /></label>;
}
function describeError(e: unknown) {
  const message = e instanceof Error ? e.message : (e as { message?: string })?.message || '操作を完了できませんでした。';
  if (/activity_plans.*schema|Could not find.*activity_plans|relation.*activity_plans.*does not exist/i.test(message)) return '活動・指導案の保存先が未設定です。管理者によるデータベース更新が必要です。入力は残っています。';
  if (/row-level security|permission denied/i.test(message)) return '事業所・ログイン権限・共有端末の登録状態を確認してください。入力は残っています。';
  return message;
}
