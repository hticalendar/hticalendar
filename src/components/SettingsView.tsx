import { useEffect, useState } from 'react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  updatePassword,
  type User,
} from 'firebase/auth';
import { Check, KeyRound, Save } from 'lucide-react';
import {
  CURRENCIES,
  CURRENCY_META,
  DEFAULT_NOTIFY_PHONE,
  type ClinicSettings,
  type CurrencyCode,
} from '../types/clinic';
import { auth } from '../lib/firebase';
import { LIMITS, normalizePhoneToE164 } from '../lib/validation';

interface SettingsViewProps {
  settings: ClinicSettings;
  isAdmin: boolean;
  currentUser?: User | null;
  onSaveSettings: (next: Omit<ClinicSettings, 'updatedByEmail' | 'updatedAt'>) => Promise<void>;
}

export function SettingsView({
  settings,
  isAdmin,
  currentUser,
  onSaveSettings,
}: SettingsViewProps) {
  const [clinicName, setClinicName] = useState(settings.clinicName);
  const [currency, setCurrency] = useState<CurrencyCode>(settings.currency);
  const [defaultRatePerGraft, setDefaultRatePerGraft] = useState(String(settings.defaultRatePerGraft));
  const [defaultDurationMinutes, setDefaultDurationMinutes] = useState(settings.defaultDurationMinutes);
  const [openHour, setOpenHour] = useState(settings.openHour);
  const [closeHour, setCloseHour] = useState(settings.closeHour);
  const [adminNotifyPhone1, setAdminNotifyPhone1] = useState(
    settings.adminNotifyPhone1 ?? DEFAULT_NOTIFY_PHONE
  );
  const [adminNotifyPhone2, setAdminNotifyPhone2] = useState(
    settings.adminNotifyPhone2 ?? DEFAULT_NOTIFY_PHONE
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  const hasPasswordProvider = Boolean(
    currentUser?.providerData?.some((p) => p.providerId === 'password')
  );

  useEffect(() => {
    setClinicName(settings.clinicName);
    setCurrency(settings.currency);
    setDefaultRatePerGraft(String(settings.defaultRatePerGraft));
    setDefaultDurationMinutes(settings.defaultDurationMinutes);
    setOpenHour(settings.openHour);
    setCloseHour(settings.closeHour);
    setAdminNotifyPhone1(settings.adminNotifyPhone1 ?? DEFAULT_NOTIFY_PHONE);
    setAdminNotifyPhone2(settings.adminNotifyPhone2 ?? DEFAULT_NOTIFY_PHONE);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setError(null);
    setSavedNotice(false);

    if (!clinicName.trim()) {
      setError('Clinic name is required.');
      return;
    }
    if (closeHour <= openHour) {
      setError('Closing hour must be later than opening hour.');
      return;
    }
    const rate = Number(defaultRatePerGraft);
    if (!Number.isFinite(rate) || rate < 0 || rate > LIMITS.rateMax) {
      setError(`Default rate must be between 0 and ${LIMITS.rateMax.toLocaleString()}.`);
      return;
    }

    let phone1 = '';
    if (adminNotifyPhone1.trim()) {
      const parsed1 = normalizePhoneToE164(adminNotifyPhone1, 'PK');
      if (!parsed1.valid) {
        setError('Admin 1 notification phone number is invalid.');
        return;
      }
      phone1 = parsed1.e164;
    }

    let phone2 = '';
    if (adminNotifyPhone2.trim()) {
      const parsed2 = normalizePhoneToE164(adminNotifyPhone2, 'PK');
      if (!parsed2.valid) {
        setError('Admin 2 notification phone number is invalid.');
        return;
      }
      phone2 = parsed2.e164;
    }

    setSaving(true);
    try {
      await onSaveSettings({
        clinicName: clinicName.trim().slice(0, LIMITS.clinicNameMax),
        currency,
        defaultRatePerGraft: Math.round(rate * 100) / 100,
        defaultDurationMinutes,
        openHour,
        closeHour,
        adminNotifyPhone1: phone1,
        adminNotifyPhone2: phone2,
      });
      setAdminNotifyPhone1(phone1);
      setAdminNotifyPhone2(phone2);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !currentUser.email) return;
    setPwError(null);
    setPwSuccess(null);

    if (newPassword.length < 6) {
      setPwError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('New passwords do not match.');
      return;
    }

    setPwBusy(true);
    try {
      const cred = EmailAuthProvider.credential(currentUser.email, currentPassword);
      await reauthenticateWithCredential(currentUser, cred);
      await updatePassword(currentUser, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwSuccess('Password updated successfully.');
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setPwError('Current password is incorrect.');
      } else if (code === 'auth/weak-password') {
        setPwError('Please choose a stronger password (at least 6 characters).');
      } else {
        setPwError('Could not update password right now. Please try again.');
      }
    } finally {
      setPwBusy(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!currentUser?.email) return;
    setPwError(null);
    setPwSuccess(null);
    setPwBusy(true);
    try {
      await sendPasswordResetEmail(auth, currentUser.email);
      setPwSuccess(`Password link sent to ${currentUser.email}. Check your inbox.`);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/operation-not-allowed') {
        setPwError('Enable Email/Password in Firebase Console → Authentication → Sign-in method first.');
      } else {
        setPwError('Could not send password email right now. Please try again.');
      }
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E2E6EC] rounded-xl p-5 sm:p-6 space-y-6"
      >
        <div className="pb-4 border-b border-[#EDF0F4]">
          <h2 className="font-display text-base font-semibold text-[#181E2E]">
            Clinic Preferences
          </h2>
          <p className="text-xs text-[#586276] mt-0.5">
            {isAdmin
              ? 'Default currency, pricing rate, and operating hours apply across all staff views.'
              : 'Read-only view. Only clinic administrators can modify these settings.'}
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#F5C2C4] text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#334155] mb-1.5">Clinic Name</label>
            <input
              type="text"
              value={clinicName}
              disabled={!isAdmin}
              maxLength={LIMITS.clinicNameMax}
              onChange={(e) => setClinicName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">Currency</label>
            <select
              value={currency}
              disabled={!isAdmin}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
            >
              {CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {CURRENCY_META[code].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              Default Rate Per Graft ({CURRENCY_META[currency].symbol})
            </label>
            <input
              type="number"
              min={0}
              max={LIMITS.rateMax}
              step="0.01"
              value={defaultRatePerGraft}
              disabled={!isAdmin}
              onChange={(e) => setDefaultRatePerGraft(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              Default Surgery Duration
            </label>
            <select
              value={defaultDurationMinutes}
              disabled={!isAdmin}
              onChange={(e) => setDefaultDurationMinutes(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
            >
              <option value={180}>3 hours</option>
              <option value={240}>4 hours</option>
              <option value={300}>5 hours</option>
              <option value={360}>6 hours</option>
              <option value={420}>7 hours</option>
              <option value={480}>8 hours</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">Open Hour</label>
              <select
                value={openHour}
                disabled={!isAdmin}
                onChange={(e) => setOpenHour(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
              >
                {Array.from({ length: 16 }, (_, i) => i + 5).map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">Close Hour</label>
              <select
                value={closeHour}
                disabled={!isAdmin}
                onChange={(e) => setCloseHour(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
              >
                {Array.from({ length: 14 }, (_, i) => i + 11).map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="sm:col-span-2 pt-3 border-t border-[#EDF0F4]">
            <h3 className="text-xs font-semibold text-[#181E2E]">
              Admin Notification Numbers (WhatsApp / SMS)
            </h3>
            <p className="text-[11px] text-[#586276] mt-0.5">
              Both numbers receive notifications when surgeries are booked, updated, or due in 2
              hours.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              Admin 1 Phone Number
            </label>
            <input
              type="tel"
              value={adminNotifyPhone1}
              disabled={!isAdmin}
              placeholder="+923015654336"
              onChange={(e) => setAdminNotifyPhone1(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              Admin 2 Phone Number
            </label>
            <input
              type="tel"
              value={adminNotifyPhone2}
              disabled={!isAdmin}
              placeholder="+923015654336"
              onChange={(e) => setAdminNotifyPhone2(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
            />
          </div>
        </div>

        {isAdmin && (
          <div className="pt-4 border-t border-[#EDF0F4] flex items-center justify-between gap-3">
            <div className="text-xs text-[#15803D] flex items-center gap-1.5">
              {savedNotice && (
                <>
                  <Check className="w-4 h-4" />
                  <span>Clinic preferences saved</span>
                </>
              )}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#232C8A] hover:bg-[#1A226F] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        )}
      </form>

      {/* Account Password Section */}
      {currentUser?.email && (
        <div className="bg-white border border-[#E2E6EC] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="pb-3 border-b border-[#EDF0F4] flex items-start gap-2.5">
            <KeyRound className="w-4 h-4 text-[#232C8A] mt-0.5 shrink-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#181E2E]">
                Account Password
              </h2>
              <p className="text-xs text-[#586276] mt-0.5">
                Signed in as <span className="font-mono">{currentUser.email}</span>. Update your
                login password anytime.
              </p>
            </div>
          </div>

          {pwError && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#F5C2C4] text-xs text-[#991B1B]">
              {pwError}
            </div>
          )}
          {pwSuccess && (
            <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{pwSuccess}</span>
            </div>
          )}

          {hasPasswordProvider ? (
            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    New Password
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A]"
                  />
                </div>
              </div>
              <div className="pt-1 flex justify-end">
                <button
                  type="submit"
                  disabled={pwBusy}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#232C8A] hover:bg-[#1A226F] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{pwBusy ? 'Updating...' : 'Change Password'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#525E76] max-w-md">
                You are signed in with Google. Send yourself a link to set or reset a direct
                password login for this account.
              </p>
              <button
                type="button"
                disabled={pwBusy}
                onClick={handleSendResetEmail}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#1E2677] bg-white border border-[#C8D1E8] hover:bg-[#EEF1FC] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{pwBusy ? 'Sending...' : 'Send Password Setup Email'}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
