import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from 'date-fns';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Link2,
  Lock,
  LogIn,
  LogOut,
  MoreVertical,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Table2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import medicalHeroBg from './assets/images/hti_medical_hero_bg_1798793291945.jpg';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_CLINIC_DOCTORS,
  DEFAULT_CLINIC_SETTINGS,
  DEFAULT_NOTIFY_PHONE,
  SURGEON_COLORS,
  SURGEON_COLOR_KEYS,
  type AppSection,
  type CalendarMode,
  type ClinicSettings,
  type PublicSlot,
  type StaffMember,
  type StaffRole,
  type Surgeon,
  type SurgeonColorKey,
  type SurgeonKind,
  type Surgery,
} from './types/clinic';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  testConnection,
} from './lib/firebase';
import {
  buildConflictMap,
  buildSurgeryNotificationMessage,
  formatDuration,
  formatProcedureDisplay,
  formatTimeRange,
  getAllDoctorProcedureSplits,
  getSurgeryAssignedDoctorNames,
  getTwoHourReminderTime,
  normalizeEmail,
  type NotifyEventType,
} from './lib/validation';
import { areDeviceAlertsEnabled, showDeviceNotification } from './lib/notifications';
import { exportSurgeriesExcel } from './lib/exportExcel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandLogo } from './components/LoginScreen';
import { CalendarViews } from './components/CalendarViews';
import { SurgeryModal, type SurgeryFormPayload } from './components/SurgeryModal';
import { SurgeryDetailsModal } from './components/SurgeryDetailsModal';
import { NotifyModal } from './components/NotifyModal';
import { DoctorStatsModal } from './components/DoctorStatsModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { PatientLookupModal } from './components/PatientLookupModal';
import { ScheduleLedger } from './components/ScheduleLedger';
import { SurgeonsView } from './components/SurgeonsView';
import { TeamAccessView } from './components/TeamAccessView';
import { SettingsView } from './components/SettingsView';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { TomorrowNotifications } from './components/TomorrowNotifications';
import { ToastContainer, type AppToast } from './components/ToastContainer';
import { LoginModal } from './components/LoginModal';
import { DateJumpPicker } from './components/DateJumpPicker';

interface PrefillPatient {
  name: string;
  phone: string;
  country: string;
  referredBy: string;
  mrNumber?: string;
}

function isDemoRecord(id: string, referredBy?: string): boolean {
  return id.startsWith('demo-2026-12-30-') || referredBy === 'Demo Preview';
}

function fixDoctorSpelling(value: string): string {
  return value.replace(/\bMomin\b/gi, 'Mohmand');
}

function slotToCalendarEntry(slot: PublicSlot): Surgery {
  const procLabel = formatProcedureDisplay(slot.procedureType, slot.procedureOther || '');
  return {
    id: slot.id,
    surgeryDate: slot.surgeryDate,
    startTime: slot.startTime,
    durationMinutes: slot.durationMinutes,
    surgeonName: fixDoctorSpelling(slot.surgeonName),
    procedureType: slot.procedureType,
    procedureOther: slot.procedureOther || '',
    doctorProcedures: slot.doctorProcedures || [],
    status: slot.status,
    cardColor: slot.cardColor || '',
    patientName: procLabel,
    patientPhone: '',
    patientPhoneCountry: 'PK',
    referredBy: '',
    assistantName: '',
    graftCount: typeof slot.graftCount === 'number' ? slot.graftCount : 0,
    ratePerGraft: 0,
    totalCharges: 0,
    advancePayment: 0,
    remainingBalance: 0,
    remarks: '',
    createdByUid: '',
    createdByEmail: '',
    updatedByEmail: '',
  };
}

function ClinicApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authRefreshKey, setAuthRefreshKey] = useState(0);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  const [roleLoading, setRoleLoading] = useState(false);
  const [myStaffRecord, setMyStaffRecord] = useState<StaffMember | null>(null);
  const [accessChecked, setAccessChecked] = useState(false);

  const [section, setSection] = useState<AppSection>('calendar');
  const [calendarMode, setCalendarMode] = useState<CalendarMode>('day');
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
  const [calendarSurgeonFilter, setCalendarSurgeonFilter] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [doctorDropdownOpen, setDoctorDropdownOpen] = useState(false);
  const doctorDropdownRef = useRef<HTMLDivElement>(null);

  const [publicSlots, setPublicSlots] = useState<PublicSlot[]>([]);
  const [surgeries, setSurgeries] = useState<Surgery[]>([]);
  const [surgeons, setSurgeons] = useState<Surgeon[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [settings, setSettings] = useState<ClinicSettings>(DEFAULT_CLINIC_SETTINGS);
  const [dataLoading, setDataLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSurgery, setEditingSurgery] = useState<Surgery | null>(null);
  const [modalInitialDate, setModalInitialDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [modalInitialTime, setModalInitialTime] = useState<string | undefined>('09:00');
  const [prefillPatient, setPrefillPatient] = useState<PrefillPatient | null>(null);
  const [savingSurgery, setSavingSurgery] = useState(false);
  const demoCleanupAttemptedRef = useRef(false);
  const publicSlotsSyncAttemptedRef = useRef(false);
  const publicSlotsLoadedRef = useRef(false);
  const seenPublicSlotIdsRef = useRef<Set<string>>(new Set());
  const surgeriesLoadedRef = useRef(false);
  const seenSurgeryIdsRef = useRef<Set<string>>(new Set());
  const [legendColorPickerId, setLegendColorPickerId] = useState<string | null>(null);
  const [doctorColorOverrides, setDoctorColorOverrides] = useState<Record<string, SurgeonColorKey>>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('hti-doctor-color-overrides') : null;
      return raw ? (JSON.parse(raw) as Record<string, SurgeonColorKey>) : {};
    } catch {
      return {};
    }
  });

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [detailsSurgery, setDetailsSurgery] = useState<Surgery | null>(null);
  const [notifyState, setNotifyState] = useState<{
    surgery: Surgery;
    eventType: NotifyEventType;
    autoSendNote?: string | null;
  } | null>(null);
  const [doctorStatsOpen, setDoctorStatsOpen] = useState(false);
  const [statsInitialDoctor, setStatsInitialDoctor] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [toasts, setToasts] = useState<AppToast[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<AppToast, 'id'> & { id?: string }) => {
    const id = toast.id || `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => {
      const filtered = prev.filter((item) => item.id !== id);
      return [{ ...toast, id }, ...filtered].slice(0, 4);
    });
  }, []);

  const showToast = useCallback(
    (message: string, tone: 'info' | 'warning' = 'info') => {
      pushToast({
        variant: tone === 'warning' ? 'warning' : 'success',
        title: tone === 'warning' ? 'Notice' : 'HTI Calendar',
        message,
        timeLabel: 'Just now',
        durationMs: 4200,
      });
    },
    [pushToast]
  );

  const pushAppointmentToast = useCallback(
    (surgery: Surgery, eventType: 'booked' | 'updated' | 'rescheduled') => {
      const doctorsLine = getAllDoctorProcedureSplits(surgery)
        .map((d) => `${d.procedure} — ${d.surgeonName}`)
        .join('\n');
      const procTitle = `${formatProcedureDisplay(surgery.procedureType, surgery.procedureOther)}${
        surgery.graftCount > 0 ? ` · ${surgery.graftCount.toLocaleString()} grafts` : ''
      }`;
      const alertTime = getTwoHourReminderTime(surgery.startTime);
      const title =
        eventType === 'booked'
          ? 'Appointment Booked'
          : eventType === 'rescheduled'
          ? 'Appointment Rescheduled'
          : 'Appointment Updated';
      pushToast({
        id: `appt-${surgery.id}-${eventType}`,
        variant: eventType === 'booked' ? 'success' : 'info',
        title,
        message: `${surgery.patientName}${surgery.mrNumber ? ` (MR ${surgery.mrNumber})` : ''}\n${procTitle}\n${surgery.surgeryDate} · ${formatTimeRange(surgery.startTime, surgery.durationMinutes)}${doctorsLine ? `\n${doctorsLine}` : ''}`,
        meta: alertTime ? `2-hour reminder set for ${alertTime}` : undefined,
        timeLabel: 'Just now',
        durationMs: 8500,
        actionLabel: 'Notify',
        onAction: () =>
          setNotifyState({
            surgery,
            eventType: eventType === 'booked' ? 'booked' : 'updated',
          }),
        secondaryActionLabel: 'View',
        onSecondaryAction: () => setDetailsSurgery(surgery),
      });
    },
    [pushToast]
  );

  useEffect(() => {
    testConnection();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [menuOpen]);

  useEffect(() => {
    if (!doctorDropdownOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (doctorDropdownRef.current && !doctorDropdownRef.current.contains(e.target as Node)) {
        setDoctorDropdownOpen(false);
        setLegendColorPickerId(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDoctorDropdownOpen(false);
        setLegendColorPickerId(null);
      }
    };
    document.addEventListener('mousedown', handleClick);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      window.removeEventListener('keydown', handleKey);
    };
  }, [doctorDropdownOpen]);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setMyStaffRecord(null);
        setAccessChecked(true);
        setSurgeries([]);
        setSurgeons([]);
        setStaffList([]);
        setSection('calendar');
      }
    });
    return unsubscribe;
  }, []);

  const userEmail = user?.email ? normalizeEmail(user.email) : '';
  const isVerifiedBootstrappedAdmin =
    Boolean(user?.emailVerified) && userEmail === BOOTSTRAPPED_ADMIN_EMAIL;
  const isPrimaryAdmin = isVerifiedBootstrappedAdmin;

  // Resolve staff access for signed-in user — immediately sign out unauthorized accounts
  useEffect(() => {
    if (!authReady || !user || !userEmail) return;

    if (!user.emailVerified) {
      if (userEmail !== BOOTSTRAPPED_ADMIN_EMAIL) {
        setMyStaffRecord(null);
        setRoleLoading(false);
        setAccessChecked(true);
        void signOut(auth);
        showToast(
          `Access denied. Only ${BOOTSTRAPPED_ADMIN_EMAIL} or approved staff can log in.`,
          'warning'
        );
        return;
      }
      setMyStaffRecord(null);
      setRoleLoading(false);
      setAccessChecked(true);
      return;
    }

    let cancelled = false;
    setRoleLoading(true);
    setAccessChecked(false);

    const resolveAccess = async () => {
      const staffDocRef = doc(db, 'staff', userEmail);
      try {
        const snap = await getDoc(staffDocRef);
        if (cancelled) return;

        if (snap.exists()) {
          const data = snap.data() as StaffMember;
          if (data.active || isVerifiedBootstrappedAdmin) {
            setMyStaffRecord(data);
          } else {
            setMyStaffRecord(null);
            await signOut(auth);
            showToast(
              `Access revoked for ${userEmail}. Contact ${BOOTSTRAPPED_ADMIN_EMAIL}.`,
              'warning'
            );
          }
        } else if (isVerifiedBootstrappedAdmin) {
          const payload: StaffMember = {
            email: userEmail,
            name: user.displayName || 'Clinic Administrator',
            role: 'admin',
            active: true,
            addedByEmail: userEmail,
          };
          await setDoc(staffDocRef, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (!cancelled) setMyStaffRecord(payload);
        } else {
          setMyStaffRecord(null);
          await signOut(auth);
          showToast(
            `Access denied for ${userEmail}. Only ${BOOTSTRAPPED_ADMIN_EMAIL} or approved staff can sign in.`,
            'warning'
          );
        }
      } catch (error) {
        if (!cancelled) {
          if (isVerifiedBootstrappedAdmin) {
            setMyStaffRecord({
              email: userEmail,
              name: user.displayName || 'Clinic Administrator',
              role: 'admin',
              active: true,
              addedByEmail: userEmail,
            });
          } else {
            setMyStaffRecord(null);
            await signOut(auth);
            showToast(
              `Access denied. Only ${BOOTSTRAPPED_ADMIN_EMAIL} or approved staff can sign in.`,
              'warning'
            );
          }
        }
      } finally {
        if (!cancelled) {
          setRoleLoading(false);
          setAccessChecked(true);
        }
      }
    };

    resolveAccess();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, userEmail, isVerifiedBootstrappedAdmin, authRefreshKey, showToast]);

  const effectiveRole: StaffRole | null = isVerifiedBootstrappedAdmin
    ? 'admin'
    : myStaffRecord?.active
    ? myStaffRecord.role
    : null;

  const isAuthorized = effectiveRole !== null;
  const isAdmin = effectiveRole === 'admin';
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'editor';
  const isVisitorMode = !isAuthorized;

  // Non-PII publicSlots listener (runs immediately for ALL visitors without login!)
  useEffect(() => {
    if (!authReady || isAuthorized) return;
    setDataLoading(true);
    publicSlotsLoadedRef.current = false;
    seenPublicSlotIdsRef.current = new Set();

    const q = query(collection(db, 'publicSlots'), orderBy('surgeryDate', 'desc'), limit(1000));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const nextSlots = snap.docs.map((d) => ({
          ...(d.data() as Omit<PublicSlot, 'id'>),
          id: d.id,
        }));
        setPublicSlots(nextSlots);
        setDataLoading(false);

        if (!publicSlotsLoadedRef.current) {
          seenPublicSlotIdsRef.current = new Set(nextSlots.map((s) => s.id));
          publicSlotsLoadedRef.current = true;
          return;
        }

        for (const change of snap.docChanges()) {
          if (change.type !== 'added') continue;
          const slotId = change.doc.id;
          if (seenPublicSlotIdsRef.current.has(slotId) || isDemoRecord(slotId)) continue;
          seenPublicSlotIdsRef.current.add(slotId);
          const slotData = { ...(change.doc.data() as Omit<PublicSlot, 'id'>), id: slotId };
          if (slotData.status === 'Cancelled') continue;

          const entry = slotToCalendarEntry(slotData);
          const procTitle = `${formatProcedureDisplay(entry.procedureType, entry.procedureOther)}${
            entry.graftCount > 0 ? ` · ${entry.graftCount.toLocaleString()} grafts` : ''
          }`;
          const doctorsLine = getAllDoctorProcedureSplits(entry)
            .map((d) => `${d.procedure} — ${d.surgeonName}`)
            .join('\n');
          const alertTime = getTwoHourReminderTime(entry.startTime);

          pushToast({
            id: `live-slot-${slotId}`,
            variant: 'info',
            title: 'New Surgery Booked',
            message: `${procTitle}\n${entry.surgeryDate} · ${formatTimeRange(entry.startTime, entry.durationMinutes)}${doctorsLine ? `\n${doctorsLine}` : ''}`,
            meta: alertTime ? `2-hour reminder at ${alertTime}` : undefined,
            timeLabel: 'Just now',
            durationMs: 9000,
            secondaryActionLabel: 'View',
            onSecondaryAction: () => setDetailsSurgery(entry),
          });

          if (areDeviceAlertsEnabled()) {
            void showDeviceNotification(`New Surgery: ${procTitle}`, {
              body: `${entry.surgeryDate} · ${formatTimeRange(entry.startTime, entry.durationMinutes)}`,
              tag: `hti-new-${slotId}`,
            });
          }
        }
      },
      (error) => {
        setDataLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'publicSlots');
      }
    );
    return unsub;
  }, [authReady, isAuthorized, pushToast]);

  // Authorized staff full listeners
  useEffect(() => {
    if (!authReady || !user || !isAuthorized) return;
    setDataLoading(true);
    surgeriesLoadedRef.current = false;
    seenSurgeryIdsRef.current = new Set();

    const surgeriesQuery = query(
      collection(db, 'surgeries'),
      orderBy('surgeryDate', 'desc'),
      limit(1000)
    );
    const unsubSurgeries = onSnapshot(
      surgeriesQuery,
      (snap) => {
        const nextList = snap.docs.map((d) => ({
          ...(d.data() as Omit<Surgery, 'id'>),
          id: d.id,
        }));
        setSurgeries(nextList);
        setDataLoading(false);

        if (!surgeriesLoadedRef.current) {
          seenSurgeryIdsRef.current = new Set(nextList.map((s) => s.id));
          surgeriesLoadedRef.current = true;
          return;
        }

        for (const change of snap.docChanges()) {
          if (change.type !== 'added') continue;
          const id = change.doc.id;
          if (seenSurgeryIdsRef.current.has(id)) continue;
          seenSurgeryIdsRef.current.add(id);
          const s = { ...(change.doc.data() as Omit<Surgery, 'id'>), id };
          if (isDemoRecord(s.id, s.referredBy) || s.status === 'Cancelled') continue;

          const procTitle = `${formatProcedureDisplay(s.procedureType, s.procedureOther)}${
            s.graftCount > 0 ? ` · ${s.graftCount.toLocaleString()} grafts` : ''
          }`;
          const doctorsLine = getAllDoctorProcedureSplits(s)
            .map((d) => `${d.procedure} — ${d.surgeonName}`)
            .join('\n');
          const alertTime = getTwoHourReminderTime(s.startTime);

          pushToast({
            id: `appt-${s.id}-booked`,
            variant: 'success',
            title: 'New Surgery Booked',
            message: `${s.patientName}${s.mrNumber ? ` (MR ${s.mrNumber})` : ''}\n${procTitle}\n${s.surgeryDate} · ${formatTimeRange(s.startTime, s.durationMinutes)}${doctorsLine ? `\n${doctorsLine}` : ''}`,
            meta: alertTime ? `2-hour reminder set for ${alertTime}` : undefined,
            timeLabel: 'Just now',
            durationMs: 10000,
            actionLabel: 'Notify',
            onAction: () => setNotifyState({ surgery: s, eventType: 'booked' }),
            secondaryActionLabel: 'View',
            onSecondaryAction: () => setDetailsSurgery(s),
          });

          if (areDeviceAlertsEnabled()) {
            void showDeviceNotification(`New Surgery: ${s.patientName}`, {
              body: `${procTitle} · ${s.surgeryDate} · ${formatTimeRange(s.startTime, s.durationMinutes)}`,
              tag: `hti-new-${s.id}`,
            });
          }
        }
      },
      (error) => {
        setDataLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'surgeries');
      }
    );

    const surgeonsQuery = query(collection(db, 'surgeons'), orderBy('name', 'asc'), limit(100));
    const unsubSurgeons = onSnapshot(
      surgeonsQuery,
      (snap) => {
        setSurgeons(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<Surgeon, 'id'>),
            id: d.id,
          }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'surgeons')
    );

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'clinic'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<ClinicSettings>;
          setSettings({
            ...DEFAULT_CLINIC_SETTINGS,
            ...data,
            adminNotifyPhone1:
              data.adminNotifyPhone1 !== undefined
                ? data.adminNotifyPhone1
                : DEFAULT_NOTIFY_PHONE,
            adminNotifyPhone2:
              data.adminNotifyPhone2 !== undefined
                ? data.adminNotifyPhone2
                : DEFAULT_NOTIFY_PHONE,
          });
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, 'settings/clinic')
    );

    return () => {
      unsubSurgeries();
      unsubSurgeons();
      unsubSettings();
    };
  }, [authReady, user, isAuthorized]);

  // Primary Admin-only (hticalendar20@gmail.com) staff list listener
  useEffect(() => {
    if (!authReady || !user || !isPrimaryAdmin) {
      setStaffList([]);
      return;
    }
    const staffQuery = query(collection(db, 'staff'), orderBy('email', 'asc'), limit(100));
    const unsub = onSnapshot(
      staffQuery,
      (snap) => setStaffList(snap.docs.map((d) => d.data() as StaffMember)),
      (error) => handleFirestoreError(error, OperationType.LIST, 'staff')
    );
    return unsub;
  }, [authReady, user, isPrimaryAdmin]);

  // Automatically correct any previously saved "Momin" records to "Mohmand" across Firestore
  const mohmandAttemptedRef = useRef<Set<string>>(new Set());
  const mohmandRunningRef = useRef(false);
  useEffect(() => {
    if (!authReady || !user || !isAdmin || !userEmail || dataLoading) return;
    if (mohmandRunningRef.current) return;

    const mominRegex = /\bMomin\b/i;
    const surgeonsToFix = surgeons.filter(
      (s) => mominRegex.test(s.name) && !mohmandAttemptedRef.current.has(`surgeon:${s.id}`)
    );
    const surgeriesToFix = surgeries.filter(
      (s) =>
        (mominRegex.test(s.surgeonName) ||
          mominRegex.test(s.assistantName || '') ||
          mominRegex.test(s.remarks || '')) &&
        !mohmandAttemptedRef.current.has(`surgery:${s.id}`)
    );

    if (surgeonsToFix.length === 0 && surgeriesToFix.length === 0) return;
    mohmandRunningRef.current = true;
    for (const sg of surgeonsToFix) mohmandAttemptedRef.current.add(`surgeon:${sg.id}`);
    for (const s of surgeriesToFix) mohmandAttemptedRef.current.add(`surgery:${s.id}`);

    const runMigration = async () => {
      try {
        const batch = writeBatch(db);
        const existingCleanNames = new Set(
          surgeons
            .filter((s) => !mominRegex.test(s.name))
            .map((s) => s.name.trim().toLowerCase())
        );

        let ops = 0;
        let updatedCount = 0;

        for (const sg of surgeonsToFix) {
          if (ops >= 440) break;
          const nextName = fixDoctorSpelling(sg.name).slice(0, 100);
          const norm = nextName.trim().toLowerCase();
          if (existingCleanNames.has(norm)) {
            batch.delete(doc(db, 'surgeons', sg.id));
          } else {
            batch.update(doc(db, 'surgeons', sg.id), {
              name: nextName,
              updatedAt: serverTimestamp(),
            });
            existingCleanNames.add(norm);
          }
          ops += 1;
          updatedCount += 1;
        }

        for (const s of surgeriesToFix) {
          if (ops >= 438) break;
          const nextSurgeon = fixDoctorSpelling(s.surgeonName).slice(0, 120);
          const nextAssistant = fixDoctorSpelling(s.assistantName || '').slice(0, 120);
          const nextRemarks = fixDoctorSpelling(s.remarks || '').slice(0, 2000);
          batch.update(doc(db, 'surgeries', s.id), {
            surgeonName: nextSurgeon,
            assistantName: nextAssistant,
            remarks: nextRemarks,
            updatedByEmail: userEmail,
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'publicSlots', s.id), {
            surgeryDate: s.surgeryDate,
            startTime: s.startTime,
            durationMinutes: s.durationMinutes,
            surgeonName: nextSurgeon,
            procedureType: s.procedureType,
            procedureOther: (s.procedureOther || '').slice(0, 160),
            graftCount: Math.max(0, Math.min(50000, Number(s.graftCount) || 0)),
            doctorProcedures: s.doctorProcedures || [],
            status: s.status,
            cardColor: s.cardColor || '',
            updatedAt: serverTimestamp(),
          });
          ops += 2;
          updatedCount += 1;
        }

        if (ops > 0) {
          await batch.commit();
          showToast(`Updated ${updatedCount} saved records: Momin → Mohmand`);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'surgeries');
      } finally {
        mohmandRunningRef.current = false;
      }
    };

    runMigration();
  }, [authReady, user, isAdmin, userEmail, dataLoading, surgeons, surgeries, showToast]);

  // Automatically mirror any missing or outdated real surgeries into non-PII publicSlots once per Admin session
  useEffect(() => {
    if (!authReady || !user || !isAdmin || dataLoading) return;
    if (publicSlotsSyncAttemptedRef.current) return;
    const realSurgeries = surgeries.filter((s) => !isDemoRecord(s.id, s.referredBy));
    if (realSurgeries.length === 0) return;

    publicSlotsSyncAttemptedRef.current = true;
    const autoSyncPublicSlots = async () => {
      try {
        const snap = await getDocs(query(collection(db, 'publicSlots'), limit(1000)));
        const existingMap = new Map<string, PublicSlot>();
        for (const d of snap.docs) {
          existingMap.set(d.id, { ...(d.data() as Omit<PublicSlot, 'id'>), id: d.id });
        }

        const toSync = realSurgeries.filter((s) => {
          const cur = existingMap.get(s.id);
          if (!cur) return true;
          const curSplit = JSON.stringify(cur.doctorProcedures || []);
          const nextSplit = JSON.stringify(s.doctorProcedures || []);
          return (
            cur.surgeryDate !== s.surgeryDate ||
            cur.startTime !== s.startTime ||
            cur.durationMinutes !== s.durationMinutes ||
            cur.surgeonName !== fixDoctorSpelling(s.surgeonName) ||
            cur.procedureType !== s.procedureType ||
            (cur.procedureOther || '') !== (s.procedureOther || '') ||
            (Number(cur.graftCount) || 0) !== (Number(s.graftCount) || 0) ||
            cur.status !== s.status ||
            (cur.cardColor || '') !== (s.cardColor || '') ||
            curSplit !== nextSplit
          );
        });

        if (toSync.length === 0) return;
        const batch = writeBatch(db);
        for (const s of toSync.slice(0, 400)) {
          batch.set(doc(db, 'publicSlots', s.id), {
            surgeryDate: s.surgeryDate,
            startTime: s.startTime,
            durationMinutes: s.durationMinutes,
            surgeonName: fixDoctorSpelling(s.surgeonName),
            procedureType: s.procedureType,
            procedureOther: (s.procedureOther || '').slice(0, 160),
            graftCount: Math.max(0, Math.min(50000, Number(s.graftCount) || 0)),
            doctorProcedures: s.doctorProcedures || [],
            status: s.status,
            cardColor: s.cardColor || '',
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        showToast(`Synced ${Math.min(toSync.length, 400)} surgeries for public view`);
      } catch (error) {
        publicSlotsSyncAttemptedRef.current = false;
        handleFirestoreError(error, OperationType.WRITE, 'publicSlots');
      }
    };
    void autoSyncPublicSlots();
  }, [authReady, user, isAdmin, dataLoading, surgeries, showToast]);

  // One-time sync helper for Admin: ensure existing surgeries have publicSlots projections
  const handleSyncPublicSlots = useCallback(async () => {
    if (!isAdmin || surgeries.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const s of surgeries.filter((x) => !isDemoRecord(x.id, x.referredBy)).slice(0, 400)) {
        batch.set(doc(db, 'publicSlots', s.id), {
          surgeryDate: s.surgeryDate,
          startTime: s.startTime,
          durationMinutes: s.durationMinutes,
          surgeonName: fixDoctorSpelling(s.surgeonName),
          procedureType: s.procedureType,
          procedureOther: (s.procedureOther || '').slice(0, 160),
          graftCount: Math.max(0, Math.min(50000, Number(s.graftCount) || 0)),
          doctorProcedures: s.doctorProcedures || [],
          status: s.status,
          cardColor: s.cardColor || '',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast('Visitor calendar slots synced');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'publicSlots');
    }
  }, [isAdmin, surgeries, showToast]);

  const handleRefreshSchedule = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      if (isAuthorized && user) {
        const [surgSnap, sgSnap] = await Promise.all([
          getDocsFromServer(
            query(collection(db, 'surgeries'), orderBy('surgeryDate', 'desc'), limit(1000))
          ),
          getDocsFromServer(query(collection(db, 'surgeons'), orderBy('name', 'asc'), limit(100))),
        ]);
        setSurgeries(
          surgSnap.docs.map((d) => ({
            ...(d.data() as Omit<Surgery, 'id'>),
            id: d.id,
          }))
        );
        setSurgeons(
          sgSnap.docs.map((d) => ({
            ...(d.data() as Omit<Surgeon, 'id'>),
            id: d.id,
          }))
        );
      } else {
        const slotSnap = await getDocsFromServer(
          query(collection(db, 'publicSlots'), orderBy('surgeryDate', 'desc'), limit(1000))
        );
        setPublicSlots(
          slotSnap.docs.map((d) => ({
            ...(d.data() as Omit<PublicSlot, 'id'>),
            id: d.id,
          }))
        );
      }
      showToast('Schedule refreshed');
    } catch {
      showToast('Could not refresh — check internet connection', 'warning');
    } finally {
      setTimeout(() => setRefreshing(false), 350);
    }
  }, [refreshing, isAuthorized, user, showToast]);

  const calendarEntries = useMemo(() => {
    if (isAuthorized) return surgeries.filter((s) => !isDemoRecord(s.id, s.referredBy));
    return publicSlots
      .filter((slot) => !isDemoRecord(slot.id))
      .map(slotToCalendarEntry);
  }, [isAuthorized, surgeries, publicSlots]);

  const handleCopyWebsiteLink = useCallback(async () => {
    const rawOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const liveUrl = 'https://hticalendar.vercel.app';
    const url =
      !rawOrigin || rawOrigin.includes('//ais-dev-') || rawOrigin.includes('//ais-pre-')
        ? liveUrl
        : rawOrigin;
    if (!url) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const input = document.createElement('input');
        input.value = url;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      showToast('Website link copied');
    } catch {
      showToast(url, 'info');
    }
  }, [showToast]);

  const conflictMap = useMemo(() => buildConflictMap(calendarEntries), [calendarEntries]);

  const visibleCalendarEntries = useMemo(() => {
    if (!calendarSurgeonFilter) return calendarEntries;
    const target = calendarSurgeonFilter.trim().toLowerCase();
    return calendarEntries.filter((s) => {
      if (s.surgeonName.trim().toLowerCase() === target) return true;
      return Boolean(
        s.doctorProcedures?.some((dp) => dp.surgeonName.trim().toLowerCase() === target)
      );
    });
  }, [calendarEntries, calendarSurgeonFilter]);

  // Count active (non-cancelled) appointments per doctor for the currently selected Day / Week / Month
  // Includes past (completed/earlier), today's, and upcoming booked surgeries within that period.
  const doctorCountsInRange = useMemo(() => {
    const weekStart = startOfWeek(currentDate, { weekStartsOn: 0 });
    const weekEnd = endOfWeek(currentDate, { weekStartsOn: 0 });
    const startStr =
      calendarMode === 'day'
        ? format(currentDate, 'yyyy-MM-dd')
        : calendarMode === 'week'
        ? format(weekStart, 'yyyy-MM-dd')
        : format(startOfMonth(currentDate), 'yyyy-MM-dd');
    const endStr =
      calendarMode === 'day'
        ? startStr
        : calendarMode === 'week'
        ? format(weekEnd, 'yyyy-MM-dd')
        : format(endOfMonth(currentDate), 'yyyy-MM-dd');

    const periodLabel =
      calendarMode === 'month'
        ? format(currentDate, 'MMMM yyyy')
        : calendarMode === 'week'
        ? `Week: ${
            weekStart.getMonth() === weekEnd.getMonth()
              ? `${format(weekStart, 'MMM d')} – ${format(weekEnd, 'd')}`
              : `${format(weekStart, 'MMM d')} – ${format(weekEnd, 'MMM d')}`
          }`
        : format(currentDate, 'EEE, MMM d, yyyy');

    const map = new Map<string, number>();
    let total = 0;
    for (const entry of calendarEntries) {
      if (entry.status === 'Cancelled') continue;
      if (entry.surgeryDate < startStr || entry.surgeryDate > endStr) continue;
      const seenDoctors = new Set<string>();
      const primaryKey = entry.surgeonName.trim().toLowerCase();
      if (primaryKey) seenDoctors.add(primaryKey);
      for (const dp of entry.doctorProcedures || []) {
        const dpKey = dp.surgeonName.trim().toLowerCase();
        if (dpKey) seenDoctors.add(dpKey);
      }
      for (const key of seenDoctors) {
        map.set(key, (map.get(key) || 0) + 1);
      }
      total += 1;
    }
    return { map, total, periodLabel };
  }, [calendarEntries, calendarMode, currentDate]);

  // Merge saved Firestore surgeons with the clinic's 3 default doctors so they are always selectable, color-coded & have notification phones
  const effectiveSurgeons = useMemo<Surgeon[]>(() => {
    const defaultPhoneMap = new Map(
      DEFAULT_CLINIC_DOCTORS.map((d) => [d.name.trim().toLowerCase(), d.phone])
    );
    const existingNames = new Set(surgeons.map((s) => s.name.trim().toLowerCase()));
    const defaults: Surgeon[] = DEFAULT_CLINIC_DOCTORS.filter(
      (d) => !existingNames.has(d.name.trim().toLowerCase())
    ).map((d) => ({
      ...d,
      colorKey: doctorColorOverrides[d.id] || d.colorKey,
      active: true,
      createdByUid: 'default',
    }));
    const saved = surgeons.map((s) => {
      const defaultPhone = defaultPhoneMap.get(s.name.trim().toLowerCase());
      return {
        ...s,
        phone: (s.phone || '').trim() || defaultPhone || '',
        colorKey: s.colorKey || doctorColorOverrides[s.id] || 'indigo',
      };
    });
    return [...saved, ...defaults];
  }, [surgeons, doctorColorOverrides]);

  const missingDefaultDoctors = useMemo(() => {
    const existingNames = new Set(surgeons.map((s) => s.name.trim().toLowerCase()));
    return DEFAULT_CLINIC_DOCTORS.filter((d) => !existingNames.has(d.name.trim().toLowerCase()));
  }, [surgeons]);

  const handleSaveDefaultDoctors = useCallback(async () => {
    if (!user || !isAdmin || missingDefaultDoctors.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const d of missingDefaultDoctors) {
        batch.set(doc(db, 'surgeons', d.id), {
          name: d.name,
          title: d.title,
          phone: d.phone,
          kind: d.kind,
          colorKey: d.colorKey,
          active: true,
          createdByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast('Clinic doctors saved to directory');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'surgeons');
    }
  }, [user, isAdmin, missingDefaultDoctors, showToast]);

  const uniqueSurgeonNames = useMemo(() => {
    const names = new Set<string>();
    for (const s of effectiveSurgeons) if (s.active) names.add(s.name);
    for (const c of calendarEntries) {
      if (c.surgeonName) names.add(c.surgeonName);
      for (const dp of c.doctorProcedures || []) {
        if (dp.surgeonName) names.add(dp.surgeonName);
      }
    }
    return Array.from(names);
  }, [effectiveSurgeons, calendarEntries]);

  const handleSignIn = () => {
    setLoginModalOpen(true);
  };

  const handleSignOut = async () => {
    setMenuOpen(false);
    await signOut(auth);
    showToast('Switched to visitor view');
  };

  const handleOpenCreate = (dateStr?: string, startTime?: string, prefill?: PrefillPatient | null) => {
    if (!canEdit) return;
    setEditingSurgery(null);
    setPrefillPatient(prefill || null);
    setModalInitialDate(dateStr || format(currentDate, 'yyyy-MM-dd'));
    setModalInitialTime(startTime || '09:00');
    setModalOpen(true);
  };

  const handleOpenSurgery = (surgery: Surgery) => {
    setDetailsSurgery(surgery);
  };

  const handleEditSurgeryDirect = (surgery: Surgery) => {
    if (isVisitorMode || !canEdit) {
      setDetailsSurgery(surgery);
      return;
    }
    setPrefillPatient(null);
    setEditingSurgery(surgery);
    setModalInitialDate(surgery.surgeryDate);
    setModalInitialTime(surgery.startTime);
    setModalOpen(true);
  };

  const tryAutoSendNotifications = useCallback(
    async (
      surgery: Surgery,
      eventType: NotifyEventType,
      options?: { silentIfUnconfigured?: boolean }
    ) => {
      if (!user) return;
      const defaultDoctorNames = new Set(
        DEFAULT_CLINIC_DOCTORS.map((d) => d.name.trim().toLowerCase())
      );

      const candidateRecipients: Array<{ role: string; name: string; phone: string }> = [];
      if (surgery.patientPhone?.trim()) {
        candidateRecipients.push({
          role: 'Patient',
          name: surgery.patientName || 'Patient',
          phone: surgery.patientPhone.trim(),
        });
      }

      const assignedDoctors = getSurgeryAssignedDoctorNames(surgery);
      for (const docName of assignedDoctors) {
        const key = docName.trim().toLowerCase();
        const match = effectiveSurgeons.find((sg) => sg.name.trim().toLowerCase() === key);
        const phone =
          (match?.phone || '').trim() ||
          (defaultDoctorNames.has(key) ? DEFAULT_NOTIFY_PHONE : '');
        if (phone) {
          candidateRecipients.push({ role: 'Doctor', name: docName, phone });
        }
      }

      // Include Assistant / Attendant if assigned for a shared procedure
      const assistantClean = (surgery.assistantName || '').trim();
      const assistantKey = assistantClean.toLowerCase();
      if (
        assistantClean &&
        !assignedDoctors.some((d) => d.trim().toLowerCase() === assistantKey)
      ) {
        const match = effectiveSurgeons.find((sg) => sg.name.trim().toLowerCase() === assistantKey);
        const phone =
          (match?.phone || '').trim() ||
          (defaultDoctorNames.has(assistantKey) ? DEFAULT_NOTIFY_PHONE : '');
        if (phone) {
          candidateRecipients.push({ role: 'Assistant', name: assistantClean, phone });
        }
      }

      const adminPhone1 = (settings.adminNotifyPhone1 ?? DEFAULT_NOTIFY_PHONE).trim();
      const adminPhone2 = (settings.adminNotifyPhone2 ?? DEFAULT_NOTIFY_PHONE).trim();
      if (adminPhone1) {
        candidateRecipients.push({ role: 'Admin 1', name: 'HTI Admin 1', phone: adminPhone1 });
      }
      if (adminPhone2) {
        candidateRecipients.push({ role: 'Admin 2', name: 'HTI Admin 2', phone: adminPhone2 });
      }
      if (isPrimaryAdmin) {
        for (const admin of staffList.filter((m) => m.active && m.role === 'admin')) {
          if (admin.phone?.trim()) {
            candidateRecipients.push({
              role: 'Admin',
              name: admin.name || admin.email,
              phone: admin.phone.trim(),
            });
          }
        }
      }

      const uniqueByPhone = new Map<string, { role: string; name: string; phone: string }>();
      for (const r of candidateRecipients) {
        if (!uniqueByPhone.has(r.phone)) {
          uniqueByPhone.set(r.phone, r);
        }
      }
      const recipients = Array.from(uniqueByPhone.values());
      const message = buildSurgeryNotificationMessage(surgery, eventType, settings.clinicName);

      if (recipients.length === 0) {
        if (!options?.silentIfUnconfigured) {
          setNotifyState({
            surgery,
            eventType,
            autoSendNote: 'No valid recipient phone numbers were found.',
          });
        }
        return;
      }

      try {
        const idToken = await user.getIdToken();
        const res = await fetch('/api/notify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ recipients, message }),
        });

        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          configured?: boolean;
          sentCount?: number;
          failedCount?: number;
          reason?: string;
        } | null;

        if (res.ok && data?.configured && data?.ok) {
          const sent = data.sentCount ?? recipients.length;
          showToast(
            eventType === 'reminder_2h'
              ? `2-hour auto-reminder sent to ${sent} number${sent === 1 ? '' : 's'}`
              : `Auto-sent notification to ${sent} number${sent === 1 ? '' : 's'}`
          );
          return;
        }

        if (options?.silentIfUnconfigured) return;

        const note =
          data?.configured === false
            ? 'Automatic backend sending is not connected yet.'
            : 'Could not auto-send via server right now.';
        setNotifyState({ surgery, eventType, autoSendNote: note });
      } catch {
        if (options?.silentIfUnconfigured) return;
        setNotifyState({
          surgery,
          eventType,
          autoSendNote: 'Automatic backend sending is not active in this environment yet.',
        });
      }
    },
    [user, effectiveSurgeons, settings, isPrimaryAdmin, staffList, showToast]
  );

  const handleSaveSurgery = async (payload: SurgeryFormPayload, existingId?: string) => {
    if (!user || !userEmail || !canEdit) return;
    setSavingSurgery(true);
    try {
      const batch = writeBatch(db);
      const docId = existingId || doc(collection(db, 'surgeries')).id;
      const surgeryRef = doc(db, 'surgeries', docId);
      const slotRef = doc(db, 'publicSlots', docId);

      const publicSlotData = {
        surgeryDate: payload.surgeryDate,
        startTime: payload.startTime,
        durationMinutes: payload.durationMinutes,
        surgeonName: payload.surgeonName,
        procedureType: payload.procedureType,
        procedureOther: (payload.procedureOther || '').slice(0, 160),
        graftCount: Math.max(0, Math.min(50000, Number(payload.graftCount) || 0)),
        doctorProcedures: payload.doctorProcedures || [],
        status: payload.status,
        cardColor: payload.cardColor || '',
        updatedAt: serverTimestamp(),
      };

      if (existingId) {
        batch.update(surgeryRef, {
          ...payload,
          updatedByEmail: userEmail,
          updatedAt: serverTimestamp(),
        });
        batch.set(slotRef, publicSlotData);
        await batch.commit();
        const savedSurgery: Surgery = {
          ...(editingSurgery || ({} as Surgery)),
          ...payload,
          id: docId,
          createdByUid: editingSurgery?.createdByUid || user.uid,
          createdByEmail: editingSurgery?.createdByEmail || userEmail,
          updatedByEmail: userEmail,
        };
        setModalOpen(false);
        pushAppointmentToast(savedSurgery, 'updated');
        void tryAutoSendNotifications(savedSurgery, 'updated');
      } else {
        batch.set(surgeryRef, {
          ...payload,
          createdByUid: user.uid,
          createdByEmail: userEmail,
          updatedByEmail: userEmail,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(slotRef, publicSlotData);
        await batch.commit();
        const savedSurgery: Surgery = {
          ...payload,
          id: docId,
          createdByUid: user.uid,
          createdByEmail: userEmail,
          updatedByEmail: userEmail,
        };
        setModalOpen(false);
        pushAppointmentToast(savedSurgery, 'booked');
        void tryAutoSendNotifications(savedSurgery, 'booked');
      }
    } catch (error) {
      handleFirestoreError(
        error,
        existingId ? OperationType.UPDATE : OperationType.CREATE,
        existingId ? `surgeries/${existingId}` : 'surgeries'
      );
    } finally {
      setSavingSurgery(false);
    }
  };

  const handleDeleteSurgery = async (surgery: Surgery) => {
    if (!isAdmin) return;
    setSavingSurgery(true);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'surgeries', surgery.id));
      batch.delete(doc(db, 'publicSlots', surgery.id));
      await batch.commit();
      setModalOpen(false);
      showToast(`Deleted case for ${surgery.patientName}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `surgeries/${surgery.id}`);
    } finally {
      setSavingSurgery(false);
    }
  };

  const handleQuickReschedule = async (surgery: Surgery, newDateStr: string) => {
    if (!canEdit || !userEmail) return;

    const nextStatus =
      surgery.status === 'Scheduled' || surgery.status === 'Confirmed'
        ? 'Rescheduled'
        : surgery.status;

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'surgeries', surgery.id), {
        surgeryDate: newDateStr,
        status: nextStatus,
        updatedByEmail: userEmail,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'publicSlots', surgery.id), {
        surgeryDate: newDateStr,
        startTime: surgery.startTime,
        durationMinutes: surgery.durationMinutes,
        surgeonName: surgery.surgeonName,
        procedureType: surgery.procedureType,
        procedureOther: (surgery.procedureOther || '').slice(0, 160),
        graftCount: Math.max(0, Math.min(50000, Number(surgery.graftCount) || 0)),
        doctorProcedures: surgery.doctorProcedures || [],
        status: nextStatus,
        cardColor: surgery.cardColor || '',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      const rescheduledSurgery: Surgery = {
        ...surgery,
        surgeryDate: newDateStr,
        status: nextStatus,
      };
      pushAppointmentToast(rescheduledSurgery, 'rescheduled');
      void tryAutoSendNotifications(rescheduledSurgery, 'updated');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `surgeries/${surgery.id}`);
    }
  };

  // Automatically remove any leftover dummy demo cases from Firestore once an Admin signs in
  useEffect(() => {
    if (!authReady || !user || !isAdmin || dataLoading) return;
    if (demoCleanupAttemptedRef.current) return;
    const leftoverDemo = surgeries.filter((s) => isDemoRecord(s.id, s.referredBy));
    if (leftoverDemo.length === 0) return;

    demoCleanupAttemptedRef.current = true;
    const removeLeftoverDemo = async () => {
      try {
        const batch = writeBatch(db);
        for (const c of leftoverDemo.slice(0, 200)) {
          batch.delete(doc(db, 'surgeries', c.id));
          batch.delete(doc(db, 'publicSlots', c.id));
        }
        await batch.commit();
        showToast(`Removed ${leftoverDemo.length} dummy demo surgeries`);
      } catch (error) {
        demoCleanupAttemptedRef.current = false;
        handleFirestoreError(error, OperationType.DELETE, 'surgeries');
      }
    };
    void removeLeftoverDemo();
  }, [authReady, user, isAdmin, dataLoading, surgeries, showToast]);

  const handleAddSurgeon = async (payload: {
    name: string;
    title: string;
    phone?: string;
    kind: SurgeonKind;
    colorKey: SurgeonColorKey;
  }) => {
    if (!user || !isAdmin) return;
    try {
      const ref = doc(collection(db, 'surgeons'));
      await setDoc(ref, {
        ...payload,
        phone: payload.phone || '',
        active: true,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`Added ${payload.name}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'surgeons');
    }
  };

  const handleUpdateSurgeonPhone = async (surgeon: Surgeon, phone: string) => {
    if (!user || !isAdmin) return;
    const existsInDb = surgeons.some((s) => s.id === surgeon.id);
    try {
      if (existsInDb) {
        await updateDoc(doc(db, 'surgeons', surgeon.id), {
          phone,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'surgeons', surgeon.id), {
          name: surgeon.name,
          title: surgeon.title || 'Surgeon',
          phone,
          kind: surgeon.kind || 'both',
          colorKey: surgeon.colorKey || 'indigo',
          active: true,
          createdByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast(phone ? `Saved phone for ${surgeon.name}` : `Cleared phone for ${surgeon.name}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `surgeons/${surgeon.id}`);
    }
  };

  const handleChangeSurgeonColor = async (surgeon: Surgeon, colorKey: SurgeonColorKey) => {
    if (!canEdit || !user) return;
    setDoctorColorOverrides((prev) => {
      const next = { ...prev, [surgeon.id]: colorKey };
      try {
        window.localStorage.setItem('hti-doctor-color-overrides', JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });

    const existsInDb = surgeons.some((s) => s.id === surgeon.id);
    try {
      if (existsInDb) {
        await updateDoc(doc(db, 'surgeons', surgeon.id), {
          colorKey,
          updatedAt: serverTimestamp(),
        });
      } else if (isAdmin) {
        await setDoc(doc(db, 'surgeons', surgeon.id), {
          name: surgeon.name,
          title: surgeon.title || 'Surgeon',
          kind: surgeon.kind || 'both',
          colorKey,
          active: true,
          createdByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast(`${surgeon.name}: ${SURGEON_COLORS[colorKey].label}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `surgeons/${surgeon.id}`);
    }
  };

  const handleToggleSurgeonActive = async (surgeon: Surgeon) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'surgeons', surgeon.id), {
        active: !surgeon.active,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `surgeons/${surgeon.id}`);
    }
  };

  const handleDeleteSurgeon = async (surgeon: Surgeon) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'surgeons', surgeon.id));
      showToast(`Removed ${surgeon.name}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `surgeons/${surgeon.id}`);
    }
  };

  const handleAddStaff = async (payload: {
    email: string;
    name: string;
    phone?: string;
    role: StaffRole;
  }) => {
    if (!isPrimaryAdmin || !userEmail) return;
    try {
      await setDoc(doc(db, 'staff', payload.email), {
        email: payload.email,
        name: payload.name,
        phone: payload.phone || '',
        role: payload.role,
        active: true,
        addedByEmail: userEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`Authorized ${payload.email} (${payload.role})`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `staff/${payload.email}`);
    }
  };

  const handleUpdateStaff = async (
    member: StaffMember,
    patch: { role?: StaffRole; active?: boolean; phone?: string }
  ) => {
    if (!isPrimaryAdmin) return;
    try {
      await updateDoc(doc(db, 'staff', member.email), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      showToast(`Updated ${member.email}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `staff/${member.email}`);
    }
  };

  const handleDeleteStaff = async (member: StaffMember) => {
    if (!isPrimaryAdmin) return;
    try {
      await deleteDoc(doc(db, 'staff', member.email));
      showToast(`Removed ${member.email}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `staff/${member.email}`);
    }
  };

  const handleSaveSettings = async (
    next: Omit<ClinicSettings, 'updatedByEmail' | 'updatedAt'>
  ) => {
    if (!isAdmin || !userEmail) return;
    try {
      await setDoc(doc(db, 'settings', 'clinic'), {
        ...next,
        updatedByEmail: userEmail,
        updatedAt: serverTimestamp(),
      });
      showToast('Settings saved');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/clinic');
    }
  };

  const handleStepDate = (dir: -1 | 1) => {
    setCurrentDate((prev) => {
      if (calendarMode === 'month') return dir === 1 ? addMonths(prev, 1) : subMonths(prev, 1);
      if (calendarMode === 'week') return dir === 1 ? addWeeks(prev, 1) : subWeeks(prev, 1);
      return dir === 1 ? addDays(prev, 1) : subDays(prev, 1);
    });
  };

  const dateRangeLabel = useMemo(() => {
    if (calendarMode === 'month') return format(currentDate, 'MMMM yyyy');
    if (calendarMode === 'day') return format(currentDate, 'EEE, MMM d, yyyy');
    const ws = startOfWeek(currentDate, { weekStartsOn: 0 });
    const we = endOfWeek(currentDate, { weekStartsOn: 0 });
    if (ws.getMonth() === we.getMonth()) {
      return `${format(ws, 'MMM d')} – ${format(we, 'd, yyyy')}`;
    }
    return `${format(ws, 'MMM d')} – ${format(we, 'MMM d, yyyy')}`;
  }, [calendarMode, currentDate]);

  return (
    <div className="min-h-screen relative flex flex-col bg-gradient-to-b from-[#EEF4FC] via-[#F2F7FD] to-[#E2EEFC] overflow-x-clip">
      {/* Subtle full-bleed airy medical hero backdrop (matches desktop, web & mobile) */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[260px] sm:h-[300px] z-0 overflow-hidden"
        aria-hidden="true"
      >
        <img
          src={medicalHeroBg}
          alt=""
          className="w-full h-full object-cover object-[78%_center] sm:object-right opacity-95"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#F4F8FE]/75 via-[#EFF5FD]/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-b from-transparent via-[#EEF4FC]/70 to-[#EEF4FC]" />
      </div>

      {/* Subtle soft bottom medical wave accent */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 h-36 z-0 opacity-75"
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(65% 90% at 15% 100%, rgba(146,191,245,0.42) 0%, transparent 72%), radial-gradient(60% 85% at 88% 100%, rgba(132,182,243,0.46) 0%, transparent 72%)',
        }}
      />

      {/* Airy Frosted Medical Header */}
      <header className="sticky top-0 z-40 shrink-0 safe-top safe-x bg-white/45 backdrop-blur-md border-b border-white/60 shadow-[0_2px_16px_rgba(11,53,138,0.05)]">
        <div className="max-w-[1600px] mx-auto h-16 px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Rounded white logo badge + HTI title & subtitle */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          {section !== 'calendar' ? (
            <button
              type="button"
              onClick={() => setSection('calendar')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-semibold text-[#0B358A] bg-white/95 hover:bg-white border border-[#DCE7F6] rounded-full shadow-[0_3px_12px_rgba(11,53,138,0.08)] whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Calendar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCurrentDate(new Date())}
              className="flex items-center gap-2.5 min-w-0 text-left group"
            >
              <BrandLogo className="w-10 h-10 rounded-xl bg-white border border-white shadow-[0_4px_14px_rgba(11,53,138,0.12)]" />
              <div className="min-w-0 leading-tight">
                <div className="font-display text-base sm:text-lg font-extrabold text-[#0B358A] tracking-tight whitespace-nowrap">
                  <span className="sm:hidden">HTI</span>
                  <span className="hidden sm:inline">HTI Calendar</span>
                </div>
                <div className="text-[10px] sm:text-[11px] font-medium text-[#3B5998] whitespace-nowrap -mt-0.5">
                  Healthcare. Together.
                </div>
              </div>
            </button>
          )}
        </div>

        {/* Center: Search by MR Number, Phone ID, Name, or Case ID (Authorized Staff Only) */}
        {isAuthorized && section === 'calendar' && (
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="hidden md:flex items-center gap-2 flex-1 max-w-sm px-4 py-2 text-xs text-[#4C6288] bg-white/92 border border-[#DCE7F6] hover:bg-white rounded-full shadow-[0_3px_12px_rgba(11,53,138,0.07)] transition-all text-left"
          >
            <Search className="w-3.5 h-3.5 text-[#0B358A] shrink-0" />
            <span className="truncate">Search MR Number, Phone ID, Name, or Case ID...</span>
          </button>
        )}

        {/* Right: Elevated white circular & pill website controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleRefreshSchedule}
            disabled={refreshing}
            className="w-9 h-9 inline-flex items-center justify-center rounded-full bg-white hover:bg-[#F2F7FE] text-[#0A2F7C] border border-[#C5D8F2] shadow-[0_3px_12px_rgba(11,53,138,0.12)] disabled:opacity-70 transition-all shrink-0"
            aria-label="Refresh schedule"
            title="Refresh latest schedule"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>

          <TomorrowNotifications
            entries={calendarEntries}
            surgeons={effectiveSurgeons}
            visitorMode={isVisitorMode}
            onOpenSurgery={handleOpenSurgery}
            onNotifySurgery={
              isAuthorized
                ? (surgery, eventType) => setNotifyState({ surgery, eventType })
                : undefined
            }
            onTwoHourAlert={(surgery, minsLeft, reminderTimeLabel) => {
              const doctorsLine = getAllDoctorProcedureSplits(surgery)
                .map((d) => `${d.procedure} — ${d.surgeonName}`)
                .join('\n');
              const whenText =
                minsLeft <= 0
                  ? 'Starting now'
                  : minsLeft < 60
                  ? `Starts in ${minsLeft} min`
                  : `Starts in ${Math.floor(minsLeft / 60)}h ${minsLeft % 60}m`;
              const procTitle = `${formatProcedureDisplay(surgery.procedureType, surgery.procedureOther)}${
                surgery.graftCount > 0 ? ` · ${surgery.graftCount.toLocaleString()} grafts` : ''
              }`;
              pushToast({
                id: `2h-${surgery.id}-${surgery.surgeryDate}-${surgery.startTime}`,
                variant: 'reminder',
                title: `2-Hour Reminder · ${whenText}`,
                message: `${isVisitorMode ? procTitle : `${surgery.patientName}\n${procTitle}`}\n${formatTimeRange(surgery.startTime, surgery.durationMinutes)}${doctorsLine ? `\n${doctorsLine}` : ''}`,
                meta: reminderTimeLabel
                  ? `Alert time: ${reminderTimeLabel} (2h before)`
                  : undefined,
                timeLabel: reminderTimeLabel || 'Now',
                persistent: true,
                actionLabel: isAuthorized ? 'Send Alert' : undefined,
                onAction: isAuthorized
                  ? () => setNotifyState({ surgery, eventType: 'reminder_2h' })
                  : undefined,
                secondaryActionLabel: 'View',
                onSecondaryAction: () => setDetailsSurgery(surgery),
              });

              // Also trigger automatic 2-hour-before WhatsApp/SMS send once per slot if server is configured
              if (isAuthorized && canEdit) {
                const autoKey = `2h-api:${surgery.id}:${surgery.surgeryDate}:${surgery.startTime}`;
                try {
                  const sentRaw = localStorage.getItem('hti-auto-2h-sent') || '[]';
                  const sentList = new Set<string>(JSON.parse(sentRaw) as string[]);
                  if (!sentList.has(autoKey)) {
                    sentList.add(autoKey);
                    localStorage.setItem(
                      'hti-auto-2h-sent',
                      JSON.stringify(Array.from(sentList).slice(-100))
                    );
                    void tryAutoSendNotifications(surgery, 'reminder_2h', {
                      silentIfUnconfigured: true,
                    });
                  }
                } catch {
                  // Ignore storage access issues
                }
              }
            }}
            onViewTomorrow={(tomorrowDate) => {
              setSection('calendar');
              setCurrentDate(tomorrowDate);
              setCalendarMode('day');
            }}
          />

          <PWAInstallButton compact onDark />

          {isAuthorized && (
            <button
              type="button"
              disabled={surgeries.length === 0}
              onClick={() =>
                exportSurgeriesExcel(
                  surgeries,
                  `HTI-Surgery-Calendar-${new Date().toISOString().slice(0, 10)}.xlsx`
                )
              }
              className="inline-flex items-center justify-center gap-1.5 h-9 w-9 sm:w-auto sm:px-3.5 text-xs font-semibold text-[#15803D] bg-white/95 hover:bg-white border border-[#D4EBD9] disabled:opacity-50 rounded-full shadow-[0_3px_12px_rgba(11,53,138,0.08)] transition-all whitespace-nowrap"
              title="Download full Excel sheet (.xlsx)"
              aria-label="Export Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Excel</span>
            </button>
          )}

          {isPrimaryAdmin && (
            <button
              type="button"
              onClick={() => setSection('team')}
              className="hidden lg:inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-[#0B358A] bg-white/95 hover:bg-white border border-[#DCE7F6] rounded-full shadow-[0_3px_12px_rgba(11,53,138,0.08)] transition-all whitespace-nowrap"
              title="Only Main Admin can add or remove staff & admins"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admins</span>
            </button>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={() => handleOpenCreate()}
              className="inline-flex items-center justify-center gap-1 h-9 w-9 sm:w-auto sm:px-4 text-xs font-semibold text-white bg-[#0B358A] hover:bg-[#08286B] rounded-full shadow-[0_4px_14px_rgba(11,53,138,0.28)] transition-all whitespace-nowrap"
              aria-label="Add new surgery"
              title="Add new surgery"
            >
              <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Add</span>
            </button>
          )}

          {!isAuthorized ? (
            <button
              type="button"
              disabled={roleLoading}
              onClick={handleSignIn}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-[#0B358A] bg-white/95 hover:bg-white disabled:opacity-60 border border-[#DCE7F6] rounded-full shadow-[0_3px_12px_rgba(11,53,138,0.10)] transition-all whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{user && !user.emailVerified ? 'Verify Email' : 'Login'}</span>
            </button>
          ) : (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="w-9 h-9 inline-flex items-center justify-center text-[#0B358A] bg-white/95 hover:bg-white rounded-full border border-[#DCE7F6] shadow-[0_3px_12px_rgba(11,53,138,0.10)] transition-all"
                aria-label="More options"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-60 bg-white border border-[#D5DBE5] rounded-xl shadow-lg overflow-hidden z-50">
                  <div className="px-3.5 py-2.5 border-b border-[#EDF0F4] bg-[#F4F6FC]">
                    <div className="text-xs font-semibold text-[#181E2E] truncate">
                      {myStaffRecord?.name || user?.displayName || 'Clinic Staff'}
                    </div>
                    <div className="text-[11px] font-mono text-[#525E76] truncate">{userEmail}</div>
                    <div className="text-[11px] font-medium text-[#232C8A] capitalize mt-0.5">
                      {effectiveRole} access
                    </div>
                  </div>
                  <div className="py-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setSection('calendar');
                        setMenuOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-[#EEF1FC] text-[#181E2E] flex items-center gap-2.5"
                    >
                      <Search className="w-3.5 h-3.5 text-[#525E76]" />
                      <span>Calendar View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSection('ledger');
                        setMenuOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-[#EEF1FC] text-[#181E2E] flex items-center gap-2.5"
                    >
                      <Table2 className="w-3.5 h-3.5 text-[#525E76]" />
                      <span>Full Table / Ledger</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSection('surgeons');
                        setMenuOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-[#EEF1FC] text-[#181E2E] flex items-center gap-2.5"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-[#525E76]" />
                      <span>Surgeons Directory</span>
                    </button>
                    {isPrimaryAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setSection('team');
                          setMenuOpen(false);
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-[#EEF1FC] text-[#181E2E] flex items-center gap-2.5"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-[#525E76]" />
                        <span>Admins &amp; Team</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSection('settings');
                        setMenuOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-[#EEF1FC] text-[#181E2E] flex items-center gap-2.5"
                    >
                      <Settings className="w-3.5 h-3.5 text-[#525E76]" />
                      <span>Clinic Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setMenuOpen(false);
                        await handleCopyWebsiteLink();
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-[#EEF1FC] text-[#181E2E] flex items-center gap-2.5"
                    >
                      <Link2 className="w-3.5 h-3.5 text-[#525E76]" />
                      <span>Copy Website Link</span>
                    </button>
                    {isAdmin && surgeries.length > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          setMenuOpen(false);
                          await handleSyncPublicSlots();
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-[#EEF1FC] text-[#232C8A] font-medium"
                      >
                        Sync Visitor Calendar Slots
                      </button>
                    )}
                  </div>
                  <div className="border-t border-[#EDF0F4] py-1">
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full text-left px-3.5 py-2 hover:bg-[#FEF2F2] text-[#D92228] text-xs font-medium flex items-center gap-2.5"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        </div>
      </header>

      {/* Subtle notice if someone signed in with an unverified or unauthorized account */}
      {authReady && accessChecked && user && !isAuthorized && (
        <div
          className={`border-b px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
            !user.emailVerified
              ? 'bg-[#EEF1FC] border-[#C8D1E8] text-[#1E2677]'
              : 'bg-[#FEF2F2] border-[#F5C2C4] text-[#991B1B]'
          }`}
        >
          <span>
            {!user.emailVerified ? (
              <>
                Please verify <strong className="font-mono">{user.email}</strong> to unlock staff
                editing.
              </>
            ) : (
              <>
                Signed in as <strong className="font-mono">{user.email}</strong> (not authorized for
                patient details). Showing read-only visitor calendar slots.
              </>
            )}
          </span>
          <div className="flex items-center gap-3">
            {!user.emailVerified && (
              <button
                type="button"
                onClick={() => setLoginModalOpen(true)}
                className="font-semibold underline underline-offset-2 whitespace-nowrap"
              >
                Verify now
              </button>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="font-semibold underline underline-offset-2 whitespace-nowrap"
            >
              Sign out
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="relative z-10 flex-1 flex flex-col safe-x">
      <main className="flex-1 px-3 py-3 sm:p-5 pb-8 max-w-[1600px] w-full mx-auto space-y-3">
        {section === 'calendar' && (
          <>
            {/* Mobile Full-Width Search & ID Tracking Bar (Authorized Staff Only) */}
            {isAuthorized && (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="md:hidden w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#4C6288] bg-white/95 backdrop-blur-sm border border-[#E1EBF8] hover:bg-white rounded-full shadow-[0_4px_16px_rgba(11,53,138,0.07)] transition-all text-left"
              >
                <Search className="w-4 h-4 text-[#0B358A] shrink-0" />
                <span className="truncate font-medium">
                  Search MR Number, Phone ID, Name, or Case ID...
                </span>
              </button>
            )}

            {/* Unified Floating Date Pill + Surgeon Filter + View Mode Tabs */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
              {/* Floating white unified Date Navigation Pill */}
              <div className="inline-flex items-center gap-1 p-1 bg-white/95 backdrop-blur-sm border border-[#E1EBF8] rounded-full shadow-[0_6px_22px_rgba(11,53,138,0.08)] max-w-full self-start">
                <button
                  type="button"
                  onClick={() => setCurrentDate(new Date())}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B358A] hover:bg-[#EEF4FC] rounded-full whitespace-nowrap shrink-0 transition-colors"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Today</span>
                </button>

                <div className="inline-flex items-center gap-1 px-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStepDate(-1)}
                    className="w-7 h-7 inline-flex items-center justify-center rounded-full bg-[#F2F7FD] hover:bg-[#E1ECFA] text-[#0B358A] border border-[#DCE7F6] transition-colors"
                    aria-label="Previous"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepDate(1)}
                    className="w-7 h-7 inline-flex items-center justify-center rounded-full bg-[#F2F7FD] hover:bg-[#E1ECFA] text-[#0B358A] border border-[#DCE7F6] transition-colors"
                    aria-label="Next"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="h-5 w-px bg-[#E3ECF8] shrink-0 hidden sm:block" />

                <DateJumpPicker
                  currentDate={currentDate}
                  label={dateRangeLabel}
                  entries={calendarEntries}
                  mode={calendarMode}
                  onSelectDate={(d) => setCurrentDate(d)}
                  onSelectMonthMode={(monthDate) => {
                    setCurrentDate(monthDate);
                    setCalendarMode('month');
                  }}
                />
              </div>

              <div className="flex items-center justify-between lg:justify-end gap-2">
                {isVisitorMode && (
                  <span className="hidden xl:inline-flex items-center gap-1 text-xs font-medium text-[#4C6288] mr-1 whitespace-nowrap">
                    <Lock className="w-3 h-3 text-[#0B358A]" />
                    <span>Visitor view</span>
                  </span>
                )}

                {/* Sleek Pill Doctor Dropdown matching Day / Week / Month Switcher */}
                {effectiveSurgeons.some((s) => s.active) && (() => {
                  const orderedSurgeons = effectiveSurgeons
                    .filter((s) => s.active)
                    .sort((a, b) => {
                      const order = [
                        'dr. m humayun mohmand',
                        'dr. shahrukh mohmand',
                        'dr. zehra aslam',
                      ];
                      const ai = order.indexOf(a.name.trim().toLowerCase());
                      const bi = order.indexOf(b.name.trim().toLowerCase());
                      if (ai !== -1 && bi !== -1) return ai - bi;
                      if (ai !== -1) return -1;
                      if (bi !== -1) return 1;
                      return a.name.localeCompare(b.name);
                    });
                  const selectedSurgeon = orderedSurgeons.find(
                    (s) => s.name === calendarSurgeonFilter
                  );
                  const selectedPalette = selectedSurgeon
                    ? SURGEON_COLORS[selectedSurgeon.colorKey] || SURGEON_COLORS.indigo
                    : null;
                  const activeCount = selectedSurgeon
                    ? doctorCountsInRange.map.get(selectedSurgeon.name.trim().toLowerCase()) || 0
                    : doctorCountsInRange.total;
                  const shortBtnName = selectedSurgeon
                    ? selectedSurgeon.name
                    : `All Doctors`;

                  return (
                    <div ref={doctorDropdownRef} className="relative flex-1 min-w-0 sm:flex-none">
                      <button
                        type="button"
                        onClick={() => setDoctorDropdownOpen((prev) => !prev)}
                        aria-expanded={doctorDropdownOpen}
                        aria-haspopup="listbox"
                        className={`w-full sm:w-auto h-[34px] sm:h-[38px] inline-flex items-center justify-between gap-2 pl-2.5 pr-2.5 rounded-full bg-white/95 backdrop-blur-sm border shadow-[0_3px_12px_rgba(11,53,138,0.08)] transition-all ${
                          doctorDropdownOpen
                            ? 'border-[#0A2F7C] ring-2 ring-[#DCEAFB]'
                            : 'border-[#C9DAF0] hover:border-[#0A2F7C]/60'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          {selectedPalette ? (
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${selectedPalette.swatch}`} />
                          ) : (
                            <Users className="w-3.5 h-3.5 text-[#0A2F7C] shrink-0" />
                          )}
                          <span className="text-[11px] sm:text-xs font-bold text-[#0C2046] truncate">
                            {shortBtnName}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#DCEAFB] text-[#0A2F7C] font-mono tabular-nums text-[10.5px] font-extrabold leading-none">
                            {activeCount}
                          </span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-[#0A2F7C] transition-transform ${
                              doctorDropdownOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </span>
                      </button>

                      {doctorDropdownOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-40 bg-[#071A40]/20 sm:hidden"
                            onClick={() => {
                              setDoctorDropdownOpen(false);
                              setLegendColorPickerId(null);
                            }}
                            aria-hidden="true"
                          />
                          <div className="fixed inset-x-3 top-28 sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 z-50 sm:w-[320px] bg-white/98 backdrop-blur-xl border border-[#C9DAF0] rounded-2xl shadow-[0_18px_46px_rgba(7,26,64,0.22)] p-2.5 space-y-1.5">
                            {/* Total Row */}
                            <button
                              type="button"
                              onClick={() => {
                                setCalendarSurgeonFilter('');
                                setDoctorDropdownOpen(false);
                              }}
                              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-left transition-all border ${
                                !calendarSurgeonFilter
                                  ? 'bg-[#0A2F7C] text-white border-[#0A2F7C] shadow-xs'
                                  : 'bg-[#EEF5FE] text-[#0A2F7C] border-[#C5D8F2] hover:bg-[#DCEAFB]'
                              }`}
                            >
                              <div className="min-w-0 leading-tight">
                                <div
                                  className={`text-[10px] font-bold uppercase tracking-wide ${
                                    !calendarSurgeonFilter ? 'text-white/85' : 'text-[#3C5682]'
                                  }`}
                                >
                                  All Doctors · {calendarMode === 'month' ? 'Month' : calendarMode === 'week' ? 'Week' : 'Day'}
                                </div>
                                <div
                                  className={`text-xs font-bold mt-0.5 ${
                                    !calendarSurgeonFilter ? 'text-white' : 'text-[#0C2046]'
                                  }`}
                                >
                                  {doctorCountsInRange.periodLabel}
                                </div>
                              </div>
                              <span
                                className={`inline-flex items-center justify-center min-w-[30px] px-2 py-0.5 rounded-full font-mono tabular-nums text-sm font-extrabold shrink-0 ${
                                  !calendarSurgeonFilter
                                    ? 'bg-white text-[#0A2F7C]'
                                    : 'bg-[#0A2F7C] text-white'
                                }`}
                              >
                                {doctorCountsInRange.total}
                              </span>
                            </button>

                            {/* Each Doctor with FULL Name */}
                            <div className="space-y-1">
                              {orderedSurgeons.map((s) => {
                                const palette = SURGEON_COLORS[s.colorKey] || SURGEON_COLORS.indigo;
                                const count = doctorCountsInRange.map.get(s.name.trim().toLowerCase()) || 0;
                                const isSelected = calendarSurgeonFilter === s.name;
                                const pickerOpen = legendColorPickerId === s.id;
                                return (
                                  <div
                                    key={s.id}
                                    className={`relative rounded-xl border transition-colors ${
                                      isSelected
                                        ? 'bg-[#DCEAFB] border-[#0A2F7C]'
                                        : 'bg-[#F6FAFF] border-[#DCE7F6] hover:bg-[#EAF2FD]'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                                      <div className="flex items-center gap-2 min-w-0 flex-1">
                                        {canEdit ? (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setLegendColorPickerId((prev) =>
                                                prev === s.id ? null : s.id
                                              );
                                            }}
                                            className={`w-3.5 h-3.5 rounded-full shrink-0 ring-2 ring-white shadow-xs transition-transform hover:scale-110 ${palette.swatch}`}
                                            title={`Change color (${palette.label})`}
                                            aria-label={`Change color for ${s.name}`}
                                          />
                                        ) : (
                                          <span className={`w-3.5 h-3.5 rounded-full shrink-0 ${palette.swatch}`} />
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setCalendarSurgeonFilter((prev) =>
                                              prev === s.name ? '' : s.name
                                            );
                                            setDoctorDropdownOpen(false);
                                          }}
                                          className="min-w-0 flex-1 text-left leading-tight"
                                        >
                                          <div
                                            className={`text-xs whitespace-normal ${
                                              isSelected
                                                ? 'font-extrabold text-[#0A2F7C]'
                                                : 'font-bold text-[#0C2046]'
                                            }`}
                                          >
                                            {s.name}
                                          </div>
                                          <div className="text-[10.5px] font-medium text-[#3C5682]">
                                            {count === 1 ? '1 surgery' : `${count} surgeries`}
                                          </div>
                                        </button>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span
                                          className={`inline-flex items-center justify-center min-w-[26px] px-2 py-0.5 rounded-full font-mono tabular-nums text-xs font-extrabold ${
                                            count > 0
                                              ? isSelected
                                                ? 'bg-[#0A2F7C] text-white'
                                                : 'bg-white text-[#0A2F7C] border border-[#BFD6F4]'
                                              : 'bg-white/80 text-[#64748B] border border-[#DCE5F2]'
                                          }`}
                                        >
                                          {count}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setDoctorDropdownOpen(false);
                                            setStatsInitialDoctor(s.name);
                                            setDoctorStatsOpen(true);
                                          }}
                                          className="w-7 h-7 inline-flex items-center justify-center rounded-full bg-white hover:bg-[#DCEAFB] text-[#0A2F7C] border border-[#BFD6F4] shrink-0"
                                          title={`Full Monthly & Yearly Report for ${s.name}`}
                                          aria-label={`View full report for ${s.name}`}
                                        >
                                          <BarChart3 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>

                                    {canEdit && pickerOpen && (
                                      <div className="px-2.5 pb-2.5 pt-1 border-t border-[#DCE7F6]">
                                        <div className="flex items-center justify-between mb-1.5">
                                          <span className="text-[10.5px] font-bold text-[#0A2F7C]">
                                            Choose Doctor Color
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => setLegendColorPickerId(null)}
                                            className="p-0.5 text-[#5A7094] hover:text-[#0C2046]"
                                            aria-label="Close color picker"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                        <div className="grid grid-cols-5 gap-1.5 justify-items-center">
                                          {SURGEON_COLOR_KEYS.map((ck) => {
                                            const pal = SURGEON_COLORS[ck];
                                            const active = s.colorKey === ck;
                                            return (
                                              <button
                                                key={ck}
                                                type="button"
                                                title={pal.label}
                                                aria-label={pal.label}
                                                onClick={async () => {
                                                  setLegendColorPickerId(null);
                                                  await handleChangeSurgeonColor(s, ck);
                                                }}
                                                className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-transform hover:scale-105 ${
                                                  active
                                                    ? 'border-[#0A2F7C] bg-[#DCEAFB]'
                                                    : 'border-transparent hover:bg-[#EDF4FC]'
                                                }`}
                                              >
                                                <span className={`w-5 h-5 rounded-md ${pal.swatch}`} />
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            <div className="pt-1.5 border-t border-[#E6EFFA]">
                              <button
                                type="button"
                                onClick={() => {
                                  setDoctorDropdownOpen(false);
                                  setStatsInitialDoctor(calendarSurgeonFilter);
                                  setDoctorStatsOpen(true);
                                }}
                                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-bold text-[#0A2F7C] bg-[#DCEAFB] hover:bg-[#CBE0FA] border border-[#BFD6F4] rounded-xl transition-colors"
                              >
                                <BarChart3 className="w-3.5 h-3.5" />
                                <span>Doctor Report (Month / Year)</span>
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })()}

                <div
                  className="h-[34px] sm:h-[38px] inline-flex items-center p-0.5 sm:p-1 bg-white/95 backdrop-blur-sm border border-[#C9DAF0] rounded-full shadow-[0_3px_12px_rgba(11,53,138,0.08)] shrink-0"
                  role="tablist"
                  aria-label="Calendar view mode"
                >
                  {(['day', 'week', 'month'] as CalendarMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="tab"
                      aria-selected={calendarMode === m}
                      onClick={() => setCalendarMode(m)}
                      className={`h-full px-2.5 sm:px-3.5 text-[11px] sm:text-xs rounded-full capitalize transition-all whitespace-nowrap flex items-center ${
                        calendarMode === m
                          ? 'bg-[#0A2F7C] text-white shadow-[0_3px_10px_rgba(11,53,138,0.28)] font-bold'
                          : 'text-[#3B5580] hover:text-[#0A2F7C] font-semibold'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Compact Always-Visible Total + Doctors Count Strip (Day / Week / Month) */}
            {effectiveSurgeons.some((s) => s.active) && (() => {
              const orderedSurgeons = effectiveSurgeons
                .filter((s) => s.active)
                .sort((a, b) => {
                  const order = [
                    'dr. m humayun mohmand',
                    'dr. shahrukh mohmand',
                    'dr. zehra aslam',
                  ];
                  const ai = order.indexOf(a.name.trim().toLowerCase());
                  const bi = order.indexOf(b.name.trim().toLowerCase());
                  if (ai !== -1 && bi !== -1) return ai - bi;
                  if (ai !== -1) return -1;
                  if (bi !== -1) return 1;
                  return a.name.localeCompare(b.name);
                });

              return (
                <div className="bg-white/95 backdrop-blur-sm border border-[#C9DAF0] rounded-2xl shadow-[0_4px_16px_rgba(11,53,138,0.07)] px-2 py-1.5 sm:px-2.5 sm:py-2">
                  <div className="flex flex-col lg:flex-row lg:items-center gap-1.5">
                    {/* Row 1 (mobile) / First pill (desktop): Total + Report button */}
                    <div className="flex items-center justify-between gap-1.5 lg:shrink-0">
                      <button
                        type="button"
                        onClick={() => setCalendarSurgeonFilter('')}
                        className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors whitespace-nowrap ${
                          !calendarSurgeonFilter
                            ? 'bg-[#0A2F7C] text-white border-[#0A2F7C]'
                            : 'bg-[#EEF5FE] text-[#0A2F7C] border-[#C5D8F2] hover:bg-[#DCEAFB]'
                        }`}
                        title="Click to show all doctors"
                      >
                        <span>
                          Total ·{' '}
                          {calendarMode === 'month'
                            ? 'Month'
                            : calendarMode === 'week'
                            ? 'Week'
                            : 'Day'}
                        </span>
                        <span
                          className={`inline-flex items-center justify-center min-w-[20px] h-[18px] px-1.5 rounded-full font-mono tabular-nums text-[10.5px] font-extrabold leading-none ${
                            !calendarSurgeonFilter
                              ? 'bg-white text-[#0A2F7C]'
                              : 'bg-[#0A2F7C] text-white'
                          }`}
                        >
                          {doctorCountsInRange.total}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setStatsInitialDoctor(calendarSurgeonFilter);
                          setDoctorStatsOpen(true);
                        }}
                        className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold text-[#0A2F7C] bg-[#DCEAFB] hover:bg-[#CBE0FA] border border-[#BFD6F4] whitespace-nowrap"
                      >
                        <BarChart3 className="w-3 h-3" />
                        <span>Report</span>
                      </button>
                    </div>

                    {/* Slim Doctor Pills with FULL Name + Count + Report Icon */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:flex-1 lg:items-center gap-1 lg:gap-1.5 min-w-0">
                      {orderedSurgeons.map((s) => {
                        const palette = SURGEON_COLORS[s.colorKey] || SURGEON_COLORS.indigo;
                        const count = doctorCountsInRange.map.get(s.name.trim().toLowerCase()) || 0;
                        const isSelected = calendarSurgeonFilter === s.name;
                        return (
                          <div
                            key={s.id}
                            className={`lg:flex-1 min-w-0 flex items-center justify-between gap-1.5 px-2.5 py-1 rounded-full border transition-colors ${
                              isSelected
                                ? 'bg-[#DCEAFB] border-[#0A2F7C]'
                                : calendarSurgeonFilter
                                ? 'bg-[#F8FAFE] border-[#E2ECF8] opacity-65 hover:opacity-100'
                                : 'bg-[#F4F8FE] border-[#DCE7F6] hover:bg-[#EAF2FD]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setCalendarSurgeonFilter((prev) => (prev === s.name ? '' : s.name))
                              }
                              className="inline-flex items-center gap-1.5 min-w-0 flex-1 text-left"
                              title={`Filter calendar to ${s.name}`}
                            >
                              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${palette.swatch}`} />
                              <span
                                className={`text-[11px] truncate ${
                                  isSelected
                                    ? 'font-extrabold text-[#0A2F7C]'
                                    : 'font-bold text-[#0C2046]'
                                }`}
                              >
                                {s.name}
                              </span>
                            </button>

                            <div className="inline-flex items-center gap-1 shrink-0">
                              <span
                                className={`inline-flex items-center justify-center min-w-[20px] h-[18px] px-1.5 rounded-full font-mono tabular-nums text-[10.5px] font-extrabold leading-none ${
                                  count > 0
                                    ? isSelected
                                      ? 'bg-[#0A2F7C] text-white'
                                      : 'bg-white text-[#0A2F7C] border border-[#BFD6F4]'
                                    : 'bg-white/80 text-[#64748B] border border-[#DCE5F2]'
                                }`}
                              >
                                {count}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setStatsInitialDoctor(s.name);
                                  setDoctorStatsOpen(true);
                                }}
                                className="w-5 h-5 inline-flex items-center justify-center rounded-full bg-white hover:bg-[#DCEAFB] text-[#0A2F7C] border border-[#BFD6F4] shrink-0"
                                title={`Monthly & Yearly Report for ${s.name}`}
                                aria-label={`Report for ${s.name}`}
                              >
                                <BarChart3 className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setStatsInitialDoctor(calendarSurgeonFilter);
                        setDoctorStatsOpen(true);
                      }}
                      className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold text-[#0A2F7C] bg-[#DCEAFB] hover:bg-[#CBE0FA] border border-[#BFD6F4] whitespace-nowrap shrink-0"
                    >
                      <BarChart3 className="w-3 h-3" />
                      <span>Report</span>
                    </button>
                  </div>
                </div>
              );
            })()}


            {dataLoading ? (
              <div className="bg-white border border-[#D2D9EC] rounded-xl p-14 text-center text-sm text-[#525E76]">
                Loading calendar...
              </div>
            ) : (
              <CalendarViews
                mode={calendarMode}
                currentDate={currentDate}
                surgeries={visibleCalendarEntries}
                surgeons={effectiveSurgeons}
                settings={settings}
                conflictMap={conflictMap}
                canEdit={canEdit}
                visitorMode={isVisitorMode}
                onSelectDate={setCurrentDate}
                onSwitchToDay={(d) => {
                  setCurrentDate(d);
                  setCalendarMode('day');
                }}
                onOpenSurgery={handleOpenSurgery}
                onEditSurgery={handleEditSurgeryDirect}
                onCreateAt={(dateStr, time) => handleOpenCreate(dateStr, time)}
                onQuickReschedule={handleQuickReschedule}
              />
            )}
          </>
        )}

        {section === 'ledger' && isAuthorized && (
          <ScheduleLedger
            surgeries={surgeries}
            settings={settings}
            conflictMap={conflictMap}
            canEdit={canEdit}
            onOpenSurgery={handleOpenSurgery}
            onCreateNew={() => handleOpenCreate()}
          />
        )}

        {section === 'surgeons' && isAuthorized && (
          <SurgeonsView
            surgeons={effectiveSurgeons}
            surgeries={surgeries}
            settings={settings}
            isAdmin={isAdmin}
            canEdit={canEdit}
            missingDefaultCount={missingDefaultDoctors.length}
            onSaveDefaultDoctors={handleSaveDefaultDoctors}
            onAddSurgeon={handleAddSurgeon}
            onUpdateSurgeonPhone={handleUpdateSurgeonPhone}
            onChangeColor={handleChangeSurgeonColor}
            onToggleActive={handleToggleSurgeonActive}
            onDeleteSurgeon={handleDeleteSurgeon}
          />
        )}

        {section === 'team' && isPrimaryAdmin && (
          <TeamAccessView
            staff={staffList}
            currentUserEmail={userEmail}
            onAddStaff={handleAddStaff}
            onUpdateStaff={handleUpdateStaff}
            onDeleteStaff={handleDeleteStaff}
          />
        )}

        {section === 'settings' && isAuthorized && (
          <SettingsView
            settings={settings}
            isAdmin={isAdmin}
            currentUser={user}
            onSaveSettings={handleSaveSettings}
          />
        )}
      </main>
      </div>

      {/* Clean Airy Medical Website Footer with Optional Download */}
      <footer className="relative z-10 bg-white/75 backdrop-blur-md border-t border-[#DCE7F6] mt-auto pb-24 md:pb-0 safe-bottom safe-x">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#4C6288]">
          <div className="flex items-center gap-2">
            <span className="font-display font-bold text-[#0B358A]">HTI Surgery Calendar</span>
            <span className="hidden sm:inline text-[#9AB1D0]">·</span>
            <span className="hidden sm:inline">Healthcare. Together.</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyWebsiteLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B358A] bg-white border border-[#CFE0F5] hover:bg-[#EDF4FC] rounded-full shadow-[0_2px_10px_rgba(11,53,138,0.06)] transition-all whitespace-nowrap"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Copy Link</span>
            </button>
            <PWAInstallButton />
          </div>
        </div>
      </footer>

      {/* Authorized Add / Edit / Reschedule Drawer */}
      {isAuthorized && (
        <SurgeryModal
          open={modalOpen}
          editingSurgery={editingSurgery}
          initialDate={modalInitialDate}
          initialTime={modalInitialTime}
          prefillPatient={prefillPatient}
          allSurgeries={surgeries}
          surgeons={effectiveSurgeons}
          settings={settings}
          canEdit={canEdit}
          isAdmin={isAdmin}
          saving={savingSurgery}
          onClose={() => setModalOpen(false)}
          onSave={handleSaveSurgery}
          onDelete={handleDeleteSurgery}
        />
      )}

      {/* Authorized Patient Phone ID / Case ID / Name Search Drawer */}
      {isAuthorized && (
        <PatientLookupModal
          open={searchOpen}
          query={searchQuery}
          onQueryChange={setSearchQuery}
          surgeries={surgeries}
          settings={settings}
          canEdit={canEdit}
          onClose={() => setSearchOpen(false)}
          onOpenSurgery={(surgery) => {
            setSearchOpen(false);
            handleOpenSurgery(surgery);
          }}
          onBookRepeat={(patient) => {
            setSearchOpen(false);
            handleOpenCreate(format(new Date(), 'yyyy-MM-dd'), '09:00', patient);
          }}
        />
      )}

      {/* Large Centered Surgery Details Popup (Visitor Zero-PII OR Full Staff Details) */}
      <SurgeryDetailsModal
        surgery={detailsSurgery}
        surgeons={effectiveSurgeons}
        visitorMode={isVisitorMode}
        canEdit={canEdit}
        isAdmin={isAdmin}
        onClose={() => setDetailsSurgery(null)}
        onEdit={(surgery) => handleEditSurgeryDirect(surgery)}
        onNotify={
          isAuthorized
            ? (surgery) => setNotifyState({ surgery, eventType: 'booked' })
            : undefined
        }
        onSignIn={handleSignIn}
      />

      {/* Pre-filled WhatsApp / SMS Notification Sender for Patient, Doctors & Admins */}
      {isAuthorized && (
        <NotifyModal
          surgery={notifyState?.surgery || null}
          initialEventType={notifyState?.eventType || 'booked'}
          surgeons={effectiveSurgeons}
          staffList={staffList}
          settings={settings}
          isAdmin={isPrimaryAdmin}
          clinicName={settings.clinicName}
          autoSendNote={notifyState?.autoSendNote}
          onClose={() => setNotifyState(null)}
        />
      )}

      {/* Doctor Monthly, Yearly & All-Time Surgery Report */}
      <DoctorStatsModal
        open={doctorStatsOpen}
        initialDoctor={statsInitialDoctor}
        initialDate={currentDate}
        entries={calendarEntries}
        surgeons={effectiveSurgeons}
        visitorMode={isVisitorMode}
        onClose={() => setDoctorStatsOpen(false)}
        onOpenSurgery={handleOpenSurgery}
        onJumpToCalendar={(targetDate, doctorName) => {
          setCurrentDate(targetDate);
          setCalendarMode('month');
          setCalendarSurgeonFilter(doctorName);
        }}
      />

      <LoginModal
        open={loginModalOpen}
        currentUser={user}
        onClose={() => setLoginModalOpen(false)}
        onVerified={() => setAuthRefreshKey((k) => k + 1)}
        onSuccess={(msg) => showToast(msg)}
      />

      <MobileBottomNav
        section={section}
        calendarMode={calendarMode}
        isAuthorized={isAuthorized}
        isAdmin={isPrimaryAdmin}
        canEdit={canEdit}
        hasSurgeries={surgeries.length > 0}
        userEmail={userEmail}
        userDisplayName={myStaffRecord?.name || user?.displayName || undefined}
        roleLabel={effectiveRole || undefined}
        onSelectSection={setSection}
        onSelectCalendarMode={setCalendarMode}
        onJumpToday={() => {
          setCurrentDate(new Date());
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenAdd={() => handleOpenCreate()}
        onOpenReports={() => {
          setStatsInitialDoctor(calendarSurgeonFilter);
          setDoctorStatsOpen(true);
        }}
        onOpenLogin={handleSignIn}
        onExportExcel={() =>
          exportSurgeriesExcel(
            surgeries,
            `HTI-Surgery-Calendar-${new Date().toISOString().slice(0, 10)}.xlsx`
          )
        }
        onCopyLink={handleCopyWebsiteLink}
        onSignOut={handleSignOut}
      />

      <OfflineBanner />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ClinicApp />
    </ErrorBoundary>
  );
}
