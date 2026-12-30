import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDays,
  addMonths,
  addWeeks,
  endOfWeek,
  format,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from 'date-fns';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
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
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Lock,
  LogIn,
  LogOut,
  MoreVertical,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Table2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_CLINIC_DOCTORS,
  DEFAULT_CLINIC_SETTINGS,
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
  googleProvider,
  handleFirestoreError,
  testConnection,
} from './lib/firebase';
import {
  buildConflictMap,
  detectConflicts,
  formatDuration,
  formatTimeRange,
  normalizeEmail,
} from './lib/validation';
import { exportSurgeriesExcel } from './lib/exportExcel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandLogo } from './components/LoginScreen';
import { CalendarViews } from './components/CalendarViews';
import { SurgeryModal, type SurgeryFormPayload } from './components/SurgeryModal';
import { PatientLookupModal } from './components/PatientLookupModal';
import { ScheduleLedger } from './components/ScheduleLedger';
import { SurgeonsView } from './components/SurgeonsView';
import { TeamAccessView } from './components/TeamAccessView';
import { SettingsView } from './components/SettingsView';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';

interface ToastState {
  message: string;
  tone: 'info' | 'warning';
}

interface PrefillPatient {
  name: string;
  phone: string;
  country: string;
  referredBy: string;
}

