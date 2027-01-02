import { useMemo, useState } from 'react';
import { Check, Pencil, Phone, Plus, Trash2, UserCheck, X } from 'lucide-react';
import {
  SURGEON_COLORS,
  SURGEON_COLOR_KEYS,
  SURGEON_KINDS,
  type ClinicSettings,
  type Surgeon,
  type SurgeonColorKey,
  type SurgeonKind,
  type Surgery,
} from '../types/clinic';
import { LIMITS, formatPhonePretty, normalizePhoneToE164 } from '../lib/validation';

interface SurgeonsViewProps {
  surgeons: Surgeon[];
  surgeries: Surgery[];
  settings: ClinicSettings;
  isAdmin: boolean;
  canEdit: boolean;
  missingDefaultCount?: number;
  onSaveDefaultDoctors?: () => Promise<void>;
  onAddSurgeon: (payload: {
    name: string;
    title: string;
    phone?: string;
    kind: SurgeonKind;
    colorKey: SurgeonColorKey;
  }) => Promise<void>;
  onUpdateSurgeonPhone: (surgeon: Surgeon, phone: string) => Promise<void>;
  onChangeColor: (surgeon: Surgeon, colorKey: SurgeonColorKey) => Promise<void>;
  onToggleActive: (surgeon: Surgeon) => Promise<void>;
  onDeleteSurgeon: (surgeon: Surgeon) => Promise<void>;
}

