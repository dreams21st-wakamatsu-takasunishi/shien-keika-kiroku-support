import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ClipboardCheck,
  Download,
  FolderOpen,
  History,
  LoaderCircle,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import type { ChildProfile, UserProfile } from "../types";
import {
  childDocumentApi,
  type ChildDocumentApi,
} from "../services/childDocumentService";
import {
  canManageChildDocuments,
  addDocumentMonths,
  DOCUMENT_TYPES,
  DOCUMENT_CATEGORIES,
  DOCUMENT_SERVICE_LABELS,
  ADDITIONAL_DOCUMENT_SERVICE_LABELS,
  additionalDocumentServices,
  additionalDocumentCycleKey,
  documentSlots,
  documentDisplayScope,
  documentServiceCutoffs,
  childDocumentServices,
  documentMonitoringSchedule,
  suggestedMonitoringMonths,
  groupDocumentSlots,
  latestDocumentSettings,
  latestBenefitEntry,
  newDocumentEntry,
  validDocumentDate,
  finalPlanProgress,
  FINAL_PLAN_LABELS,
  isDocumentPending,
  isVisitingDocumentKey,
  type DocumentRegister,
  type ChildDocumentEntry,
  type ChildDocumentServiceEnding,
  type ChildDocumentSettings,
  type DocumentEntryInput,
  type DocumentSlot,
  type DocumentType,
  type DocumentCategoryId,
  type DocumentDisplayScope,
  type VisitingReviewException,
} from "../utils/childDocuments";
import { emptyBenefitEntitlements, validBenefitEntitlements, INDIVIDUAL_SUPPORT_TYPES, INDIVIDUAL_SUPPORT_LABELS, type BenefitEntitlements } from "../utils/childServiceEntitlements";
import {childDocumentReminders, documentFamilyReference, DOCUMENT_RULE_SOURCES, type DocumentReminder} from "../utils/childDocumentReminders";
import {buildChildDocumentCsv, downloadChildDocumentCsv} from "../utils/childDocumentCsv";

const today = () =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const input =
  "min-h-10 w-full min-w-0 rounded-lg border border-teal-300 bg-teal-50 px-2 text-sm text-slate-900";
