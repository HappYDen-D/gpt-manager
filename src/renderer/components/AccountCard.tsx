import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Copy,
  Edit3,
  KeyRound,
  Pin,
  RefreshCw,
  RotateCcw,
  Terminal,
  Trash2,
} from 'lucide-react';
import type { AccountProfile } from '../../shared/types';
import { useManagerStore } from '../store/useManagerStore';
import {
  formatRelativeChecked,
  formatResetCreditTooltip,
  getPlanBadgeStyle,
  getQuotaColor,
  getResetCreditsCount,
  getSubscriptionBadgeInfo,
  isResetCreditExpiringSoon,
  maskEmail,
} from '../utils/format';
import { sfx } from '../utils/sound';
import { QuotaBar } from './QuotaBar';
import { COMPANIONS } from '../data/companions';

const SLOT_COLORS = ['#38F2D6', '#FF3B6B', '#38BDF8', '#A78BFA', '#F59E0B', '#34D399'];

interface AccountCardProps {
  account: AccountProfile;
  isActive: boolean;
  isCliActive: boolean;
  activePrimaryRem: number | null;
  nowMs: number;
}

export const AccountCard: React.FC<AccountCardProps> = ({
  account,
  isActive,
  isCliActive,
  activePrimaryRem,
  nowMs,
}) => {
  const {
    settings,
    refreshingIds,
    resettingIds,
    switchingId,
    refreshOne,
    consumeResetCredit,
    switchTo,
    switchCliTo,
    updateMeta,
    deleteAccount,
    setHoveredIntent,
    setAddModalOpen,
    pushToast,
  } = useManagerStore();

  const [editing, setEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState(account.label);
  const [draftNote, setDraftNote] = useState(account.note || '');
  const [draftColor, setDraftColor] = useState(account.accentColor || '#38BDF8');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [copied, setCopied] = useState(false);

  const isRefreshing = Boolean(refreshingIds[account.id]);
  const isResetting = Boolean(resettingIds[account.id]);
  const isSwitchingApp = switchingId === account.id;
  const isSwitchingCli = switchingId === `cli:${account.id}`;
  const isSplit = Boolean(settings.cliSplitEnabled);
  const badge = getPlanBadgeStyle(account.planType);
  const comp = COMPANIONS[settings.companion];

  const resetCount = getResetCreditsCount(account.quota);
  const resetExpiringSoon = isResetCreditExpiringSoon(account.quota, nowMs);
  const resetTooltip = formatResetCreditTooltip(account.quota, nowMs);
  const subInfo = getSubscriptionBadgeInfo(account.subscriptionUntil, account.planType, resetCount, nowMs);

  const pRem = account.quota?.primary?.remainingPercent;
  const sRem = account.quota?.secondary?.remainingPercent;
  const minLeft =
    pRem != null && sRem != null ? Math.min(pRem, sRem) : pRem ?? sRem ?? null;
  const isExhausted =
    account.status === 'limited' ||
    (account.quota && (!account.quota.ordinaryUsageAllowed || (minLeft != null && minLeft <= 0)));
  const edgeColor = isActive
    ? comp.accent
    : isCliActive
    ? '#38BDF8'
    : isExhausted
    ? '#F43F5E'
    : getQuotaColor(minLeft);

  const deltaVsActive =
    !isActive && pRem != null && activePrimaryRem != null ? pRem - activePrimaryRem : null;

  const openEditor = () => {
    sfx.playClick();
    setDraftLabel(account.label);
    setDraftNote(account.note || '');
    setDraftColor(account.accentColor || '#38BDF8');
    setEditing(true);
  };

  const commitEdit = () => {
    sfx.playClick();
    const cleanLabel = draftLabel.trim() || account.label;
    const cleanNote = draftNote.trim();
    setEditing(false);
    void updateMeta(account.id, {
      label: cleanLabel,
      note: cleanNote,
      accentColor: draftColor,
    });
  };

  const handleCopyEmail = async () => {
    sfx.playClick();
    await window.gptManager.copyText(account.email);
    setCopied(true);
    pushToast('info', 'Email скопирован');
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.22 }}
      onMouseEnter={() => setHoveredIntent({ kind: 'card', account, isActive })}
      onMouseLeave={() => {
        setHoveredIntent(null);
        setConfirmDelete(false);
        setConfirmReset(false);
      }}
      style={
        isActive
          ? {
              borderColor: `${comp.accent}66`,
              boxShadow: `0 0 24px ${comp.accent}1A`,
            }
          : isCliActive
          ? {
              borderColor: 'rgba(56, 189, 248, 0.5)',
              boxShadow: '0 0 22px rgba(56, 189, 248, 0.14)',
            }
          : undefined
      }
      className={`clip-chamfer-sm group relative flex flex-col justify-between overflow-hidden border p-4 transition-all duration-200 ${
        isActive || isCliActive
          ? 'bg-[#161824]'
          : isExhausted
          ? 'bg-hazard-stripes border-[#F43F5E]/35 bg-[#151119]'
          : 'border-[#272A3E] bg-[#131420] hover:-translate-y-[1px] hover:border-[#3D4260] hover:bg-[#161826] hover:shadow-[0_12px_28px_rgba(0,0,0,0.4)]'
      }`}
    >
      {/* Left vertical semantic edge */}
      <div className="absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: edgeColor }} />

      {/* Subtle companion hover sheen */}
      {!isActive && !isExhausted && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[1px] opacity-0 transition-opacity duration-200 group-hover:opacity-100"
          style={{
            background: `linear-gradient(90deg, ${comp.accent}AA 0%, transparent 72%)`,
          }}
        />
      )}

      {/* Scanning wave during refresh */}
      {isRefreshing && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="animate-scan-sweep h-full w-1/2 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
        </div>
      )}

      {/* Header */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {account.pinned && (
              <Pin className="h-3.5 w-3.5 shrink-0 fill-[#F59E0B] text-[#F59E0B]" />
            )}
            <h3
              onDoubleClick={openEditor}
              title="Двойной клик для редактирования"
              className="truncate font-display text-[15px] font-bold text-[#F5F6FA]"
            >
              {account.label}
            </h3>

            <span
              className="shrink-0 rounded-xs px-1.5 py-0.5 font-mono-tech text-[11px] font-semibold tracking-wider"
              style={{
                backgroundColor: badge.bg,
                color: badge.text,
                border: `1px solid ${badge.border}`,
              }}
            >
              {badge.label}
            </span>

            {subInfo && (
              <span
                title={subInfo.tooltip}
                className={`shrink-0 rounded-xs border px-1.5 py-0.5 font-mono-tech text-[11px] font-semibold ${
                  subInfo.state === 'grace'
                    ? 'border-[#F43F5E]/45 bg-[#F43F5E]/12 text-[#FDA4AF]'
                    : subInfo.state === 'soon'
                    ? 'border-[#F59E0B]/45 bg-[#F59E0B]/12 text-[#FCD34D]'
                    : 'border-white/10 bg-white/[0.04] text-[#A8AEC8]'
                }`}
              >
                {subInfo.label}
              </span>
            )}

            {resetCount > 0 && (
              <button
                onClick={() => {
                  sfx.playClick();
                  setConfirmDelete(false);
                  setConfirmReset((v) => !v);
                }}
                onMouseEnter={() => {
                  sfx.playHover();
                  setHoveredIntent({
                    kind: 'reset_credit_btn',
                    label: account.label,
                    count: resetCount,
                    remaining: pRem ?? null,
                  });
                }}
                onMouseLeave={() => setHoveredIntent({ kind: 'card', account, isActive })}
                title={resetTooltip}
                className={`inline-flex shrink-0 items-center gap-1 rounded-xs border px-1.5 py-0.5 font-mono-tech text-[11px] font-bold tracking-wider transition hover:brightness-125 cursor-pointer ${
                  resetExpiringSoon
                    ? 'border-[#F59E0B]/55 bg-[#F59E0B]/15 text-[#FBBF24]'
                    : 'border-[#38BDF8]/45 bg-[#38BDF8]/12 text-[#7DD3FC]'
                }`}
              >
                <RotateCcw className={`h-3 w-3 ${isResetting ? 'animate-spin' : ''}`} />
                <span>×{resetCount}</span>
              </button>
            )}

            <button
              onClick={openEditor}
              className="opacity-0 transition group-hover:opacity-100 text-[#9298B4] hover:text-white cursor-pointer"
              title="Настроить имя, заметку и цвет"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            onClick={() => void handleCopyEmail()}
            title="Нажми, чтобы скопировать email"
            className="mt-1 inline-flex max-w-full items-center gap-1.5 truncate font-mono-tech text-[13px] text-[#B0B5CE] transition hover:text-white cursor-pointer"
          >
            <span className="truncate">{maskEmail(account.email, settings.privacyMode)}</span>
            {copied ? (
              <Check className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
            ) : (
              <Copy className="h-3 w-3 shrink-0 opacity-0 transition group-hover:opacity-75" />
            )}
          </button>

          {account.note && !editing && (
            <div className="mt-1 truncate text-xs text-[#969CB6]">{account.note}</div>
          )}
        </div>

        {/* Right status pills */}
        <div className="flex shrink-0 items-center gap-1.5">
          {deltaVsActive != null && deltaVsActive >= 15 && !isExhausted && (
            <span
              title="Запас 5ч больше, чем у текущего активного слота"
              className="rounded-xs bg-[#34D399]/14 px-2 py-0.5 font-mono-tech text-[11px] font-bold text-[#34D399] opacity-0 transition group-hover:opacity-100"
            >
              +{deltaVsActive}%
            </span>
          )}

          {isCliActive && (
            <span className="inline-flex items-center gap-1 rounded-xs border border-[#38BDF8]/55 bg-[#38BDF8]/16 px-2 py-0.5 font-mono-tech text-[11px] font-bold tracking-wider text-[#7DD3FC]">
              <Terminal className="h-3 w-3" />
              CLI
            </span>
          )}

          {isActive ? (
            <span
              className="rounded-xs px-2 py-0.5 font-mono-tech text-[11px] font-bold tracking-wider"
              style={{
                backgroundColor: `${comp.accent}1F`,
                color: comp.accent,
                boxShadow: `inset 0 0 0 1px ${comp.accent}55`,
              }}
            >
              {isSplit ? 'APP' : 'ACTIVE'}
            </span>
          ) : account.status === 'relogin' ? (
            <span className="inline-flex items-center gap-1 rounded-xs bg-[#F43F5E]/20 px-2 py-0.5 font-mono-tech text-[11px] font-bold text-[#FB7185]">
              <AlertTriangle className="h-3 w-3" />
              RELOGIN
            </span>
          ) : null}
        </div>
      </div>

      {/* Inline Editor Drawer */}
      <AnimatePresence>
        {editing && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="relative z-10 mt-3 overflow-hidden rounded-xs border border-[#343854] bg-[#0B0C14] p-3"
          >
            <div className="flex flex-col gap-2.5">
              <input
                autoFocus
                value={draftLabel}
                onChange={(e) => setDraftLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitEdit();
                  if (e.key === 'Escape') setEditing(false);
                }}
                maxLength={32}
                placeholder="Название слота"
                className="w-full rounded-xs border border-white/15 bg-[#141624] px-2.5 py-1.5 font-display text-xs font-bold text-white outline-none focus:border-white/40"
              />
              <input
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitEdit();
                  if (e.key === 'Escape') setEditing(false);
                }}
                maxLength={64}
                placeholder="Короткая заметка (например: рабочий, оплачен до 20.04)"
                className="w-full rounded-xs border border-white/15 bg-[#141624] px-2.5 py-1.5 text-xs text-[#E2E6F5] outline-none focus:border-white/40"
              />
              <div className="flex items-center justify-between pt-0.5">
                <div className="flex items-center gap-1.5">
                  {SLOT_COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setDraftColor(c)}
                      className={`h-4 w-4 rounded-full transition cursor-pointer ${
                        draftColor === c ? 'scale-115 ring-2 ring-white' : 'opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => setEditing(false)}
                    className="rounded-xs px-2.5 py-1 text-xs text-[#9AA0BA] hover:text-white cursor-pointer"
                  >
                    Отмена
                  </button>
                  <button
                    onClick={commitEdit}
                    style={{ backgroundColor: comp.accent, color: comp.ctaText }}
                    className="rounded-xs px-3 py-1 font-display text-xs font-bold cursor-pointer"
                  >
                    ОК
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quotas */}
      <div className="relative z-10 mt-4 flex flex-col gap-3">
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
                  className="rounded-xs border border-[#2B2E44] bg-[#0D0E16] px-2 py-0.5 font-mono-tech text-[11px] text-[#B4B8D0]"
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
            className="truncate rounded-xs bg-[#F43F5E]/12 px-2.5 py-1.5 font-mono-tech text-xs text-[#FDA4AF]"
          >
            ⚠ {account.lastError}
          </div>
        )}
      </div>

      {/* Reset credit confirmation banner */}
      <AnimatePresence>
        {confirmReset && resetCount > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="relative z-10 mt-3 flex items-center justify-between gap-2 rounded-xs border border-[#38BDF8]/50 bg-[#0D1622] px-3 py-2"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xs border border-[#38BDF8]/40 bg-[#0A1018]">
                <img
                  src={minLeft != null && minLeft >= 40 ? comp.sprites.tease : comp.sprites.hyped}
                  alt={comp.name}
                  className="h-full w-full scale-[1.55] object-cover object-[50%_15%]"
                />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#E0F2FE]">
                  {minLeft != null && minLeft >= 40
                    ? `Ещё ${minLeft}% заряда — точно тратим сброс?`
                    : 'Сжечь 1 сброс и обнулить лимит?'}
                </div>
                <div className="font-mono-tech text-[11px] text-[#7DD3FC]">
                  Доступно: {resetCount} → останется {Math.max(0, resetCount - 1)}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                onClick={() => setConfirmReset(false)}
                disabled={isResetting}
                className="rounded-xs px-2.5 py-1 text-xs text-[#A8ACC4] hover:text-white cursor-pointer"
              >
                Нет
              </button>
              <button
                onClick={() => {
                  void consumeResetCredit(account.id).then((ok) => {
                    if (ok) setConfirmReset(false);
                  });
                }}
                disabled={isResetting}
                className="rounded-xs bg-[#38BDF8] px-3 py-1 font-display text-[11px] font-extrabold text-[#06131D] transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                {isResetting ? '...' : 'СБРОСИТЬ'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete confirmation portrait banner */}
      <AnimatePresence>
        {confirmDelete && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="relative z-10 mt-3 flex items-center justify-between gap-2 rounded-xs border border-[#F43F5E]/55 bg-[#1B1018] px-3 py-2"
          >
            <div className="flex items-center gap-2.5">
              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xs border border-[#F43F5E]/45 bg-[#0F0A12]">
                <img
                  src={comp.sprites.warning}
                  alt={comp.name}
                  className="h-full w-full scale-[1.55] object-cover object-[50%_15%]"
                />
              </div>
              <span className="text-xs font-medium text-[#FFE4E6]">
                Точно сносим этот слот?
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setConfirmDelete(false)}
                className="rounded-xs px-2.5 py-1 text-xs text-[#B4B8D0] hover:text-white cursor-pointer"
              >
                Нет
              </button>
              <button
                onClick={() => {
                  setConfirmDelete(false);
                  void deleteAccount(account.id);
                }}
                className="rounded-xs bg-[#F43F5E] px-3 py-1 font-display text-[11px] font-bold text-white cursor-pointer"
              >
                ДА
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer Actions */}
      <div className="relative z-10 mt-4 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
        <span className="font-mono-tech text-xs text-[#989EB8]">
          {formatRelativeChecked(account.lastCheckedAt, nowMs)}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              sfx.playClick();
              void updateMeta(account.id, { pinned: !account.pinned });
            }}
            title={account.pinned ? 'Открепить слот' : 'Закрепить вверху списка'}
            className={`flex h-8 w-8 items-center justify-center rounded-xs border transition cursor-pointer ${
              account.pinned
                ? 'border-[#F59E0B]/55 bg-[#F59E0B]/15 text-[#FBBF24]'
                : 'border-white/10 bg-white/[0.04] text-[#9298B4] hover:border-[#F59E0B]/50 hover:text-[#FBBF24]'
            }`}
          >
            <Pin className={`h-3.5 w-3.5 ${account.pinned ? 'fill-[#FBBF24]' : ''}`} />
          </button>

          <button
            onClick={() => void refreshOne(account.id)}
            disabled={isRefreshing}
            title="Проверить лимит аккаунта"
            className="flex h-8 w-8 items-center justify-center rounded-xs border border-white/10 bg-white/[0.04] text-[#B4B9D2] transition hover:border-white/25 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>

          {resetCount > 0 && (
            <button
              onClick={() => {
                sfx.playClick();
                setConfirmDelete(false);
                setConfirmReset((v) => !v);
              }}
              onMouseEnter={() => {
                sfx.playHover();
                setHoveredIntent({
                  kind: 'reset_credit_btn',
                  label: account.label,
                  count: resetCount,
                  remaining: pRem ?? null,
                });
              }}
              onMouseLeave={() => setHoveredIntent({ kind: 'card', account, isActive })}
              disabled={isResetting}
              title={resetTooltip}
              className={`flex h-8 items-center gap-1.5 rounded-xs border px-2.5 font-mono-tech text-[11px] font-bold transition disabled:opacity-40 cursor-pointer ${
                isExhausted
                  ? 'border-[#38BDF8]/65 bg-[#38BDF8]/16 text-[#7DD3FC] hover:bg-[#38BDF8] hover:text-[#06131D]'
                  : 'border-white/10 bg-white/[0.04] text-[#7DD3FC] hover:border-[#38BDF8]/55 hover:bg-[#38BDF8]/12'
              }`}
            >
              <RotateCcw className={`h-3.5 w-3.5 ${isResetting ? 'animate-spin' : ''}`} />
              {isExhausted && <span className="font-display text-[10px] font-extrabold">СБРОС</span>}
            </button>
          )}

          <button
            onClick={() => {
              sfx.playWarn();
              setConfirmReset(false);
              setConfirmDelete((v) => !v);
            }}
            onMouseEnter={() => {
              sfx.playHover();
              setHoveredIntent({ kind: 'delete_btn', label: account.label });
            }}
            onMouseLeave={() => setHoveredIntent({ kind: 'card', account, isActive })}
            title="Удалить аккаунт из менеджера"
            className="flex h-8 w-8 items-center justify-center rounded-xs border border-white/10 bg-white/[0.04] text-[#9298B4] transition hover:border-[#F43F5E]/55 hover:text-[#FB7185] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>

          {account.status === 'relogin' ? (
            <button
              onClick={() => setAddModalOpen(true)}
              className="clip-chamfer-sm flex h-8 items-center gap-1.5 bg-[#F43F5E] px-3.5 font-display text-[11px] font-extrabold text-white transition hover:brightness-110 cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" />
              ПЕРЕЛОГИН
            </button>
          ) : isSplit ? (
            <div className="flex items-center gap-1.5">
              {isCliActive ? (
                <div className="flex h-8 items-center gap-1 rounded-xs border border-[#38BDF8]/55 bg-[#38BDF8]/16 px-2.5 font-display text-[11px] font-bold text-[#7DD3FC]">
                  <Terminal className="h-3.5 w-3.5" />
                  В CLI
                </div>
              ) : (
                <button
                  onClick={() => void switchCliTo(account.id)}
                  disabled={switchingId !== null}
                  title="Назначить этот слот для CMD / CLI исполнителей (без перезапуска Codex App)"
                  className="clip-chamfer-sm flex h-8 items-center gap-1 border border-[#38BDF8]/55 bg-[#38BDF8]/14 px-2.5 font-display text-[11px] font-extrabold text-[#7DD3FC] transition hover:bg-[#38BDF8] hover:text-[#06131D] active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  <Terminal className="h-3.5 w-3.5" />
                  {isSwitchingCli ? '...' : 'В CLI'}
                </button>
              )}

              {isActive ? (
                <div
                  className="flex h-8 items-center gap-1 rounded-xs px-2.5 font-display text-[11px] font-bold"
                  style={{
                    backgroundColor: `${comp.accent}1A`,
                    color: comp.accent,
                    boxShadow: `inset 0 0 0 1px ${comp.accent}50`,
                  }}
                >
                  <Check className="h-3.5 w-3.5" />
                  В APP
                </div>
              ) : (
                <button
                  onClick={() => void switchTo(account.id)}
                  onMouseEnter={() => {
                    sfx.playHover();
                    setHoveredIntent({
                      kind: 'switch_cta',
                      label: account.label,
                      remaining: pRem ?? null,
                    });
                  }}
                  onMouseLeave={() => setHoveredIntent({ kind: 'card', account, isActive })}
                  disabled={switchingId !== null}
                  title="Поставить в Codex Desktop App (оркестрант)"
                  className="clip-chamfer-sm flex h-8 items-center gap-1 bg-[#EDF0F8] px-2.5 font-display text-[11px] font-extrabold text-[#0B0C14] transition hover:bg-white active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  {isSwitchingApp ? '...' : 'В APP'}
                </button>
              )}
            </div>
          ) : isActive ? (
            <div
              className="flex h-8 items-center gap-1.5 rounded-xs px-3 font-display text-[11px] font-bold"
              style={{
                backgroundColor: `${comp.accent}1A`,
                color: comp.accent,
                boxShadow: `inset 0 0 0 1px ${comp.accent}50`,
              }}
            >
              <Check className="h-3.5 w-3.5" />
              В CODEX
            </div>
          ) : (
            <button
              onClick={() => void switchTo(account.id)}
              onMouseEnter={() => {
                sfx.playHover();
                setHoveredIntent({
                  kind: 'switch_cta',
                  label: account.label,
                  remaining: pRem ?? null,
                });
              }}
              onMouseLeave={() => setHoveredIntent({ kind: 'card', account, isActive })}
              disabled={isSwitchingApp}
              className="clip-chamfer-sm flex h-8 items-center gap-1.5 bg-[#EDF0F8] px-3.5 font-display text-[11px] font-extrabold text-[#0B0C14] transition hover:bg-white active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              {isSwitchingApp ? '...' : 'ПОСТАВИТЬ'}
            </button>
          )}
        </div>
      </div>
    </motion.article>
  );
};
