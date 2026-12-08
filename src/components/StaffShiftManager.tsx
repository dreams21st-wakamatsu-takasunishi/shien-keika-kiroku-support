import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AttendanceRecord,
  AttendanceStatus,
  CalendarEvent,
  ChildProfile,
  DailyChildPlan,
  DailyTransportRequirement,
  RecorderProfile,
  StaffEmploymentType,
  StaffShiftRequest,
  StaffShiftTemplate,
  TransportRun,
} from '../types';
import { getRegularDaysForDate, getWeekdayFromDate } from '../utils/weekdays';
import {OperationsDayTimeline} from './OperationsDayTimeline';
import {OperationalPeriodStatus,useOperationalPeriod,type OperationalLoader} from './useOperationalPeriod';
import {dayPeriod,monthPeriod} from '../services/operationalPeriod';
import { isShiftLocked, MANUAL_SHIFT_STATUSES, manualShiftError, sameShiftVersion, validShiftDate } from '../utils/manualShift';

interface StaffShiftManagerProps {
  onLoadOperationalPeriod?:OperationalLoader;
  templates: StaffShiftTemplate[];
  records: AttendanceRecord[];
  recorderProfiles: RecorderProfile[];
  shiftRequests?: StaffShiftRequest[];
  calendarEvents?: CalendarEvent[];
  childrenList?: ChildProfile[];
  dailyChildPlans?: DailyChildPlan[];
  dailyTransportRequirements?: DailyTransportRequirement[];
  transportRuns?: TransportRun[];
  selectedDate: string;
  onSaveRecords: (records: AttendanceRecord[]) => Promise<void> | void;
  onSaveManualShift?: (record: AttendanceRecord, expected?: AttendanceRecord) => Promise<void> | void;
  onDeleteRecord?: (record: AttendanceRecord) => Promise<void> | void;
  onReviewShiftRequest?: (request: StaffShiftRequest, approved: boolean, note?: string) => Promise<void> | void;
  onDeleteShiftRequest?: (request: StaffShiftRequest) => Promise<void> | void;
}

interface DayForm {
  expected?: AttendanceRecord;
  recorderProfileId: string;
  date: string;
  status: AttendanceStatus;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  note: string;
}

type ShiftViewMode = 'week' | 'month' | 'day';

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
const NO_TIME_STATUSES: AttendanceStatus[] = ['欠勤'];
const PART_TIME_WEEKDAY_DEFAULT = '__part_time_weekday_default__';
const PART_TIME_HOLIDAY_DEFAULT = '__part_time_holiday_default__';

// 放課後等デイサービスの一般的な人員基準のうち、利用児童数から算出できる
// 「児童指導員・保育士等の人数」だけを配置確認の目安として表示します。
// 資格構成、常勤要件、サービス提供時間帯などは別途確認が必要です。
function getStaffingBaselineHeadcount(utilizationCount: number) {
  if (utilizationCount <= 0) return 0;
  return 2 + Math.ceil(Math.max(0, utilizationCount - 10) / 5);
}