const finalPlanColors={
  not_created:{card:'border-rose-400 bg-rose-50',badge:'bg-rose-100 text-rose-900'},
  pending:{card:'border-amber-400 bg-amber-50',badge:'bg-amber-100 text-amber-950'},
  completed:{card:'border-emerald-500 bg-emerald-50',badge:'bg-emerald-100 text-emerald-950'},
};
const categoryColors: Record<DocumentCategoryId, string> = {
  contracts: "border-sky-200 bg-sky-50 text-sky-950",
  assessment: "border-teal-200 bg-teal-50 text-teal-950",
  benefits: "border-violet-200 bg-violet-50 text-violet-950",
  support: "border-amber-200 bg-amber-50 text-amber-950",
  other: "border-slate-200 bg-slate-100 text-slate-900",
};
const serviceColors: Record<DocumentDisplayScope, string> = {
  day: "border-sky-200 bg-sky-100 text-sky-950",
  visiting: "border-violet-200 bg-violet-100 text-violet-950",
  shared: "border-teal-200 bg-teal-100 text-teal-950",
  development: "border-indigo-200 bg-indigo-100 text-indigo-950",
  unspecified: "border-slate-300 bg-slate-100 text-slate-800",
};
const serviceOptions = Object.keys(DOCUMENT_SERVICE_LABELS) as DocumentDisplayScope[];
function DocumentServiceBadge({scope}: {key?: string; scope: DocumentDisplayScope}) {
  return <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${serviceColors[scope]}`}>
    {DOCUMENT_SERVICE_LABELS[scope]}
  </span>;
}
interface Props {
  key?: string;
  childrenList: ChildProfile[];
  user: UserProfile;
  initialChildId?: string;
  initialDocumentTarget?: import('./CalendarDocumentReview').CalendarDocumentTarget;
  api?: ChildDocumentApi;
  onDirtyChange?: (dirty: boolean) => void;
}
export function ChildDocumentWorkspace(props: Props) {
  if (!canManageChildDocuments(props.user))
    return (
      <p
        role="alert"
        className="rounded-xl bg-rose-50 p-4 text-sm font-bold text-rose-900"
      >
        保管書類管理は管理者・児発管のみ利用できます。
      </p>
    );
  return (
    <DocumentWorkspace
      key={props.user.organizationId + ":" + props.user.id}
      {...props}
    />
  );
}
function DocumentWorkspace({
  childrenList,
  user,
  initialChildId,
  initialDocumentTarget,
  api = childDocumentApi,
  onDirtyChange,
}: Props) {
  const [data, setData] = useState<DocumentRegister | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [search, setSearch] = useState(""),
    [selected, setSelected] = useState(initialChildId || ""),
    [asOf, setAsOf] = useState(() => initialDocumentTarget?.asOf || today()),
    [onlyMissing, setOnlyMissing] = useState(false),
    [filterType, setFilterType] = useState("all"),
    [serviceFilter, setServiceFilter] = useState<DocumentDisplayScope | "all">("all"),
    [categoryFilter, setCategoryFilter] = useState<DocumentCategoryId | "all">(
      "all",
    ),
    [expandedTypes, setExpandedTypes] = useState<
      Partial<Record<DocumentType, boolean>>
    >({}),
    [busy, setBusy] = useState(false);
  const generation = useRef(0),
    mounted = useRef(true),
    dirtyRows = useRef(new Set<string>()),
    [dirtyCount, setDirtyCount] = useState(0);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      generation.current++;
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);
  const markDirty = (key: string, dirty: boolean) => {
    if (dirty) dirtyRows.current.add(key);
    else dirtyRows.current.delete(key);
    setDirtyCount(dirtyRows.current.size);
  };
  useEffect(() => {
    onDirtyChange?.(dirtyCount > 0);
    const handler = (e: BeforeUnloadEvent) => {
      if (dirtyCount) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirtyCount, onDirtyChange]);
  const load = async () => {
    const request = ++generation.current;
    setLoading(true);
    setError("");
    try {
      const next = await api.load();
      if (mounted.current && generation.current === request) setData(next);
    } catch (e) {
      if (mounted.current && generation.current === request) {
        setData(null);
        setError(e instanceof Error ? e.message : "保管状況を確認できません。");
      }
    } finally {
      if (mounted.current && generation.current === request) setLoading(false);
    }
  };
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { if (!initialDocumentTarget) setAsOf(today()); }, 30000);
    return () => clearInterval(timer);
  }, [api, initialDocumentTarget]);
  useEffect(() => {
    if (initialChildId) {
      setSelected(initialChildId);
      setServiceFilter("all");
    }
  }, [initialChildId]);
  const child = childrenList.find((row) => row.id === selected),
    settings =
      child && data
        ? latestDocumentSettings(data.settings, child.id)
        : undefined;
  const slots = child && data ? documentSlots(child.id, data, asOf, child) : [];
  const services = childDocumentServices(child);
  const ending = child && data?.serviceEndings?.find(row => row.childId === child.id);
  const cutoffs = documentServiceCutoffs(child, ending || undefined);
  const benefit = child && data ? latestBenefitEntry(child.id, data, asOf) : undefined;
  const benefitRenewalExcluded = Boolean(cutoffs.shared && (asOf >= cutoffs.shared || (benefit?.validUntil && benefit.validUntil >= cutoffs.shared)));
  const monitoring = child && data ? documentMonitoringSchedule(child.id, data, asOf)(asOf.slice(0,7)+'-01') : undefined;
  const suggestedMonths = child ? suggestedMonitoringMonths(child.birthDate || "", asOf) : [];
  const reminders = child && data ? childDocumentReminders(child, childrenList, data, asOf, slots) : [];
  const serviceByKey = new Map(child ? slots.map(slot => [slot.key, documentDisplayScope(child, slot)] as const) : []);
  const historyScope = (row: ChildDocumentEntry) => serviceByKey.get(row.type + "|" + row.cycleKey)
    ?? (child ? documentDisplayScope(child, {...row, unmatchedCycle: true}) : "unspecified");
  const visibleServiceSlots = serviceFilter === "all" ? slots : slots.filter(slot => serviceByKey.get(slot.key) === serviceFilter);
  const categories = groupDocumentSlots(visibleServiceSlots)
    .map(category => ({
      ...category,
      groups: category.groups.filter(group =>
        (serviceFilter === "all" || group.slots.length > 0) && (filterType === "all" || group.type === filterType)),
    }))
    .filter(category => category.groups.length > 0 && (categoryFilter === "all" || category.id === categoryFilter));
  const summaries = useMemo(
    () =>
      data
        ? childrenList.map((child) => {
            const slots = documentSlots(child.id, data, asOf, child),
              missing = slots.filter(
                (slot) => slot.required && isDocumentPending(slot),
              ).length,
              warnings = childDocumentReminders(child, childrenList, data, asOf, slots).filter(row=>!row.reference);
            return {
              child,
              missing,
              warnings,
              ended: (documentServiceCutoffs(child, data.serviceEndings?.find(row => row.childId === child.id)).shared || "9999-12-31") <= asOf,
              configured: Boolean(
                latestDocumentSettings(data.settings, child.id),
              ),
            };
          })
        : [],
    [childrenList, data, asOf],
  );
  const select = (id: string) => {
    if (busy) return;
    if (dirtyCount) {
      setError(
        "未保存の入力があります。先に保存するか、各欄の「入力を戻す」を押してください。",
      );
      return;
    }
    setError("");
    setMessage("");
    setExpandedTypes({});
    setServiceFilter("all");
    setSelected(id);
  };
  const exportDocuments = (singleChild: boolean) => {
    if (!data || loading || busy || (singleChild && !child)) return;
    setError("");
    setMessage("");
    try {
      const {csv, count} = buildChildDocumentCsv(singleChild && child ? [child] : childrenList, data, asOf);
      if (!count) {
        setMessage("出力できる登録済み書類がありません。");
        return;
      }
      downloadChildDocumentCsv(csv, asOf, singleChild);
      setMessage(`登録済み書類 ${count}件のCSV出力を開始しました。`);
    } catch {
      setError("保管書類一覧をCSV出力できませんでした。再度お試しください。");
    }
  };
  const toggleType = (type: DocumentType) => {
    if (
      expandedTypes[type] &&
      slots.some(
        (slot) => slot.type === type && dirtyRows.current.has(slot.key),
      )
    ) {
      setError(
        "この書類に未保存の入力があります。先に保存するか「入力を戻す」を押してから閉じてください。",
      );
      return;
    }
    setError("");
    setExpandedTypes((previous) => ({ ...previous, [type]: !previous[type] }));
  };
  const openDocumentTypes = (types: DocumentType[], slotKey?: string) => {
    if (busy || dirtyCount || !types.length) return;
    setCategoryFilter("all");setFilterType("all");setOnlyMissing(false);setServiceFilter("all");
    setExpandedTypes(previous=>({...previous,...Object.fromEntries(types.map(type=>[type,true]))}));
    window.requestAnimationFrame(()=>document.getElementById(slotKey?'document-slot-'+slotKey:'document-type-'+types[0])?.scrollIntoView({behavior:'smooth',block:'start'}));
  };
  const calendarTargetOpened = useRef(false);
  useEffect(() => {
    if (calendarTargetOpened.current || !initialDocumentTarget || !data || child?.id !== initialDocumentTarget.childId || busy || dirtyCount) return;
    calendarTargetOpened.current = true;
    const slotKey = initialDocumentTarget.slotKey;
    openDocumentTypes(initialDocumentTarget.types, slotKey && slots.some(slot => slot.key === slotKey) ? slotKey : undefined);
  }, [initialDocumentTarget, data, child?.id, busy, dirtyCount]);
  const writeEntry = async (entry: DocumentEntryInput) => {
    if (!child || busy) throw Error("保存中です。しばらくお待ちください。");
    if (entry.type === "benefit" && [...dirtyRows.current].some(key => key !== "benefit|" + entry.cycleKey && key !== "additional")) {
      throw Error("受給者証を保存する前に、ほかの欄の未保存の入力を保存するか元に戻してください。更新月の変更で入力欄が切り替わります。");
    }
    setBusy(true);
    setError("");
    const request = generation.current;
    try {
      const saved = await api.entry(child.id, entry);
      if (mounted.current && request === generation.current)
        setData((previous) =>
          previous
            ? {
                ...previous,
                entries: [
                  ...previous.entries.filter((row) => row.id !== saved.id),
                  saved,
                ],
              }
            : previous,
        );
      if (mounted.current && request === generation.current)
        setMessage(
          entry.operation === "void"
            ? "書類の登録を一覧から削除しました。元の情報と削除履歴は残しています。自動生成の入力欄は未入力に戻ります。"
            : "保存しました。対応するカテゴリの登録件数を更新しました。書類名を押すと登録内容を確認できます。",
        );
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-black text-teal-950">
            <ClipboardCheck className="h-5 w-5" />
            契約日・保管書類の確認
          </h2>
          <p className="mt-1 text-xs text-teal-900">
            {asOf}{" "}
            時点／日付・保管確認の台帳です。ファイルのアップロード・内容審査は行いません。
          </p>
          <p className="mt-1 text-xs text-teal-900">
            CSVには児童名が含まれます。現在の登録のみを出力し、未登録枠や訂正前・取消済みの履歴は含めません。
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!data || loading || busy}
          onClick={() => exportDocuments(false)}
          className="flex min-h-10 items-center gap-1 rounded-lg border bg-white px-3 text-xs font-bold text-teal-950 disabled:opacity-40"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          全児童の登録書類をCSV出力
        </button>
        <button
          type="button"
          disabled={loading || busy || dirtyCount > 0}
          onClick={() => void load()}
          className="flex min-h-10 items-center gap-1 rounded-lg border bg-white px-3 text-xs font-bold disabled:opacity-40"
        >
          <RefreshCw className="h-4 w-4" />
          再読込
        </button>
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-900"
        >
          {error}
        </p>
      )}
      {message && (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-bold text-emerald-900"
        >
          {message}
        </p>
      )}
      {data && <VisitingReviewExceptionSettings
        key={data.visitingReviewException?.revision || 0}
        saved={data.visitingReviewException}
        disabled={busy}
        onDirty={dirty => markDirty("visiting-review-exception", dirty)}
        onSave={async value => {
          if ([...dirtyRows.current].some(key => key !== "visiting-review-exception"))
            throw Error("先に他の欄の未保存の入力を保存するか元に戻してください。");
          setBusy(true);
          try {
            const saved = await api.visitingReviewException(data.visitingReviewException?.revision || 0, value);
            if (mounted.current) {
              setData(previous => previous && {...previous, visitingReviewException: saved});
              setMessage("事業所の訪問支援の更新例外を保存しました。書類の履歴は変更していません。");
            }
          } finally { if (mounted.current) setBusy(false); }
        }}
      />}
      {loading ? (
        <p role="status" className="flex items-center gap-2 p-4">
          <LoaderCircle className="h-4 w-4 animate-spin" />
          保管状況を確認しています…
        </p>
      ) : (
        data && (
          <div className="grid items-start gap-3 lg:grid-cols-[240px_minmax(0,1fr)]">
            <aside className="rounded-xl border bg-white p-3">
              <label className="block text-xs font-bold">
                <Search className="mr-1 inline h-4 w-4" />
                児童を検索
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={input}
                  placeholder="児童名"
                />
              </label>
              <ul className="mt-3 max-h-[65dvh] space-y-1 overflow-y-auto">
                {summaries
                  .filter(
                    (row) =>
                      !search ||
                      row.child.name
                        .normalize("NFKC")
                        .includes(search.normalize("NFKC")) ||
                      (row.child.kana || "").includes(search),
                  )
                  .map((row) => (
                    <li key={row.child.id}>
                      <button
                        type="button"
                        aria-pressed={selected === row.child.id}
                        onClick={() => select(row.child.id)}
                        className={`flex min-h-14 w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm ${selected === row.child.id ? "border-teal-600 bg-teal-50" : "border-slate-200"}`}
                      >
                        <span className="min-w-0 break-words font-bold">
                          {row.child.name}
                        </span>
                        <span
                          className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-bold ${!row.configured ? "bg-slate-100 text-slate-700" : row.missing ? "bg-rose-50 text-rose-800" : row.warnings.length ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900"}`}
                        >
                          {!row.configured
                            ? "契約日未登録"
                            : row.missing
                              ? `未確認 ${row.missing}件`
                              : row.warnings.length
                                ? "要確認"
                                : row.ended ? "利用終了" : "保管確認済み"}
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            </aside>
            {!child ? (
              <p className="rounded-xl border bg-white p-6 text-sm text-slate-600">
                児童を選ぶと、契約日と必要な保管書類を確認・登録できます。
              </p>
            ) : (
              <div className="min-w-0 space-y-3" key={child.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-black">{child.name}の保管状況</h3>
                  <button type="button" disabled={busy} onClick={() => exportDocuments(true)}
                    className="flex min-h-10 items-center gap-1 rounded-lg border bg-white px-3 text-xs font-bold text-teal-950 disabled:opacity-40">
                    <Download className="h-4 w-4" aria-hidden="true"/>
                    この児童の登録書類をCSV出力
                  </button>
                </div>
                <DocumentSettings
                  key={child.id + ":" + (settings?.revision || 0)}
                  childId={child.id}
                  services={services}
                  data={data}
                  disabled={busy}
                  onDirty={(dirty) => markDirty("settings", dirty)}
                  onSave={async (contractDate, months, effective, visitingContractDate) => {
                    if ([...dirtyRows.current].some(key => key !== "settings")) throw Error("先に書類欄の未保存の入力を保存するか元に戻してください。");
                    setBusy(true);
                    setError("");
                    try {
                      const saved = await api.settings(
                        child.id,
                        settings?.revision || 0,
                        contractDate,
                        months,
                        effective,
                        visitingContractDate,
                      );
                      if (mounted.current)
                        setData((previous) =>
                          previous
                            ? {
                                ...previous,
                                settings: [
                                  ...previous.settings.filter(
                                    (row) =>
                                      !(
                                        row.childId === saved.childId &&
                                        row.revision === saved.revision
                                      ),
                                  ),
                                  saved,
                                ],
                              }
                            : previous,
                        );
                      if (mounted.current)
                        setMessage(
                          "契約日・更新月を保存しました。過去の設定履歴も保持しています。",
                        );
                    } finally {
                      if (mounted.current) setBusy(false);
                    }
                  }}
                />
                {(services.day || services.visiting || ending) && <DocumentServiceEndings
                  key={child.id + ":" + (ending?.revision || 0)}
                  saved={ending}
                  services={services}
                  settings={settings}
                  disabled={busy}
                  onDirty={(dirty) => markDirty("service-endings", dirty)}
                  onSave={async (day, visit) => {
                    if ([...dirtyRows.current].some(key => key !== "service-endings"))
                      throw Error("解約日を保存する前に、ほかの欄の未保存の入力を保存するか元に戻してください。");
                    setBusy(true);
                    setError("");
                    setMessage("");
                    try {
                      const saved = await api.serviceEnding(child.id, ending?.revision || 0, day, visit);
                      if (saved.childId !== child.id) throw Error("保存された児童を確認できません。再読込してください。");
                      if (mounted.current) {
                        setData(previous => previous && {
                          ...previous,
                          serviceEndings: [...(previous.serviceEndings || []).filter(row => row.childId !== child.id), saved],
                        });
                        setMessage("利用解約日を保存しました。登録済みの書類と履歴は変更していません。");
                      }
                    } finally { if (mounted.current) setBusy(false); }
                  }}
                />}
                {services.visiting && <p className="rounded-lg bg-violet-50 p-3 text-xs text-violet-950">
                  {services.visitingOnly ? "保育所等訪問支援では別表は確認対象外です。" : "フェイスシート・アセスメント・利用計画・受給者証は共通です。"}
                  訪問支援用の契約書・情報連携同意書・計画・モニタリングは「訪問支援」と付いた欄へ登録してください。
                </p>}
                <section aria-label="受給者証の期限と更新" className={`rounded-xl border p-3 ${benefitRenewalExcluded ? "border-slate-200 bg-slate-50" : benefit?.validUntil && benefit.validUntil < asOf ? "border-rose-300 bg-rose-50" : benefit?.validUntil && addDocumentMonths(benefit.validUntil,-1) <= asOf ? "border-amber-300 bg-amber-50" : "border-violet-200 bg-violet-50"}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold">受給者証の有効期限：{benefit?.validUntil || "未登録"}</h4>
                      {!services.visitingOnly && (!cutoffs.primary || asOf < cutoffs.primary) && <p className="mt-1 text-xs font-bold">
                        {services.visiting ? "通所の" : ""}モニタリング時期（計画更新月）：{monitoring?.expired
                          ? "受給者証の更新を確認してください"
                          : monitoring?.months.length
                            ? monitoring.months.map(m => m + "月").join("・") + (monitoring.source === "legacy" ? "（従来の設定）" : "")
                            : "未登録"}
                      </p>}
                      <p className="mt-1 text-xs leading-relaxed">
                        {benefitRenewalExcluded ? "解約日以降の更新は確認対象外です。解約前の登録と確認状況は下の一覧に残ります。"
                          : (benefit?.validUntil ? `受給者証・利用計画の更新分の入力欄は ${addDocumentMonths(benefit.validUntil,-1)} から自動表示します。` : "受給者証の書類欄に、記載された有効期限を入力してください。期限は推測で補完しません。")
                            + " 更新分は別の書類として保存し、以前の作成日・有効期限は履歴に残します。"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busy || dirtyCount > 0} className="min-h-10 rounded-lg border border-violet-300 bg-white px-3 text-xs font-bold disabled:opacity-40" onClick={()=>openDocumentTypes(['benefit'])}>受給者証を入力・確認</button>
                      <button type="button" disabled={busy || dirtyCount > 0} className="min-h-10 rounded-lg border border-violet-300 bg-white px-3 text-xs font-bold disabled:opacity-40" onClick={()=>openDocumentTypes(['usage_plan'])}>利用計画を入力・確認</button>
                    </div>
                  </div>
                </section>
                <DocumentReminderPanel child={child} childrenList={childrenList} asOf={asOf} reminders={reminders} disabled={busy || dirtyCount > 0} onOpen={openDocumentTypes}/>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white p-3">
                  <p className="text-sm font-bold">
                    必要枠 {slots.filter((s) => s.required).length}
                    件／保管確認済み{" "}
                    {
                      slots.filter((s) => s.required && s.status === "complete")
                        .length
                    }
                    件
                  </p>
                  <label className="flex items-center gap-2 text-xs font-bold">
                    <input
                      type="checkbox"
                      checked={onlyMissing}
                      disabled={dirtyCount > 0}
                      onChange={(e) => setOnlyMissing(e.target.checked)}
                    />
                    未確認・未入力だけ表示
                  </label>
                </div>
                {settings && (
                  <p className="text-xs text-slate-500">
                    年次枠は事業所の管理目安です。別表は2024年4月1日以降の対象枠のみ確認します。受給者証・利用計画は有効期限の1か月前から別の更新欄を表示します。
                    {!services.visitingOnly && "通所の個別支援計画は受給者証の指定月を参照します。"}
                    {services.visiting && "訪問支援の初回計画は利用契約書の月、次回は個支本案の開始日から6か月で確認します。受給者証の指定月は使いません。"}
                  </p>
                )}
                <nav
                  aria-label="保管書類のカテゴリ"
                  className="flex flex-wrap gap-2"
                >
                  <button
                    type="button"
                    aria-pressed={categoryFilter === "all"}
                    disabled={dirtyCount > 0 || busy}
                    onClick={() => {
                      setCategoryFilter("all");
                      setFilterType("all");
                    }}
                    className={`min-h-10 rounded-lg border px-3 text-xs font-bold disabled:opacity-40 ${categoryFilter === "all" ? "border-slate-950 bg-slate-950 text-white" : "border-slate-300 bg-white text-slate-700"}`}
                  >
                    すべてのカテゴリ
                  </button>
                  {DOCUMENT_CATEGORIES.map((category) => (
                    <button
                      key={category.id}
                      type="button"
                      aria-pressed={categoryFilter === category.id}
                      disabled={dirtyCount > 0 || busy}
                      onClick={() => {
                        setCategoryFilter(category.id);
                        setFilterType("all");
                      }}
                      className={`min-h-10 rounded-lg border px-3 text-xs font-bold disabled:opacity-40 ${categoryFilter === category.id ? "border-teal-700 bg-teal-700 text-white" : "border-slate-300 bg-white text-slate-700"}`}
                    >
                      {category.title}
                    </button>
                  ))}
                </nav>
                <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-xl border bg-white p-3 text-xs font-bold">
                <label className="flex min-w-0 flex-wrap items-center gap-2">
                  サービス区分
                  <select
                    aria-label="書類のサービス区分"
                    value={serviceFilter}
                    disabled={dirtyCount > 0 || busy}
                    onChange={e => setServiceFilter(e.target.value as DocumentDisplayScope | "all")}
                    className="min-h-10 max-w-full rounded-lg border border-slate-300 bg-white px-3"
                  >
                    <option value="all">すべての区分</option>
                    {serviceOptions.filter(scope => scope !== "development" || child.careType === "児童発達支援").map(scope =>
                      <option key={scope} value={scope}>{DOCUMENT_SERVICE_LABELS[scope]}</option>
                    )}
                  </select>
                </label>
                <label className="flex min-w-0 flex-wrap items-center gap-2">
                  書類を絞り込み
                  <select
                    aria-label="書類を絞り込み"
                    value={filterType}
                    disabled={dirtyCount > 0 || busy}
                    onChange={(e) => {
                      const value = e.target.value;
                      setFilterType(value);
                      if (value !== "all") {
                        setCategoryFilter("all");
                        setExpandedTypes((previous) => ({
                          ...previous,
                          [value]: true,
                        }));
                      }
                    }}
                    className="min-h-10 max-w-full rounded-lg border border-slate-300 bg-white px-3"
                  >
                    <option value="all">すべての書類</option>
                    {Object.entries(DOCUMENT_TYPES).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  書類名を押すと、過去年分も含めて確認・入力できます。「サービス区分未確認」は保管確認とは別の表示です。誤登録を取り消した場合も、元の情報と削除履歴は保持します。
                </p>
                {!categories.length && <p role="status" className="rounded-xl border bg-white p-3 text-sm text-slate-600">選択中の条件に該当する書類はありません。</p>}
                {categories.map((category) => (
                    <section
                      key={category.id}
                      aria-label={category.title}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
                    >
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 border-b p-3 ${categoryColors[category.id]}`}
                      >
                        <div className="min-w-0">
                          <h4 className="flex items-center gap-2 text-sm font-black">
                            <FolderOpen
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0"
                            />
                            {category.title}
                          </h4>
                          <p className="mt-1 text-[11px]">
                            {category.description}
                          </p>
                        </div>
                        <p className="text-xs font-bold">
                          必要{" "}
                          {category.groups.reduce(
                            (n, group) => n + group.required,
                            0,
                          )}
                          枠 ／ 登録{" "}
                          {category.groups.reduce(
                            (n, group) => n + group.registered,
                            0,
                          )}
                          件 ／ 保管確認{" "}
                          {category.groups.reduce(
                            (n, group) => n + group.confirmed,
                            0,
                          )}
                          件
                        </p>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {category.groups.map((group) => {
                            const expanded = Boolean(expandedTypes[group.type]);
                            const visibleSlots = group.slots.filter(
                              (slot) =>
                                !onlyMissing || isDocumentPending(slot),
                            );
                            const names = group.slots
                              .filter((slot) => slot.entry?.title)
                              .map((slot) => slot.entry!.title);
                            const scopes = new Set(group.slots.map(slot => serviceByKey.get(slot.key)));
                            return (
                              <div key={group.type}>
                                <button
                                  type="button"
                                  aria-label={`${DOCUMENT_TYPES[group.type]}の書類`}
                                  aria-expanded={expanded}
                                  aria-controls={`document-type-${group.type}`}
                                  disabled={busy}
                                  onClick={() => toggleType(group.type)}
                                  className="flex min-h-16 w-full flex-wrap items-center justify-between gap-2 px-3 py-3 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-teal-600 disabled:opacity-50"
                                >
                                  <span className="min-w-0 flex-1 basis-44">
                                    <span className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-slate-900">
                                      {DOCUMENT_TYPES[group.type]}
                                      {serviceOptions.filter(scope => scopes.has(scope)).map(scope => <DocumentServiceBadge key={scope} scope={scope}/>)}
                                    </span>
                                    <span className="mt-1 block break-words text-[11px] text-slate-600">
                                      {names.length
                                        ? `登録名：${names.slice(0, 2).join("・")}${names.length > 2 ? ` ほか${names.length - 2}件` : ""}`
                                        : group.latestDate
                                          ? `最新作成日 ${group.latestDate}`
                                          : group.registered
                                            ? "作成日の登録なし（任意）"
                                            : group.slots.length
                                              ? "まだ登録されていません"
                                              : "必要な場合に「書類／計画を追加」から登録"}
                                    </span>
                                  </span>
                                  <span className="flex flex-wrap items-center gap-1 text-[11px] font-bold">
                                    {group.type==='plan_final'&&Object.entries(FINAL_PLAN_LABELS).map(([state,label])=><span key={state} className={`rounded-md px-2 py-1 ${finalPlanColors[state as keyof typeof finalPlanColors].badge}`}>{label} {group.slots.filter(slot=>!slot.reviewException&&!slot.serviceEndedOn&&!(slot.visitingReview?.kind==='renewal'&&slot.status==='upcoming')&&finalPlanProgress(slot.entry)===state).length}件</span>)}
                                    {group.slots.some(slot=>slot.reviewException)&&<span className="rounded-md bg-slate-100 px-2 py-1 text-slate-700">期間の例外 {group.slots.filter(slot=>slot.reviewException).length}件</span>}
                                    <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-700">
                                      登録 {group.registered}件
                                    </span>
                                    <span
                                      className={`rounded-md px-2 py-1 ${group.confirmed ? "bg-emerald-50 text-emerald-800" : "bg-slate-50 text-slate-500"}`}
                                    >
                                      保管確認 {group.confirmed}件
                                    </span>
                                    {group.pending > 0 && (
                                      <span className="rounded-md bg-rose-50 px-2 py-1 text-rose-800">
                                        要確認 {group.pending}件
                                      </span>
                                    )}
                                    <ChevronDown
                                      aria-hidden="true"
                                      className={`ml-1 h-4 w-4 text-slate-500 transition-transform ${expanded ? "rotate-180" : ""}`}
                                    />
                                  </span>
                                </button>
                                <div
                                  id={`document-type-${group.type}`}
                                  hidden={!expanded}
                                  className="space-y-2 border-t border-slate-100 bg-slate-50 p-3"
                                >
                                  {visibleSlots.map((slot) => (
                                    <DocumentRow
                                      key={slot.key}
                                      slot={slot}
                                      scope={serviceByKey.get(slot.key) ?? "unspecified"}
                                      suggestedMonths={suggestedMonths}
                                      disabled={busy}
                                      deleteDisabled={busy || dirtyCount > 0}
                                      onSave={writeEntry}
                                      onDirty={(dirty) =>
                                        markDirty(slot.key, dirty)
                                      }
                                    />
                                  ))}
                                  {!visibleSlots.length && (
                                    <p className="p-2 text-xs text-slate-600">
                                      {group.slots.length
                                        ? "この書類に未確認・未入力の項目はありません。「未確認・未入力だけ表示」を外すと登録内容を確認できます。"
                                        : "登録された書類はありません。必要に応じて下の追加登録を利用してください。"}
                                    </p>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </section>
                  ))}
                <AdditionalDocument
                  key={"extra:" + child.id}
                  suggestedMonths={suggestedMonths}
                  child={child}
                  disabled={busy}
                  onSave={writeEntry}
                  onDirty={(dirty) => markDirty("additional", dirty)}
                />
                <details className="rounded-xl border bg-white p-3">
                  <summary className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-bold">
                    <History className="h-4 w-4" />
                    登録・訂正・削除履歴（元の情報を保持）
                  </summary>
                  <ul className="mt-2 max-h-96 space-y-2 overflow-y-auto text-xs">
                    {data.entries
                      .filter((row) => row.childId === child.id && (serviceFilter === "all" || historyScope(row) === serviceFilter))
                      .slice()
                      .reverse()
                      .map((row) => (
                        <li key={row.id} className="rounded-lg bg-slate-50 p-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <strong>{DOCUMENT_TYPES[row.type]} {row.title} {row.documentDate || "日付なし"}</strong>
                            <DocumentServiceBadge scope={historyScope(row)}/>
                          </div>
                          <p>
                            {row.operation === "void"
                              ? "削除（登録取消）"
                              : row.replacesId
                                ? "訂正追加"
                                : "登録"}
                            ／{row.confirmed ? "保管確認済み" : "未確認"}／
                            {row.createdByName}／
                            {new Date(row.createdAt).toLocaleString("ja-JP")}
                          </p>
                          {row.note && (
                            <p className="whitespace-pre-wrap">{row.note}</p>
                          )}
                          {row.type === "benefit" && <p>有効期限：{row.validUntil || "未登録"}／モニタリング時期：{row.monitoringMonths?.map(m => m + "月").join("・") || "未登録"}</p>}
                          {row.type === "plan_final" && <p>計画の開始日：{row.planStartDate || "未登録"}</p>}
                          {row.entitlements && <p>通所支給量：{row.entitlements.dayServiceDays ?? "未登録"}／訪問支給量：{row.entitlements.visitingDays ?? "未登録"}／個別サポート：{row.entitlements.individualSupportTypes.map(type=>INDIVIDUAL_SUPPORT_LABELS[type]).join("・") || "選択なし"}</p>}
                        </li>
                      ))}
                  </ul>
                </details>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}

function VisitingReviewExceptionSettings({saved, disabled, onSave, onDirty}: {
  key?: number;
  saved?: VisitingReviewException;
  disabled: boolean;
  onSave: (value: Omit<VisitingReviewException, "revision">) => Promise<void>;
  onDirty: (dirty: boolean) => void;
}) {
  const initial = saved ?? {from: "", through: "", reason: "", enabled: true};
  const [draft, setDraft] = useState(initial), [error, setError] = useState("");
  const dirty = draft.from !== initial.from || draft.through !== initial.through
    || draft.reason !== initial.reason || draft.enabled !== initial.enabled;
  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty]);
  const save = async () => {
    setError("");
    if (!validDocumentDate(draft.from) || !validDocumentDate(draft.through) || draft.from > draft.through
      || draft.through >= today() || !draft.reason.trim()) {
      setError("終了済みの期間と、例外とする理由を入力してください。");
      return;
    }
    try { await onSave(draft); }
    catch (e) { setError(e instanceof Error ? e.message : "設定を保存できませんでした。"); }
  };
  return <details className="rounded-xl border border-violet-200 bg-violet-50 p-3">
    <summary className="cursor-pointer text-sm font-bold text-violet-950">訪問支援の更新例外（事業所設定）
      {saved?.enabled && <span className="ml-2 text-xs font-normal">適用中：{saved.from}～{saved.through}</span>}
    </summary>
    <p className="my-2 text-xs text-violet-950">市に確認した不在期間などを登録します。期間内に期限が来る訪問支援の更新書類のうち、未登録分だけを確認対象外とします。初回・放デイ・既存の書類は変更しません。</p>
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="text-xs font-bold">例外の開始日<input type="date" value={draft.from} max={today()} disabled={disabled} className={input} onChange={e=>setDraft({...draft,from:e.target.value})}/></label>
      <label className="text-xs font-bold">例外の終了日（当日を含む）<input type="date" value={draft.through} min={draft.from || undefined} max={today()} disabled={disabled} className={input} onChange={e=>setDraft({...draft,through:e.target.value})}/></label>
      <label className="text-xs font-bold sm:col-span-2">市への確認内容・理由<input maxLength={300} value={draft.reason} disabled={disabled} className={input} onChange={e=>setDraft({...draft,reason:e.target.value})}/></label>
      <label className="flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={draft.enabled} disabled={disabled} onChange={e=>setDraft({...draft,enabled:e.target.checked})}/>この期間の例外を適用する</label>
    </div>
    {error && <p role="alert" className="mt-2 text-sm text-rose-800">{error}</p>}
    <div className="mt-2 flex flex-wrap gap-2">
      <button type="button" disabled={disabled || !dirty} onClick={()=>void save()} className="min-h-10 rounded-lg bg-teal-700 px-3 text-xs font-bold text-white disabled:opacity-40">例外設定を保存</button>
      {dirty && <button type="button" disabled={disabled} onClick={()=>{setDraft(initial);setError("");}} className="min-h-10 rounded-lg border bg-white px-3 text-xs font-bold">入力を戻す</button>}
    </div>
  </details>;
}

function DocumentReminderPanel({child,childrenList,asOf,reminders,disabled,onOpen}:{child:ChildProfile;childrenList:ChildProfile[];asOf:string;reminders:DocumentReminder[];disabled:boolean;onOpen:(types:DocumentType[],slotKey?:string)=>void}) {
  const family=documentFamilyReference(child,childrenList,asOf);
  const actions=reminders.filter(row=>!row.reference),references=reminders.filter(row=>row.reference);
  const colors={overdue:'border-rose-300 bg-rose-50 text-rose-950',soon:'border-amber-300 bg-amber-50 text-amber-950',info:'border-sky-200 bg-sky-50 text-sky-950'};
  const labels={overdue:'期限・目安超過',soon:'近日・未確認',info:'参考・情報不足'};
  const render=(reminder:DocumentReminder)=><li key={reminder.id} className={`rounded-lg border p-3 ${colors[reminder.level]}`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="min-w-0 text-sm font-bold">{reminder.title}</p>
      <span className="rounded bg-white/80 px-2 py-1 text-[11px] font-bold">{labels[reminder.level]} ／ {reminder.basis}</span>
    </div>
    {reminder.date&&<p className="mt-1 text-xs font-bold">確認目安：{reminder.date}</p>}
    {reminder.reviewNotes?.map(note=><p key={note} className="mt-1 text-xs leading-relaxed">併せて確認：{note}</p>)}
    {reminder.items?.length?<ul className="mt-2 divide-y divide-current/15 rounded-lg bg-white/70 px-2">{reminder.items.map(item=><li key={item.slotKey} data-document-issue={item.slotKey} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
      <div className="min-w-0 flex-1 basis-52"><p className="break-words font-bold">{item.label}</p><p className="mt-1 break-words">未入力・未確認：{item.missing.join('・')}</p></div>
      <button type="button" disabled={disabled} onClick={()=>onOpen([item.type],item.slotKey)} className="min-h-10 shrink-0 rounded-lg border border-current bg-white px-3 font-bold disabled:opacity-40">この欄へ移動</button>
    </li>)}</ul>:<p className="mt-2 text-xs leading-relaxed">{reminder.detail}</p>}
    <div className="mt-2 flex flex-wrap items-start gap-3">
      {!reminder.items?.length&&reminder.types.length>0&&<button type="button" disabled={disabled} onClick={()=>onOpen(reminder.types)} className="min-h-10 shrink-0 rounded-lg border border-current bg-white px-3 text-xs font-bold disabled:opacity-40">該当書類を確認</button>}
      {(Boolean(reminder.items?.length)||reminder.source)&&<details className="min-w-0 flex-1 basis-44 text-xs leading-relaxed"><summary className="min-h-10 cursor-pointer py-3 font-bold">確認内容・根拠</summary>
        {Boolean(reminder.items?.length)&&<p>{reminder.detail}</p>}
        {reminder.source&&<a href={DOCUMENT_RULE_SOURCES[reminder.source].url} target="_blank" rel="noreferrer noopener" className="mt-2 block underline">{DOCUMENT_RULE_SOURCES[reminder.source].label}</a>}
      </details>}
    </div>
  </li>;
  return <section aria-label="書類の更新・追加の確認案内" className="rounded-xl border border-slate-200 bg-white p-3">
    <h4 className="text-sm font-black">書類の更新・追加の確認案内</h4>
    <p className="mt-1 text-xs leading-relaxed text-slate-600">契約日・有効期限とサービス別の更新時期から自動確認します。書類の内容審査・法令適合の保証や、提出・交付の自動処理は行いません。</p>
    <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs leading-relaxed text-slate-700">本人の誕生月：{family.ownBirthMonth?`${family.ownBirthMonth}月`:'未登録'} ／ 登録きょうだい：{family.siblingCount?`${family.siblingCount}名`:'登録なし（無しとは断定しません）'}{family.siblingCount>0&&` ／ 名簿上の最年長候補：${family.eldest?`${Number(family.eldest.birthDate!.slice(5,7))}月生まれ`:'生年月日・利用状況の確認が必要'}`}。実際の受給者証の期限を優先します。</p>
    {actions.length?<><ul className="mt-3 space-y-2">{actions.slice(0,3).map(render)}</ul>{actions.length>3&&<details className="mt-2"><summary className="min-h-10 cursor-pointer py-2 text-xs font-bold text-teal-800">残りの確認案内を表示（{actions.length-3}件）</summary><ul className="mt-2 space-y-2">{actions.slice(3).map(render)}</ul></details>}</>:<p className="mt-3 text-xs text-slate-600">登録情報に基づく今回の確認案内はありません。状況の変化や自治体の個別指示がある場合は別途確認してください。</p>}
    {references.length>0&&<details className="mt-3"><summary className="min-h-10 cursor-pointer py-2 text-xs font-bold text-sky-800">参考情報（書類不足とは別・{references.length}件）</summary><ul className="space-y-2">{references.map(render)}</ul></details>}
    <details className="mt-3 text-xs leading-relaxed text-slate-600"><summary className="min-h-9 cursor-pointer py-2 font-bold">判定の考え方・地域差について</summary>
      <p>1か月前の案内開始・契約日からの年次枠・指定月の月末表示は、このアプリの管理目安です。アセスメントや同意書などに、一律の年次更新義務があると判定するものではありません。</p>
      <p className="mt-2">放デイのモニタリング・計画見直しは受給者証の指定月と分けて確認します。誕生月やきょうだいの参考表示は、自治体、他事業所での利用、卒業・利用終了を確定できないため期限には変換しません。北九州市では、きょうだい利用時に最年長児の誕生月へ期限を合わせる取扱いがあります。適用は受給者証・自治体へ確認してください。</p>
      <ul className="mt-2 space-y-2">{Object.values(DOCUMENT_RULE_SOURCES).map(source=><li key={source.url}><a href={source.url} target="_blank" rel="noreferrer noopener" className="underline">{source.label}</a></li>)}</ul>
    </details>
  </section>;
}

function DocumentSettings({
  childId,
  services,
  data,
  disabled,
  onDirty,
  onSave,
}: {
  key?: string;
  childId: string;
  services: ReturnType<typeof childDocumentServices>;
  data: DocumentRegister;
  disabled: boolean;
  onDirty: (dirty: boolean) => void;
  onSave: (date: string, months: number[], effective: string, visitingContractDate?: string) => Promise<void>;
}) {
  const saved = latestDocumentSettings(data.settings, childId),
    [date, setDate] = useState(saved?.contractDate || ""),
    [months, setMonths] = useState<number[]>(saved?.monitoringMonths || []),
    [visitingDate, setVisitingDate] = useState(saved?.visitingContractDate || ""),
    [effective, setEffective] = useState(saved ? today() : ""),
    [dirty, setDirty] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty]);
  const save = async () => {
    setError("");
    if (!validDocumentDate(date) || !validDocumentDate(effective)) {
      setError("契約日・更新月の適用日を入力してください。");
      return;
    }
    if (visitingDate && !validDocumentDate(visitingDate)) {
      setError("訪問支援の契約日を確認してください。"); return;
    }
    try {
      await onSave(date, months, effective, services.visiting && !services.visitingOnly && visitingDate !== (saved?.visitingContractDate || "") ? visitingDate : undefined);
      setDirty(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "設定を保存できませんでした。");
    }
  };
  return (
    <section className="rounded-xl border border-teal-300 bg-white p-4">
      <h4 className="font-bold">契約日</h4>
      <div className="mt-3 max-w-xs">
        <label className="text-xs font-bold">
          契約日
          <input
            aria-label="契約日"
            type="date"
            min="1900-01-01"
            max="2100-12-31"
            value={date}
            disabled={disabled}
            onChange={(e) => {
              setDate(e.target.value);
              if (!saved) setEffective(e.target.value);
              setDirty(true);
            }}
            className={input}
          />
        </label>
      </div>
      <p className="mt-2 text-xs text-slate-600">モニタリング時期は受給者証の登録欄で設定してください。</p>
      {services.visiting && !services.visitingOnly && <label className="mt-3 block max-w-xs text-xs font-bold">訪問支援の契約日
        <input aria-label="訪問支援の契約日" type="date" min="1900-01-01" max="2100-12-31" value={visitingDate} disabled={disabled}
          onChange={e=>{setVisitingDate(e.target.value);setDirty(true);}} className={input}/>
        <span className="block pt-1 font-normal">訪問支援用の書類はこの日を起点に表示します。</span>
      </label>}
      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-bold">従来の更新月設定（受給者証に未登録の場合）</summary>
        <label className="mt-2 block max-w-xs text-xs font-bold">
          更新月設定の適用日
          <input
            aria-label="更新月設定の適用日"
            type="date"
            min={saved ? [saved.effectiveFrom, today()].sort().at(-1) : date}
            value={effective}
            disabled={!saved || disabled}
            onChange={(e) => {
              setEffective(e.target.value);
              setDirty(true);
            }}
            className={input}
          />
        </label>
      <fieldset className="mt-3">
        <legend className="text-xs font-bold">
          従来のモニタリング更新月（毎年・複数選択）
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <label
              key={m}
              className={`flex min-h-10 items-center gap-1 rounded-lg border px-2 text-xs ${months.includes(m) ? "border-teal-500 bg-teal-50" : "border-slate-200"}`}
            >
              <input
                type="checkbox"
                aria-label={`モニタリング更新月 ${m}月`}
                checked={months.includes(m)}
                disabled={disabled}
                onChange={() => {
                  setMonths((previous) =>
                    previous.includes(m)
                      ? previous.filter((v) => v !== m)
                      : [...previous, m].sort((a, b) => a - b),
                  );
                  setDirty(true);
                }}
              />
              {m}月
            </label>
          ))}
        </div>
      </fieldset>
      <p className="mt-2 text-xs text-slate-500">
        従来の設定は受給者証ごとの登録がない期間に使用します。受給者証で設定した期間には適用しません。月途中の変更は翌月の枠から適用します。
      </p>
      </details>
      {error && (
        <p role="alert" className="mt-2 text-sm text-rose-800">
          {error}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={disabled || !dirty}
          onClick={() => void save()}
          className="min-h-10 rounded-lg bg-teal-700 px-3 text-sm font-bold text-white disabled:opacity-40"
        >
          契約・更新月を保存
        </button>
        {dirty && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setDate(saved?.contractDate || "");
              setMonths(saved?.monitoringMonths || []);
              setVisitingDate(saved?.visitingContractDate || "");
              setEffective(saved ? today() : "");
              setDirty(false);
              setError("");
            }}
            className="min-h-10 rounded-lg border px-3 text-xs"
          >
            入力を戻す
          </button>
        )}
      </div>
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer">契約・更新月の設定履歴</summary>
        {data.settings
          .filter((s) => s.childId === childId)
          .map((s) => (
            <p key={s.revision} className="mt-1">
              第{s.revision}版／契約 {s.contractDate}／適用 {s.effectiveFrom}／
              {s.monitoringMonths.map((m) => m + "月").join("・") ||
                "更新月未登録"}
              ／{s.createdByName}
              {s.visitingContractDate && "／訪問支援の契約 " + s.visitingContractDate}
            </p>
          ))}
      </details>
    </section>
  );
}

