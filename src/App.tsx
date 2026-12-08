import React, { useCallback, useEffect, useRef, useState } from 'react';
import {useRecordEntry} from './hooks/useRecordEntry';
import {RecordEntryDialog} from './components/RecordEntryDialog';
import {localInputDrafts,mergeLocalInputDrafts,type RecordEntryLaunch,type RecordEntrySignal} from './utils/recordEntry';
import { isShiftLocked, sameShiftVersion } from './utils/manualShift';
import {mergeOwnRecordDrafts} from './services/dataService';
import {switchUserSafely,type PrepareUserSwitch} from './utils/userSwitch';
import {activityDraftStorageKey,hasPendingActivityDraft,installActivityDraftCloseWarning} from './utils/activityDraftWarning';
import { AlertTriangle, BellRing, ChevronRight, HardDrive, House, LoaderCircle, RefreshCw, ShieldCheck, WifiOff, X } from 'lucide-react';
import {
  Announcement,
  AnnouncementConfirmation,
  AttendanceCorrectionRequest,
  AttendanceRecord,
  CalendarEvent,
  ChildProfile,
  DailyChildPlan,
  DailyTransportRequirement,
  DEFAULT_TRANSPORT_ROUTE_SETTINGS,
  HandoverConfirmation,
  HandoverItem,
  HandoverStatus,
  MorningMeetingConfirmation,
  MorningMeetingRecord,
  MorningMeetingTemplate,
  MonthlyScheduleDeleteResult,
  OrganizationRolePermission,
  RecordDraftSummary,
  RecorderMenuPreferences,
  RecorderProfile,
  ReviewIssue,
  SchoolProfile,
  StaffScheduleItem,
  StaffShiftRequest,
  StaffShiftTemplate,
  SupportPlan,
  SupportRecord,
  Template,
  TransportRun,
  TransportAssignmentChangeInput,
  TransportAreaZone,
  TransportMapLocation,
  TransportPlanDay,
  TransportRouteSettings,
  TransportRunStatus,
  Vehicle,
} from './types';
import { defaultTemplates, requiredRecordTemplates } from './data/defaultTemplates';
import { UNIFIED_TEMPLATE_ID } from './data/unifiedTemplate';
import { sampleRecords, sampleChildren, sampleRecorderProfiles } from './data/sampleData';
import { Header, ActiveTab } from './components/Header';
import { canUseVisitingReports } from './utils/navigation';
import { canManageChildDocuments } from './utils/childDocuments';
import { canCarryCalendarEvent } from './utils/calendarWorkflow';
import type { CalendarDocumentTarget } from './components/CalendarDocumentReview';
import { LessonLearningManager, RecordForm, RecordPreview, RecordList, MeetingWorkspace,
  ChildrenManager, TeamManager, SettingsHub, TrafficCostCalculator, ActivityPlanWorkspace,
  FacilityWorkspace, LegalTrainingWorkspace, VisitingReportWorkspace, SupportPlanManager } from './components/DeferredAppScreens';
import {LessonReviewNotice} from './components/LessonReviewNotice';
import {canLoadWordNotice} from './learning/reviewNotice';
import { RecordOverwriteDialog } from './components/RecordOverwriteDialog';
import { runRecordSaveWorkflow, type RecordOverwritePair, type RecordSaveOutcome } from './services/recordSaveWorkflow';
import { diagnosticAction, recordDiagnostic, setDiagnosticScreen } from './services/diagnostics';
import { HomeScreen, type HomeWorkspace } from './components/HomeScreen';
import type { DraftTakeoverSelection } from './components/DailyOperationsPanel';
import { AuthScreen } from './components/AuthScreen';
import { SetPasswordScreen } from './components/SetPasswordScreen';
import { PrivacyReauthGate } from './components/PrivacyReauthGate';
import { PersonalTransportMode } from './components/PersonalTransportMode';
import { useAuth } from './hooks/useAuth';
import { supabase } from './lib/supabase';
import { FEATURE_FLAGS } from './config/features';
import { normalizeTemplateFatigueScale } from './utils/templateNormalizer';
import { upgradeStandardWeekdayTemplate } from './data/weekdayTemplate';
import { upgradeStandardHolidayTemplate } from './data/holidayTemplate';
import {
  MorningMeetingConflictError,
  archiveMorningMeetingTemplate,
  archiveAnnouncement,
  archiveTemplate,
  changeTransportAssignment,
  closeSupportPlan,
  deleteCalendarEvent,
  deleteAttendanceRecord,
  deleteDailyChildPlan,
  deleteDailyTransportRequirement,
  deleteMonthlyDailySchedules,
  deleteHandoverConfirmation,
  deleteMorningMeetingConfirmation,
  deleteRecordDraft,
  deleteSchool,
  deleteReviewedPartTimeShiftRequest,
  deleteStaffScheduleItem,
  deleteStaffShiftTemplate,
  deleteTransportRun,
  deleteTransportAreaZone,
  deleteVehicle,
  listRecordDrafts,
  loadWorkspaceData,
  loadWorkspacePatch,
  loadRecordSaveSnapshot,
  loadRecordCreationStatus,
  loadSavedRecordForReview,
  punchAttendance,
  requestAttendanceCorrection,
  replaceChildMonthlyTransportRequirements,
  replaceMonthlyTransportRequirements,
  reviewAttendanceCorrection,
  saveChild,
  saveHandoverConfirmation,
  saveHandoverItem,
  saveMorningMeetingConfirmation,
  saveMorningMeetingRecord,
  saveMorningMeetingTemplate,
  saveRecord,
  saveRecords,
  saveSchool,
  saveRecorderMenuPreferences,
  saveStaffScheduleItem,
  saveRolePermission,
  saveStaffShiftRequest,
  saveShiftRequestDefaults,
  saveStaffShiftTemplate,
  saveAnnouncement,
  saveAnnouncementConfirmation,
  saveAttendanceRecord,
  saveAttendanceRecords,
  saveManualAttendanceShift,
  saveCalendarEvent,
  insertCalendarImport,
  saveDailyChildPlan,
  syncAbsenceTransport,
  saveDailyTransportRequirement,
  saveDailyTransportRequirements,
  saveSupportPlan,
  sendAnnouncementNotification,
  saveTemplate,
  saveTransportRun,
  saveTransportAreaZone,
  saveTransportMapLocation,
  saveTransportPlanDay,
  saveTransportRouteSettings,
  saveVehicle,
  seedDefaultTemplates,
  softDeleteChild,
  softDeleteRecord,
  takeOverRecordDraftChildren,
  takeOverRecordDraftChildrenIntoExisting,
  updateHandoverStatus,
  updateTransportRunStatus,
} from './services/dataService';
import { createRecordDraftKey, getDeviceId } from './utils/deviceId';
import {
  loadPendingRecordSyncs,
  markPendingRecordSyncError,
  mergePendingRecords,
  PendingRecordSync,
  removePendingRecordSync,
} from './utils/offlineQueue';
import { showAnnouncementNotification } from './utils/deviceNotifications';
import { getLocalDateString } from './utils/weekdays';
import { calendarImportKey } from './utils/calendarImport';
import { applySiblingSelection } from './utils/childSiblings';
import { createWorkspaceRefreshQueue } from './services/workspaceRefreshQueue';
import { workspaceLoadPlan } from './services/workspaceLoadPlan';
import {dayPeriod,mergeOperationalPeriod,operationDateAffected,type OperationalPeriod,type OperationalSlice} from './services/operationalPeriod';
import {createDraftRefreshSchedule} from './services/draftRefreshSchedule';
import { clearPerformanceTimings } from './services/performanceMetrics';
import { browserTransferCounter } from './services/transferUsage';
import { mergeRecordRefresh } from './utils/recordRefresh';
import {WorkspaceLifecycleProvider} from './components/WorkspaceLifecycle';
import {RecordHistoryProvider} from './components/RecordHistory';
import {createRecordChanges,initialRecordDate,mergeInitialRecordWindow,mergeRecordPeriod,type RecordPeriod,type RecordPeriodResult} from './services/recordPeriods';
import {canManageWorkspaceTrash} from './services/workspaceLifecycle';

const FIELD_MODE_REAUTH_AFTER_MS = 30_000;
const RECENT_PASSWORD_AUTH_WINDOW_MS = 120_000;

function mutationErrorMessage(error: unknown, fallback = '保存処理に失敗しました。') {
  const raw = error instanceof Error
    ? error.message
    : typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: unknown }).message || '')
      : String(error || '');
  if (raw.includes('PERSONAL_TRANSPORT_ONLY')) {
    return 'この端末は個人端末として判定されているため、支援記録の入力・変更・引き継ぎはできません。事業所共有端末を使用するか、管理者が「端末・アクセス管理」で現在の端末種別を確認してください。';
  }
  return raw || fallback;
}

