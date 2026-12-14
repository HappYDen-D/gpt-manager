import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useManagerStore } from '../store/useManagerStore';

export const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useManagerStore();

  return (
    <div className="pointer-events-none fixed bottom-4 left-4 z-50 flex flex-col gap-2">
      <AnimatePresence>
        {toasts.map((t) => {
          const border =
            t.kind === 'success'
              ? 'border-[#34D399]/50'
              : t.kind === 'error'
              ? 'border-[#F43F5E]/60'
              : 'border-[#38BDF8]/50';
          const icon =
            t.kind === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34D399]" />
            ) : t.kind === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-[#FB7185]" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-[#38BDF8]" />
            );

          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, x: -20, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -20, scale: 0.96 }}
              className={`pointer-events-auto clip-chamfer-sm flex max-w-sm items-start gap-2.5 border ${border} bg-[#11111A]/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md`}
            >
              <div className="mt-0.5">{icon}</div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-white">{t.title}</div>
                {t.detail && <div className="mt-0.5 text-[11px] text-[#A2A2BC]">{t.detail}</div>}
              </div>
              <button
                onClick={() => dismissToast(t.id)}
                className="text-[#70708C] hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
