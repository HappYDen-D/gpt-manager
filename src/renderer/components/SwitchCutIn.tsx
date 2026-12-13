import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Zap } from 'lucide-react';
import { useManagerStore } from '../store/useManagerStore';
import cutinSwitch from '../assets/eris/cutin_switch.png';
import cutinOverdrive from '../assets/eris/cutin_overdrive.png';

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
          transition={{ duration: 0.14 }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#09090D]/72 backdrop-blur-[3px]"
        >
          {/* Persona 5 / ZZZ style diagonal cut-in strip with Eris eyes */}
          <motion.div
            initial={{ x: '-115%', skewY: -3 }}
            animate={{ x: '0%', skewY: -3 }}
            exit={{ x: '118%', skewY: -3 }}
            transition={{ type: 'spring', stiffness: 310, damping: 27 }}
            className="relative w-full overflow-hidden border-y-[3px] shadow-[0_0_90px_rgba(255,42,95,0.65)]"
            style={{
              borderColor: cutIn.overdrive ? '#C8FF2E' : '#FF2A5F',
              height: '215px',
            }}
          >
            {/* Full-bleed Eris Cut-In Art */}
            <img
              src={cutIn.overdrive ? cutinOverdrive : cutinSwitch}
              alt="ERIS Cut-In"
              className="h-full w-full scale-[1.04] object-cover object-center"
            />

            {/* Dramatic side gradient for crisp telemetry readability */}
            <div className="absolute inset-0 bg-gradient-to-r from-[#09090D]/92 via-[#09090D]/40 to-[#09090D]/80" />

            {/* Kinetic HUD Overlay */}
            <div className="absolute inset-0 flex items-center justify-between px-10 skew-y-[3deg]">
              <motion.div
                initial={{ x: -30, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.06, duration: 0.2 }}
                className="flex items-center gap-4"
              >
                <div
                  className="flex h-13 w-13 items-center justify-center shadow-xl"
                  style={{
                    backgroundColor: cutIn.overdrive ? '#C8FF2E' : '#FF2A5F',
                    boxShadow: `0 0 28px ${cutIn.overdrive ? '#C8FF2E' : '#FF2A5F'}`,
                  }}
                >
                  <Zap className="h-7 w-7 fill-[#09090D] text-[#09090D]" />
                </div>
                <div>
                  <div
                    className="font-mono-tech text-[11px] font-bold tracking-[0.28em]"
                    style={{ color: cutIn.overdrive ? '#C8FF2E' : '#FF5C85' }}
                  >
                    {cutIn.overdrive
                      ? 'ERIS OVERDRIVE // SMART SWITCH'
                      : 'SLOT LOCKED // CODEX AUTH UPDATED'}
                  </div>
                  <div className="mt-0.5 font-display text-3xl font-black tracking-tight text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)]">
                    {cutIn.label}
                  </div>
                </div>
              </motion.div>

              {cutIn.remainingPrimary != null && (
                <motion.div
                  initial={{ x: 30, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ delay: 0.08, duration: 0.2 }}
                  className="text-right"
                >
                  <div className="font-mono-tech text-[10px] font-bold tracking-[0.22em] text-[#D8D8EC]">
                    5Ч ЗАРЯД
                  </div>
                  <div
                    className="font-display text-4xl font-black tabular-nums drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)]"
                    style={{ color: cutIn.overdrive ? '#C8FF2E' : '#FFFFFF' }}
                  >
                    {cutIn.remainingPrimary}%
                  </div>
                </motion.div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
