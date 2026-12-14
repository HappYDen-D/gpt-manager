import React from 'react';
import { motion } from 'framer-motion';
import { Clock } from 'lucide-react';
import type { QuotaWindow } from '../../shared/types';
import {
  formatResetClock,
  formatResetCountdown,
  formatWindowTitle,
  getQuotaColor,
} from '../utils/format';

interface QuotaBarProps {
  windowData: QuotaWindow | null | undefined;
  fallbackTitle: string;
  nowMs: number;
  size?: 'sm' | 'lg';
}

export const QuotaBar: React.FC<QuotaBarProps> = ({
  windowData,
  fallbackTitle,
  nowMs,
  size = 'sm',
}) => {
  const title = formatWindowTitle(windowData, fallbackTitle);
  const rem = windowData ? windowData.remainingPercent : null;
  const color = getQuotaColor(rem);
  const countdown = formatResetCountdown(windowData?.resetsAt, nowMs);
  const clock = formatResetClock(windowData?.resetsAt);
  const isLg = size === 'lg';

  return (
    <div className={`flex flex-col ${isLg ? 'gap-2' : 'gap-1.5'}`}>
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`font-mono-tech font-semibold tracking-wider ${
              isLg ? 'text-xs text-[#D2D6EA]' : 'text-xs text-[#B6BBD2]'
            }`}
          >
            {title}
          </span>
          {windowData?.resetsAt && (
            <span
              title={`Точное время сброса: ${clock}`}
              className="flex items-center gap-1 font-mono-tech text-xs text-[#9AA0BA]"
            >
              <Clock className="h-3 w-3 shrink-0 text-[#868CA8]" />
              {countdown}
            </span>
          )}
        </div>

        <div className="flex items-baseline gap-1">
          <span
            className={`font-display font-extrabold tabular-nums leading-none ${
              isLg ? 'text-2xl' : 'text-[15px]'
            }`}
            style={{ color }}
          >
            {rem != null ? `${rem}%` : '—'}
          </span>
          {rem != null && (
            <span className="font-mono-tech text-[11px] text-[#8E94AE]">ост.</span>
          )}
        </div>
      </div>

      {/* Segmented tactical bar */}
      <div
        className={`relative w-full overflow-hidden rounded-[3px] bg-[#090A10] ring-1 ring-white/[0.09] ${
          isLg ? 'h-3.5' : 'h-2.5'
        }`}
      >
        <motion.div
          initial={false}
          animate={{ width: `${rem ?? 0}%` }}
          transition={{ type: 'spring', stiffness: 160, damping: 22 }}
          className="h-full rounded-[2px]"
          style={{
            background:
              rem != null
                ? `linear-gradient(90deg, ${color}C8 0%, ${color} 100%)`
                : 'transparent',
            boxShadow: rem != null && rem > 0 ? `0 0 12px ${color}44` : 'none',
          }}
        />
        {/* 10 subtle tactical grid notches */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to right, transparent, transparent calc(10% - 1px), rgba(9,10,16,0.72) calc(10% - 1px), rgba(9,10,16,0.72) 10%)',
          }}
        />
      </div>
    </div>
  );
};
