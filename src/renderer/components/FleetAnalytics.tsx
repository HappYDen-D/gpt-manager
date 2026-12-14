import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRightLeft,
  Clock,
  Flame,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Trash2,
  Zap,
} from 'lucide-react';
import { useManagerStore } from '../store/useManagerStore';
import {
  formatResetClock,
  formatResetCountdown,
  getQuotaColor,
  getResetCreditsCount,
} from '../utils/format';
import { COMPANIONS } from '../data/companions';

interface FleetAnalyticsProps {
  nowMs: number;
}

export const FleetAnalytics: React.FC<FleetAnalyticsProps> = ({ nowMs }) => {
  const { accounts, activityLog, settings, clearActivityLog } = useManagerStore();
  const comp = COMPANIONS[settings.companion];

  const stats = useMemo(() => {
    const total = accounts.length;
    const ready = accounts.filter((a) => {
      if (a.status === 'relogin') return false;
      if (!a.quota) return true;
      const p = a.quota.primary?.remainingPercent ?? 100;
      const s = a.quota.secondary?.remainingPercent ?? 100;
      return a.quota.ordinaryUsageAllowed && p > 0 && s > 0;
    }).length;

    const withPrimary = accounts.filter((a) => a.quota?.primary != null);
    const withSecondary = accounts.filter((a) => a.quota?.secondary != null);
    const avgP =
      withPrimary.length > 0
        ? Math.round(
            withPrimary.reduce((acc, a) => acc + (a.quota?.primary?.remainingPercent ?? 0), 0) /
              withPrimary.length
          )
        : null;
    const avgS =
      withSecondary.length > 0
        ? Math.round(
            withSecondary.reduce((acc, a) => acc + (a.quota?.secondary?.remainingPercent ?? 0), 0) /
              withSecondary.length
          )
        : null;

    // Nearest reset among slots that are partially used or exhausted
    const resetting = accounts
      .filter((a) => a.quota?.primary?.resetsAt && (a.quota.primary.remainingPercent < 100))
      .sort((a, b) => (a.quota!.primary!.resetsAt! - b.quota!.primary!.resetsAt!));

    const nextResetAcc = resetting[0] ?? null;
    const totalResetCredits = accounts.reduce((sum, a) => sum + getResetCreditsCount(a.quota), 0);
    const accountsWithReset = accounts.filter((a) => getResetCreditsCount(a.quota) > 0).length;

    return { total, ready, avgP, avgS, nextResetAcc, totalResetCredits, accountsWithReset };
  }, [accounts]);

  const fmtTime = (ts: number) => {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${hh}:${mi}:${ss}`;
  };

  const kindMeta = (kind: string) => {
    switch (kind) {
      case 'smart_switch':
        return { tag: 'SMART', color: comp.accent, icon: <Zap className="h-3.5 w-3.5" style={{ color: comp.accent }} /> };
      case 'switch':
        return { tag: 'SWITCH', color: '#A78BFA', icon: <ArrowRightLeft className="h-3.5 w-3.5 text-[#A78BFA]" /> };
      case 'added':
        return { tag: 'ADDED', color: '#34D399', icon: <PlusCircle className="h-3.5 w-3.5 text-[#34D399]" /> };
      case 'reset_credit':
        return { tag: 'RESET', color: '#38BDF8', icon: <RotateCcw className="h-3.5 w-3.5 text-[#38BDF8]" /> };
      case 'refresh':
        return { tag: 'SCAN', color: '#989EB8', icon: <RefreshCw className="h-3.5 w-3.5 text-[#989EB8]" /> };
      default:
        return { tag: 'ERROR', color: '#FB7185', icon: <Flame className="h-3.5 w-3.5 text-[#FB7185]" /> };
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.2 }}
      className="mt-4 flex flex-col gap-4 pb-6"
    >
      {/* Fleet Charge Overview */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="clip-chamfer-sm border border-[#272A3E] bg-[#131420] p-4">
          <div className="font-mono-tech text-[11px] tracking-wider text-[#989EB8]">
            ОБЩИЙ ЗАРЯД 5Ч
          </div>
          <div
            className="mt-1.5 font-display text-2xl font-black"
            style={{ color: getQuotaColor(stats.avgP) }}
          >
            {stats.avgP != null ? `${stats.avgP}%` : '—'}
          </div>
          <div className="mt-1 font-mono-tech text-xs text-[#9AA0BA]">
            Живых слотов: <strong className="text-[#34D399]">{stats.ready}</strong> / {stats.total}
          </div>
        </div>

        <div className="clip-chamfer-sm border border-[#272A3E] bg-[#131420] p-4">
          <div className="font-mono-tech text-[11px] tracking-wider text-[#989EB8]">
            ОБЩИЙ ЗАРЯД 7Д
          </div>
          <div
            className="mt-1.5 font-display text-2xl font-black"
            style={{ color: getQuotaColor(stats.avgS) }}
          >
            {stats.avgS != null ? `${stats.avgS}%` : '—'}
          </div>
          <div className="mt-1 font-mono-tech text-xs text-[#9AA0BA]">
            Средний недельный запас
          </div>
        </div>

        <div className="clip-chamfer-sm border border-[#272A3E] bg-[#131420] p-4">
          <div className="flex items-center gap-1.5 font-mono-tech text-[11px] tracking-wider text-[#989EB8]">
            <RotateCcw className="h-3.5 w-3.5 text-[#38BDF8]" />
            СБРОСЫ ЛИМИТА
          </div>
          <div
            className="mt-1.5 font-display text-2xl font-black"
            style={{ color: stats.totalResetCredits > 0 ? '#7DD3FC' : '#8E94AE' }}
          >
            {stats.totalResetCredits}
          </div>
          <div className="mt-1 font-mono-tech text-xs text-[#9AA0BA]">
            {stats.totalResetCredits > 0
              ? `На ${stats.accountsWithReset} ${stats.accountsWithReset === 1 ? 'слоте' : 'слотах'}`
              : 'Доступных купонов нет'}
          </div>
        </div>

        <div className="clip-chamfer-sm border border-[#272A3E] bg-[#131420] p-4">
          <div className="flex items-center gap-1.5 font-mono-tech text-[11px] tracking-wider text-[#989EB8]">
            <Clock className="h-3.5 w-3.5" style={{ color: comp.accent }} />
            БЛИЖАЙШИЙ СБРОС 5Ч
          </div>
          {stats.nextResetAcc ? (
            <>
              <div className="mt-1.5 font-display text-xl font-black text-white">
                {formatResetCountdown(stats.nextResetAcc.quota?.primary?.resetsAt, nowMs)}
              </div>
              <div className="mt-1 truncate font-mono-tech text-xs text-[#A5ABC5]">
                {stats.nextResetAcc.label} · {formatResetClock(stats.nextResetAcc.quota?.primary?.resetsAt)}
              </div>
            </>
          ) : (
            <>
              <div className="mt-1.5 font-display text-xl font-black text-[#34D399]">100%</div>
              <div className="mt-1 font-mono-tech text-xs text-[#9AA0BA]">
                Все окна полные
              </div>
            </>
          )}
        </div>
      </div>

      {/* Live Switchboard Log */}
      <div className="clip-chamfer border border-[#272A3E] bg-[#12131F] p-4">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4" style={{ color: comp.accent }} />
            <h3 className="font-display text-xs font-extrabold tracking-wider text-white">
              ЖУРНАЛ ПЕРЕКЛЮЧЕНИЙ
            </h3>
            <span className="font-mono-tech text-xs text-[#9298B4]">
              [{activityLog.length}]
            </span>
          </div>

          {activityLog.length > 0 && (
            <button
              onClick={() => void clearActivityLog()}
              className="flex items-center gap-1 rounded-xs border border-[#29293D] bg-[#181826] px-2.5 py-1 font-mono-tech text-[10px] text-[#9A9AB5] transition hover:border-[#FF2A5F]/60 hover:text-[#FF5C85] cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              Очистить
            </button>
          )}
        </div>

        {activityLog.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <img
              src={comp.sprites.idle}
              alt={comp.name}
              className="h-40 w-auto object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.7)]"
            />
            <div className="mt-2 font-display text-sm font-bold text-white">Пока тишина на линии</div>
            <p className="mt-1 max-w-xs text-xs text-[#8E8EAA]">
              Как только начнёшь переключать слоты или обновлять квоты — {comp.name} запишет сюда историю.
            </p>
          </div>
        ) : (
          <div className="mt-3 flex max-h-[340px] flex-col gap-1.5 overflow-y-auto pr-1">
            {activityLog.map((ev) => {
              const meta = kindMeta(ev.kind);
              return (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-3 rounded-xs border border-[#1E1E2E] bg-[#0D0D15] px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {meta.icon}
                    <span
                      className="shrink-0 rounded-xs px-1.5 py-0.5 font-mono-tech text-[9px] font-bold tracking-wider"
                      style={{
                        color: meta.color,
                        backgroundColor: `${meta.color}18`,
                      }}
                    >
                      {meta.tag}
                    </span>
                    {ev.accountLabel && (
                      <span className="shrink-0 font-semibold text-white">{ev.accountLabel}</span>
                    )}
                    <span className="truncate text-[#9E9EB8]">{ev.detail}</span>
                  </div>
                  <span className="shrink-0 font-mono-tech text-[10px] text-[#666680]">
                    {fmtTime(ev.ts)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </motion.div>
  );
};