export function SurgeonsView({
  surgeons,
  surgeries,
  isAdmin,
  canEdit,
  missingDefaultCount = 0,
  onSaveDefaultDoctors,
  onAddSurgeon,
  onUpdateSurgeonPhone,
  onChangeColor,
  onToggleActive,
  onDeleteSurgeon,
}: SurgeonsViewProps) {
  const [name, setName] = useState('');
  const [title, setTitle] = useState('Lead Surgeon');
  const [phone, setPhone] = useState('');
  const [kind, setKind] = useState<SurgeonKind>('surgeon');
  const [colorKey, setColorKey] = useState<SurgeonColorKey>('indigo');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [colorPickerId, setColorPickerId] = useState<string | null>(null);
  const [editingPhoneId, setEditingPhoneId] = useState<string | null>(null);
  const [editingPhoneVal, setEditingPhoneVal] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [savingPhone, setSavingPhone] = useState(false);

  const statsMap = useMemo(() => {
    const map = new Map<string, { leadCases: number; assistCases: number; grafts: number }>();
    for (const s of surgeries) {
      if (s.status === 'Cancelled') continue;
      if (s.surgeonName) {
        const key = s.surgeonName.trim().toLowerCase();
        const cur = map.get(key) || { leadCases: 0, assistCases: 0, grafts: 0 };
        cur.leadCases += 1;
        cur.grafts += s.graftCount;
        map.set(key, cur);
      }
      if (s.assistantName) {
        const key = s.assistantName.trim().toLowerCase();
        const cur = map.get(key) || { leadCases: 0, assistCases: 0, grafts: 0 };
        cur.assistCases += 1;
        map.set(key, cur);
      }
    }
    return map;
  }, [surgeries]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setError(null);
    if (!name.trim()) {
      setError('Enter the surgeon or assistant name.');
      return;
    }
    let normalizedPhone = '';
    if (phone.trim()) {
      const parsed = normalizePhoneToE164(phone.trim(), 'PK');
      if (!parsed.valid) {
        setError('Enter a valid phone number (e.g. 03001234567 or +923001234567).');
        return;
      }
      normalizedPhone = parsed.e164;
    }
    setSaving(true);
    try {
      await onAddSurgeon({
        name: name.trim().slice(0, LIMITS.surgeonNameMax),
        title: title.trim().slice(0, LIMITS.surgeonTitleMax) || 'Surgeon',
        phone: normalizedPhone,
        kind,
        colorKey,
      });
      setName('');
      setPhone('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add team member.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveInlinePhone = async (surgeon: Surgeon) => {
    setPhoneError(null);
    let nextPhone = '';
    if (editingPhoneVal.trim()) {
      const parsed = normalizePhoneToE164(editingPhoneVal.trim(), 'PK');
      if (!parsed.valid) {
        setPhoneError('Enter a valid phone number (e.g. +923001234567).');
        return;
      }
      nextPhone = parsed.e164;
    }
    setSavingPhone(true);
    try {
      await onUpdateSurgeonPhone(surgeon, nextPhone);
      setEditingPhoneId(null);
      setEditingPhoneVal('');
    } catch (err) {
      setPhoneError(err instanceof Error ? err.message : 'Unable to save phone number.');
    } finally {
      setSavingPhone(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Directory list */}
      <div className={`${isAdmin ? 'lg:col-span-8' : 'lg:col-span-12'} bg-white border border-[#E2E6EC] rounded-xl overflow-hidden`}>
        <div className="px-5 py-4 border-b border-[#E2E6EC] bg-[#FAFBFC] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#181E2E]">
              Surgeons & Assistants Directory
            </h2>
            <p className="text-xs text-[#586276] mt-0.5">
              Active team members appear in booking dropdowns and color-coded calendar blocks.
            </p>
          </div>
          {isAdmin && missingDefaultCount > 0 && onSaveDefaultDoctors && (
            <button
              type="button"
              onClick={onSaveDefaultDoctors}
              className="px-3 py-1.5 text-xs font-medium text-white bg-[#232C8A] hover:bg-[#1A226F] rounded-lg transition-colors whitespace-nowrap"
            >
              Save Clinic Doctors ({missingDefaultCount})
            </button>
          )}
        </div>

        {surgeons.length === 0 ? (
          <div className="p-10 text-center">
            <UserCheck className="w-8 h-8 text-[#98A2B3] mx-auto" />
            <h3 className="mt-3 font-display text-sm font-semibold text-[#181E2E]">
              No surgeons added yet
            </h3>
            <p className="mt-1 text-xs text-[#586276]">
              {isAdmin
                ? 'Use the form to add your lead surgeons and assistants.'
                : 'Your clinic administrator can configure the surgical team directory.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EDF0F4] text-xs font-medium text-[#586276]">
                  <th className="px-5 py-3">Name</th>
                  <th className="px-3 py-3">WhatsApp / Phone</th>
                  <th className="px-3 py-3">Role</th>
                  <th className="px-3 py-3 text-right">Lead Cases</th>
                  <th className="px-3 py-3 text-right">Assisted</th>
                  <th className="px-3 py-3 text-right">Grafts</th>
                  <th className="px-3 py-3">Status</th>
                  {isAdmin && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF0F4] text-xs">
                {surgeons.map((s) => {
                  const stats = statsMap.get(s.name.trim().toLowerCase()) || {
                    leadCases: 0,
                    assistCases: 0,
                    grafts: 0,
                  };
                  const palette = SURGEON_COLORS[s.colorKey] || SURGEON_COLORS.indigo;
                  return (
                    <tr key={s.id} className={s.active ? '' : 'opacity-60'}>
                      <td className="px-5 py-3 relative">
                        <div className="flex items-center gap-2.5">
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() => setColorPickerId((prev) => (prev === s.id ? null : s.id))}
                              className={`w-4 h-4 rounded-sm shrink-0 transition-transform hover:scale-110 ${palette.swatch}`}
                              title="Change color"
                              aria-label={`Change color for ${s.name}`}
                            />
                          ) : (
                            <span className={`w-3 h-3 rounded-sm shrink-0 ${palette.swatch}`} />
                          )}
                          <div>
                            <div className="font-medium text-[#181E2E]">{s.name}</div>
                            <div className="text-[#7B8599]">{s.title}</div>
                          </div>
                        </div>
                        {canEdit && colorPickerId === s.id && (
                          <div className="absolute left-5 top-11 z-30 bg-white border border-[#D2D9EC] rounded-xl p-2.5 shadow-xl w-56">
                            <div className="text-[11px] font-medium text-[#525E76] mb-2">
                              Choose color for {s.name}
                            </div>
                            <div className="grid grid-cols-5 gap-1.5">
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
                                      setColorPickerId(null);
                                      await onChangeColor(s, ck);
                                    }}
                                    className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-transform hover:scale-105 ${
                                      active ? 'border-[#1E2677] bg-[#EEF1FC]' : 'border-transparent hover:bg-[#F4F6FC]'
                                    }`}
                                  >
                                    <span className={`w-5 h-5 rounded-md ${pal.swatch}`} />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {isAdmin && editingPhoneId === s.id ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1">
                              <input
                                type="tel"
                                value={editingPhoneVal}
                                onChange={(e) => setEditingPhoneVal(e.target.value)}
                                placeholder="+923001234567"
                                className="w-36 px-2 py-1 text-xs font-mono bg-white border border-[#232C8A] rounded-md focus:outline-none"
                                autoFocus
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleSaveInlinePhone(s);
                                  }
                                  if (e.key === 'Escape') {
                                    setEditingPhoneId(null);
                                    setPhoneError(null);
                                  }
                                }}
                              />
                              <button
                                type="button"
                                disabled={savingPhone}
                                onClick={() => void handleSaveInlinePhone(s)}
                                className="p-1 rounded bg-[#15803D] text-white hover:bg-[#166534] disabled:opacity-60"
                                title="Save phone"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPhoneId(null);
                                  setPhoneError(null);
                                }}
                                className="p-1 rounded bg-[#EDF0F4] text-[#586276] hover:bg-[#DCE2EA]"
                                title="Cancel"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                            {phoneError && (
                              <div className="text-[10.5px] text-[#991B1B]">{phoneError}</div>
                            )}
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {s.phone ? (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#0A2F7C] font-semibold">
                                <Phone className="w-3 h-3 shrink-0" />
                                {formatPhonePretty(s.phone, 'PK')}
                              </span>
                            ) : (
                              <span className="text-[11px] text-[#94A3B8]">Not added</span>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPhoneError(null);
                                  setEditingPhoneId(s.id);
                                  setEditingPhoneVal(s.phone || '');
                                }}
                                className="p-1 rounded text-[#586276] hover:text-[#232C8A] hover:bg-[#EEF1FC]"
                                title={`Edit phone for ${s.name}`}
                                aria-label={`Edit phone for ${s.name}`}
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-[#586276] capitalize">
                        {s.kind === 'both' ? 'Surgeon / Asst.' : s.kind}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-[#181E2E]">
                        {stats.leadCases}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-[#586276]">
                        {stats.assistCases}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-[#181E2E]">
                        {stats.grafts.toLocaleString()}
                      </td>
                      <td className="px-3 py-3">
                        <span className={s.active ? 'text-[#15803D] font-medium' : 'text-[#7B8599]'}>
                          {s.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          {pendingDeleteId === s.id ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteSurgeon(s);
                                  setPendingDeleteId(null);
                                }}
                                className="text-[#D92228] font-medium hover:underline"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(null)}
                                className="text-[#586276] hover:underline"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => onToggleActive(s)}
                                className="text-[#232C8A] hover:underline font-medium"
                              >
                                {s.active ? 'Deactivate' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(s.id)}
                                className="text-[#7B8599] hover:text-[#D92228]"
                                aria-label={`Delete ${s.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add form (Admin only) */}
      {isAdmin && (
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 bg-white border border-[#E2E6EC] rounded-xl p-5 space-y-4"
        >
          <div>
            <h3 className="font-display text-sm font-semibold text-[#181E2E]">
              Add Surgeon or Assistant
            </h3>
            <p className="text-xs text-[#586276] mt-0.5">
              Appears immediately in the booking dropdowns.
            </p>
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#F5C2C4] text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">Full Name</label>
            <input
              type="text"
              value={name}
              maxLength={LIMITS.surgeonNameMax}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Dr. Ahmed Raza"
              className="w-full px-3 py-2 text-sm bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">Title</label>
            <input
              type="text"
              value={title}
              maxLength={LIMITS.surgeonTitleMax}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Lead Hair Transplant Surgeon"
              className="w-full px-3 py-2 text-sm bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              WhatsApp / Phone Number
            </label>
            <input
              type="tel"
              value={phone}
              maxLength={20}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. +923001234567 or 03001234567"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A]"
            />
            <p className="text-[11px] text-[#7B8599] mt-1">
              Used for surgery booking, update, and 2-hour WhatsApp/SMS reminders.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">Assignment Role</label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as SurgeonKind)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A]"
            >
              {SURGEON_KINDS.map((k) => (
                <option key={k} value={k}>
                  {k === 'both' ? 'Both Surgeon & Assistant' : k === 'surgeon' ? 'Lead Surgeon' : 'Assistant / Co-Surgeon'}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-2">Calendar Color (10 options)</label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {SURGEON_COLOR_KEYS.map((ck) => {
                const pal = SURGEON_COLORS[ck];
                const active = colorKey === ck;
                return (
                  <button
                    key={ck}
                    type="button"
                    onClick={() => setColorKey(ck)}
                    title={pal.label}
                    className={`flex flex-col items-center justify-center gap-1 px-1.5 py-2 text-[10px] rounded-lg border transition-colors ${
                      active
                        ? 'border-[#232C8A] bg-[#EEF0FA] text-[#181E2E] font-semibold'
                        : 'border-[#E2E6EC] bg-white text-[#586276] hover:bg-[#F6F7F9]'
                    }`}
                  >
                    <span className={`w-4 h-4 rounded-sm ${pal.swatch}`} />
                    <span className="truncate w-full text-center">{pal.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#232C8A] hover:bg-[#1A226F] disabled:opacity-60 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Adding...' : 'Add to Directory'}
          </button>
        </form>
      )}
    </div>
  );
}