function DocumentServiceEndings({saved,services,settings,disabled,onDirty,onSave}:{
  key?: string;
  saved?: ChildDocumentServiceEnding;
  services: ReturnType<typeof childDocumentServices>;
  settings?: ChildDocumentSettings;
  disabled: boolean;
  onDirty: (dirty:boolean) => void;
  onSave: (day:string, visit:string) => Promise<void>;
}) {
  const savedDay=saved?.dayEndedOn || "",savedVisit=saved?.visitingEndedOn || "";
  const [day,setDay]=useState(savedDay),[visit,setVisit]=useState(savedVisit),[error,setError]=useState("");
  const dirty=day!==savedDay || visit!==savedVisit;
  const dayStart=services.day ? settings?.contractDate : undefined;
  const visitStart=services.visitingOnly ? settings?.contractDate : services.visiting ? settings?.visitingContractDate : undefined;
  useEffect(()=>{onDirty(dirty);return ()=>onDirty(false);},[dirty]);
  const save=async()=>{
    setError("");
    if(day!==savedDay&&day&&(!dayStart||!validDocumentDate(day)||day<dayStart)){setError("放デイの解約日は、放デイの契約日以降を指定してください。");return;}
    if(visit!==savedVisit&&visit&&(!visitStart||!validDocumentDate(visit)||visit<visitStart)){setError("訪問支援の解約日は、訪問支援の契約日以降を指定してください。");return;}
    try {await onSave(day,visit);} catch(e) {setError(e instanceof Error?e.message:"利用解約日を保存できませんでした。");}
  };
  const field=(label:string,value:string,start:string|undefined,set:(value:string)=>void,old:string)=><label className="block min-w-0 max-w-xs text-xs font-bold">
    {label}の利用解約日（任意）
    <input aria-label={label+"の利用解約日"} type="date" value={value} min={start || "1900-01-01"} max="2100-12-31"
      disabled={disabled||(!start&&!old)} className={input} onChange={event=>{set(event.target.value);setError("");}}/>
    {!start&&!old&&<span className="block pt-1 font-normal text-slate-600">先にこのサービスの契約日を登録してください。</span>}
  </label>;
  return <section className="rounded-xl border border-teal-200 bg-white p-4" aria-label="サービスごとの利用解約日">
    <h4 className="font-bold">サービスごとの利用解約日</h4>
    <p className="mt-2 text-xs text-slate-600">解約日当日以降に確認目安が来る書類は確認対象外になります。両サービスで共通の書類は、どちらかの利用が続く間は確認対象です。解約しないサービスは空欄のままにしてください。</p>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      {(services.day||savedDay)&&field("放デイ",day,dayStart,setDay,savedDay)}
      {(services.visiting||savedVisit)&&field("訪問支援",visit,visitStart,setVisit,savedVisit)}
    </div>
    <p className="mt-2 text-xs text-slate-500">設定を取り消すには、該当の日付を空欄にして保存してください。利用予定・送迎・児童名簿は変更しません。</p>
    {error&&<p role="alert" className="mt-2 text-sm text-rose-800">{error}</p>}
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" disabled={disabled||!dirty} onClick={()=>void save()} className="min-h-10 rounded-lg bg-teal-700 px-3 text-sm font-bold text-white disabled:opacity-40">利用解約日を保存</button>
      {dirty&&<button type="button" disabled={disabled} onClick={()=>{setDay(savedDay);setVisit(savedVisit);setError("");}} className="min-h-10 rounded-lg border px-3 text-xs">入力を戻す</button>}
    </div>
  </section>;
}

