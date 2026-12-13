import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Zap } from 'lucide-react';
import { useManagerStore } from '../store/useManagerStore';

export const SwitchCutIn: React.FC = () => {
  const cutIn = useManagerStore((s) => s.cutIn);

  return (
    <AnimatePresence>
      {cutIn && (
        <motion.div
          key={cutIn.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#09090D]/55 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ x: '-110%', skewX: -12 }}
            animate={{ x: '0%', skewX: -12 }}
            exit={{ x: '115%', skewX: -12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="relative flex w-full items-center justify-center border-y-2 border-[#C8FF2E] bg-[#0D0D14]/95 py-6 shadow-[0_0_80px_rgba(255,42,95,0.45)]"
          >
            <div className="flex items-center gap-4 skew-x-[12deg]">
              <div className="flex h-12 w-12 items-center justify-center bg-[#FF2A5F] shadow-[0_0_24px_#FF2A5F]">
                <Zap className="h-7 w-7 fill-[#09090D] text-[#09090D]" />
              </div>
              <div>
                <div className="font-mono-tech text-[11px] font-bold tracking-[0.28em] text-[#C8FF2E]">
                  SLOT LOCKED // CODEX AUTH UPDATED
                </div>
                <div className="font-display text-2xl font-black tracking-tight text-white">
                  {cutIn.label}
                  {cutIn.remainingPrimary != null && (
                    <span className="ml-3 text-[#C8FF2E]">{cutIn.remainingPrimary}%</span>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
