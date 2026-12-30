import { Calendar, LogOut, ShieldAlert, Users } from 'lucide-react';

interface LoginScreenProps {
  mode: 'signed-out' | 'unauthorized' | 'loading';
  userEmail?: string | null;
  authError?: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  signingIn?: boolean;
}

export function BrandLogo({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <div className={`${className} rounded-lg bg-white border border-[#E2E6EC] flex items-center justify-center overflow-hidden shrink-0`}>
      <img
        src="/assets/aistudio/2_d88050db.png"
        alt="HTI Clinic"
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain p-0.5"
      />
    </div>
  );
}

export function LoginScreen({
  mode,
  userEmail,
  authError,
  onSignIn,
  onSignOut,
  signingIn,
}: LoginScreenProps) {
  if (mode === 'loading') {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex flex-col items-center justify-center p-6">
        <BrandLogo className="w-12 h-12" />
        <p className="mt-4 text-sm text-[#586276]">Loading clinic schedule...</p>
      </div>
    );
  }

  if (mode === 'unauthorized') {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E2E6EC] rounded-xl p-8">
          <div className="flex items-center gap-3">
            <BrandLogo className="w-11 h-11" />
            <div>
              <h1 className="font-display text-lg font-bold text-[#181E2E] tracking-tight">
                HTI Surgery Calendar
              </h1>
              <p className="text-xs text-[#586276]">Clinic Staff Access Required</p>
            </div>
          </div>

          <div className="mt-6 p-4 bg-[#FEF2F2] border border-[#F5C2C4] rounded-lg flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#D92228] shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-[#7F1D1D]">This Gmail account is not authorized yet</p>
              <p className="mt-1 text-xs text-[#991B1B] leading-relaxed">
                Signed in as{' '}
                <span className="font-mono font-medium">{userEmail || 'unknown account'}</span>. Ask
                your clinic administrator to add this Gmail address under Team Access with Admin,
                Editor, or Viewer permission.
              </p>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={onSignOut}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[#181E2E] bg-white border border-[#D5DBE5] hover:bg-[#F6F7F9] rounded-lg transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              Switch Gmail Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F9] grid grid-cols-1 lg:grid-cols-12 items-stretch">
      <div className="lg:col-span-7 flex flex-col justify-between p-8 md:p-14 lg:p-16 bg-white border-b lg:border-b-0 lg:border-r border-[#E2E6EC]">
        <div className="flex items-center gap-3">
          <BrandLogo className="w-11 h-11" />
          <span className="font-display text-lg font-bold tracking-tight text-[#181E2E]">
            HTI Surgery Calendar
          </span>
        </div>

        <div className="max-w-xl my-12 lg:my-0">
          <p className="text-xs font-medium text-[#232C8A] tracking-wide">
            Clinic Operations · Authorized Staff Portal
          </p>
          <h1
            className="mt-3 font-display text-3xl md:text-4xl font-bold text-[#181E2E] tracking-tight leading-[1.15]"
            style={{ textWrap: 'balance' }}
          >
            Centralized scheduling for every hair transplant procedure.
          </h1>
          <p className="mt-4 text-base text-[#586276] leading-relaxed">
            Coordinate patient bookings, surgeon and assistant assignments, graft counts, automatic
            financial calculations, and double-booking alerts from one shared schedule synced in
            real time.
          </p>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-6 pt-8 border-t border-[#EDF0F4]">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#181E2E]">
                <Calendar className="w-4 h-4 text-[#232C8A]" />
                <span>Day, week, and month views</span>
              </div>
              <p className="mt-1 text-sm text-[#586276]">
                Full visibility into booked operating slots to prevent surgeon overlaps and allow
                quick rescheduling.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#181E2E]">
                <Users className="w-4 h-4 text-[#232C8A]" />
                <span>Gmail role-based access</span>
              </div>
              <p className="mt-1 text-sm text-[#586276]">
                Assign Admin, Editor, or Viewer permissions per staff Gmail account with instant
                sync across devices.
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs text-[#7B8599]">
          Only clinic staff authorized by an administrator can view or modify patient records.
        </p>
      </div>

      <div className="lg:col-span-5 flex items-center justify-center p-8 md:p-14 bg-[#F6F7F9]">
        <div className="w-full max-w-sm bg-white border border-[#E2E6EC] rounded-xl p-8">
          <h2 className="font-display text-xl font-bold text-[#181E2E]">Sign in to clinic</h2>
          <p className="mt-1.5 text-sm text-[#586276]">
            Use your authorized clinic Gmail account to open the surgery schedule.
          </p>

          {authError && (
            <div className="mt-4 p-3 rounded-lg bg-[#FEF2F2] border border-[#F5C2C4] text-xs text-[#991B1B]">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={onSignIn}
            className="mt-6 w-full inline-flex items-center justify-center gap-3 px-4 py-3 text-sm font-medium text-white bg-[#232C8A] hover:bg-[#1A226F] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#FFFFFF"
                d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.29-.97 2.38-2.06 3.12v2.58h3.33c1.95-1.8 3.07-4.45 3.07-7.58 0-.6-.05-1.18-.17-1.75h-.5Z"
                opacity="0.95"
              />
              <path
                fill="#FFFFFF"
                d="M12.17 22c2.78 0 5.12-.92 6.82-2.49l-3.33-2.58c-.92.62-2.1.99-3.49.99-2.68 0-4.96-1.81-5.77-4.25H2.96v2.67A10.28 10.28 0 0 0 12.17 22Z"
                opacity="0.85"
              />
              <path
                fill="#FFFFFF"
                d="M6.4 13.67a6.18 6.18 0 0 1 0-3.94V7.06H2.96a10.28 10.28 0 0 0 0 9.28l3.44-2.67Z"
                opacity="0.75"
              />
              <path
                fill="#FFFFFF"
                d="M12.17 5.48c1.51 0 2.87.52 3.94 1.54l2.96-2.96C17.28 2.41 14.95 1.4 12.17 1.4a10.28 10.28 0 0 0-9.21 5.66l3.44 2.67c.81-2.44 3.09-4.25 5.77-4.25Z"
                opacity="0.9"
              />
            </svg>
            {signingIn ? 'Signing in...' : 'Continue with Google'}
          </button>

          <div className="mt-6 pt-6 border-t border-[#EDF0F4] text-xs text-[#586276] space-y-2">
            <div className="flex items-center justify-between">
              <span>Admin</span>
              <span className="text-[#181E2E]">Full schedule, team & settings</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Editor</span>
              <span className="text-[#181E2E]">Add, edit & reschedule cases</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Viewer</span>
              <span className="text-[#181E2E]">Read-only schedule visibility</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
