import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useToastStore } from '../../store/useToastStore';
import { cn } from '../../utils/cn';

const ICONS = {
  success: <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
  error: <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />,
  warning: <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
  info: <Info className="h-4 w-4 text-ice-600 dark:text-ice-400" />,
};

const BORDERS = {
  success: 'border-emerald-200 dark:border-emerald-800/70',
  error: 'border-rose-200 dark:border-rose-800/70',
  warning: 'border-amber-200 dark:border-amber-800/70',
  info: 'border-ice-200 dark:border-ice-800/70',
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismiss } = useToastStore();
  if (toasts.length === 0) return null;

  return (
    <div className="no-print fixed bottom-4 right-4 z-[70] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={cn(
            'flex items-start gap-2.5 rounded-xl border bg-white p-3.5 shadow-lg dark:bg-slate-900',
            BORDERS[t.kind],
          )}
        >
          <div className="mt-0.5 shrink-0">{ICONS[t.kind]}</div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">{t.title}</div>
            {t.message && (
              <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{t.message}</div>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
