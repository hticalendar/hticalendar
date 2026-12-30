import { useMemo, useState } from 'react';
import { Plus, Trash2, UserCheck } from 'lucide-react';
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
import { LIMITS, formatMoney } from '../lib/validation';

interface SurgeonsViewProps {
  surgeons: Surgeon[];
  surgeries: Surgery[];
  settings: ClinicSettings;
  isAdmin: boolean;
  missingDefaultCount?: number;
  onSaveDefaultDoctors?: () => Promise<void>;
  onAddSurgeon: (payload: {
    name: string;
    title: string;
    kind: SurgeonKind;
    colorKey: SurgeonColorKey;
  }) => Promise<void>;
  onToggleActive: (surgeon: Surgeon) => Promise<void>;
  onDeleteSurgeon: (surgeon: Surgeon) => Promise<void>;
}

export function SurgeonsView({
  surgeons,
  surgeries,
  settings,
  isAdmin,
  missingDefaultCount = 0,
  onSaveDefaultDoctors,
  onAddSurgeon,
  onToggleActive,
  onDeleteSurgeon,
}: SurgeonsViewProps) {
  const [name, setName] = useState('');
  const [title, setTitle] = useState('Lead Surgeon');
  const [kind, setKind] = useState<SurgeonKind>('surgeon');
  const [colorKey, setColorKey] = useState<SurgeonColorKey>('indigo');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const statsMap = useMemo(() => {
    const map = new Map<string, { leadCases: number; assistCases: number; grafts: number; revenue: number }>();
    for (const s of surgeries) {
      if (s.status === 'Cancelled') continue;
      if (s.surgeonName) {
        const key = s.surgeonName.trim().toLowerCase();
        const cur = map.get(key) || { leadCases: 0, assistCases: 0, grafts: 0, revenue: 0 };
        cur.leadCases += 1;
        cur.grafts += s.graftCount;
        cur.revenue += s.totalCharges;
        map.set(key, cur);
      }
      if (s.assistantName) {
        const key = s.assistantName.trim().toLowerCase();
        const cur = map.get(key) || { leadCases: 0, assistCases: 0, grafts: 0, revenue: 0 };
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
    setSaving(true);
    try {
      await onAddSurgeon({
        name: name.trim().slice(0, LIMITS.surgeonNameMax),
        title: title.trim().slice(0, LIMITS.surgeonTitleMax) || 'Surgeon',
        kind,
        colorKey,
      });
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add team member.');
    } finally {
      setSaving(false);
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
                  <th className="px-3 py-3">Role</th>
                  <th className="px-3 py-3 text-right">Lead Cases</th>
                  <th className="px-3 py-3 text-right">Assisted</th>
                  <th className="px-3 py-3 text-right">Grafts</th>
                  <th className="px-3 py-3 text-right">Charges</th>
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
                    revenue: 0,
                  };
                  const palette = SURGEON_COLORS[s.colorKey];
                  return (
                    <tr key={s.id} className={s.active ? '' : 'opacity-60'}>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className={`w-3 h-3 rounded-sm shrink-0 ${palette.swatch}`} />
                          <div>
                            <div className="font-medium text-[#181E2E]">{s.name}</div>
                            <div className="text-[#7B8599]">{s.title}</div>
                          </div>
                        </div>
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
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-[#181E2E]">
                        {formatMoney(stats.revenue, settings.currency)}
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
            <label className="block text-xs font-medium text-[#334155] mb-2">Calendar Color</label>
            <div className="grid grid-cols-3 gap-2">
              {SURGEON_COLOR_KEYS.map((ck) => {
                const pal = SURGEON_COLORS[ck];
                const active = colorKey === ck;
                return (
                  <button
                    key={ck}
                    type="button"
                    onClick={() => setColorKey(ck)}
                    className={`flex items-center gap-2 px-2.5 py-2 text-xs rounded-lg border transition-colors ${
                      active
                        ? 'border-[#232C8A] bg-[#EEF0FA] text-[#181E2E] font-medium'
                        : 'border-[#E2E6EC] bg-white text-[#586276] hover:bg-[#F6F7F9]'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-sm ${pal.swatch}`} />
                    <span>{pal.label}</span>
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