export const StaffShiftManager: React.FC<StaffShiftManagerProps> = ({
  templates,
  records,
  recorderProfiles,
  shiftRequests = [],
  calendarEvents = [],
  childrenList = [],
  dailyChildPlans = [],
  dailyTransportRequirements = [],
  transportRuns = [],
  selectedDate,
  onLoadOperationalPeriod,
  onSaveRecords,
  onSaveManualShift,
  onDeleteRecord,
  onReviewShiftRequest,
  onDeleteShiftRequest,
}) => {
  const activeProfiles = useMemo(
    () => recorderProfiles.filter((profile) => profile.active),
    [recorderProfiles],
  );
  const [month, setMonth] = useState(selectedDate.slice(0, 7));
  const [dayDate, setDayDate] = useState(selectedDate);
  const [weekStart, setWeekStart] = useState(getWeekStart(selectedDate));
  const [viewMode, setViewMode] = useState<ShiftViewMode>('month');
  const [employmentFilter, setEmploymentFilter] = useState<'all' | StaffEmploymentType>('all');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [applyDate, setApplyDate] = useState(selectedDate);
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [dayForm, setDayForm] = useState<DayForm | null>(null);
  const [dayError, setDayError] = useState('');
  const dayMutation = useRef(false);
  const [reviewRequest, setReviewRequest] = useState<StaffShiftRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [selectedRequestIds, setSelectedRequestIds] = useState<string[]>([]);

  useEffect(() => {
    setMonth(selectedDate.slice(0, 7));
    setDayDate(selectedDate);
    setWeekStart(getWeekStart(selectedDate));
    setApplyDate(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    setSelectedRequestIds([]);
  }, [month]);

  useEffect(() => {
    if (!selectedTemplateId && templates[0]) {
      setSelectedTemplateId(templates[0].id);
      setSelectedStaffIds(activeProfiles
        .filter((profile) => templates[0].targetEmploymentType === 'all'
          || (profile.employmentType || 'full_time') === templates[0].targetEmploymentType)
        .map((profile) => profile.id));
    }
  }, [activeProfiles, selectedTemplateId, templates]);

  const dates = useMemo(() => getMonthDates(month), [month]);
  const weekDates = useMemo(() => Array.from({ length: 7 }, (_, index) => moveDate(weekStart, index)), [weekStart]);
  const periodRead=useOperationalPeriod(onLoadOperationalPeriod,viewMode==='day'?dayPeriod(dayDate):viewMode==='week'?{from:weekDates[0],to:weekDates[6]}:monthPeriod(month),viewMode==='day'?'both':'attendance');
  const applyRead=useOperationalPeriod(onLoadOperationalPeriod,applyDate.startsWith(month)?null:dayPeriod(applyDate),'attendance');
  const monthRead=useOperationalPeriod(onLoadOperationalPeriod,viewMode==='month'?null:monthPeriod(month),'attendance');
  const editorRead=useOperationalPeriod(onLoadOperationalPeriod,dayForm&&!dayForm.expected&&validShiftDate(dayForm.date)?dayPeriod(dayForm.date):null,'attendance');
  const visibleProfiles = useMemo(
    () => activeProfiles
      .filter((profile) => employmentFilter === 'all'
        || (profile.employmentType || 'full_time') === employmentFilter)
      .sort((left, right) => {
        const employmentOrder = Number((left.employmentType || 'full_time') === 'part_time')
          - Number((right.employmentType || 'full_time') === 'part_time');
        return employmentOrder || left.displayName.localeCompare(right.displayName, 'ja');
      }),
    [activeProfiles, employmentFilter],
  );
  const utilizationCountByDate = useMemo(() => {
    const counts = new Map<string, number>();
    dates.forEach((date) => {
      const weekday = getWeekdayFromDate(date);
      const count = childrenList.filter((child) => {
        if (child.serviceSuspended) return false;
        const plan = dailyChildPlans.find((candidate) => candidate.date === date && candidate.childId === child.id);
        return plan ? plan.attendancePlan !== '欠席' : getRegularDaysForDate(child, date).includes(weekday);
      }).length;
      counts.set(date, count);
    });
    return counts;
  }, [childrenList, dailyChildPlans, dates]);
  const staffingBaselineByDate = useMemo(() => new Map(
    dates.map((date) => [date, getStaffingBaselineHeadcount(utilizationCountByDate.get(date) || 0)]),
  ), [dates, utilizationCountByDate]);
  const scheduledStaffCountByDate = useMemo(() => {
    const counts = new Map<string, number>();
    dates.forEach((date) => {
      const count = activeProfiles.filter((profile) => {
        if (findStaffLeave(calendarEvents, profile.id, date)) return false;
        const record = records.find((candidate) => candidate.date === date && candidate.recorderProfileId === profile.id);
        return Boolean(record
          && record.status !== '欠勤'
          && record.status !== '有給'
          && record.status !== '公休'
          && record.status !== '特別休暇'
          && record.scheduledStartTime
          && record.scheduledEndTime);
      }).length;
      counts.set(date, count);
    });
    return counts;
  }, [activeProfiles, calendarEvents, dates, records]);
  const monthRecords = useMemo(
    () => records.filter((record) => record.date.startsWith(month)),
    [month, records],
  );
  const monthRequests = useMemo(() => shiftRequests.filter((request) => request.requestedDate.startsWith(month)), [month, shiftRequests]);
  const pendingMonthRequests = useMemo(() => monthRequests
    .filter((request) => request.status === '申請中')
    .sort((left, right) => left.requestedDate.localeCompare(right.requestedDate) || left.recorderName.localeCompare(right.recorderName, 'ja')), [monthRequests]);
  const dayRecord = dayForm && records.find(record => record.recorderProfileId === dayForm.recorderProfileId && record.date === dayForm.date);
  const dayRequest = dayForm && shiftRequests.find(request => request.recorderProfileId === dayForm.recorderProfileId && request.requestedDate === dayForm.date);
  const dayLeave = dayForm && findStaffLeave(calendarEvents, dayForm.recorderProfileId, dayForm.date);
  const dayLocked = isShiftLocked(dayRecord || undefined) || isShiftLocked(dayForm?.expected);
  const dayChanged = !!dayForm?.expected && !sameShiftVersion(dayRecord || undefined, dayForm.expected);
  const selectedTemplate = templates.find((template) => template.id === selectedTemplateId);
  const partTimePattern = selectedTemplateId === PART_TIME_WEEKDAY_DEFAULT
    ? 'weekday'
    : selectedTemplateId === PART_TIME_HOLIDAY_DEFAULT
      ? 'holiday'
      : undefined;


  const toggleStaff = (profileId: string) => {
    setSelectedStaffIds((previous) => previous.includes(profileId)
      ? previous.filter((id) => id !== profileId)
      : [...previous, profileId]);
  };

  const chooseTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    if (templateId === PART_TIME_WEEKDAY_DEFAULT || templateId === PART_TIME_HOLIDAY_DEFAULT) {
      setSelectedStaffIds(activeProfiles.filter((profile) => profile.employmentType === 'part_time').map((profile) => profile.id));
      setEmploymentFilter('part_time');
      return;
    }
    const template = templates.find((candidate) => candidate.id === templateId);
    if (!template) return;
    const matching = activeProfiles
      .filter((profile) => template.targetEmploymentType === 'all'
        || (profile.employmentType || 'full_time') === template.targetEmploymentType)
      .map((profile) => profile.id);
    setSelectedStaffIds(matching);
  };

  const applyTemplate = async (mode: 'day' | 'month') => {
    if (!selectedTemplate && !partTimePattern) return setMessage('勤務テンプレートまたはパート個別設定を選択してください。');
    const staff = activeProfiles.filter((profile) => selectedStaffIds.includes(profile.id));
    if (staff.length === 0) return setMessage('反映する職員を選択してください。');
    const targetDates = mode === 'day' ? [applyDate] : dates;
    const now = new Date().toISOString();
    const updates: AttendanceRecord[] = [];
    let skipped = 0;

    for (const profile of staff) {
      for (const date of targetDates) {
        const weekday = new Date(`${date}T12:00:00`).getDay();
        const patternDays = partTimePattern === 'weekday'
          ? profile.partTimeWeekdayWorkDays
          : partTimePattern === 'holiday'
            ? profile.partTimeHolidayWorkDays
            : undefined;
        const workdayIndexes = patternDays?.map((day) => WEEKDAYS.indexOf(day)) || [];
        const isWorkday = partTimePattern
          ? workdayIndexes.includes(weekday)
          : mode === 'day' || Boolean(selectedTemplate?.weekdays.includes(weekday));
        if (!isWorkday) continue;
        const startTime = partTimePattern === 'weekday'
          ? profile.partTimeWeekdayStartTime
          : partTimePattern === 'holiday'
            ? profile.partTimeHolidayStartTime
            : selectedTemplate?.startTime;
        const endTime = partTimePattern === 'weekday'
          ? profile.partTimeWeekdayEndTime
          : partTimePattern === 'holiday'
            ? profile.partTimeHolidayEndTime
            : selectedTemplate?.endTime;
        if (isWorkday && (!startTime || !endTime)) {
          skipped += 1;
          continue;
        }
        const existing = records.find((record) => record.date === date && record.recorderProfileId === profile.id);
        const protectedRecord = existing && (
          existing.clockInAt
          || existing.clockOutAt
          || ['出勤中', '休憩中', '退勤済み', '欠勤', '研修'].includes(existing.status)
        );
        if (isShiftLocked(existing) || (mode === 'month' && protectedRecord)) {
          skipped += 1;
          continue;
        }
        updates.push({
          id: existing?.id || createUuid(),
          recorderProfileId: profile.id,
          recorderName: profile.displayName,
          date,
          scheduledStartTime: startTime,
          scheduledEndTime: endTime,
          scheduledBreakMinutes: selectedTemplate?.breakMinutes || 0,
          status: '勤務予定',
          clockInAt: existing?.clockInAt,
          clockOutAt: existing?.clockOutAt,
          breakPeriods: existing?.breakPeriods || [],
          note: selectedTemplate?.note || (partTimePattern ? `パート個別設定（${partTimePattern === 'weekday' ? '平日利用' : '休日利用'}）` : existing?.note),
          deviceId: existing?.deviceId,
          lastActionByRecorderId: existing?.lastActionByRecorderId,
          createdAt: existing?.createdAt || now,
          updatedAt: now,
        });
      }
    }

    if (updates.length === 0) return setMessage('反映できる予定がありません。確定済みの打刻・欠勤は月間反映で保護されます。');
    const label = mode === 'day' ? applyDate : month;
    if (!window.confirm(`${label}へ${updates.length}件の勤務予定を反映しますか？`)) return;
    setBusy(true);
    setMessage('');
    try {
      await onSaveRecords(updates);
      setMessage(`${updates.length}件を反映しました。${skipped ? ` 確定済み・欠勤 ${skipped}件は変更していません。` : ''}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '勤務予定を反映できませんでした。');
    } finally {
      setBusy(false);
    }
  };

  const openDay = (profile: RecorderProfile, date: string) => {
    if (busy || dayMutation.current) return;
    const record = records.find((candidate) => candidate.recorderProfileId === profile.id && candidate.date === date);
    if (!record && findStaffLeave(calendarEvents, profile.id, date)) {
      setMessage(`${profile.displayName}さんの${date}には休みが登録されています。必要な場合は業務カレンダーで確認してください。`);
      return;
    }
    setDayError('');
    setDayForm({
      expected: record,
      recorderProfileId: profile.id,
      date,
      status: record?.status || '勤務予定',
      startTime: record?.scheduledStartTime || '',
      endTime: record?.scheduledEndTime || '',
      breakMinutes: record?.scheduledBreakMinutes || 0,
      note: record?.note || '',
    });
  };

  const openManualShift = () => {
    const date = viewMode === 'day' ? dayDate : viewMode === 'week' ? (weekDates.includes(selectedDate) ? selectedDate : weekDates[0])
      : selectedDate.startsWith(month) ? selectedDate : `${month}-01`;
    setDayError('');
    setDayForm({ recorderProfileId: activeProfiles.length === 1 ? activeProfiles[0].id : '', date, status: '勤務予定', startTime: '', endTime: '', breakMinutes: 0, note: '' });
  };

  const openShiftCell = (profile: RecorderProfile, date: string, record?: AttendanceRecord, request?: StaffShiftRequest) => {
    if (busy || dayMutation.current) return;
    if (record || !request || findStaffLeave(calendarEvents, profile.id, date)) openDay(profile, date);
    else setReviewRequest(request);
  };

  const updateDayForm = (patch: Partial<DayForm>) => {
    setDayError('');
    setDayForm(current => current ? { ...current, ...patch } : current);
  };

  const saveDay = async () => {
    if (!dayForm || busy || dayMutation.current || !editorRead.ready) return;
    const profile = activeProfiles.find((candidate) => candidate.id === dayForm.recorderProfileId);
    if (!profile) return setDayError('職員を選択してください。');
    if (!validShiftDate(dayForm.date)) return setDayError('勤務日を入力してください。');
    if (dayLocked) return setDayError('打刻済みの勤務予定は変更できません。');
    if (dayChanged) return setDayError('勤務予定が変更されました。一覧から開き直してください。');
    if (!dayForm.expected && dayRecord) return setDayError('すでに勤務予定が登録されています。既存のシフトを開いてください。');
    if (dayLeave) return setDayError('この日は業務カレンダーに休みが登録されています。');
    const noTime = NO_TIME_STATUSES.includes(dayForm.status);
    const existing = dayForm.expected;
    const now = new Date().toISOString();
    const schedule = {
      scheduledStartTime: noTime ? undefined : dayForm.startTime,
      scheduledEndTime: noTime ? undefined : dayForm.endTime,
      scheduledBreakMinutes: noTime ? 0 : dayForm.breakMinutes,
      status: dayForm.status,
      note: dayForm.note.trim() || undefined,
    };
    const validation = manualShiftError(schedule);
    if (validation) return setDayError(validation);
    dayMutation.current = true;
    setDayError('');
    setBusy(true);
    try {
      const record: AttendanceRecord = {
        ...existing,
        ...schedule,
        id: existing?.id || createUuid(),
        recorderProfileId: profile.id,
        recorderName: profile.displayName,
        date: dayForm.date,
        breakPeriods: existing?.breakPeriods || [],
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      if (onSaveManualShift) await onSaveManualShift(record, existing);
      else await onSaveRecords([record]);
      setMonth(record.date.slice(0, 7)); setWeekStart(getWeekStart(record.date)); setDayDate(record.date);
      if (employmentFilter !== 'all' && employmentFilter !== (profile.employmentType || 'full_time')) setEmploymentFilter('all');
      setDayForm(null);
      setMessage(`${profile.displayName}さんの${record.date}のシフトを${existing ? '更新' : '追加'}しました。`);
    } catch (error) {
      setDayError(error instanceof Error ? error.message : '勤務予定を保存できませんでした。');
    } finally {
      dayMutation.current = false;
      setBusy(false);
    }
  };

  const deleteDay = async () => {
    const existing = dayForm?.expected;
    if (!existing || !onDeleteRecord || busy || dayMutation.current) return;
    if (dayLocked) return setDayError('打刻済みの勤務情報は削除できません。打刻修正申請を使用してください。');
    if (dayChanged) return setDayError('勤務予定が変更されました。一覧から開き直してください。');
    if (!window.confirm(`${existing.recorderName}さんの${existing.date}のシフトを削除しますか？勤務予定のみ削除され、提出されたシフト希望は残ります。`)) return;
    dayMutation.current = true;
    setDayError('');
    setBusy(true);
    try {
      await onDeleteRecord(existing);
      setDayForm(null);
      setMessage(`${existing.recorderName}さんの${existing.date}の勤務予定を削除しました。`);
    } catch (error) {
      setDayError(error instanceof Error ? error.message : '勤務予定を削除できませんでした。');
    } finally {
      dayMutation.current = false;
      setBusy(false);
    }
  };

  const approveSelectedRequests = async () => {
    if (!onReviewShiftRequest) return;
    const targets = pendingMonthRequests.filter((request) => selectedRequestIds.includes(request.id));
    if (targets.length === 0) return setMessage('承認する希望シフトを選択してください。');
    if (!window.confirm(`選択した${targets.length}件の希望シフトをまとめて承認し、勤務予定へ反映しますか？`)) return;
    setBusy(true);
    setMessage('');
    try {
      for (const request of targets) await onReviewShiftRequest(request, true);
      setSelectedRequestIds([]);
      setMessage(`${targets.length}件の希望シフトを承認し、勤務予定へ反映しました。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '希望シフトを一括承認できませんでした。');
    } finally {
      setBusy(false);
    }
  };

  const deleteReviewedRequest = async () => {
    if (!reviewRequest || !onDeleteShiftRequest) return;
    const profile = activeProfiles.find((candidate) => candidate.id === reviewRequest.recorderProfileId);
    if (profile?.employmentType !== 'part_time' || reviewRequest.status === '申請中') return;
    const linkedScheduleNote = reviewRequest.status === '承認'
      ? '承認時に反映した未打刻の勤務予定も同時に削除されます。'
      : '却下済みの希望履歴を削除します。';
    if (!window.confirm(`${reviewRequest.recorderName}さんの${reviewRequest.requestedDate}の${reviewRequest.status}済み希望を削除しますか？\n${linkedScheduleNote}`)) return;
    setBusy(true);
    setMessage('');
    try {
      await onDeleteShiftRequest(reviewRequest);
      setSelectedRequestIds((current) => current.filter((id) => id !== reviewRequest.id));
      setReviewRequest(null);
      setMessage(`${reviewRequest.recorderName}さんの確認済みシフト希望を削除しました。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '確認済みシフト希望を削除できませんでした。');
    } finally {
      setBusy(false);
    }
  };

  const navigateView = (amount: number) => {
    if (viewMode === 'week') {
      const next = moveDate(weekStart, amount * 7);
      setWeekStart(next);
      setMonth(next.slice(0, 7));
      return;
    }
    if (viewMode === 'month') {
      const next = moveMonth(month, amount);
      setMonth(next);
      return;
    }
    const next = moveDate(dayDate, amount);
    setDayDate(next);
    setMonth(next.slice(0, 7));
  };

  const periodLabel = viewMode === 'week'
    ? `${formatJapaneseDate(weekDates[0]).replace(/（.）$/, '')}〜${formatJapaneseDate(weekDates[6]).replace(/^\d+年/, '').replace(/（.）$/, '')}`
    : viewMode === 'month'
      ? `${month.replace('-', '年')}月`
      : formatJapaneseDate(dayDate);

  return (
    <section className="overflow-hidden rounded-2xl border border-indigo-200 bg-white shadow-sm">
      <div className="border-b border-indigo-100 bg-indigo-50/70 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[10px] font-black text-indigo-700">シフト管理</p>
            <h3 className="mt-1 flex items-center gap-2 font-black text-slate-950"><CalendarRange className="h-5 w-5 text-indigo-600" />勤務シフト作成</h3>
            <p className="mt-1 text-xs text-slate-600">登録済みのマスや日別の職員名から、シフトを編集・削除できます。変更は出勤予定と職員配置ガントに反映されます。</p>
          </div>
          <button type="button" disabled={busy || activeProfiles.length === 0} onClick={openManualShift} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 text-sm font-black text-white disabled:opacity-50"><Plus aria-hidden="true" className="h-5 w-5" />シフトを手動追加</button>
        </div>
      </div>

      <div className="space-y-3 border-b border-slate-200 p-4">
        <div className="grid gap-3 lg:grid-cols-[minmax(180px,1fr)_180px_180px_auto_auto] lg:items-end">
          <label className="text-xs font-bold text-slate-700">勤務テンプレート
            <select value={selectedTemplateId} onChange={(event) => chooseTemplate(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm">
              <option value="">選択してください</option>
              <option value={PART_TIME_WEEKDAY_DEFAULT}>パート個別設定（平日利用）</option>
              <option value={PART_TIME_HOLIDAY_DEFAULT}>パート個別設定（休日利用）</option>
              {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-700">反映日
            <input type="date" value={applyDate} onChange={(event) => setApplyDate(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm" />
          </label>
          <label className="text-xs font-bold text-slate-700">表示する職員
            <select value={employmentFilter} onChange={(event) => setEmploymentFilter(event.target.value as 'all' | StaffEmploymentType)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm">
              <option value="all">全職員</option><option value="full_time">正職</option><option value="part_time">パート</option>
            </select>
          </label>
          <button type="button" disabled={busy || !periodRead.ready || !applyRead.ready || !monthRead.ready || (!selectedTemplate && !partTimePattern)} onClick={() => void applyTemplate('day')} className="min-h-11 rounded-xl border border-indigo-300 px-4 text-sm font-black text-indigo-800 disabled:opacity-40">1日へ反映</button>
          <button type="button" disabled={busy || !periodRead.ready || !monthRead.ready || (!selectedTemplate && !partTimePattern)} onClick={() => void applyTemplate('month')} className="min-h-11 rounded-xl bg-indigo-600 px-4 text-sm font-black text-white disabled:opacity-40">月全体へ反映</button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-slate-500">反映する職員</span>
          <button type="button" onClick={() => setSelectedStaffIds(visibleProfiles.map((profile) => profile.id))} className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-bold">表示中を全選択</button>
          <button type="button" onClick={() => setSelectedStaffIds([])} className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-bold">解除</button>
          {visibleProfiles.map((profile) => (
            <label key={profile.id} className={`flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${selectedStaffIds.includes(profile.id) ? 'border-indigo-400 bg-indigo-50 text-indigo-900' : 'border-slate-200 text-slate-600'}`}>
              <input type="checkbox" checked={selectedStaffIds.includes(profile.id)} onChange={() => toggleStaff(profile.id)} className="accent-indigo-600" />{profile.displayName}
            </label>
          ))}
        </div>

        {templates.length === 0 && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">共通勤務テンプレートは未登録です。パート個別設定はそのまま利用できます。共通パターンは管理者メニューから追加してください。</p>}
        {message && <p role="status" className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700">{message}</p>}
      </div>

      <div className="border-b border-slate-200 bg-white p-3">
        <div className="mx-auto grid max-w-md grid-cols-3 rounded-xl bg-slate-100 p-1">
          {([['month', '月別'], ['week', '週別'], ['day', '日別']] as Array<[ShiftViewMode, string]>).map(([mode, label]) => <button key={mode} type="button" onClick={() => setViewMode(mode)} className={`min-h-10 rounded-lg text-xs font-black transition-colors ${viewMode === mode ? 'bg-slate-950 text-white shadow-sm' : 'text-slate-600'}`}>{label}</button>)}
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <button type="button" onClick={() => navigateView(-1)} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-300" aria-label="前へ"><ChevronLeft className="h-5 w-5" /></button>
          <div className="text-center"><strong className="block text-base text-slate-950">{periodLabel}</strong><span className="text-[10px] text-slate-500">{viewMode === 'week' ? '希望時間と勤務予定を1週間で確認します' : viewMode === 'month' ? '勤務予定と希望状態を月全体で確認します' : '7時から21時までの配置を表示します'}</span></div>
          <button type="button" onClick={() => navigateView(1)} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-300" aria-label="次へ"><ChevronRight className="h-5 w-5" /></button>
        </div>
      </div>

      {!periodRead.ready&&<OperationalPeriodStatus {...periodRead}/>}
      {!applyRead.ready&&<OperationalPeriodStatus {...applyRead}/>}
      {!monthRead.ready&&<OperationalPeriodStatus {...monthRead}/>}
      {periodRead.ready && monthRead.ready && pendingMonthRequests.length > 0 && onReviewShiftRequest && <section className="border-b border-amber-200 bg-amber-50/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-[10px] font-black text-amber-800">{month.replace('-', '年')}月・申請中 {pendingMonthRequests.length}件</p><p className="text-[9px] font-bold text-amber-700">承認する希望だけを選択してください。</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setSelectedRequestIds(pendingMonthRequests.map((request) => request.id))} className="min-h-9 rounded-lg border border-amber-300 bg-white px-3 text-[10px] font-black text-amber-900">すべて選択</button><button type="button" onClick={() => setSelectedRequestIds([])} className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-[10px] font-black text-slate-600">解除</button><button type="button" disabled={busy || selectedRequestIds.length === 0} onClick={() => void approveSelectedRequests()} className="min-h-9 rounded-lg bg-teal-700 px-4 text-[10px] font-black text-white disabled:opacity-40">選択した{selectedRequestIds.length}件を承認</button></div></div>
        <div className="ui-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">{pendingMonthRequests.map((request) => { const selected = selectedRequestIds.includes(request.id); return <label key={request.id} className={`flex min-w-max cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-[10px] font-bold ${selected ? 'border-teal-500 bg-teal-50 text-teal-950' : 'border-amber-200 bg-white text-slate-700'}`}><input type="checkbox" checked={selected} onChange={() => setSelectedRequestIds((current) => selected ? current.filter((id) => id !== request.id) : [...current, request.id])} className="h-4 w-4 accent-teal-600" /><span><strong className="block">{request.requestedDate.slice(5)}　{request.recorderName}</strong><span>{request.requestedStartTime || '－'}〜{request.requestedEndTime || '－'}</span></span></label>; })}</div>
      </section>}

      <div className="border-t border-slate-100 bg-slate-50/60 p-3" hidden={!periodRead.ready}>
        {viewMode === 'month' && <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white shadow-sm">
          <div style={{ minWidth: `${112 + dates.length * 30 + 54}px` }}>
            <div className="grid border-b border-slate-300 bg-slate-100" style={{ gridTemplateColumns: `112px repeat(${dates.length}, minmax(30px, 1fr)) 54px` }}>
              <div className="flex items-center px-2 text-[10px] font-black text-slate-700">日付</div>
              {dates.map((date) => { const weekday = new Date(`${date}T12:00:00`).getDay(); return <div key={date} className={`border-l border-slate-300 py-1 text-center text-[9px] font-black ${weekday === 0 ? 'bg-rose-50 text-rose-700' : weekday === 6 ? 'bg-sky-50 text-sky-700' : 'text-slate-700'}`}><span className="block">{Number(date.slice(8))}</span><span>{WEEKDAYS[weekday]}</span></div>; })}
              <div className="border-l border-slate-300" />
            </div>
            <div className="grid border-b border-sky-200 bg-sky-50" style={{ gridTemplateColumns: `112px repeat(${dates.length}, minmax(30px, 1fr)) 54px` }}>
              <div className="flex items-center px-2 py-1.5 text-[10px] font-black text-sky-900">利用人数</div>
              {dates.map((date) => <div key={date} className="flex items-center justify-center border-l border-sky-200 py-1.5 text-[10px] font-black text-sky-900" title={`${date}の基本利用曜日・追加利用・欠席を反映`}>{utilizationCountByDate.get(date) || 0}</div>)}
              <div className="border-l border-sky-200" />
            </div>
            <div className="grid border-b border-violet-200 bg-violet-50/70" style={{ gridTemplateColumns: `112px repeat(${dates.length}, minmax(30px, 1fr)) 54px` }}>
              <div className="flex items-center px-2 py-1 text-[9px] font-black text-violet-900" title="利用10名までは2名、10名を超える場合は5名または端数ごとに1名を加えた人数です。資格構成・常勤要件・配置時間帯は別途確認してください。">基準人数の目安</div>
              {dates.map((date) => <div key={date} className="flex items-center justify-center border-l border-violet-200 py-1 text-[10px] font-black text-violet-900" title={`${date}の利用人数から算出した配置確認の目安（資格・常勤・時間帯は別途確認）`}>{staffingBaselineByDate.get(date) || 0}</div>)}
              <div className="border-l border-violet-200" />
            </div>
            <div className="grid border-b border-amber-200 bg-amber-50/70" style={{ gridTemplateColumns: `112px repeat(${dates.length}, minmax(30px, 1fr)) 54px` }}>
              <div className="flex items-center px-2 py-1 text-[9px] font-black text-amber-900" title="基準人数に1名を加えた、加配状況を確認し始めるための目安です。加算の算定可否を自動判定するものではありません。">加配確認 +1</div>
              {dates.map((date) => { const baseline = staffingBaselineByDate.get(date) || 0; return <div key={date} className="flex items-center justify-center border-l border-amber-200 py-1 text-[10px] font-black text-amber-900" title="加配加算の算定可否は職種・勤務形態・提供時間などを別途確認してください">{baseline > 0 ? baseline + 1 : 0}</div>; })}
              <div className="border-l border-amber-200" />
            </div>
            <div className="grid border-b border-slate-300 bg-white" style={{ gridTemplateColumns: `112px repeat(${dates.length}, minmax(30px, 1fr)) 54px` }}>
              <div className="flex items-center px-2 py-1.5 text-[9px] font-black text-slate-800">配置予定</div>
              {dates.map((date) => {
                const baseline = staffingBaselineByDate.get(date) || 0;
                const scheduled = scheduledStaffCountByDate.get(date) || 0;
                const tone = baseline === 0
                  ? 'bg-slate-50 text-slate-500'
                  : scheduled < baseline
                    ? 'bg-rose-100 text-rose-800'
                    : scheduled === baseline
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-emerald-100 text-emerald-800';
                const state = baseline === 0 ? '利用予定なし' : scheduled < baseline ? `目安まであと${baseline - scheduled}名` : scheduled === baseline ? '基準人数の目安に到達' : '加配確認ラインに到達';
                return <div key={date} className={`flex items-center justify-center border-l border-slate-200 py-1.5 text-[10px] font-black ${tone}`} title={`${date} 配置予定${scheduled}名／${state}。勤務時間帯・資格構成は別途確認してください。`}>{scheduled}</div>;
              })}
              <div className="border-l border-slate-300" />
            </div>
            <div className="grid border-b border-slate-300 bg-white" style={{ gridTemplateColumns: `112px repeat(${dates.length}, minmax(30px, 1fr)) 54px` }}>
              <div className="flex items-center px-2 py-1.5 text-[10px] font-black text-slate-700">職員名</div>
              {dates.map((date) => <div key={date} className="border-l border-slate-200" />)}
              <div className="flex items-center justify-center border-l border-slate-300 text-center text-[9px] font-black text-slate-700">欠勤計</div>
            </div>
            {visibleProfiles.map((profile) => {
              const profileRecords = monthRecords.filter((record) => record.recorderProfileId === profile.id);
              const calendarLeaveDates = dates.filter((date) => Boolean(findStaffLeave(calendarEvents, profile.id, date)));
              const leaveDays = new Set([
                ...profileRecords.filter((record) => record.status === '欠勤').map((record) => record.date),
                ...calendarLeaveDates,
              ]).size;
              return <div key={profile.id} className="grid border-b border-slate-200 last:border-b-0" style={{ gridTemplateColumns: `112px repeat(${dates.length}, minmax(30px, 1fr)) 54px` }}>
                <div className="min-w-0 px-2 py-2"><strong className="block truncate text-[11px] text-slate-950">{profile.displayName}</strong><span className="text-[9px] text-slate-500">{profile.employmentType === 'part_time' ? 'パート' : '正職'}・{profileRecords.filter((record) => !NO_TIME_STATUSES.includes(record.status)).length}日</span></div>
                {dates.map((date) => {
                  const record = profileRecords.find((candidate) => candidate.date === date);
                  const request = monthRequests.find((candidate) => candidate.recorderProfileId === profile.id && candidate.requestedDate === date);
                  const leave = findStaffLeave(calendarEvents, profile.id, date);
                  const locked = isShiftLocked(record);
                  return <button key={date} type="button" aria-label={shiftCellName(profile, date, record, request, leave)} onClick={() => openShiftCell(profile, date, record, request)} className={`group relative min-h-11 border-l border-slate-200 text-[10px] font-black ${leave ? 'bg-rose-100 text-rose-800' : cellTone(record)} ${locked ? 'ring-1 ring-inset ring-slate-500' : ''} ${request && !leave ? requestRingTone(request.status) : ''}`} title={leave ? `${leave.title}（業務カレンダーで変更）` : [record ? `${record.status} ${record.scheduledStartTime || ''}〜${record.scheduledEndTime || ''}` : '未登録', request ? `希望 ${request.requestedStartTime || ''}〜${request.requestedEndTime || ''}（${request.status}）` : ''].filter(Boolean).join('／')}>{leave ? '休' : record ? monthCellLabel(record) : request ? requestStatusLabel(request.status) : '－'}{request && record && !leave && <span className={`absolute bottom-0.5 right-0.5 h-1.5 w-1.5 rounded-full ${requestDotTone(request.status)}`} />}{request && !leave && <span className="pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 z-30 hidden w-max -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-950 px-2 py-1.5 text-[10px] font-black text-white shadow-xl group-hover:block">希望 {request.requestedStartTime || '－'}〜{request.requestedEndTime || '－'}<span className="ml-1 text-slate-300">{request.status}</span></span>}</button>;
                })}
                <div className="flex items-center justify-center border-l border-slate-300 text-xs font-black text-slate-700">{leaveDays}</div>
              </div>;
            })}
          </div>
        </div>}

        {viewMode === 'day' && <OperationsDayTimeline date={dayDate} records={records} profiles={visibleProfiles} events={calendarEvents} childrenList={childrenList} plans={dailyChildPlans} requirements={dailyTransportRequirements} runs={transportRuns} requests={shiftRequests} onEditStaff={profile => openDay(profile, dayDate)} />}

        {viewMode === 'week' && <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white shadow-sm">
          <div className="min-w-[760px]">
            <div className="grid border-b border-slate-300 bg-slate-100" style={{ gridTemplateColumns: '120px repeat(7, minmax(88px, 1fr))' }}><div className="px-2 py-2 text-[10px] font-black text-slate-700">職員名</div>{weekDates.map((date) => { const weekday = new Date(`${date}T12:00:00`).getDay(); return <button key={date} type="button" onClick={() => { setDayDate(date); setViewMode('day'); }} className={`border-l border-slate-300 py-2 text-[10px] font-black ${weekday === 0 ? 'bg-rose-50 text-rose-700' : weekday === 6 ? 'bg-sky-50 text-sky-700' : 'text-slate-700'}`}>{Number(date.slice(5, 7))}/{Number(date.slice(8))}（{WEEKDAYS[weekday]}）</button>; })}</div>
            {visibleProfiles.map((profile) => <div key={profile.id} className="grid border-b border-slate-200 last:border-b-0" style={{ gridTemplateColumns: '120px repeat(7, minmax(88px, 1fr))' }}><div className="min-w-0 px-2 py-2"><strong className="block truncate text-[11px] text-slate-950">{profile.displayName}</strong><span className="text-[8px] text-slate-500">{profile.employmentType === 'part_time' ? 'パート' : '正職'}</span></div>{weekDates.map((date) => { const record = records.find((item) => item.recorderProfileId === profile.id && item.date === date); const request = shiftRequests.find((item) => item.recorderProfileId === profile.id && item.requestedDate === date); const leave = findStaffLeave(calendarEvents, profile.id, date); return <button key={date} type="button" aria-label={shiftCellName(profile, date, record, request, leave)} onClick={() => openShiftCell(profile, date, record, request)} className={`min-h-14 border-l border-slate-200 px-1 text-[9px] font-black ${leave ? 'bg-rose-100 text-rose-800' : cellTone(record)} ${request && !leave ? requestRingTone(request.status) : ''}`} title={leave ? `${leave.title}（業務カレンダーで変更）` : request ? `希望 ${request.requestedStartTime || '－'}〜${request.requestedEndTime || '－'}（${request.status}）` : undefined}><span className="block">{leave ? '休み' : record?.scheduledStartTime ? `${record.scheduledStartTime}〜${record.scheduledEndTime || '－'}` : record ? cellLabel(record) : '－'}</span>{request && !leave && <span className={`mt-1 block rounded px-1 py-0.5 ${requestBadgeTone(request.status)}`}>{requestStatusLabel(request.status)} {request.requestedStartTime || ''}〜{request.requestedEndTime || ''}</span>}</button>; })}</div>)}
          </div>
        </div>}
        {visibleProfiles.length === 0 && <p className="p-6 text-center text-sm text-slate-500">該当する職員がいません。</p>}
      </div>

      {dayForm && (
        <Modal title={dayForm.expected ? dayLocked ? '打刻済みのシフトを確認' : 'シフトを編集' : 'シフトを手動追加'} onClose={() => { if (!dayMutation.current) setDayForm(null); }}>
          {dayForm.expected ? <p className="rounded-xl bg-slate-50 p-3 text-sm font-bold">{dayForm.expected.recorderName} ／ {formatJapaneseDate(dayForm.date)}</p>
            : <><p className="text-sm text-slate-600">希望申請や勤務テンプレートを使わず、1日分のシフトを登録します。</p>
              <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-bold">職員<select value={dayForm.recorderProfileId} onChange={event => updateDayForm({ recorderProfileId: event.target.value })} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3"><option value="">選択してください</option>{activeProfiles.map(profile => <option key={profile.id} value={profile.id}>{profile.displayName}</option>)}</select></label>
                <label className="block text-sm font-bold">勤務日<input type="date" value={dayForm.date} onChange={event => updateDayForm({ date: event.target.value })} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3" /></label>
              </fieldset></>}
          {!editorRead.ready && <OperationalPeriodStatus {...editorRead} />}
          {!dayForm.expected && dayRecord && editorRead.ready && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <p>この職員・日付にはすでにシフトがあります。追加では上書きしません。</p>
            <button type="button" disabled={busy} onClick={() => { const profile = activeProfiles.find(row => row.id === dayForm.recorderProfileId); if (profile) openDay(profile, dayForm.date); }} className="mt-2 min-h-11 rounded-xl border border-amber-300 bg-white px-3 font-bold">既存のシフトを開く</button>
          </div>}
          {dayLeave && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">業務カレンダーに休みが登録されているため、この日のシフトは追加・変更できません。</p>}
          {dayChanged && !dayLocked && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">勤務予定が更新・削除されました。この画面では変更を保存せず、一覧から開き直してください。</p>}
          {dayForm.expected && dayLocked ? <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
            <p className="font-bold">打刻済みのため閲覧のみです。変更が必要な場合は打刻修正申請を使用してください。</p>
            <p className="mt-2">予定：{(dayRecord || dayForm.expected).scheduledStartTime || '未設定'} 〜 {(dayRecord || dayForm.expected).scheduledEndTime || '未設定'}</p>
            <p>状態：{(dayRecord || dayForm.expected).status}</p>
          </div> : <>
            <fieldset disabled={busy || dayChanged || Boolean(!dayForm.expected && dayRecord)} className="space-y-3">
              <label className="block text-sm font-bold">状態<select value={dayForm.status} onChange={event => updateDayForm({ status: event.target.value as AttendanceStatus })} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3">
                {!MANUAL_SHIFT_STATUSES.includes(dayForm.status) && <option>{dayForm.status}</option>}
                {MANUAL_SHIFT_STATUSES.map(status => <option key={status}>{status}</option>)}
              </select></label>
              {!NO_TIME_STATUSES.includes(dayForm.status) && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <label className="min-w-0 text-sm font-bold">開始時刻<input type="time" value={dayForm.startTime} onChange={event => updateDayForm({ startTime: event.target.value })} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-2" /></label>
                <label className="min-w-0 text-sm font-bold">終了時刻<input type="time" value={dayForm.endTime} onChange={event => updateDayForm({ endTime: event.target.value })} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-2" /></label>
                <label className="min-w-0 text-sm font-bold">休憩（分）<input type="number" min="0" max="480" step="1" value={dayForm.breakMinutes} onChange={event => updateDayForm({ breakMinutes: Number(event.target.value) })} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-2" /></label>
              </div>}
              <label className="block text-sm font-bold">備考<textarea value={dayForm.note} onChange={event => updateDayForm({ note: event.target.value })} className="mt-1 min-h-20 w-full rounded-xl border border-slate-300 p-3" /></label>
            </fieldset>
            {dayError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-800">{dayError}</p>}
            <div className={dayForm.expected && onDeleteRecord ? 'grid gap-2 sm:grid-cols-2' : ''}>
              <button type="button" disabled={busy || !editorRead.ready || dayChanged || Boolean(dayLeave || (!dayForm.expected && dayRecord))} onClick={() => void saveDay()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 font-black text-white disabled:opacity-50"><Save className="h-5 w-5" />{dayForm.expected ? '変更を保存' : 'シフトを登録'}</button>
              {dayForm.expected && onDeleteRecord && <button type="button" disabled={busy || dayChanged} onClick={() => void deleteDay()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 font-black text-rose-700 disabled:opacity-50"><Trash2 className="h-4 w-4" />シフトを削除</button>}
            </div>
          </>}
          {dayRequest && <button type="button" disabled={busy} onClick={() => { setDayForm(null); setReviewRequest(dayRequest); }} className="min-h-11 w-full rounded-xl border border-slate-300 text-sm font-bold text-slate-700">この日のシフト希望を確認（{requestStatusLabel(dayRequest.status)}）</button>}
        </Modal>
      )}
      {reviewRequest && (
        <Modal title="シフト希望を確認" onClose={() => setReviewRequest(null)}>
          <div className={`rounded-xl border p-3 ${requestPanelTone(reviewRequest.status)}`}><strong className="block text-sm">{reviewRequest.recorderName}／{reviewRequest.requestedDate}</strong><span className="mt-1 block text-sm font-black">希望 {reviewRequest.requestedStartTime || '－'}〜{reviewRequest.requestedEndTime || '－'}・{reviewRequest.status}</span>{reviewRequest.note && <p className="mt-2 text-xs">メモ：{reviewRequest.note}</p>}</div>
          {reviewRequest.status === '申請中' && onReviewShiftRequest && <div className="grid grid-cols-2 gap-2"><button type="button" onClick={async () => { await onReviewShiftRequest(reviewRequest, true); setReviewRequest(null); }} className="min-h-12 rounded-xl bg-teal-600 font-black text-white">承認</button><button type="button" onClick={async () => { await onReviewShiftRequest(reviewRequest, false); setReviewRequest(null); }} className="min-h-12 rounded-xl border border-rose-300 font-black text-rose-700">却下</button></div>}
          {reviewRequest.status !== '申請中' && onDeleteShiftRequest && activeProfiles.find((profile) => profile.id === reviewRequest.recorderProfileId)?.employmentType === 'part_time' && <button type="button" disabled={busy} onClick={() => void deleteReviewedRequest()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 font-black text-rose-700 disabled:opacity-50"><Trash2 className="h-4 w-4" />{reviewRequest.status}済み希望を削除</button>}
          <button type="button" onClick={() => { const profile = activeProfiles.find((item) => item.id === reviewRequest.recorderProfileId); const date = reviewRequest.requestedDate; setReviewRequest(null); if (profile) openDay(profile, date); }} className="min-h-11 w-full rounded-xl border border-slate-300 font-black text-slate-700">この日のシフトを開く</button>
        </Modal>
      )}
    </section>
  );
};

const Modal = ({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) => (
  <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/55 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title} onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
    <div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white p-4 shadow-2xl sm:rounded-2xl">
      <div className="mb-4 flex items-center justify-between"><h3 className="text-lg font-black">{title}</h3><button type="button" aria-label="閉じる" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full bg-slate-100"><X className="h-5 w-5" /></button></div>
      <div className="space-y-4">{children}</div>
    </div>
  </div>
);

function findStaffLeave(events: CalendarEvent[], recorderProfileId: string, date: string) {
  return events.find((event) => event.eventType === '職員休み'
    && event.recorderProfileIds.includes(recorderProfileId)
    && event.date <= date
    && (event.endDate || event.date) >= date);
}

function getMonthDates(month: string) {
  const [year, monthNumber] = month.split('-').map(Number);
  const lastDay = new Date(year, monthNumber, 0).getDate();
  return Array.from({ length: lastDay }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`);
}

function shiftCellName(profile: RecorderProfile, date: string, record?: AttendanceRecord, request?: StaffShiftRequest, leave?: CalendarEvent) {
  return `${profile.displayName} ${date}：${record ? isShiftLocked(record) ? '打刻済みのシフトを確認' : 'シフトを編集' : leave ? '休みを確認' : request ? 'シフト希望を確認' : '未登録のシフトを追加'}`;
}

function moveMonth(month: string, amount: number) {
  const [year, monthNumber] = month.split('-').map(Number);
  const date = new Date(year, monthNumber - 1 + amount, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function moveDate(date: string, amount: number) {
  const next = new Date(`${date}T12:00:00`);
  next.setDate(next.getDate() + amount);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}

function getWeekStart(date: string) {
  const value = new Date(`${date}T12:00:00`);
  const offset = value.getDay() === 0 ? -6 : 1 - value.getDay();
  value.setDate(value.getDate() + offset);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}

function requestStatusLabel(status: StaffShiftRequest['status']) {
  return status === '承認' ? '承認済' : status;
}

function requestRingTone(status: StaffShiftRequest['status']) {
  if (status === '承認') return 'ring-2 ring-inset ring-emerald-500';
  if (status === '却下') return 'ring-2 ring-inset ring-rose-400';
  return 'ring-2 ring-inset ring-violet-500';
}

function requestDotTone(status: StaffShiftRequest['status']) {
  return status === '承認' ? 'bg-emerald-600' : status === '却下' ? 'bg-rose-600' : 'bg-violet-600';
}

function requestBadgeTone(status: StaffShiftRequest['status']) {
  return status === '承認' ? 'bg-emerald-100 text-emerald-900' : status === '却下' ? 'bg-rose-100 text-rose-900' : 'bg-violet-100 text-violet-900';
}

function requestPanelTone(status: StaffShiftRequest['status']) {
  return status === '承認' ? 'border-emerald-200 bg-emerald-50 text-emerald-950' : status === '却下' ? 'border-rose-200 bg-rose-50 text-rose-950' : 'border-violet-200 bg-violet-50 text-violet-950';
}

function formatJapaneseDate(date: string) {
  const value = new Date(`${date}T12:00:00`);
  return `${value.getFullYear()}年${value.getMonth() + 1}月${value.getDate()}日（${WEEKDAYS[value.getDay()]}）`;
}

function monthCellLabel(record?: AttendanceRecord) {
  if (!record) return '－';
  if (record.status === '公休') return '休';
  if (record.status === '有給') return '有';
  if (record.status === '特別休暇') return '特';
  if (record.status === '欠勤') return '欠';
  if (record.status === '研修') return '研';
  if (record.status === '遅刻') return '遅';
  if (record.status === '早退') return '早';
  return '○';
}


function cellLabel(record?: AttendanceRecord) {
  if (!record) return '－';
  if (record.status === '公休') return '休';
  if (record.status === '有給') return '有';
  if (record.status === '特別休暇') return '特';
  if (record.status === '欠勤') return '欠';
  if (record.status === '研修') return '研';
  return record.scheduledStartTime || record.status.slice(0, 1);
}

function cellTone(record?: AttendanceRecord) {
  if (!record) return 'text-slate-300 hover:bg-slate-50';
  if (record.status === '公休') return 'bg-amber-50 text-amber-800 hover:bg-amber-100';
  if (record.status === '有給') return 'bg-sky-100 text-sky-800 hover:bg-sky-200';
  if (record.status === '特別休暇') return 'bg-violet-100 text-violet-800 hover:bg-violet-200';
  if (record.status === '欠勤') return 'bg-rose-100 text-rose-800 hover:bg-rose-200';
  if (record.status === '研修') return 'bg-indigo-100 text-indigo-800 hover:bg-indigo-200';
  return 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100';
}

function createUuid() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `shift-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
