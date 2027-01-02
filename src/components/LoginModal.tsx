import { useEffect, useState } from 'react';
import {
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { Check, Eye, EyeOff, KeyRound, Lock, Mail, RefreshCw, X } from 'lucide-react';
import { auth, db, googleProvider } from '../lib/firebase';
import { BOOTSTRAPPED_ADMIN_EMAIL, type StaffMember } from '../types/clinic';

type AuthMode = 'signin' | 'reset';

interface LoginModalProps {
  open: boolean;
  currentUser: User | null;
  onClose: () => void;
  onVerified?: () => void;
  onSuccess: (message: string) => void;
}

function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : '';

  if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
    return 'Password login is not turned on yet in Firebase Console. Use Continue with Google below.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Incorrect email or password. New accounts can only be added by hticalendar20@gmail.com.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This website domain is not yet allowed in Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a minute and try again.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return '';
  }
  if (code === 'auth/popup-blocked') {
    return 'Google popup was blocked by the browser. Allow popups and try again.';
  }
  return 'Could not sign in right now. Please check your internet connection and try again.';
}

async function isAuthorizedUser(user: User): Promise<boolean> {
  const email = (user.email || '').trim().toLowerCase();
  if (!email) return false;
  if (user.emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL) return true;
  if (!user.emailVerified) {
    // Only allow the main admin email to stay for verification step
    return email === BOOTSTRAPPED_ADMIN_EMAIL;
  }
  try {
    const snap = await getDoc(doc(db, 'staff', email));
    if (!snap.exists()) return false;
    const data = snap.data() as StaffMember;
    return data.active === true;
  } catch {
    return false;
  }
}

