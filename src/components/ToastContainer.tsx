import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Info,
  Send,
  X,
} from 'lucide-react';

export type ToastVariant = 'success' | 'info' | 'warning' | 'danger' | 'reminder';

export interface AppToast {
  id: string;
  variant: ToastVariant;
  title: string;
  message: string;
  meta?: string;
  timeLabel?: string;
  persistent?: boolean;
  durationMs?: number;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

interface ToastContainerProps {
  toasts: AppToast[];
  onDismiss: (id: string) => void;
}

const VARIANT_STYLES: Record<
  ToastVariant,
  {
    border: string;
    headerBg: string;
    headerText: string;
    iconBg: string;
    bar: string;
    actionBtn: string;
  }
> = {
  success: {
    border: 'border-[#BBF7D0]',
    headerBg: 'bg-[#F0FDF4]',
    headerText: 'text-[#166534]',
    iconBg: 'bg-[#16A34A] text-white',
    bar: 'bg-[#16A34A]',
    actionBtn: 'bg-[#16A34A] hover:bg-[#15803D] text-white',
  },
  info: {
    border: 'border-[#BFDBFE]',
    headerBg: 'bg-[#EFF6FF]',
    headerText: 'text-[#0A2F7C]',
    iconBg: 'bg-[#0A2F7C] text-white',
    bar: 'bg-[#0A2F7C]',
    actionBtn: 'bg-[#0A2F7C] hover:bg-[#082563] text-white',
  },
  warning: {
    border: 'border-[#FDE68A]',
    headerBg: 'bg-[#FFFBEB]',
    headerText: 'text-[#92400E]',
    iconBg: 'bg-[#D97706] text-white',
    bar: 'bg-[#D97706]',
    actionBtn: 'bg-[#D97706] hover:bg-[#B45309] text-white',
  },
  danger: {
    border: 'border-[#FECACA]',
    headerBg: 'bg-[#FEF2F2]',
    headerText: 'text-[#991B1B]',
    iconBg: 'bg-[#DC2626] text-white',
    bar: 'bg-[#DC2626]',
    actionBtn: 'bg-[#DC2626] hover:bg-[#B91C1C] text-white',
  },
  reminder: {
    border: 'border-[#FCA5A5]',
    headerBg: 'bg-[#DC2626]',
    headerText: 'text-white',
    iconBg: 'bg-white/20 text-white',
    bar: 'bg-[#DC2626]',
    actionBtn: 'bg-[#DC2626] hover:bg-[#B91C1C] text-white',
  },
};

function ToastIcon({ variant }: { variant: ToastVariant }) {
  switch (variant) {
    case 'success':
      return <CheckCircle2 className="w-3.5 h-3.5" />;
    case 'reminder':
      return <BellRing className="w-3.5 h-3.5 animate-pulse" />;
    case 'warning':
    case 'danger':
      return <AlertTriangle className="w-3.5 h-3.5" />;
    case 'info':
      return <CalendarCheck className="w-3.5 h-3.5" />;
    default:
      return <Info className="w-3.5 h-3.5" />;
  }
}

function ToastCard({ toast, onDismiss }: { toast: AppToast; onDismiss: (id: string) => void }) {
  const style = VARIANT_STYLES[toast.variant];
  const duration = toast.durationMs ?? (toast.persistent ? 0 : 6000);
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    if (toast.persistent || duration <= 0) return;
    const started = Date.now();
    const tick = window.setInterval(() => {
      const elapsed = Date.now() - started;
      const pct = Math.max(0, 100 - (elapsed / duration) * 100);
      setProgress(pct);
      if (pct <= 0) {
        window.clearInterval(tick);
        onDismiss(toast.id);
      }
    }, 80);
    return () => window.clearInterval(tick);
  }, [toast.id, toast.persistent, duration, onDismiss]);

  return (
    <div
      role="alert"
      aria-live={toast.variant === 'reminder' ? 'assertive' : 'polite'}
      className={`pointer-events-auto w-full bg-white border ${style.border} rounded-xl shadow-[0_14px_38px_rgba(7,26,64,0.22)] overflow-hidden transition-all`}
    >
      {/* Bootstrap-style Toast Header */}
      <div
        className={`px-3.5 py-2 border-b ${
          toast.variant === 'reminder' ? 'border-[#B91C1C]' : style.border
        } ${style.headerBg} flex items-center justify-between gap-2`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-5 h-5 rounded-md inline-flex items-center justify-center shrink-0 ${style.iconBg}`}
          >
            <ToastIcon variant={toast.variant} />
          </span>
          <span className={`text-xs font-extrabold truncate ${style.headerText}`}>
            {toast.title}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {toast.timeLabel && (
            <span
              className={`text-[10px] font-mono font-semibold ${
                toast.variant === 'reminder' ? 'text-white/90' : 'text-[#64748B]'
              }`}
            >
              {toast.timeLabel}
            </span>
          )}
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className={`p-0.5 rounded hover:opacity-80 ${
              toast.variant === 'reminder' ? 'text-white' : 'text-[#64748B]'
            }`}
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Bootstrap-style Toast Body */}
      <div className="px-3.5 py-2.5 space-y-2">
        <p className="text-xs font-medium text-[#181E2E] leading-relaxed whitespace-pre-line">
          {toast.message}
        </p>

        {toast.meta && (
          <div className="inline-flex items-center gap-1.5 text-[10.5px] font-mono font-semibold text-[#0A2F7C] bg-[#EEF5FE] border border-[#DCE7F6] px-2 py-0.5 rounded-md">
            <Clock className="w-3 h-3 shrink-0" />
            <span>{toast.meta}</span>
          </div>
        )}

        {(toast.actionLabel || toast.secondaryActionLabel) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  onDismiss(toast.id);
                }}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${style.actionBtn}`}
              >
                <Send className="w-3 h-3" />
                <span>{toast.actionLabel}</span>
              </button>
            )}
            {toast.secondaryActionLabel && toast.onSecondaryAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onSecondaryAction?.();
                  onDismiss(toast.id);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold text-[#0A2F7C] bg-[#EEF4FC] hover:bg-[#DCEAFB] border border-[#C9DAF0] transition-colors"
              >
                {toast.secondaryActionLabel}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Auto-dismiss progress bar */}
      {!toast.persistent && duration > 0 && (
        <div className="h-[3px] bg-[#EEF2F7] w-full">
          <div
            className={`h-full transition-[width] duration-75 ease-linear ${style.bar}`}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  );
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-[72px] inset-x-3 sm:inset-x-auto sm:right-5 sm:w-[360px] z-[90] flex flex-col gap-2.5 pointer-events-none"
      aria-label="Notifications"
    >
      {toasts.map((t) => (
        <ToastCard key={t.id} toast={t} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
