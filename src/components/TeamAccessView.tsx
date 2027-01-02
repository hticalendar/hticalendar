import { useState } from 'react';
import { Check, Pencil, Phone, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  STAFF_ROLES,
  type StaffMember,
  type StaffRole,
} from '../types/clinic';
import {
  EMAIL_REGEX,
  LIMITS,
  formatPhonePretty,
  normalizeEmail,
  normalizePhoneToE164,
} from '../lib/validation';

interface TeamAccessViewProps {
  staff: StaffMember[];
  currentUserEmail: string;
  onAddStaff: (payload: {
    email: string;
    name: string;
    phone?: string;
    role: StaffRole;
  }) => Promise<void>;
  onUpdateStaff: (
    member: StaffMember,
    patch: { role?: StaffRole; active?: boolean; phone?: string }
  ) => Promise<void>;
  onDeleteStaff: (member: StaffMember) => Promise<void>;
}

export function TeamAccessView({
  staff,
  currentUserEmail,
  onAddStaff,
  onUpdateStaff,
  onDeleteStaff,
}: TeamAccessViewProps) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<StaffRole>('editor');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteEmail, setPendingDeleteEmail] = useState<string | null>(null);
  const [editingPhoneEmail, setEditingPhoneEmail] = useState<string | null>(null);
  const [editingPhoneVal, setEditingPhoneVal] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [savingPhone, setSavingPhone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanEmail = normalizeEmail(email);
    if (!EMAIL_REGEX.test(cleanEmail) || cleanEmail.length > LIMITS.emailMax) {
      setError('Enter a valid Gmail or Google Workspace email address.');
      return;
    }
    if (!name.trim()) {
      setError('Enter the staff member name.');
      return;
    }
    if (staff.some((m) => m.email === cleanEmail)) {
      setError('That Gmail account is already in the access list. Update their role in the table instead.');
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
      await onAddStaff({
        email: cleanEmail,
        name: name.trim().slice(0, LIMITS.staffNameMax),
        phone: normalizedPhone,
        role,
      });
      setEmail('');
      setName('');
      setPhone('');
      setRole('editor');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to authorize Gmail account.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveInlinePhone = async (member: StaffMember) => {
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
      await onUpdateStaff(member, { phone: nextPhone });
      setEditingPhoneEmail(null);
      setEditingPhoneVal('');
    } catch (err) {
      setPhoneError(err instanceof Error ? err.message : 'Unable to save phone number.');
    } finally {
      setSavingPhone(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-[#E2E6EC] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E6EC] bg-[#FAFBFC]">
            <h2 className="font-display text-sm font-semibold text-[#181E2E]">
              Admins & Staff Accounts
            </h2>
            <p className="text-xs text-[#586276] mt-0.5">
              Only active accounts listed here can open patient data and edit the calendar after
              signing in with Email & Password or Google.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EDF0F4] text-xs font-medium text-[#586276]">
                  <th className="px-5 py-3">Staff Member</th>
                  <th className="px-3 py-3">WhatsApp / Phone</th>
                  <th className="px-3 py-3">Permission Role</th>
                  <th className="px-3 py-3">Access</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF0F4] text-xs">
                {staff.map((m) => {
                  const isPrimaryAdmin = m.email === BOOTSTRAPPED_ADMIN_EMAIL;
                  const isSelf = m.email === currentUserEmail;
                  return (
                    <tr key={m.email} className={m.active ? '' : 'opacity-60'}>
                      <td className="px-5 py-3">
                        <div className="font-medium text-[#181E2E] flex items-center gap-1.5">
                          <span>{m.name}</span>
                          {isSelf && <span className="text-[11px] text-[#7B8599] font-normal">(you)</span>}
                        </div>
                        <div className="font-mono text-[#586276]">{m.email}</div>
                      </td>

                      <td className="px-3 py-3 whitespace-nowrap">
                        {editingPhoneEmail === m.email ? (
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
                                    void handleSaveInlinePhone(m);
                                  }
                                  if (e.key === 'Escape') {
                                    setEditingPhoneEmail(null);
                                    setPhoneError(null);
                                  }
                                }}
                              />
                              <button
                                type="button"
                                disabled={savingPhone}
                                onClick={() => void handleSaveInlinePhone(m)}
                                className="p-1 rounded bg-[#15803D] text-white hover:bg-[#166534] disabled:opacity-60"
                                title="Save phone"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPhoneEmail(null);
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
                            {m.phone ? (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#0A2F7C] font-semibold">
                                <Phone className="w-3 h-3 shrink-0" />
                                {formatPhonePretty(m.phone, 'PK')}
                              </span>
                            ) : (
                              <span className="text-[11px] text-[#94A3B8]">Not added</span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setPhoneError(null);
                                setEditingPhoneEmail(m.email);
                                setEditingPhoneVal(m.phone || '');
                              }}
                              className="p-1 rounded text-[#586276] hover:text-[#232C8A] hover:bg-[#EEF1FC]"
                              title={`Edit phone for ${m.name}`}
                              aria-label={`Edit phone for ${m.name}`}
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3">
                        {isPrimaryAdmin ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[#232C8A]">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Admin (Primary)
                          </span>
                        ) : (
                          <select
                            value={m.role}
                            onChange={(e) => onUpdateStaff(m, { role: e.target.value as StaffRole })}
                            className="px-2.5 py-1.5 bg-white border border-[#D5DBE5] rounded-md text-xs text-[#181E2E] focus:outline-none focus:border-[#232C8A]"
                          >
                            {STAFF_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r.charAt(0).toUpperCase() + r.slice(1)}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>

                      <td className="px-3 py-3">
                        <span className={m.active ? 'text-[#15803D] font-medium' : 'text-[#991B1B]'}>
                          {m.active ? 'Active' : 'Revoked'}
                        </span>
                      </td>

                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        {isPrimaryAdmin ? (
                          <span className="text-[#7B8599]">Protected</span>
                        ) : pendingDeleteEmail === m.email ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteStaff(m);
                                setPendingDeleteEmail(null);
                              }}
                              className="text-[#D92228] font-medium hover:underline"
                            >
                              Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteEmail(null)}
                              className="text-[#586276] hover:underline"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => onUpdateStaff(m, { active: !m.active })}
                              className="text-[#232C8A] hover:underline font-medium"
                            >
                              {m.active ? 'Revoke' : 'Restore'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteEmail(m.email)}
                              className="text-[#7B8599] hover:text-[#D92228]"
                              aria-label={`Remove ${m.email}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 bg-white border border-[#E2E6EC] rounded-xl p-5 space-y-4"
        >
          <div>
            <h3 className="font-display text-sm font-semibold text-[#181E2E]">
              Add Admin or Staff
            </h3>
            <p className="text-xs text-[#586276] mt-0.5">
              Grant full Admin, Editor, or Viewer access immediately after they sign in with
              Password or Google.
            </p>
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#F5C2C4] text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">Email Address</label>
            <input
              type="email"
              value={email}
              maxLength={LIMITS.emailMax}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="doctor@gmail.com"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">Full Name</label>
            <input
              type="text"
              value={name}
              maxLength={LIMITS.staffNameMax}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Dr. Humayun"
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
              Receives surgery booking, update & 2-hour alert links.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">Permission Level</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRole)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A]"
            >
              <option value="editor">Editor — Add, edit & reschedule surgeries</option>
              <option value="viewer">Viewer — Read-only schedule access</option>
              <option value="admin">Admin — Full access (add/remove admins & deletes)</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#232C8A] hover:bg-[#1A226F] disabled:opacity-60 rounded-lg transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            {saving ? 'Adding...' : 'Add Admin / Staff'}
          </button>
        </form>
      </div>

      {/* Role permissions matrix */}
      <div className="bg-white border border-[#E2E6EC] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E6EC] bg-[#FAFBFC]">
          <h3 className="font-display text-sm font-semibold text-[#181E2E]">
            Permissions Reference
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#EDF0F4] text-[#586276] font-medium">
                <th className="px-5 py-2.5">Capability</th>
                <th className="px-4 py-2.5">Admin</th>
                <th className="px-4 py-2.5">Editor</th>
                <th className="px-4 py-2.5">Viewer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF0F4] text-[#334155]">
              <tr>
                <td className="px-5 py-2.5">View calendar (day, week, month) & full ledger</td>
                <td className="px-4 py-2.5 text-[#15803D] font-medium">Allowed</td>
                <td className="px-4 py-2.5 text-[#15803D] font-medium">Allowed</td>
                <td className="px-4 py-2.5 text-[#15803D] font-medium">Allowed</td>
              </tr>
              <tr>
                <td className="px-5 py-2.5">Create, edit, update financials & reschedule cases</td>
                <td className="px-4 py-2.5 text-[#15803D] font-medium">Allowed</td>
                <td className="px-4 py-2.5 text-[#15803D] font-medium">Allowed</td>
                <td className="px-4 py-2.5 text-[#7B8599]">No</td>
              </tr>
              <tr>
                <td className="px-5 py-2.5">Export schedule Excel (.xlsx)</td>
                <td className="px-4 py-2.5 text-[#15803D] font-medium">Allowed</td>
                <td className="px-4 py-2.5 text-[#15803D] font-medium">Allowed</td>
                <td className="px-4 py-2.5 text-[#15803D] font-medium">Allowed</td>
              </tr>
              <tr>
                <td className="px-5 py-2.5">Delete cases or reopen cancelled surgeries</td>
                <td className="px-4 py-2.5 text-[#15803D] font-medium">Allowed</td>
                <td className="px-4 py-2.5 text-[#7B8599]">No</td>
                <td className="px-4 py-2.5 text-[#7B8599]">No</td>
              </tr>
              <tr>
                <td className="px-5 py-2.5">Add/remove Admins, staff, surgeons & clinic settings</td>
                <td className="px-4 py-2.5 text-[#15803D] font-medium">Allowed</td>
                <td className="px-4 py-2.5 text-[#7B8599]">No</td>
                <td className="px-4 py-2.5 text-[#7B8599]">No</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