function slotToCalendarEntry(slot: PublicSlot): Surgery {
  return {
    id: slot.id,
    surgeryDate: slot.surgeryDate,
    startTime: slot.startTime,
    durationMinutes: slot.durationMinutes,
    surgeonName: slot.surgeonName,
    procedureType: slot.procedureType,
    procedureOther: '',
    status: slot.status,
    patientName: 'Booked Slot',
    patientPhone: '',
    patientPhoneCountry: 'PK',
    referredBy: '',
    assistantName: '',
    graftCount: 0,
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
  const [signingIn, setSigningIn] = useState(false);

  const [roleLoading, setRoleLoading] = useState(false);
  const [myStaffRecord, setMyStaffRecord] = useState<StaffMember | null>(null);
  const [accessChecked, setAccessChecked] = useState(false);

  const [section, setSection] = useState<AppSection>('calendar');
  const [calendarMode, setCalendarMode] = useState<CalendarMode>('month');
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
  const [calendarSurgeonFilter, setCalendarSurgeonFilter] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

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

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [visitorSlotModal, setVisitorSlotModal] = useState<Surgery | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, tone: 'info' | 'warning' = 'info') => {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3600);
  }, []);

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

  // Resolve staff access for signed-in Gmail user
  useEffect(() => {
    if (!authReady || !user || !userEmail) return;

    let cancelled = false;
    setRoleLoading(true);
    setAccessChecked(false);

    const resolveAccess = async () => {
      const staffDocRef = doc(db, 'staff', userEmail);
      try {
        const snap = await getDoc(staffDocRef);
        if (cancelled) return;

        if (snap.exists()) {
          setMyStaffRecord(snap.data() as StaffMember);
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
            handleFirestoreError(error, OperationType.GET, `staff/${userEmail}`);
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
  }, [authReady, user, userEmail, isVerifiedBootstrappedAdmin]);

  const effectiveRole: StaffRole | null = isVerifiedBootstrappedAdmin
    ? 'admin'
    : myStaffRecord?.active
    ? myStaffRecord.role
    : null;

  const isAuthorized = effectiveRole !== null;
  const isAdmin = effectiveRole === 'admin';
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'editor';
  const isVisitorMode = !isAuthorized;

  // Non-PII publicSlots listener (runs for passwordless visitors immediately!)
  useEffect(() => {
    if (!authReady || isAuthorized) return;
    setDataLoading(true);
    const q = query(collection(db, 'publicSlots'), orderBy('surgeryDate', 'asc'), limit(500));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setPublicSlots(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<PublicSlot, 'id'>),
            id: d.id,
          }))
        );
        setDataLoading(false);
      },
      (error) => {
        setDataLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'publicSlots');
      }
    );
    return unsub;
  }, [authReady, isAuthorized]);

  // Authorized staff full listeners
  useEffect(() => {
    if (!authReady || !user || !isAuthorized) return;
    setDataLoading(true);

    const surgeriesQuery = query(
      collection(db, 'surgeries'),
      orderBy('surgeryDate', 'asc'),
      limit(500)
    );
    const unsubSurgeries = onSnapshot(
      surgeriesQuery,
      (snap) => {
        setSurgeries(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<Surgery, 'id'>),
            id: d.id,
          }))
        );
        setDataLoading(false);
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
        if (snap.exists()) setSettings(snap.data() as ClinicSettings);
      },
      (error) => handleFirestoreError(error, OperationType.GET, 'settings/clinic')
    );

    return () => {
      unsubSurgeries();
      unsubSurgeons();
      unsubSettings();
    };
  }, [authReady, user, isAuthorized]);

  // Admin-only staff list listener
  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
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
  }, [authReady, user, isAdmin]);

  // One-time sync helper for Admin: ensure existing surgeries have publicSlots projections
  const handleSyncPublicSlots = useCallback(async () => {
    if (!isAdmin || surgeries.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const s of surgeries.slice(0, 200)) {
        batch.set(doc(db, 'publicSlots', s.id), {
          surgeryDate: s.surgeryDate,
          startTime: s.startTime,
          durationMinutes: s.durationMinutes,
          surgeonName: s.surgeonName,
          procedureType: s.procedureType,
          status: s.status,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast('Visitor calendar slots synced');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'publicSlots');
    }
  }, [isAdmin, surgeries, showToast]);

  const calendarEntries = useMemo(
    () => (isAuthorized ? surgeries : publicSlots.map(slotToCalendarEntry)),
    [isAuthorized, surgeries, publicSlots]
  );

  const conflictMap = useMemo(() => buildConflictMap(calendarEntries), [calendarEntries]);

  const visibleCalendarEntries = useMemo(() => {
    if (!calendarSurgeonFilter) return calendarEntries;
    return calendarEntries.filter((s) => s.surgeonName === calendarSurgeonFilter);
  }, [calendarEntries, calendarSurgeonFilter]);

  // Merge saved Firestore surgeons with the clinic's 3 default doctors so they are always selectable & color-coded
  const effectiveSurgeons = useMemo<Surgeon[]>(() => {
    const existingNames = new Set(surgeons.map((s) => s.name.trim().toLowerCase()));
    const defaults: Surgeon[] = DEFAULT_CLINIC_DOCTORS.filter(
      (d) => !existingNames.has(d.name.trim().toLowerCase())
    ).map((d) => ({
      ...d,
      active: true,
      createdByUid: 'default',
    }));
    return [...surgeons, ...defaults];
  }, [surgeons]);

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
    for (const c of calendarEntries) if (c.surgeonName) names.add(c.surgeonName);
    return Array.from(names);
  }, [effectiveSurgeons, calendarEntries]);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in successfully');
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        showToast('Google sign-in was blocked. Please allow popups and retry.', 'warning');
      }
    } finally {
      setSigningIn(false);
    }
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
    if (isVisitorMode) {
      setVisitorSlotModal(surgery);
      return;
    }
    setPrefillPatient(null);
    setEditingSurgery(surgery);
    setModalInitialDate(surgery.surgeryDate);
    setModalInitialTime(surgery.startTime);
    setModalOpen(true);
  };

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
        status: payload.status,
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
        showToast(`Updated ${payload.patientName}`);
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
        showToast(`Booked ${payload.patientName} (${payload.caseId})`);
      }
      setModalOpen(false);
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
    const conflicts = detectConflicts(
      { ...surgery, surgeryDate: newDateStr },
      surgeries
    ).filter((c) => c.isPersonnelConflict);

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
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      if (conflicts.length > 0) {
        showToast(
          `Moved to ${newDateStr} — overlap with ${conflicts[0].surgery.patientName}`,
          'warning'
        );
      } else {
        showToast(`Rescheduled ${surgery.patientName} to ${newDateStr}`);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `surgeries/${surgery.id}`);
    }
  };

  const handleAddSurgeon = async (payload: {
    name: string;
    title: string;
    kind: SurgeonKind;
    colorKey: SurgeonColorKey;
  }) => {
    if (!user || !isAdmin) return;
    try {
      const ref = doc(collection(db, 'surgeons'));
      await setDoc(ref, {
        ...payload,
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

  const handleAddStaff = async (payload: { email: string; name: string; role: StaffRole }) => {
    if (!isAdmin || !userEmail) return;
    try {
      await setDoc(doc(db, 'staff', payload.email), {
        email: payload.email,
        name: payload.name,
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
    patch: { role?: StaffRole; active?: boolean }
  ) => {
    if (!isAdmin) return;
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
    if (!isAdmin) return;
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
    <div className="min-h-screen bg-[#F6F7F9] flex flex-col">
      {/* Compact Streamlined Calendar-First Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E2E6EC] px-3 sm:px-5 h-14 flex items-center justify-between gap-2 sm:gap-4 shrink-0">
        {/* Left: Logo + Back/Title */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          {section !== 'calendar' ? (
            <button
              type="button"
              onClick={() => setSection('calendar')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#232C8A] hover:underline whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Calendar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCurrentDate(new Date())}
              className="flex items-center gap-2 min-w-0"
            >
              <BrandLogo className="w-8 h-8" />
              <span className="font-display text-sm sm:text-base font-bold text-[#181E2E] tracking-tight whitespace-nowrap">
                HTI Calendar
              </span>
            </button>
          )}
        </div>

        {/* Center: Search by Patient Name, Phone ID, or Case ID (Authorized Staff Only) */}
        {isAuthorized && section === 'calendar' && (
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="hidden md:flex items-center gap-2 flex-1 max-w-sm px-3 py-1.5 text-xs text-[#586276] bg-[#F6F7F9] border border-[#E2E6EC] hover:border-[#232C8A] rounded-lg transition-colors text-left"
          >
            <Search className="w-3.5 h-3.5 text-[#7B8599] shrink-0" />
            <span className="truncate">Search name, phone ID, or Case ID...</span>
          </button>
        )}

        {/* Right: Essential actions only */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isAuthorized && (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="md:hidden p-2 text-[#334155] hover:bg-[#F6F7F9] rounded-lg border border-[#E2E6EC]"
              aria-label="Search patient or phone ID"
              title="Search patient, phone ID, or Case ID"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          <PWAInstallButton compact />

          {isAuthorized && (
            <button
              type="button"
              disabled={surgeries.length === 0}
              onClick={() =>
                exportSurgeriesExcel(
                  surgeries,
                  settings.currency,
                  `HTI-Surgery-Calendar-${new Date().toISOString().slice(0, 10)}.xlsx`
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#15803D] bg-white border border-[#BBF7D0] hover:bg-[#F0FDF4] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              title="Download full Excel sheet (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Excel</span>
            </button>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={() => handleOpenCreate()}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#232C8A] hover:bg-[#1A226F] rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          )}

          {!isAuthorized ? (
            <button
              type="button"
              disabled={signingIn || roleLoading}
              onClick={handleSignIn}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#232C8A] hover:bg-[#1A226F] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{signingIn ? 'Signing in...' : user ? 'Switch Gmail' : 'Admin Sign In'}</span>
            </button>
          ) : (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="p-1.5 text-[#334155] hover:bg-[#F6F7F9] rounded-lg border border-[#E2E6EC]"
                aria-label="More options"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-60 bg-white border border-[#D5DBE5] rounded-xl shadow-lg overflow-hidden z-50">
                  <div className="px-3.5 py-2.5 border-b border-[#EDF0F4] bg-[#FAFBFC]">
                    <div className="text-xs font-semibold text-[#181E2E] truncate">
                      {myStaffRecord?.name || user?.displayName || 'Clinic Staff'}
                    </div>
                    <div className="text-[11px] font-mono text-[#586276] truncate">{userEmail}</div>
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
                      className="w-full text-left px-3.5 py-2 hover:bg-[#F6F7F9] text-[#181E2E] flex items-center gap-2.5"
                    >
                      <Search className="w-3.5 h-3.5 text-[#586276]" />
                      <span>Calendar View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSection('ledger');
                        setMenuOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-[#F6F7F9] text-[#181E2E] flex items-center gap-2.5"
                    >
                      <Table2 className="w-3.5 h-3.5 text-[#586276]" />
                      <span>Full Table / Ledger</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSection('surgeons');
                        setMenuOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-[#F6F7F9] text-[#181E2E] flex items-center gap-2.5"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-[#586276]" />
                      <span>Surgeons Directory</span>
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setSection('team');
                          setMenuOpen(false);
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-[#F6F7F9] text-[#181E2E] flex items-center gap-2.5"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-[#586276]" />
                        <span>Team Access (Gmail)</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSection('settings');
                        setMenuOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-[#F6F7F9] text-[#181E2E] flex items-center gap-2.5"
                    >
                      <Settings className="w-3.5 h-3.5 text-[#586276]" />
                      <span>Clinic Settings</span>
                    </button>
                    {isAdmin && surgeries.length > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          setMenuOpen(false);
                          await handleSyncPublicSlots();
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-[#F6F7F9] text-[#232C8A] font-medium"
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
      </header>

      {/* Subtle notice if someone signed in with an unauthorized Gmail account */}
      {authReady && accessChecked && user && !isAuthorized && (
        <div className="bg-[#FEF2F2] border-b border-[#F5C2C4] px-4 py-2 text-xs text-[#991B1B] flex flex-wrap items-center justify-between gap-2">
          <span>
            Signed in as <strong className="font-mono">{user.email}</strong> (not authorized for
            patient details). Showing read-only visitor calendar slots.
          </span>
          <button
            type="button"
            onClick={handleSignOut}
            className="font-semibold underline underline-offset-2 whitespace-nowrap"
          >
            Sign out
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 p-3 sm:p-5 max-w-[1600px] w-full mx-auto space-y-3.5">
        {section === 'calendar' && (
          <>
            {/* Compact Calendar Navigation Row */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentDate(new Date())}
                  className="px-2.5 py-1.5 text-xs font-medium text-[#181E2E] bg-white border border-[#D5DBE5] hover:bg-[#F6F7F9] rounded-lg whitespace-nowrap"
                >
                  Today
                </button>
                <div className="inline-flex items-center bg-white border border-[#D5DBE5] rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => handleStepDate(-1)}
                    className="p-1.5 text-[#586276] hover:text-[#181E2E] hover:bg-[#F6F7F9] border-r border-[#E2E6EC]"
                    aria-label="Previous"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepDate(1)}
                    className="p-1.5 text-[#586276] hover:text-[#181E2E] hover:bg-[#F6F7F9]"
                    aria-label="Next"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <h1 className="font-display text-sm sm:text-lg font-bold text-[#181E2E] ml-0.5 whitespace-nowrap">
                  {dateRangeLabel}
                </h1>
              </div>

              <div className="flex items-center gap-2">
                {isVisitorMode && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs text-[#586276] mr-1">
                    <Lock className="w-3 h-3" />
                    <span>Visitor view (slots only)</span>
                  </span>
                )}

                {uniqueSurgeonNames.length > 0 && (
                  <select
                    value={calendarSurgeonFilter}
                    onChange={(e) => setCalendarSurgeonFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-white border border-[#D5DBE5] rounded-lg text-[#334155] focus:outline-none focus:border-[#232C8A] max-w-[140px]"
                  >
                    <option value="">All surgeons</option>
                    {uniqueSurgeonNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                )}

                <div
                  className="inline-flex items-center p-0.5 bg-[#E9ECF2] rounded-lg"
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
                      className={`px-2.5 sm:px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                        calendarMode === m
                          ? 'bg-white text-[#181E2E] shadow-xs'
                          : 'text-[#586276] hover:text-[#181E2E]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {dataLoading ? (
              <div className="bg-white border border-[#E2E6EC] rounded-xl p-14 text-center text-sm text-[#586276]">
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
            surgeons={surgeons}
            surgeries={surgeries}
            settings={settings}
            isAdmin={isAdmin}
            missingDefaultCount={missingDefaultDoctors.length}
            onSaveDefaultDoctors={handleSaveDefaultDoctors}
            onAddSurgeon={handleAddSurgeon}
            onToggleActive={handleToggleSurgeonActive}
            onDeleteSurgeon={handleDeleteSurgeon}
          />
        )}

        {section === 'team' && isAdmin && (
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
            onSaveSettings={handleSaveSettings}
          />
        )}
      </main>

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

      {/* Visitor Read-Only Booked Slot Detail Modal (Zero PII) */}
      {visitorSlotModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#181E2E]/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white border border-[#E2E6EC] rounded-xl p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#181E2E]">
                  Booked Surgery Slot
                </h2>
                <p className="text-xs font-mono tabular-nums text-[#586276] mt-0.5">
                  {visitorSlotModal.surgeryDate} ·{' '}
                  {formatTimeRange(visitorSlotModal.startTime, visitorSlotModal.durationMinutes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVisitorSlotModal(null)}
                className="p-1 text-[#7B8599] hover:text-[#181E2E]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="mt-4 space-y-2 text-xs border-t border-b border-[#EDF0F4] py-3">
              <div className="flex justify-between gap-3">
                <dt className="text-[#586276]">Procedure</dt>
                <dd className="font-medium text-[#181E2E] text-right">
                  {visitorSlotModal.procedureType}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#586276]">Surgeon</dt>
                <dd className="font-medium text-[#181E2E]">{visitorSlotModal.surgeonName}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#586276]">Duration</dt>
                <dd className="font-mono text-[#181E2E]">
                  {formatDuration(visitorSlotModal.durationMinutes)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#586276]">Status</dt>
                <dd className="font-medium text-[#181E2E]">{visitorSlotModal.status}</dd>
              </div>
            </dl>

            <p className="mt-3 text-[11px] text-[#586276] leading-relaxed">
              Patient names, phone numbers, financial details, and editing are protected for
              authorized clinic staff only.
            </p>

            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setVisitorSlotModal(null)}
                className="flex-1 px-3 py-2 text-xs font-medium text-[#334155] border border-[#D5DBE5] rounded-lg hover:bg-[#F6F7F9]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setVisitorSlotModal(null);
                  handleSignIn();
                }}
                className="flex-1 px-3 py-2 text-xs font-medium text-white bg-[#232C8A] hover:bg-[#1A226F] rounded-lg"
              >
                Admin Sign In
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineBanner />

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg border text-xs font-medium shadow-md ${
            toast.tone === 'warning'
              ? 'bg-[#FEF2F2] border-[#F5C2C4] text-[#991B1B]'
              : 'bg-[#181E2E] border-[#181E2E] text-white'
          }`}
          role="status"
        >
          {toast.message}
        </div>
      )}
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
