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

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono-tech text-[10px] font-semibold tracking-wider text-[#9A9AB5]">
            {title}
          </span>
          {windowData?.resetsAt && (
            <span
              title={`Точное время сброса: ${clock}`}
              className="flex items-center gap-1 font-mono-tech text-[10px] text-[#6E6E8A]"
            >
              <Clock className="h-2.5 w-2.5" />
              {countdown}
            </span>
          )}
        </div>

        <div className="flex items-baseline gap-1">
          <span
            className={`font-display font-bold tabular-nums ${
              size === 'lg' ? 'text-base' : 'text-xs'
            }`}
            style={{ color }}
          >
            {rem != null ? `${rem}%` : '—'}
          </span>
          {rem != null && (
            <span className="font-mono-tech text-[9px] text-[#6E6E8A]">ост.</span>
          )}
        </div>
      </div>

      {/* Segmented tactical bar */}
      <div
        className={`relative w-full overflow-hidden rounded-[2px] bg-[#0B0B11] ring-1 ring-[#252536] ${
          size === 'lg' ? 'h-3' : 'h-2'
        }`}
      >
        <motion.div
          initial={false}
          animate={{ width: `${rem ?? 0}%` }}
          transition={{ type: 'spring', stiffness: 160, damping: 22 }}
          className="h-full rounded-[1px]"
          style={{
            background:
              rem != null
                ? `linear-gradient(90deg, ${color}BB 0%, ${color} 100%)`
                : 'transparent',
            boxShadow: rem != null && rem > 0 ? `0 0 12px ${color}66` : 'none',
          }}
        />
        {/* 10 subtle tactical grid notches */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to right, transparent, transparent calc(10% - 1px), rgba(9,9,13,0.7) calc(10% - 1px), rgba(9,9,13,0.7) 10%)',
          }}
        />
      </div>
    </div>
  );
};