export default function App() {
  const auth = useAuth();
  const remoteMode = auth.configured;
  const organizationId = auth.profile?.organizationId;
  const morningPendingRef=useRef(false);
  const [morningDirty,setMorningDirty]=useState(false);
  const onMorningDirtyChange=useCallback((dirty:boolean)=>{morningPendingRef.current=dirty;setMorningDirty(dirty);},[]);
  const [activeTab, setActiveTabState] = useState<ActiveTab | 'preview'>('home');
  const [calendarRoute, setCalendarRoute] = useState<(
    { tab: 'activityPlans' | 'meetings' | 'visitingReports'; event: CalendarEvent } |
    { tab: 'children'; document: CalendarDocumentTarget }
  ) & { scope: string }>();
  const setActiveTab=(tab:ActiveTab|'preview')=>{if(morningPendingRef.current&&auth.profile&&tab!==activeTab){window.alert('朝礼の入力が未保存です。保存・同時更新の確認を完了してから移動してください。');return;}setActiveTabState(tab);};
  const [learningReviewFocus,setLearningReviewFocus]=useState(0);
  const [learningDirty,setLearningDirty]=useState(false);
  const [meetingDirty, setMeetingDirty] = useState(false);
  const [activityDirty, setActivityDirty] = useState(false);
  useEffect(() => {
    if (remoteMode && !auth.profile?.id) return;
    const key = activityDraftStorageKey(organizationId || 'local', auth.profile?.id || 'local');
    // The editor's immediate guard covers the input event itself. This scoped
    // guard also remains after navigating to traffic cost/calendar/home while
    // the unsaved activity draft is still kept in this tab.
    return installActivityDraftCloseWarning(window, () => {
      try { return hasPendingActivityDraft(sessionStorage, key); } catch { return false; }
    });
  }, [organizationId, auth.profile?.id, remoteMode]);
  const [facilityDirty, setFacilityDirty] = useState(false);
  const [trainingDirty,setTrainingDirty] = useState(false);
  const [documentDirty,setDocumentDirty]=useState(false);
  const [homeWorkspace, setHomeWorkspaceState] = useState<HomeWorkspace>('menu');
  const setHomeWorkspace=(workspace:HomeWorkspace)=>{if(morningPendingRef.current&&auth.profile&&workspace!==homeWorkspace){window.alert('朝礼の入力が未保存です。保存・同時更新の確認を完了してから移動してください。');return;}setHomeWorkspaceState(workspace);};
  useEffect(()=>setDiagnosticScreen(activeTab === 'home' && homeWorkspace !== 'menu' ? homeWorkspace : activeTab),[activeTab,homeWorkspace]);
  const [announcementFocusToken, setAnnouncementFocusToken] = useState(0);
  const [recordStatusDate, setRecordStatusDate] = useState(getLocalDateString());
  const [dataLoading, setDataLoading] = useState(remoteMode);
  const [dataError, setDataError] = useState<string | null>(null);
  const [transportUpdateToast, setTransportUpdateToast] = useState('');

  const [records, setRecords] = useState<SupportRecord[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_records_data');
    return saved ? JSON.parse(saved) : sampleRecords;
  });
  const [templates, setTemplates] = useState<Template[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_templates_data');
    const source = saved ? JSON.parse(saved) as Template[] : defaultTemplates;
    return source.map((template) => upgradeStandardHolidayTemplate(upgradeStandardWeekdayTemplate(normalizeTemplateFatigueScale(template))));
  });
  const [childrenList, setChildrenList] = useState<ChildProfile[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_children_data');
    return saved ? JSON.parse(saved) : sampleChildren;
  });
  const [recorderProfiles, setRecorderProfiles] = useState<RecorderProfile[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_recorder_profiles_data');
    return saved ? JSON.parse(saved) : sampleRecorderProfiles;
  });
  const [handoverItems, setHandoverItems] = useState<HandoverItem[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_handover_items_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [handoverConfirmations, setHandoverConfirmations] = useState<HandoverConfirmation[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_handover_confirmations_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [morningMeetingRecords, setMorningMeetingRecords] = useState<MorningMeetingRecord[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_morning_meeting_records_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [morningMeetingTemplates, setMorningMeetingTemplates] = useState<MorningMeetingTemplate[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_morning_meeting_templates_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [morningMeetingConfirmations, setMorningMeetingConfirmations] = useState<MorningMeetingConfirmation[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_morning_meeting_confirmations_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [recordDrafts, setRecordDrafts] = useState<RecordDraftSummary[]>([]);
  const [staffScheduleItems, setStaffScheduleItems] = useState<StaffScheduleItem[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_staff_schedule_items_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_calendar_events_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [dailyChildPlans, setDailyChildPlans] = useState<DailyChildPlan[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_daily_child_plans_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_attendance_records_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [staffShiftTemplates, setStaffShiftTemplates] = useState<StaffShiftTemplate[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_staff_shift_templates_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [staffShiftRequests, setStaffShiftRequests] = useState<StaffShiftRequest[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_staff_shift_requests_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [rolePermissions, setRolePermissions] = useState<OrganizationRolePermission[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_role_permissions_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [attendanceCorrections, setAttendanceCorrections] = useState<AttendanceCorrectionRequest[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_attendance_corrections_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [vehicles, setVehicles] = useState<Vehicle[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_vehicles_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [transportRuns, setTransportRuns] = useState<TransportRun[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_transport_runs_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [transportPlanDays, setTransportPlanDays] = useState<TransportPlanDay[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_transport_plan_days_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [dailyTransportRequirements, setDailyTransportRequirements] = useState<DailyTransportRequirement[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_daily_transport_requirements_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [transportRouteSettings, setTransportRouteSettings] = useState<TransportRouteSettings>(() => {
    if (remoteMode) return DEFAULT_TRANSPORT_ROUTE_SETTINGS;
    const saved = localStorage.getItem('support_transport_route_settings_data');
    return saved ? { ...DEFAULT_TRANSPORT_ROUTE_SETTINGS, ...JSON.parse(saved) } : DEFAULT_TRANSPORT_ROUTE_SETTINGS;
  });
  const [transportMapLocations, setTransportMapLocations] = useState<TransportMapLocation[]>([]);
  const [transportAreaZones, setTransportAreaZones] = useState<TransportAreaZone[]>([]);
  const [schools, setSchools] = useState<SchoolProfile[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_schools_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [announcements, setAnnouncements] = useState<Announcement[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_announcements_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [announcementConfirmations, setAnnouncementConfirmations] = useState<AnnouncementConfirmation[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_announcement_confirmations_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [inAppAnnouncementQueue, setInAppAnnouncementQueue] = useState<Announcement[]>([]);
  const [appVisible, setAppVisible] = useState(() => document.visibilityState === 'visible');
  const activeInAppAnnouncement = inAppAnnouncementQueue[0];
  const enqueueInAppAnnouncement = useCallback((announcement: Announcement) => {
    setInAppAnnouncementQueue((current) => current.some((item) => item.id === announcement.id)
      ? current
      : [...current, announcement]);
  }, []);
  const dismissInAppAnnouncement = useCallback((announcementId: string) => {
    setInAppAnnouncementQueue((current) => current.filter((item) => item.id !== announcementId));
  }, []);
  const [activeRecorder, setActiveRecorder] = useState<RecorderProfile | null>(null);
  const [fieldOperationsOpen, setFieldOperationsOpen] = useState(false);
  const [privacyShielded, setPrivacyShielded] = useState(false);
  const [privacyLocked, setPrivacyLocked] = useState(false);
  const privacyHiddenAt = useRef<number | null>(null);
  const privacySessionProfileId = useRef<string | null>(null);
  const remoteRefreshQueueRef = useRef(createWorkspaceRefreshQueue());
  const remoteRefreshTablesRef = useRef(new Set<string>());
  const changedRecordIdsRef = useRef({ all: false, ids: new Set<string>() });
  const draftRefreshQueueRef = useRef(createWorkspaceRefreshQueue());
  const draftSignals=useRef(createDraftRefreshSchedule());
  const workspaceRealtimeReadyRef = useRef(false);
  const remoteRefreshTimerRef = useRef<number | null>(null);
  const loadedOrganizationIdRef = useRef<string | null>(remoteMode ? null : 'local');
  const operationalRef=useRef({attendanceRecords,transportRuns});
  operationalRef.current={attendanceRecords,transportRuns};
  const operationalPeriods=useRef(new Map<string,{period:OperationalPeriod;slice:OperationalSlice}>());
  const operationalLoads=useRef(new Map<string,Promise<void>>());
  const operationalChanges=useRef(new Map<string,Set<string>|null>());
  const [recordHistoryRevision,setRecordHistoryRevision]=useState(0);
  const recordHistoryChanges=useRef(createRecordChanges());
  const workspaceScope = JSON.stringify([organizationId, auth.profile?.id, auth.profile?.role,
    auth.profile?.fieldModeOnly, auth.profile?.accessDeviceId, auth.profile?.accessDeviceKind, auth.profile?.facilityLogin]);
  const workspaceScopeRef = useRef(workspaceScope);
  const currentCalendarRoute = calendarRoute?.tab === activeTab && calendarRoute.scope === workspaceScope ? calendarRoute : undefined;
  useEffect(() => {
    setCalendarRoute(current => current && (current.tab !== activeTab || current.scope !== workspaceScope) ? undefined : current);
  }, [activeTab, workspaceScope]);
  const timingAccountRef = useRef(auth.profile?.id);
  if (workspaceScopeRef.current !== workspaceScope) {
    workspaceScopeRef.current = workspaceScope;
    remoteRefreshQueueRef.current.reset(workspaceScope);
    draftRefreshQueueRef.current.reset(workspaceScope);
    draftSignals.current.cancel();
    remoteRefreshTablesRef.current.clear();
    changedRecordIdsRef.current = { all: false, ids: new Set() };
    loadedOrganizationIdRef.current = null;
    operationalPeriods.current.clear();
    operationalLoads.current.clear();
    operationalChanges.current.clear();
    recordHistoryChanges.current=createRecordChanges();
    if (timingAccountRef.current && timingAccountRef.current !== auth.profile?.id) {
      clearPerformanceTimings();
      browserTransferCounter.clear();
    }
    timingAccountRef.current = auth.profile?.id;
  }
  const [activeDraftKey, setActiveDraftKey] = useState(createRecordDraftKey);
  const [recordEntrySignal,setRecordEntrySignal]=useState<RecordEntrySignal|null>(null);
  const prepareUserSwitchRef=useRef<PrepareUserSwitch|null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [pendingSyncs, setPendingSyncs] = useState<PendingRecordSync[]>([]);
  const publishRecordPeriod=useCallback((period:RecordPeriod,result:RecordPeriodResult,baseline:SupportRecord[])=>{
    if(workspaceScopeRef.current!==workspaceScope)return;
    setRecords(previous=>mergePendingRecords(mergeRecordRefresh(mergeRecordPeriod(previous,result.records,period,baseline),result.refreshed,result.changedIds),organizationId&&auth.profile?loadPendingRecordSyncs(organizationId,auth.profile.id):[]));
  },[workspaceScope,organizationId,auth.profile?.id]);
  const [syncing, setSyncing] = useState(false);
  const [supportPlans, setSupportPlans] = useState<SupportPlan[]>(() => {
    if (remoteMode) return [];
    const saved = localStorage.getItem('support_plans_data');
    return saved ? JSON.parse(saved) : [];
  });
  const [currentRecord, setCurrentRecord] = useState<SupportRecord | null>(null);
  const [overwriteRequest, setOverwriteRequest] = useState<{
    pairs: RecordOverwritePair[];
    totalCount: number;
    resolve: (confirmed: boolean) => void;
  } | null>(null);
  const [correctionTarget, setCorrectionTarget] = useState<{ stepId?: string; issueId?: string } | null>(null);
  const [readOnlyDraft, setReadOnlyDraft] = useState<{ draftKey: string; ownerName?: string; childId?: string } | null>(null);
  const [formSessionId, setFormSessionId] = useState(0);
  const [recordFilterChildId, setRecordFilterChildId] = useState<string | null>(null);

  useEffect(() => {
    const fieldModeOnly = Boolean(auth.profile?.fieldModeOnly);
    const hideSensitiveScreen = () => {
      if (!fieldModeOnly) return;
      if (privacyHiddenAt.current === null) privacyHiddenAt.current = Date.now();
      setPrivacyShielded(true);
    };
    const handleVisibilityChange = () => {
      const visible = document.visibilityState === 'visible';
      setAppVisible(visible);
      if (!fieldModeOnly) return;
      if (!visible) {
        hideSensitiveScreen();
        return;
      }
      const hiddenFor = privacyHiddenAt.current === null ? 0 : Date.now() - privacyHiddenAt.current;
      privacyHiddenAt.current = null;
      setPrivacyShielded(false);
      if (hiddenFor >= FIELD_MODE_REAUTH_AFTER_MS) setPrivacyLocked(true);
    };
    const handlePageHide = () => hideSensitiveScreen();
    handleVisibilityChange();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [auth.profile?.fieldModeOnly]);

  useEffect(() => {
    const profileId = auth.profile?.id || null;
    if (auth.profile?.fieldModeOnly && profileId) {
      if (privacySessionProfileId.current !== profileId) {
        privacySessionProfileId.current = profileId;
        const passwordJustVerified = auth.lastInteractiveAuthAt > 0
          && Date.now() - auth.lastInteractiveAuthAt <= RECENT_PASSWORD_AUTH_WINDOW_MS;
        setPrivacyLocked(!passwordJustVerified);
      }
      return;
    }
    privacySessionProfileId.current = null;
    privacyHiddenAt.current = null;
    setPrivacyLocked(false);
    setPrivacyShielded(false);
  }, [auth.profile?.fieldModeOnly, auth.profile?.id, auth.lastInteractiveAuthAt]);

  useEffect(() => {
    if (!activeInAppAnnouncement || !appVisible) return;
    const timer = window.setTimeout(
      () => dismissInAppAnnouncement(activeInAppAnnouncement.id),
      activeInAppAnnouncement.priority === 'urgent' ? 12000 : 8500,
    );
    return () => window.clearTimeout(timer);
  }, [activeInAppAnnouncement, appVisible, dismissInAppAnnouncement]);

  useEffect(() => {
    if (!transportUpdateToast) return;
    const timer = window.setTimeout(() => setTransportUpdateToast(''), 6000);
    return () => window.clearTimeout(timer);
  }, [transportUpdateToast]);

  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_records_data', JSON.stringify(records));
  }, [records, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_templates_data', JSON.stringify(templates));
  }, [templates, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_children_data', JSON.stringify(childrenList));
  }, [childrenList, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_recorder_profiles_data', JSON.stringify(recorderProfiles));
  }, [recorderProfiles, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_handover_items_data', JSON.stringify(handoverItems));
  }, [handoverItems, remoteMode]);
  useEffect(() => {
    if (!remoteMode) {
      localStorage.setItem('support_handover_confirmations_data', JSON.stringify(handoverConfirmations));
    }
  }, [handoverConfirmations, remoteMode]);
  useEffect(() => {
    if (!remoteMode) {
      localStorage.setItem('support_morning_meeting_records_data', JSON.stringify(morningMeetingRecords));
    }
  }, [morningMeetingRecords, remoteMode]);
  useEffect(() => {
    if (!remoteMode) {
      localStorage.setItem('support_morning_meeting_templates_data', JSON.stringify(morningMeetingTemplates));
    }
  }, [morningMeetingTemplates, remoteMode]);
  useEffect(() => {
    if (!remoteMode) {
      localStorage.setItem('support_morning_meeting_confirmations_data', JSON.stringify(morningMeetingConfirmations));
    }
  }, [morningMeetingConfirmations, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_plans_data', JSON.stringify(supportPlans));
  }, [supportPlans, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_announcements_data', JSON.stringify(announcements));
  }, [announcements, remoteMode]);
  useEffect(() => {
    if (!remoteMode) {
      localStorage.setItem('support_announcement_confirmations_data', JSON.stringify(announcementConfirmations));
    }
  }, [announcementConfirmations, remoteMode]);
  useEffect(() => {
    if (!remoteMode) {
      localStorage.setItem('support_staff_schedule_items_data', JSON.stringify(staffScheduleItems));
    }
  }, [staffScheduleItems, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_calendar_events_data', JSON.stringify(calendarEvents));
  }, [calendarEvents, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_daily_child_plans_data', JSON.stringify(dailyChildPlans));
  }, [dailyChildPlans, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_attendance_records_data', JSON.stringify(attendanceRecords));
  }, [attendanceRecords, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_staff_shift_templates_data', JSON.stringify(staffShiftTemplates));
  }, [staffShiftTemplates, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_staff_shift_requests_data', JSON.stringify(staffShiftRequests));
  }, [staffShiftRequests, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_role_permissions_data', JSON.stringify(rolePermissions));
  }, [rolePermissions, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_attendance_corrections_data', JSON.stringify(attendanceCorrections));
  }, [attendanceCorrections, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_vehicles_data', JSON.stringify(vehicles));
  }, [vehicles, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_transport_runs_data', JSON.stringify(transportRuns));
  }, [transportRuns, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_transport_plan_days_data', JSON.stringify(transportPlanDays));
  }, [transportPlanDays, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_daily_transport_requirements_data', JSON.stringify(dailyTransportRequirements));
  }, [dailyTransportRequirements, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_transport_route_settings_data', JSON.stringify(transportRouteSettings));
  }, [transportRouteSettings, remoteMode]);
  useEffect(() => {
    if (!remoteMode) localStorage.setItem('support_schools_data', JSON.stringify(schools));
  }, [remoteMode, schools]);

  const refreshRemoteData = useCallback(async (showLoading = true, changedTables?: readonly string[]) => {
    if (!auth.profile || workspaceScopeRef.current !== workspaceScope) return;
    // Only the first load for an organization may replace the whole screen.
    // Realtime and visibility refreshes keep the current component mounted so
    // focused inputs and in-screen UI state are not discarded.
    const blockingInitialLoad = showLoading && loadedOrganizationIdRef.current !== auth.profile.organizationId;
    if (blockingInitialLoad) setDataLoading(true);
    await remoteRefreshQueueRef.current.request(changedTables, async (tables, current) => {
      // A callback from an old debounce timer cannot enter a new user's scope.
      if (workspaceScopeRef.current !== workspaceScope || !current()) return;
      try {
        if (auth.profile.fieldModeOnly) {
          // Personal devices use the narrowly scoped transport RPC inside
          // PersonalTransportMode. Do not download records, drafts or rosters.
          setRecords([]);
          setTemplates([]);
          setChildrenList([]);
          setRecorderProfiles([]);
          setHandoverItems([]);
          setHandoverConfirmations([]);
          setMorningMeetingRecords([]);
          setMorningMeetingTemplates([]);
          setMorningMeetingConfirmations([]);
          setSupportPlans([]);
          setAnnouncements([]);
          setAnnouncementConfirmations([]);
          setStaffScheduleItems([]);
          setCalendarEvents([]);
          setDailyChildPlans([]);
          setAttendanceRecords([]);
          setStaffShiftTemplates([]);
          setStaffShiftRequests([]);
          setRolePermissions([]);
          setAttendanceCorrections([]);
          setVehicles([]);
          setTransportRuns([]);
          setTransportPlanDays([]);
          setDailyTransportRequirements([]);
          setTransportMapLocations([]);
          setTransportAreaZones([]);
          setSchools([]);
          setPendingSyncs([]);
          setDataError(null);
          loadedOrganizationIdRef.current = auth.profile.organizationId;
          setDataLoading(false);
          return;
        }
        const partial = tables && !workspaceLoadPlan(tables).full && loadedOrganizationIdRef.current === auth.profile.organizationId;
        const initial = loadedOrganizationIdRef.current !== auth.profile.organizationId;
        const operational=dayPeriod(getLocalDateString())!;
        const operationalBaseline=operationalRef.current;
        const changedOperations=new Map<string,Set<string>|null>(operationalChanges.current);
        for(const table of ['attendance_records','transport_runs'])if(!partial||workspaceLoadPlan(tables).queries.has(table))operationalChanges.current.delete(table);
        const recordsChanged = !partial || workspaceLoadPlan(tables).queries.has('support_records');
        const recordIds = partial && !changedRecordIdsRef.current.all ? [...changedRecordIdsRef.current.ids] : [];
        if (recordsChanged) changedRecordIdsRef.current = { all: false, ids: new Set() };
        let workspace = partial
          ? await loadWorkspacePatch(auth.profile.organizationId, tables, recordIds,operational)
          : await loadWorkspaceData(auth.profile.organizationId,undefined,undefined,operational);
        const refreshed=partial?workspaceLoadPlan(tables).outputs:null;
        if(!initial&&(!refreshed||refreshed.has('attendanceRecords')||refreshed.has('transportRuns'))){
          for(const {period,slice} of operationalPeriods.current.values()){
            if(period.from===operational.from&&period.to===operational.to)continue;
            const requested=[
              ...(slice!=='transport'&&(!refreshed||refreshed.has('attendanceRecords'))&&operationDateAffected(partial?changedOperations.get('attendance_records'):null,period)?['attendance_records']:[]),
              ...(slice!=='attendance'&&(!refreshed||refreshed.has('transportRuns'))&&operationDateAffected(partial?changedOperations.get('transport_runs'):null,period)?['transport_runs']:[]),
            ];
            if(!requested.length)continue;
            const patch=await loadWorkspacePatch(auth.profile.organizationId,requested,undefined,period);
            if(!current()||workspaceScopeRef.current!==workspaceScope)return;
            const exceptToday=<T extends {date:string},>(rows:T[])=>rows.filter(row=>row.date!==operational.from);
            if(patch.attendanceRecords)setAttendanceRecords(previous=>mergeOperationalPeriod(previous,exceptToday(patch.attendanceRecords!),period,exceptToday(operationalBaseline.attendanceRecords)));
            if(patch.transportRuns)setTransportRuns(previous=>mergeOperationalPeriod(previous,exceptToday(patch.transportRuns!),period,exceptToday(operationalBaseline.transportRuns)));
          }
        }
        if (!current() || workspaceScopeRef.current !== workspaceScope) return;
        const missingRequiredTemplates = requiredRecordTemplates.filter(
          (requiredTemplate) => workspace.templates && !workspace.templates.some((template) => template.id === requiredTemplate.id),
        );
        if (missingRequiredTemplates.length > 0 && auth.profile.role !== 'staff') {
          await seedDefaultTemplates(auth.profile.organizationId, missingRequiredTemplates);
          const templatePatch = await loadWorkspacePatch(auth.profile.organizationId, ['record_templates']);
          workspace = { ...workspace, ...templatePatch };
          if (!current() || workspaceScopeRef.current !== workspaceScope) return;
        }
        const queued = loadPendingRecordSyncs(auth.profile.organizationId, auth.profile.id);
        setPendingSyncs(queued);
        if (workspace.records) {
          const preserveLoadedHistory=loadedOrganizationIdRef.current===auth.profile.organizationId;
          setRecords(previous => mergePendingRecords(partial&&recordIds.length?mergeRecordRefresh(previous,workspace.records!,recordIds)
            :preserveLoadedHistory?mergeInitialRecordWindow(previous,workspace.records!,initialRecordDate(getLocalDateString())):workspace.records!,queued));
          if(!partial||!recordIds.length)setRecordHistoryRevision(value=>value+1);
        }
        if (workspace.templates) setTemplates(workspace.templates.filter((template) => template.id !== UNIFIED_TEMPLATE_ID));
        if (workspace.children) setChildrenList(workspace.children);
        if (workspace.schools) setSchools(workspace.schools);
        if (workspace.recorderProfiles) setRecorderProfiles(workspace.recorderProfiles);
        if (workspace.handoverItems) setHandoverItems(workspace.handoverItems);
        if (workspace.handoverConfirmations) setHandoverConfirmations(workspace.handoverConfirmations);
        if (workspace.morningMeetingRecords) setMorningMeetingRecords(workspace.morningMeetingRecords);
        if (workspace.morningMeetingTemplates) setMorningMeetingTemplates(workspace.morningMeetingTemplates);
        if (workspace.morningMeetingConfirmations) setMorningMeetingConfirmations(workspace.morningMeetingConfirmations);
        if (workspace.supportPlans) setSupportPlans(workspace.supportPlans);
        if (workspace.announcements) setAnnouncements(workspace.announcements);
        if (workspace.announcementConfirmations) setAnnouncementConfirmations(workspace.announcementConfirmations);
        if (workspace.staffScheduleItems) setStaffScheduleItems(workspace.staffScheduleItems);
        if (workspace.calendarEvents) setCalendarEvents(workspace.calendarEvents);
        if (workspace.dailyChildPlans) setDailyChildPlans(workspace.dailyChildPlans);
        if (workspace.attendanceRecords) setAttendanceRecords(previous=>initial?workspace.attendanceRecords!:mergeOperationalPeriod(previous,workspace.attendanceRecords!,operational,operationalBaseline.attendanceRecords));
        if (workspace.staffShiftTemplates) setStaffShiftTemplates(workspace.staffShiftTemplates);
        if (workspace.staffShiftRequests) setStaffShiftRequests(workspace.staffShiftRequests);
        if (workspace.rolePermissions) setRolePermissions(workspace.rolePermissions);
        if (workspace.attendanceCorrectionRequests) setAttendanceCorrections(workspace.attendanceCorrectionRequests);
        if (workspace.vehicles) setVehicles(workspace.vehicles);
        if (workspace.transportRuns) setTransportRuns(previous=>initial?workspace.transportRuns!:mergeOperationalPeriod(previous,workspace.transportRuns!,operational,operationalBaseline.transportRuns));
        if (workspace.transportPlanDays) setTransportPlanDays(workspace.transportPlanDays);
        if (workspace.dailyTransportRequirements) setDailyTransportRequirements(workspace.dailyTransportRequirements);
        if (workspace.transportRouteSettings) setTransportRouteSettings(workspace.transportRouteSettings);
        if (workspace.transportMapLocations) setTransportMapLocations(workspace.transportMapLocations);
        if (workspace.transportAreaZones) setTransportAreaZones(workspace.transportAreaZones);
        setDataError(null);
        loadedOrganizationIdRef.current = auth.profile.organizationId;
      } catch (error) {
        if (current() && workspaceScopeRef.current === workspaceScope) setDataError(error instanceof Error ? error.message : '共有データを取得できませんでした。');
      } finally {
        // Release the initial loader after the first batch, even if other staff
        // are continuously editing and enqueueing additional scoped updates.
        if (current() && workspaceScopeRef.current === workspaceScope && blockingInitialLoad) setDataLoading(false);
      }
    });
  }, [auth.profile, workspaceScope]);

  const loadOperationalPeriod=useCallback(async(period:OperationalPeriod,slice:OperationalSlice)=>{
    if(!remoteMode)return;
    const profile=auth.profile;
    if(!profile||profile.fieldModeOnly||workspaceScopeRef.current!==workspaceScope)throw Error('端末の利用権限を確認してください。');
    const key=JSON.stringify([workspaceScope,period,slice]);
    const existing=operationalLoads.current.get(key);
    if(existing)return existing;
    const request=(async()=>{
      const baseline=operationalRef.current;
      const result=await loadWorkspacePatch(profile.organizationId,slice==='both'?['attendance_records','transport_runs']:slice==='attendance'?['attendance_records']:['transport_runs'],undefined,period);
      if(workspaceScopeRef.current!==workspaceScope)throw Error('ログインが切り替わりました。');
      if(result.attendanceRecords)setAttendanceRecords(previous=>mergeOperationalPeriod(previous,result.attendanceRecords!,period,baseline.attendanceRecords));
      if(result.transportRuns)setTransportRuns(previous=>mergeOperationalPeriod(previous,result.transportRuns!,period,baseline.transportRuns));
      const periods=operationalPeriods.current;
      periods.delete(key);periods.set(key,{period,slice});
      if(periods.size>5)periods.delete(periods.keys().next().value!);
    })().finally(()=>{if(operationalLoads.current.get(key)===request)operationalLoads.current.delete(key);});
    operationalLoads.current.set(key,request);
    return request;
  },[auth.profile,remoteMode,workspaceScope]);

  const scheduleRemoteRefresh = useCallback((payload?: { table?: string; new?: unknown; old?: unknown }) => {
    if (workspaceScopeRef.current !== workspaceScope) return;
    if(payload?.table==='morning_meeting_records'&&payload.new&&typeof payload.new==='object'&&'deleted_at' in payload.new){
      window.dispatchEvent(new CustomEvent('d-support:workspace-item-deleted',{detail:{resource:payload.table,id:'meeting_date' in payload.new?payload.new.meeting_date:'',restore:payload.new.deleted_at===null}}));
    }
    if(payload?.table==='morning_meeting_records'){
      const row=payload.new&&typeof payload.new==='object'&&'meeting_date' in payload.new?payload.new
        :payload.old&&typeof payload.old==='object'&&'meeting_date' in payload.old?payload.old:null;
      if(row&&row.meeting_date!==getLocalDateString())return; // The date-specific editor owns historical refreshes.
    }
    if (payload?.table === 'support_records') {
      const row = payload.new && typeof payload.new === 'object' && 'id' in payload.new ? payload.new
        : payload.old && typeof payload.old === 'object' && 'id' in payload.old ? payload.old : null;
      recordHistoryChanges.current.add(row&&typeof row.id==='string'?row.id:undefined);
      if (row && typeof row.id === 'string') changedRecordIdsRef.current.ids.add(row.id);
      else changedRecordIdsRef.current.all = true;
    }
    if(payload?.table==='attendance_records'||payload?.table==='transport_runs'){
      const field=payload.table==='attendance_records'?'work_date':'service_date';
      const newDate=(payload.new as Record<string,unknown>|null)?.[field];
      const oldDate=(payload.old as Record<string,unknown>|null)?.[field];
      const dates=[newDate,oldDate].filter((value):value is string=>typeof value==='string');
      const prior=operationalChanges.current.get(payload.table);
      if(prior===null||!dates.length)operationalChanges.current.set(payload.table,null);
      else operationalChanges.current.set(payload.table,new Set([...(prior||[]),...dates]));
    }
    remoteRefreshTablesRef.current.add(payload?.table || 'unknown');
    if (remoteRefreshTimerRef.current !== null) {
      // Fixed batching window: continuous edits must not postpone refresh forever.
      return;
    }
    remoteRefreshTimerRef.current = window.setTimeout(() => {
      remoteRefreshTimerRef.current = null;
      const tables = [...remoteRefreshTablesRef.current];
      remoteRefreshTablesRef.current.clear();
      void refreshRemoteData(false, tables);
    }, 350);
  }, [refreshRemoteData, workspaceScope]);

  useEffect(()=>{
    const changed=(event:Event)=>{const table=(event as CustomEvent).detail?.table;if(['morning_meeting_records','handover_items','staff_shift_requests','attendance_correction_requests'].includes(table))scheduleRemoteRefresh({table});};
    window.addEventListener('d-support:workspace-lifecycle',changed);
    return()=>window.removeEventListener('d-support:workspace-lifecycle',changed);
  },[scheduleRemoteRefresh]);

  const refreshRecordDrafts = useCallback(async () => {
    if (workspaceScopeRef.current !== workspaceScope) return;
    if (auth.profile?.fieldModeOnly) {
      setRecordDrafts([]);
      return;
    }
    if (!organizationId) {
      const prefix = 'support-record-draft-v2:local:local:record-';
      const localDrafts = Object.keys(localStorage).flatMap((key): RecordDraftSummary[] => {
        if (!key.startsWith(prefix)) return [];
        try {
          const payload = JSON.parse(localStorage.getItem(key) || '{}') as Record<string, unknown>;
          const updatedAt = typeof payload.updatedAt === 'string' ? payload.updatedAt : '';
          const selectedChildIds = Array.isArray(payload.selectedChildIds)
            ? payload.selectedChildIds.filter((value): value is string => typeof value === 'string')
            : [];
          if (selectedChildIds.length === 0) return [];
          return [{
            draftKey: key.split(':').at(-1) || key.slice(prefix.length - 'record-'.length),
            revision: 0,
            recorderId: typeof payload.recorderId === 'string' ? payload.recorderId : undefined,
            recorderName: typeof payload.recorderName === 'string' ? payload.recorderName : undefined,
            selectedChildIds,
            date: typeof payload.date === 'string' ? payload.date : undefined,
            currentStepIndex: typeof payload.currentStepIndex === 'number' ? payload.currentStepIndex : 0,
            updatedAt,
          }];
        } catch {
          return [];
        }
      }).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
      setRecordDrafts(localDrafts);
      return;
    }
    await draftRefreshQueueRef.current.request(undefined, async (_tables, current) => {
      try {
        const drafts = await listRecordDrafts(organizationId);
        if (current() && workspaceScopeRef.current === workspaceScope) setRecordDrafts(drafts.filter((draft) => draft.selectedChildIds.length > 0));
      } catch {
        // Draft list failure does not block the main workspace or empty it.
      }
    });
  }, [auth.profile?.fieldModeOnly, organizationId, workspaceScope]);

  const scheduleDraftRefresh=useCallback(()=>{
    if(workspaceScopeRef.current===workspaceScope)draftSignals.current.request(()=>void refreshRecordDrafts());
  },[refreshRecordDrafts,workspaceScope]);
  useEffect(()=>()=>draftSignals.current.cancel(),[]);

  const recordEntry=useRecordEntry({
    identity:{userId:auth.profile?.id,recorderId:activeRecorder?.id},
    load:async()=>{
      const local=localInputDrafts(localStorage,organizationId,auth.profile?.id);
      if(!organizationId)return local;
      const remote=await listRecordDrafts(organizationId);
      // Recover unshared local input, but never resurrect children now owned by another draft.
      const pending=local.filter(draft=>!remote.some(row=>row.draftKey===draft.draftKey)
        &&!remote.some(row=>row.date===draft.date&&row.selectedChildIds.some(id=>draft.selectedChildIds.includes(id))));
      return [...remote,...pending];
    },
    merge:async(drafts,target)=>{
      if(organizationId)await mergeOwnRecordDrafts(organizationId,drafts,target,activeRecorder?.id);
      else mergeLocalInputDrafts(localStorage,organizationId,{userId:auth.profile?.id,recorderId:activeRecorder?.id},drafts[0].date!,drafts.map(draft=>draft.draftKey),target);
      await refreshRecordDrafts();
    },
    open:applyRecordEntryLaunch,
  });

  useEffect(() => {
    if (activeTab === 'home') void refreshRecordDrafts();
  }, [activeTab, refreshRecordDrafts]);

  useEffect(() => {
    if (activeTab !== 'form' || !remoteMode || !auth.profile) return;
    // Realtime handles normal updates. This slower poll is only a fallback for
    // temporarily disconnected clients and avoids constant duplicate reads.
    let lastFallback = Date.now();
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (!workspaceRealtimeReadyRef.current || Date.now() - lastFallback >= 60_000) {
        lastFallback = Date.now();
        void refreshRecordDrafts();
      }
    }, 10000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refreshRecordDrafts();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeTab, auth.profile, refreshRecordDrafts, remoteMode]);

  useEffect(() => {
    if (remoteMode && auth.profile) {
      void refreshRemoteData();
    }
  }, [remoteMode, auth.profile, refreshRemoteData, refreshRecordDrafts]);

  useEffect(() => {
    if (!supabase || !auth.profile || auth.profile.fieldModeOnly) return;
    const organizationId = auth.profile.organizationId;
    let active = true, previouslySubscribed = false;
    const channel = supabase.channel(`workspace-${organizationId}`);
    if (FEATURE_FLAGS.supportPlansAndFiveDomains) channel.on('postgres_changes', { event: '*', schema: 'public', table: 'support_plans', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh);
    channel
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_records', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'children', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'child_regular_day_schedules', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_child_plans', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recorder_profiles', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'record_templates', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'handover_items', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'handover_confirmations', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'morning_meeting_records', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'morning_meeting_templates', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'morning_meeting_confirmations', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'record_drafts', filter: `organization_id=eq.${organizationId}` }, scheduleDraftRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements', filter: `organization_id=eq.${organizationId}` }, (payload) => {
        if (payload.eventType === 'INSERT') {
          const row = payload.new as {
            id?: string;
            title?: string;
            content?: string;
            priority?: Announcement['priority'];
            published_at?: string;
            expires_at?: string | null;
            created_by_recorder_profile_id?: string | null;
            created_by_name?: string | null;
            created_at?: string;
            updated_at?: string;
          };
          if (row.id) {
            const now = new Date().toISOString();
            enqueueInAppAnnouncement({
              id: row.id,
              title: row.title || '新しいお知らせ',
              content: row.content || 'お知らせを確認してください。',
              priority: ['normal', 'important', 'urgent'].includes(row.priority || '')
                ? row.priority!
                : 'normal',
              sourceType: 'manual',
              publishedAt: row.published_at || now,
              expiresAt: row.expires_at || undefined,
              createdByRecorderId: row.created_by_recorder_profile_id || undefined,
              createdByName: row.created_by_name || undefined,
              createdAt: row.created_at || now,
              updatedAt: row.updated_at || now,
            });
          }
          if (!import.meta.env.VITE_VAPID_PUBLIC_KEY) {
            void showAnnouncementNotification(row.title || '新しいお知らせ', row.content || '', row.id);
          }
        }
        scheduleRemoteRefresh({ table: 'announcements' });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcement_confirmations', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'staff_schedule_items', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calendar_events', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_records', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'staff_shift_templates', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'staff_shift_requests', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'organization_role_permissions', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_correction_requests', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vehicles', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transport_runs', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transport_plan_days', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_transport_requirements', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'transport_stop_events', filter: `organization_id=eq.${organizationId}` }, (payload) => {
        const row = payload.new as { event_type?: string };
        const labels: Record<string, string> = {
          departed: '送迎便が出発しました',
          arrived: '乗降場所への到着が登録されました',
          boarded: '児童の乗車が登録されました',
          dropped_off: '児童の降車が登録されました',
          facility_arrived: '迎え便が事業所へ到着しました',
          returned: '送り便が事業所へ帰着しました',
          delay: '送迎の遅延連絡があります',
          help_requested: '送迎の応援要請があります',
        };
        setTransportUpdateToast(labels[row.event_type || ''] || '送迎状況が更新されました');
        scheduleRemoteRefresh({ table: 'transport_runs' });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transport_run_covers', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transport_route_settings', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transport_map_locations', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transport_area_zones', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schools', filter: `organization_id=eq.${organizationId}` }, scheduleRemoteRefresh)
      .subscribe(status => {
        if (!active) return;
        const ready = status === 'SUBSCRIBED';
        if (ready && previouslySubscribed && !workspaceRealtimeReadyRef.current) {scheduleRemoteRefresh();scheduleDraftRefresh();}
        workspaceRealtimeReadyRef.current = ready;
        if (ready) previouslySubscribed = true;
      });
    return () => {
      active = false;
      workspaceRealtimeReadyRef.current = false;
      if (remoteRefreshTimerRef.current !== null) {
        window.clearTimeout(remoteRefreshTimerRef.current);
        remoteRefreshTimerRef.current = null;
      }
      void supabase.removeChannel(channel);
    };
  }, [auth.profile, enqueueInAppAnnouncement, scheduleDraftRefresh, scheduleRemoteRefresh]);

  const syncPendingRecords = useCallback(async () => {
    if (!organizationId || !auth.profile || !navigator.onLine || syncing) return;
    const queued = loadPendingRecordSyncs(organizationId, auth.profile.id);
    if (queued.length === 0) {
      setPendingSyncs([]);
      return;
    }
    setSyncing(true);
    let remaining = queued;
    for (const item of queued) {
      try {
        await saveRecords(organizationId, item.records);
        remaining = removePendingRecordSync(organizationId, auth.profile.id, item.id);
        setPendingSyncs(remaining);
      } catch (error) {
        const message = error instanceof Error ? error.message : '再送に失敗しました。';
        remaining = markPendingRecordSyncError(organizationId, auth.profile.id, item.id, message);
        setPendingSyncs(remaining);
        break;
      }
    }
    setSyncing(false);
    if (remaining.length === 0) await refreshRemoteData(false);
  }, [auth.profile, organizationId, refreshRemoteData, syncing]);

  useEffect(() => {
    if (!auth.profile) return;
    setPendingSyncs(loadPendingRecordSyncs(auth.profile.organizationId, auth.profile.id));
  }, [auth.profile]);

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      void syncPendingRecords();
    };
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    if (navigator.onLine) void syncPendingRecords();
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncPendingRecords]);

  useEffect(() => {
    if (!activeRecorder) return;
    const refreshedRecorder = recorderProfiles.find((profile) => profile.id === activeRecorder.id);
    if (!refreshedRecorder) setActiveRecorder(null);
    else if (refreshedRecorder !== activeRecorder) setActiveRecorder(refreshedRecorder);
  }, [activeRecorder, recorderProfiles]);

  useEffect(() => {
    if (!auth.profile?.recorderProfileId) return;
    const boundRecorder = recorderProfiles.find((profile) => profile.id === auth.profile?.recorderProfileId);
    if (boundRecorder && activeRecorder?.id !== boundRecorder.id) setActiveRecorder(boundRecorder);
  }, [activeRecorder?.id, auth.profile, recorderProfiles]);

  useEffect(() => {
    if (!auth.profile?.fieldModeOnly) return;
    if (activeTab !== 'home') {
      setActiveTab('home');
      setHomeWorkspace('menu');
    }
  }, [activeTab, auth.profile?.fieldModeOnly]);

  if (auth.loading) {
    return <LoadingScreen text="認証状態を確認しています..." />;
  }
  if (remoteMode && !auth.session) {
    return <AuthScreen onUnifiedSignIn={auth.signInUnified} onQrSignIn={auth.signInWithAttendanceQr} onFacilitySignIn={auth.signInWithFacilityChoice} initialMessage={auth.error} />;
  }
  if (remoteMode && auth.session && auth.needsPasswordSetup) {
    return (
      <SetPasswordScreen
        email={auth.session.user.email}
        onComplete={auth.completePasswordSetup}
        onSignOut={auth.signOut}
      />
    );
  }
  if (remoteMode && auth.session && !auth.profile) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="max-w-lg bg-white border border-rose-200 rounded-xl p-6 text-sm text-rose-800">
          <AlertTriangle className="w-6 h-6 mb-2" />
          {auth.error || '利用者プロフィールが見つかりません。Supabaseの初期マイグレーションを確認してください。'}
          <div className="mt-4 flex flex-wrap gap-4">
            <button onClick={auth.reloadProfile} className="text-xs font-bold underline">もう一度読み込む</button>
            <button onClick={() => auth.signOut()} className="text-xs font-bold underline">ログアウト</button>
          </div>
        </div>
      </div>
    );
  }
  if (dataLoading || (remoteMode && auth.profile && loadedOrganizationIdRef.current !== auth.profile.organizationId && !dataError)) return <LoadingScreen text="事業所データを読み込んでいます..." />;
  if (remoteMode && auth.profile && loadedOrganizationIdRef.current !== auth.profile.organizationId) {
    // Never fall through to a previous account's in-memory data when the new
    // account's first read fails. Only a successful scoped load opens the UI.
    return <main className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <section role="alert" className="max-w-lg space-y-3 rounded-xl border border-amber-300 bg-white p-6 text-sm text-slate-800">
        <h1 className="font-black">事業所データを読み込めませんでした</h1>
        <p>{dataError || '通信状況を確認して再試行してください。'}</p>
        <p>取得が完了するまで、以前のログインユーザーのデータは表示しません。記録や下書きは削除していません。</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="min-h-11 rounded-lg bg-teal-700 px-4 font-bold text-white" onClick={() => void refreshRemoteData()}>事業所データの読み込みを再試行</button>
          <button type="button" className="min-h-11 rounded-lg border px-4 font-bold" onClick={() => void auth.signOut()}>ログアウト</button>
        </div>
      </section>
    </main>;
  }
  const privacyRecorder = recorderProfiles.find((recorder) =>
    recorder.id === auth.profile?.recorderProfileId
  ) || activeRecorder || (auth.profile?.recorderProfileId ? {
    id: auth.profile.recorderProfileId,
    displayName: auth.profile.displayName,
    active: true,
    pinConfigured: true,
  } : undefined);
  if (remoteMode && auth.profile?.fieldModeOnly && privacyLocked) {
    return (
      <PrivacyReauthGate
        organizationId={auth.profile.organizationId}
        organizationName={auth.profile.organizationName}
        recorder={privacyRecorder}
        onUnlock={(recorder) => {
          setActiveRecorder(recorder);
          setPrivacyLocked(false);
        }}
        onSignOut={auth.signOut}
      />
    );
  }
  if (remoteMode && auth.profile?.fieldModeOnly) {
    return <PersonalTransportMode currentUser={auth.profile} onSignOut={auth.signOut} />;
  }
  if (remoteMode && fieldOperationsOpen && auth.profile?.recorderProfileId) {
    return <PersonalTransportMode currentUser={auth.profile} onSignOut={auth.signOut} onExit={() => setFieldOperationsOpen(false)} />;
  }
  if (remoteMode && auth.profile?.role === 'staff' && !activeRecorder) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
        <div className="w-full max-w-lg rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
          <AlertTriangle className="mb-3 h-7 w-7 text-amber-600" />
          <h1 className="text-lg font-black text-slate-950">職員名簿との紐づけが必要です</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">共通指導員アカウントは使用しません。このログイン職員を、管理者メニューの「職員管理」で本人の職員名簿へ紐づけてください。</p>
          <button type="button" onClick={() => auth.signOut()} className="mt-5 min-h-11 w-full rounded-xl bg-slate-950 font-black text-white">ログアウト</button>
        </div>
      </div>
    );
  }

  const hasRolePermission = (permission: OrganizationRolePermission['permissions'][number]) => {
    if (!remoteMode || auth.profile?.role === 'admin') return true;
    if (auth.profile?.role !== 'manager' && auth.profile?.role !== 'classroom_manager') return false;
    const configured = rolePermissions.find((setting) => setting.role === auth.profile?.role)?.permissions;
    if (!configured) return permission === 'manage_shifts' || (auth.profile.role === 'manager' && ['review_records', 'manage_children', 'manage_record_settings', 'manage_calendar', 'manage_transport', 'manage_communications'].includes(permission));
    return configured.includes(permission);
  };
  const canReview = hasRolePermission('review_records');
  const canManageChildren = hasRolePermission('manage_children');
  const canManageRecordSettings = hasRolePermission('manage_record_settings');
  const canManageShifts = hasRolePermission('manage_shifts');
  const canManageCalendar = hasRolePermission('manage_calendar');
  const canManageTransport = hasRolePermission('manage_transport');
  const canManageCommunications = hasRolePermission('manage_communications');
  const calendarEventsForCurrentUser = canManageCalendar
    ? calendarEvents
    : calendarEvents.filter((event) =>
        event.visibility === '全体'
        || (event.visibility === '関係者のみ' && Boolean(activeRecorder && event.recorderProfileIds.includes(activeRecorder.id)))
      );
  const unapprovedCount = records.filter((record) => record.approvalStatus === '未確認').length;

  const persistError = (error: unknown) => {
    recordDiagnostic('api.other',error);
    const message = mutationErrorMessage(error);
    setDataError(message);
    alert(message);
    throw error;
  };

  const handleSaveRecord = async (savedRecord: SupportRecord) => {
    try {
      const result = organizationId ? await saveRecord(organizationId, savedRecord) : undefined;
      if (result?.outcome === 'already_saved') {
        await refreshRemoteData(false);
        setCurrentRecord(null);
        setActiveTab('records');
        alert('この記録は別端末ですでに保存済みです。上書きせず、最新の記録を表示しました。');
        return;
      }
      const savedWithVersion = result ? { ...savedRecord, version: result.version } : savedRecord;
      setRecords((previous) => {
        const exists = previous.some((record) => record.id === savedWithVersion.id);
        return exists
          ? previous.map((record) => record.id === savedWithVersion.id ? savedWithVersion : record)
          : [savedWithVersion, ...previous];
      });
      setCurrentRecord(savedWithVersion);
      setActiveTab('preview');
    } catch (error) { persistError(error); }
  };

  const handleSaveRecords = async (
    savedRecords: SupportRecord[],
  ): Promise<RecordSaveOutcome> => {
    // Do not confirm an overwrite against a potentially stale workspace cache.
    // When offline, keep the draft instead of silently queuing an overwrite.
    const outcome = await runRecordSaveWorkflow(savedRecords, {
      load: candidates => organizationId ? loadRecordSaveSnapshot(organizationId, candidates) : Promise.resolve({ records, deletedIds: [] }),
      write: candidates => organizationId ? saveRecords(organizationId, candidates) : Promise.resolve(candidates.map(record=>({ id: record.id, version: (record.version || 0)+1, outcome: 'inserted' as const }))),
      confirm: pairs => new Promise<boolean>(resolve => setOverwriteRequest({ pairs, totalCount: savedRecords.length, resolve })),
      newId: () => `rec-${crypto.randomUUID()}`,
      protectNewRecords: true,
      recovery: kind => recordDiagnostic(`record.save.${kind}`,undefined,{kind:'recovery',code:'RECOVERY'}),
    });
    diagnosticAction(outcome.status === 'saved' ? 'record.save.complete' : 'record.save.cancelled');
    if (outcome.status === 'cancelled') return outcome;
    const savedLocally = outcome.records;
    setRecords((previous) => {
      const savedIds = new Set(savedLocally.map((record) => record.id));
      return [...savedLocally, ...previous.filter((record) => !savedIds.has(record.id))];
    });
    return outcome;
  };

  // RecordForm calls this only after its local AND shared draft have been updated.
  const handleRecordSaveComplete = (savedLocally: SupportRecord[], keepFormOpen: boolean) => {
    void refreshRecordDrafts();
    if (keepFormOpen) return;
    if (savedLocally.length === 1 && currentRecord?.id === savedLocally[0].id) {
      setCurrentRecord(savedLocally[0]);
      setActiveTab('preview');
    } else {
      setCurrentRecord(null);
      setActiveTab('records');
    }
  };

  const handleEditRecord = (record: SupportRecord) => {
    if (record.approvalStatus === '確認済み') {
      alert('承認済み記録は保護されています。児発管が「要修正」に変更してから再編集してください。');
      return;
    }
    setCorrectionTarget(null);
    setReadOnlyDraft(null);
    setCurrentRecord(record);
    setActiveDraftKey(`record-edit-${record.id}`);
    setFormSessionId((previous) => previous + 1);
    setActiveTab('form');
  };

  const handleCorrectRecord = (record: SupportRecord, issue?: ReviewIssue) => {
    if (record.approvalStatus !== '要修正') {
      handleEditRecord(record);
      return;
    }
    const targetIssue = issue?.stepId
      ? issue
      : record.reviewIssues?.find((item) => !item.resolved && item.stepId);
    if (!targetIssue?.stepId) {
      alert('修正する質問が指定されていません。記録確認画面で児発管または管理者に修正箇所を登録してもらってください。');
      setCurrentRecord(record);
      setActiveTab('preview');
      return;
    }
    setCorrectionTarget({ stepId: targetIssue.stepId, issueId: targetIssue.id });
    setReadOnlyDraft(null);
    setCurrentRecord(record);
    setActiveDraftKey(`record-correction-${record.id}-${targetIssue?.id || 'general'}`);
    setFormSessionId((previous) => previous + 1);
    setActiveTab('form');
  };


  const handleDeleteRecord = async (recordId: string) => {
    if (remoteMode && auth.profile?.role === 'staff') {
      alert('指導員は記録を削除できません。児発管または管理者に依頼してください。');
      return;
    }
    const record = records.find((item) => item.id === recordId);
    if (record?.approvalStatus === '確認済み') {
      alert('承認済み記録は削除できません。');
      return;
    }
    try {
      if (organizationId) await softDeleteRecord(organizationId, recordId);
      setRecords((previous) => previous.filter((item) => item.id !== recordId));
    } catch (error) { persistError(error); }
  };

  const handleUpdateApproval = async (
    recordId: string,
    comment: string,
    status: '確認済み' | '要修正',
    reviewerName: string,
    reviewIssues: ReviewIssue[]
  ) => {
    if (!canReview) {
      alert('確認・承認は児発管または管理者のみ実行できます。');
      return;
    }
    const target = records.find((record) => record.id === recordId);
    if (!target) return;
    const now = new Date().toISOString();
    const updated: SupportRecord = {
      ...target,
      approvalStatus: status,
      jihatsukanComment: comment,
      reviewIssues,
      reviewedBy: auth.profile?.displayName || reviewerName || '児童発達支援管理責任者',
      reviewedAt: now,
      updatedAt: now,
    };
    try {
      const result = organizationId ? await saveRecord(organizationId, updated) : undefined;
      const savedWithVersion = result ? { ...updated, version: result.version } : updated;
      setRecords((previous) => previous.map((record) => record.id === recordId ? savedWithVersion : record));
      setCurrentRecord((previous) => previous?.id === recordId ? savedWithVersion : previous);
    } catch (error) { persistError(error); }
  };

  const handleSaveTemplate = async (template: Template) => {
    if (!canManageRecordSettings) return void alert('テンプレートを変更する権限がありません。');
    try {
      const normalizedTemplate = normalizeTemplateFatigueScale(template);
      if (organizationId) await saveTemplate(organizationId, normalizedTemplate);
      setTemplates((previous) => previous.some((item) => item.id === normalizedTemplate.id)
        ? previous.map((item) => item.id === normalizedTemplate.id ? normalizedTemplate : item)
        : [...previous, normalizedTemplate]);
    } catch (error) { persistError(error); }
  };

  const handleDeleteTemplate = async (templateId: string) => {
    if (!canManageRecordSettings) return void alert('テンプレートを変更する権限がありません。');
    try {
      if (organizationId) await archiveTemplate(organizationId, templateId);
      setTemplates((previous) => previous.filter((item) => item.id !== templateId));
    } catch (error) { persistError(error); }
  };

  const handleSaveAnnouncement = async (announcement: Announcement) => {
    if (remoteMode && !auth.profile) throw new Error('お知らせを送信するにはログインが必要です。');
    if (auth.profile?.role === 'staff' && !activeRecorder) {
      throw new Error('記録者を選択してからお知らせを作成してください。');
    }
    const savedAnnouncement: Announcement = {
      ...announcement,
      sourceType: 'manual',
      createdByRecorderId: activeRecorder?.id,
      createdByName: activeRecorder?.displayName || auth.profile?.displayName || '職員',
    };
    if (organizationId) {
      await saveAnnouncement(organizationId, savedAnnouncement);
    }
    setAnnouncements((previous) => [
      savedAnnouncement,
      ...previous.filter((item) => item.id !== savedAnnouncement.id),
    ]);
    enqueueInAppAnnouncement(savedAnnouncement);
    if (organizationId) {
      try {
        await sendAnnouncementNotification(savedAnnouncement.id);
      } catch (error) {
        setDataError(`お知らせは保存しましたが、端末通知の配信に失敗しました: ${error instanceof Error ? error.message : '配信設定を確認してください。'}`);
      }
    } else {
      await showAnnouncementNotification(savedAnnouncement.title, savedAnnouncement.content, savedAnnouncement.id);
    }
  };

  const handleArchiveAnnouncement = async (announcementId: string) => {
    if (!canManageCommunications) return;
    if (!window.confirm('このお知らせの表示を終了しますか？')) return;
    if (organizationId) await archiveAnnouncement(organizationId, announcementId);
    setAnnouncements((previous) => previous.filter((item) => item.id !== announcementId));
  };

  const handleSaveAnnouncementConfirmation = async (confirmation: AnnouncementConfirmation) => {
    try {
      if (organizationId) await saveAnnouncementConfirmation(organizationId, confirmation);
      setAnnouncementConfirmations((previous) => [
        confirmation,
        ...previous.filter((candidate) =>
          candidate.announcementId !== confirmation.announcementId
          || candidate.confirmerKey !== confirmation.confirmerKey
        ),
      ]);
      setDataError(null);
    } catch (error) {
      persistError(error);
    }
  };

  const handleSaveStaffSchedule = async (item: StaffScheduleItem) => {
    if (!canManageShifts) {
      throw new Error('職員配置を変更する権限がありません。');
    }
    try {
      if (organizationId) await saveStaffScheduleItem(organizationId, item);
      setStaffScheduleItems((previous) => [
        ...previous.filter((candidate) => candidate.id !== item.id),
        item,
      ].sort((left, right) =>
        `${left.date}${left.startTime}`.localeCompare(`${right.date}${right.startTime}`)
      ));
      setDataError(null);
    } catch (error) {
      persistError(error);
    }
  };

  const handleDeleteStaffSchedule = async (itemId: string) => {
    if (!canManageShifts) {
      throw new Error('職員配置を変更する権限がありません。');
    }
    try {
      if (organizationId) await deleteStaffScheduleItem(organizationId, itemId);
      setStaffScheduleItems((previous) => previous.filter((item) => item.id !== itemId));
      setDataError(null);
    } catch (error) {
      persistError(error);
    }
  };

  const handleSaveCalendarEvent = async (event: CalendarEvent, previous?: CalendarEvent) => {
    if (remoteMode && !auth.profile) throw new Error('ログインを確認してください。');
    try {
      const saved = organizationId ? await saveCalendarEvent(organizationId, event, previous) : event;
      setCalendarEvents((current) => [saved, ...current.filter((candidate) => candidate.id !== event.id)]);
      setDataError(null);
    } catch (error) {
      recordDiagnostic('api.other', error);
      throw error;
    }
  };

  const handleDeleteCalendarEvent = async (eventId: string) => {
    if (!canManageCalendar) throw new Error('業務カレンダーを変更する権限がありません。');
    try {
      if (organizationId) await deleteCalendarEvent(organizationId, eventId);
      setCalendarEvents((previous) => previous.filter((event) => event.id !== eventId));
    } catch (error) { persistError(error); }
  };

  const handleImportCalendarEvents = async (newEvents: CalendarEvent[]) => {
    if (!canManageCalendar) throw new Error('業務カレンダーを変更する権限がありません。');
    try {
      const known = new Set(calendarEvents.filter((event) => event.recurrence === 'なし').map(calendarImportKey));
      const candidates = newEvents.filter((event) => {
        const key = calendarImportKey(event);
        if (known.has(key)) return false;
        known.add(key);
        return true;
      });
      const added = organizationId ? await insertCalendarImport(organizationId, candidates) : candidates;
      const ids = new Set(added.map((event) => event.id));
      if (added.length) setCalendarEvents((previous) => [...added, ...previous.filter((event) => !ids.has(event.id))]);
      return added.length;
    } catch (error) {
      recordDiagnostic('api.other', error);
      throw new Error('一括登録を確認できませんでした。入力は残しています。接続を確認し、もう一度お試しください。');
    }
  };

  const handleSaveDailyChildPlan = async (plan: DailyChildPlan) => {
    if (!canManageTransport) throw new Error('利用予定を変更する権限がありません。');
    try {
      if (organizationId) await saveDailyChildPlan(organizationId, plan);
      setDailyChildPlans((previous) => [
        plan,
        ...previous.filter((candidate) => !(candidate.childId === plan.childId && candidate.date === plan.date)),
      ]);
      setDataError(null);
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleDeleteDailyChildPlan = async (childId: string, date: string) => {
    if (!canManageTransport) throw new Error('利用予定を変更する権限がありません。');
    try {
      if (organizationId) await deleteDailyChildPlan(organizationId, childId, date);
      setDailyChildPlans((previous) => previous.filter((plan) => !(plan.childId === childId && plan.date === date)));
      setDataError(null);
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleDeleteDailyTransportRequirement = async (childId: string, date: string) => {
    if (!canManageTransport) throw new Error('利用予定・送迎を変更する権限がありません。');
    try {
      if (organizationId) await deleteDailyTransportRequirement(organizationId, childId, date);
      setDailyTransportRequirements((previous) => previous.filter(
        (item) => !(item.childId === childId && item.date === date),
      ));
      setDataError(null);
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleDeleteMonthlyDailySchedules = async (
    month: string,
    childId?: string,
  ): Promise<MonthlyScheduleDeleteResult> => {
    if (!canManageTransport) throw new Error('利用予定・送迎を変更する権限がありません。');
    const matchesScope = (item: { childId: string; date: string }) =>
      item.date.startsWith(month) && (!childId || item.childId === childId);
    const affectedDates = new Set([
      ...dailyChildPlans.filter(matchesScope).map((item) => item.date),
      ...dailyTransportRequirements.filter(matchesScope).map((item) => item.date),
    ]);
    const localResult: MonthlyScheduleDeleteResult = {
      dailyPlanCount: dailyChildPlans.filter(matchesScope).length,
      requirementCount: dailyTransportRequirements.filter(matchesScope).length,
      affectedDateCount: affectedDates.size,
    };
    try {
      const result = organizationId
        ? await deleteMonthlyDailySchedules(organizationId, month, childId)
        : localResult;
      setDailyChildPlans((previous) => previous.filter((item) => !matchesScope(item)));
      setDailyTransportRequirements((previous) => previous.filter((item) => !matchesScope(item)));
      setTransportPlanDays((previous) => previous.map((day) => affectedDates.has(day.date)
        ? {
            ...day,
            status: 'draft',
            confirmedAt: undefined,
            revision: day.revision + 1,
            updatedAt: new Date().toISOString(),
          }
        : day));
      setDataError(null);
      return result;
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleSaveAttendance = async (record: AttendanceRecord) => {
    if (!canManageShifts) throw new Error('勤務予定を変更する権限がありません。');
    try {
      if (organizationId) await saveAttendanceRecord(organizationId, record);
      setAttendanceRecords((previous) => [record, ...previous.filter((candidate) => candidate.id !== record.id)]);
    } catch (error) { persistError(error); }
  };

  const handleSaveAttendanceRecords = async (recordsToSave: AttendanceRecord[]) => {
    if (!canManageShifts) throw new Error('月間シフトを変更する権限がありません。');
    try {
      const saved = organizationId
        ? await saveAttendanceRecords(organizationId, recordsToSave)
        : recordsToSave;
      const savedKeys = new Set(saved.map((record) => `${record.recorderProfileId}:${record.date}`));
      setAttendanceRecords((previous) => [
        ...saved,
        ...previous.filter((record) => !savedKeys.has(`${record.recorderProfileId}:${record.date}`)),
      ]);
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleSaveManualShift = async (record: AttendanceRecord, expected?: AttendanceRecord) => {
    if (!canManageShifts) throw new Error('勤務予定を変更する権限がありません。');
    const current = operationalRef.current.attendanceRecords.find(row => row.recorderProfileId === record.recorderProfileId && row.date === record.date);
    if (isShiftLocked(current) || isShiftLocked(expected)) throw new Error('打刻済みの勤務予定は変更できません。打刻修正申請を使用してください。');
    if (expected && !sameShiftVersion(current, expected)) throw new Error('勤務予定が変更されました。一覧から開き直してください。');
    if (!expected && current) throw new Error('この職員・日付にはすでに勤務予定があります。');
    const saved = organizationId ? await saveManualAttendanceShift(organizationId, record, expected) : record;
    if (workspaceScopeRef.current !== workspaceScope) return;
    setAttendanceRecords(previous => [saved, ...previous.filter(row => row.id !== saved.id)]);
  };

  const handleDeleteAttendance = async (record: AttendanceRecord) => {
    if (!canManageShifts) throw new Error('勤務予定を削除する権限がありません。');
    const current = operationalRef.current.attendanceRecords.find(row => row.id === record.id);
    if (isShiftLocked(record) || isShiftLocked(current)) throw new Error('打刻済みの勤務情報は削除できません。打刻修正申請を使用してください。');
    if (!sameShiftVersion(current, record)) throw new Error('勤務予定が変更されました。一覧から開き直してください。');
    if (organizationId) await deleteAttendanceRecord(organizationId, record);
    if (workspaceScopeRef.current !== workspaceScope) return;
    setAttendanceRecords(previous => previous.filter(candidate => candidate.id !== record.id));
  };

  const handleSaveStaffShiftTemplate = async (template: StaffShiftTemplate) => {
    if (remoteMode && auth.profile?.role !== 'admin') throw new Error('勤務テンプレートを変更できるのは管理者のみです。');
    try {
      const saved = organizationId
        ? await saveStaffShiftTemplate(organizationId, template)
        : template;
      setStaffShiftTemplates((previous) => [saved, ...previous.filter((candidate) => candidate.id !== saved.id)]);
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleDeleteStaffShiftTemplate = async (templateId: string) => {
    if (remoteMode && auth.profile?.role !== 'admin') throw new Error('勤務テンプレートを削除できるのは管理者のみです。');
    try {
      if (organizationId) await deleteStaffShiftTemplate(organizationId, templateId);
      setStaffShiftTemplates((previous) => previous.filter((template) => template.id !== templateId));
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleSaveRolePermission = async (setting: OrganizationRolePermission) => {
    if (remoteMode && auth.profile?.role !== 'admin') throw new Error('権限を変更できるのは管理者のみです。');
    try {
      const saved = organizationId ? await saveRolePermission(organizationId, setting) : setting;
      setRolePermissions((previous) => [saved, ...previous.filter((candidate) => candidate.role !== saved.role)]);
    } catch (error) { persistError(error); }
  };

  const handleSaveStaffShiftRequest = async (request: StaffShiftRequest) => {
    if (activeRecorder && request.recorderProfileId !== activeRecorder.id && !canManageShifts) throw new Error('自分のシフト希望のみ提出できます。');
    try {
      const saved = organizationId ? await saveStaffShiftRequest(organizationId, request) : request;
      setStaffShiftRequests((previous) => [saved, ...previous.filter((candidate) => candidate.id !== saved.id && !(candidate.recorderProfileId === saved.recorderProfileId && candidate.requestedDate === saved.requestedDate))]);
    } catch (error) { persistError(error); throw error; }
  };

  const handleSaveShiftRequestDefaults = async (recorderProfileId: string, startTime: string, endTime: string) => {
    if (activeRecorder?.id !== recorderProfileId && !canManageShifts) throw new Error('自分の希望時間のみ変更できます。');
    try {
      if (organizationId) await saveShiftRequestDefaults(recorderProfileId, startTime, endTime);
      setRecorderProfiles((previous) => previous.map((profile) => profile.id === recorderProfileId
        ? { ...profile, shiftRequestDefaultStartTime: startTime, shiftRequestDefaultEndTime: endTime }
        : profile));
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleReviewStaffShiftRequest = async (request: StaffShiftRequest, approved: boolean, note?: string) => {
    if (!canManageShifts) throw new Error('シフト希望を確認する権限がありません。');
    const now = new Date().toISOString();
    const reviewed: StaffShiftRequest = { ...request, status: approved ? '承認' : '却下', reviewNote: note, reviewedByName: auth.profile?.displayName || activeRecorder?.displayName || '管理者', reviewedAt: now, updatedAt: now };
    try {
      const savedRequest = organizationId ? await saveStaffShiftRequest(organizationId, reviewed) : reviewed;
      setStaffShiftRequests((previous) => [savedRequest, ...previous.filter((candidate) => candidate.id !== savedRequest.id)]);
      if (approved) {
        const existing = attendanceRecords.find((record) => record.recorderProfileId === request.recorderProfileId && record.date === request.requestedDate);
        const attendance: AttendanceRecord = { id: existing?.id || crypto.randomUUID(), recorderProfileId: request.recorderProfileId, recorderName: request.recorderName, date: request.requestedDate, scheduledStartTime: request.requestedStartTime, scheduledEndTime: request.requestedEndTime, scheduledBreakMinutes: existing?.scheduledBreakMinutes || 0, status: '勤務予定', clockInAt: existing?.clockInAt, clockOutAt: existing?.clockOutAt, breakPeriods: existing?.breakPeriods || [], note: request.note || existing?.note, deviceId: existing?.deviceId, lastActionByRecorderId: existing?.lastActionByRecorderId, createdAt: existing?.createdAt || now, updatedAt: now };
        if (organizationId) await saveAttendanceRecord(organizationId, attendance);
        setAttendanceRecords((previous) => [attendance, ...previous.filter((candidate) => candidate.id !== attendance.id)]);
      }
    } catch (error) { persistError(error); throw error; }
  };

  const handleDeleteReviewedStaffShiftRequest = async (request: StaffShiftRequest) => {
    if (!canManageShifts) throw new Error('確認済みのシフト希望を削除する権限がありません。');
    if (request.status === '申請中') throw new Error('申請中の希望は、承認または却下してから削除してください。');
    const recorder = recorderProfiles.find((profile) => profile.id === request.recorderProfileId);
    if (recorder?.employmentType !== 'part_time') throw new Error('この削除操作はパート職員のシフト希望のみ対象です。');
    const linkedAttendance = request.status === '承認'
      ? attendanceRecords.find((record) => record.recorderProfileId === request.recorderProfileId && record.date === request.requestedDate)
      : undefined;
    if (linkedAttendance?.clockInAt || linkedAttendance?.clockOutAt) throw new Error('打刻済みの勤務情報は削除できません。打刻修正申請を使用してください。');
    try {
      let deletedAttendanceId: string | undefined;
      if (organizationId) {
        const result = await deleteReviewedPartTimeShiftRequest(request.id);
        deletedAttendanceId = result.deletedAttendanceId;
      } else {
        deletedAttendanceId = linkedAttendance?.id;
      }
      setStaffShiftRequests((previous) => previous.filter((candidate) => candidate.id !== request.id));
      if (deletedAttendanceId) setAttendanceRecords((previous) => previous.filter((record) => record.id !== deletedAttendanceId));
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handlePunchAttendance = async (
    recorder: RecorderProfile,
    pin: string,
    action: '出勤' | '退勤' | '休憩開始' | '休憩終了',
  ) => {
    try {
      if (organizationId) {
        const updated = await punchAttendance(organizationId, recorder.id, recorder.displayName, pin, action, getDeviceId());
        setAttendanceRecords((previous) => [updated, ...previous.filter((record) => record.id !== updated.id)]);
        return;
      }
      const now = new Date();
      const date = now.toLocaleDateString('sv-SE');
      const timestamp = now.toISOString();
      const existing = attendanceRecords.find((record) => record.date === date && record.recorderProfileId === recorder.id);
      const base: AttendanceRecord = existing || {
        id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `attendance-${Date.now()}`,
        recorderProfileId: recorder.id,
        recorderName: recorder.displayName,
        date,
        status: '勤務予定',
        breakPeriods: [],
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      let updated = { ...base, breakPeriods: [...base.breakPeriods], deviceId: getDeviceId(), lastActionByRecorderId: recorder.id, updatedAt: timestamp };
      if (action === '出勤') updated = { ...updated, status: '出勤中', clockInAt: timestamp };
      if (action === '退勤') updated = { ...updated, status: '退勤済み', clockOutAt: timestamp };
      if (action === '休憩開始') updated = { ...updated, status: '休憩中', breakPeriods: [...updated.breakPeriods, { startedAt: timestamp }] };
      if (action === '休憩終了') updated = { ...updated, status: '出勤中', breakPeriods: updated.breakPeriods.map((period, index) => index === updated.breakPeriods.length - 1 ? { ...period, endedAt: timestamp } : period) };
      setAttendanceRecords((previous) => [updated, ...previous.filter((record) => record.id !== updated.id)]);
    } catch (error) { persistError(error); }
  };

  const handleRequestAttendanceCorrection = async (
    record: AttendanceRecord,
    pin: string,
    clockIn: string | undefined,
    clockOut: string | undefined,
    reason: string,
  ) => {
    try {
      const id = organizationId
        ? await requestAttendanceCorrection(organizationId, record.id, record.recorderProfileId, pin, clockIn, clockOut, reason)
        : (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `correction-${Date.now()}`);
      const now = new Date().toISOString();
      setAttendanceCorrections((previous) => [{ id, attendanceRecordId: record.id, recorderProfileId: record.recorderProfileId, recorderName: record.recorderName, requestedClockInAt: clockIn, requestedClockOutAt: clockOut, reason, status: '申請中', createdAt: now, updatedAt: now }, ...previous]);
    } catch (error) { persistError(error); }
  };

  const handleReviewAttendanceCorrection = async (request: AttendanceCorrectionRequest, approved: boolean, note?: string) => {
    if (remoteMode && auth.profile?.role !== 'admin') throw new Error('打刻修正を承認できるのは管理者のみです。');
    try {
      if (organizationId) {
        await reviewAttendanceCorrection(organizationId, request.id, approved, note);
        await refreshRemoteData(false);
        return;
      }
      const now = new Date().toISOString();
      setAttendanceCorrections((previous) => previous.map((candidate) => candidate.id === request.id ? { ...candidate, status: approved ? '承認' : '却下', reviewedAt: now, reviewedByName: auth.profile?.displayName || '管理者', reviewNote: note, updatedAt: now } : candidate));
      if (approved) setAttendanceRecords((previous) => previous.map((record) => record.id === request.attendanceRecordId ? { ...record, clockInAt: request.requestedClockInAt, clockOutAt: request.requestedClockOutAt, updatedAt: now } : record));
    } catch (error) { persistError(error); }
  };

  const handleSaveVehicle = async (vehicle: Vehicle) => {
    if (remoteMode && auth.profile?.role !== 'admin') throw new Error('車両台帳を変更できるのは管理者のみです。');
    try {
      if (organizationId) await saveVehicle(organizationId, vehicle);
      setVehicles((previous) => [vehicle, ...previous.filter((candidate) => candidate.id !== vehicle.id)]);
    } catch (error) { persistError(error); }
  };

  const handleDeleteVehicle = async (vehicleId: string) => {
    if (remoteMode && auth.profile?.role !== 'admin') throw new Error('車両台帳を変更できるのは管理者のみです。');
    try {
      if (organizationId) await deleteVehicle(organizationId, vehicleId);
      setVehicles((previous) => previous.filter((vehicle) => vehicle.id !== vehicleId));
    } catch (error) { persistError(error); }
  };

  const handleSaveTransportPlanDay = async (day: TransportPlanDay) => {
    if (!canManageTransport) throw new Error('利用予定・送迎を変更する権限がありません。');
    try {
      if (organizationId) await saveTransportPlanDay(organizationId, day);
      setTransportPlanDays((previous) => [
        day,
        ...previous.filter((candidate) => candidate.date !== day.date),
      ]);
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleSaveDailyTransportRequirements = async (requirements: DailyTransportRequirement[]) => {
    if (!canManageTransport) throw new Error('利用予定・送迎を変更する権限がありません。');
    try {
      if (organizationId) {
        if (requirements.length === 1) await saveDailyTransportRequirement(organizationId, requirements[0]);
        else await saveDailyTransportRequirements(organizationId, requirements);
      }
      const keys = new Set(requirements.map((item) => `${item.childId}:${item.date}`));
      setDailyTransportRequirements((previous) => [
        ...requirements,
        ...previous.filter((candidate) => !keys.has(`${candidate.childId}:${candidate.date}`)),
      ]);
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleReplaceMonthlyTransportRequirements = async (month: string, requirements: DailyTransportRequirement[]) => {
    if (!canManageTransport) throw new Error('利用予定・送迎を変更する権限がありません。');
    try {
      const appliedRequirements = organizationId
        ? await replaceMonthlyTransportRequirements(organizationId, month, requirements)
        : requirements;
      setDailyTransportRequirements((previous) => [
        ...appliedRequirements,
        ...previous.filter((candidate) => !candidate.date.startsWith(month)),
      ]);
      setTransportPlanDays((previous) => previous.map((day) => day.date.startsWith(month)
        ? { ...day, status: 'draft', confirmedAt: undefined, revision: day.revision + 1, updatedAt: new Date().toISOString() }
        : day));
      return appliedRequirements;
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleReplaceChildMonthlyTransportRequirements = async (
    month: string,
    childId: string,
    requirements: DailyTransportRequirement[],
  ) => {
    if (!canManageTransport) throw new Error('利用予定・送迎を変更する権限がありません。');
    try {
      const affectedDates = new Set([
        ...dailyTransportRequirements
          .filter((item) => item.date.startsWith(month) && item.childId === childId)
          .map((item) => item.date),
        ...requirements.map((item) => item.date),
      ]);
      const appliedRequirements = organizationId
        ? await replaceChildMonthlyTransportRequirements(organizationId, month, childId, requirements)
        : [
            ...dailyTransportRequirements.filter((item) => item.date.startsWith(month) && item.childId !== childId),
            ...requirements,
          ];
      setDailyTransportRequirements((previous) => [
        ...appliedRequirements,
        ...previous.filter((candidate) => !candidate.date.startsWith(month)),
      ]);
      setTransportPlanDays((previous) => previous.map((day) => affectedDates.has(day.date)
        ? { ...day, status: 'draft', confirmedAt: undefined, revision: day.revision + 1, updatedAt: new Date().toISOString() }
        : day));
      return appliedRequirements;
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleSaveTransportRun = async (run: TransportRun) => {
    if (!canManageTransport) throw new Error('送迎便を変更する権限がありません。');
    try {
      if (organizationId) await saveTransportRun(organizationId, run);
      setTransportRuns((previous) => [run, ...previous.filter((candidate) => candidate.id !== run.id)]);
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleChangeTransportAssignment = async (change: TransportAssignmentChangeInput) => {
    const run = transportRuns.find((candidate) => candidate.id === change.runId);
    if (!run) throw new Error('変更対象の送迎便が見つかりません。');
    try {
      if (organizationId) await changeTransportAssignment(organizationId, change);
      const now = new Date().toISOString();
      const driver = recorderProfiles.find((profile) => profile.id === change.driverRecorderProfileId);
      setTransportRuns((previous) => previous.map((candidate) => candidate.id === change.runId ? {
        ...candidate,
        driverRecorderProfileId: change.driverRecorderProfileId,
        driverName: driver?.displayName,
        assistantRecorderProfileIds: [...change.assistantRecorderProfileIds],
        updatedAt: now,
      } : candidate));
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleDeleteTransportRun = async (runId: string) => {
    if (!canManageTransport) throw new Error('送迎便を変更する権限がありません。');
    try {
      if (organizationId) await deleteTransportRun(organizationId, runId);
      setTransportRuns((previous) => previous.filter((run) => run.id !== runId));
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleSaveTransportRouteSettings = async (settings: TransportRouteSettings) => {
    if (!canManageTransport) throw new Error('送迎経路を変更する権限がありません。');
    try {
      if (organizationId) await saveTransportRouteSettings(organizationId, settings);
      setTransportRouteSettings({ ...settings, updatedAt: new Date().toISOString() });
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleSaveTransportMapLocation = async (location: TransportMapLocation) => {
    if (!canManageTransport) throw new Error('送迎地点を変更する権限がありません。');
    try {
      if (organizationId) await saveTransportMapLocation(organizationId, location);
      setTransportMapLocations((previous) => [location, ...previous.filter((candidate) => candidate.id !== location.id)]);
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleSaveTransportAreaZone = async (zone: TransportAreaZone) => {
    if (!canManageTransport) throw new Error('送迎エリアを変更する権限がありません。');
    try {
      if (organizationId) await saveTransportAreaZone(organizationId, zone);
      setTransportAreaZones((previous) => [zone, ...previous.filter((candidate) => candidate.id !== zone.id)]
        .sort((left, right) => left.priority - right.priority || left.name.localeCompare(right.name, 'ja')));
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleDeleteTransportAreaZone = async (zoneId: string) => {
    if (!canManageTransport) throw new Error('送迎エリアを変更する権限がありません。');
    try {
      if (organizationId) await deleteTransportAreaZone(organizationId, zoneId);
      setTransportAreaZones((previous) => previous.filter((zone) => zone.id !== zoneId));
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleSaveSchool = async (school: SchoolProfile) => {
    if (!canManageChildren && !canManageTransport) throw new Error('学校台帳を変更する権限がありません。');
    try {
      if (organizationId) await saveSchool(organizationId, school);
      setSchools((previous) => [school, ...previous.filter((candidate) => candidate.id !== school.id)]
        .sort((left, right) => left.name.localeCompare(right.name, 'ja')));
      setChildrenList((previous) => previous.map((child) => {
        if (child.schoolId !== school.id) return child;
        return {
          ...child,
          schoolName: school.name,
          transportLocations: (child.transportLocations || []).map((location) => location.schoolId === school.id
            ? { ...location, schoolId: school.id, name: school.name, address: school.address, area: school.area }
            : location),
        };
      }));
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleDeleteSchool = async (schoolId: string) => {
    if (!canManageChildren && !canManageTransport) throw new Error('学校台帳を変更する権限がありません。');
    try {
      if (organizationId) await deleteSchool(organizationId, schoolId);
      setSchools((previous) => previous.filter((school) => school.id !== schoolId));
    } catch (error) {
      persistError(error);
      throw error;
    }
  };

  const handleUpdateTransportStatus = async (run: TransportRun, recorder: RecorderProfile, pin: string, status: TransportRunStatus) => {
    try {
      if (organizationId) await updateTransportRunStatus(organizationId, run.id, recorder.id, pin, status);
      const now = new Date().toISOString();
      setTransportRuns((previous) => previous.map((candidate) => candidate.id === run.id ? { ...candidate, status, statusUpdatedAt: now, statusUpdatedByRecorderId: recorder.id, updatedAt: now } : candidate));
    } catch (error) { persistError(error); }
  };

  const handleAddChild = async (child: ChildProfile) => {
    if (!canManageChildren) throw new Error('児童情報を変更する権限がありません。');
    try {
      if (organizationId) await saveChild(organizationId, child);
      setChildrenList((previous) => applySiblingSelection(previous, child));
    } catch (error) { persistError(error); }
  };

  const handleUpdateChild = async (child: ChildProfile) => {
    if (!canManageChildren) throw new Error('児童情報を変更する権限がありません。');
    try {
      if (organizationId) await saveChild(organizationId, child);
      setChildrenList((previous) => applySiblingSelection(previous, child));
    } catch (error) { persistError(error); }
  };

  const handleDeleteChild = async (childId: string) => {
    if (!canManageChildren) throw new Error('児童情報を変更する権限がありません。');
    try {
      if (organizationId) await softDeleteChild(organizationId, childId);
      setChildrenList((previous) => previous.filter((item) => item.id !== childId));
    } catch (error) { persistError(error); }
  };

  const handleSavePlan = async (plan: SupportPlan) => {
    try {
      if (organizationId) await saveSupportPlan(organizationId, plan);
      setSupportPlans((previous) => previous.some((item) => item.id === plan.id)
        ? previous.map((item) => item.id === plan.id ? plan : item)
        : [plan, ...previous]);
    } catch (error) { persistError(error); }
  };

  const handleClosePlan = async (planId: string) => {
    try {
      if (organizationId) await closeSupportPlan(organizationId, planId);
      setSupportPlans((previous) => previous.map((item) => item.id === planId ? { ...item, status: '終了' } : item));
    } catch (error) { persistError(error); }
  };

  function applyRecordEntryLaunch(launch:RecordEntryLaunch){
    const unchanged=activeTab==='form'&&!currentRecord&&!readOnlyDraft&&activeDraftKey===launch.draftKey&&!launch.reloaded;
    setCurrentRecord(null);setCorrectionTarget(null);setReadOnlyDraft(null);
    setActiveDraftKey(launch.draftKey);
    setRecordEntrySignal({requestId:createRecordDraftKey(),date:launch.date,childId:launch.childId,chooseChildren:launch.chooseChildren});
    if(!unchanged)setFormSessionId(previous=>previous+1);
    setActiveTab('form');
  }

  const handleNewRecordClick = () => {
    if(documentDirty){alert('編集中の書類が未保存です。先に保存するか入力を戻してください。');return;}
    if (trainingDirty && !window.confirm('法定研修の入力が保存されていません。画面を移動しますか？')) return;
    if (activeTab === 'facilityWork' && facilityDirty && !window.confirm('施設業務の変更が保存されていません。画面を移動しますか？')) return;
    if (activeTab === 'activityPlans' && activityDirty && !window.confirm('活動・指導案の変更が保存されていません。画面を移動しますか？')) return;
    if(activeTab==='form'&&!currentRecord&&!readOnlyDraft){
      setRecordEntrySignal({requestId:createRecordDraftKey(),chooseChildren:true});
      return;
    }
    void recordEntry.request({date:getLocalDateString()});
  };

  const handleSaveRecorderMenuPreferences = async (preferences: RecorderMenuPreferences) => {
    if (!activeRecorder) throw new Error('記録者を選択してからメニューを設定してください。');
    const saved = organizationId
      ? await saveRecorderMenuPreferences(organizationId, activeRecorder.id, preferences)
      : preferences;
    setRecorderProfiles((previous) => previous.map((profile) =>
      profile.id === activeRecorder.id ? { ...profile, menuPreferences: saved } : profile
    ));
    setActiveRecorder((previous) => previous ? { ...previous, menuPreferences: saved } : previous);
  };

  const handleStartRecord = (childId: string, date: string) => {
    void recordEntry.request({childId,date});
  };

  const handleResumeDraft = (draftKey: string) => {
    setRecordEntrySignal(null);
    setCurrentRecord(null);
    setCorrectionTarget(null);
    setReadOnlyDraft(null);
    setActiveDraftKey(draftKey);
    setFormSessionId((previous) => previous + 1);
    setActiveTab('form');
  };

  const handleViewDraft = (draftKey: string, ownerName?: string, childId?: string) => {
    setCurrentRecord(null);
    setCorrectionTarget(null);
    setReadOnlyDraft({ draftKey, ownerName, childId });
    setHomeWorkspace('operations');
    setRecordStatusDate(recordDrafts.find((draft) => draft.draftKey === draftKey)?.date || getLocalDateString());
    setActiveDraftKey(draftKey);
    setFormSessionId((previous) => previous + 1);
    setActiveTab('form');
  };

  const handleTakeOverDrafts = async (items: DraftTakeoverSelection[]): Promise<boolean> => {
    if (items.length === 0) return false;
    const nextRecorderName = activeRecorder?.displayName || auth.profile?.displayName || '現在の職員';
    const childNames = items.map((item) => item.childName).join('、');
    const ownerNames = [...new Set(items.map((item) => item.ownerName || '別の職員'))].join('、');
    const sourceDraftKeys = new Set(items.map((item) => item.draftKey));
    const sourceDraft = recordDrafts.find((draft) => sourceDraftKeys.has(draft.draftKey));
    const existingTargetDraft = recordDrafts
      .filter((draft) =>
        !sourceDraftKeys.has(draft.draftKey)
        && draft.userId === auth.profile?.id
        && draft.date === sourceDraft?.date
        && (!sourceDraft?.selectedTemplateId || !draft.selectedTemplateId || draft.selectedTemplateId === sourceDraft.selectedTemplateId)
        && (activeRecorder
          ? draft.recorderId === activeRecorder.id
          : !draft.recorderId)
      )
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0];
    const confirmed = window.confirm(
      `${ownerNames}が入力中の記録から、次の${items.length}名を${nextRecorderName}へ引き継ぎます。\n\n`
      + `${childNames}\n\n`
      + (existingTargetDraft
        ? `自身が入力中の${existingTargetDraft.selectedChildIds.length}名の記録へ追加します。\n\n`
        : '新しい入力中記録としてまとめます。\n\n')
      + '選択していない児童の記録は元の入力者に残ります。よろしいですか？'
    );
    if (!confirmed) return false;

    try {
      if (!organizationId) throw new Error('共有データベースへ接続されていないため、記録を引き継げません。');
      const targetDraftKey = existingTargetDraft?.draftKey || createRecordDraftKey();
      const takeoverItems = items.map((item) => ({ sourceDraftKey: item.draftKey, childId: item.childId }));
      if (existingTargetDraft) {
        await takeOverRecordDraftChildrenIntoExisting(
          organizationId,
          takeoverItems,
          targetDraftKey,
          activeRecorder?.id,
        );
      } else {
        await takeOverRecordDraftChildren(
          organizationId,
          takeoverItems,
          targetDraftKey,
          activeRecorder?.id,
        );
      }
      await refreshRecordDrafts();
      handleResumeDraft(targetDraftKey);
      return true;
    } catch (error) {
      await refreshRecordDrafts();
      const message = mutationErrorMessage(error, '記録を引き継げませんでした。');
      setDataError(message);
      alert(message);
      if (message.includes('個人端末として判定')) auth.reloadProfile();
      return false;
    }
  };

  const handleDeleteDraft = async (draftKey: string) => {
    if (!window.confirm('この入力中の記録を削除しますか？保存済み記録は削除されません。')) return;
    try {
      if (organizationId) {
        await deleteRecordDraft(organizationId, draftKey);
      } else {
        Object.keys(localStorage)
          .filter((key) => key.startsWith('support-record-draft-v2:local:local:') && key.endsWith(`:${draftKey}`))
          .forEach((key) => localStorage.removeItem(key));
      }
      setRecordDrafts((previous) => previous.filter((draft) => draft.draftKey !== draftKey));
    } catch (error) {
      persistError(error);
    }
  };

  const handleSaveHandover = async (item: HandoverItem) => {
    try {
      if (organizationId) await saveHandoverItem(organizationId, item);
      setHandoverItems((previous) => [
        item,
        ...previous.filter((candidate) => candidate.id !== item.id),
      ]);
    } catch (error) {
      persistError(error);
    }
  };

  const handleHandoverStatusChange = async (itemId: string, status: HandoverStatus) => {
    try {
      if (organizationId) await updateHandoverStatus(organizationId, itemId, status);
      const now = new Date().toISOString();
      setHandoverItems((previous) => previous.map((item) =>
        item.id === itemId ? { ...item, status, updatedAt: now } : item
      ));
    } catch (error) {
      persistError(error);
    }
  };

  const handleSaveMorningMeeting = async (record: MorningMeetingRecord) => {
    try {
      const savedRecord = organizationId
        ? await saveMorningMeetingRecord(organizationId, record)
        : { ...record, revision: Math.max(1, record.revision || 1) };
      setMorningMeetingRecords((previous) => [
        savedRecord,
        ...previous.filter((candidate) => candidate.date !== savedRecord.date),
      ].sort((left, right) => right.date.localeCompare(left.date)));
      setDataError(null);
      return savedRecord;
    } catch (error) {
      if (error instanceof MorningMeetingConflictError) throw error;
      const message = error instanceof Error ? error.message : '朝礼記録を保存できませんでした。';
      setDataError(message);
      throw error;
    }
  };

  const handleSaveMorningMeetingTemplate = async (template: MorningMeetingTemplate) => {
    if (!canManageCommunications) throw new Error('朝礼テンプレートを変更する権限がありません。');
    try {
      if (organizationId) await saveMorningMeetingTemplate(organizationId, template);
      setMorningMeetingTemplates((previous) => [
        template,
        ...previous.filter((candidate) => candidate.id !== template.id),
      ]);
      setDataError(null);
    } catch (error) {
      persistError(error);
    }
  };

  const handleArchiveMorningMeetingTemplate = async (templateId: string) => {
    if (!canManageCommunications) throw new Error('朝礼テンプレートを変更する権限がありません。');
    try {
      if (organizationId) await archiveMorningMeetingTemplate(organizationId, templateId);
      setMorningMeetingTemplates((previous) =>
        previous.filter((template) => template.id !== templateId)
      );
      setDataError(null);
    } catch (error) {
      persistError(error);
    }
  };

  const handleSetMorningMeetingConfirmation = async (
    confirmation: MorningMeetingConfirmation,
    confirmed: boolean
  ) => {
    try {
      if (organizationId) {
        if (confirmed) {
          await saveMorningMeetingConfirmation(organizationId, confirmation);
        } else {
          await deleteMorningMeetingConfirmation(
            organizationId,
            confirmation.date,
            confirmation.confirmerKey
          );
        }
      }
      setMorningMeetingConfirmations((previous) => confirmed
        ? [
            confirmation,
            ...previous.filter((candidate) =>
              candidate.date !== confirmation.date
              || candidate.confirmerKey !== confirmation.confirmerKey
            ),
          ]
        : previous.filter((candidate) =>
            candidate.date !== confirmation.date
            || candidate.confirmerKey !== confirmation.confirmerKey
          )
      );
      setDataError(null);
    } catch (error) {
      persistError(error);
    }
  };

  const handleSetHandoverConfirmation = async (
    confirmation: HandoverConfirmation,
    confirmed: boolean
  ) => {
    try {
      if (organizationId) {
        if (confirmed) {
          await saveHandoverConfirmation(organizationId, confirmation);
        } else {
          await deleteHandoverConfirmation(
            organizationId,
            confirmation.handoverItemId,
            confirmation.confirmerKey
          );
        }
      }
      setHandoverConfirmations((previous) => confirmed
        ? [
            confirmation,
            ...previous.filter((candidate) =>
              candidate.handoverItemId !== confirmation.handoverItemId
              || candidate.confirmerKey !== confirmation.confirmerKey
            ),
          ]
        : previous.filter((candidate) =>
            candidate.handoverItemId !== confirmation.handoverItemId
            || candidate.confirmerKey !== confirmation.confirmerKey
          )
      );
      setDataError(null);
    } catch (error) {
      persistError(error);
    }
  };

  const handleQuickMemoHandover = async (content: string, childId?: string) => {
    const now = new Date().toISOString();
    await handleSaveHandover({
      id: typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `handover-${Date.now()}`,
      category: '申し送り',
      childId,
      content,
      priority: '通常',
      status: '未対応',
      createdByRecorderId: activeRecorder?.id,
      createdByRecorderName: activeRecorder?.displayName,
      createdAt: now,
      updatedAt: now,
    });
  };

  const returnToHomeMenu = () => {
    if(learningDirty&&!window.confirm('Dレッスン管理の変更が未保存です。破棄して移動しますか？'))return;
    if(documentDirty){alert('編集中の書類が未保存です。先に保存するか入力を戻してください。');return;}
    if (trainingDirty && !window.confirm('法定研修の入力が未保存です。画面を移動しますか？')) return;
    if (activeTab === 'facilityWork' && facilityDirty && !window.confirm('施設業務の変更が保存されていません。画面を移動しますか？')) return;
    if (activeTab === 'activityPlans' && activityDirty && !window.confirm('活動・指導案の変更が保存されていません。画面を移動しますか？')) return;
    if (activeTab === 'meetings' && meetingDirty && !window.confirm('会議の変更が保存されていません。画面を移動しますか？')) return;
    setReadOnlyDraft(null);
    setCurrentRecord(null);
    setCorrectionTarget(null);
    setHomeWorkspace('menu');
    setActiveTab('home');
  };

  return (
    <RecordHistoryProvider organizationId={remoteMode&&!auth.profile?.fieldModeOnly?organizationId:undefined} scopeKey={workspaceScope} revision={recordHistoryRevision} initialFrom={initialRecordDate(getLocalDateString())} records={records} onLoaded={publishRecordPeriod} changes={recordHistoryChanges.current}>
    <WorkspaceLifecycleProvider organizationId={organizationId} userId={auth.profile?.id} recorderId={auth.profile?.recorderProfileId} allowed={Boolean(organizationId&&canManageWorkspaceTrash(auth.profile?.role)&&!auth.profile?.fieldModeOnly)}>
    <div className="app-background min-h-screen pb-8 font-sans text-slate-900 antialiased sm:pb-12">
      {auth.profile?.fieldModeOnly && privacyShielded && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950 p-6 text-center text-white" role="presentation">
          <div>
            <ShieldCheck className="mx-auto h-12 w-12 text-teal-300" />
            <p className="mt-4 text-lg font-black">個人情報を保護しています</p>
            <p className="mt-1 text-xs text-slate-400">30秒以上離れた場合は、復帰時に本人確認を行います。</p>
          </div>
        </div>
      )}
      <Header
        activeTab={activeTab === 'preview' ? 'records' : activeTab}
        activeHomeWorkspace={homeWorkspace}
        setActiveTab={(tab) => {
          if(tab!=='home'&&tab!=='learning'&&learningDirty&&!window.confirm('Dレッスン管理の変更が未保存です。破棄して移動しますか？'))return;
          if(documentDirty&&tab!==activeTab){alert('編集中の書類が未保存です。先に保存するか入力を戻してください。');return;}
          if (trainingDirty && !window.confirm('法定研修の入力が未保存です。画面を移動しますか？')) return;
          if (activeTab === 'facilityWork' && tab !== 'facilityWork' && tab !== 'home' && facilityDirty && !window.confirm('施設業務の変更が保存されていません。画面を移動しますか？')) return;
          if (activeTab === 'activityPlans' && tab !== 'activityPlans' && tab !== 'home' && activityDirty && !window.confirm('活動・指導案の変更が保存されていません。画面を移動しますか？')) return;
          if (activeTab === 'meetings' && tab !== 'meetings' && tab !== 'home' && meetingDirty
            && !window.confirm('会議の変更が保存されていません。画面を移動しますか？')) return;
          if (tab === 'home') {
            returnToHomeMenu();
            return;
          }
          if (tab === 'form') {handleNewRecordClick();return;}
          if (tab === 'records') setRecordFilterChildId(null);
          setActiveTab(tab);
        }}
        unapprovedCount={unapprovedCount}
        onNewRecord={()=>{if(learningDirty&&!window.confirm('Dレッスン管理の変更が未保存です。破棄して移動しますか？'))return;handleNewRecordClick();}}
        currentUser={auth.profile}
        activeRecorder={activeRecorder}
        onSaveMenuPreferences={handleSaveRecorderMenuPreferences}
        onOpenHomeWorkspace={(workspace) => {
          if(learningDirty&&!window.confirm('Dレッスン管理の変更が未保存です。破棄して移動しますか？'))return;
          if(documentDirty){alert('編集中の書類が未保存です。先に保存するか入力を戻してください。');return;}
          if (trainingDirty && !window.confirm('法定研修の入力が未保存です。画面を移動しますか？')) return;
          if (activeTab === 'facilityWork' && facilityDirty && !window.confirm('施設業務の変更が保存されていません。画面を移動しますか？')) return;
          if (activeTab === 'activityPlans' && activityDirty && !window.confirm('活動・指導案の変更が保存されていません。画面を移動しますか？')) return;
          if (activeTab === 'meetings' && meetingDirty
            && !window.confirm('会議の変更が保存されていません。画面を移動しますか？')) return;
          setHomeWorkspace(workspace);
          setActiveTab('home');
        }}
        onOpenFieldOperations={auth.profile?.recorderProfileId ? () => {if(morningPendingRef.current){alert('朝礼の入力が未保存です。保存・同時更新の確認を完了してから移動してください。');return;}if(documentDirty){alert('編集中の書類が未保存です。先に保存するか入力を戻してください。');return;}if(trainingDirty&&!window.confirm('法定研修の入力が未保存です。送迎画面へ移動しますか？'))return;setFieldOperationsOpen(true);} : undefined}
        onSignOut={remoteMode ? async () => {
          if(morningPendingRef.current){window.alert('朝礼の入力が未保存です。保存・同時更新の確認を完了してからログアウトしてください。');return;}
          if(learningDirty&&!window.confirm('Dレッスン管理の変更が未保存です。破棄してログアウトしますか？'))return;
          if(documentDirty){alert('編集中の書類が未保存です。先に保存するか入力を戻してください。');return;}
          sessionStorage.removeItem('support-record-list-view-v1');
          await auth.signOut();
        } : undefined}
        onSwitchUser={remoteMode?async()=>{
          await switchUserSafely({
            dirtyAreas:[morningDirty?'朝礼':'',trainingDirty?'法定研修':'',activityDirty?'活動・指導案':'',facilityDirty?'施設業務':'',meetingDirty?'会議':'',documentDirty?(activeTab==='visitingReports'?'訪問支援報告書':'児童名簿'):'',learningDirty?'Dレッスン管理':''].filter(Boolean),
            prepare:prepareUserSwitchRef.current,
            signOut:auth.signOut,
            reset:()=>{
              try{sessionStorage.removeItem('support-record-list-view-v1');}catch{/* Logout must not depend on optional view storage. */}
              setActiveRecorder(null);setCurrentRecord(null);setReadOnlyDraft(null);setCorrectionTarget(null);
              setRecordEntrySignal(null);setRecordDrafts([]);setFieldOperationsOpen(false);
              setHomeWorkspace('menu');setActiveTab('home');
            },
            // A user-requested fresh login discards the previous account's in-memory UI.
            reload:()=>window.location.reload(),
          });
        }:undefined}
        canOpenSettings={canManageRecordSettings || canManageChildren || canManageTransport || auth.profile?.role === 'admin' || auth.profile?.role === 'manager'}
        canOpenTeam={!remoteMode || auth.profile?.role === 'admin'}
      />

      {activeInAppAnnouncement && appVisible && (
        <InAppAnnouncementToast
          announcement={activeInAppAnnouncement}
          queuedCount={inAppAnnouncementQueue.length}
          onOpen={() => {
            if(learningDirty&&!window.confirm('Dレッスン管理の変更が未保存です。破棄して移動しますか？'))return;
            setActiveTab('home');
            setHomeWorkspace('communication');
            setAnnouncementFocusToken((current) => current + 1);
            dismissInAppAnnouncement(activeInAppAnnouncement.id);
          }}
          onDismiss={() => dismissInAppAnnouncement(activeInAppAnnouncement.id)}
        />
      )}

      {transportUpdateToast && appVisible && (
        <div className="fixed left-1/2 top-[max(5rem,calc(env(safe-area-inset-top)+4rem))] z-[95] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-xl bg-sky-950 px-4 py-3 text-sm font-bold text-white shadow-2xl" role="status">
          <BellRing className="h-5 w-5 shrink-0 text-sky-300" />
          <span className="min-w-0 flex-1">{transportUpdateToast}</span>
          <button type="button" onClick={() => setTransportUpdateToast('')} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10" aria-label="閉じる"><X className="h-4 w-4" /></button>
        </div>
      )}

      <main className="mx-auto max-w-[1800px] px-3 pt-3 sm:px-6 sm:pt-6 lg:px-8">
        {(!online || !remoteMode || pendingSyncs.length > 0) && (
        <div className={`mb-3 rounded-xl border px-3 py-2 text-[11px] sm:mb-4 sm:px-4 sm:text-xs ${
          !online
            ? 'border-amber-300 bg-amber-50 text-amber-900'
            : !remoteMode
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-slate-200 bg-white text-slate-700'
        }`}>
          <div className="flex flex-wrap items-center gap-2">
            {!online && <><WifiOff className="h-4 w-4" /><span className="min-w-0 flex-1">{auth.profile?.fieldModeOnly ? 'オフラインです。個人端末用の現場モードでは入力を端末内に保存しません。通信復旧後に入力してください。' : 'オフラインです。入力は端末に保持され、通信復旧後に送信されます。'}</span></>}
            {online && !remoteMode && <><HardDrive className="h-4 w-4" /><span className="min-w-0 flex-1">ローカル試用モード：データはこのブラウザだけに保存されます。</span></>}
            {pendingSyncs.length > 0 && (
              <button
                type="button"
                disabled={!online || syncing}
                onClick={() => void syncPendingRecords()}
                className="flex min-h-9 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2 font-bold text-amber-900 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                未送信 {pendingSyncs.reduce((sum, item) => sum + item.records.length, 0)}件
              </button>
            )}
          </div>
        </div>
        )}
        {dataError && <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg p-3">{dataError}</div>}
        <div hidden={activeTab!=='home'}><LessonReviewNotice enabled={remoteMode&&canLoadWordNotice(auth.profile)} scopeKey={workspaceScope} onOpen={()=>{
          if(activeTab==='meetings'&&meetingDirty&&!window.confirm('会議支援の未保存の内容を残したまま、Word確認へ移動しますか？'))return;
          setLearningReviewFocus(value=>value+1);setActiveTab('learning');
        }}/></div>
        {activeTab !== 'home' && (
          <ScreenContextBar
            activeTab={activeTab}
            onHome={returnToHomeMenu}
            title={readOnlyDraft ? '入力状況' : undefined}
            description={readOnlyDraft ? '同日の児童の過ごし方を一覧で確認' : undefined}
            badge={readOnlyDraft ? '閲覧専用' : undefined}
          />
        )}

        <div key={activeTab} className="ui-screen-enter">
        {activeTab === 'activityPlans' && !auth.profile?.fieldModeOnly && <div key={`${organizationId || 'local'}:${auth.profile?.id || 'local'}`}><ActivityPlanWorkspace organizationId={organizationId || 'local'} userId={auth.profile?.id || 'local'} calendarEvent={currentCalendarRoute?.tab === 'activityPlans' ? currentCalendarRoute.event : undefined} onDirtyChange={setActivityDirty} onOpenTrafficCost={() => { if (activityDirty && !window.confirm('未保存の活動案をタブに残して交通費計算へ移動しますか？')) return; setActiveTab('trafficCost'); }} onOpenCalendar={() => { if (activityDirty && !window.confirm('未保存の活動案をタブに残して業務カレンダーへ移動しますか？')) return; setHomeWorkspace('calendar'); setActiveTab('home'); }} /></div>}
        {activeTab === 'facilityWork' && !auth.profile?.fieldModeOnly && <div key={`facility:${organizationId || 'local'}:${auth.profile?.id || 'local'}`}><FacilityWorkspace organizationId={organizationId || 'local'} userId={auth.profile?.id || 'local'} onDirtyChange={setFacilityDirty} /></div>}
        {activeTab === 'trafficCost' && <div key={`${organizationId || 'local'}:${auth.profile?.id || activeRecorder?.id || 'local'}`}><TrafficCostCalculator scopeKey={`${organizationId || 'local'}:${auth.profile?.id || activeRecorder?.id || 'local'}`} /></div>}
        {activeTab === 'home' && (
          <HomeScreen
            activeWorkspace={homeWorkspace}
            onWorkspaceChange={setHomeWorkspace}
            announcementFocusToken={announcementFocusToken}
            recordStatusDate={recordStatusDate}
            onRecordStatusDateChange={setRecordStatusDate}
            records={records}
            announcements={announcements}
            announcementConfirmations={announcementConfirmations}
            childrenList={childrenList}
            schools={schools}
            drafts={recordDrafts}
            recorderProfiles={recorderProfiles}
            staffScheduleItems={staffScheduleItems}
            calendarEvents={calendarEventsForCurrentUser}
            dailyChildPlans={dailyChildPlans}
            attendanceRecords={attendanceRecords}
            onLoadOperationalPeriod={remoteMode?loadOperationalPeriod:undefined}
            staffShiftTemplates={staffShiftTemplates}
            staffShiftRequests={staffShiftRequests}
            attendanceCorrections={attendanceCorrections}
            vehicles={vehicles}
            transportRuns={transportRuns}
            transportPlanDays={transportPlanDays}
            dailyTransportRequirements={dailyTransportRequirements}
            transportRouteSettings={transportRouteSettings}
            transportMapLocations={transportMapLocations}
            transportAreaZones={transportAreaZones}
            handoverItems={handoverItems}
            handoverConfirmations={handoverConfirmations}
            morningMeetingRecords={morningMeetingRecords}
            morningMeetingTemplates={morningMeetingTemplates}
            morningMeetingConfirmations={morningMeetingConfirmations}
            organizationId={organizationId}
            activeRecorder={activeRecorder || undefined}
            currentUser={auth.profile}
            canReviewRecords={canReview}
            canManageCommunications={canManageCommunications}
            canManageShifts={canManageShifts}
            canManageCalendar={canManageCalendar}
            canEditCalendar={!remoteMode || Boolean(auth.profile)}
            canManageTransport={canManageTransport}
            onOpenCalendarRelated={(target, event) => {
              if (morningPendingRef.current || auth.profile?.fieldModeOnly || target === 'visit' && !canUseVisitingReports(auth.profile)) return;
              const tab = target === 'activity' ? 'activityPlans' : target === 'meeting' ? 'meetings' : 'visitingReports';
              if (canCarryCalendarEvent(event)) setCalendarRoute({ tab, event, scope: workspaceScope });
              setActiveTab(tab);
            }}
            onOpenDocumentReview={(document) => {
              if (morningPendingRef.current || !canManageChildDocuments(auth.profile)) return;
              setCalendarRoute({ tab: 'children', document, scope: workspaceScope });
              setActiveTab('children');
            }}
            onNavigate={(tab) => {
              if (tab === 'records') setRecordFilterChildId(null);
              setActiveTab(tab);
            }}
            onNewRecord={handleNewRecordClick}
            onManageRecordDrafts={date=>void recordEntry.request({date,manage:true})}
            onStartRecord={handleStartRecord}
            onResumeDraft={handleResumeDraft}
            onViewDraft={handleViewDraft}
            onTakeOverDrafts={handleTakeOverDrafts}
            onDeleteDraft={(draftKey) => void handleDeleteDraft(draftKey)}
            onOpenRecord={(record) => {
              setCurrentRecord(record);
              setActiveTab('preview');
            }}
            onSaveAnnouncement={handleSaveAnnouncement}
            onArchiveAnnouncement={handleArchiveAnnouncement}
            onSaveAnnouncementConfirmation={handleSaveAnnouncementConfirmation}
            onSaveHandover={handleSaveHandover}
            onHandoverStatusChange={handleHandoverStatusChange}
            onSetHandoverConfirmation={handleSetHandoverConfirmation}
            onSaveMorningMeeting={handleSaveMorningMeeting}
            onMorningDirtyChange={onMorningDirtyChange}
            onMorningMeetingSynced={record=>setMorningMeetingRecords(previous=>{const old=previous.find(r=>r.date===record.date);if(old&&old.revision>record.revision)return previous;if(old?.revision===record.revision&&old.updatedAt===record.updatedAt)return previous;return [record,...previous.filter(r=>r.date!==record.date)].sort((a,b)=>b.date.localeCompare(a.date));})}
            onSaveMorningMeetingTemplate={handleSaveMorningMeetingTemplate}
            onArchiveMorningMeetingTemplate={handleArchiveMorningMeetingTemplate}
            onSetMorningMeetingConfirmation={handleSetMorningMeetingConfirmation}
            onSaveStaffSchedule={handleSaveStaffSchedule}
            onDeleteStaffSchedule={handleDeleteStaffSchedule}
            onSaveCalendarEvent={handleSaveCalendarEvent}
            onImportCalendarEvents={handleImportCalendarEvents}
            onDeleteCalendarEvent={handleDeleteCalendarEvent}
            onSaveDailyChildPlan={handleSaveDailyChildPlan}
            onSyncAbsenceTransport={async (date, childId) => {
              if (!canManageTransport) throw new Error('送迎を変更する権限がありません。');
              if (organizationId) {
                const noneditable = await syncAbsenceTransport(date, childId);
                await loadOperationalPeriod({ from: date, to: date }, 'transport');
                return noneditable;
              }
              const affected = transportRuns.filter(run => run.date === date && run.stops.some(stop => stop.childId === childId));
              setTransportRuns(previous => previous.flatMap(run => {
                if (run.date !== date || run.status !== '未出発' || !run.stops.some(stop => stop.childId === childId)) return [run];
                const stops = run.stops.filter(stop => stop.childId !== childId).map((stop, index) => ({ ...stop, order: index + 1 }));
                return stops.length ? [{ ...run, stops }] : [];
              }));
              return affected.filter(run => run.status !== '未出発').length;
            }}
            onDeleteDailyChildPlan={handleDeleteDailyChildPlan}
            onDeleteDailyTransportRequirement={handleDeleteDailyTransportRequirement}
            onDeleteMonthlyDailySchedules={handleDeleteMonthlyDailySchedules}
            onSaveAttendance={handleSaveAttendance}
            onSaveAttendanceRecords={handleSaveAttendanceRecords}
            onSaveManualShift={handleSaveManualShift}
            onDeleteAttendance={handleDeleteAttendance}
            onSaveStaffShiftRequest={handleSaveStaffShiftRequest}
            onSaveShiftRequestDefaults={handleSaveShiftRequestDefaults}
            onReviewStaffShiftRequest={handleReviewStaffShiftRequest}
            onDeleteReviewedStaffShiftRequest={handleDeleteReviewedStaffShiftRequest}
            onPunchAttendance={handlePunchAttendance}
            onRequestAttendanceCorrection={handleRequestAttendanceCorrection}
            onReviewAttendanceCorrection={handleReviewAttendanceCorrection}
            onSaveVehicle={handleSaveVehicle}
            onDeleteVehicle={handleDeleteVehicle}
            onSaveTransportPlanDay={handleSaveTransportPlanDay}
            onSaveDailyTransportRequirements={handleSaveDailyTransportRequirements}
            onReplaceMonthlyTransportRequirements={handleReplaceMonthlyTransportRequirements}
            onReplaceChildMonthlyTransportRequirements={handleReplaceChildMonthlyTransportRequirements}
            onSaveTransportRun={handleSaveTransportRun}
            onChangeTransportAssignment={handleChangeTransportAssignment}
            onDeleteTransportRun={handleDeleteTransportRun}
            onSaveTransportRouteSettings={handleSaveTransportRouteSettings}
            onSaveTransportMapLocation={handleSaveTransportMapLocation}
            onSaveTransportAreaZone={handleSaveTransportAreaZone}
            onDeleteTransportAreaZone={handleDeleteTransportAreaZone}
            onSaveSchool={handleSaveSchool}
            onUpdateTransportStatus={handleUpdateTransportStatus}
          />
        )}
        {activeTab === 'form' && (
          <RecordForm
            key={`${organizationId || 'local'}:${auth.profile?.id || 'local'}:${formSessionId}`}
            templates={templates}
            childrenList={childrenList}
            dailyChildPlans={dailyChildPlans}
            recorderProfiles={recorderProfiles}
            initialRecord={currentRecord}
            organizationId={organizationId}
            userId={auth.profile?.id}
            userDisplayName={auth.profile?.displayName}
            allowLocalSensitiveStorage={!auth.profile?.fieldModeOnly}
            lessonImportEnabled={remoteMode && !auth.profile?.fieldModeOnly}
            draftKey={activeDraftKey}
            activeRecorder={activeRecorder || undefined}
            entryRequest={recordEntrySignal}
            entryManagerOpen={Boolean(recordEntry.dialog)||recordEntry.busy}
            onManageOwnDrafts={date=>recordEntry.request({date,manage:true})}
            onRecoveredDraft={newKey=>{
              if(workspaceScopeRef.current!==workspaceScope)return;
              // Recovery replaces the draft key in the same editor after the
              // server copy is verified. Ordinary navigation changes the session ID.
              setRecordEntrySignal(null);
              setActiveDraftKey(newKey);
            }}
            prepareUserSwitchRef={prepareUserSwitchRef}
            initialStepId={correctionTarget?.stepId}
            resolvedIssueId={correctionTarget?.issueId}
            readOnly={Boolean(readOnlyDraft)}
            readOnlyOwnerName={readOnlyDraft?.ownerName}
            readOnlyInitialChildId={readOnlyDraft?.childId}
            readOnlyDrafts={recordDrafts}
            onReadOnlyDraftChange={handleViewDraft}
            onBackToRecordStatus={() => {
              setReadOnlyDraft(null);
              setCurrentRecord(null);
              setHomeWorkspace('operations');
              setActiveTab('home');
            }}
            lockedChildren={Object.fromEntries(recordDrafts
              .filter((draft) => draft.draftKey !== activeDraftKey)
              .flatMap((draft) => draft.selectedChildIds.map((childId) => [
                `${draft.date || ''}:${childId}`,
                draft.recorderName || '別職員',
              ])))}
            savedRecords={records}
            savedRecordRevision={recordHistoryRevision}
            loadSavedStatus={organizationId ? loadRecordCreationStatus : undefined}
            loadSavedRecord={organizationId ? loadSavedRecordForReview : undefined}
            onEditSavedRecord={record=>handleCorrectRecord(record)}
            onSaveRecords={handleSaveRecords}
            onSaveComplete={handleRecordSaveComplete}
            onDraftChanged={scheduleDraftRefresh}
            onCreateHandover={handleQuickMemoHandover}
            handoverItems={handoverItems}
          />
        )}
        {activeTab === 'preview' && currentRecord && (
          <RecordPreview
            record={currentRecord}
            canReview={canReview}
            defaultReviewerName={auth.profile?.displayName}
            lockReviewerName={remoteMode}
            organizationId={organizationId}
            onEditRecord={handleEditRecord}
            onCorrectIssue={handleCorrectRecord}
            onBackToList={() => setActiveTab('records')}
            onUpdateApproval={handleUpdateApproval}
          />
        )}
        {activeTab === 'records' && (
          <RecordList
            key={recordFilterChildId || 'all-records'}
            records={records}
            initialSearchTerm={childrenList.find((child) => child.id === recordFilterChildId)?.name}
            onSelectRecord={(record) => { setCurrentRecord(record); setActiveTab('preview'); }}
            onEditRecord={handleEditRecord}
            onCorrectRecord={(record) => handleCorrectRecord(record)}
            onDeleteRecord={handleDeleteRecord}
            canDeleteRecords={!remoteMode || auth.profile?.role !== 'staff'}
            onNewRecord={handleNewRecordClick}
          />
        )}
        {activeTab === 'meetings' && (
          <MeetingWorkspace
            key={workspaceScope}
            calendarEvent={currentCalendarRoute?.tab === 'meetings' ? currentCalendarRoute.event : undefined}
            organizationId={organizationId || (!remoteMode ? 'local' : undefined)}
            currentUser={auth.profile || (!remoteMode ? { id: 'local-demo', organizationId: 'local', displayName: '試用者', role: 'admin' } : null)}
            childrenList={childrenList}
            calendarEvents={calendarEventsForCurrentUser}
            canReview={!remoteMode || canReview}
            onDirtyChange={setMeetingDirty}
          />
        )}
        {activeTab === 'children' && (
          <ChildrenManager childrenList={childrenList} schools={schools} transportRouteSettings={transportRouteSettings} canEdit={canManageChildren} currentUser={auth.profile} onDocumentDirtyChange={setDocumentDirty} initialDocumentTarget={currentCalendarRoute?.tab === 'children' ? currentCalendarRoute.document : undefined} onAddChild={handleAddChild} onUpdateChild={handleUpdateChild} onDeleteChild={handleDeleteChild} />
        )}
        {activeTab === 'visitingReports' && auth.profile && canUseVisitingReports(auth.profile) && (
          <VisitingReportWorkspace key={workspaceScope} user={auth.profile} childrenList={childrenList} calendarEvent={currentCalendarRoute?.tab === 'visitingReports' ? currentCalendarRoute.event : undefined} onDirtyChange={setDocumentDirty} />
        )}
        {activeTab === 'learning' && !auth.profile?.fieldModeOnly && (
          <LessonLearningManager scopeKey={`${organizationId || 'local'}:${auth.profile?.id || 'local'}:${auth.profile?.role || 'local'}`} childrenList={childrenList} remoteMode={remoteMode} reviewFocus={learningReviewFocus} onDirtyChange={setLearningDirty}/>
        )}
        {activeTab === 'legalTraining' && <LegalTrainingWorkspace key={`${organizationId||'local'}:${auth.profile?.id||'local-demo'}`} user={auth.profile||{id:'local-demo',organizationId:'local',displayName:'試用者',role:'admin'}} onSignOut={remoteMode?auth.signOut:undefined} />}
        {FEATURE_FLAGS.supportPlansAndFiveDomains && activeTab === 'plans' && (
          <SupportPlanManager childrenList={childrenList} supportPlans={supportPlans} canEdit={canManageRecordSettings} onSavePlan={handleSavePlan} onClosePlan={handleClosePlan} />
        )}
        {activeTab === 'templates' && (canManageRecordSettings || canManageChildren || canManageTransport || auth.profile?.role === 'admin' || auth.profile?.role === 'manager') && (
          <SettingsHub
            onTrainingDirtyChange={setTrainingDirty}
            templates={templates}
            childrenList={childrenList}
            schools={schools}
            facilityAddress={transportRouteSettings.facilityAddress}
            routeSettings={transportRouteSettings}
            mapLocations={transportMapLocations}
            areaZones={transportAreaZones}
            currentUser={auth.profile}
            recorderProfiles={recorderProfiles}
            staffShiftTemplates={staffShiftTemplates}
            rolePermissions={rolePermissions}
            vehicles={vehicles}
            canManageChildren={canManageChildren}
            canManageRecordSettings={canManageRecordSettings}
            canManageTransport={canManageTransport}
            onSaveTemplate={handleSaveTemplate}
            onDeleteTemplate={handleDeleteTemplate}
            onSaveSchool={handleSaveSchool}
            onDeleteSchool={handleDeleteSchool}
            onSaveMapLocation={handleSaveTransportMapLocation}
            onSaveAreaZone={handleSaveTransportAreaZone}
            onDeleteAreaZone={handleDeleteTransportAreaZone}
            onSaveRouteSettings={handleSaveTransportRouteSettings}
            onSaveStaffShiftTemplate={handleSaveStaffShiftTemplate}
            onDeleteStaffShiftTemplate={handleDeleteStaffShiftTemplate}
            onSaveRolePermission={handleSaveRolePermission}
            onSaveVehicle={handleSaveVehicle}
            onDeleteVehicle={handleDeleteVehicle}
          />
        )}
        {activeTab === 'team' && auth.profile && (!remoteMode || auth.profile.role === 'admin') && <TeamManager currentUser={auth.profile} onProfileUpdated={auth.reloadProfile} />}
        </div>
      </main>
      {overwriteRequest && <RecordOverwriteDialog pairs={overwriteRequest.pairs} totalCount={overwriteRequest.totalCount}
        onDecision={(confirmed) => { overwriteRequest.resolve(confirmed); setOverwriteRequest(null); }} />}
      {recordEntry.error&&!recordEntry.dialog&&<div role="alert" className="fixed bottom-4 left-1/2 z-[170] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 rounded-xl border border-rose-300 bg-white p-4 text-sm font-bold text-rose-800 shadow-xl">{recordEntry.error}<button type="button" onClick={recordEntry.clearError} className="ml-3 min-h-10 rounded-lg border px-3">閉じる</button></div>}
      {recordEntry.busy&&!recordEntry.dialog&&<div role="status" className="fixed inset-0 z-[165] grid place-items-center bg-slate-950/40"><p className="rounded-xl bg-white p-5 font-bold">入力中の記録を確認しています…</p></div>}
      {recordEntry.dialog&&<RecordEntryDialog request={recordEntry.dialog.request} drafts={recordEntry.dialog.drafts} childrenList={childrenList} busy={recordEntry.busy} error={recordEntry.error} onDateChange={date=>void recordEntry.request({date,manage:true})} onChoose={key=>void recordEntry.choose(key)} onMerge={(keys,target)=>void recordEntry.merge(keys,target)} onClose={recordEntry.close}/>}
    </div>
    </WorkspaceLifecycleProvider>
    </RecordHistoryProvider>
  );
}

function InAppAnnouncementToast({
  announcement,
  queuedCount,
  onOpen,
  onDismiss,
}: {
  announcement: Announcement;
  queuedCount: number;
  onOpen: () => void;
  onDismiss: () => void;
}) {
  const urgent = announcement.priority === 'urgent';
  const important = announcement.priority === 'important';
  return (
    <aside
      key={announcement.id}
      role={urgent ? 'alert' : 'status'}
      aria-live={urgent ? 'assertive' : 'polite'}
      className={`in-app-announcement-toast ui-panel-enter fixed z-[110] overflow-hidden rounded-2xl border-2 bg-white shadow-[0_18px_50px_rgba(15,23,42,0.3)] ${
        urgent
          ? 'border-rose-400'
          : important
            ? 'border-amber-400'
            : 'border-teal-400'
      }`}
    >
      <div className={`h-1 ${urgent ? 'bg-rose-500' : important ? 'bg-amber-500' : 'bg-teal-500'}`} />
      <div className="flex items-start gap-3 p-3 sm:p-4">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
          urgent
            ? 'bg-rose-100 text-rose-700'
            : important
              ? 'bg-amber-100 text-amber-800'
              : 'bg-teal-100 text-teal-700'
        }`}>
          <BellRing className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black uppercase tracking-[0.12em] text-slate-500">
              {urgent ? '緊急のお知らせ' : important ? '重要なお知らせ' : '新しいお知らせ'}
            </span>
            {queuedCount > 1 && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-600">
                ほか{queuedCount - 1}件
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-sm font-black text-slate-950">{announcement.title}</p>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">{announcement.content}</p>
          <button
            type="button"
            onClick={onOpen}
            className={`mt-3 min-h-10 rounded-xl px-4 text-xs font-black text-white ${
              urgent ? 'bg-rose-600' : important ? 'bg-amber-600' : 'bg-teal-600'
            }`}
          >
            お知らせを確認
          </button>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="アプリ内通知を閉じる"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
    </aside>
  );
}

function ScreenContextBar({
  activeTab,
  onHome,
  title,
  description,
  badge,
}: {
  activeTab: ActiveTab | 'preview';
  onHome: () => void;
  title?: string;
  description?: string;
  badge?: string;
}) {
  const meta: Record<ActiveTab | 'preview', { title: string; description: string }> = {
    home: { title: 'ホーム', description: '' },
    form: { title: '記録作成', description: '質問に沿って支援経過を入力' },
    records: { title: '記録一覧', description: '確認・修正・出力' },
    meetings: { title: '会議支援', description: '事前情報とTiroへの手動受け渡し・会議中の確認' },
    preview: { title: '記録確認', description: '内容確認・修正指摘・承認' },
    children: { title: '児童名簿', description: '児童情報・利用曜日の管理' },
    learning: { title: 'Dレッスン管理', description: '取り組み・課題・Word確認・教材とごほうび・アカウント' },
    trafficCost: { title: '交通費計算', description: '外出活動の費用をかんたんに計算' },
    activityPlans: { title: '活動・指導案', description: 'ひな形から作成・準備確認・振り返り・印刷' },
    facilityWork: { title: '施設業務', description: '日常点検・備品補充・おたより作成' },
    legalTraining: { title: '法定研修', description: '研修動画・資料と本人の受講状況' },
    visitingReports: { title: '保育所等訪問支援の報告書', description: '訪問報告書の作成・確認・印刷' },
    plans: { title: '個別支援計画', description: '現在は機能凍結中' },
    templates: { title: '設定', description: '記録フォーマット等の共通設定' },
    team: { title: '職員管理', description: '記録者・ログイン職員の管理' },
  };
  const current = meta[activeTab];
  return (
    <div className="mb-4 flex min-h-12 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
      <div className="flex min-w-0 items-center gap-2">
        <button type="button" onClick={onHome} aria-label="ホームに戻る" className="flex min-h-9 min-w-9 items-center justify-center rounded-lg text-teal-700 hover:bg-teal-50">
          <House className="h-4 w-4" />
        </button>
        <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
        <div className="min-w-0">
          <p className="truncate text-sm font-black text-slate-900">{title || current.title}</p>
          <p className="hidden truncate text-[10px] text-slate-500 sm:block">{description ?? current.description}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="hidden rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-500 md:inline">
          {badge || (activeTab === 'form' ? '入力内容は自動保存' : 'ホームへすぐ戻れます')}
        </span>
      </div>
    </div>
  );
}

function LoadingScreen({ text }: { text: string }) {
  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center gap-3">
      <LoaderCircle className="w-8 h-8 text-teal-400 animate-spin" />
      <p className="text-sm text-slate-300">{text}</p>
    </div>
  );
}