function DocumentRow({
  slot,
  scope,
  suggestedMonths,
  disabled,
  deleteDisabled,
  onSave,
  onDirty,
}: {
  key?: string;
  slot: DocumentSlot;
  scope: DocumentDisplayScope;
  suggestedMonths: number[];
  disabled: boolean;
  deleteDisabled: boolean;
  onSave: (entry: DocumentEntryInput) => Promise<void>;
  onDirty: (dirty: boolean) => void;
}) {
  const waitingForReview = slot.visitingReview?.kind === "renewal" && !slot.entry && slot.status === "upcoming";
  const finalState=slot.type==='plan_final'&&!waitingForReview?finalPlanProgress(slot.entry):undefined;
  const needsPlanStart = slot.type === "plan_final" && isVisitingDocumentKey(slot.cycleKey);
  const base = () => ({
    ...newDocumentEntry(slot.type, slot.cycleKey),
    ...(!slot.entry && slot.type === "benefit" ? { monitoringMonths: [] } : {}),
    ...(slot.entry || {}),
    id: crypto.randomUUID(),
    replacesId: slot.entry?.id || null,
    operation: "record" as const,
  });
  const [draft, setDraft] = useState<DocumentEntryInput>(base),
    [dirty, setDirty] = useState(false),
    [error, setError] = useState("");
  const cancellationId = useRef(crypto.randomUUID());
  const deletionInFlight = useRef(false);
  useEffect(() => {
    setDraft(base());
    setDirty(false);
    cancellationId.current = crypto.randomUUID();
  }, [slot.entry?.id]);
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty]);
  const change = (patch: Partial<DocumentEntryInput>) => {
    setDraft((previous) => ({ ...previous, ...patch }));
    setDirty(true);
  };
  const needsDate = ![
    "certificate",
    "contract",
    "important",
    "portrait",
    "privacy",
    "visiting_consent",
    "additional",
  ].includes(slot.type);
  const save = async () => {
    setError("");
    if (
      (needsDate && !validDocumentDate(draft.documentDate)) ||
      ((slot.type === "certificate" || slot.type === "additional") &&
        !draft.title.trim())
    ) {
      setError(
        needsDate ? "作成日を入力してください。" : "書類名を入力してください。",
      );
      return;
    }
    if (draft.documentDate && draft.documentDate > today()) {
      setError("未来の作成日は保管済みとして登録できません。");
      return;
    }
    if ((needsPlanStart || draft.planStartDate) && !validDocumentDate(draft.planStartDate || "")) {
      setError("個支本案の開始日を入力してください。");
      return;
    }
    if (slot.type === "benefit" && draft.validUntil) {
      if (!validDocumentDate(draft.validUntil) || draft.validUntil < draft.documentDate) {
        setError("受給者証の有効期限は作成日以降の日付で入力してください。");return;
      }
      if (slot.benefitRenewal && draft.validUntil <= slot.benefitRenewal.previousValidUntil) {
        setError("更新分には前回の期限より後の有効期限を入力してください。元の期限の訂正は、以前の受給者証の欄で行ってください。");return;
      }
    }
    if (draft.entitlements && !validBenefitEntitlements(draft.entitlements)) {
      setError("支給量は0～31の整数で入力し、個別サポートにチェックした場合は区分を選択してください。");return;
    }
    try {
      await onSave(draft);
      setDirty(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存できませんでした。");
    }
  };
  const deleteRegistration = async () => {
    if (disabled || deleteDisabled || deletionInFlight.current) return;
    if (
      !slot.entry ||
      !window.confirm(
        `${DOCUMENT_TYPES[slot.type]}${slot.entry.title ? '「'+slot.entry.title+'」' : ''}（${slot.entry.documentDate || '日付なし'}）の登録を一覧から削除しますか？\n\n元の情報と削除の履歴は残します。自動生成の入力欄や、同じ計画に紐づく別の書類がある場合は、未入力欄が残ります。ほかの書類は削除しません。`,
      )
    )
      return;
    deletionInFlight.current = true;
    setError("");
    try {
      await onSave({
        ...slot.entry,
        id: cancellationId.current,
        operation: "void",
        replacesId: slot.entry.id,
      });
      setDirty(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "削除できませんでした。登録内容は残しています。");
    } finally {
      deletionInFlight.current = false;
    }
  };
  return (
    <article
      id={'document-slot-'+slot.key}
      data-final-plan-state={finalState}
      aria-label={`${DOCUMENT_TYPES[slot.type]} ${slot.label}`}
      className={`rounded-xl border-l-4 p-3 shadow-xs ${slot.reviewException || slot.serviceEndedOn ? "border-slate-400 bg-slate-50" : finalState?finalPlanColors[finalState].card:slot.status === "complete" ? "border-emerald-500 bg-white" : slot.status === "missing" ? "border-rose-400 bg-white" : "border-amber-400 bg-white"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
            {DOCUMENT_TYPES[slot.type]} <DocumentServiceBadge scope={scope}/>
          </h4>
          <p className="mt-1 text-[11px] text-slate-500">
            {slot.label}／確認目安 {slot.dueDate}
            {slot.historicalAnnex ? "（旧登録・確認対象外）" : !slot.required && !slot.serviceEndedOn ? "（追加登録）" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3"><span className={`rounded-md px-2 py-1 text-xs font-bold ${!slot.reviewException && !slot.serviceEndedOn && finalState?finalPlanColors[finalState].badge:''}`}>
          {slot.reviewException ? "確認対象外（期間の例外）" : slot.historicalAnnex ? "確認対象外" : waitingForReview ? "更新準備" : finalState ? FINAL_PLAN_LABELS[finalState] : slot.status === "complete"
            ? "保管確認済み"
            : slot.status === "missing"
              ? "未入力"
              : slot.status === "unconfirmed"
                ? "保管未確認"
                : slot.benefitRenewal || slot.usagePlanRenewal ? "更新待ち" : "今月確認"}
        </span>
        {slot.serviceEndedOn&&<span className="rounded-md bg-slate-200 px-2 py-1 text-xs font-bold">確認対象外（解約日：{slot.serviceEndedOn}）</span>}
        {slot.entry && <button type="button" aria-label="この書類を削除" disabled={disabled || deleteDisabled} onClick={()=>void deleteRegistration()} title={deleteDisabled ? '未保存の入力を保存するか、入力を戻してから削除してください。' : '登録を一覧から削除します。元の情報と履歴は保持します。'} className="flex min-h-10 items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 text-xs font-bold text-rose-800 disabled:opacity-40"><Trash2 aria-hidden="true" className="h-4 w-4"/>削除</button>}
        </div>
      </div>
      {slot.reviewException && <p className="mt-2 text-xs text-slate-700">{slot.reviewException.from}～{slot.reviewException.through}：{slot.reviewException.reason}。書類は未登録のままです。</p>}
      {slot.visitingReview?.anchor && <p className="mt-2 text-xs text-slate-700">前回の計画開始日：{slot.visitingReview.anchor}</p>}
      {!slot.reviewException&&!slot.serviceEndedOn&&finalState&&<p className="mt-2 text-xs leading-relaxed">{finalState==='not_created'?'作成日を登録してください。':finalState==='pending'?`未入力：${[!slot.entry?.consentDate&&'保護者同意日',!slot.entry?.guardianDeliveryDate&&'保護者交付日'].filter(Boolean).join('・')}`:'保護者同意日・保護者交付日が登録されています。'}{slot.entry&&!slot.entry.confirmed?' 実物の保管は未確認です。':''}{needsPlanStart&&slot.entry&&!slot.entry.planStartDate?' 開始日が未登録のため、次回の更新時期は計算できません。':''}</p>}
      {!slot.serviceEndedOn && slot.benefitRenewal && <p className="mt-2 rounded-lg bg-violet-50 p-2 text-xs text-violet-950">更新分の入力欄／受付開始 {slot.benefitRenewal.availableFrom}。以前の受給者証とは別に登録します。</p>}
      {!slot.serviceEndedOn && slot.usagePlanRenewal && <p className="mt-2 rounded-lg bg-violet-50 p-2 text-xs text-violet-950">利用計画の更新分／表示開始 {slot.usagePlanRenewal.availableFrom}。受給者証の前回期限 {slot.usagePlanRenewal.previousValidUntil} に対応する作成日・保管確認を登録します。以前の利用計画は上書きしません。作成時期は相談支援等へ確認してください。</p>}
      <div className={`mt-3 grid items-end gap-2 ${slot.type === "benefit" || slot.type === "plan_final" ? "sm:grid-cols-2" : "sm:grid-cols-[minmax(0,1fr)_auto_auto]"}`}>
        <label className="text-xs font-bold">
          {slot.type === "certificate" || slot.type === "additional"
            ? "証明書名"
            : "作成日" + (needsDate ? "" : "（任意）")}
          {slot.type === "certificate" || slot.type === "additional" ? (
            <input
              aria-label="証明書名"
              maxLength={120}
              value={draft.title}
              disabled={disabled}
              onChange={(e) => change({ title: e.target.value })}
              className={input}
            />
          ) : (
            <input
              aria-label="作成日"
              type="date"
              max={today()}
              value={draft.documentDate}
              disabled={disabled}
              onChange={(e) => change({ documentDate: e.target.value })}
              className={input}
            />
          )}
        </label>
        {slot.type === "plan_final" && <label className="text-xs font-bold">計画の開始日{needsPlanStart ? "" : "（任意）"}
          <input aria-label="計画の開始日" type="date" min="1900-01-01" max="2100-12-31"
            value={draft.planStartDate || ""} disabled={disabled} className={input}
            onChange={e=>change({planStartDate:e.target.value})}/>
        </label>}
        {slot.type === "benefit" && (
          <label className="text-xs font-bold">受給者証の有効期限
            <input aria-label="受給者証の有効期限" type="date" value={draft.validUntil}
              min={draft.documentDate || "1900-01-01"} max="2100-12-31" disabled={disabled}
              onChange={e=>change({validUntil:e.target.value})} className={input}/>
          </label>
        )}
        <label className="flex min-h-10 items-center gap-2 rounded-lg bg-slate-50 px-3 text-xs font-bold">
          <input
            aria-label="実物の保管を確認"
            type="checkbox"
            disabled={disabled}
            checked={draft.confirmed}
            onChange={(e) => change({ confirmed: e.target.checked })}
          />
          実物の保管を確認
        </label>
        {slot.type !== "benefit" && <button
          type="button"
          disabled={disabled || !dirty}
          onClick={() => void save()}
          className="min-h-10 rounded-lg bg-teal-700 px-3 text-xs font-bold text-white disabled:opacity-40"
        >
          {slot.entry ? "訂正を保存" : "書類を登録"}
        </button>}
      </div>
      {slot.type === "benefit" && (
        <>
          <CertificateMonitoringFields selected={draft.monitoringMonths} suggestedMonths={suggestedMonths}
            disabled={disabled} onChange={months => change({monitoringMonths: months})} />
          <BenefitEntitlementFields value={draft.entitlements} disabled={disabled} onChange={entitlements=>change({entitlements})} />
          <button type="button" disabled={disabled || !dirty} onClick={() => void save()}
            className="mt-2 min-h-10 rounded-lg bg-teal-700 px-3 text-xs font-bold text-white disabled:opacity-40">
            {slot.entry ? "訂正を保存" : "書類を登録"}
          </button>
        </>
      )}
      <details className="mt-2 text-xs">
        <summary className="min-h-9 cursor-pointer py-2">
          補足・同意／交付確認・訂正
        </summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {slot.type === "plan_final" &&
            (
              [
                ["consentDate", "保護者同意日"],
                ["guardianDeliveryDate", "保護者交付日"],
              ] as const
            ).map(([field, label]) => (
              <label key={field}>
                {label}
                <input
                  aria-label={label}
                  type="date"
                  max={today()}
                  value={draft[field]}
                  disabled={disabled}
                  onChange={(e) => change({ [field]: e.target.value })}
                  className={input}
                />
              </label>
            ))}
          <label className="sm:col-span-2">
            保管場所・補足（任意）
            <textarea
              aria-label="保管場所・補足"
              maxLength={1500}
              value={draft.note}
              disabled={disabled}
              onChange={(e) => change({ note: e.target.value })}
              className={input}
            />
          </label>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {dirty && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setDraft(base());
                setDirty(false);
                setError("");
              }}
              className="min-h-10 rounded-lg border px-3"
            >
              入力を戻す
            </button>
          )}
        </div>
      </details>
      {error && (
        <p role="alert" className="mt-2 text-sm text-rose-800">
          {error}
        </p>
      )}
    </article>
  );
}

function CertificateMonitoringFields({ selected, suggestedMonths, disabled, onChange }: {
  selected?: number[];
  suggestedMonths: number[];
  disabled: boolean;
  onChange: (months: number[]) => void;
}) {
  return (
    <fieldset className="mt-3 rounded-lg border border-violet-200 bg-violet-50 p-3">
      <legend className="px-1 text-xs font-bold">モニタリング時期（計画更新月）</legend>
      <p className="text-xs text-slate-700">受給者証に記載された月をすべて選択してください。選択月に原案・会議・本案・モニタリングの欄を表示します。</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {Array.from({ length: 12 }, (_, i) => i + 1).map(month => (
          <label key={month} className={`flex min-h-10 items-center gap-1 rounded-lg border px-2 text-xs ${selected?.includes(month) ? "border-violet-500 bg-white font-bold" : "border-violet-200"}`}>
            <input type="checkbox" aria-label={`受給者証の計画更新月 ${month}月`} disabled={disabled}
              checked={selected?.includes(month) ?? false}
              onChange={() => {
                const months = selected ?? [];
                onChange(months.includes(month) ? months.filter(m => m !== month) : [...months, month].sort((a,b) => a-b));
              }} />
            {month}月
          </label>
        ))}
      </div>
      {suggestedMonths.length > 0 && (
        <button type="button" disabled={disabled} className="mt-2 min-h-10 rounded-lg border border-violet-300 bg-white px-3 text-xs font-bold"
          onClick={() => onChange(suggestedMonths)}>
          誕生月・半年後の候補を入れる（{suggestedMonths.map(m => m + "月").join("・")}）
        </button>
      )}
      <p className="mt-1 text-xs text-slate-600">候補は受給者証と照合してから保存してください。記載と異なる場合は月を変更できます。</p>
    </fieldset>
  );
}

function BenefitEntitlementFields({value, disabled, onChange}: {
  value?: BenefitEntitlements; disabled: boolean; onChange: (value: BenefitEntitlements)=>void;
}) {
  const current=value ?? emptyBenefitEntitlements();
  const change=(patch:Partial<BenefitEntitlements>)=>onChange({...current,...patch});
  const days=(field:"dayServiceDays"|"visitingDays",label:string)=><label className="block text-xs font-bold">
    {label}
    <input aria-label={label} type="number" min={0} max={31} step={1} inputMode="numeric" placeholder="未登録"
      value={current[field] ?? ""} disabled={disabled} className={input}
      onChange={e=>change({[field]:e.target.value===""?null:Number(e.target.value)})}/>
  </label>;
  return <fieldset className="mt-3 rounded-lg border border-violet-200 bg-violet-50 p-3">
    <legend className="px-1 text-xs font-bold">支給決定内容</legend>
    <p className="mb-2 text-xs text-slate-700">受給者証に記載の月あたりの日数を入力します。不明な欄は空欄のままにしてください。</p>
    <div className="grid gap-2 sm:grid-cols-2">
      {days("dayServiceDays","通所の支給量（日／月）")}
      <div className="space-y-2">
        <label className="flex min-h-10 items-center gap-2 text-xs font-bold">
          <input type="checkbox" disabled={disabled} checked={current.visitingEnabled}
            onChange={e=>change({visitingEnabled:e.target.checked,...(e.target.checked?{}:{visitingDays:null})})}/>保育所等訪問支援
        </label>
        {current.visitingEnabled&&days("visitingDays","訪問支援の支給量（日／月）")}
      </div>
    </div>
    <label className="mt-2 flex min-h-10 items-center gap-2 text-xs font-bold">
      <input type="checkbox" disabled={disabled} checked={current.individualSupportEnabled}
        onChange={e=>change({individualSupportEnabled:e.target.checked,...(e.target.checked?{}:{individualSupportTypes:[]})})}/>個別サポート
    </label>
    {current.individualSupportEnabled&&<div role="group" aria-label="個別サポートの区分" className="flex flex-wrap gap-3">
      {INDIVIDUAL_SUPPORT_TYPES.map(type=><label key={type} className="flex min-h-10 items-center gap-2 rounded-lg border bg-white px-3 text-xs font-bold">
        <input type="checkbox" aria-label={"個別サポート（"+INDIVIDUAL_SUPPORT_LABELS[type]+"）"}
          disabled={disabled} checked={current.individualSupportTypes.includes(type)}
          onChange={e=>change({individualSupportTypes:INDIVIDUAL_SUPPORT_TYPES.filter(item=>item===type?e.target.checked:current.individualSupportTypes.includes(item))})}/>
        {INDIVIDUAL_SUPPORT_LABELS[type]}
      </label>)}
    </div>}
  </fieldset>;
}

function AdditionalDocument({
  suggestedMonths,
  child,
  disabled,
  onSave,
  onDirty,
}: {
  key?: string;
  suggestedMonths: number[];
  child: Pick<ChildProfile, "careType" | "visitingSupportEnabled">;
  disabled: boolean;
  onSave: (entry: DocumentEntryInput) => Promise<void>;
  onDirty: (dirty: boolean) => void;
}) {
  const [type, setType] = useState<DocumentType>("certificate"),
    [scopeSelection, setScopeSelection] = useState<DocumentDisplayScope | undefined>(),
    [draft, setDraft] = useState(() =>
      newDocumentEntry("certificate", "extra:" + crypto.randomUUID()),
    ),
    [error, setError] = useState(""),
    [dirty, setDirty] = useState(false);
  const services = childDocumentServices(child);
  const allowedScopes = additionalDocumentServices(child, type);
  const scope = scopeSelection && allowedScopes.includes(scopeSelection) ? scopeSelection : allowedScopes[0];
  const needsPlanStart = type === "plan_final" && scope === "visiting";
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty]);
  const save = async () => {
    setError("");
    const named = ["certificate", "additional"].includes(type);
    const dated = ![
      "certificate",
      "additional",
      "contract",
      "important",
      "portrait",
      "privacy",
      "visiting_consent",
    ].includes(type);
    if (
      (dated && !validDocumentDate(draft.documentDate)) ||
      (named && !draft.title.trim())
    ) {
      setError(
        dated
          ? "作成日を入力してください。"
          : "証明書・書類名を入力してください。",
      );
      return;
    }
    if (type === "benefit" && draft.validUntil && (!validDocumentDate(draft.validUntil) || draft.validUntil < draft.documentDate)) {
      setError("受給者証の有効期限は作成日以降の日付で入力してください。");
      return;
    }
    if ((needsPlanStart || draft.planStartDate) && !validDocumentDate(draft.planStartDate || "")) {
      setError("個支本案の開始日を入力してください。");
      return;
    }
    if (draft.entitlements && !validBenefitEntitlements(draft.entitlements)) {
      setError("支給量は0～31の整数で入力し、個別サポートにチェックした場合は区分を選択してください。");return;
    }
    try {
      await onSave({ ...draft, type, cycleKey: additionalDocumentCycleKey(draft.cycleKey, type, scope),
        ...(type === "benefit" ? {monitoringMonths: draft.monitoringMonths ?? []} : {}) });
      setDraft(newDocumentEntry(type, "extra:" + crypto.randomUUID()));
      setDirty(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "追加できませんでした。");
    }
  };
  return (
    <details className="rounded-xl border-2 border-teal-200 bg-white p-3">
      <summary className="min-h-10 cursor-pointer py-2 text-sm font-bold">
        証明書・必要に応じた書類／計画を追加
      </summary>
      <p className="mt-1 text-xs text-slate-500">
        定期枠とは別の作成分を追加できます。個支の原案・会議・本案を追加した場合は、対応する計画一式の枠も表示します。
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold">
          追加する書類
          <select
            aria-label="追加する書類"
            value={type}
            disabled={disabled || dirty}
            onChange={(e) => {
              const next = e.target.value as DocumentType;
              setType(next);
              setScopeSelection(undefined);
              setDraft(newDocumentEntry(next, "extra:" + crypto.randomUUID()));
            }}
            className={input}
          >
            {Object.entries(DOCUMENT_TYPES).filter(([key]) => (key !== "visiting_consent" || services.visiting) && (key !== "annex" || !services.visitingOnly)).map(([key, title]) => (
              <option key={key} value={key}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold">追加書類のサービス
          <select aria-label="追加書類のサービス" value={scope} disabled={disabled || dirty || allowedScopes.length === 1}
            onChange={e=>setScopeSelection(e.target.value as DocumentDisplayScope)} className={input}>
            {allowedScopes.map(value => <option value={value} key={value}>{ADDITIONAL_DOCUMENT_SERVICE_LABELS[value]}</option>)}
          </select>
        </label>
        {type === "certificate" || type === "additional" ? (
          <label className="text-xs font-bold">
            書類名
            <input
              aria-label="追加する書類名"
              maxLength={120}
              value={draft.title}
              disabled={disabled}
              onChange={(e) => {
                setDraft((previous) => ({
                  ...previous,
                  title: e.target.value,
                }));
                setDirty(true);
              }}
              className={input}
              placeholder={
                type === "additional"
                  ? "例：契約内容報告書（提出控え）"
                  : "例：診断書・手帳のコピー"
              }
            />
          </label>
        ) : (
          <label className="text-xs font-bold">
            作成日
            <input
              aria-label="追加する書類の作成日"
              type="date"
              max={today()}
              value={draft.documentDate}
              disabled={disabled}
              onChange={(e) => {
                setDraft((previous) => ({
                  ...previous,
                  documentDate: e.target.value,
                }));
                setDirty(true);
              }}
              className={input}
            />
          </label>
        )}
        {type === "plan_final" && <label className="text-xs font-bold">計画の開始日{needsPlanStart ? "" : "（任意）"}
          <input aria-label="追加する計画の開始日" type="date" min="1900-01-01" max="2100-12-31"
            value={draft.planStartDate || ""} disabled={disabled} className={input}
            onChange={e=>{setDraft({...draft,planStartDate:e.target.value});setDirty(true);}}/>
        </label>}
        {type === "benefit" && (
          <label className="text-xs font-bold">追加する受給者証の有効期限
            <input type="date" value={draft.validUntil} min={draft.documentDate || "1900-01-01"} max="2100-12-31"
              disabled={disabled} className={input} onChange={e => {
                setDraft({...draft, validUntil: e.target.value});
                setDirty(true);
              }} />
          </label>
        )}
        <label className="flex min-h-10 items-center gap-2 text-xs font-bold">
          <input
            type="checkbox"
            aria-label="追加書類の実物の保管を確認"
            disabled={disabled}
            checked={draft.confirmed}
            onChange={(e) => {
              setDraft((previous) => ({
                ...previous,
                confirmed: e.target.checked,
              }));
              setDirty(true);
            }}
          />
          実物の保管を確認
        </label>
      </div>
      {type === "benefit" && <CertificateMonitoringFields selected={draft.monitoringMonths} suggestedMonths={suggestedMonths}
        disabled={disabled} onChange={monitoringMonths => {
          setDraft({...draft, monitoringMonths});
          setDirty(true);
        }} />}
      {type === "benefit" && <BenefitEntitlementFields value={draft.entitlements} disabled={disabled} onChange={entitlements=>{
        setDraft({...draft, entitlements});setDirty(true);
      }}/>}
      {error && (
        <p role="alert" className="mt-2 text-sm text-rose-800">
          {error}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={disabled || !dirty}
          onClick={() => void save()}
          className="min-h-10 rounded-lg bg-teal-700 px-3 text-sm font-bold text-white disabled:opacity-40"
        >
          追加書類を保存
        </button>
        {dirty && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setDraft(newDocumentEntry(type, "extra:" + crypto.randomUUID()));
              setDirty(false);
              setError("");
            }}
            className="min-h-10 rounded-lg border px-3 text-xs"
          >
            入力を戻す
          </button>
        )}
      </div>
    </details>
  );
}
