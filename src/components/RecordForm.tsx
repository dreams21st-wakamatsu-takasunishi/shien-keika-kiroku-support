import { ManualLinks } from './ManualLinks';
import { ChildIndividualSupportBadge } from './ChildIndividualSupportBadge';
import { measureOperation } from '../services/performanceMetrics';
import {isInputDraftKey,type RecordEntrySignal} from '../utils/recordEntry';
import type {PrepareUserSwitch} from '../utils/userSwitch';
import {getLocalDateString} from '../utils/weekdays';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Award,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Circle,
  Cloud,
  Eye,
  GripVertical,
  Info,
  ListChecks,
  LoaderCircle,
  Monitor,
  MessageSquareText,
  NotebookPen,
  Palette,
  RefreshCw,
  Save,
  Search,
  SkipForward,
  Sparkles,
  Trash2,
  Utensils,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AttendanceType,
  ChildProfile,
  DailyChildPlan,
  ExpressionType,
  HandoverItem,
  RecordDraftSummary,
  RecorderProfile,
  SectionAnswer,
  SectionFieldAnswer,
  SnackType,
  SupportRecord,
  Template,
  TemplateField,
} from '../types';
import { deleteRecordDraft, finishRecordDraftSave, loadRecordDraft, saveRecordDraft, takeOverRecordDraftChildrenIntoExisting } from '../services/dataService';
import { diagnosticAction, recordDiagnostic } from '../services/diagnostics';
import { createDraftWriteQueue, removeSavedDraftChildren, type RecordSaveOutcome } from '../services/recordSaveWorkflow';
import { QuickMemoPad } from './QuickMemoPad';
import { ChildInfoDialog } from './ChildInfoDialog';
import {
  FATIGUE_SCALE_OPTIONS,
  formatHandCount,
  normalizeFatigueValue,
  parseHandCount,
} from '../utils/templateNormalizer';
import { calculateSchoolGrade } from '../utils/schoolGrade';
import { getWizardQuestions, renderQuestionText } from '../utils/wizardQuestions';
import { findFieldStepId } from '../utils/recordStepNavigation';
import {
  getIncompleteHomeworkSubjects,
  getIncompletePcActivities,
  getIncompleteStudyExtras,
  getMockExamAttempts,
  type MockExamAttempt,
} from '../utils/recordIncompleteDetails';
import { formatRegularDays, getRegularDaysForDate, getWeekdayFromDate } from '../utils/weekdays';
import {
  formatHomeworkDetails,
  HOMEWORK_ACADEMIC_SUBJECTS,
  HOMEWORK_MATERIALS,
  HOMEWORK_OTHER_MODES,
  HOMEWORK_SUBJECTS,
  normalizeHomeworkDetails,
} from '../utils/homeworkField';
import { getCurrentDraftCycleKey } from '../utils/draftExpiry';
import { reconcileRecordDraft, recoverMissingRecordDraft, sameDraftContent, savePreferredRecordDraft, sharedDraftFailure, withoutDraftSyncMetadata, type SharedDraftBase } from '../utils/recordDraftSync';
import { createRecordDraftKey, getDeviceId } from '../utils/deviceId';
import {
  isStructuredWeekdayTemplate,
  POSTURE_BACK_OPTIONS,
  POSTURE_CATEGORIES,
  POSTURE_LEG_OPTIONS,
  STANDARD_WEEKDAY_TEMPLATE,
  STUDY_FOCUS_SCALE_OPTIONS,
} from '../data/weekdayTemplate';
import {changeSchoolHomework,HOMEWORK_OUTCOMES} from '../utils/schoolHomework';
import { generateStructuredWeekdaySummary } from '../utils/weekdayRecordSummary';
import { isIntegratedHolidayTemplate, isStructuredHolidayTemplate, STANDARD_HOLIDAY_TEMPLATE } from '../data/holidayTemplate';
import { UNIFIED_TEMPLATE, UNIFIED_TEMPLATE_ID } from '../data/unifiedTemplate';
import { generateStructuredHolidaySummary } from '../utils/holidayRecordSummary';
import { generateUnifiedRecordSummary } from '../utils/unifiedRecordSummary';
import { generateRecordSummary } from '../utils/textGenerator';
import {LessonHistoryImport} from './LessonHistoryImport';
import {LessonPracticeEditor} from './LessonPracticeEditor';
import {MANUAL_LESSON_KEY,readManualLessonExercises} from '../learning/manualLessonPractice';
import {evidenceScopeIssue,formatPcActivities,IMPORT_KEY,lessonEventText,readLessonEvidence} from '../learning/recordImport';
import {applyAutomaticLessonHistory,type LessonImportTarget} from '../learning/automaticRecordImport';
import {useLessonAutoHistory} from '../services/useLessonAutoHistory';
import {LessonAutoStatus} from './LessonAutoStatus';

interface RecordFormProps {
  templates: Template[];
  childrenList: ChildProfile[];
  dailyChildPlans?: DailyChildPlan[];
  recorderProfiles: RecorderProfile[];
  initialRecord?: SupportRecord | null;
  organizationId?: string;
  userId?: string;
  userDisplayName?: string;
  allowLocalSensitiveStorage?: boolean;
  lessonImportEnabled?: boolean;
  draftKey?: string;
  activeRecorder?: RecorderProfile;
  entryRequest?:RecordEntrySignal|null;
  entryManagerOpen?:boolean;
  onManageOwnDrafts?:(date:string)=>Promise<void>;
  onRecoveredDraft?: (draftKey: string) => void;
  prepareUserSwitchRef?:React.MutableRefObject<PrepareUserSwitch|null>;
  initialStepId?: string;
  resolvedIssueId?: string;
  readOnly?: boolean;
  readOnlyOwnerName?: string;
  readOnlyInitialChildId?: string;
  readOnlyDrafts?: RecordDraftSummary[];
  onReadOnlyDraftChange?: (draftKey: string, ownerName?: string, childId?: string) => void;
  onBackToRecordStatus?: () => void;
  lockedChildren?: Record<string, string>;
  savedRecords?: SupportRecord[];
  savedRecordRevision?: number;
  loadSavedStatus?: (org:string,date:string,signal:AbortSignal)=>Promise<{id:string;childId:string}[]>;
  loadSavedRecord?: (org:string,id:string)=>Promise<SupportRecord>;
  onEditSavedRecord?: (record:SupportRecord)=>void;
  onSaveRecords: (
    records: SupportRecord[],
  ) => Promise<RecordSaveOutcome>;
  onSaveComplete?: (records: SupportRecord[], keepFormOpen: boolean) => void;
  onDraftChanged?: () => void;
  onCreateHandover?: (content: string, childId?: string) => Promise<void> | void;
  handoverItems?: HandoverItem[];
}

type StepKind =
  | 'template'
  | 'children'
  | 'date'
  | 'recorder'
  | 'attendance'
  | 'expression'
  | 'snack'
  | 'section-subtitle'
  | 'field'
  | 'abc-behavior'
  | 'abc-consequence'
  | 'abc-antecedent'
  | 'abc-summary'
  | 'abc-sequence'
  | 'modules'
  | 'review';

type RecordModuleType = 'study' | 'pc' | 'certification' | 'activity' | 'lunch' | 'snack' | 'special' | 'other';

interface RecordModuleDraft {
  id: string;
  type: RecordModuleType;
}

interface WizardStep {
  id: string;
  kind: StepKind;
  title: string;
  help?: string;
  sectionId?: string;
  fieldId?: string;
  displayNumber?: number;
  field?: TemplateField;
  moduleId?: string;
  moduleType?: RecordModuleType;
}

interface ChildDraft {
  recordId: string;
  templateId?: string;
  attendance: AttendanceType | '';
  attendanceNote: string;
  expressions: ExpressionType[];
  expressionNote: string;
  snack: SnackType | '';
  snackNote: string;
  sectionAnswers: Record<string, SectionAnswer>;
  recordModules: RecordModuleDraft[];
  skippedQuestionIds: string[];
}

interface WizardDraft {
  version: 12;
  draftCycleKey: string;
  selectedTemplateId: string;
  childTemplateIds: Record<string, string>;
  selectedChildIds: string[];
  activeChildId: string;
  date: string;
  recorderId: string;
  recorderName: string;
  currentStepIndex: number;
  childStepIds: Record<string, string>;
  childDrafts: Record<string, ChildDraft>;
  updatedAt?: string;
}

type AnswerStatus = 'answered' | 'skipped' | 'unanswered';

interface PreSaveCheck {
  id: string;
  childId: string;
  childName: string;
  level: 'error' | 'warning' | 'info';
  title: string;
  detail: string;
  stepId?: string;
  focusSubject?: string;
}

interface DraftPreviewEntry {
  id: string;
  label: string;
  value: string;
  status: AnswerStatus;
}

interface DraftPreviewGroup {
  label: string;
  entries: DraftPreviewEntry[];
}

interface DraftPreviewChild {
  id: string;
  name: string;
  groups: DraftPreviewGroup[];
  answered: number;
  skipped: number;
  total: number;
}

interface DraftPreviewNavigationChild {
  childId: string;
  childName: string;
  draftKey: string;
  ownerName?: string;
}

interface TakeoverNotice {
  kind: 'transferred-out' | 'received';
  childNames: string[];
  nextRecorderName?: string;
  allTransferred: boolean;
  syncing: boolean;
  syncFailed: boolean;
}

const MODULE_META_SECTION_ID = '__record_modules';

const RECORD_MODULE_LABELS: Record<RecordModuleType, string> = {
  study: '学習',
  pc: 'パソコン',
  certification: '検定',
  activity: '活動',
  lunch: 'お昼ごはん',
  snack: 'おやつ',
  special: '特記',
  other: 'その他',
};

const SINGLE_RECORD_MODULES = new Set<RecordModuleType>(['lunch', 'snack']);

function isUnifiedTemplate(template?: Template) {
  return template?.id === UNIFIED_TEMPLATE_ID;
}

function moduleSectionId(moduleId: string) {
  return `record-module-${moduleId}`;
}

function cloneModuleField(field: TemplateField, sourcePrefix: string): TemplateField {
  const rewriteCondition = (condition: { fieldId: string; equals: string | string[] }) => ({
    ...condition,
    fieldId: condition.fieldId.replace(`${sourcePrefix}_`, 'module_'),
  });
  const visibleWhen = field.visibleWhen
    ? (Array.isArray(field.visibleWhen) ? field.visibleWhen : [field.visibleWhen])
        .filter((condition) => !condition.fieldId.endsWith('_type'))
        .map(rewriteCondition)
    : undefined;
  const hiddenWhen = field.hiddenWhen
    ? (Array.isArray(field.hiddenWhen) ? field.hiddenWhen : [field.hiddenWhen]).map(rewriteCondition)
    : undefined;
  return {
    ...field,
    id: field.id.replace(`${sourcePrefix}_`, 'module_'),
    visibleWhen: visibleWhen?.length ? visibleWhen : undefined,
    hiddenWhen: hiddenWhen?.length ? hiddenWhen : undefined,
  };
}

function fieldsForRecordModule(type: RecordModuleType): TemplateField[] {
  const weekdayPeriod = STANDARD_WEEKDAY_TEMPLATE.sections.find((section) => section.id === 'period1')?.fields || [];
  if (type === 'study') {
    return weekdayPeriod
      .filter((field) => field.id.includes('_study_'))
      .map((field) => cloneModuleField(field, 'period1'));
  }
  if (type === 'pc') {
    return weekdayPeriod
      .filter((field) => field.id.includes('_pc_'))
      .map((field) => cloneModuleField(field, 'period1'));
  }
  if (type === 'certification') {
    return [{
      id: 'module_period3_type',
      label: '検定内容',
      questionTitle: '検定の取り組み内容はなんですか？',
      type: 'radio',
      options: ['漢検', 'パソコン', 'その他'],
      defaultValue: '',
      helpText: '取り組みを選ぶと、そのすぐ下に詳しい入力欄が表示されます。',
      required: true,
    }];
  }
  if (type === 'activity') {
    const source = STANDARD_HOLIDAY_TEMPLATE.sections.find((section) => section.id === 'morning')?.fields || [];
    return source
      .filter((field) => field.id.includes('_activity_'))
      .map((field) => cloneModuleField(field, 'morning'));
  }
  if (type === 'lunch') {
    return (STANDARD_HOLIDAY_TEMPLATE.sections.find((section) => section.id === 'lunch')?.fields || [])
      .map((field) => ({ ...field, id: 'module_lunch_details', visibleWhen: undefined }));
  }
  if (type === 'other') {
    return [{
      id: 'module_other_note',
      label: 'その他の記録',
      questionTitle: '記録内容を入力してください。',
      type: 'textarea',
      defaultValue: '',
      helpText: '既存の項目に当てはまらない内容を入力してください。',
      required: true,
    }];
  }
  return [];
}

function recordFieldTitle(field:TemplateField, fallback:string) {
  if (/_study_homework$/.test(field.id) && field.type==='homework_subjects') return '学校から宿題は出ていますか？';
  if (/_study_attitude$/.test(field.id) && field.type==='rating_scale') return '学習中の集中はどうでしたか？';
  return field.questionTitle || fallback;
}

function createRecordModule(type: RecordModuleType): RecordModuleDraft {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return { id: `${type}-${random}`, type };
}

function createModuleSection(module: RecordModuleDraft, existing?: SectionAnswer): SectionAnswer {
  const fields = fieldsForRecordModule(module.type);
  const answers = Object.fromEntries(fields.map((field) => [
    field.id,
    existing?.answers?.[field.id] || { value: field.defaultValue || '', note: '' },
  ]));
  return {
    sectionId: moduleSectionId(module.id),
    sectionTitle: RECORD_MODULE_LABELS[module.type],
    answers,
    detailText: existing?.detailText || '',
    abcAnalysis: module.type === 'special'
      ? existing?.abcAnalysis || { inputMode: 'abc', behavior: '', consequence: '', antecedent: '', summary: '', freeText: '' }
      : existing?.abcAnalysis,
  };
}

function readRecordModules(sectionAnswers?: Record<string, SectionAnswer>): RecordModuleDraft[] {
  const metadata = sectionAnswers?.[MODULE_META_SECTION_ID];
  if (!metadata) return [];
  return Object.entries(metadata.answers || {})
    .map(([id, answer]) => ({
      id,
      type: answer.value as RecordModuleType,
      order: Number.parseInt(answer.note || '0', 10) || 0,
    }))
    .filter((module) => module.type in RECORD_MODULE_LABELS)
    .sort((left, right) => left.order - right.order)
    .map(({ id, type }) => ({ id, type }));
}

function withRecordModuleMetadata(
  sectionAnswers: Record<string, SectionAnswer>,
  modules: RecordModuleDraft[],
) {
  return {
    ...sectionAnswers,
    [MODULE_META_SECTION_ID]: {
      sectionId: MODULE_META_SECTION_ID,
      sectionTitle: '記録項目',
      answers: Object.fromEntries(modules.map((module, index) => [module.id, { value: module.type, note: String(index) }])),
    },
  };
}

