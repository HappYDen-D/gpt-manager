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
  isResetCreditExpiringSoon,
  maskEmail,
} from '../utils/format';
import { sfx } from '../utils/sound';
import { QuotaBar } from './QuotaBar';
import { COMPANIONS } from '../data/companions';

const SLOT_COLORS = ['#FF2A5F', '#C8FF2E', '#00E5FF', '#FFB800', '#FF5E3A', '#A855F7'];

interface AccountCardProps {
  account: AccountProfile;
  isActive: boolean;
  activePrimaryRem: number | null;
  nowMs: number;
}

export const AccountCard: React.FC<AccountCardProps> = ({
  account,
  isActive,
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
    updateMeta,
    deleteAccount,
    setHoveredIntent,
    setAddModalOpen,
    pushToast,
  } = useManagerStore();

  const [editing, setEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState(account.label);
  const [draftNote, setDraftNote] = useState(account.note || '');
  const [draftColor, setDraftColor] = useState(account.accentColor || '#FF2A5F');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [copied, setCopied] = useState(false);

  const isRefreshing = Boolean(refreshingIds[account.id]);
  const isResetting = Boolean(resettingIds[account.id]);
  const isSwitching = switchingId === account.id;
  const badge = getPlanBadgeStyle(account.planType);
  const comp = COMPANIONS[settings.companion];

  const resetCount = getResetCreditsCount(account.quota);
  const resetExpiringSoon = isResetCreditExpiringSoon(account.quota, nowMs);
  const resetTooltip = formatResetCreditTooltip(account.quota, nowMs);

  const pRem = account.quota?.primary?.remainingPercent;
  const sRem = account.quota?.secondary?.remainingPercent;
  const minLeft =
    pRem != null && sRem != null ? Math.min(pRem, sRem) : pRem ?? sRem ?? null;
  const isExhausted =
    account.status === 'limited' ||
    (account.quota && (!account.quota.ordinaryUsageAllowed || (minLeft != null && minLeft <= 0)));
  const edgeColor = isActive
    ? '#C8FF2E'
    : isExhausted
    ? '#FF2A5F'
    : account.accentColor || getQuotaColor(minLeft);

  const deltaVsActive =
    !isActive && pRem != null && activePrimaryRem != null ? pRem - activePrimaryRem : null;

  const openEditor = () => {
    sfx.playClick();
    setDraftLabel(account.label);
    setDraftNote(account.note || '');
    setDraftColor(account.accentColor || '#FF2A5F');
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
      className={`clip-chamfer-sm group relative flex flex-col justify-between overflow-hidden border p-4 transition-all duration-200 ${
        isActive
          ? 'border-[#C8FF2E]/60 bg-[#15181F] shadow-[0_0_24px_rgba(200,255,46,0.1)]'
          : isExhausted
          ? 'bg-hazard-stripes border-[#FF2A5F]/40 bg-[#141018]'
          : 'border-[#252536] bg-[#12121B] hover:-translate-y-[1px] hover:border-[#3D3D58] hover:bg-[#161622] hover:shadow-[0_10px_28px_rgba(0,0,0,0.4)]'
      }`}
    >
      {/* Left vertical status edge */}
      <div className="absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: edgeColor }} />

      {/* Subtle companion hover sheen */}
      {!isActive && !isExhausted && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[1px] opacity-0 transition-opacity duration-200 group-hover:opacity-100"
          style={{
            background: `linear-gradient(90deg, ${comp.accent}CC 0%, transparent 72%)`,
          }}
        />
      )}

      {/* Scanning wave during refresh */}
      {isRefreshing && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="animate-scan-sweep h-full w-1/2 bg-gradient-to-r from-transparent via-[#00E5FF]/15 to-transparent" />
        </div>
      )}

      {/* Header */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {account.pinned && (
              <Pin className="h-3 w-3 shrink-0 fill-[#FFB800] text-[#FFB800]" />
            )}
            <h3
              onDoubleClick={openEditor}
              title="Двойной клик для редактирования"
              className="truncate font-display text-sm font-bold text-white"
            >
              {account.label}
            </h3>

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
                className={`inline-flex shrink-0 items-center gap-1 rounded-xs border px-1.5 py-0.5 font-mono-tech text-[9px] font-bold tracking-wider transition hover:brightness-125 cursor-pointer ${
                  resetExpiringSoon
                    ? 'border-[#FFB800]/60 bg-[#FFB800]/16 text-[#FFB800]'
                    : 'border-[#38F2D6]/50 bg-[#38F2D6]/14 text-[#38F2D6]'
                }`}
              >
                <RotateCcw className={`h-2.5 w-2.5 ${isResetting ? 'animate-spin' : ''}`} />
                <span>×{resetCount}</span>
              </button>
            )}

            <button
              onClick={openEditor}
              className="opacity-0 transition group-hover:opacity-100 text-[#7A7A96] hover:text-white cursor-pointer"
              title="Настроить имя, заметку и цвет"
            >
              <Edit3 className="h-3 w-3" />
            </button>
          </div>

          <button
            onClick={() => void handleCopyEmail()}
            title="Нажми, чтобы скопировать email"
            className="mt-1 inline-flex max-w-full items-center gap-1.5 truncate font-mono-tech text-[11px] text-[#8E8EAA] transition hover:text-white cursor-pointer"
          >
            <span className="truncate">{maskEmail(account.email, settings.privacyMode)}</span>
            {copied ? (
              <Check className="h-3 w-3 shrink-0 text-[#C8FF2E]" />
            ) : (
              <Copy className="h-2.5 w-2.5 shrink-0 opacity-0 transition group-hover:opacity-70" />
            )}
          </button>

          {account.note && !editing && (
            <div className="mt-1 truncate text-[11px] text-[#7D7D99]">{account.note}</div>
          )}
        </div>

        {/* Right status pills */}
        <div className="flex shrink-0 items-center gap-1.5">
          {deltaVsActive != null && deltaVsActive >= 15 && !isExhausted && (
            <span
              title="Запас 5ч больше, чем у текущего активного слота"
              className="rounded-xs bg-[#C8FF2E]/12 px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#C8FF2E] opacity-0 transition group-hover:opacity-100"
            >
              +{deltaVsActive}%
            </span>
          )}

          {isActive ? (
            <span className="rounded-xs bg-[#C8FF2E]/15 px-2 py-0.5 font-mono-tech text-[9px] font-bold tracking-wider text-[#C8FF2E] ring-1 ring-[#C8FF2E]/40">
              ACTIVE
            </span>
          ) : account.status === 'relogin' ? (
            <span className="inline-flex items-center gap-1 rounded-xs bg-[#FF2A5F]/20 px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#FF5C85]">
              <AlertTriangle className="h-2.5 w-2.5" />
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
            className="relative z-10 mt-3 overflow-hidden rounded-xs border border-[#30304A] bg-[#0B0B12] p-2.5"
          >
            <div className="flex flex-col gap-2">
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
                className="w-full rounded-xs border border-[#2C2C44] bg-[#13131E] px-2 py-1 font-display text-xs font-bold text-white outline-none focus:border-[#FF2A5F]"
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
                className="w-full rounded-xs border border-[#2C2C44] bg-[#13131E] px-2 py-1 text-[11px] text-[#D8D8EC] outline-none focus:border-[#FF2A5F]"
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
                    className="rounded-xs px-2 py-1 text-[10px] text-[#8E8EAA] hover:text-white cursor-pointer"
                  >
                    Отмена
                  </button>
                  <button
                    onClick={commitEdit}
                    className="rounded-xs bg-[#C8FF2E] px-2.5 py-1 font-display text-[10px] font-bold text-[#09090D] cursor-pointer"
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

      {/* Reset credit confirmation banner */}
      <AnimatePresence>
        {confirmReset && resetCount > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="relative z-10 mt-3 flex items-center justify-between gap-2 rounded-xs border border-[#38F2D6]/55 bg-[#0E191B] px-2.5 py-1.5"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xs border border-[#38F2D6]/45 bg-[#0A1014]">
                <img
                  src={minLeft != null && minLeft >= 40 ? comp.sprites.tease : comp.sprites.hyped}
                  alt={comp.name}
                  className="h-full w-full scale-[1.55] object-cover object-[50%_15%]"
                />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#D6FFF8]">
                  {minLeft != null && minLeft >= 40
                    ? `Ещё ${minLeft}% заряда — точно тратим сброс?`
                    : 'Сжечь 1 сброс и обнулить лимит?'}
                </div>
                <div className="font-mono-tech text-[9px] text-[#7FCBC1]">
                  Доступно: {resetCount} → останется {Math.max(0, resetCount - 1)}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                onClick={() => setConfirmReset(false)}
                disabled={isResetting}
                className="rounded-xs px-2 py-1 text-[10px] text-[#A5A5C2] hover:text-white cursor-pointer"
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
                className="rounded-xs bg-[#38F2D6] px-2.5 py-1 font-display text-[10px] font-extrabold text-[#071514] transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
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
            className="relative z-10 mt-3 flex items-center justify-between gap-2 rounded-xs border border-[#FF2A5F]/60 bg-[#1B1018] px-2.5 py-1.5"
          >
            <div className="flex items-center gap-2.5">
              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xs border border-[#FF3B6B]/50 bg-[#0F0A12]">
                <img
                  src={comp.sprites.warning}
                  alt={comp.name}
                  className="h-full w-full scale-[1.55] object-cover object-[50%_15%]"
                />
              </div>
              <span className="text-[11px] font-medium text-[#FFD5E0]">
                Точно сносим этот слот?
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setConfirmDelete(false)}
                className="rounded-xs px-2 py-1 text-[10px] text-[#A5A5C2] hover:text-white cursor-pointer"
              >
                Нет
              </button>
              <button
                onClick={() => {
                  setConfirmDelete(false);
                  void deleteAccount(account.id);
                }}
                className="rounded-xs bg-[#FF2A5F] px-2.5 py-1 font-display text-[10px] font-bold text-white cursor-pointer"
              >
                ДА
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer Actions */}
      <div className="relative z-10 mt-4 flex items-center justify-between gap-2 border-t border-[#202030] pt-3">
        <span className="font-mono-tech text-[10px] text-[#666680]">
          {formatRelativeChecked(account.lastCheckedAt, nowMs)}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              sfx.playClick();
              void updateMeta(account.id, { pinned: !account.pinned });
            }}
            title={account.pinned ? 'Открепить слот' : 'Закрепить вверху списка'}
            className={`flex h-7 w-7 items-center justify-center rounded-xs border transition cursor-pointer ${
              account.pinned
                ? 'border-[#FFB800]/60 bg-[#FFB800]/15 text-[#FFB800]'
                : 'border-[#28283C] bg-[#181826] text-[#7A7A96] hover:border-[#FFB800]/50 hover:text-[#FFB800]'
            }`}
          >
            <Pin className={`h-3.5 w-3.5 ${account.pinned ? 'fill-[#FFB800]' : ''}`} />
          </button>

          <button
            onClick={() => void refreshOne(account.id)}
            disabled={isRefreshing}
            title="Проверить лимит аккаунта"
            className="flex h-7 w-7 items-center justify-center rounded-xs border border-[#28283C] bg-[#181826] text-[#A5A5C2] transition hover:border-[#00E5FF]/60 hover:text-[#00E5FF] disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-[#00E5FF]' : ''}`} />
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
              className={`flex h-7 items-center gap-1 rounded-xs border px-2 font-mono-tech text-[10px] font-bold transition disabled:opacity-40 cursor-pointer ${
                isExhausted
                  ? 'border-[#38F2D6]/70 bg-[#38F2D6]/18 text-[#38F2D6] shadow-[0_0_12px_rgba(56,242,214,0.22)] hover:bg-[#38F2D6] hover:text-[#071514]'
                  : 'border-[#28283C] bg-[#181826] text-[#38F2D6] hover:border-[#38F2D6]/60 hover:bg-[#38F2D6]/12'
              }`}
            >
              <RotateCcw className={`h-3 w-3 ${isResetting ? 'animate-spin' : ''}`} />
              {isExhausted && <span className="font-display text-[9px] font-extrabold">СБРОС</span>}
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
            className="flex h-7 w-7 items-center justify-center rounded-xs border border-[#28283C] bg-[#181826] text-[#7A7A96] transition hover:border-[#FF2A5F]/60 hover:text-[#FF2A5F] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>

          {isActive ? (
            <div className="flex h-7 items-center gap-1 rounded-xs border border-[#C8FF2E]/40 bg-[#C8FF2E]/10 px-2.5 font-display text-[10px] font-bold text-[#C8FF2E]">
              <Check className="h-3 w-3" />
              В CODEX
            </div>
          ) : account.status === 'relogin' ? (
            <button
              onClick={() => setAddModalOpen(true)}
              className="clip-chamfer-sm flex h-7 items-center gap-1.5 bg-[#FF2A5F] px-3 font-display text-[10px] font-extrabold text-white transition hover:bg-[#ff4272] cursor-pointer"
            >
              <KeyRound className="h-3 w-3" />
              ПЕРЕЛОГИН
            </button>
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
