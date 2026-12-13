import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Edit3,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { AccountProfile } from '../../shared/types';
import { useManagerStore } from '../store/useManagerStore';
import {
  formatRelativeChecked,
  getPlanBadgeStyle,
  getQuotaColor,
  maskEmail,
} from '../utils/format';
import { QuotaBar } from './QuotaBar';

interface AccountCardProps {
  account: AccountProfile;
  isActive: boolean;
  nowMs: number;
}

export const AccountCard: React.FC<AccountCardProps> = ({ account, isActive, nowMs }) => {
  const {
    settings,
    refreshingIds,
    switchingId,
    refreshOne,
    switchTo,
    updateMeta,
    deleteAccount,
  } = useManagerStore();

  const [editing, setEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState(account.label);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isRefreshing = Boolean(refreshingIds[account.id]);
  const isSwitching = switchingId === account.id;
  const badge = getPlanBadgeStyle(account.planType);

  const pRem = account.quota?.primary?.remainingPercent;
  const sRem = account.quota?.secondary?.remainingPercent;
  const minLeft =
    pRem != null && sRem != null ? Math.min(pRem, sRem) : pRem ?? sRem ?? null;
  const isExhausted =
    account.status === 'limited' ||
    (account.quota && (!account.quota.ordinaryUsageAllowed || (minLeft != null && minLeft <= 0)));
  const statusColor = isExhausted ? '#FF2A5F' : getQuotaColor(minLeft);

  const commitLabel = () => {
    const clean = draftLabel.trim();
    setEditing(false);
    if (clean && clean !== account.label) {
      void updateMeta(account.id, { label: clean });
    } else {
      setDraftLabel(account.label);
    }
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.22 }}
      className={`clip-chamfer-sm group relative flex flex-col justify-between overflow-hidden border p-4 transition-colors ${
        isActive
          ? 'border-[#C8FF2E]/60 bg-[#15181F] shadow-[0_0_24px_rgba(200,255,46,0.1)]'
          : isExhausted
          ? 'bg-hazard-stripes border-[#FF2A5F]/40 bg-[#141018]'
          : 'border-[#252536] bg-[#12121B] hover:border-[#3A3A54] hover:bg-[#161622]'
      }`}
    >
      {/* Left vertical status edge */}
      <div
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ backgroundColor: isActive ? '#C8FF2E' : statusColor }}
      />

      {/* Scanning wave during refresh */}
      {isRefreshing && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="animate-scan-sweep h-full w-1/2 bg-gradient-to-r from-transparent via-[#00E5FF]/15 to-transparent" />
        </div>
      )}

      {/* Header */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {editing ? (
              <input
                autoFocus
                value={draftLabel}
                onChange={(e) => setDraftLabel(e.target.value)}
                onBlur={commitLabel}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitLabel();
                  if (e.key === 'Escape') {
                    setDraftLabel(account.label);
                    setEditing(false);
                  }
                }}
                maxLength={32}
                className="w-full rounded-xs border border-[#FF2A5F] bg-[#0B0B11] px-2 py-0.5 font-display text-xs font-bold text-white outline-none"
              />
            ) : (
              <div className="flex min-w-0 items-center gap-1.5">
                <h3
                  onDoubleClick={() => {
                    setDraftLabel(account.label);
                    setEditing(true);
                  }}
                  title="Двойной клик для переименования"
                  className="truncate font-display text-sm font-bold text-white"
                >
                  {account.label}
                </h3>
                <button
                  onClick={() => {
                    setDraftLabel(account.label);
                    setEditing(true);
                  }}
                  className="opacity-0 transition group-hover:opacity-100 text-[#7A7A96] hover:text-white cursor-pointer"
                  title="Переименовать слот"
                >
                  <Edit3 className="h-3 w-3" />
                </button>
              </div>
            )}

            <span
              className="shrink-0 rounded-xs px-1.5 py-0.5 font-mono-tech text-[9px] font-bold tracking-wider"
              style={{
                backgroundColor: badge.bg,
                color: badge.text,
                border: `1px solid ${badge.border}`,
              }}
            >
              {badge.label}
            </span>
          </div>

          <div className="mt-1 truncate font-mono-tech text-[11px] text-[#8E8EAA]">
            {maskEmail(account.email, settings.privacyMode)}
          </div>
        </div>

        {/* Active pill or status */}
        {isActive ? (
          <span className="shrink-0 rounded-xs bg-[#C8FF2E]/15 px-2 py-0.5 font-mono-tech text-[9px] font-bold tracking-wider text-[#C8FF2E] ring-1 ring-[#C8FF2E]/40">
            ACTIVE
          </span>
        ) : account.status === 'relogin' ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-xs bg-[#FF2A5F]/20 px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#FF5C85]">
            <AlertTriangle className="h-2.5 w-2.5" />
            RELOGIN
          </span>
        ) : null}
      </div>

      {/* Quotas */}
      <div className="relative z-10 mt-3.5 flex flex-col gap-2.5">
        <QuotaBar windowData={account.quota?.primary} fallbackTitle="5Ч ОКНО" nowMs={nowMs} />
        <QuotaBar windowData={account.quota?.secondary} fallbackTitle="7Д ЛИМИТ" nowMs={nowMs} />

        {/* Extra model limits if any */}
        {account.quota && account.quota.extraLimits.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {account.quota.extraLimits.map((ex) => {
              const exRem = ex.primary?.remainingPercent ?? ex.secondary?.remainingPercent;
              return (
                <span
                  key={ex.limitId}
                  className="rounded-xs border border-[#28283B] bg-[#0D0D14] px-1.5 py-0.5 font-mono-tech text-[9px] text-[#A2A2BC]"
                >
                  {ex.limitName || ex.limitId}:{' '}
                  <strong style={{ color: getQuotaColor(exRem) }}>
                    {exRem != null ? `${exRem}%` : '—'}
                  </strong>
                </span>
              );
            })}
          </div>
        )}

        {account.lastError && (
          <div
            title={account.lastError}
            className="truncate rounded-xs bg-[#FF2A5F]/10 px-2 py-1 font-mono-tech text-[10px] text-[#FF7096]"
          >
            ⚠ {account.lastError}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="relative z-10 mt-4 flex items-center justify-between gap-2 border-t border-[#202030] pt-3">
        <span className="font-mono-tech text-[10px] text-[#666680]">
          {formatRelativeChecked(account.lastCheckedAt, nowMs)}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => void refreshOne(account.id)}
            disabled={isRefreshing}
            title="Проверить лимит аккаунта"
            className="flex h-7 w-7 items-center justify-center rounded-xs border border-[#28283C] bg-[#181826] text-[#A5A5C2] transition hover:border-[#00E5FF]/60 hover:text-[#00E5FF] disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-[#00E5FF]' : ''}`} />
          </button>

          {confirmDelete ? (
            <button
              onClick={() => {
                setConfirmDelete(false);
                void deleteAccount(account.id);
              }}
              onMouseLeave={() => setConfirmDelete(false)}
              title="Нажми ещё раз для удаления"
              className="flex h-7 items-center gap-1 rounded-xs bg-[#FF2A5F] px-2 font-mono-tech text-[10px] font-bold text-white transition cursor-pointer"
            >
              Удалить?
            </button>
          ) : (
            <button
              onClick={() => setConfirmDelete(true)}
              title="Удалить аккаунт из менеджера"
              className="flex h-7 w-7 items-center justify-center rounded-xs border border-[#28283C] bg-[#181826] text-[#7A7A96] transition hover:border-[#FF2A5F]/60 hover:text-[#FF2A5F] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          {isActive ? (
            <div className="flex h-7 items-center gap-1 rounded-xs border border-[#C8FF2E]/40 bg-[#C8FF2E]/10 px-2.5 font-display text-[10px] font-bold text-[#C8FF2E]">
              <Check className="h-3 w-3" />
              В CODEX
            </div>
          ) : (
            <button
              onClick={() => void switchTo(account.id)}
              disabled={isSwitching}
              className="clip-chamfer-sm flex h-7 items-center gap-1.5 bg-[#F5F5FA] px-3 font-display text-[10px] font-extrabold text-[#09090D] transition hover:bg-[#C8FF2E] active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <ArrowRightLeft className="h-3 w-3" />
              {isSwitching ? '...' : 'ПОСТАВИТЬ'}
            </button>
          )}
        </div>
      </div>
    </motion.article>
  );
};