export function LoginModal({
  open,
  currentUser,
  onClose,
  onVerified,
  onSuccess,
}: LoginModalProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode('signin');
    setError(null);
    setInfo(null);
    if (currentUser?.email) {
      setEmail(currentUser.email);
    }
  }, [open, currentUser]);

  if (!open) return null;

  const isMainAdminPendingVerification = Boolean(
    currentUser &&
      !currentUser.emailVerified &&
      (currentUser.email || '').trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode === 'reset') {
      setBusy(true);
      try {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setInfo('If this account is authorized, a password reset link was sent to your inbox.');
      } catch (err) {
        const mapped = mapFirebaseAuthError(err);
        if (mapped) setError(mapped);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      const allowed = await isAuthorizedUser(cred.user);
      if (!allowed) {
        await signOut(auth);
        setError(
          `Access denied. Only ${BOOTSTRAPPED_ADMIN_EMAIL} or accounts approved by the Main Admin can sign in.`
        );
        return;
      }
      if (!cred.user.emailVerified) {
        setInfo('Please verify your main admin email once to unlock editing.');
        return;
      }
      onSuccess('Signed in successfully');
      onClose();
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (mapped) setError(mapped);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const allowed = await isAuthorizedUser(cred.user);
      if (!allowed) {
        const triedEmail = cred.user.email || 'this account';
        await signOut(auth);
        setError(
          `Access denied for ${triedEmail}. Only ${BOOTSTRAPPED_ADMIN_EMAIL} or accounts approved by the Main Admin can sign in.`
        );
        return;
      }
      onSuccess('Signed in with Google');
      onClose();
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (mapped) setError(mapped);
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!currentUser || !isMainAdminPendingVerification) return;
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await sendEmailVerification(currentUser);
      setInfo('Verification email sent to the main admin inbox. Open the link, then tap Check Again.');
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (mapped) setError(mapped);
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!currentUser || !isMainAdminPendingVerification) return;
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await reload(currentUser);
      if (auth.currentUser?.emailVerified) {
        await auth.currentUser.getIdToken(true);
        onVerified?.();
        onSuccess('Main Admin verified — full access unlocked');
        onClose();
      } else {
        setError('Not verified yet. Open the verification email link first, then try again.');
      }
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (mapped) setError(mapped);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#181E2E]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Authorized Staff Login"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-white border border-[#DCE7F6] rounded-3xl shadow-[0_20px_50px_rgba(11,53,138,0.2)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-gradient-to-r from-[#0B358A] to-[#1D54B8] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-white min-w-0">
            <KeyRound className="w-4 h-4 shrink-0" />
            <h2 className="font-display text-sm sm:text-base font-bold truncate">
              {isMainAdminPendingVerification
                ? 'Verify Main Admin Email'
                : mode === 'reset'
                ? 'Reset Password'
                : 'Authorized Login Only'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-white/80 hover:text-white rounded-lg"
            aria-label="Close login dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {isMainAdminPendingVerification && currentUser ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-[#EEF4FC] border border-[#DCE7F6] text-xs text-[#0B358A] space-y-1.5">
                <div className="flex items-center gap-2 font-semibold">
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>One-time Main Admin confirmation</span>
                </div>
                <p className="text-[#334155] leading-relaxed">
                  Open the verification link sent to{' '}
                  <strong className="font-mono break-all">{currentUser.email}</strong> once to
                  unlock full admin control.
                </p>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#F5C2C4] text-xs text-[#991B1B]">
                  {error}
                </div>
              )}
              {info && (
                <div className="p-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] flex items-start gap-2">
                  <Check className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{info}</span>
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleCheckVerified}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0B358A] hover:bg-[#08286B] disabled:opacity-60 rounded-full transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                <span>I Verified — Continue</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResendVerification}
                  className="flex-1 px-3 py-2 text-xs font-semibold text-[#0B358A] bg-white border border-[#DCE7F6] hover:bg-[#EEF4FC] rounded-full transition-colors"
                >
                  Resend Email
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    await signOut(auth);
                    setError(null);
                    setInfo(null);
                  }}
                  className="flex-1 px-3 py-2 text-xs font-medium text-[#525E76] border border-[#E2E6EC] hover:bg-[#F6F7F9] rounded-full transition-colors"
                >
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="p-3 rounded-2xl bg-[#EEF4FC] border border-[#D4E3F6] flex items-start gap-2.5 text-[11px] text-[#0A2F7C] leading-relaxed">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Public sign-up is disabled. Only{' '}
                  <strong className="font-mono break-all">{BOOTSTRAPPED_ADMIN_EMAIL}</strong> and
                  staff approved by the Main Admin can sign in.
                </span>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#F5C2C4] text-xs text-[#991B1B] leading-relaxed">
                  {error}
                </div>
              )}

              {info && (
                <div className="p-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] leading-relaxed">
                  {info}
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0B358A] hover:bg-[#08286B] disabled:opacity-60 rounded-full shadow-[0_4px_14px_rgba(11,53,138,0.28)] transition-colors"
              >
                <svg className="w-4 h-4 shrink-0 bg-white rounded-full p-0.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>{busy ? 'Checking access...' : 'Continue with Google'}</span>
              </button>

              <div className="relative py-1">
                <div className="border-t border-[#E6EFFA]" />
                <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-2.5 text-[11px] text-[#5F769C]">
                  or existing password
                </span>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Authorized Email
                  </label>
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={BOOTSTRAPPED_ADMIN_EMAIL}
                    className="w-full px-3.5 py-2 text-sm bg-[#F8FBFF] border border-[#DCE7F6] rounded-xl focus:outline-none focus:border-[#0B358A]"
                  />
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-[#334155]">Password</label>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('reset');
                          setError(null);
                          setInfo(null);
                        }}
                        className="text-[11px] font-medium text-[#0B358A] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full pl-3.5 pr-10 py-2 text-sm bg-[#F8FBFF] border border-[#DCE7F6] rounded-xl focus:outline-none focus:border-[#0B358A]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#5F769C] hover:text-[#10244D]"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full px-4 py-2 text-sm font-semibold text-[#0B358A] bg-white border border-[#C5D8F2] hover:bg-[#EEF4FC] disabled:opacity-60 rounded-full transition-colors"
                >
                  {busy ? 'Checking...' : mode === 'reset' ? 'Send Reset Email' : 'Sign In'}
                </button>

                {mode === 'reset' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setError(null);
                      setInfo(null);
                    }}
                    className="w-full text-xs font-medium text-[#4C6288] hover:text-[#0B358A] py-1"
                  >
                    Back to Sign In
                  </button>
                )}
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
