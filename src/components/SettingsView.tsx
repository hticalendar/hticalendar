import { useEffect, useState } from 'react';
import { Check, Save } from 'lucide-react';
import {
  CURRENCIES,
  CURRENCY_META,
  type ClinicSettings,
  type CurrencyCode,
} from '../types/clinic';
import { LIMITS } from '../lib/validation';

interface SettingsViewProps {
  settings: ClinicSettings;
  isAdmin: boolean;
  onSaveSettings: (next: Omit<ClinicSettings, 'updatedByEmail' | 'updatedAt'>) => Promise<void>;
}

export function SettingsView({ settings, isAdmin, onSaveSettings }: SettingsViewProps) {
  const [clinicName, setClinicName] = useState(settings.clinicName);
  const [currency, setCurrency] = useState<CurrencyCode>(settings.currency);
  const [defaultRatePerGraft, setDefaultRatePerGraft] = useState(String(settings.defaultRatePerGraft));
  const [defaultDurationMinutes, setDefaultDurationMinutes] = useState(settings.defaultDurationMinutes);
  const [openHour, setOpenHour] = useState(settings.openHour);
  const [closeHour, setCloseHour] = useState(settings.closeHour);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setClinicName(settings.clinicName);
    setCurrency(settings.currency);
    setDefaultRatePerGraft(String(settings.defaultRatePerGraft));
    setDefaultDurationMinutes(settings.defaultDurationMinutes);
    setOpenHour(settings.openHour);
    setCloseHour(settings.closeHour);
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

    setSaving(true);
    try {
      await onSaveSettings({
        clinicName: clinicName.trim().slice(0, LIMITS.clinicNameMax),
        currency,
        defaultRatePerGraft: Math.round(rate * 100) / 100,
        defaultDurationMinutes,
        openHour,
        closeHour,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E2E6EC] rounded-xl p-6 space-y-6"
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
    </div>
  );
}