const SortableChildTab: React.FC<{
  childId: string;
  childName: string;
  index: number;
  unanswered: number;
  active: boolean;
  reordering: boolean;
  onSelect: () => void;
}> = ({ childId, childName, index, unanswered, active, reordering, onSelect }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
  } = useSortable({ id: childId, disabled: !reordering });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition: transition || 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
  };

  return (
    <div
      ref={setNodeRef}
      data-child-tab-id={childId}
      style={style}
      className={`relative flex shrink-0 overflow-hidden rounded-lg border will-change-transform ${
        isDragging
          ? 'z-10 border-amber-400 opacity-25 shadow-none'
          : isOver && reordering
            ? 'border-teal-500 shadow-[0_0_0_3px_rgba(20,184,166,0.18)]'
            : active
              ? 'border-teal-600 shadow-sm'
              : 'border-slate-300'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        className={`min-h-11 px-3 text-xs font-bold ${
          active ? 'bg-teal-600 text-white' : 'bg-white text-slate-700'
        }`}
      >
        {childName}
        <span className={`ml-2 rounded-full px-1.5 py-0.5 text-[10px] ${
          unanswered === 0
            ? 'bg-emerald-100 text-emerald-800'
            : active
              ? 'bg-white/20 text-white'
              : 'bg-amber-100 text-amber-800'
        }`}>
          {unanswered === 0 ? '完了' : `未${unanswered}`}
        </span>
      </button>
      {reordering && (
        <div className="flex items-stretch border-l border-slate-200 bg-amber-50">
          <button
            type="button"
            aria-label={`${childName}を長押しして並べ替え。現在${index + 1}番目`}
            title="長押ししてドラッグ"
            {...attributes}
            {...listeners}
            style={{ touchAction: 'pan-y' }}
            className="flex min-h-11 min-w-11 cursor-grab select-none items-center justify-center text-amber-900 transition-colors hover:bg-amber-100 active:cursor-grabbing active:bg-amber-200"
          >
            <GripVertical className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
};

const ChildTabDragPreview: React.FC<{
  childName: string;
  unanswered: number;
}> = ({ childName, unanswered }) => (
  <div className="pointer-events-none flex min-h-12 rotate-[0.8deg] scale-[1.04] items-center overflow-hidden rounded-xl border-2 border-amber-400 bg-white shadow-[0_18px_45px_rgba(15,23,42,0.28)]">
    <span className="px-4 text-sm font-black text-slate-900">{childName}</span>
    <span className={`mr-2 rounded-full px-2 py-1 text-[10px] font-black ${
      unanswered === 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
    }`}>
      {unanswered === 0 ? '完了' : `未${unanswered}`}
    </span>
    <span className="grid min-h-12 min-w-12 place-items-center border-l border-amber-200 bg-amber-50 text-amber-900">
      <GripVertical className="h-5 w-5" />
    </span>
  </div>
);

const PersistentNoteDetails: React.FC<{
  hasContent: boolean;
  summary: React.ReactNode;
  children: React.ReactNode;
}> = ({ hasContent, summary, children }) => {
  const [open, setOpen] = useState(hasContent);

  useEffect(() => {
    if (hasContent) setOpen(true);
  }, [hasContent]);

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="rounded-xl border border-slate-200 bg-slate-50 p-3"
    >
      <summary className="cursor-pointer text-sm font-bold text-slate-700">{summary}</summary>
      {children}
    </details>
  );
};

const DraftProgressOverview: React.FC<{
  loading: boolean;
  ownerName?: string;
  date: string;
  templateName?: string;
  recorderName?: string;
  updatedAt?: string;
  children: DraftPreviewChild[];
  initialChildId?: string;
  currentDraftKey: string;
  navigationChildren?: DraftPreviewNavigationChild[];
  onSelectNavigationChild?: (item: DraftPreviewNavigationChild) => void;
  onBack?: () => void;
}> = ({
  loading,
  ownerName,
  date,
  templateName,
  recorderName,
  updatedAt,
  children,
  initialChildId,
  currentDraftKey,
  navigationChildren = [],
  onSelectNavigationChild,
  onBack,
}) => {
  const [activeChildId, setActiveChildId] = useState('');
  const previewChildIds = children.map((child) => child.id).join('|');

  useEffect(() => {
    setActiveChildId((current) => {
      if (initialChildId && children.some((child) => child.id === initialChildId)) return initialChildId;
      if (children.some((child) => child.id === current)) return current;
      return children[0]?.id || '';
    });
    // The child-id signature prevents a live preview refresh from resetting a
    // user-selected tab when the available children have not changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialChildId, previewChildIds]);

  if (loading) {
    return (
      <div className="mx-auto flex min-h-72 max-w-5xl items-center justify-center rounded-2xl border border-sky-200 bg-white shadow-sm">
        <LoaderCircle className="h-7 w-7 animate-spin text-sky-600" />
        <span className="ml-3 text-sm font-black text-slate-700">入力状況を読み込んでいます…</span>
      </div>
    );
  }

  const activeChild = children.find((child) => child.id === activeChildId) || children[0];
  const completion = activeChild?.total
    ? Math.round(((activeChild.answered + activeChild.skipped) / activeChild.total) * 100)
    : 0;
  const availableChildren = navigationChildren.length > 0
    ? navigationChildren
    : children.map((child) => ({
        childId: child.id,
        childName: child.name,
        draftKey: currentDraftKey,
        ownerName: recorderName,
      }));

  return (
    <section className="mx-auto w-full max-w-5xl space-y-4" aria-label="入力中の記録プレビュー">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-black text-slate-800 shadow-sm hover:bg-slate-50"
        >
          <ChevronLeft className="h-4 w-4" />本日の運用状況へ戻る
        </button>
      )}
      <header className="overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 bg-gradient-to-r from-sky-700 to-teal-700 p-4 text-white sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/15"><Eye className="h-5 w-5" /></span>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-sky-100">閲覧専用・自動更新</p>
              <h2 className="truncate text-lg font-black">本日の入力状況</h2>
              <p className="mt-0.5 text-xs text-sky-100">{ownerName || recorderName || '別の指導員'}が入力中の内容を一覧表示しています。</p>
            </div>
          </div>
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-[10px] font-black"><Cloud className="h-3.5 w-3.5" />5秒ごとに最新化</span>
        </div>
        <div className="grid gap-px bg-slate-200 sm:grid-cols-3">
          <div className="bg-white px-4 py-3"><span className="block text-[10px] font-bold text-slate-400">支援日</span><strong className="text-sm text-slate-900">{date || '未設定'}</strong></div>
          <div className="bg-white px-4 py-3"><span className="block text-[10px] font-bold text-slate-400">フォーマット</span><strong className="text-sm text-slate-900">{templateName || '未設定'}</strong></div>
          <div className="bg-white px-4 py-3"><span className="block text-[10px] font-bold text-slate-400">最終更新</span><strong className="text-sm text-slate-900">{updatedAt ? new Date(updatedAt).toLocaleString('ja-JP') : '確認中'}</strong></div>
        </div>
      </header>

      {children.length === 0 || !activeChild ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm font-bold text-slate-500">閲覧できる児童の入力内容がありません。</div>
      ) : (
        <>
          <nav className="ui-scrollbar flex gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-sm" aria-label="同日の入力中児童">
            {availableChildren.map((item) => {
              const child = children.find((candidate) => candidate.id === item.childId);
              const selected = item.draftKey === currentDraftKey && item.childId === activeChild.id;
              const remaining = child ? Math.max(0, child.total - child.answered - child.skipped) : null;
              return (
                <button
                  key={`${item.draftKey}:${item.childId}`}
                  type="button"
                  onClick={() => {
                    if (item.draftKey === currentDraftKey && child) setActiveChildId(item.childId);
                    else onSelectNavigationChild?.(item);
                  }}
                  aria-pressed={selected}
                  className={`min-h-12 shrink-0 rounded-xl border px-3 text-left transition-colors ${selected ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-200 bg-white text-slate-800'}`}
                >
                  <strong className="block text-sm">{item.childName}</strong>
                  <span className={`block max-w-36 truncate text-[10px] font-bold ${selected ? 'text-teal-50' : remaining ? 'text-amber-700' : 'text-slate-500'}`}>
                    {remaining === null ? `${item.ownerName || '職員'}が入力中` : remaining ? `未回答 ${remaining}件` : '入力完了'}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div><p className="text-[10px] font-black text-teal-700">児童別プレビュー</p><h2 className="text-xl font-black text-slate-950">{activeChild.name}さんの様子</h2></div>
              <div className="text-right"><strong className="text-2xl font-black text-teal-700">{completion}%</strong><p className="text-[10px] font-bold text-slate-500">回答 {activeChild.answered}・スキップ {activeChild.skipped}・全 {activeChild.total}</p></div>
            </div>
            <div className="mb-5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal-500 transition-all" style={{ width: `${completion}%` }} /></div>

            <div className="space-y-4">
              {activeChild.groups.map((group) => (
                <section key={group.label} className="overflow-hidden rounded-2xl border border-slate-200">
                  <h3 className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-black text-slate-800">{group.label}</h3>
                  <div className="grid gap-px bg-slate-200 sm:grid-cols-2">
                    {group.entries.map((entry) => (
                      <article key={entry.id} className="min-w-0 bg-white p-3">
                        <div className="flex items-center gap-2">
                          <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${entry.status === 'answered' ? 'bg-emerald-100 text-emerald-700' : entry.status === 'skipped' ? 'bg-slate-200 text-slate-600' : 'bg-amber-100 text-amber-700'}`}>
                            {entry.status === 'answered' ? <Check className="h-3.5 w-3.5" /> : entry.status === 'skipped' ? <SkipForward className="h-3 w-3" /> : <Circle className="h-3 w-3" />}
                          </span>
                          <strong className="min-w-0 text-xs text-slate-600">{entry.label}</strong>
                        </div>
                        <p className={`mt-1.5 whitespace-pre-wrap break-words pl-7 text-sm font-bold leading-relaxed ${entry.status === 'answered' ? 'text-slate-950' : entry.status === 'skipped' ? 'text-slate-500' : 'text-amber-800'}`}>{entry.value}</p>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
};

const inputClass = 'box-border min-w-0 w-full max-w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none';
const choiceClass = 'min-h-12 rounded-xl border px-3 py-2.5 text-sm font-bold transition-colors text-center';

function SavedChildChoice({child,onOpen}: {key?:string;child:ChildProfile;onOpen:()=>void}) {
  return <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-950">
    <div><p className="text-sm font-bold">{child.name}</p><p className="text-xs">記録作成済み</p></div>
    <button type="button" aria-label={child.name+'の保存済み記録を見る'} onClick={onOpen} className="min-h-10 rounded-lg border border-emerald-300 bg-white px-2.5 text-xs font-bold">記録を見る</button>
  </div>;
}

function SchoolHomeworkInput({answer,onChange}: {answer:SectionFieldAnswer;onChange:(answer:SectionFieldAnswer)=>void}) {
  const availability=answer.nestedDetails?.schoolHomework;
  const outcome=answer.nestedDetails?.homeworkOutcome;
  const legacy=answer.nestedDetails?.previousHomeworkValue || (!availability && answer.value);
  const option=(value:string,selected:boolean,action:()=>void)=><button key={value} type="button" aria-pressed={selected} onClick={action} className={`${choiceClass} ${selected?'bg-teal-600 border-teal-600 text-white':'bg-white border-slate-300 text-slate-700'}`}>{value}</button>;
  return <div className="space-y-2">
    {availability==='ある' ? <div className="school-homework-followup space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1"><p className="font-bold">取り組みはどうでしたか？</p><button type="button" className="min-h-10 px-2 text-xs font-bold text-teal-800 underline" onClick={()=>onChange(changeSchoolHomework(answer,'ない'))}>「ない」に変更</button></div>
      <div className="grid grid-cols-2 gap-2">{HOMEWORK_OUTCOMES.map(value=>option(value,outcome===value,()=>onChange(changeSchoolHomework(answer,'ある',value))))}</div>
    </div> : <div className="grid grid-cols-2 gap-2">{(['ある','ない'] as const).map(value=>option(value,availability===value,()=>onChange(changeSchoolHomework(answer,value))))}</div>}
    {(availability==='ない'||(availability==='ある'&&outcome))&&<label className="block text-sm font-bold">備考（任意）<textarea className={inputClass} value={answer.note||''} onChange={event=>onChange({...answer,note:event.target.value})}/></label>}
    {legacy&&<p className="whitespace-pre-wrap rounded-lg bg-slate-100 p-2 text-xs text-slate-700">変更前の記録：{legacy}</p>}
  </div>;
}

function HomeworkSubjectInput({
  answer,
  onChange,
  focusSubject,
  focusRequestId,
}: {
  answer: SectionFieldAnswer;
  onChange: (answer: SectionFieldAnswer) => void;
  focusSubject?: string;
  focusRequestId?: number;
}) {
  const details = normalizeHomeworkDetails(answer.homeworkDetails, answer.value);
  const [expandedSubject, setExpandedSubject] = useState<string | null>(null);
  useEffect(() => {
    if (focusSubject && details.subjects.includes(focusSubject)) setExpandedSubject(focusSubject);
  }, [focusSubject, focusRequestId]);
  const commit = (nextDetails: typeof details) => {
    onChange({
      ...answer,
      value: formatHomeworkDetails(nextDetails),
      homeworkDetails: nextDetails,
    });
  };

  const toggleSubject = (subject: string) => {
    const selected = details.subjects.includes(subject);
    if (selected) {
      setExpandedSubject((current) => current === subject ? null : subject);
      return;
    }
    const notes = { ...details.notes };
    const subjects = subject !== 'その他' && details.subjects.includes('その他')
      ? details.subjects.filter((value) => value !== 'その他')
      : details.subjects;
    if (subject !== 'その他') {
      delete notes['その他区分'];
      delete notes['その他備考'];
    }
    commit({ ...details, subjects: [...subjects, subject], notes });
    setExpandedSubject(subject);
  };

  const removeSubject = (subject: string) => {
    const materials = { ...details.materials };
    const notes = { ...details.notes };
    delete materials[subject];
    delete notes[subject];
    commit({
      subjects: details.subjects.filter((value) => value !== subject),
      materials,
      notes,
    });
    setExpandedSubject(null);
  };

  const toggleMaterial = (subject: string, material: string) => {
    const current = details.materials[subject] || [];
    const selected = current.includes(material);
    commit({
      ...details,
      materials: {
        ...details.materials,
        [subject]: selected
          ? current.filter((value) => value !== material)
          : [...current, material],
      },
    });
  };

  const updateNote = (subject: string, value: string) => {
    commit({
      ...details,
      notes: {
        ...details.notes,
        [subject]: value,
      },
    });
  };

  const updateOtherMode = (mode: string) => {
    commit({
      subjects: ['その他'],
      materials: {},
      notes: {
        その他区分: mode,
        その他備考: details.notes['その他備考'] || '',
      },
    });
  };

  return (
    <div className="space-y-3">
      {HOMEWORK_SUBJECTS.map((subject) => {
        const selected = details.subjects.includes(subject);
        const expanded = selected && expandedSubject === subject;
        const academic = HOMEWORK_ACADEMIC_SUBJECTS.includes(
          subject as (typeof HOMEWORK_ACADEMIC_SUBJECTS)[number]
        );
        const selectedMaterials = details.materials[subject] || [];
        const note = details.notes[subject]?.trim() || '';
        const summary = academic
          ? selectedMaterials.join('・')
          : subject === 'その他'
            ? [details.notes['その他区分'], details.notes['その他備考']].filter(Boolean).join('・')
            : note;

        return (
          <div
            key={subject}
            className={`overflow-hidden rounded-2xl border-2 ${
              selected ? 'border-teal-500 bg-teal-50/60' : 'border-slate-200 bg-white'
            }`}
          >
            <button
              type="button"
              aria-pressed={selected}
              aria-expanded={expanded}
              onClick={() => toggleSubject(subject)}
              className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left"
            >
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 ${
                selected ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 bg-white text-transparent'
              }`}>
                <Check className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-black text-slate-900">{subject}</span>
                <span className={`mt-0.5 block text-sm ${selected ? 'font-bold text-teal-800' : 'text-slate-500'}`}>
                  {selected
                    ? summary || (academic ? '教材を選択してください' : subject === 'その他' ? '取り組みなし／宿題なしを選択' : '内容を入力してください')
                    : 'タップして選択'}
                </span>
              </span>
              {selected && (
                <ChevronRight className={`h-5 w-5 shrink-0 text-teal-700 transition-transform ${expanded ? 'rotate-90' : ''}`} />
              )}
            </button>

            {expanded && (
              <div className="space-y-3 border-t border-teal-200 bg-white p-4">
                {academic ? (
                  <>
                    <p className="text-sm font-bold leading-relaxed text-slate-700">
                      {subject}の教材を選択してください（複数選択可）
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {HOMEWORK_MATERIALS.map((material) => {
                        const materialSelected = selectedMaterials.includes(material);
                        return (
                          <button
                            key={material}
                            type="button"
                            aria-pressed={materialSelected}
                            onClick={() => toggleMaterial(subject, material)}
                            className={`${choiceClass} text-left text-base ${
                              materialSelected
                                ? 'border-indigo-600 bg-indigo-600 text-white'
                                : 'border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            {materialSelected && <Check className="mr-1 inline h-5 w-5" />}
                            {material}
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : subject === 'その他' ? (
                  <div className="space-y-3">
                    <div>
                      <p className="mb-2 text-sm font-bold text-slate-700">該当する内容を選択してください</p>
                      <div className="grid grid-cols-2 gap-2">
                        {HOMEWORK_OTHER_MODES.map((mode) => {
                          const modeSelected = details.notes['その他区分'] === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => updateOtherMode(mode)}
                              className={`${choiceClass} ${modeSelected ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
                            >
                              {modeSelected && <Check className="mr-1 inline h-4 w-4" />}{mode}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <label className="block text-base font-bold text-slate-800">
                      備考（任意）
                      <textarea
                        rows={3}
                        value={details.notes['その他備考'] || ''}
                        onChange={(event) => updateNote('その他備考', event.target.value)}
                        placeholder="理由や当日の状況を入力"
                        className={`${inputClass} mt-2`}
                      />
                    </label>
                  </div>
                ) : (
                  <label className="block text-base font-bold text-slate-800">
                    {subject}の内容
                    <textarea
                      rows={3}
                      value={details.notes[subject] || ''}
                      onChange={(event) => updateNote(subject, event.target.value)}
                      placeholder="例：漢字練習、読書、調べ学習"
                      className={`${inputClass} mt-2`}
                    />
                  </label>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setExpandedSubject(null)}
                    className="min-h-12 rounded-xl bg-teal-600 px-4 text-sm font-black text-white"
                  >
                    入力を完了して閉じる
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSubject(subject)}
                    className="min-h-12 rounded-xl border border-rose-300 bg-white px-4 text-sm font-bold text-rose-700"
                  >
                    {subject}の選択を解除
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const KANKEN_GRADES = ['10級', '9級', '8級', '7級', '6級', '5級', '4級', '3級', '準2級', '2級', '準1級', '1級'];
const EDISON_OPTIONS = ['練習帳', '確認テスト'];

function detailArray(details: Record<string, string | string[]> | undefined, key: string) {
  const value = details?.[key];
  return Array.isArray(value) ? value : [];
}

interface WritingPracticeAttempt {
  round: string;
  characterCount: string;
}

function withMockExamAttempts(
  details: Record<string, string | string[]>,
  attempts: MockExamAttempt[],
) {
  const next: Record<string, string | string[]> = {
    ...details,
    mockCharacterCounts: attempts.map((attempt) => attempt.characterCount),
    mockPastRounds: attempts.map((attempt) => attempt.pastRound),
  };
  delete next.mockCharacterCount;
  delete next.mockPastRound;
  return next;
}

function getWritingPracticeAttempts(details: Record<string, string | string[]>): WritingPracticeAttempt[] {
  const rounds = detailArray(details, 'writingPracticeRounds');
  const counts = detailArray(details, 'writingPracticeCharacterCounts');
  const count = Math.max(rounds.length, counts.length, 1);
  return Array.from({ length: count }, (_, index) => ({
    round: String(rounds[index] || ''),
    characterCount: String(counts[index] || ''),
  }));
}

function withWritingPracticeAttempts(
  details: Record<string, string | string[]>,
  attempts: WritingPracticeAttempt[],
) {
  return {
    ...details,
    writingPracticeRounds: attempts.map((attempt) => attempt.round),
    writingPracticeCharacterCounts: attempts.map((attempt) => attempt.characterCount),
  };
}

function clampHandCount(value: string) {
  if (!value) return '';
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) return '';
  return String(Math.min(5, Math.max(0, parsed)));
}

function MealDetailsInput({
  answer,
  options,
  onChange,
}: {
  answer: SectionFieldAnswer;
  options: string[];
  onChange: (answer: SectionFieldAnswer) => void;
}) {
  const details = answer.nestedDetails || {};
  const minutes = String(details.minutes || '');
  const portion = String(details.portion || '');
  const didNotEat = portion === '食べていない';
  const commit = (
    nextMinutes: string,
    nextPortion: string,
    nextNote = answer.note || '',
  ) => {
    const parts = [
      nextMinutes ? `食事時間：${nextMinutes}分` : '',
      nextPortion ? `食事量：${nextPortion}` : '',
    ].filter(Boolean);
    onChange({
      ...answer,
      value: parts.join('／'),
      note: nextNote,
      nestedDetails: { ...details, minutes: nextMinutes, portion: nextPortion },
    });
  };

  return (
    <div className="space-y-4">
      {didNotEat ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-600">
          「食べていない」のため、食事時間の入力は不要です。
        </p>
      ) : (
        <label className="block rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm font-black text-slate-700">
          食事にかかった時間
          <div className="mt-2 flex items-center gap-3">
            <input
              aria-label="昼食にかかった時間"
              type="number"
              min="0"
              max="180"
              inputMode="numeric"
              value={minutes}
              onChange={(event) => commit(event.target.value, portion)}
              className={inputClass}
            />
            <span className="shrink-0 font-bold">分</span>
          </div>
        </label>
      )}
      <div>
        <p className="mb-2 text-sm font-black text-slate-700">食べた量</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {options.map((option) => {
            const selected = portion === option;
            return (
              <button
                key={option}
                type="button"
                onClick={() => commit(option === '食べていない' ? '' : minutes, option)}
                className={`${choiceClass} ${selected ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
              >
                {selected && <Check className="mr-1 inline h-4 w-4" />}
                {option}
              </button>
            );
          })}
        </div>
      </div>
      <label className="block text-sm font-bold text-slate-700">
        昼食の備考（任意）
        <textarea
          rows={3}
          value={answer.note || ''}
          onChange={(event) => commit(didNotEat ? '' : minutes, portion, event.target.value)}
          placeholder="食事中の様子、食べにくかった物、必要だった声掛けなどを入力してください。"
          className={`${inputClass} mt-2`}
        />
      </label>
    </div>
  );
}

function StudyExtrasInput({
  answer,
  onChange,
  focusSelection,
  focusRequestId,
}: {
  answer: SectionFieldAnswer;
  onChange: (answer: SectionFieldAnswer) => void;
  focusSelection?: string;
  focusRequestId?: number;
}) {
  const details = answer.nestedDetails || {};
  const selections = detailArray(details, 'selections');
  const [expanded, setExpanded] = useState<string | null>(null);
  const focusedSelectionRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!focusSelection || !selections.includes(focusSelection)) return;
    setExpanded(focusSelection);
    let secondFrame = 0;
    let thirdFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        thirdFrame = window.requestAnimationFrame(() => focusedSelectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      });
    });
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
      window.cancelAnimationFrame(thirdFrame);
    };
  }, [focusSelection, focusRequestId]);

  const commit = (nextDetails: Record<string, string | string[]>) => {
    const nextSelections = detailArray(nextDetails, 'selections');
    const parts = nextSelections.map((selection) => {
      if (selection === '漢検') {
        const grade = String(nextDetails.kankenGrade || '').trim();
        const activities = detailArray(nextDetails, 'kankenActivities');
        const other = activities.includes('その他') ? String(nextDetails.kankenOtherNote || '').trim() : '';
        const detailParts = [grade, ...activities.filter((item) => item !== 'その他'), other && `その他：${other}`].filter(Boolean);
        return detailParts.length ? `漢検（${detailParts.join('・')}）` : '漢検';
      }
      if (selection === 'エジソン') {
        const activities = detailArray(nextDetails, 'edisonActivities');
        return activities.length ? `エジソン（${activities.join('・')}）` : 'エジソン';
      }
      if (selection === 'その他') {
        const note = String(nextDetails.otherNote || '').trim();
        return note ? `その他（${note}）` : 'その他';
      }
      return selection;
    });
    onChange({ ...answer, value: parts.join('、'), nestedDetails: nextDetails });
  };

  const toggleSelection = (selection: string) => {
    const selected = selections.includes(selection);
    if (selected) {
      setExpanded((current) => current === selection ? null : selection);
      return;
    }
    const nextSelections = selection === '取り組みなし'
      ? ['取り組みなし']
      : [...selections.filter((item) => item !== '取り組みなし'), selection];
    commit({ ...details, selections: nextSelections });
    setExpanded(selection === '取り組みなし' ? null : selection);
  };

  const removeSelection = (selection: string) => {
    const next: Record<string, string | string[]> = { ...details, selections: selections.filter((item) => item !== selection) };
    if (selection === '漢検') {
      delete next.kankenGrade;
      delete next.kankenActivities;
      delete next.kankenOtherNote;
    }
    if (selection === 'エジソン') delete next.edisonActivities;
    if (selection === 'その他') delete next.otherNote;
    commit(next);
    setExpanded(null);
  };

  return (
    <div className="space-y-3">
      {['漢検', 'エジソン', '取り組みなし', 'その他'].map((selection) => {
        const selected = selections.includes(selection);
        const isExpanded = selected && expanded === selection;
        const summary = selection === '漢検'
          ? [String(details.kankenGrade || ''), ...detailArray(details, 'kankenActivities')].filter(Boolean).join('・')
          : selection === 'エジソン'
            ? detailArray(details, 'edisonActivities').join('・')
            : selection === 'その他'
              ? String(details.otherNote || '')
              : '';
        return (
          <div key={selection} ref={focusSelection === selection ? focusedSelectionRef : undefined} className={`overflow-hidden rounded-2xl border-2 ${selected ? 'border-teal-500 bg-teal-50' : 'border-slate-200 bg-white'}`}>
            <button type="button" aria-pressed={selected} aria-expanded={isExpanded} onClick={() => toggleSelection(selection)} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left">
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 ${selected ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 text-transparent'}`}><Check className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><strong className="block text-base text-slate-900">{selection}</strong>{selected && selection !== '取り組みなし' && <span className="block truncate text-xs font-bold text-teal-800">{summary || '詳細を入力してください'}</span>}</span>
              {selected && selection !== '取り組みなし' && <ChevronRight className={`h-5 w-5 text-teal-700 ${isExpanded ? 'rotate-90' : ''}`} />}
            </button>
            {isExpanded && (
              <div className="space-y-3 border-t border-teal-200 bg-white p-4">
                {selection === '漢検' && (
                  <div className="space-y-3">
                    <label className="block text-sm font-bold text-slate-700">取り組んだ級
                      <select value={String(details.kankenGrade || '')} onChange={(event) => commit({ ...details, kankenGrade: event.target.value })} className={`${inputClass} mt-2`}>
                        <option value="">級を選択してください</option>
                        {KANKEN_GRADES.map((grade) => <option key={grade} value={grade}>{grade}</option>)}
                      </select>
                    </label>
                    <div>
                      <p className="mb-2 text-sm font-bold text-slate-700">取り組んだ内容（複数選択可）</p>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {['ドリル/ワーク', '過去問題', 'その他'].map((option) => {
                          const current = detailArray(details, 'kankenActivities');
                          const optionSelected = current.includes(option);
                          return <button key={option} type="button" onClick={() => commit({ ...details, kankenActivities: optionSelected ? current.filter((item) => item !== option) : [...current, option] })} className={`${choiceClass} ${optionSelected ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{optionSelected && <Check className="mr-1 inline h-4 w-4" />}{option}</button>;
                        })}
                      </div>
                    </div>
                    {detailArray(details, 'kankenActivities').includes('その他') && <textarea rows={2} value={String(details.kankenOtherNote || '')} onChange={(event) => commit({ ...details, kankenOtherNote: event.target.value })} placeholder="漢検のその他の内容" className={inputClass} />}
                  </div>
                )}
                {selection === 'エジソン' && (
                  <div><p className="mb-2 text-sm font-bold text-slate-700">取り組んだ内容（複数選択可）</p><div className="grid grid-cols-2 gap-2">{EDISON_OPTIONS.map((option) => {
                    const selectedOption = detailArray(details, 'edisonActivities').includes(option);
                    return <button key={option} type="button" onClick={() => { const current = detailArray(details, 'edisonActivities'); commit({ ...details, edisonActivities: selectedOption ? current.filter((item) => item !== option) : [...current, option] }); }} className={`${choiceClass} ${selectedOption ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{selectedOption && <Check className="mr-1 inline h-4 w-4" />}{option}</button>;
                  })}</div></div>
                )}
                {selection === 'その他' && <textarea rows={3} value={String(details.otherNote || '')} onChange={(event) => commit({ ...details, otherNote: event.target.value })} placeholder="取り組み内容を簡潔に入力" className={inputClass} />}
                <div className="grid gap-2 sm:grid-cols-2">
                  <button type="button" onClick={() => setExpanded(null)} className="min-h-12 rounded-xl bg-teal-600 px-4 text-sm font-black text-white">入力を完了して閉じる</button>
                  <button type="button" onClick={() => removeSelection(selection)} className="min-h-12 rounded-xl border border-rose-300 px-4 text-sm font-bold text-rose-700">選択を解除</button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function PcActivitiesInput({
  answer,
  onChange,
  focusSelection,
  focusRequestId,
  importControl,
}: {
  answer: SectionFieldAnswer;
  onChange: (answer: SectionFieldAnswer) => void;
  focusSelection?: string;
  focusRequestId?: number;
  importControl?: React.ReactNode;
}) {
  const details = answer.nestedDetails || {};
  const selections = detailArray(details, 'selections');
  const [expanded, setExpanded] = useState<string | null>(null);
  let importedEvents:ReturnType<typeof readLessonEvidence> = [];
  try { importedEvents = readLessonEvidence(details); } catch { /* Displayed below and checked before saving. */ }
  let manualCount = 0;
  try { manualCount = readManualLessonExercises(details).length; } catch { /* The editor displays malformed manual input. */ }
  const focusedSelectionRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!focusSelection || !selections.includes(focusSelection)) return;
    setExpanded(focusSelection);
    let secondFrame = 0;
    let thirdFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        thirdFrame = window.requestAnimationFrame(() => focusedSelectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      });
    });
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
      window.cancelAnimationFrame(thirdFrame);
    };
  }, [focusSelection, focusRequestId]);

  const commit = (nextDetails: Record<string, string | string[]>) => {
    const preserved = { ...nextDetails };
    if (!selections.length && answer.value.trim() && typeof details.pcManualValue !== 'string') preserved.pcManualValue = answer.value;
    onChange({ ...answer, value: formatPcActivities(preserved), nestedDetails: preserved });
  };

  const toggleSelection = (selection: string) => {
    if (selections.includes(selection)) {
      setExpanded((current) => current === selection ? null : selection);
      return;
    }
    commit({ ...details, selections: [...selections, selection] });
    setExpanded(selection);
  };

  const removeSelection = (selection: string) => {
    const next: Record<string, string | string[]> = { ...details, selections: selections.filter((item) => item !== selection) };
    if (selection === 'Dレッスン') { delete next.dLessonActivities; delete next[IMPORT_KEY]; delete next[MANUAL_LESSON_KEY]; delete next.dLessonSummaryMode; }
    if (selection === '文章入力模擬試験') {
      delete next.mockCharacterCount;
      delete next.mockPastRound;
      delete next.mockCharacterCounts;
      delete next.mockPastRounds;
    }
    if (selection === 'その他') delete next.otherNote;
    commit(next);
    setExpanded(null);
  };

  return (
    <div className="space-y-3">
      {typeof details.pcManualValue === 'string' && <label className="block text-sm font-bold text-slate-700">既存の手入力<textarea aria-label="既存のパソコン手入力" rows={2} value={details.pcManualValue} onChange={event=>commit({...details,pcManualValue:event.target.value})} className={inputClass}/></label>}
      {['Dレッスン', '文章入力模擬試験', 'その他'].map((selection) => {
        const selected = selections.includes(selection);
        const isExpanded = selected && expanded === selection;
        const summary = selection === 'Dレッスン'
          ? [...detailArray(details, 'dLessonActivities'), ...(importedEvents.length ? [`取り込み実績 ${importedEvents.length}件`] : []), ...(manualCount ? [`手入力 ${manualCount}件`] : [])].join('・')
          : selection === '文章入力模擬試験'
            ? getMockExamAttempts(details).map((attempt, index) => {
                const values = [
                  attempt.characterCount && `${attempt.characterCount}文字`,
                  attempt.pastRound && `第${attempt.pastRound}回過去問`,
                ].filter(Boolean).join('・');
                return values ? `${index + 1}回目：${values}` : '';
              }).filter(Boolean).join('／')
            : String(details.otherNote || '');
        return (
          <div key={selection} ref={focusSelection === selection ? focusedSelectionRef : undefined} className={`overflow-hidden rounded-2xl border-2 ${selected ? 'border-teal-500 bg-teal-50' : 'border-slate-200 bg-white'}`}>
            <button type="button" aria-pressed={selected} aria-expanded={isExpanded} onClick={() => toggleSelection(selection)} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left">
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 ${selected ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 text-transparent'}`}><Check className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><strong className="block text-base text-slate-900">{selection}</strong>{selected && <span className="block truncate text-xs font-bold text-teal-800">{summary || '詳細を入力してください'}</span>}</span>
              {selected && <ChevronRight className={`h-5 w-5 text-teal-700 ${isExpanded ? 'rotate-90' : ''}`} />}
            </button>
            {isExpanded && (
              <div className="space-y-3 border-t border-teal-200 bg-white p-4">
                {selection === 'Dレッスン' && (
                  <LessonPracticeEditor details={details} events={importedEvents} onChange={commit} importControl={importControl}/>
                )}
                {selection === '文章入力模擬試験' && (
                  <div className="space-y-3">
                    {getMockExamAttempts(details).map((attempt, index, attempts) => (
                      <div key={index} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="mb-2 flex items-center justify-between gap-3">
                          <p className="text-sm font-black text-slate-800">{index + 1}回目</p>
                          {attempts.length > 1 && (
                            <button
                              type="button"
                              onClick={() => commit(withMockExamAttempts(details, attempts.filter((_, attemptIndex) => attemptIndex !== index)))}
                              className="min-h-9 rounded-lg border border-rose-200 bg-white px-3 text-xs font-bold text-rose-700"
                            >
                              この回を削除
                            </button>
                          )}
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="text-sm font-bold text-slate-700">入力文字数<div className="mt-2 flex items-center gap-2"><input type="number" min="0" inputMode="numeric" value={attempt.characterCount} onChange={(event) => commit(withMockExamAttempts(details, attempts.map((item, attemptIndex) => attemptIndex === index ? { ...item, characterCount: event.target.value } : item)))} className={inputClass} /><span>文字</span></div></label>
                          <label className="text-sm font-bold text-slate-700">過去問<div className="mt-2 flex items-center gap-2"><span>第</span><input type="number" min="1" inputMode="numeric" value={attempt.pastRound} onChange={(event) => commit(withMockExamAttempts(details, attempts.map((item, attemptIndex) => attemptIndex === index ? { ...item, pastRound: event.target.value } : item)))} className={inputClass} /><span>回</span></div></label>
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => commit(withMockExamAttempts(details, [...getMockExamAttempts(details), { characterCount: '', pastRound: '' }]))}
                      className="min-h-12 w-full rounded-xl border-2 border-dashed border-teal-400 bg-teal-50 px-4 text-sm font-black text-teal-800"
                    >
                      ＋ 取り組みを追加
                    </button>
                  </div>
                )}
                {selection === 'その他' && <textarea rows={3} value={String(details.otherNote || '')} onChange={(event) => commit({ ...details, otherNote: event.target.value })} placeholder="取り組み内容を簡潔に入力" className={inputClass} />}
                <div className="grid gap-2 sm:grid-cols-2">
                  <button type="button" onClick={() => setExpanded(null)} className="min-h-12 rounded-xl bg-teal-600 px-4 text-sm font-black text-white">入力を完了して閉じる</button>
                  <button type="button" onClick={() => removeSelection(selection)} className="min-h-12 rounded-xl border border-rose-300 px-4 text-sm font-bold text-rose-700">選択を解除</button>
                </div>
              </div>
            )}
          </div>
        );
      })}
      {(() => {try {const events=readLessonEvidence(details);return (events.length>0||manualCount>0)&&<div className="space-y-3 rounded-xl border border-teal-200 bg-white p-3 text-sm text-slate-700">
        <p className="font-bold">Dレッスンの記録への書き出し</p>
        <p className="text-xs">課題名・完了状況・正確率・文字数をまとめます。「要点にまとめる」で現在の記録へ反映できます。元実績は下の詳細から確認できます。</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={()=>commit({...details,dLessonSummaryMode:'concise'})} className="min-h-11 rounded-lg bg-teal-700 px-3 font-bold text-white">要点にまとめる</button>
          {events.length>0&&<button type="button" onClick={()=>commit({...details,dLessonSummaryMode:'detailed'})} className="min-h-11 rounded-lg border border-slate-300 px-3 font-bold">実績をすべて記載</button>}
        </div>
        <p className="break-words whitespace-pre-wrap" aria-label="パソコン取り組み内容の書き出し">{answer.value}</p>
        {events.length>0&&<details><summary className="cursor-pointer py-2 font-bold text-teal-800">取り込んだ実績の詳細（{events.length}件）</summary><ul className="mt-2 max-h-72 space-y-2 overflow-y-auto">{events.map(event=><li key={`${event.studentId}:${event.id}`} className="break-words">{event.importMode==='automatic'?'自動反映：':'確認して追加：'}{event.date} / {lessonEventText(event)}</li>)}</ul></details>}
      </div>;} catch {return <p role="alert" className="text-sm text-rose-800">取り込み済み実績の形式を確認できません。</p>;}})()}
    </div>
  );
}

function PostureObservationInput({
  answer,
  onChange,
}: {
  answer: SectionFieldAnswer;
  onChange: (answer: SectionFieldAnswer) => void;
}) {
  const storedDetails = answer.nestedDetails || {};
  const legacySelections = answer.value.split('、').map((value) => value.trim()).filter(Boolean);
  const details = Object.keys(storedDetails).length > 0
    ? storedDetails
    : {
        backSelections: legacySelections.filter((value) => POSTURE_BACK_OPTIONS.includes(value)),
        legSelections: legacySelections
          .map((value) => value === '貧乏ゆすりあり' ? '貧乏ゆすりをしている' : value)
          .filter((value) => POSTURE_LEG_OPTIONS.includes(value)),
        otherNote: legacySelections.filter((value) =>
          !POSTURE_BACK_OPTIONS.includes(value)
          && !POSTURE_LEG_OPTIONS.includes(value)
          && value !== '貧乏ゆすりあり'
          && value !== 'その他'
        ).join('・'),
      };
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const backSelections = detailArray(details, 'backSelections');
  const legSelections = detailArray(details, 'legSelections');

  const commit = (nextDetails: Record<string, string | string[]>) => {
    const back = detailArray(nextDetails, 'backSelections');
    const legs = detailArray(nextDetails, 'legSelections');
    const backNote = String(nextDetails.backNote || '').trim();
    const legNote = String(nextDetails.legNote || '').trim();
    const otherNote = String(nextDetails.otherNote || '').trim();
    const parts = [
      back.length || backNote
        ? `背すじ（${[...back, backNote].filter(Boolean).join('・')}）`
        : '',
      legs.length || legNote
        ? `足（${[...legs, legNote].filter(Boolean).join('・')}）`
        : '',
      otherNote ? `その他（${otherNote}）` : '',
    ].filter(Boolean);
    onChange({ ...answer, value: parts.join('、'), nestedDetails: nextDetails });
  };

  const toggleOption = (key: 'backSelections' | 'legSelections', option: string) => {
    const values = detailArray(details, key);
    commit({
      ...details,
      [key]: values.includes(option)
        ? values.filter((value) => value !== option)
        : [...values, option],
    });
  };

  const categorySummary = (category: string) => {
    if (category === '背すじ') {
      return [...backSelections, String(details.backNote || '').trim()].filter(Boolean).join('・');
    }
    if (category === '足') {
      return [...legSelections, String(details.legNote || '').trim()].filter(Boolean).join('・');
    }
    return String(details.otherNote || '').trim();
  };

  return (
    <div className="min-w-0 space-y-2">
      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1.5">
        {POSTURE_CATEGORIES.map((category) => {
          const selected = expandedCategory === category;
          const summary = categorySummary(category);
          return (
            <button
              key={category}
              type="button"
              aria-expanded={selected}
              onClick={() => setExpandedCategory(selected ? null : category)}
              className={`min-h-11 min-w-0 rounded-lg px-2 text-xs font-black transition-colors ${selected ? 'bg-teal-600 text-white shadow-sm' : summary ? 'bg-white text-teal-800 ring-1 ring-teal-300' : 'bg-white text-slate-600'}`}
            >
              <span className="flex items-center justify-center gap-1 truncate">{summary && <Check className="h-3.5 w-3.5 shrink-0" />}{category}</span>
            </button>
          );
        })}
      </div>
      {expandedCategory && (
        <section className="ui-panel-enter min-w-0 space-y-3 rounded-xl border border-teal-200 bg-white p-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <strong className="text-sm text-slate-900">{expandedCategory}を入力</strong>
            <button type="button" onClick={() => setExpandedCategory(null)} className="min-h-9 rounded-lg bg-slate-100 px-3 text-xs font-black text-slate-600">閉じる</button>
          </div>
          {expandedCategory === '背すじ' && (
            <div className="grid gap-2 sm:grid-cols-3">
              {POSTURE_BACK_OPTIONS.map((option) => {
                const selected = backSelections.includes(option);
                return <button key={option} type="button" onClick={() => toggleOption('backSelections', option)} className={`${choiceClass} text-left ${selected ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{selected && <Check className="mr-1 inline h-4 w-4" />}{option}</button>;
              })}
            </div>
          )}
          {expandedCategory === '足' && (
            <div className="grid gap-2 sm:grid-cols-2">
              {POSTURE_LEG_OPTIONS.map((option) => {
                const selected = legSelections.includes(option);
                return <button key={option} type="button" onClick={() => toggleOption('legSelections', option)} className={`${choiceClass} text-left ${selected ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{selected && <Check className="mr-1 inline h-4 w-4" />}{option}</button>;
              })}
            </div>
          )}
          <label className="block text-xs font-bold text-slate-700">
            {expandedCategory === 'その他' ? 'その他の様子' : `${expandedCategory}の備考（任意）`}
            <textarea
              rows={2}
              value={String(details[expandedCategory === '背すじ' ? 'backNote' : expandedCategory === '足' ? 'legNote' : 'otherNote'] || '')}
              onChange={(event) => commit({
                ...details,
                [expandedCategory === '背すじ' ? 'backNote' : expandedCategory === '足' ? 'legNote' : 'otherNote']: event.target.value,
              })}
              placeholder={expandedCategory === 'その他' ? '顔の位置や姿勢の変化などを入力' : '変化した時刻や具体的な様子を入力'}
              className={`${inputClass} mt-1`}
            />
          </label>
        </section>
      )}
    </div>
  );
}

function ThirdPeriodInput({
  answer,
  onChange,
}: {
  answer: SectionFieldAnswer;
  onChange: (answer: SectionFieldAnswer) => void;
}) {
  const details = answer.nestedDetails || {};
  const legacyMode = ['漢検', 'パソコン', 'その他'].find((mode) => answer.value.startsWith(mode)) || '';
  const mode = String(details.mode || legacyMode);

  const commit = (nextDetails: Record<string, string | string[]>) => {
    const nextMode = String(nextDetails.mode || '');
    let value = nextMode;
    if (nextMode === '漢検') {
      const grade = String(nextDetails.kankenGrade || '').trim();
      const activities = detailArray(nextDetails, 'kankenActivities');
      const other = activities.includes('その他') ? String(nextDetails.kankenOtherNote || '').trim() : '';
      const detailParts = [grade, ...activities.filter((item) => item !== 'その他'), other && `その他：${other}`].filter(Boolean);
      value = detailParts.length ? `漢検（${detailParts.join('・')}）` : '漢検';
    } else if (nextMode === 'パソコン') {
      const activities = detailArray(nextDetails, 'pcActivities');
      const other = activities.includes('その他') ? String(nextDetails.pcOtherNote || '').trim() : '';
      const writingAttempts = activities.includes('文章入力練習')
        ? getWritingPracticeAttempts(nextDetails).filter((attempt) => attempt.round || attempt.characterCount)
        : [];
      const detailParts = [
        ...activities.filter((item) => !['文章入力練習', 'その他'].includes(item)),
        activities.includes('文章入力練習')
          ? `文章入力練習${writingAttempts.length ? `（${writingAttempts.map((attempt) => `第${attempt.round || '—'}回・${attempt.characterCount || '—'}文字`).join('、')}）` : ''}`
          : '',
        other && `その他：${other}`,
      ].filter(Boolean);
      value = detailParts.length ? `パソコン（${detailParts.join('・')}）` : 'パソコン';
    } else if (nextMode === 'その他') {
      const other = String(nextDetails.otherNote || '').trim();
      value = other ? `その他（${other}）` : 'その他';
    }
    onChange({ ...answer, value, nestedDetails: nextDetails });
  };

  const selectMode = (nextMode: string) => {
    commit({
      mode: nextMode,
      ...(nextMode === '漢検' ? {
        kankenGrade: details.kankenGrade || '',
        kankenActivities: detailArray(details, 'kankenActivities'),
        kankenOtherNote: details.kankenOtherNote || '',
      } : {}),
      ...(nextMode === 'パソコン' ? {
        pcActivities: detailArray(details, 'pcActivities'),
        pcOtherNote: details.pcOtherNote || '',
        writingPracticeRounds: detailArray(details, 'writingPracticeRounds'),
        writingPracticeCharacterCounts: detailArray(details, 'writingPracticeCharacterCounts'),
      } : {}),
      ...(nextMode === 'その他' ? { otherNote: details.otherNote || '' } : {}),
    });
  };

  const toggleActivity = (key: 'kankenActivities' | 'pcActivities', option: string) => {
    const current = detailArray(details, key);
    commit({
      ...details,
      mode,
      [key]: current.includes(option)
        ? current.filter((item) => item !== option)
        : [...current, option],
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {['漢検', 'パソコン', 'その他'].map((option) => (
          <button key={option} type="button" onClick={() => selectMode(option)} className={`${choiceClass} ${mode === option ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
            {mode === option && <Check className="mr-1 inline h-4 w-4" />}{option}
          </button>
        ))}
      </div>
      {mode === '漢検' && (
        <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/50 p-3">
          <label className="block text-sm font-bold text-slate-700">級数
            <select value={String(details.kankenGrade || '')} onChange={(event) => commit({ ...details, mode, kankenGrade: event.target.value })} className={`${inputClass} mt-1`}>
              <option value="">級を選択してください</option>
              {KANKEN_GRADES.map((grade) => <option key={grade} value={grade}>{grade}</option>)}
            </select>
          </label>
          <div className="grid gap-2 sm:grid-cols-3">
            {['ドリル/ワーク', '過去問題', 'その他'].map((option) => {
              const selected = detailArray(details, 'kankenActivities').includes(option);
              return <button key={option} type="button" onClick={() => toggleActivity('kankenActivities', option)} className={`${choiceClass} ${selected ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{selected && <Check className="mr-1 inline h-4 w-4" />}{option}</button>;
            })}
          </div>
          {detailArray(details, 'kankenActivities').includes('その他') && <textarea rows={2} value={String(details.kankenOtherNote || '')} onChange={(event) => commit({ ...details, mode, kankenOtherNote: event.target.value })} placeholder="漢検のその他の内容" className={inputClass} />}
        </div>
      )}
      {mode === 'パソコン' && (
        <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/50 p-3">
          <div className="grid gap-2 sm:grid-cols-3">
            {['タッチタイピング', '文章入力練習', 'その他'].map((option) => {
              const selected = detailArray(details, 'pcActivities').includes(option);
              return <button key={option} type="button" onClick={() => toggleActivity('pcActivities', option)} className={`${choiceClass} ${selected ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{selected && <Check className="mr-1 inline h-4 w-4" />}{option}</button>;
            })}
          </div>
          {detailArray(details, 'pcActivities').includes('文章入力練習') && (
            <div className="space-y-2 rounded-xl border border-indigo-200 bg-white p-3">
              <div>
                <strong className="text-sm text-slate-900">文章入力練習の結果</strong>
                <p className="mt-0.5 text-[11px] text-slate-500">取り組んだ回ごとに「回」と「文字数」を登録できます。</p>
              </div>
              {getWritingPracticeAttempts(details).map((attempt, index, attempts) => (
                <div key={index} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 rounded-xl bg-indigo-50 p-2">
                  <label className="text-[11px] font-black text-slate-600">回
                    <div className="mt-1 flex items-center gap-1"><span className="shrink-0 text-xs">第</span><input type="number" min="1" inputMode="numeric" value={attempt.round} onChange={(event) => { const next = [...attempts]; next[index] = { ...attempt, round: event.target.value }; commit(withWritingPracticeAttempts({ ...details, mode }, next)); }} className="min-h-11 min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm" /><span className="shrink-0 text-xs">回</span></div>
                  </label>
                  <label className="text-[11px] font-black text-slate-600">文字数
                    <div className="mt-1 flex items-center gap-1"><input type="number" min="0" inputMode="numeric" value={attempt.characterCount} onChange={(event) => { const next = [...attempts]; next[index] = { ...attempt, characterCount: event.target.value }; commit(withWritingPracticeAttempts({ ...details, mode }, next)); }} className="min-h-11 min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm" /><span className="shrink-0 text-xs">文字</span></div>
                  </label>
                  <button type="button" disabled={attempts.length === 1} onClick={() => commit(withWritingPracticeAttempts({ ...details, mode }, attempts.filter((_, attemptIndex) => attemptIndex !== index)))} className="grid h-11 w-11 place-items-center rounded-lg border border-rose-200 text-rose-600 disabled:opacity-30" aria-label={`${index + 1}件目を削除`}><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
              <button type="button" onClick={() => commit(withWritingPracticeAttempts({ ...details, mode }, [...getWritingPracticeAttempts(details), { round: '', characterCount: '' }]))} className="min-h-11 w-full rounded-xl border border-dashed border-indigo-300 bg-indigo-50 text-xs font-black text-indigo-800">＋ 取り組み回を追加</button>
            </div>
          )}
          {detailArray(details, 'pcActivities').includes('その他') && <textarea rows={2} value={String(details.pcOtherNote || '')} onChange={(event) => commit({ ...details, mode, pcOtherNote: event.target.value })} placeholder="パソコンのその他の内容" className={inputClass} />}
        </div>
      )}
      {mode === 'その他' && <textarea rows={3} value={String(details.otherNote || '')} onChange={(event) => commit({ ...details, mode, otherNote: event.target.value })} placeholder="3コマ目の取り組み内容を入力" className={inputClass} />}
    </div>
  );
}

function newRecordId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return `rec-${crypto.randomUUID()}`;
  return `rec-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function createSectionAnswers(template?: Template, existing?: Record<string, SectionAnswer>) {
  if (!template) return existing || {};
  const next: Record<string, SectionAnswer> = {};
  template.sections.forEach((section) => {
    const previous = existing?.[section.id];
    const answers: SectionAnswer['answers'] = {};
    section.fields.forEach((field) => {
      const value = previous?.answers?.[field.id]?.value || field.defaultValue || '';
      answers[field.id] = previous?.answers?.[field.id] || {
        value,
        note: '',
      };
      if (field.type === 'fatigue_scale') {
        answers[field.id] = {
          ...answers[field.id],
          value: normalizeFatigueValue(value),
        };
      }
    });
    next[section.id] = {
      sectionId: section.id,
      sectionTitle: section.title,
      subTitleValue: previous?.subTitleValue || (section.hasSubTitleField ? '' : undefined),
      answers,
      detailText: previous?.detailText || '',
      abcAnalysis: previous?.abcAnalysis
        ? {
            inputMode: previous.abcAnalysis.inputMode || 'abc',
            behavior: previous.abcAnalysis.behavior || '',
            consequence: previous.abcAnalysis.consequence || '',
            antecedent: previous.abcAnalysis.antecedent || '',
            summary: previous.abcAnalysis.summary || '',
            freeText: previous.abcAnalysis.freeText || '',
          }
        : {
            inputMode: 'abc',
            behavior: '',
            consequence: '',
            antecedent: '',
            summary: previous?.detailText || '',
            freeText: '',
          },
    };
  });
  return next;
}

function createChildDraft(template?: Template, record?: SupportRecord): ChildDraft {
  const recordModules = isUnifiedTemplate(template) ? readRecordModules(record?.sectionAnswers) : [];
  const sectionAnswers = createSectionAnswers(template, record?.sectionAnswers);
  recordModules.forEach((module) => {
    const sectionId = moduleSectionId(module.id);
    sectionAnswers[sectionId] = createModuleSection(module, record?.sectionAnswers?.[sectionId]);
  });
  return {
    recordId: record?.id || newRecordId(),
    templateId: template?.id || record?.templateId,
    attendance: record?.attendance || '',
    attendanceNote: record?.attendanceNote || '',
    expressions: record?.expressions || [],
    expressionNote: record?.expressionNote || '',
    snack: record?.snack || '',
    snackNote: record?.snackNote || '',
    sectionAnswers,
    recordModules,
    skippedQuestionIds: record?.skippedQuestionIds || [],
  };
}

function migrateLegacyHolidayBlock(section: SectionAnswer | undefined, prefix: 'morning' | 'afternoon') {
  if (!section) return section;
  const answers = section.answers || {};
  const legacyMode = answers[`${prefix}_type`]?.value;
  if (legacyMode !== '学習' && legacyMode !== 'パソコン') return section;

  const periodPrefix = `${prefix}_period1`;
  const migratedAnswers = {
    ...answers,
    [`${prefix}_type`]: {
      ...answers[`${prefix}_type`],
      value: '学習/パソコン',
    },
    [`${periodPrefix}_type`]: {
      value: legacyMode,
      note: '',
    },
  };
  const suffixes = legacyMode === '学習'
    ? ['study_homework', 'study_attitude', 'study_extras', 'study_posture']
    : ['pc_content', 'pc_finger', 'pc_posture', 'pc_transition'];
  suffixes.forEach((suffix) => {
    const legacyAnswer = answers[`${prefix}_${suffix}`];
    if (legacyAnswer) migratedAnswers[`${periodPrefix}_${suffix}`] = legacyAnswer;
  });
  return { ...section, answers: migratedAnswers };
}

function migrateLegacyHolidayDraft(draft: WizardDraft) {
  if (draft.selectedTemplateId !== 'template-holiday') return draft;
  return {
    ...draft,
    childDrafts: Object.fromEntries(
      Object.entries(draft.childDrafts).map(([childId, childDraft]) => [
        childId,
        {
          ...childDraft,
          sectionAnswers: {
            ...childDraft.sectionAnswers,
            morning: migrateLegacyHolidayBlock(childDraft.sectionAnswers.morning, 'morning'),
            afternoon: migrateLegacyHolidayBlock(childDraft.sectionAnswers.afternoon, 'afternoon'),
          },
        },
      ]),
    ),
  };
}

function normalizeWizardDraft(value: unknown): WizardDraft | null {
  if (!value || typeof value !== 'object') return null;
  const draft = withoutDraftSyncMetadata(value as Partial<WizardDraft> & { version?: number });
  if (![2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].includes(draft.version || 0) || !Array.isArray(draft.selectedChildIds) || !draft.childDrafts) return null;
  const previousStepIndex = draft.currentStepIndex || 0;
  const currentStepIndex = (draft.version || 0) < 4
    ? previousStepIndex === 1 ? 2 : previousStepIndex === 2 ? 1 : previousStepIndex
    : previousStepIndex;
  const normalized = {
    ...draft,
    version: 12,
    draftCycleKey: getCurrentDraftCycleKey(),
    recorderId: draft.recorderId || '',
    childTemplateIds: draft.childTemplateIds || Object.fromEntries(
      (draft.selectedChildIds || []).map((childId) => [childId, draft.selectedTemplateId || ''])
    ),
    currentStepIndex,
    childStepIds: draft.childStepIds || {},
    childDrafts: Object.fromEntries(Object.entries(draft.childDrafts).map(([childId, childDraft]) => [
      childId,
      {
        ...childDraft,
        recordModules: childDraft.recordModules || readRecordModules(childDraft.sectionAnswers),
      },
    ])),
  } as WizardDraft;
  return (draft.version || 0) < 9 ? migrateLegacyHolidayDraft(normalized) : normalized;
}

function describeDraftSaveError(error: unknown, allowLocalSensitiveStorage = true) {
  const message = error instanceof Error ? error.message : String((error as { message?: unknown })?.message || error || '原因不明のエラー');
  if (/failed to fetch|network|load failed|通信|offline/i.test(message)) {
    return allowLocalSensitiveStorage
      ? '通信状態を確認できず、共有データベースへ保存できませんでした。入力内容はこの端末内に残っています。'
      : '通信状態を確認できず、共有データベースへ保存できませんでした。個人端末用の現場モードでは端末内に保存しないため、通信が復旧するまでこの画面を閉じずに再試行してください。';
  }
  if (/jwt|session|unauthorized|not authenticated/i.test(message)) {
    return 'ログイン状態を確認できず、共有保存できませんでした。画面を再読み込みせず、まず再試行してください。';
  }
  return allowLocalSensitiveStorage
    ? `共有データベースへの保存に失敗しました。入力内容はこの端末内に残っています。詳細: ${message.slice(0, 240)}`
    : `共有データベースへの保存に失敗しました。個人端末用の現場モードでは端末内に保存しません。詳細: ${message.slice(0, 240)}`;
}

function PreviousRecordReference({ childId, date, records }: { childId: string; date: string; records: SupportRecord[] }) {
  const previous = useMemo(() => records
    .filter(record => record.childId === childId && record.date < date)
    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt))[0], [childId, date, records]);
  return <details className="rounded-xl border border-slate-200 bg-white p-3" aria-label="前回の支援記録">
    <summary className="cursor-pointer text-sm font-bold">前回の記録を参照{previous ? `（${previous.date}）` : ''}</summary>
    <p className="mt-2 text-xs text-slate-600">参照専用です。表示した内容は今回の記録に転記されません。</p>
    {previous ? <pre className="mt-2 max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 font-sans text-sm">{generateRecordSummary(previous)}</pre>
      : <p className="mt-2 text-sm text-slate-600">読み込み済みの期間に前回記録がありません。過去分は記録一覧で確認してください。</p>}
  </details>;
}

export const RecordForm: React.FC<RecordFormProps> = ({
  templates,
  childrenList,
  dailyChildPlans = [],
  recorderProfiles,
  initialRecord,
  organizationId,
  userId,
  userDisplayName,
  allowLocalSensitiveStorage = true,
  lessonImportEnabled = false,
  draftKey: requestedDraftKey,
  activeRecorder,
  entryRequest,
  entryManagerOpen=false,
  onManageOwnDrafts,
  onRecoveredDraft,
  prepareUserSwitchRef,
  initialStepId,
  resolvedIssueId,
  readOnly = false,
  readOnlyOwnerName,
  readOnlyInitialChildId,
  readOnlyDrafts = [],
  onReadOnlyDraftChange,
  onBackToRecordStatus,
  lockedChildren = {},
  savedRecords = [],
  savedRecordRevision,
  loadSavedStatus,
  loadSavedRecord,
  onEditSavedRecord,
  onSaveRecords,
  onSaveComplete,
  onDraftChanged,
  onCreateHandover,
  handoverItems = [],
}) => {
  const storedTemplate = templates.find((template) => template.id === initialRecord?.templateId) || templates[0];
  const initialTemplate = initialRecord?.templateId === UNIFIED_TEMPLATE_ID
    ? UNIFIED_TEMPLATE
    : initialRecord?.templateSectionsSnapshot?.length
    ? {
        id: initialRecord.templateId,
        name: initialRecord.templateName,
        type: initialRecord.templateType,
        sections: initialRecord.templateSectionsSnapshot,
        wizardQuestions: storedTemplate?.wizardQuestions,
      } satisfies Template
    : initialRecord
      ? storedTemplate
      : UNIFIED_TEMPLATE;
  const fallbackDraftKey = useRef(
    requestedDraftKey
      || (initialRecord ? `record-edit-${initialRecord.id}` : createRecordDraftKey())
  ).current;
  const draftKey = requestedDraftKey || fallbackDraftKey;
  const storageKey = `support-record-draft-v2:${organizationId || 'local'}:${userId || 'local'}:${draftKey}`;
  const sharedDraftBase = useRef<SharedDraftBase<WizardDraft> | null>(null);
  const writeLocalDraft = (payload: WizardDraft, remoteConfirmed = false, key = storageKey) => {
    try {
      if (allowLocalSensitiveStorage) localStorage.setItem(key, JSON.stringify({ ...payload, __cloudSync: sharedDraftBase.current }));
      else if (remoteConfirmed) localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  };

  const createBaseDraft = (): WizardDraft => {
    const initialRecorder = activeRecorder || (initialRecord
      ? recorderProfiles.find(
          (profile) =>
            profile.id === initialRecord.recorderId ||
            profile.displayName === initialRecord.recorderName
        )
      : recorderProfiles.length === 1
        ? recorderProfiles[0]
        : undefined);
    const initialChildId = initialRecord?.childId || '';
    const initialDate = initialRecord?.date || entryRequest?.date || getLocalDateString();
    const initialChildTemplate = initialRecord ? initialTemplate : UNIFIED_TEMPLATE;
    const base: WizardDraft = {
      version: 12,
      draftCycleKey: getCurrentDraftCycleKey(),
      selectedTemplateId: initialTemplate?.id || UNIFIED_TEMPLATE_ID,
      childTemplateIds: initialRecord
        ? { [initialRecord.childId]: initialChildTemplate?.id || '' }
        : {},
      selectedChildIds: initialRecord ? [initialRecord.childId] : [],
      activeChildId: initialRecord?.childId || '',
      date: initialDate,
      recorderId: activeRecorder?.id || initialRecord?.recorderId || (!userDisplayName ? initialRecorder?.id : '') || '',
      recorderName: activeRecorder?.displayName || initialRecord?.recorderName || userDisplayName || initialRecorder?.displayName || '',
      currentStepIndex: 0,
      childStepIds: {},
      childDrafts: initialRecord
        ? { [initialRecord.childId]: createChildDraft(initialChildTemplate, initialRecord) }
        : {},
    };
    return base;
  };

  const createInitialDraft = (): WizardDraft => {
    const base = createBaseDraft();
    if (readOnly && organizationId) return base;
    try {
      const local = localStorage.getItem(storageKey);
      if (local) {
        const parsed = JSON.parse(local) as unknown;
        const restored = normalizeWizardDraft(parsed);
        if (restored) {
          const marker = (parsed as { __cloudSync?: SharedDraftBase<unknown> }).__cloudSync;
          const baseline = marker && Number.isInteger(marker.revision) && marker.revision > 0 ? normalizeWizardDraft(marker.payload) : null;
          if (baseline && marker) sharedDraftBase.current = { revision: marker.revision, payload: baseline };
          return restored;
        }
        localStorage.removeItem(storageKey);
      }
    } catch {
      // Invalid or unavailable local storage does not block record entry.
    }
    return base;
  };

  const [wizard, setWizard] = useState<WizardDraft>(createInitialDraft);
  const currentWizard = useRef(wizard); currentWizard.current = wizard;
  const [savedStatus,setSavedStatus]=useState<{date:string;rows:{id:string;childId:string}[]}|null>(null);
  const [savedStatusError,setSavedStatusError]=useState('');
  const [savedStatusRefresh,setSavedStatusRefresh]=useState(0);
  const [savedReview,setSavedReview]=useState<{record?:SupportRecord;error?:string}|null>(null);
  const [lateSavedRecords,setLateSavedRecords]=useState<SupportRecord[]>([]);
  const savedReviewDialog=useRef<HTMLDialogElement>(null);
  const savedReviewRequest=useRef(0);
  const statusReady=!organizationId||!loadSavedStatus||savedStatus?.date===wizard.date;
  const savedByChild=new Map<string,string>();
  const fallbackSaved=useMemo(()=>savedRecords.filter(record=>record.date===wizard.date),[savedRecords,wizard.date]);
  const savedDaySignature=fallbackSaved.map(record=>record.id).sort().join('|');
  const daySaved=savedStatus?.date===wizard.date ? savedStatus.rows : fallbackSaved;
  for (const record of [...daySaved,...lateSavedRecords.filter(record=>record.date===wizard.date)]) savedByChild.set(record.childId,record.id);
  useEffect(()=>{
    if(!organizationId||!loadSavedStatus||readOnly||initialRecord||!/^\d{4}-\d{2}-\d{2}$/.test(wizard.date))return;
    const abort=new AbortController();
    setSavedStatusError('');
    void loadSavedStatus(organizationId,wizard.date,abort.signal).then(rows=>{
      if(!abort.signal.aborted)setSavedStatus({date:wizard.date,rows});
    }).catch(()=>{
      if(!abort.signal.aborted)setSavedStatusError('作成済みの記録を確認できません。通信を確認して更新してください。');
    });
    return ()=>abort.abort();
  },[organizationId,loadSavedStatus,wizard.date,wizard.currentStepIndex===1,readOnly,initialRecord,savedRecordRevision,savedStatusRefresh,savedDaySignature]);
  useEffect(()=>{
    if(!savedReview)return;
    const dialog=savedReviewDialog.current;
    if(dialog&&!dialog.open)dialog.showModal();
  },[savedReview]);
  const closeSavedReview=()=>{savedReviewRequest.current++;setSavedReview(null);};
  const openSavedReview=async (id:string)=>{
    const request=++savedReviewRequest.current;
    setSavedReview({});
    try {
      const latest=organizationId&&loadSavedRecord ? await loadSavedRecord(organizationId,id)
        : [...savedRecords,...lateSavedRecords].find(record=>record.id===id);
      if (!latest) throw Error('保存済みの記録を表示できませんでした。');
      if(request===savedReviewRequest.current)setSavedReview({record:latest});
    }catch {
      if(request===savedReviewRequest.current)setSavedReview({error:'保存済みの記録を開けませんでした。作成状況を更新してからもう一度お試しください。'});
    }
  };
  const editSavedReview=async ()=>{
    if(!savedReview?.record||!onEditSavedRecord||savedReview.record.approvalStatus==='確認済み')return;
    const request=++savedReviewRequest.current;
    const record=savedReview.record;
    try{
      const prepare=prepareUserSwitchRef?.current;
      if(wizard.selectedChildIds.length && (!prepare || syncConflict.current)){
        if(saveInProgress.current||!allowLocalSensitiveStorage||!writeLocalDraft({...currentWizard.current,updatedAt:new Date().toISOString()}))
          throw Error('現在の入力を保持できません。先に同期状態を確認してください。');
      }else{
        const release=await prepare?.();
        release?.();
      }
      if(request!==savedReviewRequest.current)return;
      closeSavedReview();
      onEditSavedRecord(record);
    }catch(error){if(request===savedReviewRequest.current)setSavedReview({record,error:error instanceof Error?error.message:'入力を保持できませんでした。'});}
  };
  const syncConflict = useRef(false);
  const conflictResolutionInProgress = useRef(false);
  const [conflictResolutionBusy, setConflictResolutionBusy] = useState(false);
  const requestDraftSync = useRef<(() => Promise<void>) | null>(null);
  const [draftSyncing, setDraftSyncing] = useState(false);
  const [draftSyncError, setDraftSyncError] = useState<string | null>(null);
  const [draftSyncNotice, setDraftSyncNotice] = useState<string | null>(null);
  const [sharedDraftMissing, setSharedDraftMissing] = useState(false);
  const recoveryAttempt = useRef<{ sourceKey: string; targetKey: string } | null>(null);
  const recoveryMount = useRef(false);
  useEffect(() => {
    recoveryMount.current = true;
    return () => { recoveryMount.current = false; };
  }, []);
  const [draftReady, setDraftReady] = useState(!organizationId || !userId);
  const [draftStatus, setDraftStatus] = useState<'restored' | 'saving' | 'saved' | 'deleted' | 'conflict' | 'locked' | 'taken-over' | 'error' | null>(null);
  const [draftSaveError, setDraftSaveError] = useState<string | null>(null);
  const [draftRetryToken, setDraftRetryToken] = useState(0);
  const [stepError, setStepError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [savingChildId, setSavingChildId] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [pendingCompletion, setPendingCompletion] = useState<{ records: SupportRecord[]; childIds: string[] } | null>(null);
  const saveInProgress = useRef(false);
  const draftWrites = useRef(createDraftWriteQueue()).current;
  const [showChildPicker, setShowChildPicker] = useState(false);
  const [infoChild, setInfoChild] = useState<ChildProfile | null>(null);
  const [handoverReferenceOpen, setHandoverReferenceOpen] = useState(false);
  const [copiedHandoverId, setCopiedHandoverId] = useState<string | null>(null);
  const [childSearch, setChildSearch] = useState('');
  const [addingChildren,setAddingChildren]=useState(false);
  const [childTakeover, setChildTakeover] = useState<{ childId: string; childName: string; sourceDraftKey: string; ownerName: string; date: string } | null>(null);
  const [childTakeoverBusy, setChildTakeoverBusy] = useState(false);
  const [childTakeoverError, setChildTakeoverError] = useState<string | null>(null);
  const childTakeoverInProgress = useRef(false);
  const childTakeoverDialog = useRef<HTMLDivElement | null>(null);
  const [preparingEntry,setPreparingEntry]=useState(false);
  const [preparingUserSwitch,setPreparingUserSwitch]=useState(false);
  const entryApplied=useRef('');
  const entryReturnStep=useRef(2);
  const [checksAcknowledged, setChecksAcknowledged] = useState(false);
  const [expandedGroupStepId, setExpandedGroupStepId] = useState<string | null>(null);
  const jumpTargetRef = useRef<{ childId: string; stepId: string } | null>(null);
  const [jumpRequestId, setJumpRequestId] = useState(0);
  const [detailJump, setDetailJump] = useState<{ childId: string; sectionId: string; fieldId: string; subject: string } | null>(null);
  const [pendingModuleStepId, setPendingModuleStepId] = useState<string | null>(null);
  const [pendingModuleType, setPendingModuleType] = useState<RecordModuleType | null>(null);
  const [reorderingChildTabs, setReorderingChildTabs] = useState(false);
  const [draggingChildId, setDraggingChildId] = useState<string | null>(null);
  const childTabSensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [takeoverNotice, setTakeoverNotice] = useState<TakeoverNotice | null>(null);
  const draftWriteBlocked = draftStatus === 'locked' || draftStatus === 'taken-over' || Boolean(takeoverNotice);
  const editingDisabled = readOnly || draftWriteBlocked || Boolean(pendingCompletion)||entryManagerOpen||preparingEntry||preparingUserSwitch||conflictResolutionBusy||childTakeoverBusy;
  const [questionIndexMode, setQuestionIndexMode] = useState<'unanswered' | 'all'>('unanswered');
  const draftCleared = useRef(false);
  const skipNextDraftSave = useRef(false);
  const deviceId = useRef(getDeviceId()).current;
  const remoteRevision = useRef<number | null>(sharedDraftBase.current?.revision ?? null);
  const initialStepApplied = useRef(false);
  const formElement = useRef<HTMLFormElement | null>(null);
  const focusedEditor = useRef<{
    element: HTMLInputElement | HTMLTextAreaElement;
    selectionStart: number | null;
    selectionEnd: number | null;
    inputAt: number;
  } | null>(null);

  const rememberFocusedEditor = (target: EventTarget | null, inputEvent = false) => {
    if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLTextAreaElement)) return;
    const inputType = target instanceof HTMLInputElement ? target.type : 'textarea';
    if (!['text', 'search', 'tel', 'email', 'url', 'number', 'textarea'].includes(inputType)) return;
    let selectionStart: number | null = null;
    let selectionEnd: number | null = null;
    try {
      selectionStart = target.selectionStart;
      selectionEnd = target.selectionEnd;
    } catch {
      // Number inputs do not expose a text selection in every browser.
    }
    focusedEditor.current = {
      element: target,
      selectionStart,
      selectionEnd,
      inputAt: inputEvent ? performance.now() : 0,
    };
  };

  useLayoutEffect(() => {
    const snapshot = focusedEditor.current;
    if (!snapshot || snapshot.inputAt === 0 || performance.now() - snapshot.inputAt > 500) return;
    if (!snapshot.element.isConnected || document.activeElement === snapshot.element) return;
    if (document.activeElement !== document.body && document.activeElement !== document.documentElement) return;
    const animationFrame = window.requestAnimationFrame(() => {
      if (!snapshot.element.isConnected || !formElement.current?.contains(snapshot.element)) return;
      snapshot.element.focus({ preventScroll: true });
      if (snapshot.selectionStart === null || snapshot.selectionEnd === null) return;
      try {
        snapshot.element.setSelectionRange(snapshot.selectionStart, snapshot.selectionEnd);
      } catch {
        // Some input types do not support restoring a selection range.
      }
    });
    return () => window.cancelAnimationFrame(animationFrame);
  }, [wizard]);

  useEffect(() => {
    if (!pendingModuleType) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPendingModuleType(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [pendingModuleType]);

  const templateForChild = (childId?: string) => {
    if (initialRecord) return initialTemplate;
    const templateId = childId
      ? wizard.childDrafts[childId]?.templateId || wizard.childTemplateIds[childId]
      : undefined;
    if ((templateId || wizard.selectedTemplateId) === UNIFIED_TEMPLATE_ID) return UNIFIED_TEMPLATE;
    return templates.find((template) => template.id === (templateId || wizard.selectedTemplateId)) || templates[0];
  };
  const activeTemplate = templateForChild(wizard.activeChildId);
  const wizardQuestions = getWizardQuestions(activeTemplate);
  const activeChild = childrenList.find((child) => child.id === wizard.activeChildId);
  const activeChildDraft = wizard.childDrafts[wizard.activeChildId];
  const [automaticLessonEnabled,setAutomaticLessonEnabled]=useState(!initialRecord);
  const lessonTargets=wizard.selectedChildIds.filter(id=>!wizard.childDrafts[id]?.attendance.includes('欠席'));
  const lessonAuto=useLessonAutoHistory({childIds:lessonTargets,date:wizard.date,organizationId:organizationId||'',actorId:userId||'',
    enabled:lessonImportEnabled&&automaticLessonEnabled&&draftReady&&!editingDisabled&&!isSaving&&!savingChildId});
  const appliedLessonRequests=useRef(new Set<string>());
  const latestLessonGuard=useRef({editingDisabled,isSaving,savingChildId,automaticLessonEnabled});
  latestLessonGuard.current={editingDisabled,isSaving,savingChildId,automaticLessonEnabled};
  const lessonTargetFor=(draft:ChildDraft,template:Template|undefined,candidate:RecordModuleDraft):{target:LessonImportTarget;module?:RecordModuleDraft}|null=>{
    if(isUnifiedTemplate(template)){
      const module=draft.recordModules.find(item=>item.type==='pc')||candidate;
      const section=draft.sectionAnswers[moduleSectionId(module.id)]||createModuleSection(module);
      return {target:{section,fieldId:'module_pc_content'},...(!draft.recordModules.includes(module)?{module}:{})};
    }
    const fields=(template?.sections||[]).flatMap(section=>section.fields.filter(field=>field.type==='pc_activities').map(field=>({section,field})));
    const available=fields.find(({section,field})=>{
      const conditions=field.visibleWhen?(Array.isArray(field.visibleWhen)?field.visibleWhen:[field.visibleWhen]):[];
      return conditions.every(condition=>{
        const value=draft.sectionAnswers[section.id]?.answers[condition.fieldId]?.value||'';
        return value?(Array.isArray(condition.equals)?condition.equals.includes(value):condition.equals===value)
          :(Array.isArray(condition.equals)?condition.equals.includes('パソコン'):condition.equals==='パソコン');
      });
    });
    if(!available)return null;
    const section=draft.sectionAnswers[available.section.id]||{sectionId:available.section.id,sectionTitle:available.section.title,answers:{}};
    return {target:{section,fieldId:available.field.id}};
  };
  useEffect(()=>{
    if(editingDisabled||isSaving||savingChildId||!automaticLessonEnabled||!draftReady)return;
    const pending=Object.values(lessonAuto.results).filter(row=>row.status==='ready'&&row.history&&row.link
      &&row.date===wizard.date&&row.organizationId===organizationId&&row.actorId===userId
      &&!appliedLessonRequests.current.has(`${row.requestId}:${row.childId}`));
    if(!pending.length)return;
    const candidates=new Map(pending.map(row=>[row.childId,createRecordModule('pc')]));
    for(const row of pending)appliedLessonRequests.current.add(`${row.requestId}:${row.childId}`);
    setWizard(previous=>{
      const guard=latestLessonGuard.current;
      if(guard.editingDisabled||guard.isSaving||guard.savingChildId||!guard.automaticLessonEnabled)return previous;
      let childDrafts=previous.childDrafts;
      for(const row of pending){
        const draft=childDrafts[row.childId];
        if(!draft||!previous.selectedChildIds.includes(row.childId)||previous.date!==row.date||draft.attendance.includes('欠席'))continue;
        const id=draft.templateId||previous.childTemplateIds[row.childId]||previous.selectedTemplateId;
        const template=initialRecord?initialTemplate:id===UNIFIED_TEMPLATE_ID?UNIFIED_TEMPLATE:templates.find(item=>item.id===id);
        const destination=lessonTargetFor(draft,template,candidates.get(row.childId)!);if(!destination)continue;
        const merged=applyAutomaticLessonHistory(draft.sectionAnswers,destination.target,row.history!,row.link!,{
          childId:row.childId,date:row.date,organizationId:row.organizationId,actorId:row.actorId,confirmedAt:row.history!.fetchedAt,
        });
        if(!merged.added)continue;
        const sections=merged.sections;
        // Legacy period templates need their PC selector, but existing choices
        // are never changed to a different activity.
        if(!isUnifiedTemplate(template)){
          const field=template?.sections.find(s=>s.id===destination.target.section.sectionId)?.fields.find(f=>f.id===destination.target.fieldId);
          const conditions=field?.visibleWhen?(Array.isArray(field.visibleWhen)?field.visibleWhen:[field.visibleWhen]):[];
          for(const condition of conditions){
            const section=sections[destination.target.section.sectionId];
            const answer=section.answers[condition.fieldId];
            if(!answer?.value&&(Array.isArray(condition.equals)?condition.equals.includes('パソコン'):condition.equals==='パソコン'))sections[section.sectionId]={...section,answers:{...section.answers,[condition.fieldId]:{...answer,value:'パソコン',note:answer?.note||''}}};
          }
        }
        childDrafts={...childDrafts,[row.childId]:{...draft,sectionAnswers:sections,
          recordModules:destination.module?[...draft.recordModules,destination.module]:draft.recordModules,
          skippedQuestionIds:draft.skippedQuestionIds.filter(id=>!id.includes(destination.target.fieldId)),
        }};
      }
      return childDrafts===previous.childDrafts?previous:{...previous,childDrafts};
    });
  },[lessonAuto.results,editingDisabled,isSaving,savingChildId,automaticLessonEnabled,draftReady,organizationId,userId,wizard.date]);
  const lessonAutoIssues=Object.values(lessonAuto.results).flatMap(row=>{
    if(row.status==='error')return [{childId:row.childId,message:row.message}];
    if(row.status!=='ready'||!row.history||!row.link)return [];
    const draft=wizard.childDrafts[row.childId];if(!draft)return [];
    const destination=lessonTargetFor(draft,templateForChild(row.childId),{id:'pc-auto-preview',type:'pc'});
    if(!destination)return [{childId:row.childId,message:'自動反映できるパソコン欄がありません。パソコンの入力欄から実績を追加してください。'}];
    const result=applyAutomaticLessonHistory(draft.sectionAnswers,destination.target,row.history,row.link,{
      childId:row.childId,date:wizard.date,organizationId:organizationId||'',actorId:userId||'',confirmedAt:row.history.fetchedAt,
    });
    return result.issue?[{childId:row.childId,message:result.issue}]:[];
  });
  const takeoverTarget = readOnlyDrafts
    .filter((draft) => draft.takenOverFromDraftKeys?.includes(draftKey))
    .sort((left, right) => (right.takenOverAt || right.updatedAt).localeCompare(left.takenOverAt || left.updatedAt))
    .find((draft) => draft.selectedChildIds.some((childId) => wizard.selectedChildIds.includes(childId)));
  const takeoverTargetSignature = takeoverTarget
    ? `${takeoverTarget.draftKey}:${takeoverTarget.revision}:${takeoverTarget.selectedChildIds.join(',')}`
    : '';
  const liveCurrentDraft = readOnlyDrafts.find((draft) => draft.draftKey === draftKey);
  const liveCurrentDraftSignature = liveCurrentDraft
    ? `${liveCurrentDraft.revision}:${liveCurrentDraft.selectedChildIds.join(',')}`
    : '';
  const relevantHandovers = useMemo(() => handoverItems
    .filter((item) => item.status !== '完了' && (!item.childId || item.childId === activeChild?.id))
    .sort((left, right) => {
      const rank = { 緊急: 0, 重要: 1, 通常: 2 };
      return rank[left.priority] - rank[right.priority] || right.updatedAt.localeCompare(left.updatedAt);
    }), [activeChild?.id, handoverItems]);

  const syncState = useRef({ blocked: false });
  syncState.current.blocked = editingDisabled || isSaving || Boolean(savingChildId) || saveInProgress.current || draftCleared.current;
  function acknowledgeDraft(payload: WizardDraft, saved: { revision: number; updatedAt: string }) {
    sharedDraftBase.current = { revision: saved.revision, payload: { ...withoutDraftSyncMetadata(payload), updatedAt: saved.updatedAt } };
    remoteRevision.current = saved.revision;
  }
  function markSharedDraftMissing() {
    syncConflict.current = true;
    setSharedDraftMissing(true); setDraftStatus('conflict'); setDraftSyncNotice(null);
    setDraftSyncError('共有下書きが見つかりません。画面の入力は保持しています。保存済みや担当変更の状態を確認してください。');
  }
  function applyRemoteDraft(remote: NonNullable<Awaited<ReturnType<typeof loadRecordDraft>>>) {
    const restored = normalizeWizardDraft(remote.payload);
    if (!restored) throw Error('別端末の下書きを読み込めませんでした。入力内容は保持しています。');
    const base = sharedDraftBase.current;
    if (base && remote.revision < base.revision) return true;
    setSharedDraftMissing(false);
    if (base && remote.revision === base.revision && sameDraftContent(base.payload, restored)) {
      // A failed/offline save may have exhausted its retry timer. Reconnection
      // must resume dirty input even when the other device made no changes.
      if (!sameDraftContent(currentWizard.current, restored)) {
        setDraftRetryToken(value => value + 1);
        setDraftStatus('saving');
      }
      syncConflict.current = false;
      setDraftStatus(previous => previous === 'conflict' ? (sameDraftContent(currentWizard.current, restored) ? 'restored' : 'saving') : previous);
      setDraftSyncError(null); return true;
    }
    const result = reconcileRecordDraft(base?.payload || null, currentWizard.current, restored);
    if (result.conflicts.length) {
      syncConflict.current = true;
      setDraftStatus('conflict'); setDraftSyncError(null); setDraftSyncNotice(null);
      return false;
    }
    acknowledgeDraft(restored, remote);
    const latest = { ...result.payload, updatedAt: remote.updatedAt };
    syncConflict.current = false;
    skipNextDraftSave.current = !result.dirty;
    currentWizard.current = latest;
    setWizard(latest);
    writeLocalDraft(latest, true);
    setDraftSyncError(null); setDraftSaveError(null);
    setDraftStatus(result.dirty ? 'saving' : 'restored');
    return true;
  }

  useEffect(() => {
    if (!organizationId || !userId) return;
    let alive = true;
    void loadRecordDraft(organizationId, draftKey)
      .then((remote) => {
        if (!alive) return;
        if (!remote) {
          if (!readOnly && sharedDraftBase.current) markSharedDraftMissing();
          return;
        }
        const restored = normalizeWizardDraft(remote.payload);
        if (!restored) {
          throw Error('共有下書きを読み込めませんでした。この端末の入力内容は保持しています。');
        }
        if (!readOnly && !initialRecord) { applyRemoteDraft(remote); return; }
        acknowledgeDraft(restored, remote);
        if (readOnly || new Date(remote.updatedAt).getTime() > new Date(currentWizard.current.updatedAt || 0).getTime()) {
          setWizard({ ...restored, updatedAt: remote.updatedAt });
          if (!readOnly) {
            writeLocalDraft({ ...restored, updatedAt: remote.updatedAt }, true);
          }
          setDraftStatus('restored');
        }
      })
      .catch((error) => {
        if (!alive) return;
        setDraftSaveError(describeDraftSaveError(error, allowLocalSensitiveStorage));
        setDraftStatus('error');
      })
      .finally(() => { if (alive) setDraftReady(true); });
    return () => { alive = false; };
    // Revisions/baselines, not device clocks, decide how editable drafts resume.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizationId, userId, draftKey, storageKey, readOnly, allowLocalSensitiveStorage]);

  useEffect(() => {
    if (
      readOnly
      || initialRecord
      || !organizationId
      || !draftReady
      || draftCleared.current
      || !takeoverTarget
    ) return;

    const transferredChildIds = takeoverTarget.selectedChildIds.filter((childId) =>
      wizard.selectedChildIds.includes(childId)
    );
    if (transferredChildIds.length === 0) return;

    const childNames = transferredChildIds.map((childId) =>
      childrenList.find((child) => child.id === childId)?.name || '児童'
    );
    let alive = true;
    skipNextDraftSave.current = true;
    setDraftStatus('taken-over');
    setTakeoverNotice({
      kind: 'transferred-out',
      childNames,
      nextRecorderName: takeoverTarget.recorderName,
      allTransferred: transferredChildIds.length === wizard.selectedChildIds.length,
      syncing: true,
      syncFailed: false,
    });

    void loadRecordDraft(organizationId, draftKey)
      .then((remote) => {
        if (!alive) return;
        if (!remote) {
          remoteRevision.current = null;
          localStorage.removeItem(storageKey);
          setTakeoverNotice((previous) => previous ? {
            ...previous,
            allTransferred: true,
            syncing: false,
          } : null);
          setDraftStatus('taken-over');
          return;
        }

        const restored = normalizeWizardDraft(remote.payload);
        if (!restored) throw new Error('引き継ぎ後の最新下書きを読み込めませんでした。');
        acknowledgeDraft(restored, remote);
        skipNextDraftSave.current = true;
        const latest = { ...restored, updatedAt: remote.updatedAt };
        setWizard(latest);
        writeLocalDraft(latest, true);
        setTakeoverNotice((previous) => previous ? {
          ...previous,
          allTransferred: restored.selectedChildIds.length === 0,
          syncing: false,
        } : null);
        setDraftStatus(restored.selectedChildIds.length === 0 ? 'taken-over' : 'restored');
        onDraftChanged?.();
      })
      .catch(() => {
        if (!alive) return;
        setTakeoverNotice((previous) => previous ? {
          ...previous,
          syncing: false,
          syncFailed: true,
        } : null);
        setDraftStatus('taken-over');
      });

    return () => { alive = false; };
    // The target signature is emitted by the shared draft Realtime refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [takeoverTargetSignature, organizationId, draftKey, draftReady, initialRecord, readOnly, storageKey, allowLocalSensitiveStorage]);

  useEffect(() => {
    if (
      readOnly
      || initialRecord
      || !organizationId
      || !draftReady
      || draftCleared.current
      || !liveCurrentDraft
      || takeoverNotice
      || saveInProgress.current
      || liveCurrentDraft.revision <= (remoteRevision.current || 0)
    ) return;

    const addedChildIds = liveCurrentDraft.selectedChildIds.filter((childId) =>
      !wizard.selectedChildIds.includes(childId)
    );
    if (addedChildIds.length === 0) return;

    const childNames = addedChildIds.map((childId) =>
      childrenList.find((child) => child.id === childId)?.name || '児童'
    );
    let alive = true;
    skipNextDraftSave.current = true;
    setTakeoverNotice({
      kind: 'received',
      childNames,
      nextRecorderName: liveCurrentDraft.recorderName,
      allTransferred: false,
      syncing: true,
      syncFailed: false,
    });

    void loadRecordDraft(organizationId, draftKey)
      .then((remote) => {
        if (!alive || !remote) throw new Error('統合後の下書きを取得できませんでした。');
        const restored = normalizeWizardDraft(remote.payload);
        if (!restored) throw new Error('統合後の下書きを読み込めませんでした。');
        if (!applyRemoteDraft(remote)) { setTakeoverNotice(null); return; }
        setTakeoverNotice((previous) => previous?.kind === 'received' ? {
          ...previous,
          syncing: false,
        } : previous);
        onDraftChanged?.();
      })
      .catch(() => {
        if (!alive) return;
        setTakeoverNotice((previous) => previous?.kind === 'received' ? {
          ...previous,
          syncing: false,
          syncFailed: true,
        } : previous);
        setDraftStatus('taken-over');
      });

    return () => { alive = false; };
    // Realtime and the form-only polling refresh this summary signature.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveCurrentDraftSignature, organizationId, draftKey, draftReady, initialRecord, readOnly, storageKey, allowLocalSensitiveStorage, isSaving, savingChildId]);

  // Keep rapid navigation from cancelling the only local copy during the debounce.
  useEffect(()=>{
    if(!draftReady||editingDisabled||draftCleared.current||!allowLocalSensitiveStorage||!wizard.selectedChildIds.length)return;
    writeLocalDraft({...wizard,updatedAt:new Date().toISOString()});
    // The business payload is scoped to this account/device; no network write here.
  },[wizard,draftReady,editingDisabled,allowLocalSensitiveStorage,storageKey]);

  useEffect(() => {
    if (editingDisabled || !draftReady || draftCleared.current || isSaving || savingChildId || saveInProgress.current) return;
    if (syncConflict.current) return;
    if (!initialRecord && wizard.selectedChildIds.length === 0) {
      setDraftStatus(null);
      return;
    }
    if (skipNextDraftSave.current) {
      skipNextDraftSave.current = false;
      return;
    }
    if (sharedDraftBase.current && sameDraftContent(wizard, sharedDraftBase.current.payload)) return;
    setDraftStatus('saving');
    setDraftSaveError(null);
    let cancelled = false;
    let retryTimer: number | undefined;
    const timer = window.setTimeout(() => {
      if (saveInProgress.current) return;
      const payload: WizardDraft = {
        ...wizard,
        version: 12,
        draftCycleKey: getCurrentDraftCycleKey(),
        updatedAt: new Date().toISOString(),
      };
      if (!writeLocalDraft(payload)) {
        setDraftStatus('error');
      }
      if (organizationId && userId) {
        const saveSharedDraft = async (attempt: number) => {
          try {
            const saved = await draftWrites.run(async () => {
              if (cancelled || saveInProgress.current || syncConflict.current || !sameDraftContent(payload, currentWizard.current)) return null;
              const result = await saveRecordDraft(organizationId, userId, draftKey, payload, {
                deviceId,
                expectedRevision: remoteRevision.current,
                recorderId: wizard.recorderId || null,
              });
              acknowledgeDraft(payload, result);
              writeLocalDraft(currentWizard.current, true);
              return result;
            });
            if (cancelled || !saved) return;
            if (!allowLocalSensitiveStorage) localStorage.removeItem(storageKey);
            setDraftSaveError(null);
            setDraftStatus('saved');
            onDraftChanged?.();
          } catch (error) {
            if (cancelled) return;
            const knownStatus = sharedDraftFailure(error);
            if (knownStatus === 'locked' || knownStatus === 'taken-over' || knownStatus === 'conflict') {
              setDraftSaveError(null); setDraftSyncNotice(null);
              setDraftStatus(knownStatus);
              if (knownStatus === 'conflict') void requestDraftSync.current?.();
              return;
            }
            if (attempt < 2 && navigator.onLine) {
              setDraftStatus('saving');
              retryTimer = window.setTimeout(() => void saveSharedDraft(attempt + 1), 1500 * (attempt + 1));
              return;
            }
            setDraftSaveError(describeDraftSaveError(error, allowLocalSensitiveStorage));
            setDraftStatus('error');
          }
        };
        void saveSharedDraft(0);
      } else {
        setDraftSaveError(null);
        setDraftStatus('saved');
      }
    }, 700);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [wizard, draftReady, storageKey, organizationId, userId, draftKey, deviceId, onDraftChanged, editingDisabled, initialRecord, draftRetryToken, allowLocalSensitiveStorage, isSaving, savingChildId]);

  useEffect(() => {
    if (!organizationId || !userId || !draftReady || readOnly || initialRecord) return;
    let alive = true, busy = false;
    const refresh = async () => {
      if (!alive || busy || syncConflict.current || syncState.current.blocked || saveInProgress.current
        || document.visibilityState === 'hidden' || !navigator.onLine) return;
      busy = true; setDraftSyncing(true);
      try {
        // Serialize reads with draft writes. An older queued autosave is also
        // checked against currentWizard before it may submit its payload.
        await draftWrites.run(async () => {
          if (!alive || syncState.current.blocked || saveInProgress.current || syncConflict.current) return;
          const remote = await loadRecordDraft(organizationId, draftKey);
          if (!alive || syncState.current.blocked || saveInProgress.current) return;
          if (!remote) {
            if (sharedDraftBase.current) markSharedDraftMissing();
            else if (currentWizard.current.selectedChildIds.length) setDraftRetryToken(value => value + 1);
            return;
          }
          applyRemoteDraft(remote);
        });
      } catch {
        if (alive) setDraftSyncError('別端末の入力を確認できませんでした。この端末の入力内容は保持しています。通信状態を確認し、再取得してください。');
      } finally { busy = false; if (alive) setDraftSyncing(false); }
    };
    requestDraftSync.current = refresh;
    const changed = () => { void refresh(); };
    const timer = window.setInterval(changed, 5000);
    document.addEventListener('visibilitychange', changed);
    window.addEventListener('focus', changed);
    window.addEventListener('pageshow', changed);
    window.addEventListener('online', changed);
    return () => {
      alive = false; window.clearInterval(timer);
      if (requestDraftSync.current === refresh) requestDraftSync.current = null;
      document.removeEventListener('visibilitychange', changed);
      window.removeEventListener('focus', changed); window.removeEventListener('pageshow', changed); window.removeEventListener('online', changed);
    };
  }, [organizationId, userId, draftKey, draftReady, readOnly, initialRecord, storageKey, allowLocalSensitiveStorage, draftWrites]);
  useEffect(() => {
    if (!liveCurrentDraft || !draftReady || liveCurrentDraft.revision <= (remoteRevision.current || 0)) return;
    // The existing takeover flow handles newly added children and ownership.
    if (liveCurrentDraft.selectedChildIds.some(id => !currentWizard.current.selectedChildIds.includes(id))) return;
    void requestDraftSync.current?.();
  }, [liveCurrentDraftSignature, draftReady]);

  useEffect(() => {
    if (!readOnly || !organizationId) return;
    let alive = true;
    const refreshReadOnlyDraft = async () => {
      try {
        const remote = await loadRecordDraft(organizationId, draftKey);
        if (!alive || !remote || remote.revision === remoteRevision.current) return;
        const restored = normalizeWizardDraft(remote.payload);
        if (!restored) return;
        remoteRevision.current = remote.revision;
        setWizard({ ...restored, updatedAt: remote.updatedAt });
        setDraftStatus('restored');
      } catch {
        if (alive) setDraftStatus('error');
      }
    };
    const timer = window.setInterval(() => void refreshReadOnlyDraft(), 5000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refreshReadOnlyDraft();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [draftKey, organizationId, readOnly]);

  useEffect(() => {
    if (activeTemplate || templates.length === 0) return;
    setWizard((previous) => ({ ...previous, selectedTemplateId: templates[0].id }));
  }, [activeTemplate, templates]);

  const buildStepsForTemplate = (template?: Template, childDraft = activeChildDraft): WizardStep[] => {
    const activeTemplate = template;
    const questions = getWizardQuestions(activeTemplate);
    const next: WizardStep[] = [
      { id: 'date', kind: 'date', displayNumber: 1, ...questions.date },
      { id: 'children', kind: 'children', displayNumber: 2, ...questions.children },
    ];

    if (isUnifiedTemplate(activeTemplate)) {
      next.push(
        { id: 'attendance', kind: 'attendance', displayNumber: 3, ...questions.attendance },
        { id: 'expression', kind: 'expression', displayNumber: 4, ...questions.expression },
      );
      const life = activeTemplate.sections.find((section) => section.id === 'life');
      life?.fields.forEach((field, index) => next.push({
        id: `field-life-${field.id}`,
        kind: 'field',
        sectionId: 'life',
        fieldId: field.id,
        field,
        displayNumber: 5 + index,
        title: recordFieldTitle(field,`${field.label}はどうですか？`),
        help: field.helpText,
      }));
      next.push({
        id: 'module-menu',
        kind: 'modules',
        title: '何を記録しますか？',
        help: '本日行った内容だけを選んで入力してください。入力済みの項目を選ぶと、続きの再開または新規追加を選べます。',
      });
      (childDraft?.recordModules || []).forEach((module) => {
        const sectionId = moduleSectionId(module.id);
        if (module.type === 'snack') {
          next.push({
            id: `module-${module.id}-snack`,
            kind: 'snack',
            sectionId,
            moduleId: module.id,
            moduleType: module.type,
            title: questions.snack.title,
            help: questions.snack.help,
          });
          return;
        }
        if (module.type === 'special') {
          next.push({
            id: `module-${module.id}-special`,
            kind: 'abc-sequence',
            sectionId,
            moduleId: module.id,
            moduleType: module.type,
            title: questions.abcBehavior.title,
            help: 'ABCで整理するか、自由記入を選べます。',
          });
          return;
        }
        fieldsForRecordModule(module.type).forEach((field) => next.push({
          id: `module-${module.id}-field-${field.id}`,
          kind: 'field',
          sectionId,
          fieldId: field.id,
          field,
          moduleId: module.id,
          moduleType: module.type,
          title: recordFieldTitle(field,field.label),
          help: field.helpText,
        }));
      });
      next.push({ id: 'review', kind: 'review', title: '入力内容を確認してください。' });
      return next;
    }

    if (isStructuredWeekdayTemplate(activeTemplate)) {
      next.push(
        { id: 'attendance', kind: 'attendance', displayNumber: 4, ...questions.attendance },
        { id: 'expression', kind: 'expression', displayNumber: 5, ...questions.expression },
      );

      const life = activeTemplate?.sections.find((section) => section.id === 'life');
      const addField = (sectionId: string, field: TemplateField, displayNumber: number) => next.push({
        id: `field-${sectionId}-${field.id}`,
        kind: 'field',
        sectionId,
        fieldId: field.id,
        displayNumber,
        title: recordFieldTitle(field,`${field.label}はどうですか？`),
        help: field.helpText,
      });
      const lifeNumbers: Record<string, number> = {
        fatigue: 6,
        preparation: 7,
        response_to_prompt: 9,
        medication: 10,
      };
      life?.fields.forEach((field) => addField('life', field, lifeNumbers[field.id] || 10));
      const responseIndex = next.findIndex((step) => step.fieldId === 'response_to_prompt');
      next.splice(responseIndex, 0, { id: 'snack', kind: 'snack', displayNumber: 8, ...questions.snack });

      (['period1', 'period2'] as const).forEach((sectionId, sectionIndex) => {
        const section = activeTemplate?.sections.find((candidate) => candidate.id === sectionId);
        const baseNumber = sectionIndex === 0 ? 11 : 16;
        const questionOffset: Record<string, number> = {
          [`${sectionId}_type`]: 0,
          [`${sectionId}_study_homework`]: 1,
          [`${sectionId}_study_attitude`]: 3,
          [`${sectionId}_study_extras`]: 2,
          [`${sectionId}_study_posture`]: 4,
          [`${sectionId}_pc_content`]: 1,
          [`${sectionId}_pc_finger`]: 2,
          [`${sectionId}_pc_posture`]: 3,
          [`${sectionId}_pc_transition`]: 4,
        };
        section?.fields.forEach((field) => addField(sectionId, field, baseNumber + (questionOffset[field.id] || 0)));
      });

      next.push({
        id: 'abc-special',
        kind: 'abc-sequence',
        sectionId: 'special',
        displayNumber: 21,
        title: questions.abcBehavior.title,
        help: 'B（行動）→C（結果）→A（きっかけ）の順に入力します。各入力は箇条書きや短い言葉でまとめてください。',
      });
      next.push({ id: 'review', kind: 'review', title: 'フォーマット表示と文章合成プレビューを確認してください。' });
      return next;
    }

    if (isStructuredHolidayTemplate(activeTemplate)) {
      next.push(
        { id: 'attendance', kind: 'attendance', displayNumber: 4, ...questions.attendance },
        { id: 'expression', kind: 'expression', displayNumber: 5, ...questions.expression },
      );

      const addField = (sectionId: string, field: TemplateField, displayNumber: number) => next.push({
        id: `field-${sectionId}-${field.id}`,
        kind: 'field',
        sectionId,
        fieldId: field.id,
        displayNumber,
        title: recordFieldTitle(field,`${field.label}はどうですか？`),
        help: field.helpText,
      });
      const life = activeTemplate?.sections.find((section) => section.id === 'life');
      const lifeNumbers: Record<string, number> = {
        fatigue: 6,
        preparation: 7,
        response_to_prompt: 8,
        medication: 9,
      };
      life?.fields.forEach((field) => addField('life', field, lifeNumbers[field.id] || 9));

      const addLegacyBlock = (sectionId: 'morning' | 'afternoon', baseNumber: number) => {
        const section = activeTemplate?.sections.find((candidate) => candidate.id === sectionId);
        const questionOffset: Record<string, number> = {
          [`${sectionId}_type`]: 0,
          [`${sectionId}_study_homework`]: 1,
          [`${sectionId}_study_attitude`]: 3,
          [`${sectionId}_study_extras`]: 2,
          [`${sectionId}_study_posture`]: 4,
          [`${sectionId}_pc_content`]: 1,
          [`${sectionId}_pc_finger`]: 2,
          [`${sectionId}_pc_posture`]: 3,
          [`${sectionId}_pc_transition`]: 4,
          [`${sectionId}_activity_content`]: 1,
          [`${sectionId}_activity_initiative`]: 2,
        };
        section?.fields.forEach((field) => addField(sectionId, field, baseNumber + (questionOffset[field.id] || 0)));
      };
      const addIntegratedBlock = (sectionId: 'morning' | 'afternoon', baseNumber: number) => {
        const section = activeTemplate?.sections.find((candidate) => candidate.id === sectionId);
        const questionOffset: Record<string, number> = {
          [`${sectionId}_type`]: 0,
          [`${sectionId}_period1_type`]: 1,
          [`${sectionId}_period1_study_homework`]: 2,
          [`${sectionId}_period1_study_attitude`]: 4,
          [`${sectionId}_period1_study_extras`]: 3,
          [`${sectionId}_period1_study_posture`]: 5,
          [`${sectionId}_period1_pc_content`]: 2,
          [`${sectionId}_period1_pc_finger`]: 3,
          [`${sectionId}_period1_pc_posture`]: 4,
          [`${sectionId}_period1_pc_transition`]: 5,
          [`${sectionId}_period2_type`]: 6,
          [`${sectionId}_period2_study_homework`]: 7,
          [`${sectionId}_period2_study_attitude`]: 9,
          [`${sectionId}_period2_study_extras`]: 8,
          [`${sectionId}_period2_study_posture`]: 10,
          [`${sectionId}_period2_pc_content`]: 7,
          [`${sectionId}_period2_pc_finger`]: 8,
          [`${sectionId}_period2_pc_posture`]: 9,
          [`${sectionId}_period2_pc_transition`]: 10,
          [`${sectionId}_period3_type`]: 11,
          [`${sectionId}_activity_content`]: 1,
          [`${sectionId}_activity_initiative`]: 2,
        };
        section?.fields.forEach((field) => addField(sectionId, field, baseNumber + (questionOffset[field.id] || 0)));
      };

      const lunch = activeTemplate?.sections.find((section) => section.id === 'lunch');
      if (isIntegratedHolidayTemplate(activeTemplate)) {
        addIntegratedBlock('morning', 10);
        lunch?.fields.forEach((field) => addField('lunch', field, 22));
        addIntegratedBlock('afternoon', 23);
      } else {
        addLegacyBlock('morning', 10);
        lunch?.fields.forEach((field) => addField('lunch', field, 15));
        addLegacyBlock('afternoon', 16);
      }

      next.push({
        id: 'snack',
        kind: 'snack',
        displayNumber: isIntegratedHolidayTemplate(activeTemplate) ? 35 : 21,
        ...questions.snack,
      });
      next.push({
        id: 'abc-special',
        kind: 'abc-sequence',
        sectionId: 'special',
        displayNumber: isIntegratedHolidayTemplate(activeTemplate) ? 36 : 22,
        title: questions.abcBehavior.title,
        help: 'B（行動）→C（結果）→A（きっかけ）の順に入力します。各入力は箇条書きや短い言葉でまとめてください。',
      });
      next.push({ id: 'review', kind: 'review', title: 'フォーマット表示と文章合成プレビューを確認してください。' });
      return next;
    }

    next.push(
      { id: 'attendance', kind: 'attendance', ...questions.attendance },
      { id: 'expression', kind: 'expression', ...questions.expression },
      { id: 'snack', kind: 'snack', ...questions.snack },
    );
    activeTemplate?.sections.forEach((section) => {
      if (section.hasSubTitleField) {
        next.push({
          id: `subtitle-${section.id}`,
          kind: 'section-subtitle',
          sectionId: section.id,
          title: `${section.title}の「${section.subTitleLabel || '取組内容'}」は何ですか？`,
          help: '活動名や課題名を簡潔に入力してください。',
        });
      }
      section.fields.forEach((field) => next.push({
        id: `field-${section.id}-${field.id}`,
        kind: 'field',
        sectionId: section.id,
        fieldId: field.id,
        title: recordFieldTitle(field,`${section.title}：${field.label}`),
        help: field.helpText,
      }));
      next.push(
        {
          id: `abc-b-${section.id}`,
          kind: 'abc-behavior',
          sectionId: section.id,
          ...renderQuestionText(questions.abcBehavior, section.title),
        },
        {
          id: `abc-c-${section.id}`,
          kind: 'abc-consequence',
          sectionId: section.id,
          ...renderQuestionText(questions.abcConsequence, section.title),
        },
        {
          id: `abc-a-${section.id}`,
          kind: 'abc-antecedent',
          sectionId: section.id,
          ...renderQuestionText(questions.abcAntecedent, section.title),
        },
        {
          id: `abc-summary-${section.id}`,
          kind: 'abc-summary',
          sectionId: section.id,
          ...renderQuestionText(questions.abcSummary, section.title),
        },
      );
    });
    next.push({ id: 'review', kind: 'review', title: '選択した児童全員の入力内容を確認してください。' });
    return next;
  };
  const activeModuleSignature = (activeChildDraft?.recordModules || []).map((module) => `${module.id}:${module.type}`).join('|');
  const steps = useMemo<WizardStep[]>(
    () => buildStepsForTemplate(activeTemplate, activeChildDraft),
    // Step definitions change only when the active child/template or recorder gate changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeRecorder, activeTemplate, userDisplayName, activeModuleSignature],
  );

  useEffect(() => {
    if (wizard.currentStepIndex < steps.length) return;
    setWizard((previous) => ({ ...previous, currentStepIndex: Math.max(0, steps.length - 1) }));
  }, [steps.length, wizard.currentStepIndex]);

  useEffect(() => {
    if (!draftReady || initialStepApplied.current || !initialStepId || steps.length === 0) return;
    const targetIndex = steps.findIndex((step) => step.id === initialStepId);
    if (targetIndex < 0) return;
    initialStepApplied.current = true;
    setWizard((previous) => ({
      ...previous,
      currentStepIndex: targetIndex,
      childStepIds: previous.activeChildId
        ? { ...previous.childStepIds, [previous.activeChildId]: initialStepId }
        : previous.childStepIds,
    }));
  }, [draftReady, initialStepId, steps]);

  const currentStep = steps[wizard.currentStepIndex];
  const questionTotal = isUnifiedTemplate(activeTemplate)
    ? Math.max(1, steps.filter((step) => !['date', 'children', 'recorder', 'modules', 'review'].includes(step.kind)).length)
    : isIntegratedHolidayTemplate(activeTemplate)
      ? 36
      : isStructuredHolidayTemplate(activeTemplate)
        ? 22
        : 21;
  const isChildStep = currentStep && !['template', 'children', 'date', 'recorder', 'review'].includes(currentStep.kind);
  const childSwitchViewport = useRef<{ childId: string; top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    const position = childSwitchViewport.current;
    if (!position || position.childId !== wizard.activeChildId) return;
    childSwitchViewport.current = null;
    // Restore before paint; switching a child is not navigation to the form top.
    window.scrollTo({ top: position.top, left: position.left, behavior: 'instant' });
  }, [wizard.activeChildId]);

  const updateWizard = (updates: Partial<WizardDraft>) => {
    if (editingDisabled) return;
    setWizard((previous) => ({ ...previous, ...updates }));
  };

  const updateChildDraft = (childId: string, updater: (draft: ChildDraft) => ChildDraft) => {
    if (editingDisabled) return;
    setWizard((previous) => {
      const current = previous.childDrafts[childId] || createChildDraft(activeTemplate);
      return { ...previous, childDrafts: { ...previous.childDrafts, [childId]: updater(current) } };
    });
  };

  const openRecordModule = (module: RecordModuleDraft) => {
    const step = module.type === 'snack'
      ? `module-${module.id}-snack`
      : module.type === 'special'
        ? `module-${module.id}-special`
        : `module-${module.id}-field-${fieldsForRecordModule(module.type)[0]?.id || ''}`;
    setPendingModuleStepId(step);
  };

  const createAndOpenRecordModule = (type: RecordModuleType) => {
    if (!wizard.activeChildId || editingDisabled) return;
    const module = createRecordModule(type);
    updateChildDraft(wizard.activeChildId, (draft) => ({
      ...draft,
      recordModules: [...draft.recordModules, module],
      sectionAnswers: {
        ...draft.sectionAnswers,
        [moduleSectionId(module.id)]: createModuleSection(module),
      },
    }));
    openRecordModule(module);
  };

  const addRecordModule = (type: RecordModuleType) => {
    if (!wizard.activeChildId || editingDisabled) return;
    const existing = activeChildDraft?.recordModules.filter((module) => module.type === type) || [];
    if (existing.length > 0) {
      setPendingModuleType(type);
      return;
    }
    createAndOpenRecordModule(type);
  };

  const removeRecordModule = (moduleId: string) => {
    if (!wizard.activeChildId || editingDisabled) return;
    const module = activeChildDraft?.recordModules.find((item) => item.id === moduleId);
    if (!module || !window.confirm(`${RECORD_MODULE_LABELS[module.type]}の入力欄と内容を削除しますか？`)) return;
    updateChildDraft(wizard.activeChildId, (draft) => {
      const sectionAnswers = { ...draft.sectionAnswers };
      delete sectionAnswers[moduleSectionId(moduleId)];
      return {
        ...draft,
        ...(module.type === 'snack' ? { snack: '', snackNote: '' } : {}),
        recordModules: draft.recordModules.filter((item) => item.id !== moduleId),
        sectionAnswers,
        skippedQuestionIds: draft.skippedQuestionIds.filter((id) => !id.includes(moduleId)),
      };
    });
  };

  const moveRecordModule = (moduleId: string, direction: -1 | 1) => {
    if (!wizard.activeChildId || editingDisabled) return;
    updateChildDraft(wizard.activeChildId, (draft) => {
      const index = draft.recordModules.findIndex((module) => module.id === moduleId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= draft.recordModules.length) return draft;
      return { ...draft, recordModules: arrayMove(draft.recordModules, index, target) };
    });
  };

  const unskip = (draft: ChildDraft, stepId: string) => ({
    ...draft,
    skippedQuestionIds: draft.skippedQuestionIds.filter((id) => id !== stepId),
  });

  const setAttendance = (attendance: string) => {
    if (!wizard.activeChildId) return;
    updateChildDraft(wizard.activeChildId, (raw) => {
      const draft = unskip(raw, 'attendance');
      if (!attendance.includes('欠席')) return { ...draft, attendance };
      if (isUnifiedTemplate(activeTemplate)) return { ...draft, attendance };
      return {
        ...draft,
        attendance,
        expressions: [],
        expressionNote: '',
        snack: '',
        snackNote: '',
        sectionAnswers: createSectionAnswers(activeTemplate),
        skippedQuestionIds: [],
      };
    });
  };

  const selectTemplate = (templateId: string) => {
    const template = templates.find((item) => item.id === templateId);
    setWizard((previous) => ({
      ...previous,
      selectedTemplateId: templateId,
      childTemplateIds: Object.fromEntries(previous.selectedChildIds.map((childId) => [childId, templateId])),
      childDrafts: Object.fromEntries((Object.entries(previous.childDrafts) as Array<[string, ChildDraft]>).map(([childId, draft]) => [
        childId,
        { ...draft, templateId, sectionAnswers: createSectionAnswers(template), skippedQuestionIds: [] },
      ])),
      childStepIds: {},
    }));
  };

  const recommendedTemplateForChild = (childId: string, date = wizard.date) => {
    if (!initialRecord) return UNIFIED_TEMPLATE;
    const plan = dailyChildPlans.find((candidate) => candidate.childId === childId && candidate.date === date);
    if (!plan) return templates.find((template) => template.id === wizard.selectedTemplateId) || templates[0];
    const preferredId = plan.recordFormat === '休日' ? 'template-holiday' : 'template-weekday';
    return templates.find((template) => template.id === preferredId)
      || templates.find((template) => template.type === plan.recordFormat)
      || templates.find((template) => template.id === wizard.selectedTemplateId)
      || templates[0];
  };

  const setChildTemplate = (childId: string, templateId: string) => {
    const template = templates.find((candidate) => candidate.id === templateId);
    if (!template) return;
    setWizard((previous) => ({
      ...previous,
      childTemplateIds: { ...previous.childTemplateIds, [childId]: templateId },
      childDrafts: {
        ...previous.childDrafts,
        [childId]: {
          ...(previous.childDrafts[childId] || createChildDraft(template)),
          templateId,
          sectionAnswers: createSectionAnswers(template),
          skippedQuestionIds: [],
        },
      },
      childStepIds: { ...previous.childStepIds, [childId]: 'attendance' },
    }));
  };

  const setRecordDate = (date: string) => {
    setWizard((previous) => {
      if (previous.selectedTemplateId === UNIFIED_TEMPLATE_ID) return { ...previous, date };
      const childTemplateIds = { ...previous.childTemplateIds };
      const childDrafts = { ...previous.childDrafts };
      previous.selectedChildIds.forEach((childId) => {
        const plan = dailyChildPlans.find((candidate) => candidate.childId === childId && candidate.date === date);
        if (!plan) return;
        const preferredId = plan.recordFormat === '休日' ? 'template-holiday' : 'template-weekday';
        const template = templates.find((candidate) => candidate.id === preferredId)
          || templates.find((candidate) => candidate.type === plan.recordFormat);
        if (!template || childTemplateIds[childId] === template.id) return;
        childTemplateIds[childId] = template.id;
        childDrafts[childId] = {
          ...(childDrafts[childId] || createChildDraft(template)),
          templateId: template.id,
          sectionAnswers: createSectionAnswers(template),
          skippedQuestionIds: [],
        };
      });
      return { ...previous, date, childTemplateIds, childDrafts };
    });
  };

  const takeoverSourceForChild = (childId: string) => organizationId && userId && !initialRecord && !readOnly
    ? readOnlyDrafts.find(source => source.draftKey !== draftKey && source.date === wizard.date
      && source.selectedTemplateId === wizard.selectedTemplateId && source.selectedChildIds.includes(childId))
    : undefined;

  const chooseChild = (child: ChildProfile) => {
    if (editingDisabled || !draftReady || isSaving || savingChildId || childTakeoverInProgress.current) return;
    const savedId=savedByChild.get(child.id);
    if(savedId){setShowChildPicker(false);void openSavedReview(savedId);return;}
    if(!statusReady||savedStatusError)return;
    const source = !wizard.selectedChildIds.includes(child.id) && takeoverSourceForChild(child.id);
    if (lockedChildren[`${wizard.date}:${child.id}`] && source) {
      setChildTakeoverError(null);
      setChildTakeover({ childId: child.id, childName: child.name, sourceDraftKey: source.draftKey,
        ownerName: source.recorderName || '別の職員', date: wizard.date });
      return;
    }
    toggleChild(child.id);
  };

  const confirmChildTakeover = async () => {
    if (!childTakeover || !organizationId || !userId || childTakeoverInProgress.current || saveInProgress.current) return;
    const selection = childTakeover;
    childTakeoverInProgress.current = true; saveInProgress.current = true;
    setChildTakeoverBusy(true); setChildTakeoverError(null);
    try {
      if (syncConflict.current) throw Error('先に別端末との下書きの競合を確認してください。入力内容は保持しています。');
      const current = currentWizard.current;
      if (current.date !== selection.date || current.selectedChildIds.includes(selection.childId)) throw Error('選択状態が変わりました。児童を選び直してください。');
      await draftWrites.run(async () => {
        const source = await loadRecordDraft(organizationId, selection.sourceDraftKey);
        const incoming = source && normalizeWizardDraft(source.payload);
        if (!incoming || incoming.date !== selection.date || !incoming.selectedChildIds.includes(selection.childId)) {
          throw Error('この児童の入力状況が変わりました。引き継ぎは行っていません。最新の入力状況を確認してください。');
        }
        if ((incoming.recorderName || '別の職員') !== selection.ownerName) throw Error('入力担当者が変わりました。児童を選び直し、引き継ぎ元を確認してください。');
        if (incoming.selectedTemplateId !== current.selectedTemplateId) throw Error('記録形式が異なるため、この画面へ追加できません。記録状況から確認してください。');
        if (!sameDraftContent(current, currentWizard.current)) throw Error('この画面の入力が更新されました。内容を保持しています。もう一度引き継ぎを確認してください。');
        // Flush this form first. A stale revision aborts before transferring;
        // the RPC then atomically merges into the latest owned target row.
        const payload = { ...current, updatedAt: new Date().toISOString() };
        if (!writeLocalDraft(payload)) throw Error('入力内容を端末に保持できません。引き継ぎは行っていません。');
        const saved = await saveRecordDraft(organizationId, userId, draftKey, payload, {
          deviceId, expectedRevision: remoteRevision.current, recorderId: current.recorderId || null,
        });
        acknowledgeDraft(payload, saved); writeLocalDraft(payload, true);
        const transferred = await takeOverRecordDraftChildrenIntoExisting(organizationId,
          [{ sourceDraftKey: selection.sourceDraftKey, childId: selection.childId }], draftKey, current.recorderId || undefined);
        const restored = normalizeWizardDraft(transferred.payload);
        if (!restored || !restored.selectedChildIds.includes(selection.childId)) throw Error('引き継ぎ結果を確認できませんでした。入力状況を再取得してください。');
        if (!applyRemoteDraft({ ...transferred, deviceId, recorderId: current.recorderId || null })) throw Error('引き継ぎは完了していますが、別端末との変更内容の確認が必要です。この確認画面を閉じ、下書きの競合を確認してください。');
      });
      setChildTakeover(null);
      setStepError(null);
      setSaveNotice(`${selection.childName}の入力済み記録を${selection.ownerName}から引き継ぎ、この画面へ追加しました。`);
      onDraftChanged?.();
    } catch (error) {
      // A response can be lost after the atomic transfer committed. Re-read the
      // target, never retry the mutation blindly or replace it with a blank child.
      let recovered = false;
      try {
        const remote = await draftWrites.run(() => loadRecordDraft(organizationId, draftKey));
        const restored = remote && normalizeWizardDraft(remote.payload);
        if (remote && restored) {
          const applied = applyRemoteDraft(remote);
          recovered = restored.selectedChildIds.includes(selection.childId) && applied;
          if (recovered) { setChildTakeover(null); setSaveNotice(`${selection.childName}の引き継ぎ済み内容を再取得しました。`); }
        }
      } catch { /* Keep both the current input and confirmation available. */ }
      if (!recovered) {
        const message = String((error as { message?: unknown })?.message || '引き継げませんでした。入力内容は保持しています。通信状態・端末の権限を確認し、再試行してください。');
        setChildTakeoverError(message.includes('DRAFT_CONFLICT')
          ? 'この画面の下書きが別端末で更新されています。入力内容は保持しています。確認画面を閉じ、最新の下書きを確認してから再試行してください。'
          : message);
      }
      onDraftChanged?.();
    } finally {
      childTakeoverInProgress.current = false; saveInProgress.current = false;
      setChildTakeoverBusy(false);
    }
  };

  useEffect(() => {
    if (!childTakeover) return;
    const opener = document.activeElement;
    childTakeoverDialog.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault(); event.stopPropagation();
        if (!childTakeoverInProgress.current) setChildTakeover(null);
      }
      if (event.key === 'Tab') {
        const buttons = [...(childTakeoverDialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || [])];
        if (!buttons.length) { event.preventDefault(); return; }
        if (event.shiftKey && document.activeElement === buttons[0]) { event.preventDefault(); buttons.at(-1)?.focus(); }
        else if (!event.shiftKey && document.activeElement === buttons.at(-1)) { event.preventDefault(); buttons[0].focus(); }
      }
    };
    document.addEventListener('keydown', keydown, true);
    return () => { document.removeEventListener('keydown', keydown, true); if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }); };
  }, [childTakeover]);

  const toggleChild = (childId: string) => {
    if (initialRecord) return;
    if(addingChildren&&wizard.selectedChildIds.includes(childId))return;
    const lockOwner = lockedChildren[`${wizard.date}:${childId}`];
    if (lockOwner) {
      setStepError(`${lockOwner}が同日の記録を入力中のため、この児童は選択できません。ホームから入力状況を確認できます。`);
      return;
    }
    setWizard((previous) => {
      const selected = previous.selectedChildIds.includes(childId);
      const selectedChildIds = selected
        ? previous.selectedChildIds.filter((id) => id !== childId)
        : [...previous.selectedChildIds, childId];
      const childDrafts = { ...previous.childDrafts };
      const childTemplateIds = { ...previous.childTemplateIds };
      const recommendedTemplate = recommendedTemplateForChild(childId, previous.date);
      if (!selected && !childTemplateIds[childId]) childTemplateIds[childId] = recommendedTemplate?.id || previous.selectedTemplateId;
      if (!selected && !childDrafts[childId]) childDrafts[childId] = createChildDraft(recommendedTemplate);
      const activeChildId = selected && previous.activeChildId === childId
        ? selectedChildIds[0] || ''
        : previous.activeChildId || childId;
      return { ...previous, selectedChildIds, activeChildId, childDrafts, childTemplateIds };
    });
  };

  useEffect(()=>{
    if(!entryRequest||entryApplied.current===entryRequest.requestId||!draftReady||initialRecord||readOnly||entryManagerOpen||draftStatus==='error')return;
    if(entryRequest.childId&&(!statusReady||savedStatusError)&&!savedByChild.has(entryRequest.childId))return;
    entryApplied.current=entryRequest.requestId;
    if(entryRequest.date&&entryRequest.date!==wizard.date){setStepError('記録の日付が変わっています。入力中の内容を保持しました。日付を確認してください。');return;}
    const childId=entryRequest.childId;
    if(childId&&savedByChild.has(childId)){void openSavedReview(savedByChild.get(childId)!);return;}
    if(childId&&(!childrenList.some(child=>child.id===childId)||lockedChildren[`${wizard.date}:${childId}`])){setStepError('この児童は別の入力画面で入力中か、利用状態が変わっています。記録状況を確認してください。');return;}
    entryReturnStep.current=Math.max(2,wizard.currentStepIndex);
    setAddingChildren(entryRequest.chooseChildren);
    setWizard(previous=>{
      const selected=childId&&previous.selectedChildIds.includes(childId),template=childId?recommendedTemplateForChild(childId,previous.date):undefined;
      const draft=childId?(previous.childDrafts[childId]||createChildDraft(template)):undefined;
      const stepId=childId?(previous.childStepIds[childId]||'attendance'):undefined;
      const index=childId?Math.max(2,buildStepsForTemplate(template,draft).findIndex(step=>step.id===stepId)):1;
      return {...previous,currentStepIndex:entryRequest.chooseChildren?1:index,
        selectedChildIds:childId&&!selected?[...previous.selectedChildIds,childId]:previous.selectedChildIds,
        activeChildId:childId||previous.activeChildId,
        childTemplateIds:childId?{...previous.childTemplateIds,[childId]:previous.childTemplateIds[childId]||template?.id||previous.selectedTemplateId}:previous.childTemplateIds,
        childDrafts:childId?{...previous.childDrafts,[childId]:draft!}:previous.childDrafts};
    });
    setStepError(null);
    if(childId)setSaveNotice('同じ日付の入力画面を開きました。児童タブで切り替えながら入力できます。');
    // The request is consumed exactly once, only after remote hydration finishes.
  },[entryRequest?.requestId,draftReady,entryManagerOpen,draftStatus,readOnly,initialRecord,savedStatus,statusReady,savedStatusError,savedRecords]);

  const openChildAddition=()=>{
    if(editingDisabled||initialRecord)return;
    entryReturnStep.current=Math.max(2,wizard.currentStepIndex);
    setAddingChildren(true);setStepError(null);
    setWizard(previous=>({...previous,currentStepIndex:1}));
    formElement.current?.scrollIntoView({behavior:'smooth',block:'start'});
  };
  const manageOwnEntries=async()=>{
    if(!onManageOwnDrafts||editingDisabled||!draftReady||isSaving||savingChildId)return;
    setPreparingEntry(true);saveInProgress.current=true;setStepError(null);
    try{
      const payload={...wizard,updatedAt:new Date().toISOString()};
      if(!writeLocalDraft(payload))throw Error('端末内に入力を保持できません。画面を閉じず、管理者へ確認してください。');
      await draftWrites.idle();
      if(organizationId&&userId&&wizard.selectedChildIds.length){
        const saved=await saveRecordDraft(organizationId,userId,draftKey,payload,{deviceId,expectedRevision:remoteRevision.current,recorderId:wizard.recorderId||null});
        acknowledgeDraft(payload,saved);writeLocalDraft(currentWizard.current,true);
      }
      await onManageOwnDrafts(wizard.date);
    }catch(error){setStepError(describeDraftSaveError(error,allowLocalSensitiveStorage));}
    finally{saveInProgress.current=false;setPreparingEntry(false);}
  };

  useEffect(()=>{
    if(!prepareUserSwitchRef)return;
    prepareUserSwitchRef.current=async()=>{
      if(readOnly)return ()=>{};
      if(!draftReady||isSaving||savingChildId||pendingCompletion||entryManagerOpen||preparingEntry||preparingUserSwitch||draftWriteBlocked||conflictResolutionInProgress.current||syncConflict.current)throw Error('記録の保存・同期状態を確認してから切り替えてください。入力内容は残しています。');
      if(!wizard.selectedChildIds.length)return ()=>{};
      setPreparingUserSwitch(true);saveInProgress.current=true;
      const release=()=>{saveInProgress.current=false;setPreparingUserSwitch(false);};
      try{
        const payload={...wizard,updatedAt:new Date().toISOString()};
        if(!writeLocalDraft(payload))throw Error('端末内に入力を保持できません。画面を閉じず、管理者へ確認してください。');
        await draftWrites.idle();
        if(organizationId&&userId){
          const saved=await saveRecordDraft(organizationId,userId,draftKey,payload,{deviceId,expectedRevision:remoteRevision.current,recorderId:wizard.recorderId||null});
          acknowledgeDraft(payload,saved);writeLocalDraft(currentWizard.current,true);
        }
        return release;
      }catch(cause){release();throw Error(describeDraftSaveError(cause,allowLocalSensitiveStorage)+' ユーザーは切り替えていません。');}
    };
    return()=>{prepareUserSwitchRef.current=null;};
    // Register the latest editor snapshot; the explicit switch waits for its queued writes.
  },[prepareUserSwitchRef,wizard,draftReady,isSaving,savingChildId,pendingCompletion,entryManagerOpen,preparingEntry,preparingUserSwitch,draftWriteBlocked,readOnly,organizationId,userId,draftKey,deviceId,allowLocalSensitiveStorage,draftWrites]);

  const updateFieldAnswer = (
    sectionId: string,
    fieldId: string,
    updates: Partial<SectionFieldAnswer>,
  ) => {
    if (!wizard.activeChildId) return;
    updateChildDraft(wizard.activeChildId, (raw) => {
      const draft = unskip(raw, `field-${sectionId}-${fieldId}`);
      const section = draft.sectionAnswers[sectionId] || { sectionId, sectionTitle: '', answers: {} };
      const answer = section.answers[fieldId] || { value: '', note: '' };
      return {
        ...draft,
        sectionAnswers: {
          ...draft.sectionAnswers,
          [sectionId]: {
            ...section,
            answers: {
              ...section.answers,
              [fieldId]: { ...answer, ...updates },
            },
          },
        },
      };
    });
  };

  const updateField = (sectionId: string, fieldId: string, value: string, note?: string) => {
    const updates: Partial<SectionFieldAnswer> = { value };
    if (note !== undefined) updates.note = note;
    updateFieldAnswer(sectionId, fieldId, updates);
  };

  const updateSection = (sectionId: string, updates: Partial<SectionAnswer>) => {
    if (!wizard.activeChildId || !currentStep) return;
    updateChildDraft(wizard.activeChildId, (raw) => {
      const draft = unskip(raw, currentStep.id);
      const section = draft.sectionAnswers[sectionId] || { sectionId, sectionTitle: '', answers: {} };
      return { ...draft, sectionAnswers: { ...draft.sectionAnswers, [sectionId]: { ...section, ...updates } } };
    });
  };

  const updateABC = (
    sectionId: string,
    key: 'behavior' | 'consequence' | 'antecedent' | 'summary' | 'freeText',
    value: string,
  ) => {
    const section = activeChildDraft?.sectionAnswers[sectionId];
    updateSection(sectionId, {
      abcAnalysis: {
        inputMode: section?.abcAnalysis?.inputMode || 'abc',
        behavior: section?.abcAnalysis?.behavior || '',
        consequence: section?.abcAnalysis?.consequence || '',
        antecedent: section?.abcAnalysis?.antecedent || '',
        summary: section?.abcAnalysis?.summary || '',
        freeText: section?.abcAnalysis?.freeText || '',
        [key]: value,
      },
      ...(key === 'summary' || key === 'freeText' ? { detailText: value } : {}),
    });
  };

  const setABCInputMode = (sectionId: string, inputMode: 'abc' | 'free') => {
    const section = activeChildDraft?.sectionAnswers[sectionId];
    updateSection(sectionId, {
      abcAnalysis: {
        inputMode,
        behavior: section?.abcAnalysis?.behavior || '',
        consequence: section?.abcAnalysis?.consequence || '',
        antecedent: section?.abcAnalysis?.antecedent || '',
        summary: section?.abcAnalysis?.summary || '',
        freeText: section?.abcAnalysis?.freeText || '',
      },
      detailText: inputMode === 'free'
        ? section?.abcAnalysis?.freeText || ''
        : section?.abcAnalysis?.summary || '',
    });
  };

  const fieldForStep = (step: WizardStep, template = activeTemplate) => step.field || template?.sections
    .find((section) => section.id === step.sectionId)?.fields
    .find((field) => field.id === step.fieldId);

  const fieldIsVisible = (field: TemplateField, childDraft?: ChildDraft, sectionId?: string) => {
    const visibleConditions = field.visibleWhen
      ? Array.isArray(field.visibleWhen) ? field.visibleWhen : [field.visibleWhen]
      : [];
    const visible = visibleConditions.every((condition) => {
      const controllingValue = childDraft?.sectionAnswers[sectionId || '']?.answers[condition.fieldId]?.value;
      const expectedValues = Array.isArray(condition.equals) ? condition.equals : [condition.equals];
      return expectedValues.includes(controllingValue || '');
    });
    if (!visible) return false;
    if (!field.hiddenWhen) return true;
    const hiddenConditions = Array.isArray(field.hiddenWhen) ? field.hiddenWhen : [field.hiddenWhen];
    const hidden = hiddenConditions.some((condition) => {
      const controllingValue = childDraft?.sectionAnswers[sectionId || '']?.answers[condition.fieldId]?.value;
      const expectedValues = Array.isArray(condition.equals) ? condition.equals : [condition.equals];
      return expectedValues.includes(controllingValue || '');
    });
    return !hidden;
  };

  const stepIsVisible = (step: WizardStep, childDraft?: ChildDraft, template = activeTemplate, childId = wizard.activeChildId) => {
    const dailyPlan = dailyChildPlans.find((plan) => plan.childId === childId && plan.date === wizard.date);
    if (dailyPlan && !isUnifiedTemplate(template)) {
      if (step.kind === 'snack' && !dailyPlan.hasSnack) return false;
      if (isStructuredHolidayTemplate(template)) {
        if (step.sectionId === 'morning' && !dailyPlan.hasMorningProgram) return false;
        if (step.sectionId === 'lunch' && !dailyPlan.hasLunch) return false;
        if (step.sectionId === 'afternoon' && !dailyPlan.hasAfternoonProgram) return false;
      }
    }
    if (
      childDraft?.attendance.includes('欠席')
      && !['attendance', 'review'].includes(step.kind)
    ) return false;
    if (step.kind !== 'field') return true;
    const field = fieldForStep(step, template);
    return field ? fieldIsVisible(field, childDraft, step.sectionId) : false;
  };

  // The question index reports whether the user answered the question itself.
  // Missing nested detail is surfaced by the pre-save checks as a targeted
  // warning instead of contradicting the visible selected answer.
  const fieldAnswerIsComplete = (_field: TemplateField, answer?: SectionFieldAnswer) => Boolean(answer?.value?.trim());

  const answerStatus = (step: WizardStep, childDraft?: ChildDraft, template = activeTemplate): AnswerStatus => {
    if (!childDraft) return 'unanswered';
    if (childDraft.skippedQuestionIds.includes(step.id)) return 'skipped';
    const section = step.sectionId ? childDraft.sectionAnswers[step.sectionId] : undefined;
    switch (step.kind) {
      case 'attendance': return childDraft.attendance ? 'answered' : 'unanswered';
      case 'expression': return childDraft.expressions.length > 0 ? 'answered' : 'unanswered';
      case 'snack': return childDraft.snack ? 'answered' : 'unanswered';
      case 'section-subtitle': return section?.subTitleValue?.trim() ? 'answered' : 'unanswered';
      case 'field': {
        const field = fieldForStep(step, template);
        return field && fieldAnswerIsComplete(field, section?.answers?.[step.fieldId || ''])
          ? 'answered'
          : 'unanswered';
      }
      case 'abc-behavior': return section?.abcAnalysis?.behavior?.trim() ? 'answered' : 'unanswered';
      case 'abc-consequence': return section?.abcAnalysis?.consequence?.trim() ? 'answered' : 'unanswered';
      case 'abc-antecedent': return section?.abcAnalysis?.antecedent?.trim() ? 'answered' : 'unanswered';
      case 'abc-summary': return section?.abcAnalysis?.summary?.trim() ? 'answered' : 'unanswered';
      case 'abc-sequence':
        return section?.abcAnalysis?.inputMode === 'free'
          ? section.abcAnalysis.freeText?.trim() ? 'answered' : 'unanswered'
          : section?.abcAnalysis?.summary?.trim()
            || (section?.abcAnalysis?.antecedent?.trim() && section?.abcAnalysis?.behavior?.trim() && section?.abcAnalysis?.consequence?.trim())
            ? 'answered'
            : 'unanswered';
      default: return 'answered';
    }
  };

  const perChildStepsFrom = (template?: Template, draft?: ChildDraft) => buildStepsForTemplate(template, draft)
    .filter((step) => !['template', 'children', 'date', 'recorder', 'modules', 'review'].includes(step.kind));
  const allPerChildSteps = perChildStepsFrom(activeTemplate, activeChildDraft);
  const pageGroupKey = (step?: WizardStep) => {
    if (!step) return '';
    if (isUnifiedTemplate(activeTemplate)) {
      if (step.kind === 'attendance' || step.kind === 'expression' || step.sectionId === 'life') return 'arrival';
      if (step.kind === 'modules') return 'modules';
      if (step.moduleId) return `module:${step.moduleId}`;
      return step.id;
    }
    if (!isStructuredWeekdayTemplate(activeTemplate) && !isStructuredHolidayTemplate(activeTemplate)) return step.id;
    if (['attendance', 'expression', 'field-life-fatigue'].includes(step.id)) return 'arrival';
    if (
      ['field-life-preparation', 'field-life-response_to_prompt'].includes(step.id)
      || (step.id === 'snack' && isStructuredWeekdayTemplate(activeTemplate))
    ) return 'readiness';
    if (step.kind === 'field' && /_study_(homework|attitude|extras|posture)$/.test(step.fieldId || '')) {
      return `${step.sectionId}:${(step.fieldId || '').replace(/_study_(homework|attitude|extras|posture)$/, '')}:study`;
    }
    if (step.kind === 'field' && /_pc_(content|finger|posture|transition)$/.test(step.fieldId || '')) {
      return `${step.sectionId}:${(step.fieldId || '').replace(/_pc_(content|finger|posture|transition)$/, '')}:pc`;
    }
    if (step.kind === 'field' && /_activity_(content|initiative)$/.test(step.fieldId || '')) {
      return `${step.sectionId}:activity`;
    }
    return step.id;
  };
  const pageTitle = (step?: WizardStep) => {
    const key = pageGroupKey(step);
    if (key === 'arrival') return '来所時の様子';
    if (key === 'modules') return '何を記録しますか？';
    if (key.startsWith('module:')) return step?.moduleType ? RECORD_MODULE_LABELS[step.moduleType] : '記録項目';
    if (key === 'readiness') return isStructuredWeekdayTemplate(activeTemplate)
      ? '準備・おやつ・声掛けへの反応'
      : '準備・声掛けへの反応';
    if (key.endsWith(':study')) return '学習の様子';
    if (key.endsWith(':pc')) return 'パソコン学習の様子';
    if (key.endsWith(':activity')) return '活動の様子';
    return step?.title || '';
  };
  const pageStepsFor = (step?: WizardStep, draft = activeChildDraft) => {
    if (!step) return [];
    const key = pageGroupKey(step);
    const visibleSteps = allPerChildSteps.filter((candidate) =>
      pageGroupKey(candidate) === key && stepIsVisible(candidate, draft)
    );
    const postureFirst = key.endsWith(':study')
      || key.endsWith(':pc')
      || (key.startsWith('module:') && (step.moduleType === 'study' || step.moduleType === 'pc'));
    if (!postureFirst) return visibleSteps;
    return [...visibleSteps].sort((left, right) => {
      const leftIsPosture = /_(study|pc)_posture$/.test(left.fieldId || '');
      const rightIsPosture = /_(study|pc)_posture$/.test(right.fieldId || '');
      return Number(rightIsPosture) - Number(leftIsPosture);
    });
  };
  const childStepsForDraft = (draft?: ChildDraft, childId = wizard.activeChildId) => {
    const template = templateForChild(childId);
    return perChildStepsFrom(template, draft).filter((step) => stepIsVisible(step, draft, template, childId));
  };
  const perChildSteps = childStepsForDraft(activeChildDraft, wizard.activeChildId);
  const unansweredForChild = (childId: string) => {
    const template = templateForChild(childId);
    return childStepsForDraft(wizard.childDrafts[childId], childId)
      .filter((step) => answerStatus(step, wizard.childDrafts[childId], template) === 'unanswered');
  };
  const skippedForChild = (childId: string) => {
    const template = templateForChild(childId);
    return childStepsForDraft(wizard.childDrafts[childId], childId)
      .filter((step) => answerStatus(step, wizard.childDrafts[childId], template) === 'skipped');
  };

  const currentPageSteps = pageStepsFor(currentStep);

  useEffect(() => {
    const target = jumpTargetRef.current;
    if (target?.childId === wizard.activeChildId && currentPageSteps.some((step) => step.id === target.stepId)) {
      setExpandedGroupStepId(target.stepId);
      jumpTargetRef.current = null;
      let followUpFrame = 0;
      const frame = window.requestAnimationFrame(() => {
        followUpFrame = window.requestAnimationFrame(() => {
          document.getElementById(`group-question-${target.stepId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      });
      return () => { window.cancelAnimationFrame(frame); window.cancelAnimationFrame(followUpFrame); };
    }
    jumpTargetRef.current = null;
    setExpandedGroupStepId(null);
  }, [currentStep?.id, wizard.activeChildId, jumpRequestId]);

  const groupedStepSummary = (step: WizardStep, status: AnswerStatus) => {
    if (status === 'skipped') return 'スキップ済み';
    const section = step.sectionId ? activeChildDraft?.sectionAnswers[step.sectionId] : undefined;
    let summary = '';
    if (step.kind === 'attendance') {
      summary = [activeChildDraft?.attendance, activeChildDraft?.attendanceNote].filter(Boolean).join('・');
    } else if (step.kind === 'expression') {
      summary = [...(activeChildDraft?.expressions || []), activeChildDraft?.expressionNote || ''].filter(Boolean).join('・');
    } else if (step.kind === 'snack') {
      summary = [activeChildDraft?.snack, activeChildDraft?.snackNote].filter(Boolean).join('・');
    } else if (step.kind === 'field') {
      const answer = section?.answers?.[step.fieldId || ''];
      summary = [answer?.value, answer?.note].filter(Boolean).join('・');
    }
    if (summary) return summary.length > 120 ? `${summary.slice(0, 120)}…` : summary;
    return /_(study|pc)_posture$/.test(step.fieldId || '')
      ? '変化があった時にすぐ入力できます'
      : 'タップして入力';
  };

  const questionIndexGroupLabel = (step: WizardStep) => {
    const key = pageGroupKey(step);
    if (key === 'arrival') return '来所時の様子';
    if (key.startsWith('module:')) return step.moduleType ? RECORD_MODULE_LABELS[step.moduleType] : '記録項目';
    if (key === 'readiness') return '生活の様子';
    const sectionTitle = activeTemplate?.sections.find((section) => section.id === step.sectionId)?.title;
    if (key.endsWith(':study')) return `${sectionTitle || ''}・学習`;
    if (key.endsWith(':pc')) return `${sectionTitle || ''}・パソコン`;
    if (key.endsWith(':activity')) return `${sectionTitle || ''}・活動`;
    if (step.sectionId === 'life') return '生活の様子';
    if (step.sectionId === 'lunch') return '昼食';
    if (step.kind === 'snack') return 'おやつ';
    if (step.kind === 'abc-sequence') return '特記';
    return sectionTitle || 'その他';
  };

  const draftPreviewLabel = (step: WizardStep) => {
    if (step.kind === 'attendance') return '本日の出欠';
    if (step.kind === 'expression') return '来所時の表情';
    if (step.kind === 'snack') return 'おやつ';
    if (step.kind === 'field') return fieldForStep(step)?.label.replace(/[【】]/g, '') || step.title;
    if (step.kind === 'section-subtitle') return step.title;
    if (step.kind === 'abc-behavior') return 'B（行動）';
    if (step.kind === 'abc-consequence') return 'C（結果）';
    if (step.kind === 'abc-antecedent') return 'A（きっかけ）';
    if (step.kind === 'abc-summary' || step.kind === 'abc-sequence') return '特記';
    return step.title;
  };

  const draftPreviewValue = (step: WizardStep, childDraft: ChildDraft | undefined, status: AnswerStatus) => {
    if (status === 'skipped') return 'スキップ済み';
    if (status === 'unanswered' || !childDraft) return '未回答';
    const section = step.sectionId ? childDraft.sectionAnswers[step.sectionId] : undefined;
    if (step.kind === 'attendance') {
      return [childDraft.attendance, childDraft.attendanceNote].filter(Boolean).join('・');
    }
    if (step.kind === 'expression') {
      return [...childDraft.expressions, childDraft.expressionNote || ''].filter(Boolean).join('・');
    }
    if (step.kind === 'snack') {
      return [childDraft.snack, childDraft.snackNote].filter(Boolean).join('・');
    }
    if (step.kind === 'section-subtitle') return section?.subTitleValue?.trim() || '未回答';
    if (step.kind === 'field') {
      const answer = section?.answers?.[step.fieldId || ''];
      return [answer?.value?.trim(), answer?.note?.trim()].filter(Boolean).join('\n') || '未回答';
    }
    const abc = section?.abcAnalysis;
    if (step.kind === 'abc-behavior') return abc?.behavior?.trim() || '未回答';
    if (step.kind === 'abc-consequence') return abc?.consequence?.trim() || '未回答';
    if (step.kind === 'abc-antecedent') return abc?.antecedent?.trim() || '未回答';
    if (step.kind === 'abc-summary') return abc?.summary?.trim() || '未回答';
    if (step.kind === 'abc-sequence') {
      if (abc?.inputMode === 'free') return abc.freeText?.trim() || '未回答';
      return abc?.summary?.trim() || [
        abc?.antecedent?.trim() ? `A：${abc.antecedent.trim()}` : '',
        abc?.behavior?.trim() ? `B：${abc.behavior.trim()}` : '',
        abc?.consequence?.trim() ? `C：${abc.consequence.trim()}` : '',
      ].filter(Boolean).join('\n') || '未回答';
    }
    return '回答済み';
  };

  const draftPreviewChildren = wizard.selectedChildIds.map<DraftPreviewChild>((childId) => {
    const childDraft = wizard.childDrafts[childId];
    const childTemplate = templateForChild(childId);
    const childSteps = childStepsForDraft(childDraft, childId);
    const entries = childSteps.map<DraftPreviewEntry>((step) => {
      const status = answerStatus(step, childDraft, childTemplate);
      return {
        id: step.id,
        label: draftPreviewLabel(step),
        value: draftPreviewValue(step, childDraft, status),
        status,
      };
    });
    const groups = entries.reduce<DraftPreviewGroup[]>((result, entry, index) => {
      const label = questionIndexGroupLabel(childSteps[index]);
      const group = result.find((item) => item.label === label);
      if (group) group.entries.push(entry);
      else result.push({ label, entries: [entry] });
      return result;
    }, []);
    return {
      id: childId,
      name: childrenList.find((child) => child.id === childId)?.name || '名称未登録',
      groups,
      answered: entries.filter((entry) => entry.status === 'answered').length,
      skipped: entries.filter((entry) => entry.status === 'skipped').length,
      total: entries.length,
    };
  });

  const readOnlyNavigationChildren = (() => {
    const byChildId = new Map<string, DraftPreviewNavigationChild>();
    readOnlyDrafts
      .filter((draft) => !wizard.date || !draft.date || draft.date === wizard.date)
      .forEach((draft) => {
        draft.selectedChildIds.forEach((childId) => {
          if (byChildId.has(childId)) return;
          byChildId.set(childId, {
            childId,
            childName: childrenList.find((child) => child.id === childId)?.name || '名称未登録',
            draftKey: draft.draftKey,
            ownerName: draft.recorderName,
          });
        });
      });
    return [
      ...childrenList.filter((child) => byChildId.has(child.id)).map((child) => byChildId.get(child.id)!),
      ...[...byChildId.values()].filter((item) => !childrenList.some((child) => child.id === item.childId)),
    ];
  })();

  if (readOnly) {
    return (
      <DraftProgressOverview
        loading={!draftReady}
        ownerName={readOnlyOwnerName}
        date={wizard.date}
        templateName={activeTemplate?.name}
        recorderName={wizard.recorderName}
        updatedAt={wizard.updatedAt}
        children={draftPreviewChildren}
        initialChildId={readOnlyInitialChildId}
        currentDraftKey={draftKey}
        navigationChildren={readOnlyNavigationChildren}
        onSelectNavigationChild={(item) => onReadOnlyDraftChange?.(item.draftKey, item.ownerName, item.childId)}
        onBack={onBackToRecordStatus}
      />
    );
  }

  const unansweredCount = perChildSteps.filter((step) => answerStatus(step, activeChildDraft) === 'unanswered').length;
  const skippedCount = perChildSteps.filter((step) => answerStatus(step, activeChildDraft) === 'skipped').length;
  const indexedQuestionSteps = questionIndexMode === 'unanswered'
    ? perChildSteps.filter((step) => answerStatus(step, activeChildDraft) === 'unanswered')
    : perChildSteps;
  const indexedQuestionGroups = indexedQuestionSteps.reduce<Array<{ label: string; steps: WizardStep[] }>>((groups, step) => {
    const label = questionIndexGroupLabel(step);
    const existing = groups.find((group) => group.label === label);
    if (existing) existing.steps.push(step);
    else groups.push({ label, steps: [step] });
    return groups;
  }, []).map((group) => ({
    ...group,
    steps: [...group.steps].sort((left, right) => {
      const leftIsPosture = /_(study|pc)_posture$/.test(left.fieldId || '');
      const rightIsPosture = /_(study|pc)_posture$/.test(right.fieldId || '');
      return Number(rightIsPosture) - Number(leftIsPosture);
    }),
  }));

  const getPreSaveChecks = (childIds = wizard.selectedChildIds): PreSaveCheck[] => {
    const checks: PreSaveCheck[] = [];
    childIds.forEach((childId) => {
      const childName = childrenList.find((child) => child.id === childId)?.name || '児童';
      const childTemplate = templateForChild(childId);
      const childPerSteps = perChildStepsFrom(childTemplate, wizard.childDrafts[childId]);
      const dailyPlan = dailyChildPlans.find((plan) => plan.childId === childId && plan.date === wizard.date);
      const draft = wizard.childDrafts[childId] || createChildDraft(childTemplate);
      Object.entries(draft.sectionAnswers as Record<string,SectionAnswer>).forEach(([sectionId, section]) => {
        Object.entries(section.answers).forEach(([fieldId, answer]) => {
          const issue = evidenceScopeIssue(answer.nestedDetails, childId, wizard.date, organizationId);
          if (issue) checks.push({id:`${childId}-${sectionId}-${fieldId}-lesson-scope`,childId,childName,level:'error',title:'Dレッスン実績の確認が必要です',detail:issue,stepId:findFieldStepId(childPerSteps,sectionId,fieldId)});
        });
      });
      const unanswered = unansweredForChild(childId);
      const skipped = skippedForChild(childId);

      if (unanswered.length > 0) {
        checks.push({
          id: `${childId}-unanswered`,
          childId,
          childName,
          level: 'warning',
          title: `未回答が${unanswered.length}件あります`,
          detail: '回答漏れでないか、質問一覧から確認してください。',
          stepId: unanswered[0]?.id,
        });
      }
      if (skipped.length > 0) {
        checks.push({
          id: `${childId}-skipped`,
          childId,
          childName,
          level: 'info',
          title: `スキップが${skipped.length}件あります`,
          detail: '意図してスキップした項目か確認してください。',
          stepId: skipped[0]?.id,
        });
      }

      // 欠席時は出欠だけを記録対象とし、以降の必須項目を検査しない。
      if (draft.attendance.includes('欠席')) return;

      const sectionsToCheck = childTemplate
        ? [
            ...childTemplate.sections,
            ...(isUnifiedTemplate(childTemplate)
              ? draft.recordModules.map((module) => ({
                  id: moduleSectionId(module.id),
                  title: RECORD_MODULE_LABELS[module.type],
                  fields: fieldsForRecordModule(module.type),
                }))
              : []),
          ]
        : [];

      sectionsToCheck.forEach((section) => {
        if (isStructuredHolidayTemplate(childTemplate) && dailyPlan) {
          if (section.id === 'morning' && !dailyPlan.hasMorningProgram) return;
          if (section.id === 'lunch' && !dailyPlan.hasLunch) return;
          if (section.id === 'afternoon' && !dailyPlan.hasAfternoonProgram) return;
        }
        const sectionAnswer = draft.sectionAnswers[section.id];
        section.fields.forEach((field) => {
          if (!fieldIsVisible(field, draft, section.id)) return;
          const answer = sectionAnswer?.answers?.[field.id];
          const stepId = findFieldStepId(childPerSteps, section.id, field.id);
          if (field.required && !answer?.value?.trim() && (!stepId || !draft.skippedQuestionIds.includes(stepId))) {
            checks.push({
              id: `${childId}-${stepId}-required`,
              childId,
              childName,
              level: 'error',
              title: `${section.title}：${field.label}は必須です`,
              detail: '入力してから保存してください。',
              stepId,
            });
          }
          if (field.type === 'homework_subjects' && answer?.nestedDetails?.schoolHomework==='ある' && !answer.nestedDetails.homeworkOutcome) {
            checks.push({id:`${childId}-${stepId}-outcome`,childId,childName,level:'warning',title:'宿題の取り組み結果が未選択です',detail:'「取り組みはどうでしたか？」の選択肢を確認してください。',stepId});
          }
          if (field.type === 'homework_subjects' && answer && !/_study_homework$/.test(field.id)) {
            const incomplete = getIncompleteHomeworkSubjects(answer);
            incomplete.forEach((subject) => {
              checks.push({
                id: `${childId}-${stepId}-homework-${subject}`,
                childId,
                childName,
                level: 'warning',
                title: `${subject}の詳しい内容が未入力です`,
                detail: '教科を選択した直下の教材または自由記入欄を確認してください。',
                stepId,
                focusSubject: subject,
              });
            });
          }
          if (field.type === 'study_extras' && answer?.nestedDetails) {
            getIncompleteStudyExtras(answer.nestedDetails).forEach(({ selection, missing }) => {
              checks.push({
                id: `${childId}-${stepId}-study-extras-${selection}`,
                childId,
                childName,
                level: 'warning',
                title: `${selection}：${missing.join('・')}が未入力です`,
                detail: '選択した項目のすぐ下に表示される詳細欄を確認してください。',
                stepId,
                focusSubject: selection,
              });
            });
          }
          if (field.type === 'pc_activities' && answer?.nestedDetails) {
            let importedCount = 0;
            try { importedCount = readLessonEvidence(answer.nestedDetails).length; } catch { /* Reported by the evidence validation above. */ }
            getIncompletePcActivities(answer.nestedDetails,importedCount>0).forEach(({ selection, missing }) => {
              checks.push({
                id: `${childId}-${stepId}-pc-activities-${selection}`,
                childId,
                childName,
                level: 'warning',
                title: `${selection}：${missing.join('・')}が未入力です`,
                detail: '選択した項目のすぐ下に表示される詳細欄を確認してください。',
                stepId,
                focusSubject: selection,
              });
            });
          }
          if (field.type === 'meal_details') {
            const details = answer?.nestedDetails || {};
            const portion = String(details.portion || '').trim();
            const missing = [
              portion !== '食べていない' && !String(details.minutes || '').trim() ? '食事時間' : '',
              !portion ? '食べた量' : '',
            ].filter(Boolean);
            if (missing.length > 0) {
              checks.push({
                id: `${childId}-${stepId}-meal-details`,
                childId,
                childName,
                level: 'warning',
                title: `${missing.join('・')}が未入力です`,
                detail: portion === '食べていない'
                  ? '食べた量を確認してください。食事時間は入力不要です。'
                  : '昼食の時間と食べた量を確認してください。',
                stepId,
              });
            }
          }
          if (field.type === 'hand_count' && answer?.value && answer.value !== 'タイピング練習に取り組んでいない') {
            const counts = parseHandCount(answer.value);
            if (!counts.left || !counts.right) {
              checks.push({
                id: `${childId}-${stepId}-hand-count`,
                childId,
                childName,
                level: 'warning',
                title: '左右どちらかの指本数が未入力です',
                detail: '左・右の両方を0～5本で入力するか、「タイピング練習に取り組んでいない」を選択してください。',
                stepId,
              });
            }
          }
          if (field.id.endsWith('_period3_type') && answer?.nestedDetails) {
            const details = answer.nestedDetails;
            const pcActivities = detailArray(details, 'pcActivities');
            const attempts = getWritingPracticeAttempts(details);
            if (String(details.mode || '') === 'パソコン'
              && pcActivities.includes('文章入力練習')
              && attempts.some((attempt) => !attempt.round.trim() || !attempt.characterCount.trim())) {
              checks.push({
                id: `${childId}-${stepId}-writing-practice`,
                childId,
                childName,
                level: 'warning',
                title: '文章入力練習の回または文字数が未入力です',
                detail: '取り組んだ各回の「回」と「文字数」を確認してください。',
                stepId,
              });
            }
          }
        });

        const abc = sectionAnswer?.abcAnalysis;
        if (abc?.inputMode === 'free') return;
        const abcCount = [abc?.antecedent, abc?.behavior, abc?.consequence]
          .filter((value) => value?.trim()).length;
        if (abcCount > 0 && abcCount < 3) {
          checks.push({
            id: `${childId}-${section.id}-abc`,
            childId,
            childName,
            level: 'warning',
            title: `${section.title}のABC記録が一部のみ入力されています`,
            detail: 'A（きっかけ）・B（行動）・C（結果）の3要素を確認してください。',
            stepId: childPerSteps.find((step) => step.sectionId === section.id && step.kind.startsWith('abc'))?.id,
          });
        }
      });

    });
    return checks;
  };

  const moveToStep = (index: number, childId = wizard.activeChildId) => {
    jumpTargetRef.current = null;
    setDetailJump(null);
    setStepError(null);
    setSaveError(null);
    const targetIndex = Math.max(0, Math.min(index, steps.length - 1));
    const targetStep = steps[targetIndex];
    const targetIsChildStep = targetStep && !['template', 'children', 'date', 'recorder', 'review'].includes(targetStep.kind);
    setWizard((previous) => ({
      ...previous,
      activeChildId: childId || previous.activeChildId,
      currentStepIndex: targetIndex,
      childStepIds: targetIsChildStep && childId
        ? { ...previous.childStepIds, [childId]: targetStep.id }
        : previous.childStepIds,
    }));
    document.getElementById('question-index')?.removeAttribute('open');
    document.getElementById('record-wizard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    if (!pendingModuleStepId) return;
    const targetIndex = steps.findIndex((step) => step.id === pendingModuleStepId);
    if (targetIndex < 0) return;
    setPendingModuleStepId(null);
    moveToStep(targetIndex);
    // moveToStep intentionally follows the latest dynamic module step list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingModuleStepId, steps]);

  const moveToChildStep = (childId: string, stepId: string, focusSubject?: string) => {
    const targetSteps = buildStepsForTemplate(templateForChild(childId), wizard.childDrafts[childId]);
    const targetIndex = targetSteps.findIndex((step) => step.id === stepId);
    if (targetIndex < 0) { setStepError('移動先の質問が見つかりません。入力内容を更新して再確認してください。'); return; }
    const targetStep = targetSteps[targetIndex];
    jumpTargetRef.current = { childId, stepId };
    setJumpRequestId((previous) => previous + 1);
    setDetailJump(focusSubject && targetStep.sectionId && targetStep.fieldId
      ? { childId, sectionId: targetStep.sectionId, fieldId: targetStep.fieldId, subject: focusSubject }
      : null);
    setStepError(null);
    setSaveError(null);
    setWizard((previous) => ({
      ...previous,
      activeChildId: childId,
      currentStepIndex: targetIndex,
      childStepIds: { ...previous.childStepIds, [childId]: stepId },
    }));
    document.getElementById('question-index')?.removeAttribute('open');
    document.getElementById('record-wizard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const switchChild = (childId: string) => {
    if (childId === wizard.activeChildId) return;
    childSwitchViewport.current = { childId, top: window.scrollY, left: window.scrollX };
    const rememberedStepId = wizard.childStepIds[childId];
    const targetTemplateSteps = buildStepsForTemplate(templateForChild(childId), wizard.childDrafts[childId]);
    // The module picker is intentionally excluded from unanswered-question
    // counts, but it is still a valid per-child return position.
    const rememberedTarget = targetTemplateSteps.find((step) => step.id === rememberedStepId);
    const firstUnanswered = unansweredForChild(childId)[0];
    const targetSteps = childStepsForDraft(wizard.childDrafts[childId], childId);
    const target = rememberedTarget || firstUnanswered || targetSteps[0]
      || targetTemplateSteps.find((step) => step.kind === 'modules');
    const targetIndex = target ? targetTemplateSteps.findIndex((step) => step.id === target.id) : wizard.currentStepIndex;
    setStepError(null);
    setSaveError(null);
    setWizard((previous) => ({
      ...previous,
      activeChildId: childId,
      currentStepIndex: Math.max(0, targetIndex),
      childStepIds: {
        ...previous.childStepIds,
        ...(currentStep && previous.activeChildId
          && !['template', 'children', 'date', 'recorder', 'review'].includes(currentStep.kind)
          ? { [previous.activeChildId]: currentStep.id }
          : {}),
        ...(target ? { [childId]: target.id } : {}),
      },
    }));
    document.getElementById('question-index')?.removeAttribute('open');
  };

  const handleChildTabDragStart = ({ active }: DragStartEvent) => {
    if (!reorderingChildTabs || editingDisabled) return;
    setDraggingChildId(String(active.id));
  };

  const handleChildTabDragEnd = ({ active, over }: DragEndEvent) => {
    setDraggingChildId(null);
    if (!over || editingDisabled || active.id === over.id) return;
    setWizard((previous) => {
      const sourceIndex = previous.selectedChildIds.indexOf(String(active.id));
      const targetIndex = previous.selectedChildIds.indexOf(String(over.id));
      if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return previous;
      return {
        ...previous,
        selectedChildIds: arrayMove(previous.selectedChildIds, sourceIndex, targetIndex),
      };
    });
  };

  const validateGlobalStep = () => {
    if (currentStep?.kind === 'template' && !activeTemplate) return '記録フォーマットを選択してください。';
    if (currentStep?.kind === 'children' && wizard.selectedChildIds.length === 0) return '対象児童を1名以上選択してください。';
    if (currentStep?.kind === 'date' && !wizard.date) return '記録日付を入力してください。';
    if (currentStep?.kind === 'recorder' && recorderProfiles.length === 0) {
      return '記録者名簿が未登録です。管理者または児発管に登録を依頼してください。';
    }
    if (
      currentStep?.kind === 'recorder' &&
      !wizard.recorderId &&
      !(initialRecord && wizard.recorderName.trim())
    ) {
      return '記録者を選択してください。';
    }
    return null;
  };

  const goNext = () => {
    const error = readOnly ? null : validateGlobalStep();
    if (error) return setStepError(error);
    if (currentStep?.moduleId && isUnifiedTemplate(activeTemplate)) {
      const moduleMenuIndex = steps.findIndex((step) => step.kind === 'modules');
      if (moduleMenuIndex >= 0) {
        moveToStep(moduleMenuIndex);
        return;
      }
    }
    const currentChildSteps = childStepsForDraft(activeChildDraft, wizard.activeChildId);
    const currentChildStepIndex = currentStep ? currentChildSteps.findIndex((step) => step.id === currentStep.id) : -1;
    if (currentChildStepIndex === currentChildSteps.length - 1 && currentChildStepIndex >= 0 && wizard.selectedChildIds.length > 1) {
      const activeIndex = wizard.selectedChildIds.indexOf(wizard.activeChildId);
      const remainingIds = [...wizard.selectedChildIds.slice(activeIndex + 1), ...wizard.selectedChildIds.slice(0, activeIndex)];
      const nextChildId = remainingIds.find((id) => unansweredForChild(id).length > 0);
      if (nextChildId) {
        const firstUnanswered = unansweredForChild(nextChildId)[0];
        const nextSteps = buildStepsForTemplate(templateForChild(nextChildId), wizard.childDrafts[nextChildId]);
        setStepError(null);
        setWizard((previous) => ({
          ...previous,
          activeChildId: nextChildId,
          currentStepIndex: Math.max(0, nextSteps.findIndex((step) => step.id === firstUnanswered.id)),
          childStepIds: { ...previous.childStepIds, [nextChildId]: firstUnanswered.id },
        }));
        return;
      }
    }
    const currentPageLastIndex = Math.max(
      wizard.currentStepIndex,
      ...currentPageSteps.map((step) => steps.findIndex((candidate) => candidate.id === step.id)),
    );
    let targetIndex = currentPageLastIndex + 1;
    while (targetIndex < steps.length) {
      const target = steps[targetIndex];
      const targetIsChildStep = !['template', 'children', 'date', 'recorder', 'review'].includes(target.kind);
      if (!targetIsChildStep || stepIsVisible(target, activeChildDraft)) break;
      targetIndex += 1;
    }
    moveToStep(targetIndex);
  };

  const goToReview = () => {
    const reviewIndex = steps.findIndex((step) => step.kind === 'review');
    if (reviewIndex < 0) return;
    moveToStep(reviewIndex);
  };

  const goPrevious = () => {
    if (currentStep?.moduleId && isUnifiedTemplate(activeTemplate)) {
      const moduleMenuIndex = steps.findIndex((step) => step.kind === 'modules');
      if (moduleMenuIndex >= 0) {
        moveToStep(moduleMenuIndex);
        return;
      }
    }
    const currentPageFirstIndex = Math.min(
      wizard.currentStepIndex,
      ...currentPageSteps.map((step) => steps.findIndex((candidate) => candidate.id === step.id)),
    );
    let targetIndex = currentPageFirstIndex - 1;
    while (targetIndex >= 0) {
      const target = steps[targetIndex];
      const targetIsChildStep = !['template', 'children', 'date', 'recorder', 'review'].includes(target.kind);
      if (!targetIsChildStep || stepIsVisible(target, activeChildDraft)) break;
      targetIndex -= 1;
    }
    moveToStep(targetIndex);
  };

  const toggleStepSkipped = (stepId: string) => {
    if (!wizard.activeChildId) return;
    updateChildDraft(wizard.activeChildId, (draft) => ({
      ...draft,
      skippedQuestionIds: draft.skippedQuestionIds.includes(stepId)
        ? draft.skippedQuestionIds.filter((id) => id !== stepId)
        : [...draft.skippedQuestionIds, stepId],
    }));
  };

  const skipCurrent = () => {
    if (!isChildStep || !currentStep) return;
    toggleStepSkipped(currentStep.id);
    goNext();
  };

  const renderField = (field: TemplateField, sectionId: string, compact = false) => {
    const answer = activeChildDraft?.sectionAnswers[sectionId]?.answers[field.id] || { value: field.defaultValue || '', note: '' };
    const studyFocus = /_study_attitude$/.test(field.id);
    if (studyFocus) compact = false;
    const selectedValues = answer.value ? answer.value.split('、').filter(Boolean) : [];
    const postureField = /_(study|pc)_posture$/.test(field.id);
    const ratingField = field.type === 'rating_scale' || field.type === 'fatigue_scale';
    const ratingOptions = studyFocus ? STUDY_FOCUS_SCALE_OPTIONS : field.options?.length
      ? field.options
      : field.type === 'fatigue_scale'
        ? [...FATIGUE_SCALE_OPTIONS]
        : [];
    return (
      <div className="space-y-4">
        {ratingField && <div>
          <div className={compact ? 'grid grid-cols-5 gap-1.5' : 'grid gap-2'}>{ratingOptions.map((option) => {
            const [level, label] = option.split('：');
            const selected = answer.value === option;
            return (
              <button
                key={option}
                type="button"
                onClick={() => {
                  if (!studyFocus) return updateField(sectionId, field.id, option);
                  const previousStudyAttitude = answer.nestedDetails?.previousStudyAttitude
                    || (answer.value && !STUDY_FOCUS_SCALE_OPTIONS.includes(answer.value) ? answer.value : '');
                  updateFieldAnswer(sectionId,field.id,{value:selected?'':option,nestedDetails:{...answer.nestedDetails, ...(previousStudyAttitude?{previousStudyAttitude}:{})}});
                }}
                aria-label={option}
                aria-pressed={selected}
                className={`${compact ? 'flex min-h-12 flex-col items-center justify-center rounded-xl border-2 px-1 py-1.5 text-center' : 'flex min-h-14 items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left'} transition-all ${
                  selected
                    ? 'border-teal-600 bg-teal-600 text-white shadow-sm'
                    : 'border-slate-300 bg-white text-slate-700'
                  }`}
              >
                <span className={`${compact ? 'text-lg' : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg'} font-black ${selected && !compact ? 'bg-white/20' : !compact ? 'bg-slate-100 text-slate-900' : ''}`}>{level}</span>
                {!compact && <span className="text-sm font-bold leading-relaxed sm:text-base">{label || option}</span>}
              </button>
            );
          })}</div>
          {compact && answer.value && <p className="mt-2 rounded-lg bg-teal-50 px-3 py-2 text-xs font-bold leading-relaxed text-teal-900">{answer.value}</p>}
          {!studyFocus && (field.scaleLowLabel || field.scaleHighLabel) && <div className="mt-2 flex justify-between gap-3 text-[11px] font-bold text-slate-500"><span>{field.scaleLowLabel}</span><span className="text-right">{field.scaleHighLabel}</span></div>}
          {studyFocus && (answer.nestedDetails?.previousStudyAttitude || (answer.value&&!STUDY_FOCUS_SCALE_OPTIONS.includes(answer.value)&&answer.value)) && <p className="mt-2 text-xs text-slate-600">従来の宿題への取り組み：{answer.nestedDetails?.previousStudyAttitude || answer.value}</p>}
        </div>}
        {field.type === 'radio' && !ratingField && field.options && !field.id.endsWith('_period3_type') && <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{field.options.map((option) => (
          <button key={option} type="button" onClick={() => updateField(sectionId, field.id, option)} className={`${choiceClass} ${answer.value === option ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>
            {answer.value === option && <Check className="inline w-4 h-4 mr-1" />}{option}
          </button>
        ))}</div>}
        {field.type === 'radio' && field.id.endsWith('_period3_type') && (
          <ThirdPeriodInput
            answer={answer}
            onChange={(nextAnswer) => updateFieldAnswer(sectionId, field.id, nextAnswer)}
          />
        )}
        {field.type === 'checkbox' && !postureField && field.options && <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{field.options.map((option) => {
          const selected = selectedValues.includes(option);
          return <button key={option} type="button" onClick={() => updateField(sectionId, field.id, (selected ? selectedValues.filter((item) => item !== option) : [...selectedValues, option]).join('、'))} className={`${choiceClass} text-left ${selected ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>{selected && <Check className="inline w-4 h-4 mr-1" />}{option}</button>;
        })}</div>}
        {field.type === 'homework_subjects' && /_study_homework$/.test(field.id) && <SchoolHomeworkInput answer={answer} onChange={next=>updateFieldAnswer(sectionId,field.id,next)}/>}
        {field.type === 'homework_subjects' && !/_study_homework$/.test(field.id) && (
          <HomeworkSubjectInput
            answer={answer}
            onChange={(nextAnswer) => updateFieldAnswer(sectionId, field.id, nextAnswer)}
            focusSubject={detailJump?.childId === wizard.activeChildId && detailJump.sectionId === sectionId && detailJump.fieldId === field.id ? detailJump.subject : undefined}
            focusRequestId={jumpRequestId}
          />
        )}
        {field.type === 'study_extras' && (
          <StudyExtrasInput
            answer={answer}
            onChange={(nextAnswer) => updateFieldAnswer(sectionId, field.id, nextAnswer)}
            focusSelection={detailJump?.childId === wizard.activeChildId && detailJump.sectionId === sectionId && detailJump.fieldId === field.id ? detailJump.subject : undefined}
            focusRequestId={jumpRequestId}
          />
        )}
        {field.type === 'pc_activities' && (
          <>
          <PcActivitiesInput
            answer={answer}
            onChange={(nextAnswer) => updateFieldAnswer(sectionId, field.id, nextAnswer)}
            focusSelection={detailJump?.childId === wizard.activeChildId && detailJump.sectionId === sectionId && detailJump.fieldId === field.id ? detailJump.subject : undefined}
            focusRequestId={jumpRequestId}
            importControl={lessonImportEnabled && organizationId && userId && activeChild ? <div key={`${organizationId}:${userId}:${wizard.activeChildId}:${wizard.date}:${sectionId}:${field.id}`}><LessonHistoryImport childId={wizard.activeChildId} childName={activeChild.name} date={wizard.date} organizationId={organizationId} actorId={userId} answer={answer} disabled={editingDisabled} onChange={next=>updateFieldAnswer(sectionId,field.id,next)}/></div> : undefined}
          />
          </>
        )}
        {(field.type === 'posture_observation' || postureField) && (
          <PostureObservationInput
            answer={answer}
            onChange={(nextAnswer) => updateFieldAnswer(sectionId, field.id, nextAnswer)}
          />
        )}
        {field.type === 'meal_details' && (
          <MealDetailsInput
            answer={answer}
            options={field.id === 'lunch_details'
              ? Array.from(new Set([...(field.options || []), '食べていない']))
              : field.options || ['完食', '半量食べた', '1/4食べた', '食べていない']}
            onChange={(nextAnswer) => updateFieldAnswer(sectionId, field.id, nextAnswer)}
          />
        )}
        {field.type === 'number' && <div className="flex items-center gap-3"><input type="number" value={answer.value} onChange={(event) => updateField(sectionId, field.id, event.target.value)} className={inputClass} />{field.unit && <span className="shrink-0 text-sm font-bold text-slate-600">{field.unit}</span>}</div>}
        {field.type === 'hand_count' && (() => {
          const notPracticed = answer.value === 'タイピング練習に取り組んでいない';
          const handCount = parseHandCount(answer.value);
          return <div className="space-y-3">
            <button type="button" onClick={() => updateField(sectionId, field.id, notPracticed ? '' : 'タイピング練習に取り組んでいない')} className={`flex min-h-12 w-full items-center gap-3 rounded-xl border-2 px-4 text-left text-sm font-bold ${notPracticed ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}><span className={`flex h-6 w-6 items-center justify-center rounded-md border ${notPracticed ? 'border-white bg-white/20' : 'border-slate-300'}`}>{notPracticed && <Check className="h-4 w-4" />}</span>タイピング練習に取り組んでいない</button>
            {!notPracticed && <div className="grid grid-cols-2 gap-3">
              <label className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-black text-slate-700">左
                <div className="mt-2 flex items-center gap-2"><input aria-label="左手の指本数" type="number" min="0" max="5" inputMode="numeric" value={handCount.left} onChange={(event) => updateField(sectionId, field.id, formatHandCount(clampHandCount(event.target.value), handCount.right))} className={inputClass} /><span className="font-bold">本</span></div>
              </label>
              <label className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-black text-slate-700">右
                <div className="mt-2 flex items-center gap-2"><input aria-label="右手の指本数" type="number" min="0" max="5" inputMode="numeric" value={handCount.right} onChange={(event) => updateField(sectionId, field.id, formatHandCount(handCount.left, clampHandCount(event.target.value)))} className={inputClass} /><span className="font-bold">本</span></div>
              </label>
            </div>}
          </div>;
        })()}
        {field.type === 'text' && <input type="text" value={answer.value} onChange={(event) => updateField(sectionId, field.id, event.target.value)} className={inputClass} />}
        {field.type === 'textarea' && <textarea rows={5} value={answer.value} onChange={(event) => updateField(sectionId, field.id, event.target.value)} className={inputClass} />}
        {field.type === 'time_select' && <input type="time" value={answer.value} onChange={(event) => updateField(sectionId, field.id, event.target.value)} className={inputClass} />}
        {field.hasNote
          && !['homework_subjects', 'study_extras', 'pc_activities', 'posture_observation', 'meal_details'].includes(field.type)
          && !postureField
          && !field.id.endsWith('_period3_type')
          && (!(field.noteVisibleWhen || /_(type)$/.test(field.id))
            || (Array.isArray(field.noteVisibleWhen || 'その他') ? field.noteVisibleWhen || ['その他'] : [field.noteVisibleWhen || 'その他']).includes(answer.value))
          && <PersistentNoteDetails hasContent={Boolean(answer.note)} summary={<>備考を入力（任意）{answer.note ? '・入力あり' : ''}</>}>
            <textarea rows={3} value={answer.note || ''} onChange={(event) => updateField(sectionId, field.id, answer.value, event.target.value)} placeholder={field.notePlaceholder || '補足事項を入力'} className={`${inputClass} mt-2`} />
          </PersistentNoteDetails>}
      </div>
    );
  };

  const renderGroupedQuestionBody = (step: WizardStep) => {
    if (step.kind === 'field') {
      const field = fieldForStep(step);
      return field && step.sectionId ? renderField(field, step.sectionId, true) : null;
    }
    if (step.kind === 'attendance') {
      return (
        <div className="min-w-0 max-w-full space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {(wizardQuestions.attendance.options || []).map((item) => (
              <button key={item} type="button" onClick={() => setAttendance(item)} className={`${choiceClass} ${activeChildDraft?.attendance === item ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
                {activeChildDraft?.attendance === item && <Check className="mr-1 inline h-4 w-4" />}{item}
              </button>
            ))}
          </div>
          {activeChildDraft?.attendance.includes('欠席') && <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm font-bold leading-relaxed text-sky-900">欠席のため、この後の支援中の質問は省略されます。</p>}
          <PersistentNoteDetails hasContent={Boolean(activeChildDraft?.attendanceNote)} summary={<>出欠の備考（任意）{activeChildDraft?.attendanceNote ? '・入力あり' : ''}</>}>
            <textarea rows={2} value={activeChildDraft?.attendanceNote || ''} onChange={(event) => updateChildDraft(wizard.activeChildId, (draft) => ({ ...unskip(draft, 'attendance'), attendanceNote: event.target.value }))} placeholder={wizardQuestions.attendance.notePlaceholder} className={`${inputClass} mt-2`} />
          </PersistentNoteDetails>
        </div>
      );
    }
    if (step.kind === 'expression') {
      const options = wizardQuestions.expression.options || [];
      const selectedValue = activeChildDraft?.expressions[0] || '';
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-5 gap-1.5">
            {options.map((item) => {
              const [level] = item.split('：');
              const selected = selectedValue === item;
              return <button key={item} type="button" aria-label={item} aria-pressed={selected} onClick={() => updateChildDraft(wizard.activeChildId, (raw) => ({ ...unskip(raw, 'expression'), expressions: [item] }))} className={`min-h-12 rounded-xl border-2 text-lg font-black ${selected ? 'border-amber-500 bg-amber-500 text-slate-950' : 'border-slate-300 bg-white text-slate-700'}`}>{level || item}</button>;
            })}
          </div>
          {selectedValue && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold leading-relaxed text-amber-950">{selectedValue}</p>}
          <div className="flex justify-between text-[11px] font-bold text-slate-500"><span>1：暗い表情</span><span>5：笑顔</span></div>
          <PersistentNoteDetails hasContent={Boolean(activeChildDraft?.expressionNote)} summary={<>表情の備考（任意）{activeChildDraft?.expressionNote ? '・入力あり' : ''}</>}>
            <textarea rows={2} value={activeChildDraft?.expressionNote || ''} onChange={(event) => updateChildDraft(wizard.activeChildId, (draft) => ({ ...unskip(draft, 'expression'), expressionNote: event.target.value }))} placeholder={wizardQuestions.expression.notePlaceholder} className={`${inputClass} mt-2`} />
          </PersistentNoteDetails>
        </div>
      );
    }
    if (step.kind === 'snack') {
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(wizardQuestions.snack.options || []).map((item) => (
              <button key={item} type="button" onClick={() => updateChildDraft(wizard.activeChildId, (draft) => ({ ...unskip(draft, 'snack'), snack: item }))} className={`${choiceClass} ${activeChildDraft?.snack === item ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
                {activeChildDraft?.snack === item && <Check className="mr-1 inline h-4 w-4" />}{item}
              </button>
            ))}
          </div>
          <PersistentNoteDetails hasContent={Boolean(activeChildDraft?.snackNote)} summary={<>おやつの備考（任意）{activeChildDraft?.snackNote ? '・入力あり' : ''}</>}>
            <textarea rows={2} value={activeChildDraft?.snackNote || ''} onChange={(event) => updateChildDraft(wizard.activeChildId, (draft) => ({ ...unskip(draft, 'snack'), snackNote: event.target.value }))} placeholder={wizardQuestions.snack.notePlaceholder} className={`${inputClass} mt-2`} />
          </PersistentNoteDetails>
        </div>
      );
    }
    return null;
  };

  const renderStep = () => {
    if (!currentStep) return null;
    if (currentPageSteps.length > 1) {
      return (
        <div className="space-y-3">
          {currentPageSteps.map((step) => {
            const status = answerStatus(step, activeChildDraft);
            const field = fieldForStep(step);
            const postureQuestion = step.kind === 'field' && /_(study|pc)_posture$/.test(step.fieldId || '');
            const expanded = expandedGroupStepId === step.id;
            const summary = groupedStepSummary(step, status);
            if (postureQuestion) {
              return (
                <section key={step.id} id={`group-question-${step.id}`} className="min-w-0 max-w-full rounded-2xl border-2 border-teal-400 bg-teal-50/60 p-3 shadow-sm sm:p-4">
                  <div className="mb-3 flex min-w-0 items-start gap-2">
                    <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${status === 'answered' ? 'bg-emerald-600 text-white' : 'bg-teal-600 text-white'}`}>{status === 'answered' ? <Check className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5"><strong className="text-sm leading-relaxed text-slate-900">{step.title}</strong><span className="rounded-full bg-teal-600 px-2 py-0.5 text-[9px] font-black text-white">常時入力</span></span>
                      <span className={`block max-w-full overflow-hidden break-all text-[11px] leading-relaxed [overflow-wrap:anywhere] ${status === 'answered' ? 'font-bold text-emerald-800' : 'font-medium text-slate-500'}`}>{summary}</span>
                    </span>
                  </div>
                  {renderGroupedQuestionBody(step)}
                </section>
              );
            }
            return (
              <section
                key={step.id}
                id={`group-question-${step.id}`}
                className={`min-w-0 max-w-full overflow-hidden rounded-2xl border-2 shadow-sm ${
                  status === 'answered'
                      ? 'border-emerald-300 bg-emerald-50/40'
                      : status === 'skipped'
                        ? 'border-slate-300 bg-slate-50'
                        : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-stretch">
                  <button type="button" aria-expanded={expanded} onClick={() => setExpandedGroupStepId(expanded ? null : step.id)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left">
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${status === 'answered' ? 'bg-emerald-600 text-white' : status === 'skipped' ? 'bg-slate-400 text-white' : 'bg-slate-100 text-slate-500'}`}>{status === 'answered' ? <Check className="h-4 w-4" /> : status === 'skipped' ? <SkipForward className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <strong className="text-sm leading-relaxed text-slate-900">{step.title}</strong>
                      </span>
                      <span className={`block max-w-full overflow-hidden break-all text-[11px] leading-relaxed [overflow-wrap:anywhere] ${status === 'answered' ? 'font-bold text-emerald-800' : 'font-medium text-slate-500'}`}>{summary}</span>
                    </span>
                    <ChevronRight className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${expanded ? 'rotate-90' : ''}`} />
                  </button>
                </div>
                {expanded && (
                  <div className="min-w-0 max-w-full space-y-3 border-t border-slate-200 bg-white p-3 sm:p-4">
                    {field?.warningText && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-black leading-relaxed text-rose-700">{field.warningText}</p>}
                    {step.help && <p className="text-xs leading-relaxed text-slate-500">{step.help}</p>}
                    {renderGroupedQuestionBody(step)}
                    {!editingDisabled && (
                      <div className="flex justify-end border-t border-slate-100 pt-3">
                        <button type="button" onClick={() => toggleStepSkipped(step.id)} className={`min-h-10 rounded-lg border px-3 text-xs font-black ${status === 'skipped' ? 'border-slate-400 bg-slate-100 text-slate-700' : 'border-slate-300 bg-white text-slate-500 hover:bg-slate-50'}`}>
                          {status === 'skipped' ? '回答する項目に戻す' : 'この項目をスキップ'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      );
    }
    switch (currentStep.kind) {
      case 'template':
        return (
          <div className="grid gap-3 sm:grid-cols-2">
            {templates.map((template) => {
              const selected = wizard.selectedTemplateId === template.id;
              return (
                <button key={template.id} type="button" onClick={() => selectTemplate(template.id)} aria-pressed={selected} className={`min-h-24 rounded-2xl border-2 p-4 text-left transition-all ${selected ? 'border-teal-600 bg-teal-50 shadow-sm' : 'border-slate-200 bg-white hover:border-teal-300'}`}>
                  <span className="flex items-start justify-between gap-3"><span><strong className="block text-base font-black text-slate-900">{template.name}</strong><span className="mt-1 block text-xs font-bold text-teal-700">{template.type}</span></span><span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${selected ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 text-transparent'}`}><Check className="h-4 w-4" /></span></span>
                  {template.description && <span className="mt-2 block text-xs leading-relaxed text-slate-500">{template.description}</span>}
                </button>
              );
            })}
          </div>
        );
      case 'children':
        {
          const targetWeekday = getWeekdayFromDate(wizard.date);
          const dayPlans = dailyChildPlans.filter((plan) => plan.date === wizard.date);
          const plansByChild = new Map(dayPlans.map((plan) => [plan.childId, plan]));
          const regularChildren = childrenList.filter((child) => {
            if (child.serviceSuspended) return false;
            const dayPlan = plansByChild.get(child.id);
            if (dayPlan) return dayPlan.attendancePlan !== '欠席';
            const regularDays = getRegularDaysForDate(child, wizard.date);
            return regularDays.includes(targetWeekday);
          });
          const additionalSelected = childrenList.filter((child) => wizard.selectedChildIds.includes(child.id) && !regularChildren.some((item) => item.id === child.id));
          const displayedChildren = [...regularChildren, ...additionalSelected,
            ...childrenList.filter(child=>savedByChild.has(child.id)&&!regularChildren.includes(child)&&!additionalSelected.includes(child))];
          const searchValue = childSearch.trim().toLocaleLowerCase('ja');
          const pickerChildren = childrenList.filter((child) =>
            !searchValue ||
            child.name.toLocaleLowerCase('ja').includes(searchValue) ||
            child.kana?.toLocaleLowerCase('ja').includes(searchValue)
          );
          return (
          <div className="space-y-4">
            <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-900">
              <strong>{wizard.date}（{targetWeekday}）の利用予定児童</strong>
              <p className="mt-1 text-xs text-teal-700">「利用予定／送迎管理」の追加利用・欠席を反映しています。</p>
              {!statusReady&&!savedStatusError&&<p role="status" className="mt-1 text-xs">記録の作成状況を確認中…</p>}
              {savedStatusError&&<p role="alert" className="mt-1 text-xs text-rose-800">{savedStatusError} <button type="button" className="min-h-10 underline" onClick={()=>setSavedStatusRefresh(value=>value+1)}>更新</button></p>}
              {organizationId&&userId&&!initialRecord&&<p className="mt-1 text-xs text-amber-900">他職員が入力中の児童は「引き継いで追加」から、確認後に入力済み内容を引き継げます。</p>}
              {addingChildren&&<><p className="mt-2 text-sm font-bold">追加する児童を選んでください。選択済みの児童・入力内容はそのまま残ります。</p><button type="button" disabled={!wizard.selectedChildIds.length} onClick={()=>{setAddingChildren(false);setWizard(previous=>({...previous,currentStepIndex:Math.min(entryReturnStep.current,steps.length-1)}));}} className="mt-3 min-h-11 rounded-xl bg-teal-700 px-4 font-bold text-white disabled:opacity-40">追加を完了して入力へ戻る（{wizard.selectedChildIds.length}名）</button></>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[50vh] overflow-y-auto pr-1">
              {displayedChildren.map((child) => {
                const savedId=savedByChild.get(child.id);
                if(savedId&&!initialRecord)return <SavedChildChoice key={child.id} child={child} onOpen={()=>void openSavedReview(savedId)}/>;
                const selected = wizard.selectedChildIds.includes(child.id);
                const dayPlan = dayPlans.find((plan) => plan.childId === child.id);
                const isAdditional = dayPlan?.attendancePlan === '追加利用' || additionalSelected.some((item) => item.id === child.id);
                const lockOwner = !selected && lockedChildren[`${wizard.date}:${child.id}`];
                const canTakeOver = Boolean(lockOwner && takeoverSourceForChild(child.id));
                const planSummary = dayPlan
                  ? [dayPlan.hasLunch && '昼食', dayPlan.hasSnack && 'おやつ', dayPlan.arrivalTime && `来所 ${dayPlan.arrivalTime}`].filter(Boolean).join('・') || '日別予定あり'
                  : isAdditional ? '追加利用' : formatRegularDays(getRegularDaysForDate(child, wizard.date));
                return <button key={child.id} type="button" disabled={!statusReady || Boolean(savedStatusError) || Boolean(initialRecord) || editingDisabled || Boolean(lockOwner && !canTakeOver)} onClick={() => chooseChild(child)} className={`${choiceClass} flex items-center justify-between gap-2 text-left ${selected ? 'bg-teal-600 border-teal-600 text-white' : lockOwner ? 'border-amber-300 bg-amber-50 text-amber-900' : 'bg-white border-slate-300 text-slate-700'} disabled:opacity-80`}><span>{child.name}<span className="block text-[11px] font-normal opacity-75">{lockOwner ? `${lockOwner}が入力中${!canTakeOver ? '・記録状況から確認' : ''}` : `${calculateSchoolGrade(child.birthDate) || child.grade || '学年未設定'}・${planSummary}`}</span></span>{canTakeOver&&<span className="flex shrink-0 items-center gap-1 rounded-lg border border-amber-400 bg-white px-2 py-1 text-[11px] font-black"><ArrowLeftRight className="h-3.5 w-3.5"/>引き継いで追加</span>}{selected && <Check className="w-5 h-5" />}</button>;
              })}
            </div>
            {displayedChildren.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">この曜日の定期利用児童は登録されていません。</p>}
            {wizard.selectedChildIds.length > 0 && !isUnifiedTemplate(activeTemplate) && (
              <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-3">
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-violet-700" />
                  <div>
                    <h3 className="text-xs font-black text-violet-950">児童ごとの記録形式</h3>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-violet-800">日別予定がある児童は当日の流れから自動選択しています。平日・休日が混在しても一緒に入力できます。</p>
                  </div>
                </div>
                <div className="mt-3 space-y-2">
                  {wizard.selectedChildIds.map((childId) => {
                    const child = childrenList.find((candidate) => candidate.id === childId);
                    const plan = dailyChildPlans.find((candidate) => candidate.childId === childId && candidate.date === wizard.date);
                    const childTemplate = templateForChild(childId);
                    return (
                      <div key={childId} className="flex flex-col gap-2 rounded-xl border border-violet-100 bg-white p-3 sm:flex-row sm:items-center">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-black text-slate-900">{child?.name || '児童'}</p>
                          <p className="mt-0.5 text-[10px] text-slate-500">{plan ? `当日予定：${[
                            plan.hasMorningProgram && '午前',
                            plan.hasLunch && '昼食',
                            plan.hasAfternoonProgram && '午後',
                            plan.hasSnack && 'おやつ',
                          ].filter(Boolean).join('・') || '個別予定'}` : '日別変更なし'}</p>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 sm:w-52">
                          {(['平日', '休日'] as const).map((type) => {
                            const template = templates.find((candidate) => candidate.id === (type === '平日' ? 'template-weekday' : 'template-holiday'))
                              || templates.find((candidate) => candidate.type === type);
                            if (!template) return null;
                            const selected = childTemplate?.id === template.id;
                            return <button key={type} type="button" onClick={() => setChildTemplate(childId, template.id)} className={`min-h-10 rounded-lg border px-2 text-xs font-black ${selected ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{type}形式</button>;
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
            {!initialRecord && <button type="button" onClick={() => { setChildSearch(''); setShowChildPicker(true); }} className="min-h-12 w-full px-4 rounded-xl border border-dashed border-teal-500 bg-white text-teal-700 text-sm font-bold flex items-center justify-center gap-2"><UserPlus className="w-5 h-5" />児童を追加</button>}

            {showChildPicker && (
              <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4">
                <div className="max-h-[88vh] w-full max-w-lg overflow-hidden rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl">
                  <div className="flex items-center justify-between border-b border-slate-200 p-4">
                    <div><h3 className="font-bold text-slate-900">児童を追加</h3><p className="text-xs text-slate-500">追加利用の児童を一覧または名前検索から選択</p></div>
                    <button type="button" onClick={() => setShowChildPicker(false)} aria-label="閉じる" className="min-h-10 min-w-10 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center"><X className="w-5 h-5" /></button>
                  </div>
                  <div className="p-4">
                    <label className="relative block">
                      <Search className="pointer-events-none absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                      <input autoFocus value={childSearch} onChange={(event) => setChildSearch(event.target.value)} placeholder="児童名・フリガナで検索" className={`${inputClass} pl-10`} />
                    </label>
                    <div className="mt-3 max-h-[55vh] space-y-2 overflow-y-auto">
                      {pickerChildren.map((child) => {
                        const savedId=savedByChild.get(child.id);
                        if(savedId)return <SavedChildChoice key={child.id} child={child} onOpen={()=>{setShowChildPicker(false);void openSavedReview(savedId);}}/>;
                        const selected = wizard.selectedChildIds.includes(child.id);
                        const lockOwner = !selected && lockedChildren[`${wizard.date}:${child.id}`];
                        const canTakeOver = Boolean(lockOwner && takeoverSourceForChild(child.id));
                        return <button key={child.id} type="button" disabled={!statusReady || Boolean(savedStatusError) || editingDisabled || Boolean(lockOwner && !canTakeOver)} onClick={() => chooseChild(child)} className={`w-full min-h-14 rounded-xl border p-3 text-left flex items-center gap-3 disabled:opacity-80 ${selected ? 'border-teal-500 bg-teal-50 text-teal-900' : lockOwner ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-slate-200 bg-white text-slate-700'}`}><span className={`h-6 w-6 shrink-0 rounded-md border flex items-center justify-center ${selected ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300'}`}>{selected && <Check className="w-4 h-4" />}</span><span className="min-w-0 flex-1"><strong className="block text-sm">{child.name}</strong><span className="text-[11px] text-slate-500">{lockOwner ? `${lockOwner}が入力中${!canTakeOver ? '・記録状況から確認' : ''}` : `${calculateSchoolGrade(child.birthDate) || child.grade || '学年未設定'}・${wizard.date}時点の定期利用 ${formatRegularDays(getRegularDaysForDate(child, wizard.date))}`}</span></span>{canTakeOver&&<span className="shrink-0 rounded-lg bg-amber-100 px-2 py-1 text-[11px] font-black text-amber-950">引き継いで追加</span>}</button>;
                      })}
                      {pickerChildren.length === 0 && <p className="py-8 text-center text-sm text-slate-400">一致する児童がいません。</p>}
                    </div>
                    <button type="button" onClick={() => setShowChildPicker(false)} className="mt-4 min-h-12 w-full rounded-xl bg-teal-600 text-sm font-bold text-white">選択を完了</button>
                  </div>
                </div>
              </div>
            )}
          </div>
          );
        }
      case 'date': return <input type="date" value={wizard.date} onChange={(event) => setRecordDate(event.target.value)} className={inputClass} />;
      case 'recorder': {
        const selectedIsLegacy =
          Boolean(initialRecord?.recorderName) &&
          !recorderProfiles.some((profile) => profile.id === wizard.recorderId);
        if (activeRecorder) {
          return (
            <div className="rounded-2xl border-2 border-teal-300 bg-teal-50 p-5">
              <p className="text-xs font-bold text-teal-700">本人確認済みの指導員</p>
              <p className="mt-1 text-xl font-black text-teal-950">{activeRecorder.displayName}</p>
              <p className="mt-2 text-xs leading-relaxed text-teal-800">
                記録者の取り違え防止のため、現在の指導員として固定されています。変更する場合は画面上部の「指導員を切替」を押してください。
              </p>
            </div>
          );
        }
        return (
          <div className="space-y-3">
            <select
              value={wizard.recorderId}
              onChange={(event) => {
                const selected = recorderProfiles.find((profile) => profile.id === event.target.value);
                updateWizard({
                  recorderId: selected?.id || '',
                  recorderName: selected?.displayName || '',
                });
              }}
              disabled={recorderProfiles.length === 0}
              className={`${inputClass} disabled:bg-slate-100 disabled:text-slate-500`}
            >
              <option value="">
                {selectedIsLegacy ? `過去の記録者：${wizard.recorderName}` : '記録者を選択してください'}
              </option>
              {recorderProfiles.map((profile) => (
                <option key={profile.id} value={profile.id}>{profile.displayName}</option>
              ))}
            </select>
            {recorderProfiles.length === 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
                記録者名簿がまだ登録されていません。「職員」画面から管理者または児発管が登録してください。
              </div>
            )}
          </div>
        );
      }
      case 'modules': {
        const dailyPlan = dailyChildPlans.find((plan) => plan.childId === wizard.activeChildId && plan.date === wizard.date);
        const moduleTypes: Array<{ type: RecordModuleType; icon: React.ComponentType<{ className?: string }>; hint: string }> = [
          { type: 'study', icon: BookOpen, hint: '宿題・姿勢・宿題以外' },
          { type: 'pc', icon: Monitor, hint: 'PC課題・指使い・姿勢' },
          { type: 'certification', icon: Award, hint: '漢検などの検定' },
          { type: 'activity', icon: Palette, hint: '活動内容・積極性' },
          { type: 'lunch', icon: Utensils, hint: '食事量・時間・備考' },
          { type: 'snack', icon: NotebookPen, hint: 'おやつの状況・備考' },
          { type: 'special', icon: Sparkles, hint: 'ABC整理または自由記入' },
          { type: 'other', icon: NotebookPen, hint: 'ほかに残したい記録' },
        ];
        const recommended = new Set<RecordModuleType>([
          ...(dailyPlan?.hasLunch ? ['lunch' as const] : []),
          ...(dailyPlan?.hasSnack ? ['snack' as const] : []),
        ]);
        return (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {moduleTypes.map(({ type, icon: Icon, hint }) => {
                const count = activeChildDraft?.recordModules.filter((module) => module.type === type).length || 0;
                const singleExisting = count > 0 && SINGLE_RECORD_MODULES.has(type);
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => addRecordModule(type)}
                    className={`relative min-h-28 rounded-2xl border-2 p-3 text-left transition-all active:scale-[0.98] ${count ? 'border-teal-400 bg-teal-50' : 'border-slate-200 bg-white'}`}
                  >
                    <span className={`grid h-10 w-10 place-items-center rounded-xl ${count ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-700'}`}><Icon className="h-5 w-5" /></span>
                    <strong className="mt-2 block text-sm text-slate-950">{RECORD_MODULE_LABELS[type]}</strong>
                    <span className="mt-0.5 block text-[10px] leading-relaxed text-slate-500">
                      {count > 0
                        ? singleExisting
                          ? '既存内容を再開'
                          : '入力済みあり・再開または新規追加'
                        : hint}
                    </span>
                    {count > 0 && <span className="absolute right-2 top-2 rounded-full bg-teal-700 px-2 py-0.5 text-[9px] font-black text-white">{count}件</span>}
                    {recommended.has(type) && count === 0 && <span className="absolute right-2 top-2 rounded-full bg-amber-300 px-2 py-0.5 text-[9px] font-black text-amber-950">本日の予定</span>}
                  </button>
                );
              })}
            </div>

            <section className="rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-slate-900">追加した記録項目</h3>
                  <p className="mt-0.5 text-[11px] text-slate-500">実際に行った順に並べられます。</p>
                </div>
                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-black text-slate-600">{activeChildDraft?.recordModules.length || 0}件</span>
              </div>
              {!activeChildDraft?.recordModules.length ? (
                <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm font-bold text-slate-500">上の項目をタップして追加してください。</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {activeChildDraft.recordModules.map((module, index) => {
                    const moduleSteps = steps.filter((step) => step.moduleId === module.id);
                    const answered = moduleSteps.filter((step) => answerStatus(step, activeChildDraft) === 'answered').length;
                    const complete = moduleSteps.length > 0 && answered === moduleSteps.length;
                    return (
                      <article key={module.id} className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5">
                        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${complete ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{complete ? <Check className="h-4 w-4" /> : <Circle className="h-4 w-4" />}</span>
                        <button type="button" onClick={() => openRecordModule(module)} className="min-w-0 flex-1 text-left">
                          <strong className="block truncate text-sm text-slate-900">{RECORD_MODULE_LABELS[module.type]}{activeChildDraft.recordModules.filter((item) => item.type === module.type).length > 1 ? ` ${activeChildDraft.recordModules.filter((item) => item.type === module.type).indexOf(module) + 1}` : ''}</strong>
                          <span className={`text-[10px] font-bold ${complete ? 'text-emerald-700' : 'text-amber-700'}`}>{complete ? '入力済み・開く' : '続きから入力'}</span>
                        </button>
                        <button type="button" disabled={index === 0} onClick={() => moveRecordModule(module.id, -1)} aria-label="1つ上へ" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-25"><ArrowUp className="h-4 w-4" /></button>
                        <button type="button" disabled={index === activeChildDraft.recordModules.length - 1} onClick={() => moveRecordModule(module.id, 1)} aria-label="1つ下へ" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-25"><ArrowDown className="h-4 w-4" /></button>
                        <button type="button" onClick={() => removeRecordModule(module.id)} aria-label="記録項目を削除" className="grid h-9 w-9 place-items-center rounded-lg border border-rose-200 text-rose-600"><Trash2 className="h-4 w-4" /></button>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        );
      }
      case 'attendance':
        return <div className="space-y-4"><div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{(wizardQuestions.attendance.options || []).map((item) => <button key={item} type="button" onClick={() => setAttendance(item)} className={`${choiceClass} ${activeChildDraft?.attendance === item ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>{activeChildDraft?.attendance === item && <Check className="inline w-4 h-4 mr-1" />}{item}</button>)}</div>{activeChildDraft?.attendance.includes('欠席') && <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm font-bold leading-relaxed text-sky-900">欠席のため、この後の支援中の質問は省略されます。備考を確認して「次の質問」を押してください。</p>}<label className="block text-sm font-bold text-slate-700">{wizardQuestions.attendance.noteLabel}<textarea rows={3} value={activeChildDraft?.attendanceNote || ''} onChange={(event) => updateChildDraft(wizard.activeChildId, (draft) => ({ ...unskip(draft, currentStep.id), attendanceNote: event.target.value }))} placeholder={wizardQuestions.attendance.notePlaceholder} className={`${inputClass} mt-2`} /></label></div>;
      case 'expression':
        return <div className="space-y-4"><div className={isStructuredWeekdayTemplate(activeTemplate) || isStructuredHolidayTemplate(activeTemplate) ? 'grid gap-2' : 'grid grid-cols-2 gap-2 sm:grid-cols-3'}>{(wizardQuestions.expression.options || []).map((item) => {
          const selected = activeChildDraft?.expressions.includes(item);
          if (isStructuredWeekdayTemplate(activeTemplate) || isStructuredHolidayTemplate(activeTemplate)) {
            const [level, description] = item.split('：');
            return <button key={item} type="button" onClick={() => updateChildDraft(wizard.activeChildId, (raw) => ({ ...unskip(raw, currentStep.id), expressions: [item] }))} className={`flex min-h-14 items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left ${selected ? 'border-amber-500 bg-amber-50 text-amber-950' : 'border-slate-300 bg-white text-slate-700'}`}><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg font-black ${selected ? 'bg-amber-500 text-slate-950' : 'bg-slate-100 text-slate-900'}`}>{level}</span><span className="text-sm font-bold leading-relaxed sm:text-base">{description}</span>{selected && <Check className="ml-auto h-5 w-5 shrink-0" />}</button>;
          }
          return <button key={item} type="button" onClick={() => updateChildDraft(wizard.activeChildId, (raw) => { const draft = unskip(raw, currentStep.id); return { ...draft, expressions: selected ? draft.expressions.filter((value) => value !== item) : [...draft.expressions, item] }; })} className={`${choiceClass} ${selected ? 'bg-amber-500 border-amber-500 text-slate-950' : 'bg-white border-slate-300 text-slate-700'}`}>{selected && <Check className="inline w-4 h-4 mr-1" />}{item}</button>;
        })}</div>{(isStructuredWeekdayTemplate(activeTemplate) || isStructuredHolidayTemplate(activeTemplate)) && <div className="flex justify-between text-[11px] font-bold text-slate-500"><span>1：暗い表情</span><span>5：笑顔</span></div>}<label className="block text-sm font-bold text-slate-700">{wizardQuestions.expression.noteLabel}<textarea rows={3} value={activeChildDraft?.expressionNote || ''} onChange={(event) => updateChildDraft(wizard.activeChildId, (draft) => ({ ...unskip(draft, currentStep.id), expressionNote: event.target.value }))} placeholder={wizardQuestions.expression.notePlaceholder} className={`${inputClass} mt-2`} /></label></div>;
      case 'snack':
        return <div className="space-y-4"><div className="grid grid-cols-2 gap-2">{(wizardQuestions.snack.options || []).map((item) => <button key={item} type="button" onClick={() => updateChildDraft(wizard.activeChildId, (draft) => ({ ...unskip(draft, currentStep.id), snack: item }))} className={`${choiceClass} ${activeChildDraft?.snack === item ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>{activeChildDraft?.snack === item && <Check className="inline w-4 h-4 mr-1" />}{item}</button>)}</div><label className="block text-sm font-bold text-slate-700">{wizardQuestions.snack.noteLabel}<textarea rows={3} value={activeChildDraft?.snackNote || ''} onChange={(event) => updateChildDraft(wizard.activeChildId, (draft) => ({ ...unskip(draft, currentStep.id), snackNote: event.target.value }))} placeholder={wizardQuestions.snack.notePlaceholder} className={`${inputClass} mt-2`} /></label></div>;
      case 'section-subtitle': {
        const section = activeChildDraft?.sectionAnswers[currentStep.sectionId || ''];
        return <input value={section?.subTitleValue || ''} onChange={(event) => updateSection(currentStep.sectionId!, { subTitleValue: event.target.value })} className={inputClass} />;
      }
      case 'field': {
        const field = fieldForStep(currentStep);
        return field && currentStep.sectionId ? renderField(field, currentStep.sectionId) : null;
      }
      case 'abc-behavior':
      case 'abc-consequence':
      case 'abc-antecedent': {
        const section = activeChildDraft?.sectionAnswers[currentStep.sectionId || ''];
        const key = currentStep.kind === 'abc-behavior' ? 'behavior' : currentStep.kind === 'abc-consequence' ? 'consequence' : 'antecedent';
        const placeholders = { behavior: '・席を立ち、入口へ向かった\n・大きな声で「やりたくない」と話した', consequence: '・職員が選択肢を示すと席へ戻った\n・5分後に課題を再開した', antecedent: '・難しい課題へ切り替わった直後\n・周囲の音が大きくなった' };
        return <div><textarea rows={7} maxLength={500} value={section?.abcAnalysis?.[key] || ''} onChange={(event) => updateABC(currentStep.sectionId!, key, event.target.value)} placeholder={placeholders[key]} className={inputClass} /><p className="mt-2 text-right text-[11px] text-slate-400">{section?.abcAnalysis?.[key]?.length || 0} / 500文字</p></div>;
      }
      case 'abc-summary': {
        const section = activeChildDraft?.sectionAnswers[currentStep.sectionId || ''];
        const abc = section?.abcAnalysis;
        return <div className="space-y-4"><div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2"><p><strong>A：</strong>{abc?.antecedent || '未入力'}</p><p><strong>B：</strong>{abc?.behavior || '未入力'}</p><p><strong>C：</strong>{abc?.consequence || '未入力'}</p></div><p className="text-xs text-slate-600">外部AIは使用しません。入力したA・B・Cを参照し、必要に応じてまとめ文を手入力してください。</p><label className="block text-sm font-bold text-slate-700">まとめ文（手入力）<textarea rows={7} value={abc?.summary || ''} onChange={(event) => updateABC(currentStep.sectionId!, 'summary', event.target.value)} className={`${inputClass} mt-2`} /></label></div>;
      }
      case 'abc-sequence': {
        const section = activeChildDraft?.sectionAnswers[currentStep.sectionId || ''];
        const abc = section?.abcAnalysis;
        const behaviorReady = Boolean(abc?.behavior.trim());
        const consequenceReady = Boolean(abc?.consequence.trim());
        const antecedentReady = Boolean(abc?.antecedent.trim());
        const behaviorQuestion = renderQuestionText(wizardQuestions.abcBehavior);
        const consequenceQuestion = renderQuestionText(wizardQuestions.abcConsequence);
        const antecedentQuestion = renderQuestionText(wizardQuestions.abcAntecedent);
        const summaryQuestion = renderQuestionText(wizardQuestions.abcSummary);
        if (abc?.inputMode === 'free') {
          return (
            <div className="space-y-4">
              <ABCModeSelector mode="free" onChange={(mode) => setABCInputMode(currentStep.sectionId!, mode)} />
              <label className="block text-sm font-black text-slate-800">
                児童の様子・特記事項を自由に入力してください。
                <span className="mt-1 block text-xs font-medium leading-relaxed text-slate-500">
                  ABCの各要素を使わず、この文章をそのまま特記として保存します。
                </span>
                <textarea
                  rows={12}
                  maxLength={3000}
                  value={abc.freeText || ''}
                  onChange={(event) => updateABC(currentStep.sectionId!, 'freeText', event.target.value)}
                  placeholder="児童の様子、支援内容、その後の結果などを自由に入力"
                  className={`${inputClass} mt-2`}
                />
              </label>
              <p className="text-right text-[11px] text-slate-400">{abc.freeText?.length || 0} / 3000文字</p>
            </div>
          );
        }
        return (
          <div className="space-y-5">
            <ABCModeSelector mode="abc" onChange={(mode) => setABCInputMode(currentStep.sectionId!, mode)} />
            <section className={`rounded-2xl border-2 p-4 transition-colors ${behaviorReady ? 'border-emerald-300 bg-emerald-50/70' : 'border-violet-400 bg-violet-50'}`}>
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="rounded-full bg-violet-700 px-3 py-1 text-xs font-black text-white">B（行動）</span>
                <span className={`flex items-center gap-1 text-xs font-black ${behaviorReady ? 'text-emerald-700' : 'text-violet-700'}`}>
                  {behaviorReady && <Check className="h-4 w-4" />}
                  {behaviorReady ? '入力済み' : 'ここから入力'}
                </span>
              </div>
              <label className="block text-sm font-black text-slate-800">
                {behaviorQuestion.title}
                <span className="mt-1 block text-xs font-medium leading-relaxed text-slate-500">{behaviorQuestion.help}</span>
                <textarea rows={5} maxLength={500} value={abc?.behavior || ''} onChange={(event) => updateABC(currentStep.sectionId!, 'behavior', event.target.value)} placeholder={'・席を立ち、入口へ向かった\n・「やりたくない」と大きな声で話した'} className={`${inputClass} mt-2`} />
              </label>
            </section>
            {behaviorReady && (
              <section className={`wizard-reveal rounded-2xl border-2 p-4 ${consequenceReady ? 'border-emerald-300 bg-emerald-50/70' : 'border-sky-500 bg-sky-50 shadow-md shadow-sky-100'}`}>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <span className="rounded-full bg-sky-700 px-3 py-1 text-xs font-black text-white">C（結果）</span>
                  <span className={`flex items-center gap-1 text-xs font-black ${consequenceReady ? 'text-emerald-700' : 'text-sky-800'}`}>
                    {consequenceReady && <Check className="h-4 w-4" />}
                    {consequenceReady ? '入力済み' : '次に入力'}
                  </span>
                </div>
                <label className="block text-sm font-black text-slate-800">
                  {consequenceQuestion.title}
                  <span className="mt-1 block text-xs font-medium leading-relaxed text-slate-500">{consequenceQuestion.help}</span>
                  <textarea rows={5} maxLength={500} value={abc?.consequence || ''} onChange={(event) => updateABC(currentStep.sectionId!, 'consequence', event.target.value)} placeholder={'・職員が選択肢を示すと席へ戻った\n・5分後に課題を再開した'} className={`${inputClass} mt-2 border-sky-300 ring-2 ring-sky-100`} />
                </label>
              </section>
            )}
            {behaviorReady && consequenceReady && (
              <section className={`wizard-reveal rounded-2xl border-2 p-4 ${antecedentReady ? 'border-emerald-300 bg-emerald-50/70' : 'border-amber-500 bg-amber-50 shadow-md shadow-amber-100'}`}>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <span className="rounded-full bg-amber-700 px-3 py-1 text-xs font-black text-white">A（きっかけ）</span>
                  <span className={`flex items-center gap-1 text-xs font-black ${antecedentReady ? 'text-emerald-700' : 'text-amber-900'}`}>
                    {antecedentReady && <Check className="h-4 w-4" />}
                    {antecedentReady ? '入力済み' : '次に入力'}
                  </span>
                </div>
                <label className="block text-sm font-black text-slate-800">
                  {antecedentQuestion.title}
                  <span className="mt-1 block text-xs font-medium leading-relaxed text-slate-500">{antecedentQuestion.help}</span>
                  <textarea rows={5} maxLength={500} value={abc?.antecedent || ''} onChange={(event) => updateABC(currentStep.sectionId!, 'antecedent', event.target.value)} placeholder={'・難しい課題へ切り替わった直後\n・周囲の音が大きくなった'} className={`${inputClass} mt-2 border-amber-300 ring-2 ring-amber-100`} />
                </label>
              </section>
            )}
            {behaviorReady && consequenceReady && antecedentReady && (
              <div className="wizard-reveal space-y-4 rounded-2xl border-2 border-violet-400 bg-violet-50 p-4 shadow-md shadow-violet-100">
                <p className="flex items-center gap-2 text-sm font-black text-violet-900"><Check className="h-5 w-5 text-emerald-600" />A・B・Cの入力がそろいました。必要に応じてまとめ文を手入力してください。</p>
                <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">外部AIは使用しません。必要に応じて、下の欄にまとめ文を手入力してください。</p>
                <label className="block text-sm font-black text-slate-800">{summaryQuestion.title}<span className="mt-1 block text-xs font-medium leading-relaxed text-slate-500">{summaryQuestion.help}</span><textarea rows={7} value={abc?.summary || ''} onChange={(event) => updateABC(currentStep.sectionId!, 'summary', event.target.value)} placeholder="観察した様子と支援内容を手入力してください。" className={`${inputClass} mt-2`} /></label>
              </div>
            )}
          </div>
        );
      }
      case 'review':
        return (
          <ReviewAllChildren
            wizard={wizard}
            childrenList={childrenList}
            getTemplateForChild={templateForChild}
            getStepsForChild={(childId) => childStepsForDraft(wizard.childDrafts[childId], childId)}
            answerStatus={(childId, step, draft) => answerStatus(step, draft, templateForChild(childId))}
            checks={getPreSaveChecks()}
            checksAcknowledged={checksAcknowledged}
            onChecksAcknowledged={setChecksAcknowledged}
            onJump={moveToChildStep}
            onSaveChild={(childId) => void saveChildRecord(childId)}
            savingChildId={savingChildId}
            saveDisabled={editingDisabled || isSaving}
          />
        );
      default: return null;
    }
  };

  const buildRecordForChild = (childId: string, now: string): SupportRecord => {
    const childTemplate = templateForChild(childId);
    if (!childTemplate) throw new Error('テンプレートを確認してください。');
    const child = childrenList.find((item) => item.id === childId);
    const childDraft = wizard.childDrafts[childId] || createChildDraft(childTemplate);
    const previous = initialRecord?.childId === childId ? initialRecord : undefined;
    const sectionAnswers = isUnifiedTemplate(childTemplate)
      ? withRecordModuleMetadata(childDraft.sectionAnswers, childDraft.recordModules)
      : childDraft.sectionAnswers;
    const record = {
      id: childDraft.recordId,
      templateId: childTemplate.id,
      templateName: childTemplate.name,
      templateType: childTemplate.type,
      templateSectionsSnapshot: childTemplate.sections,
      childId,
      childName: child?.name || previous?.childName || '名称未記入',
      date: wizard.date,
      attendance: childDraft.attendance,
      attendanceNote: childDraft.attendanceNote || undefined,
      expressions: childDraft.expressions,
      expressionNote: childDraft.expressionNote || undefined,
      snack: childDraft.snack,
      snackNote: childDraft.snackNote || undefined,
      recorderId: wizard.recorderId || undefined,
      recorderName: wizard.recorderName.trim(),
      serviceStartTime: previous?.serviceStartTime,
      serviceEndTime: previous?.serviceEndTime,
      transportation: previous?.transportation,
      supportPlanId: previous?.supportPlanId,
      fiveDomains: previous?.fiveDomains,
      goalProgress: previous?.goalProgress,
      sectionAnswers,
      skippedQuestionIds: childDraft.skippedQuestionIds,
      approvalStatus: previous?.approvalStatus === '要修正' ? '未確認' : previous?.approvalStatus || '未確認',
      jihatsukanComment: previous?.jihatsukanComment,
      reviewIssues: previous?.reviewIssues?.map((issue) => ({
        ...issue,
        resolved: resolvedIssueId ? issue.resolved || issue.id === resolvedIssueId : true,
      })),
      reviewedBy: previous?.reviewedBy,
      reviewedAt: previous?.reviewedAt,
      version: previous?.version,
      createdAt: previous?.createdAt || now,
      updatedAt: now,
    } satisfies SupportRecord;
    return isUnifiedTemplate(childTemplate)
      ? { ...record, synthesizedSummary: generateUnifiedRecordSummary(record) }
      : isStructuredWeekdayTemplate(childTemplate)
      ? { ...record, synthesizedSummary: generateStructuredWeekdaySummary(record) }
      : isStructuredHolidayTemplate(childTemplate)
        ? { ...record, synthesizedSummary: generateStructuredHolidaySummary(record) }
        : record;
  };

  const completeSavedRecords = async (completion: { records: SupportRecord[]; childIds: string[] }) => {
    // Keep the form mounted until the shared in-progress list no longer contains
    // these children. Reload first so a coworker's newly transferred children survive.
    let remaining = removeSavedDraftChildren(wizard, completion.childIds);
    await draftWrites.run(async () => {
      if (organizationId && userId) {
        const remote = await loadRecordDraft(organizationId, draftKey);
        if (remote) {
          const latest = normalizeWizardDraft(remote.payload);
          if (!latest) throw new Error('入力中の下書きを読み直せませんでした。');
          remoteRevision.current = remote.revision;
          remaining = removeSavedDraftChildren(latest, completion.childIds);
          remoteRevision.current = await finishRecordDraftSave(
            organizationId, userId, draftKey, remote.revision, remaining, deviceId,
          );
          acknowledgeDraft(remaining, { revision: remoteRevision.current, updatedAt: new Date().toISOString() });
        }
      }
    });
    const keepFormOpen = remaining.selectedChildIds.length > 0;
    if (keepFormOpen) {
      if (!writeLocalDraft(remaining, Boolean(organizationId))) throw new Error('端末内の下書きを更新できませんでした。');
    } else {
      localStorage.removeItem(storageKey);
      draftCleared.current = true;
    }
    setWizard(remaining);
    setPendingCompletion(null);
    setChecksAcknowledged(false);
    setSaveError(null);
    setSaveNotice(`${completion.records.map((record) => record.childName).join('、')}の記録を保存しました。入力中の残りは${remaining.selectedChildIds.length}名です。`);
    onDraftChanged?.();
    onSaveComplete?.(completion.records, keepFormOpen);
  };

  const persistAndComplete = async (childIds: string[]) => {
    if (!initialRecord && childIds.some(id=>savedByChild.has(id))) {
      setSaveError('作成済みの記録は上書きしません。画面上部から保存済み記録をご確認ください。他の児童は個別に保存できます。');
      return;
    }
    if (syncConflict.current || conflictResolutionInProgress.current) {
      setSaveError('別端末と同じ項目に変更があります。共有下書きの内容を選択してから保存してください。');
      return;
    }
    diagnosticAction(childIds.length===1?'record.save.single':'record.save.all');
    diagnosticAction('record.save');
    saveInProgress.current = true;
    setSaveNotice(null);
    setDraftSyncNotice(null);
    let finalRecordStarted = false;
    try {
      // Flush pending edits before opening a potentially long-lived comparison.
      await measureOperation('record.draft.flush', () => draftWrites.run(async () => {
        if (organizationId && userId) {
          const saved = await saveRecordDraft(organizationId, userId, draftKey, wizard, {
            deviceId, expectedRevision: remoteRevision.current, recorderId: wizard.recorderId || null,
          });
          acknowledgeDraft(wizard, saved);
        }
        writeLocalDraft(wizard, Boolean(organizationId));
      }));
      finalRecordStarted = true;
      const outcome = await onSaveRecords(childIds.map((childId) => buildRecordForChild(childId, new Date().toISOString())));
      if (outcome.status === 'cancelled') return;
      if (outcome.status === 'already-created') {
        setLateSavedRecords(previous=>[...previous.filter(row=>!outcome.records.some(record=>record.id===row.id)),...outcome.records]);
        setSaveError('この日に作成済みの記録が見つかりました。上書きせず、入力中の内容は残しています。画面上部の「保存済み記録を見る」から内容を確認してください。');
        return;
      }
      const completion = { records: outcome.records, childIds };
      setPendingCompletion(completion);
      try {
        await measureOperation('record.draft.cleanup', () => completeSavedRecords(completion));
      } catch (error) {
        recordDiagnostic('record.draft.cleanup',error);
        setSaveError('記録の保存は完了しています。入力中一覧の更新に失敗しました。「入力中一覧の更新を再試行」を押してください。記録を重ねて保存することはありません。');
      }
    } catch (error) {
      recordDiagnostic('record.save',error);
      const draftFailure = finalRecordStarted ? null : sharedDraftFailure(error);
      if (draftFailure === 'locked' || draftFailure === 'taken-over') {
        syncConflict.current = true;
        setDraftSyncNotice(null); setDraftSyncError(null);
        setDraftStatus(draftFailure);
        setSaveError('この画面からは保存できません。入力内容は残しています。記録状況から現在の担当を確認してください。');
        return;
      }
      if (draftFailure === 'conflict' && organizationId) {
        syncConflict.current = true;
        setDraftSyncNotice(null); setDraftStatus('conflict');
        setSaveError('正式な記録はまだ保存していません。下書きの同期状況を確認してください。');
        try {
          await draftWrites.run(async () => {
            const latest = await loadRecordDraft(organizationId, draftKey);
            if (!latest) {
              markSharedDraftMissing();
              return;
            }
            if (applyRemoteDraft(latest) && !syncConflict.current) {
              setSaveError(null);
              setDraftSyncNotice('別端末の入力を確認しました。内容を確認して、もう一度「保存」を押してください。');
            }
          });
        } catch {
          setDraftSyncError('最新の下書きを取得できませんでした。入力は保持しています。通信状況を確認してから内容を選択してください。');
        }
        return;
      }
      const message = error instanceof Error ? error.message : (error as { message?: string })?.message;
      setSaveError(!navigator.onLine || /network|fetch|connection|offline/i.test(message || '')
        ? '通信できないため保存を完了していません。入力内容はこの画面に残しています。通信復旧後にもう一度保存してください。'
        : message || '保存できませんでした。入力内容を残しています。通信状態を確認してから再試行してください。');
    } finally {
      saveInProgress.current = false;
    }
  };

  const retrySaveCompletion = async () => {
    if (!pendingCompletion || saveInProgress.current) return;
    saveInProgress.current = true;
    setIsSaving(true);
    try { await completeSavedRecords(pendingCompletion); }
    catch (error) { recordDiagnostic('record.draft.cleanup',error); setSaveError('記録は保存済みです。入力中一覧をまだ更新できません。通信状態を確認してから再試行してください。'); }
    finally { saveInProgress.current = false; setIsSaving(false); }
  };

  const saveChildRecord = async (childId: string) => {
    if (editingDisabled || !draftReady || !templateForChild(childId) || saveInProgress.current) return;
    setSaveError(null);
    if (!wizard.date || !wizard.recorderName.trim()) {
      setSaveError('日付と記録者を確認してください。');
      return;
    }
    const checks = getPreSaveChecks([childId]);
    const errors = checks.filter((check) => check.level === 'error');
    const notices = checks.filter((check) => check.level !== 'error');
    if (errors.length > 0) {
      setSaveError(`この児童に保存できない項目が${errors.length}件あります。赤色の点検結果を修正してください。`);
      return;
    }
    if (notices.length > 0 && !checksAcknowledged) {
      setSaveError('この児童の注意事項を確認し、「点検結果を確認しました」にチェックしてください。');
      return;
    }

    setSavingChildId(childId);
    try {
      await persistAndComplete([childId]);
    } finally {
      setSavingChildId(null);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (editingDisabled || !draftReady || saveInProgress.current) return;
    setSaveError(null);
    if (
      !activeTemplate ||
      wizard.selectedChildIds.length === 0 ||
      !wizard.date ||
      !wizard.recorderName.trim()
    ) {
      setSaveError('テンプレート、児童、日付、記録者を確認してください。');
      return;
    }
    const checks = getPreSaveChecks();
    const errors = checks.filter((check) => check.level === 'error');
    const notices = checks.filter((check) => check.level !== 'error');
    if (errors.length > 0) {
      setSaveError(`保存できない項目が${errors.length}件あります。赤色の点検結果を修正してください。`);
      return;
    }
    if (notices.length > 0 && !checksAcknowledged) {
      setSaveError('注意事項を確認し、「点検結果を確認しました」にチェックしてください。');
      return;
    }

    setIsSaving(true);
    try {
      await persistAndComplete(wizard.selectedChildIds);
    } finally {
      setIsSaving(false);
    }
  };

  const clearCurrentDraft = async () => {
    if (editingDisabled) return;
    const actionLabel = initialRecord ? '編集中の変更' : '入力中の記録';
    const confirmed = window.confirm(
      `${actionLabel}をすべて削除しますか？保存済みの支援記録は削除されません。`
    );
    if (!confirmed) return;

    skipNextDraftSave.current = true;
    remoteRevision.current = null;
    sharedDraftBase.current = null; syncConflict.current = false; setDraftSyncError(null); setDraftSyncNotice(null); setSharedDraftMissing(false);
    localStorage.removeItem(storageKey);
    setWizard(createBaseDraft());
    setStepError(null);
    setSaveError(null);
    setDraftStatus('deleted');
    document.getElementById('record-wizard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    if (organizationId) {
      try {
        await deleteRecordDraft(organizationId, draftKey);
        onDraftChanged?.();
      } catch {
        setDraftStatus('error');
      }
    }
  };

  const resolveDraftConflict = async (preferLocal: boolean) => {
    if (editingDisabled || !organizationId || !userId || saveInProgress.current || conflictResolutionInProgress.current) return;
    const confirmMessage = preferLocal
      ? sharedDraftBase.current
        ? '両端末で変更した項目はこの端末の内容を優先して保存しますか？競合していない別端末の入力は保持します。'
        : '両端末の変更前の内容を確認できないため、この端末の下書き全体を優先します。別端末だけで入力した内容が共有下書きから置き換わる場合があります。よろしいですか？'
      : 'この端末の未保存変更を破棄して、別端末の最新内容を読み込みますか？';
    if (!window.confirm(confirmMessage)) return;
    conflictResolutionInProgress.current = true; syncConflict.current = true;
    setConflictResolutionBusy(true); setDraftSyncError(null); setDraftSyncNotice(null);
    try {
      await draftWrites.run(async () => {
        const local = currentWizard.current;
        const load = async () => {
          const remote = await loadRecordDraft(organizationId, draftKey);
          if (!remote) return null;
          const payload = normalizeWizardDraft(remote.payload);
          if (!payload) throw Error('Invalid shared draft');
          return { ...remote, payload };
        };
        const saved = preferLocal
          ? await savePreferredRecordDraft({
            base: sharedDraftBase.current?.payload || null, local, load,
            prepare: payload => ({ ...payload, version: 12, draftCycleKey: getCurrentDraftCycleKey(), updatedAt: new Date().toISOString() }),
            write: (payload, revision) => saveRecordDraft(organizationId, userId, draftKey, payload, {
              deviceId, expectedRevision: revision, recorderId: payload.recorderId || null,
            }),
          })
          : await load();
        if (!saved) throw Error('DRAFT_MISSING');
        acknowledgeDraft(saved.payload, saved);
        setSharedDraftMissing(false);
        syncConflict.current = false;
        skipNextDraftSave.current = true;
        const latest = { ...reconcileRecordDraft(local, local, saved.payload).payload, updatedAt: saved.updatedAt };
        currentWizard.current = latest; setWizard(latest);
        writeLocalDraft(latest, true);
        setDraftStatus(preferLocal ? 'saved' : 'restored');
      });
      setDraftSyncError(null); setDraftSaveError(null); setSaveError(null);
      setDraftSyncNotice(preferLocal ? 'この端末の内容を優先して下書きを同期しました。正式な記録を保存するには、もう一度「保存」を押してください。' : '別端末の最新の下書きを読み込みました。内容を確認してから保存してください。');
      onDraftChanged?.();
    } catch (error) {
      const failure = sharedDraftFailure(error);
      recordDiagnostic('record.draft.flush', error);
      if (failure === 'missing') markSharedDraftMissing();
      setDraftStatus(failure === 'locked' || failure === 'taken-over' ? failure : 'conflict');
      setDraftSyncError(failure === 'missing'
        ? '共有下書きが見つかりません。この端末の入力は保持しています。記録状況から保存済み・担当変更の状態を確認してください。'
        : failure === 'conflict'
          ? '操作中に共有下書きが再更新されました。どちらの内容も上書きしていません。別端末でこの下書きへの入力を止めてから、再度選択してください。'
          : failure === 'locked' || failure === 'taken-over'
            ? '担当が変わったため、下書きは上書きしていません。この端末の入力は保持しています。記録状況から担当を確認してください。'
            : '最新の共有下書きを確認・保存できませんでした。入力内容は保持しています。通信状況を確認してから再度選択してください。');
    } finally {
      conflictResolutionInProgress.current = false; setConflictResolutionBusy(false);
    }
  };

  const recoverSharedDraft = async (makeCopy: boolean) => {
    if (!sharedDraftMissing || !organizationId || !userId || readOnly || editingDisabled || !draftReady
      || saveInProgress.current || conflictResolutionInProgress.current) return;
    if (makeCopy && (!loadSavedStatus || !onRecoveredDraft || initialRecord || !isInputDraftKey(draftKey)
      || !currentWizard.current.selectedChildIds.length)) return;
    if (makeCopy && !window.confirm('この画面の入力を新しい共有下書きに復旧しますか？元の下書きや保存済みの記録は上書きしません。復旧後に内容を確認してから正式に保存してください。')) return;

    conflictResolutionInProgress.current = true;
    syncConflict.current = true;
    setConflictResolutionBusy(true); setDraftSyncError(null);
    try {
      await draftWrites.run(async () => {
        if (!recoveryMount.current) return;
        if (!makeCopy) {
          if (await loadRecordDraft(organizationId, draftKey)) {
            setSharedDraftMissing(false);
            setDraftSyncError('元の共有下書きを確認できました。残す内容を選択してください。');
          } else markSharedDraftMissing();
          return;
        }
        if (!loadSavedStatus || !onRecoveredDraft) return;
        const local = currentWizard.current;
        const payload = { ...local, draftCycleKey: getCurrentDraftCycleKey(), updatedAt: new Date().toISOString() };
        const attempt = recoveryAttempt.current?.sourceKey === draftKey
          ? recoveryAttempt.current : { sourceKey: draftKey, targetKey: createRecordDraftKey() };
        recoveryAttempt.current = attempt;
        const load = async (key: string) => {
          const row = await loadRecordDraft(organizationId, key);
          if (!row) return null;
          const normalized = normalizeWizardDraft(row.payload);
          if (!normalized) throw Error('DRAFT_RECOVERY_UNCONFIRMED');
          return { ...row, payload: normalized };
        };
        const recovery = await recoverMissingRecordDraft({
          payload,
          loadSource: () => load(attempt.sourceKey),
          loadRecovery: () => load(attempt.targetKey),
          loadSavedChildIds: async () => {
            const rows = await loadSavedStatus(organizationId, payload.date, new AbortController().signal);
            if (recoveryMount.current) setSavedStatus({ date: payload.date, rows });
            return rows.map(row => row.childId);
          },
          createRecovery: () => {
            if (!recoveryMount.current) throw Error('DRAFT_RECOVERY_INACTIVE');
            return saveRecordDraft(organizationId, userId, attempt.targetKey, payload, {
              deviceId, expectedRevision: null, recorderId: payload.recorderId || null,
            });
          },
        });
        if (!recoveryMount.current) return;
        if (recovery.kind === 'source-found') {
          setSharedDraftMissing(false);
          setDraftSyncError('元の共有下書きを確認できました。新しい下書きは作成していません。残す内容を選択してください。');
          return;
        }
        if (recovery.kind === 'already-saved') {
          setDraftSyncError('同じ日付・児童の保存済み記録があるため復旧を止めました。この画面の入力は残しています。「保存済み記録を見る」から確認してください。');
          return;
        }
        if (recovery.kind === 'recovery-changed') {
          setDraftSyncError('前回作成した復旧先の下書きに異なる内容があります。この画面も復旧先も上書きしていません。記録状況を確認してください。');
          return;
        }
        const recovered = recovery.draft;
        acknowledgeDraft(recovered.payload, recovered);
        const latest = { ...reconcileRecordDraft(local, local, recovered.payload).payload, updatedAt: recovered.updatedAt };
        const targetStorageKey = `support-record-draft-v2:${organizationId}:${userId}:${attempt.targetKey}`;
        writeLocalDraft(latest, true, targetStorageKey);
        // Keep the previous device copy but don't offer the duplicate as a
        // normal draft. Do not mark it if another tab has changed its input.
        if (allowLocalSensitiveStorage) {
          try {
            const raw = JSON.parse(localStorage.getItem(storageKey) || 'null');
            const backup = normalizeWizardDraft(raw);
            if (backup && sameDraftContent(backup, local)) {
              localStorage.setItem(storageKey, JSON.stringify({ ...raw, __recoveredAs: attempt.targetKey }));
            }
          } catch { /* The verified cloud copy is sufficient. */ }
        }
        skipNextDraftSave.current = true;
        syncConflict.current = false;
        setSharedDraftMissing(false);
        currentWizard.current = latest; setWizard(latest);
        setDraftStatus('saved'); setSaveError(null); setDraftSaveError(null);
        setDraftSyncNotice('入力を新しい共有下書きに復旧しました。内容を確認してから正式な記録を保存してください。');
        onRecoveredDraft(attempt.targetKey);
        onDraftChanged?.();
      });
    } catch (error) {
      if (!recoveryMount.current) return;
      recordDiagnostic('record.draft.flush', error);
      const failure = sharedDraftFailure(error);
      setDraftSyncError(failure === 'locked' || failure === 'taken-over'
        ? '同じ日付・児童に別の入力中の下書きがあるため復旧を止めました。入力は残しています。記録状況で担当を確認してください。'
        : '共有下書きを確認・復旧できませんでした。入力は残しています。通信状況を確認してから再試行してください。');
    } finally {
      conflictResolutionInProgress.current = false;
      if (recoveryMount.current) setConflictResolutionBusy(false);
    }
  };

  const currentPageStatuses = currentPageSteps.map((step) => answerStatus(step, activeChildDraft));
  const currentStatus: AnswerStatus = !isChildStep
    ? 'answered'
    : currentPageStatuses.length > 0 && currentPageStatuses.every((status) => status === 'answered')
      ? 'answered'
      : currentPageStatuses.length > 0 && currentPageStatuses.every((status) => status === 'skipped')
        ? 'skipped'
        : 'unanswered';
  const currentFieldWarning = currentPageSteps.length <= 1 && currentStep?.kind === 'field'
    ? fieldForStep(currentStep)?.warningText
    : undefined;
  const currentPageNumbers = currentPageSteps
    .map((step) => step.displayNumber)
    .filter((value): value is number => typeof value === 'number');
  const questionPositionLabel = isUnifiedTemplate(activeTemplate)
    ? currentStep?.kind === 'modules'
      ? '記録項目を選択'
      : currentStep?.moduleType
        ? `${RECORD_MODULE_LABELS[currentStep.moduleType]}を入力`
        : pageGroupKey(currentStep) === 'arrival'
          ? '来所時の様子'
          : '記録の準備'
    : currentPageNumbers.length > 1
      ? `質問 ${Math.min(...currentPageNumbers)}〜${Math.max(...currentPageNumbers)} / ${questionTotal}`
      : currentStep?.displayNumber
        ? `質問 ${currentStep.displayNumber} / ${questionTotal}`
        : `入力設定 ${wizard.currentStepIndex + 1} / ${steps.length}`;
  const draftStatusLabel = readOnly
    ? '閲覧中（自動保存なし）'
    : draftStatus === 'saving'
    ? '下書き保存中'
    : draftStatus === 'restored'
      ? '下書きを復元しました'
      : draftStatus === 'deleted'
        ? '入力中の記録を削除しました'
        : draftStatus === 'conflict'
            ? '別端末の更新を検出しました'
          : draftStatus === 'locked'
            ? '別の職員が同じ児童を入力中'
          : draftStatus === 'taken-over'
            ? '別の職員へ引き継がれました'
          : draftStatus === 'error'
            ? '下書きの共有保存に失敗'
            : wizard.selectedChildIds.length === 0
              ? '児童選択後に自動保存'
              : allowLocalSensitiveStorage
                ? '下書き自動保存'
                : 'クラウド下書き自動保存';
  const draggingChild = draggingChildId
    ? childrenList.find((child) => child.id === draggingChildId)
    : undefined;
  const draggingChildUnanswered = draggingChildId ? unansweredForChild(draggingChildId).length : 0;
  const pendingModuleCandidates = pendingModuleType
    ? activeChildDraft?.recordModules.filter((module) => module.type === pendingModuleType) || []
    : [];

  return (
    <form
      ref={formElement}
      id="record-wizard"
      onSubmit={handleSubmit}
      onFocusCapture={(event) => rememberFocusedEditor(event.target)}
      onInputCapture={(event) => rememberFocusedEditor(event.target, true)}
      className="mx-auto w-full min-w-0 max-w-4xl space-y-4 scroll-mt-20"
    >
      <ManualLinks screen={readOnly ? 'operations' : 'record'} section={currentStep?.kind} />
      {!initialRecord&&!readOnly&&wizard.selectedChildIds.some(id=>savedByChild.has(id))&&<section aria-label="入力中に保存済みになった記録" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm">
        <p className="font-bold">入力中に記録が保存されました</p>
        <p className="mt-1 text-xs">この画面の入力は保持しています。保存済みの内容を確認してから、必要な場合だけ再編集してください。他の児童は個別に保存できます。</p>
        <div className="mt-2 flex flex-wrap gap-2">{wizard.selectedChildIds.filter(id=>savedByChild.has(id)).map(id=><button key={id} type="button" className="min-h-10 rounded-lg border border-amber-300 bg-white px-2 text-xs font-bold" onClick={()=>void openSavedReview(savedByChild.get(id)!)}>{childrenList.find(child=>child.id===id)?.name || '児童'}：保存済み記録を見る</button>)}</div>
      </section>}
      {childTakeover && createPortal(
        <div className="fixed inset-0 z-[180] flex items-center justify-center bg-slate-950/60 p-3">
          <div ref={childTakeoverDialog} role="alertdialog" aria-modal="true" aria-labelledby="child-takeover-title" aria-describedby="child-takeover-description" aria-busy={childTakeoverBusy} className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-amber-300 bg-white p-5 shadow-2xl">
            <h2 id="child-takeover-title" className="flex items-center gap-2 text-lg font-black text-amber-950"><ArrowLeftRight className="h-5 w-5"/>入力中の児童を引き継ぎますか？</h2>
            <div id="child-takeover-description" className="mt-3 space-y-3 text-sm leading-relaxed text-slate-800">
              <p><strong>{childTakeover.date}・{childTakeover.childName}</strong>の記録は、<strong>{childTakeover.ownerName}</strong>が入力中です。</p>
              <p>入力済みの内容を保持したまま、<strong>{wizard.recorderName || userDisplayName || '現在の職員'}</strong>のこの入力画面へ追加します。今この画面で入力中の児童もそのまま残ります。</p>
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-950">引き継ぐのはこの児童1名だけです。元の職員は、この児童の入力を続けられなくなります。まだ共有保存されていない入力は移らないため、必要に応じて元の職員へ保存状況を確認してください。</p>
            </div>
            {childTakeoverError&&<p role="alert" className="mt-3 rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm font-bold text-rose-900">{childTakeoverError}</p>}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" disabled={childTakeoverBusy} onClick={()=>setChildTakeover(null)} className="min-h-12 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 disabled:opacity-40">キャンセル</button>
              <button type="button" disabled={childTakeoverBusy} onClick={()=>void confirmChildTakeover()} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-amber-700 px-4 text-sm font-black text-white disabled:opacity-50">{childTakeoverBusy&&<LoaderCircle className="h-4 w-4 animate-spin"/>}{childTakeoverBusy?'引き継ぎ中…':'入力済み内容を引き継いで追加'}</button>
            </div>
          </div>
        </div>, document.body,
      )}
      {!readOnly&&!initialRecord&&<section aria-label="同じ入力画面で児童をまとめて記録" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-teal-200 bg-white/95 px-3 py-2"><p className="text-xs font-bold text-teal-900"><span className="mr-2 text-slate-500">{wizard.date}</span>この画面で{wizard.selectedChildIds.length}名を入力中</p><div className="flex flex-wrap gap-2"><button type="button" aria-label="この画面に児童を追加" title="別画面を作らず、ここから児童を追加できます。" disabled={editingDisabled||!draftReady||isSaving||Boolean(savingChildId)} onClick={openChildAddition} className="flex min-h-11 items-center gap-1.5 rounded-lg bg-teal-700 px-3 text-xs font-bold text-white disabled:opacity-40"><UserPlus className="h-4 w-4"/>児童を追加</button>{onManageOwnDrafts&&<button type="button" aria-label="分かれた自分の記録をまとめる／別日を開く" disabled={editingDisabled||!draftReady||isSaving||Boolean(savingChildId)} onClick={()=>void manageOwnEntries()} className="min-h-11 rounded-lg border border-teal-300 px-3 text-xs font-bold text-teal-800 disabled:opacity-40">まとめる・別日</button>}</div></section>}
      {initialRecord&&!readOnly&&<p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">保存済み記録の再編集は、この児童1名のみが対象です。複数児童の新しい記録は「記録作成」から開いてください。</p>}
      {saveNotice && <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-900"><Check className="h-5 w-5 shrink-0" />{saveNotice}</div>}
      {(isSaving || savingChildId) && <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/30 p-4" role="status" aria-live="polite"><div className="flex items-center gap-3 rounded-xl bg-white p-5 font-bold text-slate-800 shadow-xl"><LoaderCircle className="h-5 w-5 animate-spin" />保存内容を確認・処理しています…</div></div>}
      {takeoverNotice && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-4" role="alertdialog" aria-modal="true" aria-labelledby="takeover-alert-title">
          <div className="w-full max-w-lg rounded-2xl border-2 border-amber-400 bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <AlertCircle className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <h2 id="takeover-alert-title" className="text-base font-black text-slate-950">
                  {takeoverNotice.kind === 'received'
                    ? '担当中の記録へ児童が追加されました'
                    : '記録が別の職員へ引き継がれました'}
                </h2>
                <p className="mt-2 text-sm font-bold leading-relaxed text-amber-950">
                  {takeoverNotice.childNames.join('、')}
                  {takeoverNotice.kind === 'transferred-out' && takeoverNotice.nextRecorderName
                    ? ` → ${takeoverNotice.nextRecorderName}`
                    : ''}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {takeoverNotice.syncing
                    ? '重複入力を防ぐため、この画面からの入力と自動保存を停止し、最新状態へ同期しています。'
                    : takeoverNotice.syncFailed
                      ? '最新状態を取得できなかったため、この画面からの入力を停止しました。記録状況へ戻って状態を確認してください。'
                      : takeoverNotice.kind === 'received'
                        ? '引き継いだ児童を現在の入力画面へ追加しました。確認後、児童タブを切り替えながら入力できます。'
                      : takeoverNotice.allTransferred
                        ? 'この画面の児童はすべて引き継がれました。この端末からの入力と自動保存は停止しています。'
                        : '引き継がれた児童を入力画面から取り除きました。確認後、残っている児童の入力を続けられます。'}
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              {takeoverNotice.syncing ? (
                <span className="flex min-h-11 items-center gap-2 rounded-xl bg-slate-100 px-4 text-sm font-bold text-slate-600">
                  <LoaderCircle className="h-4 w-4 animate-spin" />同期中
                </span>
              ) : takeoverNotice.syncFailed || (takeoverNotice.kind === 'transferred-out' && takeoverNotice.allTransferred) ? (
                <button
                  type="button"
                  onClick={() => onBackToRecordStatus?.()}
                  className="min-h-12 rounded-xl bg-slate-900 px-5 text-sm font-black text-white"
                >
                  記録状況へ戻る
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setTakeoverNotice(null)}
                  className="min-h-12 rounded-xl bg-amber-600 px-5 text-sm font-black text-white"
                >
                  {takeoverNotice.kind === 'received'
                    ? '確認して入力を続ける'
                    : '確認して残りの入力を続ける'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {pendingModuleType && typeof document !== 'undefined' && createPortal(
        <div
          className="ui-fade-in fixed inset-0 z-[110] flex items-end justify-center bg-slate-950/55 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-module-choice-title"
        >
          <button
            type="button"
            aria-label="記録項目の選択を閉じる"
            onClick={() => setPendingModuleType(null)}
            className="absolute inset-0 h-full w-full cursor-default"
          />
          <section className="ui-panel-enter relative w-full max-w-lg overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
            <header className="border-b border-slate-200 bg-teal-50 px-5 py-4 sm:px-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-[0.15em] text-teal-700">入力内容は残っています</p>
                  <h2 id="record-module-choice-title" className="mt-1 text-lg font-black text-slate-950">
                    {RECORD_MODULE_LABELS[pendingModuleType]}の記録がすでにあります
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {SINGLE_RECORD_MODULES.has(pendingModuleType)
                      ? '入力内容は消えていません。既存の記録を選んで続きから入力してください。'
                      : '続きを入力する記録を選ぶか、新しい入力項目を追加してください。'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingModuleType(null)}
                  aria-label="閉じる"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-slate-600 shadow-sm"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </header>
            <div className="max-h-[58dvh] space-y-3 overflow-y-auto p-4 sm:p-6">
              <div className="space-y-2">
                {pendingModuleCandidates.map((module, index) => {
                  const moduleSteps = steps.filter((step) => step.moduleId === module.id);
                  const answered = moduleSteps.filter((step) => answerStatus(step, activeChildDraft) === 'answered').length;
                  const complete = moduleSteps.length > 0 && answered === moduleSteps.length;
                  return (
                    <button
                      key={module.id}
                      type="button"
                      onClick={() => {
                        setPendingModuleType(null);
                        openRecordModule(module);
                      }}
                      className="flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:bg-teal-50"
                    >
                      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${complete ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                        {complete ? <Check className="h-5 w-5" /> : <Circle className="h-5 w-5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <strong className="block text-sm text-slate-950">
                          {RECORD_MODULE_LABELS[module.type]}{pendingModuleCandidates.length > 1 ? ` ${index + 1}` : ''}
                        </strong>
                        <span className={`mt-0.5 block text-xs font-bold ${complete ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {complete ? '入力済み' : `${answered} / ${moduleSteps.length}項目を入力済み`}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-xl bg-teal-700 px-3 py-2 text-xs font-black text-white">再開</span>
                    </button>
                  );
                })}
              </div>
              {SINGLE_RECORD_MODULES.has(pendingModuleType) ? (
                <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs font-bold leading-relaxed text-sky-900">
                  {RECORD_MODULE_LABELS[pendingModuleType]}は1日につき1件です。上の「再開」から既存内容を編集してください。
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const type = pendingModuleType;
                    setPendingModuleType(null);
                    createAndOpenRecordModule(type);
                  }}
                  className="min-h-12 w-full rounded-2xl border-2 border-dashed border-teal-400 bg-teal-50 px-4 text-sm font-black text-teal-800"
                >
                  ＋ 新しい{RECORD_MODULE_LABELS[pendingModuleType]}を追加
                </button>
              )}
              <button
                type="button"
                onClick={() => setPendingModuleType(null)}
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-600"
              >
                キャンセル
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}
      {readOnly && (
        <div className="flex items-start gap-3 rounded-xl border-2 border-sky-300 bg-sky-50 p-4 text-sky-950">
          <Eye className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="text-sm font-black">別指導員が入力中・閲覧のみ</p>
            <p className="mt-1 text-xs leading-relaxed">
              {readOnlyOwnerName || '別の指導員'}が編集中です。質問間の移動と入力状況の確認はできますが、内容は変更できません。
            </p>
          </div>
        </div>
      )}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-bold text-slate-700">
            {currentStep?.kind === 'review'
              ? '最終確認'
              : questionPositionLabel}
          </span>
          <span
            aria-live="polite"
            className={`flex items-center gap-1 ${
              draftStatus === 'error' || draftStatus === 'conflict' || draftWriteBlocked
                ? 'text-rose-600'
                : draftStatus === 'deleted'
                  ? 'font-bold text-amber-700'
                  : 'text-slate-500'
            }`}
          >
            <Cloud className="h-4 w-4" />{draftStatusLabel}
          </span>
          {organizationId&&userId&&!readOnly&&!initialRecord&&<button type="button" aria-label="別端末の最新入力を確認" title="別端末の最新入力を確認（表示位置は変わりません）" disabled={!draftReady||draftSyncing||isSaving||Boolean(savingChildId)||editingDisabled||draftStatus==='conflict'} onClick={()=>void requestDraftSync.current?.()} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-teal-800 disabled:opacity-40"><RefreshCw className="h-4 w-4"/></button>}
        </div>
        {draftSyncError&&draftStatus!=='conflict'&&<p role="alert" className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-bold text-amber-950">{draftSyncError}</p>}
        {draftSyncNotice&&<p role="status" className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-900">{draftSyncNotice}</p>}
        <div className="mt-2 flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
          <p className="text-xs leading-relaxed text-slate-600">
            {wizard.selectedChildIds.length === 0
              ? '児童を選択するまでは入力中の記録として保存されません。'
              : allowLocalSensitiveStorage
                ? '入力内容は自動保存され、保存または削除するまで入力中の記録として残ります。'
                : '個人端末用の現場モードでは、入力内容を端末内へ残さずクラウドだけに自動保存します。'}
          </p>
          {!editingDisabled && (wizard.selectedChildIds.length > 0 || Boolean(initialRecord)) && <button
            type="button"
            aria-label="入力中の記録を削除"
            title="入力中の記録を削除（保存済み記録は削除されません）"
            onClick={() => void clearCurrentDraft()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-300 bg-white text-rose-700 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
          >
            <Trash2 aria-hidden="true" className="h-5 w-5" />
          </button>}
        </div>
        {draftStatus === 'error' && draftSaveError && !takeoverNotice && (
          <div className="mt-3 rounded-xl border-2 border-rose-300 bg-rose-50 p-4" role="alert">
            <p className="text-sm font-black text-rose-950">共有保存を完了できませんでした</p>
            <p className="mt-1 text-xs leading-relaxed text-rose-800">{draftSaveError}</p>
            <button
              type="button"
              onClick={() => setDraftRetryToken((previous) => previous + 1)}
              className="mt-3 min-h-11 rounded-xl bg-rose-700 px-4 text-sm font-black text-white"
            >
              共有保存を再試行
            </button>
          </div>
        )}
        {draftStatus === 'conflict' && (
          <div className="mt-3 rounded-xl border-2 border-rose-300 bg-rose-50 p-4">
            <p className="text-sm font-black text-rose-900">{sharedDraftMissing ? '共有下書きを取得できません' : '同じ下書きが別端末で更新されています'}</p>
            <p className="mt-1 text-xs leading-relaxed text-rose-800">
              {sharedDraftMissing
                ? '入力はこの画面に残っています。復旧は新しい下書きへの保存で、正式な記録はまだ作成しません。'
                : '別端末の新しい入力と、この端末の未送信内容を確認する必要があります。両方の内容は保持し、自動上書きを停止しています。残したい内容を選択してください。'}
            </p>
            {draftSyncError && <p role="alert" className="mt-2 text-sm font-bold text-rose-950">{draftSyncError}</p>}
            {conflictResolutionBusy && <p role="status" className="mt-2 text-sm font-bold text-rose-900">共有下書きを確認・処理中です。入力内容は残しています。</p>}
            {sharedDraftMissing ? <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={editingDisabled || isSaving || Boolean(savingChildId)} onClick={() => void recoverSharedDraft(false)} className="min-h-12 rounded-xl border border-rose-300 bg-white px-4 text-sm font-bold text-rose-800 disabled:opacity-50">共有下書きを再確認</button>
              {loadSavedStatus && onRecoveredDraft && !initialRecord && isInputDraftKey(draftKey) && wizard.selectedChildIds.length > 0 &&
                <button type="button" disabled={editingDisabled || isSaving || Boolean(savingChildId)} onClick={() => void recoverSharedDraft(true)} className="min-h-12 rounded-xl bg-rose-700 px-4 text-sm font-bold text-white disabled:opacity-50">入力を新しい下書きへ復旧</button>}
            </div> : <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={editingDisabled || isSaving || Boolean(savingChildId)}
                onClick={() => void resolveDraftConflict(false)}
                className="min-h-12 rounded-xl border border-rose-300 bg-white px-4 text-sm font-bold text-rose-800 disabled:opacity-50"
              >
                別端末の最新内容を読み込む
              </button>
              <button
                type="button"
                disabled={editingDisabled || isSaving || Boolean(savingChildId)}
                onClick={() => void resolveDraftConflict(true)}
                className="min-h-12 rounded-xl bg-rose-700 px-4 text-sm font-bold text-white disabled:opacity-50"
              >
                この端末の内容を残す
              </button>
            </div>}
          </div>
        )}
        {draftWriteBlocked && !takeoverNotice && (
          <div className="mt-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-4">
            <p className="text-sm font-black text-amber-950">
              {draftStatus === 'taken-over'
                ? 'この記録は別の職員へ引き継がれました'
                : '選択した児童は別の職員が入力中です'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-amber-900">
              重複記録を防ぐため、この画面からの入力と共有保存を停止しました。ホームの「本日の運用」から入力状況を確認してください。
            </p>
          </div>
        )}
      </div>

      {wizard.selectedChildIds.length > 0 && wizard.currentStepIndex >= 2 && (
        <div className="app-sticky-below-header sticky z-20 rounded-xl border border-slate-200 bg-white/95 p-2 shadow-sm backdrop-blur">
          <div className="mb-2 flex items-center justify-between gap-3 px-1">
            <p className="text-[11px] font-black text-slate-600">
              {reorderingChildTabs ? '児童名側でスクロール・右端のハンドルを長押しして移動' : '児童切替'}
            </p>
            {!initialRecord&&!editingDisabled&&<button type="button" onClick={openChildAddition} className="flex min-h-9 items-center gap-1 rounded-lg bg-teal-700 px-2 text-xs font-bold text-white"><UserPlus className="h-4 w-4"/>この画面に児童を追加</button>}
            {wizard.selectedChildIds.length > 1 && !editingDisabled && (
              <button
                type="button"
                aria-pressed={reorderingChildTabs}
                onClick={() => {
                  setDraggingChildId(null);
                  setReorderingChildTabs((previous) => !previous);
                }}
                className={`flex min-h-9 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-black ${
                  reorderingChildTabs
                    ? 'border-teal-600 bg-teal-50 text-teal-800'
                    : 'border-slate-300 bg-white text-slate-600'
                }`}
              >
                <ArrowLeftRight className="h-4 w-4" />
                {reorderingChildTabs ? '並べ替えを終了' : 'ドラッグで並べ替え'}
              </button>
            )}
          </div>
          <DndContext
            sensors={childTabSensors}
            collisionDetection={closestCenter}
            onDragStart={handleChildTabDragStart}
            onDragCancel={() => setDraggingChildId(null)}
            onDragEnd={handleChildTabDragEnd}
          >
            <SortableContext items={wizard.selectedChildIds} strategy={horizontalListSortingStrategy}>
              <div className="ui-scrollbar flex gap-2 overflow-x-auto overscroll-x-contain pb-1" aria-label="記録対象児童の並び順">
                {wizard.selectedChildIds.map((childId, index) => {
                  const child = childrenList.find((item) => item.id === childId);
                  return (
                    <SortableChildTab
                      key={childId}
                      childId={childId}
                      childName={child?.name || '児童'}
                      index={index}
                      unanswered={unansweredForChild(childId).length}
                      active={wizard.activeChildId === childId}
                      reordering={reorderingChildTabs}
                      onSelect={() => switchChild(childId)}
                    />
                  );
                })}
              </div>
            </SortableContext>
            {typeof document !== 'undefined' && createPortal(
              <DragOverlay
                adjustScale={false}
                dropAnimation={{ duration: 190, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}
                zIndex={150}
              >
                {draggingChild ? (
                  <ChildTabDragPreview
                    childName={draggingChild.name}
                    unanswered={draggingChildUnanswered}
                  />
                ) : null}
              </DragOverlay>,
              document.body,
            )}
          </DndContext>
        </div>
      )}

      {!readOnly && wizard.activeChildId && <div key={wizard.activeChildId}><PreviousRecordReference childId={wizard.activeChildId} date={wizard.date} records={savedRecords} /></div>}
      {lessonImportEnabled&&organizationId&&userId&&!readOnly&&wizard.selectedChildIds.length>0&&<section aria-label="Dレッスンの自動反映" className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs text-teal-950">
        <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
          <label className="flex min-h-11 items-center gap-2 font-bold"><input type="checkbox" checked={automaticLessonEnabled} disabled={editingDisabled||isSaving||Boolean(savingChildId)} onChange={event=>setAutomaticLessonEnabled(event.target.checked)} className="h-4 w-4 accent-teal-700"/>Dレッスンの実績を自動反映</label>
          {automaticLessonEnabled&&<div className="order-last min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-auto"><LessonAutoStatus compact description={`選択した児童の${wizard.date}の練習内容を「パソコン」に追加します。手入力・観察は保持し、記録の確定保存は職員が行います。`} results={lessonAuto.results} issues={lessonAutoIssues} childrenList={childrenList} disabled={editingDisabled||isSaving||Boolean(savingChildId)} onRefresh={lessonAuto.refresh}/></div>}
          <button type="button" aria-label="最新の実績を再取得" title="最新の実績を再取得" disabled={!automaticLessonEnabled||editingDisabled||isSaving||Boolean(savingChildId)||Object.values(lessonAuto.results).some(row=>row.status==='loading')} onClick={()=>lessonAuto.refresh()} className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-teal-300 bg-white font-bold disabled:opacity-50"><RefreshCw aria-hidden="true" className="h-4 w-4"/></button>
        </div>
        {initialRecord&&!automaticLessonEnabled&&<p className="pb-1 text-xs">保存済み記録は自動変更しません。必要な場合のみオンにしてください。</p>}
      </section>}

      <section className="w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="p-5 sm:p-7 border-b border-slate-100">
          {isChildStep && (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1 text-xs font-bold text-teal-700"><Users className="h-4 w-4" />{activeChild?.name || '児童を選択してください'}の記録</p>
              <ChildIndividualSupportBadge organizationId={organizationId} userId={userId} childId={activeChild?.id} date={wizard.date}/>
              {activeChild && (
                <div className="flex flex-wrap justify-end gap-1.5">
                  <button type="button" onClick={() => setHandoverReferenceOpen(true)} className="flex min-h-10 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-black text-amber-900"><MessageSquareText className="h-4 w-4" />申し送り {relevantHandovers.length > 0 && <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[9px] text-white">{relevantHandovers.length}</span>}</button>
                  <button type="button" onClick={() => setInfoChild(activeChild)} className="flex min-h-10 items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-3 text-xs font-black text-teal-800"><Info className="h-4 w-4" />児童情報</button>
                </div>
              )}
            </div>
          )}
          <div className="flex items-start gap-3">
            <div className={`mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${currentStatus === 'answered' ? 'bg-emerald-100 text-emerald-700' : currentStatus === 'skipped' ? 'bg-slate-200 text-slate-500' : 'bg-amber-100 text-amber-700'}`}>{currentStatus === 'answered' ? <Check className="h-4 w-4" /> : currentStatus === 'skipped' ? <SkipForward className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}</div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold leading-relaxed text-slate-900 sm:text-xl">{pageTitle(currentStep)}</h2>
                {currentPageSteps.length > 1 && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-black text-slate-600">{currentPageStatuses.filter((status) => status === 'answered').length} / {currentPageSteps.length} 回答</span>}
              </div>
              {currentPageSteps.length > 1 && <p className="mt-1 text-xs font-medium text-slate-500">{
                currentPageSteps.some((step) => /_(study|pc)_posture$/.test(step.fieldId || ''))
                  ? '姿勢は上部からいつでも入力できます。ほかの項目はタップして1つずつ開きます。'
                  : '必要な項目をタップして入力してください。入力済みの内容は閉じた状態でも確認できます。'
              }</p>}
              {currentFieldWarning && <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-black leading-relaxed text-rose-700">{currentFieldWarning}</p>}
              {currentPageSteps.length <= 1 && currentStep?.help && <p className="mt-2 text-sm leading-relaxed text-slate-500">{currentStep.help}</p>}
            </div>
          </div>
        </div>
        <fieldset disabled={editingDisabled || isSaving || Boolean(savingChildId)} className="box-border w-full min-w-0 max-w-full overflow-x-hidden p-5 disabled:opacity-80 sm:p-7">{renderStep()}{stepError && <div className="mt-4 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle className="w-5 h-5 shrink-0" />{stepError}</div>}</fieldset>
      </section>

      {wizard.selectedChildIds.length > 0 && (
        <details id="question-index" className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-xs shadow-sm">
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 font-bold text-slate-800">
            <ListChecks className="h-5 w-5 shrink-0 text-teal-600" />
            <span className="min-w-0 flex-1"><span className="block text-sm">質問一覧・未回答を確認</span><span className="mt-0.5 block text-[11px] font-medium text-slate-500">質問を選ぶと、その質問を含む入力画面へ移動します</span></span>
            {unansweredCount > 0 ? <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-black text-amber-800">未回答 {unansweredCount}</span> : <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-black text-emerald-800">全回答済み</span>}
          </summary>
          <div className="border-t border-slate-200 bg-slate-50 p-3 sm:p-4">
            <div className="mb-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setQuestionIndexMode('unanswered')} className={`min-h-11 rounded-xl border px-3 text-sm font-black ${questionIndexMode === 'unanswered' ? 'border-amber-500 bg-amber-100 text-amber-950' : 'border-slate-300 bg-white text-slate-600'}`}>未回答のみ（{unansweredCount}）</button>
              <button type="button" onClick={() => setQuestionIndexMode('all')} className={`min-h-11 rounded-xl border px-3 text-sm font-black ${questionIndexMode === 'all' ? 'border-teal-500 bg-teal-100 text-teal-950' : 'border-slate-300 bg-white text-slate-600'}`}>すべて（{perChildSteps.length}）</button>
            </div>
            {skippedCount > 0 && <p className="mb-3 rounded-lg bg-slate-200 px-3 py-2 text-[11px] font-bold text-slate-700">スキップ済み：{skippedCount}件</p>}
            {indexedQuestionGroups.length === 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                <Check className="mx-auto h-6 w-6 text-emerald-600" />
                <p className="mt-2 text-sm font-black text-emerald-900">未回答の質問はありません</p>
              </div>
            ) : (
              <div className="space-y-3">
                {indexedQuestionGroups.map((group) => (
                  <section key={group.label} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <h3 className="border-b border-slate-100 bg-slate-100/80 px-3 py-2 text-xs font-black text-slate-700">{group.label}</h3>
                    <div className="divide-y divide-slate-100">
                      {group.steps.map((step) => {
                        const status = answerStatus(step, activeChildDraft);
                        return <button key={step.id} type="button" onClick={() => moveToChildStep(wizard.activeChildId, step.id)} className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50"><span className={`h-3 w-3 shrink-0 rounded-full ${status === 'answered' ? 'bg-emerald-500' : status === 'skipped' ? 'bg-slate-400' : 'bg-amber-500'}`} /><span className="min-w-0 flex-1 text-sm font-bold leading-relaxed text-slate-800">{step.title}</span><span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-black ${status === 'answered' ? 'bg-emerald-100 text-emerald-800' : status === 'skipped' ? 'bg-slate-200 text-slate-700' : 'bg-amber-100 text-amber-800'}`}>{status === 'answered' ? '回答済' : status === 'skipped' ? 'スキップ' : '未回答'}</span></button>;
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        </details>
      )}

      {saveError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{saveError}</div>}
      {savedReview&&<dialog ref={savedReviewDialog} onCancel={event=>{event.preventDefault();closeSavedReview();}} aria-label="保存済みの支援経過記録" className="fixed inset-0 m-auto max-h-[90dvh] w-[min(42rem,calc(100%-2rem))] rounded-2xl bg-white p-4 text-slate-900 shadow-xl backdrop:bg-slate-950/60">
        <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-bold">保存済みの支援経過記録</h2><button type="button" autoFocus onClick={closeSavedReview} className="min-h-11 rounded-lg border px-3 text-sm font-bold">閉じる</button></div>
        {savedReview.error&&<p role="alert" className="mt-2 text-sm text-rose-800">{savedReview.error}</p>}
        {!savedReview.error&&!savedReview.record&&<p role="status">読み込み中…</p>}
        {savedReview.record&&<><p className="mt-2 text-sm font-bold">{savedReview.record.date}／{savedReview.record.childName}／{savedReview.record.approvalStatus}</p>
          <pre className="my-3 max-h-[55dvh] overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 font-sans text-sm">{generateRecordSummary(savedReview.record)}</pre>
          {savedReview.record.approvalStatus==='確認済み'?<p className="text-xs">承認済みの記録は、児発管が要修正に変更した後に再編集できます。</p>:onEditSavedRecord&&<button type="button" disabled={saveInProgress.current||isSaving||Boolean(savingChildId)} className="min-h-11 rounded-lg bg-teal-700 px-3 text-sm font-bold text-white disabled:opacity-50" onClick={()=>void editSavedReview()}>保存済み記録を再編集</button>}
        </>}
      </dialog>}
      {pendingCompletion && <button type="button" disabled={isSaving} onClick={() => void retrySaveCompletion()} className="min-h-12 w-full rounded-xl bg-teal-700 px-4 text-sm font-black text-white disabled:opacity-50">入力中一覧の更新を再試行</button>}

      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <button type="button" onClick={goPrevious} disabled={wizard.currentStepIndex === 0} className="min-h-12 rounded-xl border border-slate-300 px-4 text-sm font-bold text-slate-700 disabled:opacity-40 flex items-center justify-center gap-2"><ChevronLeft className="w-4 h-4" />前の質問</button>
        <div className="flex flex-col sm:flex-row gap-2">
          {isChildStep && currentStep?.kind !== 'modules' && currentPageSteps.length <= 1 && !editingDisabled && <button type="button" onClick={(event) => { event.preventDefault(); skipCurrent(); }} className="min-h-12 rounded-xl border border-slate-300 px-4 text-sm font-bold text-slate-600 flex items-center justify-center gap-2"><SkipForward className="w-4 h-4" />この質問をスキップ</button>}
          {isChildStep && currentStep?.kind !== 'review' && !editingDisabled && (
            <button
              type="button"
              onClick={(event) => { event.preventDefault(); goToReview(); }}
              className="min-h-12 rounded-xl border-2 border-emerald-500 bg-emerald-50 px-5 text-sm font-black text-emerald-800"
            >
              入力を終えて確認
            </button>
          )}
          {currentStep?.kind === 'review'
            ? editingDisabled
              ? <span className="flex min-h-12 items-center justify-center rounded-xl bg-sky-100 px-6 text-sm font-black text-sky-900">{readOnly ? '閲覧モード' : '入力停止中'}</span>
              : <button type="submit" disabled={isSaving || Boolean(savingChildId) || !draftReady || wizard.selectedChildIds.length === 0} className="min-h-12 rounded-xl bg-emerald-600 disabled:bg-slate-400 px-6 text-sm font-bold text-white flex items-center justify-center gap-2"><Save className="w-4 h-4" />{isSaving ? '保存中...' : `入力中の${wizard.selectedChildIds.length}名分をまとめて保存`}</button>
            : currentStep?.kind !== 'modules' && <button type="button" onClick={(event) => { event.preventDefault(); goNext(); }} className="min-h-12 rounded-xl bg-teal-600 px-6 text-sm font-bold text-white flex items-center justify-center gap-2">{currentStep?.moduleId ? '項目選択へ戻る' : '次の質問'}<ChevronRight className="w-4 h-4" /></button>}
        </div>
      </div>

      <QuickMemoPad
        organizationId={organizationId}
        userId={userId}
        recorderId={activeRecorder?.id}
        allowLocalSensitiveStorage={allowLocalSensitiveStorage}
        children={childrenList}
        onCreateHandover={onCreateHandover}
      />
      <ChildInfoDialog child={infoChild} onClose={() => setInfoChild(null)} />
      {handoverReferenceOpen && (
        <div className="ui-fade-in fixed inset-0 z-[105] flex items-end justify-end bg-slate-950/50 sm:p-4" role="dialog" aria-modal="true" aria-label="申し送りを確認">
          <button type="button" aria-label="申し送りを閉じる" onClick={() => setHandoverReferenceOpen(false)} className="absolute inset-0 h-full w-full" />
          <aside className="ui-panel-enter relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-xl sm:rounded-3xl">
            <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-amber-50 p-4">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-[0.15em] text-amber-700">入力しながら参照</p>
                <h3 className="truncate text-lg font-black text-slate-950">{activeChild?.name}さんの申し送り</h3>
                <p className="mt-0.5 text-[10px] text-slate-600">「コピー」後、入力欄を長押しして貼り付けできます。</p>
              </div>
              <button type="button" onClick={() => setHandoverReferenceOpen(false)} aria-label="閉じる" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-slate-600 shadow-sm"><X className="h-5 w-5" /></button>
            </header>
            <div className="ui-scrollbar flex-1 space-y-2 overflow-y-auto p-3 sm:p-4">
              {relevantHandovers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm font-bold text-slate-400">未完了の申し送りはありません。</div>
              ) : relevantHandovers.map((item) => (
                <article key={item.id} className={`rounded-2xl border p-3 ${item.priority === '緊急' ? 'border-rose-300 bg-rose-50' : item.priority === '重要' ? 'border-amber-300 bg-amber-50/70' : 'border-slate-200 bg-white'}`}>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black">
                    <span className="rounded-full bg-slate-900 px-2 py-1 text-white">{item.category}</span>
                    <span className={`rounded-full px-2 py-1 ${item.priority === '緊急' ? 'bg-rose-600 text-white' : item.priority === '重要' ? 'bg-amber-400 text-amber-950' : 'bg-slate-100 text-slate-600'}`}>{item.priority}</span>
                    <span className="rounded-full bg-white/80 px-2 py-1 text-slate-600">{item.status}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm font-medium leading-relaxed text-slate-800">{item.content}</p>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="truncate text-[10px] text-slate-500">{item.createdByRecorderName || '作成者未設定'}{item.dueDate ? `・期限 ${item.dueDate}` : ''}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(item.content);
                        setCopiedHandoverId(item.id);
                        window.setTimeout(() => setCopiedHandoverId((current) => current === item.id ? null : current), 1800);
                      }}
                      className="flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-slate-900 px-3 text-xs font-black text-white"
                    >
                      {copiedHandoverId === item.id ? <Check className="h-4 w-4" /> : <ClipboardCopy className="h-4 w-4" />}{copiedHandoverId === item.id ? 'コピー済み' : 'コピー'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
            <div className="border-t border-slate-200 p-3"><button type="button" onClick={() => setHandoverReferenceOpen(false)} className="min-h-12 w-full rounded-xl bg-teal-600 text-sm font-black text-white">入力画面へ戻る</button></div>
          </aside>
        </div>
      )}

    </form>
  );
};

function ABCModeSelector({
  mode,
  onChange,
}: {
  mode: 'abc' | 'free';
  onChange: (mode: 'abc' | 'free') => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
      <p className="mb-2 text-xs font-black text-slate-700">入力方法を選択</p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onChange('abc')}
          className={`min-h-12 rounded-xl border-2 px-3 text-sm font-black ${mode === 'abc' ? 'border-violet-500 bg-violet-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
        >
          ABCで整理
        </button>
        <button
          type="button"
          onClick={() => onChange('free')}
          className={`min-h-12 rounded-xl border-2 px-3 text-sm font-black ${mode === 'free' ? 'border-teal-500 bg-teal-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
        >
          自由記入
        </button>
      </div>
    </div>
  );
}

function ReviewAllChildren({
  wizard,
  childrenList,
  getTemplateForChild,
  getStepsForChild,
  answerStatus,
  checks,
  checksAcknowledged,
  onChecksAcknowledged,
  onJump,
  onSaveChild,
  savingChildId,
  saveDisabled,
}: {
  wizard: WizardDraft;
  childrenList: ChildProfile[];
  getTemplateForChild: (childId: string) => Template | undefined;
  getStepsForChild: (childId: string) => WizardStep[];
  answerStatus: (childId: string, step: WizardStep, draft?: ChildDraft) => AnswerStatus;
  checks: PreSaveCheck[];
  checksAcknowledged: boolean;
  onChecksAcknowledged: (checked: boolean) => void;
  onJump: (childId: string, stepId: string, focusSubject?: string) => void;
  onSaveChild: (childId: string) => void;
  savingChildId: string | null;
  saveDisabled: boolean;
}) {
  const errors = checks.filter((check) => check.level === 'error');
  const notices = checks.filter((check) => check.level !== 'error');
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold text-teal-700">保存する記録の確認</p><p className="mt-1 text-lg font-black text-teal-950">{wizard.date} <span className="ml-2 text-sm">入力中 {wizard.selectedChildIds.length}名</span></p><p className="mt-1 text-xs text-slate-600">記録者：{wizard.recorderName}</p></div><Save className="h-6 w-6 text-teal-600" /></div>
        <p className="mt-3 border-t border-teal-200 pt-3 text-xs leading-relaxed text-teal-900">児童ごとのボタンは、その1名だけを保存します。保存した児童は入力中から外れ、残りの児童は続けて入力できます。</p>
      </div>
      <section className={`rounded-xl border-2 p-4 ${
        errors.length > 0
          ? 'border-rose-300 bg-rose-50'
          : notices.length > 0
            ? 'border-amber-300 bg-amber-50'
            : 'border-emerald-300 bg-emerald-50'
      }`}>
        <h3 className="flex items-center gap-2 text-sm font-black text-slate-900">
          <ListChecks className="h-5 w-5" />保存前の自動点検
        </h3>
        {checks.length === 0 ? (
          <p className="mt-2 text-sm font-bold text-emerald-800">入力内容に問題は見つかりませんでした。</p>
        ) : (
          <>
            <div className="mt-3 space-y-2">
              {checks.map((check) => (
                <div key={check.id} className={`rounded-lg border bg-white p-3 ${
                  check.level === 'error'
                    ? 'border-rose-200'
                    : check.level === 'warning'
                      ? 'border-amber-200'
                      : 'border-slate-200'
                }`}>
                  <p className={`text-xs font-black ${
                    check.level === 'error'
                      ? 'text-rose-800'
                      : check.level === 'warning'
                        ? 'text-amber-900'
                        : 'text-slate-700'
                  }`}>
                    {check.level === 'error' ? '修正必須' : check.level === 'warning' ? '要確認' : '確認'}・{check.childName}
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900">{check.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{check.detail}</p>
                  {check.stepId && (
                    <button
                      type="button"
                      onClick={() => onJump(check.childId, check.stepId!, check.focusSubject)}
                      className="mt-2 min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-black text-slate-800"
                    >
                      未入力箇所へ移動
                    </button>
                  )}
                </div>
              ))}
            </div>
            {notices.length > 0 && (
              <label className="mt-3 flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-amber-300 bg-white px-4 text-sm font-black text-amber-950">
                <input
                  type="checkbox"
                  checked={checksAcknowledged}
                  onChange={(event) => onChecksAcknowledged(event.target.checked)}
                  className="h-5 w-5 rounded border-slate-300 text-teal-600"
                />
                点検結果を確認しました
              </label>
            )}
          </>
        )}
      </section>
      {wizard.selectedChildIds.map((childId) => {
        const child = childrenList.find((item) => item.id === childId);
        const draft = wizard.childDrafts[childId];
        const template = getTemplateForChild(childId);
        const childSteps = getStepsForChild(childId);
        const unanswered = childSteps.filter((step) => answerStatus(childId, step, draft) === 'unanswered');
        const skipped = childSteps.filter((step) => answerStatus(childId, step, draft) === 'skipped');
        return (
          <article key={childId} className="rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-bold text-slate-900">{child?.name || '児童'}</h3>{template && !isUnifiedTemplate(template) && <p className="mt-0.5 text-[10px] font-bold text-violet-700">{template.name}</p>}</div><div className="flex gap-2 text-[10px] font-bold"><span className={`rounded-full px-2 py-1 ${unanswered.length ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{unanswered.length ? `未回答 ${unanswered.length}` : '全回答済み'}</span>{skipped.length > 0 && <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600">スキップ {skipped.length}</span>}</div></div>
            <p className="text-xs text-slate-600">出欠：{draft?.attendance || '未回答'}{draft?.attendanceNote ? `（${draft.attendanceNote}）` : ''} ／ 表情：{draft?.expressions.join('、') || '未回答'}{draft?.recordModules.some((module) => module.type === 'snack') ? ` ／ おやつ：${draft.snack || '未回答'}` : ''}</p>
            {unanswered.length > 0 && <div className="rounded-lg bg-amber-50 p-3"><p className="text-xs font-bold text-amber-900 mb-2">未回答の質問</p><div className="flex flex-wrap gap-2">{unanswered.map((step) => <button key={step.id} type="button" onClick={() => onJump(childId, step.id)} className="rounded-md border border-amber-300 bg-white px-2 py-1 text-[11px] text-amber-900">{step.title}</button>)}</div></div>}
            {template && isUnifiedTemplate(template) ? (
              <details className="overflow-hidden rounded-xl border border-slate-300">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 bg-slate-100 px-3 py-2 text-xs font-black text-slate-700"><span>文章合成プレビュー</span><span className="text-[10px] text-slate-500">タップして表示</span></summary>
                <pre className="whitespace-pre-wrap bg-white p-4 font-sans text-xs leading-relaxed text-slate-800">{generateUnifiedRecordSummary({
                  recorderName: wizard.recorderName,
                  attendance: draft?.attendance || '',
                  attendanceNote: draft?.attendanceNote,
                  expressions: draft?.expressions || [],
                  expressionNote: draft?.expressionNote,
                  snack: draft?.snack || '',
                  snackNote: draft?.snackNote,
                  sectionAnswers: withRecordModuleMetadata(draft?.sectionAnswers || {}, draft?.recordModules || []),
                })}</pre>
              </details>
            ) : template && (isStructuredWeekdayTemplate(template) || isStructuredHolidayTemplate(template)) ? (
              <details className="overflow-hidden rounded-xl border border-slate-300">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 bg-slate-100 px-3 py-2 text-xs font-black text-slate-700">
                  <span>文章合成プレビュー</span><span className="text-[10px] text-slate-500">タップして表示</span>
                </summary>
                <pre className="whitespace-pre-wrap bg-white p-4 font-sans text-xs leading-relaxed text-slate-800">{(isStructuredHolidayTemplate(template) ? generateStructuredHolidaySummary : generateStructuredWeekdaySummary)({
                  recorderName: wizard.recorderName,
                  attendance: draft?.attendance || '',
                  attendanceNote: draft?.attendanceNote,
                  expressions: draft?.expressions || [],
                  expressionNote: draft?.expressionNote,
                  snack: draft?.snack || '',
                  snackNote: draft?.snackNote,
                  sectionAnswers: draft?.sectionAnswers || {},
                })}</pre>
              </details>
            ) : <details className="overflow-hidden rounded-xl border border-slate-300"><summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 bg-slate-100 px-3 py-2 text-xs font-black text-slate-700"><span>入力内容プレビュー</span><span className="text-[10px] text-slate-500">タップして表示</span></summary><div className="space-y-2 p-3">{template?.sections.map((section) => {
              const answer = draft?.sectionAnswers[section.id];
              const specialText = answer?.abcAnalysis?.inputMode === 'free'
                ? answer.abcAnalysis.freeText
                : answer?.abcAnalysis?.summary;
              return <div key={section.id} className="rounded-lg bg-slate-50 p-3 text-xs"><p className="font-bold mb-1">{section.title}</p>{specialText ? <p className="whitespace-pre-wrap leading-relaxed">{specialText}</p> : <p className="text-slate-400">特記事項なし</p>}</div>;
            })}</div></details>}
            <button
              type="button"
              disabled={saveDisabled || savingChildId !== null}
              onClick={() => onSaveChild(childId)}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-emerald-500 bg-emerald-50 px-4 text-sm font-black text-emerald-800 disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400"
            >
              {savingChildId === childId ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {savingChildId === childId ? 'この児童を保存中...' : `${child?.name || 'この児童'}・1名分のみ保存`}
            </button>
          </article>
        );
      })}
    </div>
  );
}
