import { ManualLinks } from './ManualLinks';
import {OperationalPeriodStatus,useOperationalPeriod,type OperationalLoader} from './useOperationalPeriod';
import {dayPeriod} from '../services/operationalPeriod';
import { homeManualContext } from '../utils/manualLinks';
import {isInputDraftKey} from '../utils/recordEntry';
import React, { useEffect, useMemo, useState } from 'react';
import { applyMenuPreferences, canUseVisitingReports, groupNavigationItems, MENU_CATEGORIES, matchesMenuSearch, navigationItems, type MenuCategory, type NavigationItem } from '../utils/navigation';
import { MenuSearch } from './MenuSearch';
import {
  ArrowLeft,
  AlertTriangle,
  Bell,
  Bot,
  BusFront,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardPenLine,
  ClipboardList,
  LoaderCircle,
  MessageSquareText,
  PlusCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from 'lucide-react';
import type {
  ChildProfile,
  Announcement,
  AnnouncementConfirmation,
  AttendanceCorrectionRequest,
  AttendanceRecord,
  CalendarEvent,
  DailyChildPlan,
  DailyTransportRequirement,
  HandoverConfirmation,
  HandoverItem,
  HandoverStatus,
  MorningMeetingConfirmation,
  MorningMeetingRecord,
  MorningMeetingTemplate,
  MonthlyScheduleDeleteResult,
  RecordDraftSummary,
  RecorderProfile,
  SchoolProfile,
  StaffScheduleItem,
  StaffShiftRequest,
  StaffShiftTemplate,
  SupportRecord,
  TransportRun,
  TransportAssignmentChangeInput,
  TransportAreaZone,
  TransportMapLocation,
  TransportPlanDay,
  TransportRouteSettings,
  TransportRunStatus,
  UserProfile,
  Vehicle,
} from '../types';
import type { ActiveTab } from './Header';
import { DailyOperationsPanel, type DraftTakeoverSelection } from './DailyOperationsPanel';
import { HandoverPanel } from './HandoverPanel';
import { MorningMeetingPanel } from './MorningMeetingPanel';
import { AnnouncementPanel } from './AnnouncementPanel';
import { TodayWorkPanel } from './TodayWorkPanel';
import { MonthlyTransportPlanner } from './MonthlyTransportPlanner';
import { getLocalDateString } from '../utils/weekdays';
import { isFacilitySetupManager } from '../utils/deviceSetup';
import { AttendanceHomePanel } from './AttendanceHomePanel';
import { CalendarPanel } from './CalendarPanel';
import { CalendarDocumentReview, type CalendarDocumentTarget } from './CalendarDocumentReview';
import { canManageChildDocuments } from '../utils/childDocuments';
import { TransportPanel } from './TransportPanel';

interface HomeScreenProps {
  activeWorkspace: HomeWorkspace;
  onWorkspaceChange: (workspace: HomeWorkspace) => void;
  announcementFocusToken?: number;
  recordStatusDate: string;
  onRecordStatusDateChange: (date: string) => void;
  records: SupportRecord[];
  announcements: Announcement[];
  announcementConfirmations: AnnouncementConfirmation[];
  childrenList: ChildProfile[];
  schools: SchoolProfile[];
  drafts: RecordDraftSummary[];
  recorderProfiles: RecorderProfile[];
  staffScheduleItems: StaffScheduleItem[];
  calendarEvents: CalendarEvent[];
  dailyChildPlans: DailyChildPlan[];
  attendanceRecords: AttendanceRecord[];
  onLoadOperationalPeriod?:OperationalLoader;
  staffShiftTemplates: StaffShiftTemplate[];
  staffShiftRequests: StaffShiftRequest[];
  attendanceCorrections: AttendanceCorrectionRequest[];
  vehicles: Vehicle[];
  transportRuns: TransportRun[];
  transportPlanDays: TransportPlanDay[];
  dailyTransportRequirements: DailyTransportRequirement[];
  transportRouteSettings: TransportRouteSettings;
  transportMapLocations: TransportMapLocation[];
  transportAreaZones: TransportAreaZone[];
  handoverItems: HandoverItem[];
  handoverConfirmations: HandoverConfirmation[];
  morningMeetingRecords: MorningMeetingRecord[];
  morningMeetingTemplates: MorningMeetingTemplate[];
  morningMeetingConfirmations: MorningMeetingConfirmation[];
  organizationId?: string;
  activeRecorder?: RecorderProfile;
  currentUser?: UserProfile | null;
  canReviewRecords: boolean;
  canManageCommunications: boolean;
  canManageShifts: boolean;
  canManageCalendar: boolean;
  canEditCalendar: boolean;
  canManageTransport: boolean;
  onOpenCalendarRelated?: (target: 'activity' | 'meeting' | 'visit', event: CalendarEvent) => void;
  onOpenDocumentReview?: (target: CalendarDocumentTarget) => void;
  onNavigate: (tab: ActiveTab) => void;
  onNewRecord: () => void;
  onManageRecordDrafts?:(date:string)=>void;
  onStartRecord: (childId: string, date: string) => void;
  onResumeDraft: (draftKey: string) => void;
  onViewDraft: (draftKey: string, ownerName?: string, childId?: string) => void;
  onTakeOverDrafts: (items: DraftTakeoverSelection[]) => Promise<boolean>;
  onDeleteDraft: (draftKey: string) => void;
  onOpenRecord: (record: SupportRecord) => void;
  onSaveAnnouncement: (announcement: Announcement) => Promise<void> | void;
  onArchiveAnnouncement: (announcementId: string) => Promise<void> | void;
  onSaveAnnouncementConfirmation: (confirmation: AnnouncementConfirmation) => Promise<void> | void;
  onSaveHandover: (item: HandoverItem) => Promise<void> | void;
  onHandoverStatusChange: (itemId: string, status: HandoverStatus) => Promise<void> | void;
  onSetHandoverConfirmation: (confirmation: HandoverConfirmation, confirmed: boolean) => Promise<void> | void;
  onSaveMorningMeeting: (record: MorningMeetingRecord) => Promise<void> | void;
  onMorningMeetingSynced?: (record:MorningMeetingRecord)=>void;
  onMorningDirtyChange?: (dirty:boolean)=>void;
  onSaveMorningMeetingTemplate: (template: MorningMeetingTemplate) => Promise<void> | void;
  onArchiveMorningMeetingTemplate: (templateId: string) => Promise<void> | void;
  onSetMorningMeetingConfirmation: (confirmation: MorningMeetingConfirmation, confirmed: boolean) => Promise<void> | void;
  onSaveStaffSchedule: (item: StaffScheduleItem) => Promise<void> | void;
  onDeleteStaffSchedule: (itemId: string) => Promise<void> | void;
  onSaveCalendarEvent: (event: CalendarEvent, previous?: CalendarEvent) => Promise<void> | void;
  onImportCalendarEvents: (events: CalendarEvent[]) => Promise<number>;
  onDeleteCalendarEvent: (eventId: string) => Promise<void> | void;
  onSaveDailyChildPlan: (plan: DailyChildPlan) => Promise<void> | void;
  onSyncAbsenceTransport: (date: string, childId: string) => Promise<number>;
  onDeleteDailyChildPlan: (childId: string, date: string) => Promise<void> | void;
  onDeleteDailyTransportRequirement: (childId: string, date: string) => Promise<void> | void;
  onDeleteMonthlyDailySchedules: (month: string, childId?: string) => Promise<MonthlyScheduleDeleteResult>;
  onSaveAttendance: (record: AttendanceRecord) => Promise<void> | void;
  onSaveAttendanceRecords: (records: AttendanceRecord[]) => Promise<void> | void;
  onSaveManualShift?: (record: AttendanceRecord, expected?: AttendanceRecord) => Promise<void> | void;
  onDeleteAttendance: (record: AttendanceRecord) => Promise<void> | void;
  onSaveStaffShiftRequest: (request: StaffShiftRequest) => Promise<void> | void;
  onSaveShiftRequestDefaults: (recorderProfileId: string, startTime: string, endTime: string) => Promise<void> | void;
  onReviewStaffShiftRequest: (request: StaffShiftRequest, approved: boolean, note?: string) => Promise<void> | void;
  onDeleteReviewedStaffShiftRequest: (request: StaffShiftRequest) => Promise<void> | void;
  onPunchAttendance: (recorder: RecorderProfile, pin: string, action: '出勤' | '退勤' | '休憩開始' | '休憩終了') => Promise<void> | void;
  onRequestAttendanceCorrection: (record: AttendanceRecord, pin: string, clockIn: string | undefined, clockOut: string | undefined, reason: string) => Promise<void> | void;
  onReviewAttendanceCorrection: (request: AttendanceCorrectionRequest, approved: boolean, note?: string) => Promise<void> | void;
  onSaveVehicle: (vehicle: Vehicle) => Promise<void> | void;
  onDeleteVehicle: (vehicleId: string) => Promise<void> | void;
  onSaveTransportPlanDay: (day: TransportPlanDay) => Promise<void> | void;
  onSaveDailyTransportRequirements: (requirements: DailyTransportRequirement[]) => Promise<void> | void;
  onReplaceMonthlyTransportRequirements: (month: string, requirements: DailyTransportRequirement[]) => Promise<DailyTransportRequirement[]>;
  onReplaceChildMonthlyTransportRequirements: (month: string, childId: string, requirements: DailyTransportRequirement[]) => Promise<DailyTransportRequirement[]>;
  onSaveTransportRun: (run: TransportRun) => Promise<void> | void;
  onChangeTransportAssignment: (change: TransportAssignmentChangeInput) => Promise<void> | void;
  onDeleteTransportRun: (runId: string) => Promise<void> | void;
  onSaveTransportRouteSettings: (settings: TransportRouteSettings) => Promise<void> | void;
  onSaveTransportMapLocation: (location: TransportMapLocation) => Promise<void> | void;
  onSaveTransportAreaZone: (zone: TransportAreaZone) => Promise<void> | void;
  onDeleteTransportAreaZone: (zoneId: string) => Promise<void> | void;
  onSaveSchool: (school: SchoolProfile) => Promise<void> | void;
  onUpdateTransportStatus: (run: TransportRun, recorder: RecorderProfile, pin: string, status: TransportRunStatus) => Promise<void> | void;
}

export type HomeWorkspace = 'menu' | 'dailyChanges' | 'todayWork' | 'attendance' | 'calendar' | 'monthlySchedule' | 'dispatch' | 'operations' | 'communication';
type CommunicationView = 'announcements' | 'morning' | 'handover';

function workspaceTitle(workspace: HomeWorkspace) {
  const titles: Record<HomeWorkspace, string> = {
    menu: 'ホーム', dailyChanges: '当日変更', todayWork: '本日の業務', attendance: '出勤予定', calendar: '業務カレンダー', monthlySchedule: '利用予定／送迎管理', dispatch: '配車編集', operations: '記録状況', communication: '共有・連絡',
  };
  return titles[workspace];
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  activeWorkspace: activePanel,
  onWorkspaceChange: setActivePanel,
  announcementFocusToken = 0,
  recordStatusDate,
  onRecordStatusDateChange,
  records,
  announcements,
  announcementConfirmations,
  childrenList,
  schools,
  drafts,
  recorderProfiles,
  staffScheduleItems,
  calendarEvents,
  dailyChildPlans,
  attendanceRecords,
  onLoadOperationalPeriod,
  staffShiftTemplates,
  staffShiftRequests,
  attendanceCorrections,
  vehicles,
  transportRuns,
  transportPlanDays,
  dailyTransportRequirements,
  transportRouteSettings,
  transportMapLocations,
  transportAreaZones,
  handoverItems,
  handoverConfirmations,
  morningMeetingRecords,
  morningMeetingTemplates,
  morningMeetingConfirmations,
  organizationId,
  activeRecorder,
  currentUser,
  canReviewRecords,
  canManageCommunications,
  canManageShifts,
  canManageCalendar,
  canEditCalendar = canManageCalendar,
  canManageTransport,
  onNavigate,
  onNewRecord,
  onManageRecordDrafts,
  onStartRecord,
  onResumeDraft,
  onViewDraft,
  onTakeOverDrafts,
  onDeleteDraft,
  onOpenRecord,
  onSaveAnnouncement,
  onArchiveAnnouncement,
  onSaveAnnouncementConfirmation,
  onSaveHandover,
  onHandoverStatusChange,
  onSetHandoverConfirmation,
  onSaveMorningMeeting,
  onMorningMeetingSynced,
  onMorningDirtyChange,
  onSaveMorningMeetingTemplate,
  onArchiveMorningMeetingTemplate,
  onSetMorningMeetingConfirmation,
  onSaveStaffSchedule,
  onDeleteStaffSchedule,
  onSaveCalendarEvent,
  onImportCalendarEvents,
  onDeleteCalendarEvent,
  onSaveDailyChildPlan,
  onSyncAbsenceTransport,
  onDeleteDailyChildPlan,
  onDeleteDailyTransportRequirement,
  onDeleteMonthlyDailySchedules,
  onSaveAttendance,
  onSaveAttendanceRecords,
  onSaveManualShift,
  onDeleteAttendance,
  onSaveStaffShiftRequest,
  onSaveShiftRequestDefaults,
  onReviewStaffShiftRequest,
  onDeleteReviewedStaffShiftRequest,
  onPunchAttendance,
  onRequestAttendanceCorrection,
  onReviewAttendanceCorrection,
  onSaveVehicle,
  onDeleteVehicle,
  onSaveTransportPlanDay,
  onSaveDailyTransportRequirements,
  onReplaceMonthlyTransportRequirements,
  onReplaceChildMonthlyTransportRequirements,
  onSaveTransportRun,
  onChangeTransportAssignment,
  onDeleteTransportRun,
  onSaveTransportRouteSettings,
  onSaveTransportMapLocation,
  onSaveTransportAreaZone,
  onDeleteTransportAreaZone,
  onSaveSchool,
  onUpdateTransportStatus,
  onOpenCalendarRelated, onOpenDocumentReview,
}) => {
  const [communicationView, setCommunicationViewState] = useState<CommunicationView>('announcements');
  const [morningPending,setMorningPending]=useState(false);
  const setCommunicationView=(view:CommunicationView)=>{if(morningPending&&view!=='morning'){window.alert('朝礼の入力が未保存です。保存・同時更新の確認を完了してから移動してください。');return;}setCommunicationViewState(view);};
  const [todayWorkLaunch, setTodayWorkLaunch] = useState<{
    date: string;
    view: 'placement' | 'transport';
    runId?: string;
  }>({ date: getLocalDateString(), view: 'placement' });
  const [calendarEventToOpen, setCalendarEventToOpen] = useState<string>();
  const [dispatchDate, setDispatchDate] = useState(getLocalDateString());
  const dispatchRead=useOperationalPeriod(onLoadOperationalPeriod,activePanel==='dispatch'?dayPeriod(dispatchDate):null,'both');
  const [monthlyScheduleDate, setMonthlyScheduleDate] = useState(getLocalDateString());
  const [monthlyScheduleReturn, setMonthlyScheduleReturn] = useState<HomeWorkspace>('menu');
  const [openAbsencePicker, setOpenAbsencePicker] = useState(false);
  const [changeTarget, setChangeTarget] = useState<{date: string; runId: string}>();
  const changeRead = useOperationalPeriod(onLoadOperationalPeriod, activePanel==='dailyChanges'?dayPeriod(changeTarget?.date||getLocalDateString()):null, 'transport');
  useEffect(() => {
    if (activePanel !== 'monthlySchedule') setOpenAbsencePicker(false);
    if (activePanel !== 'dailyChanges' && activePanel !== 'monthlySchedule') setChangeTarget(undefined);
  }, [activePanel]);
  const [menuSearch, setMenuSearch] = useState('');
  const [menuCategory, setMenuCategory] = useState<MenuCategory>('すべて');
  const [groupedMenu, setGroupedMenu] = useState(true);

  useEffect(() => {
    if (announcementFocusToken > 0) setCommunicationView('announcements');
  }, [announcementFocusToken]);

  const today = getLocalDateString();
  const nextSchoolScheduleMonth = useMemo(() => {
    const base = new Date(`${today}T12:00:00`);
    base.setMonth(base.getMonth() + 1, 1);
    return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}`;
  }, [today]);
  const schoolScheduleAlertActive = useMemo(() => {
    const current = new Date(`${today}T12:00:00`);
    const lastDay = new Date(current.getFullYear(), current.getMonth() + 1, 0);
    const alertStart = new Date(lastDay);
    alertStart.setDate(lastDay.getDate() - 6);
    return current >= alertStart;
  }, [today]);
  const missingSchoolScheduleConfirmations = useMemo(() => {
    if (!schoolScheduleAlertActive) return [];
    const usedSchoolIds = new Set(childrenList.filter((child) => !child.serviceSuspended && child.schoolId).map((child) => child.schoolId));
    return schools.filter((school) => school.active && usedSchoolIds.has(school.id)
      && !(school.dismissalScheduleConfirmations || []).some((confirmation) => confirmation.targetMonth === nextSchoolScheduleMonth));
  }, [childrenList, nextSchoolScheduleMonth, schoolScheduleAlertActive, schools]);
  const todayRecords = records.filter((record) => record.date === today);
  const unapproved = records.filter((record) => record.approvalStatus === '未確認');
  const openHandovers = handoverItems.filter((item) => item.status !== '完了').length;
  const hasMorningMeetingRecord = morningMeetingRecords.some(
    (record) => record.date === today && Boolean(record.content.trim())
  );
  const morningDailySummary = useMemo(() => {
    const work = attendanceRecords.filter((record) => record.date === today);
    const runs = transportRuns.filter((run) => run.date === today);
    const servicePlans = dailyChildPlans.filter((plan) => plan.date === today);
    const absentStaff = work.filter((record) => ['欠勤', '有給', '公休', '特別休暇'].includes(record.status)).map((record) => record.recorderName);
    const absentChildren = servicePlans.filter((plan) => plan.attendancePlan === '欠席').map((plan) => childrenList.find((child) => child.id === plan.childId)?.name).filter(Boolean);
    const additionalChildren = servicePlans.filter((plan) => plan.attendancePlan === '追加利用');
    return [
      `出勤予定 ${work.filter((record) => !['欠勤', '有給', '公休', '特別休暇'].includes(record.status)).length}名${absentStaff.length ? `／欠勤・休暇 ${absentStaff.join('、')}` : ''}`,
      `送迎 ${runs.length}便（${runs.map((run) => run.name).join('、') || 'なし'}）`,
      `追加利用 ${additionalChildren.length}名／欠席 ${absentChildren.length}名${absentChildren.length ? `（${absentChildren.join('、')}）` : ''}`,
    ];
  }, [attendanceRecords, childrenList, dailyChildPlans, today, transportRuns]);
  const correctionAnnouncements = useMemo<Announcement[]>(() => records
    .filter((record) => record.approvalStatus === '要修正')
    .map((record) => {
      const unresolved = (record.reviewIssues || []).filter((issue) => !issue.resolved);
      const correctionDetails = unresolved.length > 0
        ? unresolved.map((issue) => `・${issue.label}：${issue.comment}`).join('\n')
        : record.jihatsukanComment?.trim() || '修正箇所の指定を児発管または管理者へ確認してください。';
      const publishedAt = record.reviewedAt || record.updatedAt;
      return {
        id: `record-correction:${record.id}:${publishedAt}`,
        title: `【要修正】${record.childName}さん・${record.date}`,
        content: correctionDetails,
        priority: 'important',
        sourceType: 'record_correction',
        relatedRecordId: record.id,
        publishedAt,
        createdByName: record.reviewedBy || '児発管・管理者',
        createdAt: publishedAt,
        updatedAt: publishedAt,
      };
    }), [records]);
  const visibleAnnouncements = useMemo(
    () => [...correctionAnnouncements, ...announcements]
      .sort((left, right) => right.publishedAt.localeCompare(left.publishedAt)),
    [announcements, correctionAnnouncements]
  );
  const todayWorkCount = staffScheduleItems.filter((item) => item.date === today).length
    + transportRuns.filter((run) => run.date === today).length
    + calendarEvents.filter((event) => homeEventOccursOn(event, today)).length;
  const carriedOverDrafts = useMemo(
    () => drafts
      .filter((draft) => Boolean(draft.date && draft.date < today))
      .sort((left, right) => (right.date || '').localeCompare(left.date || '') || right.updatedAt.localeCompare(left.updatedAt)),
    [drafts, today]
  );
  const carriedOverChildCount = useMemo(
    () => new Set(carriedOverDrafts.flatMap((draft) => draft.selectedChildIds)).size,
    [carriedOverDrafts]
  );
  const carriedOverTargetDate = carriedOverDrafts[0]?.date;
  const attentionCount = drafts.length + unapproved.length + openHandovers;
  const resumableDraft = useMemo(() => drafts
    .filter((draft) => {
      if (draft.selectedChildIds.length === 0) return false;
      if(draft.date!==today||!isInputDraftKey(draft.draftKey))return false;
      if (currentUser?.id && draft.userId !== currentUser.id) return false;
      if (activeRecorder) return draft.recorderId === activeRecorder.id;
      if (currentUser) return !draft.recorderId;
      return true;
    })
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0], [activeRecorder, currentUser, drafts,today]);

  const homeItems = applyMenuPreferences(navigationItems.filter((item) => Boolean(item.category) && (item.id !== 'visitingReports' || canUseVisitingReports(currentUser))), activeRecorder?.menuPreferences);
  const filteredHomeItems = homeItems.filter((item) => (menuCategory === 'すべて' || item.category === menuCategory)
    && matchesMenuSearch(`${item.label} ${item.description} ${item.keywords}`, menuSearch));
  const homeItemMeta: Partial<Record<NavigationItem['id'], string>> = {
    dailyChanges: '影響を確認してすぐ反映',
    todayWork: todayWorkCount > 0 ? `${todayWorkCount}件の予定` : '予定を確認',
    attendance: activeRecorder ? `${activeRecorder.displayName}さんの勤務` : '勤務を確認',
    calendar: '会議・外出などを確認',
    monthlySchedule: '日ごとの予定を確認・編集',
    children: `${childrenList.filter((child) => !child.serviceSuspended).length}名を確認`,
    operations: `本日 ${todayRecords.length}件／入力中 ${drafts.length}件${carriedOverDrafts.length > 0 ? `／持越し ${carriedOverDrafts.length}件` : ''}`,
    records: unapproved.length > 0 ? `未確認 ${unapproved.length}件` : '記録を確認',
    communication: `${visibleAnnouncements.length + openHandovers}件を確認`,
    form: '新しい記録を作成',
  };
  const openHomeItem = (item: NavigationItem) => {
    if (item.id === 'form') { onNewRecord(); return; }
    if (item.tab) { onNavigate(item.tab); return; }
    if (item.id === 'todayWork') setTodayWorkLaunch({ date: today, view: 'placement' });
    if (item.id === 'monthlySchedule') { setMonthlyScheduleDate(today); setMonthlyScheduleReturn('menu'); setOpenAbsencePicker(false); }
    if (item.id === 'dailyChanges') setChangeTarget(undefined);
    if (item.workspace) setActivePanel(item.workspace);
  };

  return (
    <div className="mx-auto max-w-[1800px] space-y-4">
      {activePanel !== 'attendance' && <ManualLinks context={homeManualContext(activePanel, communicationView)} />}
      {activePanel === 'menu' ? (
        <>
          <section className="rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-teal-950 p-4 text-white shadow-lg sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-bold tracking-wide text-teal-300">{new Date(`${today}T12:00:00`).toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}</p>
                <h2 className="mt-1 text-xl font-black sm:text-2xl">今日の業務を、ここから。</h2>
                <p className="mt-1 text-xs text-slate-300">記録の入力・再開、当日の送迎へすぐに移動できます。</p>
              </div>
              <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex">
                <button type="button" onClick={onNewRecord} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-teal-400 px-2 text-xs font-black text-slate-950 shadow-md hover:bg-teal-300 sm:gap-2 sm:px-4 sm:text-sm">
                  {resumableDraft ? <RotateCcw className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" /> : <PlusCircle className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />}
                  {resumableDraft ? '記録を再開' : '記録を始める'}
                </button>
                <button type="button" aria-label="当日送迎を確認" onClick={() => { setTodayWorkLaunch({ date: today, view: 'transport' }); setActivePanel('todayWork'); }} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-2 text-xs font-bold text-white hover:bg-white/15 sm:gap-2 sm:px-4 sm:text-sm">
                  <BusFront className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />当日の送迎
                </button>
              </div>
            </div>
          </section>

          {carriedOverDrafts.length > 0 && carriedOverTargetDate && (
            <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 shadow-sm" aria-label="前日以前の未保存記録">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-200 text-amber-900">
                    <AlertTriangle className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-amber-950">前日以前の未保存記録があります</h3>
                    <p className="mt-1 text-xs leading-relaxed text-amber-900">
                      {carriedOverDrafts.length}件（{carriedOverChildCount}名分）を入力中のまま保持しています。内容を確認し、保存または不要な下書きの削除を行ってください。
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onRecordStatusDateChange(carriedOverTargetDate);
                    setActivePanel('operations');
                  }}
                  className="flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-900 px-4 text-sm font-black text-white hover:bg-amber-800"
                >
                  {carriedOverTargetDate.replaceAll('-', '/')}を確認
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </section>
          )}

          {attentionCount > 0 && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-3" aria-label="確認が必要な項目">
              <div className="flex items-center gap-2 px-1 text-xs font-black text-amber-950"><Bell className="h-4 w-4" />確認が必要です</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {drafts.length > 0 && <AttentionButton label={`入力中 ${drafts.length}件`} onClick={() => setActivePanel('operations')} />}
                {unapproved.length > 0 && <AttentionButton label={`未確認記録 ${unapproved.length}件`} onClick={() => onNavigate('records')} />}
                {openHandovers > 0 && <AttentionButton label={`未完了の申し送り ${openHandovers}件`} onClick={() => { setCommunicationView('handover'); setActivePanel('communication'); }} />}
              </div>
            </section>
          )}

          {missingSchoolScheduleConfirmations.length > 0 && (
            <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 shadow-sm" aria-label="下校時刻表の確認アラート">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-200 text-amber-900"><AlertTriangle className="h-5 w-5" /></span>
                  <div><h3 className="text-sm font-black text-amber-950">{nextSchoolScheduleMonth.replace('-', '年')}月の下校時刻表が未確認です</h3><p className="mt-1 text-xs leading-relaxed text-amber-900">未確認：{missingSchoolScheduleConfirmations.map((school) => school.name).join('、')}。学校から配布された下校時刻・行事を確認後、利用予定／送迎管理で確認済みにしてください。</p></div>
                </div>
                <button type="button" onClick={() => { setMonthlyScheduleDate(`${nextSchoolScheduleMonth}-01`); setMonthlyScheduleReturn('menu'); setActivePanel('monthlySchedule'); }} className="min-h-11 shrink-0 rounded-xl bg-amber-900 px-4 text-sm font-black text-white">確認画面を開く</button>
              </div>
            </section>
          )}

          <section aria-labelledby="home-menu-title" className="space-y-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h3 id="home-menu-title" className="text-base font-black text-slate-950">業務メニュー</h3>
                  <p className="mt-1 text-xs text-slate-600">目的で絞り込み、使いたい機能を選んでください。</p>
                </div>
                <div className="w-full md:max-w-sm"><MenuSearch value={menuSearch} onChange={setMenuSearch} label="ホームの機能を検索" placeholder="例：欠席、下校、シフト、PDF" /></div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="業務の分類">
                {MENU_CATEGORIES.map((category) => <button type="button" key={category} aria-pressed={menuCategory === category}
                  onClick={() => setMenuCategory(category)}
                  className={`min-h-11 rounded-xl px-3 text-xs font-bold transition-colors sm:px-4 ${menuCategory === category ? 'bg-slate-900 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{category}</button>)}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600">
              <p role="status">{menuCategory} <span className="font-bold text-slate-900">{filteredHomeItems.length}</span>件</p>
              <div className="flex gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="メニューの表示方法">
                {([true, false] as const).map((grouped) => <button key={String(grouped)} type="button" aria-pressed={groupedMenu === grouped} onClick={() => setGroupedMenu(grouped)} className={`min-h-10 rounded-lg px-3 font-bold ${groupedMenu === grouped ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>{grouped ? '用途別' : '自分の並び順'}</button>)}
              </div>
              {activeRecorder && <p>表示・並び順は「画面メニュー → 自分のメニューを編集」で変更</p>}
            </div>
            <div className="space-y-4" aria-label="業務メニューの一覧">
              {(groupedMenu ? groupNavigationItems(filteredHomeItems) : [{ label: '', items: filteredHomeItems }]).map((group) => <section key={group.label} aria-label={group.label || '自分の並び順'}>
                {group.label && <h4 className="mb-2 flex items-center gap-2 px-1 text-sm font-black text-slate-800"><span className="h-4 w-1 rounded-full bg-teal-500" />{group.label}<span className="text-xs font-normal text-slate-500">{group.items.length}件</span></h4>}
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {group.items.map((item) => <div key={item.id}><WorkspaceCard icon={item.icon} title={item.label} description={item.description} meta={homeItemMeta[item.id] || ''} tone={item.tone} onClick={() => openHomeItem(item)} /></div>)}
                </div>
              </section>)}
            </div>
            {filteredHomeItems.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
              <p className="font-bold text-slate-800">該当する機能がありません</p>
              <p className="mt-2 text-sm text-slate-600">別の言葉で探すか、分類を「すべて」に戻してください。非表示にした機能はメニュー編集から戻せます。</p>
              <button type="button" onClick={() => { setMenuSearch(''); setMenuCategory('すべて'); }} className="mt-4 min-h-11 rounded-xl border border-teal-300 bg-teal-50 px-4 text-sm font-bold text-teal-800">絞り込みを解除</button>
            </div>}
          </section>
        </>
      ) : (
        <>
          <WorkspaceBackBar
            title={workspaceTitle(activePanel)}
            onBack={() => setActivePanel(activePanel === 'monthlySchedule' ? monthlyScheduleReturn : 'menu')}
          />
          <div key={activePanel} className="ui-panel-enter" role="region" aria-label={workspaceTitle(activePanel)}>
        {activePanel === 'dailyChanges' && !changeRead.ready && <OperationalPeriodStatus {...changeRead}/>}
        {activePanel === 'dailyChanges' && changeRead.ready && (
          <div key={`${changeTarget?.date || today}:${changeTarget?.runId || ''}`}><DailyChangePanel
            date={changeTarget?.date || today}
            initialRunId={changeTarget?.runId}
            transportRuns={transportRuns}
            recorderProfiles={recorderProfiles}
            activeRecorder={activeRecorder}
            onOpenAbsence={canManageTransport ? () => {
              setMonthlyScheduleDate(changeTarget?.date || today);
              setMonthlyScheduleReturn('dailyChanges');
              setOpenAbsencePicker(true);
              setActivePanel('monthlySchedule');
            } : undefined}
            onChangeTransportAssignment={onChangeTransportAssignment}
          /></div>
        )}
        {activePanel === 'todayWork' && (
          <TodayWorkPanel
            onLoadOperationalPeriod={onLoadOperationalPeriod}
            initialDate={todayWorkLaunch.date}
            initialView={todayWorkLaunch.view}
            initialRunId={todayWorkLaunch.runId}
            staffScheduleItems={staffScheduleItems}
            calendarEvents={calendarEvents}
            onOpenCalendarEvent={(date, event) => {
              setTodayWorkLaunch(current => ({ ...current, date }));
              setCalendarEventToOpen(event.id);
              setActivePanel('calendar');
            }}
            dailyChildPlans={dailyChildPlans}
            attendanceRecords={attendanceRecords}
            vehicles={vehicles}
            transportRuns={transportRuns}
            transportRouteSettings={transportRouteSettings}
            transportMapLocations={transportMapLocations}
            transportAreaZones={transportAreaZones}
            recorderProfiles={recorderProfiles}
            childrenList={childrenList}
            canManage={canManageShifts}
            onSaveStaffSchedule={onSaveStaffSchedule}
            onDeleteStaffSchedule={onDeleteStaffSchedule}
            onOpenAssignment={(date, runId) => {
              setChangeTarget({ date, runId });
              setActivePanel('dailyChanges');
            }}
          />
        )}

        {activePanel === 'attendance' && <AttendanceHomePanel onLoadOperationalPeriod={onLoadOperationalPeriod} records={attendanceRecords} shiftTemplates={staffShiftTemplates} shiftRequests={staffShiftRequests} corrections={attendanceCorrections} recorderProfiles={recorderProfiles} activeRecorder={activeRecorder} canManageShifts={canManageShifts} canApproveCorrections={!organizationId || currentUser?.role === 'admin'} qrKioskEnabled={Boolean(organizationId)} canRegisterQrDevice={isFacilitySetupManager(currentUser?.role || "")} calendarEvents={calendarEvents} childrenList={childrenList} dailyChildPlans={dailyChildPlans} dailyTransportRequirements={dailyTransportRequirements} transportRuns={transportRuns} onSaveRecord={onSaveAttendance} onSaveRecords={onSaveAttendanceRecords} onSaveManualShift={onSaveManualShift} onDeleteRecord={onDeleteAttendance} onSaveShiftRequest={onSaveStaffShiftRequest} onSaveShiftRequestDefaults={onSaveShiftRequestDefaults} onReviewShiftRequest={onReviewStaffShiftRequest} onDeleteShiftRequest={onDeleteReviewedStaffShiftRequest} onPunch={onPunchAttendance} onRequestCorrection={onRequestAttendanceCorrection} onReviewCorrection={onReviewAttendanceCorrection} />}

        {activePanel === 'calendar' && <CalendarPanel organizationId={organizationId} selfRecorderId={activeRecorder?.id} events={calendarEvents} recorderProfiles={recorderProfiles} childrenList={childrenList} selectedDate={todayWorkLaunch.date} onDateChange={(date) => setTodayWorkLaunch((current) => ({ ...current, date }))} canEdit={canEditCalendar} canManage={canManageCalendar} onSave={onSaveCalendarEvent} onImport={onImportCalendarEvents} onDelete={onDeleteCalendarEvent}
          transportRuns={transportRuns} onLoadOperationalPeriod={onLoadOperationalPeriod} initialEventId={calendarEventToOpen} onConsumeInitialEvent={() => setCalendarEventToOpen(undefined)}
          onOpenRun={(date, runId) => { setTodayWorkLaunch({date, view:'transport', runId}); setActivePanel('todayWork'); }}
          onOpenRelated={onOpenCalendarRelated}
          documentReview={canManageChildDocuments(currentUser) && currentUser && onOpenDocumentReview
            ? <div key={currentUser.organizationId+':'+currentUser.id}><CalendarDocumentReview user={currentUser} childrenList={childrenList} month={todayWorkLaunch.date.slice(0,7)} onOpen={onOpenDocumentReview}/></div> : undefined}
        />}

        {activePanel === 'monthlySchedule' && (
          <MonthlyTransportPlanner
            onLoadOperationalPeriod={onLoadOperationalPeriod}
            organizationId={organizationId}
            currentUserId={currentUser?.id}
            initialDate={monthlyScheduleDate}
            initialAbsencePickerOpen={openAbsencePicker}
            childrenList={childrenList}
            schools={schools}
            dailyChildPlans={dailyChildPlans}
            requirements={dailyTransportRequirements}
            planDays={transportPlanDays}
            transportRuns={transportRuns}
            routeSettings={transportRouteSettings}
            canManage={canManageTransport}
            onSavePlanDay={onSaveTransportPlanDay}
            onSaveDailyChildPlan={onSaveDailyChildPlan}
            onSyncAbsenceTransport={onSyncAbsenceTransport}
            onDeleteDailyChildPlan={onDeleteDailyChildPlan}
            onDeleteRequirement={onDeleteDailyTransportRequirement}
            onDeleteMonthSchedules={onDeleteMonthlyDailySchedules}
            onSaveRequirements={onSaveDailyTransportRequirements}
            onReplaceMonthRequirements={onReplaceMonthlyTransportRequirements}
            onReplaceChildMonthRequirements={onReplaceChildMonthlyTransportRequirements}
            activeRecorder={activeRecorder}
            onSaveSchool={onSaveSchool}
            onOpenDispatch={(date) => {
              setDispatchDate(date);
              setActivePanel('dispatch');
            }}
          />
        )}

        {activePanel === 'dispatch' && !dispatchRead.ready && <OperationalPeriodStatus {...dispatchRead}/>}
        {activePanel === 'dispatch' && dispatchRead.ready && <TransportPanel runs={transportRuns} vehicles={vehicles} routeSettings={transportRouteSettings} mapLocations={transportMapLocations} areaZones={transportAreaZones} recorderProfiles={recorderProfiles} childrenList={childrenList} schools={schools} dailyChildPlans={dailyChildPlans} transportPlanDays={transportPlanDays} dailyTransportRequirements={dailyTransportRequirements} staffScheduleItems={staffScheduleItems} attendanceRecords={attendanceRecords} calendarEvents={calendarEvents} selectedDate={dispatchDate} canManage={canManageTransport} activeRecorder={activeRecorder} warningsByRunId={new Map()} onSaveRun={onSaveTransportRun} onSaveRequirements={onSaveDailyTransportRequirements} onChangeAssignment={onChangeTransportAssignment} onDeleteRun={onDeleteTransportRun} onSaveVehicle={onSaveVehicle} onDeleteVehicle={onDeleteVehicle} onSaveRouteSettings={onSaveTransportRouteSettings} onSaveMapLocation={onSaveTransportMapLocation} onSaveAreaZone={onSaveTransportAreaZone} onDeleteAreaZone={onDeleteTransportAreaZone} onUpdateStatus={onUpdateTransportStatus} />}

        {activePanel === 'operations' && (
          <DailyOperationsPanel
            childrenList={childrenList}
            records={records}
            drafts={drafts}
            dailyChildPlans={dailyChildPlans}
            dailyTransportRequirements={dailyTransportRequirements}
            targetDate={recordStatusDate}
            onTargetDateChange={onRecordStatusDateChange}
            currentUserId={currentUser?.id}
            currentRecorderId={activeRecorder?.id}
            canManageDrafts={canReviewRecords}
            onStartRecord={onStartRecord}
            onManageOwnDrafts={onManageRecordDrafts}
            onResumeDraft={onResumeDraft}
            onViewDraft={onViewDraft}
            onTakeOverDrafts={onTakeOverDrafts}
            onDeleteDraft={onDeleteDraft}
            onOpenRecord={onOpenRecord}
          />
        )}

        {activePanel === 'communication' && (
          <div className="space-y-3">
            <nav className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm" aria-label="共有・連絡メニュー">
              <CommunicationTab active={communicationView === 'announcements'} icon={Bell} label="お知らせ" badge={visibleAnnouncements.length} onClick={() => setCommunicationView('announcements')} />
              <CommunicationTab active={communicationView === 'morning'} icon={ClipboardPenLine} label="朝礼" badge={hasMorningMeetingRecord ? 1 : 0} onClick={() => setCommunicationView('morning')} />
              <CommunicationTab active={communicationView === 'handover'} icon={MessageSquareText} label="申し送り" badge={openHandovers} onClick={() => setCommunicationView('handover')} />
            </nav>
            <div role="tabpanel">
              {communicationView === 'announcements' && (
                <AnnouncementPanel
                  announcements={visibleAnnouncements}
                  confirmations={announcementConfirmations}
                  recorderProfiles={recorderProfiles}
                  organizationId={organizationId}
                  activeRecorder={activeRecorder}
                  currentUser={currentUser}
                  canCreate={!organizationId || Boolean(currentUser)}
                  canArchive={canManageCommunications}
                  onOpenRecord={(recordId) => {
                    const record = records.find((candidate) => candidate.id === recordId);
                    if (record) onOpenRecord(record);
                  }}
                  onSave={onSaveAnnouncement}
                  onArchive={onArchiveAnnouncement}
                  onSaveConfirmation={onSaveAnnouncementConfirmation}
                />
              )}
              {communicationView === 'morning' && (
                <MorningMeetingPanel
                  records={morningMeetingRecords}
                  supportRecords={records}
                  childrenList={childrenList}
                  templates={morningMeetingTemplates}
                  confirmations={morningMeetingConfirmations}
                  recorderProfiles={recorderProfiles}
                  organizationId={organizationId}
                  activeRecorder={activeRecorder}
                  currentUser={currentUser}
                  canManageTemplates={canManageCommunications}
                  dailySummary={morningDailySummary}
                  calendarEvents={calendarEvents}
                  onSave={onSaveMorningMeeting}
                  onSynced={onMorningMeetingSynced}
                  onDirtyChange={dirty=>{setMorningPending(dirty);onMorningDirtyChange?.(dirty);}}
                  onSaveTemplate={onSaveMorningMeetingTemplate}
                  onArchiveTemplate={onArchiveMorningMeetingTemplate}
                  onSetConfirmation={onSetMorningMeetingConfirmation}
                />
              )}
              {communicationView === 'handover' && (
                <HandoverPanel
                  organizationId={organizationId}
                  items={handoverItems}
                  confirmations={handoverConfirmations}
                  childrenList={childrenList}
                  recorderProfiles={recorderProfiles}
                  transportRuns={transportRuns}
                  activeRecorder={activeRecorder}
                  currentUser={currentUser}
                  onSave={onSaveHandover}
                  onStatusChange={onHandoverStatusChange}
                  onSetConfirmation={onSetHandoverConfirmation}
                />
              )}
            </div>
          </div>
        )}

          </div>
        </>
      )}
    </div>
  );
};

function DailyChangePanel({
  date, initialRunId, transportRuns, recorderProfiles, activeRecorder, onOpenAbsence, onChangeTransportAssignment,
}: {
  date: string;
  initialRunId?: string;
  transportRuns: TransportRun[];
  recorderProfiles: RecorderProfile[];
  activeRecorder?: RecorderProfile;
  onOpenAbsence?: () => void;
  onChangeTransportAssignment: (change: TransportAssignmentChangeInput) => Promise<void> | void;
}) {
  const [runId, setRunId] = useState(initialRunId || '');
  const [actorId, setActorId] = useState(activeRecorder?.id || '');
  const [driverId, setDriverId] = useState('');
  const [pin, setPin] = useState('');
  const [reason, setReason] = useState('体調不良・支援対応');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const activeRecorders = recorderProfiles.filter((recorder) => recorder.active);
  const dayRuns = transportRuns.filter((run) => run.date === date).sort((left, right) => left.startTime.localeCompare(right.startTime));
  const selectedRun = dayRuns.find((run) => run.id === runId);

  const changeAssignment = async () => {
    if (!selectedRun) return setError('変更する送迎便を選択してください。');
    if (!actorId || !pin.trim()) return setError('操作する指導員と個人PINを入力してください。');
    if (!driverId) return setError('変更後の運転担当を選択してください。');
    const driver = activeRecorders.find((recorder) => recorder.id === driverId);
    if (!driver) return setError('変更後の運転担当を確認できません。');
    if (!window.confirm(`${selectedRun.name}の運転担当を「${driver.displayName}」へ変更しますか？`)) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await onChangeTransportAssignment({
        runId: selectedRun.id,
        actorRecorderProfileId: actorId,
        actorPin: pin,
        driverRecorderProfileId: driver.id,
        assistantRecorderProfileIds: selectedRun.assistantRecorderProfileIds,
        reason: reason.trim() || '当日変更',
      });
      setPin('');
      setMessage(`${selectedRun.name}の運転担当を${driver.displayName}へ変更しました。他端末にも共有されます。`);
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : '送迎担当を変更できませんでした。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div>
        <p className="text-[10px] font-black uppercase tracking-[0.14em] text-amber-700">{date.replaceAll('-', '/')}・例外対応</p>
        <h2 className="mt-1 text-lg font-black text-slate-950">何を変更しますか？</h2>
        <p className="mt-1 text-xs text-slate-500">通常設定を書き換えず、今日だけの変更として記録します。</p>
      </div>
      {onOpenAbsence && <button type="button" onClick={onOpenAbsence} className="mt-4 min-h-11 rounded-lg border border-rose-200 px-4 text-sm font-black text-rose-800">今日の欠席設定を開く</button>}
      <h3 className="mt-4 font-bold text-slate-900">送迎担当の交代</h3>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <label className="block text-xs font-black text-slate-700 lg:col-span-2">変更する送迎便
            <select value={runId} onChange={(event) => { const nextRun = dayRuns.find((run) => run.id === event.target.value); setRunId(event.target.value); setDriverId(nextRun?.driverRecorderProfileId || ''); }} className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">
              <option value="">送迎便を選択してください</option>
              {dayRuns.map((run) => <option key={run.id} value={run.id}>{run.startTime} {run.name}・現在 {run.driverName || '担当未設定'}・{run.status}</option>)}
            </select>
          </label>
          <label className="block text-xs font-black text-slate-700">変更後の運転担当
            <select value={driverId} onChange={(event) => setDriverId(event.target.value)} className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"><option value="">選択してください</option>{activeRecorders.map((recorder) => <option key={recorder.id} value={recorder.id}>{recorder.displayName}</option>)}</select>
          </label>
          <label className="block text-xs font-black text-slate-700">変更理由
            <input value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base" />
          </label>
          <label className="block text-xs font-black text-slate-700">操作する指導員
            <select value={actorId} onChange={(event) => setActorId(event.target.value)} className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"><option value="">選択してください</option>{activeRecorders.map((recorder) => <option key={recorder.id} value={recorder.id}>{recorder.displayName}</option>)}</select>
          </label>
          <label className="block text-xs font-black text-slate-700">個人PIN
            <input type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(event) => setPin(event.target.value)} className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base" />
          </label>
          <button type="button" disabled={busy || !selectedRun || !driverId || !actorId || !pin} onClick={() => void changeAssignment()} className="min-h-12 rounded-xl bg-sky-800 px-4 text-sm font-black text-white disabled:bg-slate-300 lg:col-span-2">確認して担当を変更</button>
        </div>
      {message && <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold leading-relaxed text-emerald-900" role="status">{message}</p>}
      {error && <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold leading-relaxed text-rose-900" role="alert">{error}</p>}
    </section>
  );
}

function WorkspaceBackBar({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="flex min-h-14 items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
      <button type="button" onClick={onBack} className="flex min-h-10 items-center gap-2 rounded-xl px-3 text-xs font-black text-teal-800 hover:bg-teal-50">
        <ArrowLeft className="h-4 w-4" />機能を選び直す
      </button>
      <span className="h-6 w-px bg-slate-200" />
      <strong className="min-w-0 truncate text-sm text-slate-900">{title}</strong>
    </div>
  );
}

function WorkspaceCard({
  icon: Icon,
  title,
  description,
  meta,
  tone,
  onClick,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  meta: string;
  tone: 'teal' | 'sky' | 'amber' | 'indigo' | 'violet';
  onClick: () => void;
}) {
  const tones = {
    teal: 'bg-teal-50 text-teal-700 group-hover:bg-teal-100',
    sky: 'bg-sky-50 text-sky-700 group-hover:bg-sky-100',
    amber: 'bg-amber-50 text-amber-700 group-hover:bg-amber-100',
    indigo: 'bg-indigo-50 text-indigo-700 group-hover:bg-indigo-100',
    violet: 'bg-violet-50 text-violet-700 group-hover:bg-violet-100',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex h-full min-h-24 w-full items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-sm transition-colors hover:border-teal-400 hover:bg-teal-50/30 hover:shadow-md"
    >
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-colors ${tones[tone]}`}><Icon aria-hidden="true" className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1">
        <strong className="block text-base leading-snug text-slate-950">{title}</strong>
        <span className="mt-1 block text-xs leading-relaxed text-slate-600">{description}</span>
        {meta && <span className="mt-2 block text-xs font-bold text-teal-800">{meta}</span>}
      </span>
      <ChevronRight aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
    </button>
  );
}

function AttentionButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="flex min-h-9 items-center gap-1 rounded-xl border border-amber-300 bg-white px-3 text-xs font-black text-amber-900 hover:bg-amber-100">{label}<ChevronRight className="h-3.5 w-3.5" /></button>;
}

function CommunicationTab({ active, icon: Icon, label, badge, onClick }: { active: boolean; icon: React.ElementType; label: string; badge: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`relative flex min-h-12 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-black ${active ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}>
      <Icon className={`h-4 w-4 ${active ? 'text-teal-300' : 'text-teal-600'}`} />{label}
      {badge > 0 && <span className={`rounded-full px-1.5 py-0.5 text-[9px] ${active ? 'bg-white/15 text-white' : 'bg-amber-100 text-amber-800'}`}>{badge}</span>}
    </button>
  );
}

function homeEventOccursOn(event: CalendarEvent, date: string) {
  if (event.recurrence === 'なし') return event.endDate
    ? event.date <= date && event.endDate >= date
    : event.date === date;
  if (date < event.date || (event.endDate && date > event.endDate)) return false;
  if (event.recurrence === '毎日') return true;
  const start = new Date(`${event.date}T00:00:00`);
  const target = new Date(`${date}T00:00:00`);
  return event.recurrence === '毎週'
    ? start.getDay() === target.getDay()
    : start.getDate() === target.getDate();
}
