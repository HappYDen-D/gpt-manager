import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, CheckCircle2, Copy, RefreshCw, RotateCcw, Sparkles, Terminal, Zap } from 'lucide-react';
import type { AccountProfile } from '../../shared/types';
import { useManagerStore } from '../store/useManagerStore';
import { COMPANIONS } from '../data/companions';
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

interface ActiveSlotBannerProps {
  account: AccountProfile | null;
  nowMs: number;
}

export const ActiveSlotBanner: React.FC<ActiveSlotBannerProps> = ({ account, nowMs }) => {
  const {
    settings,
    refreshingIds,
    resettingIds,
    switchingId,
    accounts,
    refreshOne,
    consumeResetCredit,
    smartSwitch,
    setAddModalOpen,
    setHoveredIntent,
    pushToast,
  } = useManagerStore();

  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const comp = COMPANIONS[settings.companion];

  if (!account) {
    return (
      <div className="clip-chamfer relative shrink-0 overflow-hidden border border-[#2A2A3D] bg-[#12121A]/90 p-5">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div
              className="font-mono-tech text-[10px] font-semibold tracking-widest"
              style={{ color: comp.accent }}
            >
              CODEX ACTIVE SLOT // OFFLINE
            </div>
            <h2 className="mt-1 font-display text-lg font-bold text-white">
              Нет активного аккаунта в Codex
            </h2>
            <p className="mt-1 text-xs text-[#9A9AB5]">
              Добавь первый аккаунт ChatGPT или импортируй текущий из{' '}
              <code className="font-mono-tech text-[#C8FF2E]">~/.codex/auth.json</code>.
            </p>
          </div>
          <button
            onClick={() => setAddModalOpen(true)}
            onMouseEnter={() => {
              sfx.playHover();
              setHoveredIntent({ kind: 'add_btn' });
            }}
            onMouseLeave={() => setHoveredIntent(null)}
            style={{
              backgroundColor: comp.accent,
              color: comp.ctaText,
              boxShadow: `0 0 24px ${comp.accent}55`,
            }}
            className="clip-chamfer-sm flex items-center gap-2 px-4 py-2.5 font-display text-xs font-bold transition hover:brightness-110 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            ДОБАВИТЬ АККАУНТ
          </button>
        </div>
      </div>
    );
  }

  const isRefreshing = Boolean(refreshingIds[account.id]);
  const isResetting = Boolean(resettingIds[account.id]);
  const badge = getPlanBadgeStyle(account.planType);
  const primaryRem = account.quota?.primary?.remainingPercent;
  const secondaryRem = account.quota?.secondary?.remainingPercent;
  const minLeft =
    primaryRem != null && secondaryRem != null
      ? Math.min(primaryRem, secondaryRem)
      : primaryRem ?? secondaryRem ?? null;
  const quotaColor = getQuotaColor(minLeft);
  const resetCount = getResetCreditsCount(account.quota);
  const resetExpiringSoon = isResetCreditExpiringSoon(account.quota, nowMs);
  const resetTooltip = formatResetCreditTooltip(account.quota, nowMs);

  const handleCopyEmail = async () => {
    sfx.playClick();
    await window.gptManager.copyText(account.email);
    setCopied(true);
    pushToast('info', 'Email скопирован');
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <section className="clip-chamfer relative shrink-0 overflow-hidden border border-[#2D2D42] bg-gradient-to-br from-[#161622] via-[#12121A] to-[#0E0E15] p-4 shadow-[0_14px_40px_rgba(0,0,0,0.45)]">
      {/* Top glowing accent strip */}
      <div
        className="absolute inset-x-0 top-0 h-[2px] transition-all duration-500"
        style={{
          background: `linear-gradient(90deg, ${comp.accent} 0%, ${quotaColor} 60%, transparent 100%)`,
        }}
      />

      {/* Scan overlay when refreshing */}
      {isRefreshing && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="animate-scan-sweep h-full w-1/3 bg-gradient-to-r from-transparent via-[#38F2D6]/15 to-transparent" />
        </div>
      )}

      <div className="relative z-10 flex flex-col gap-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xs bg-[#C8FF2E]/15 px-2 py-0.5 font-mono-tech text-[10px] font-bold tracking-wider text-[#C8FF2E] ring-1 ring-[#C8FF2E]/40">
                <CheckCircle2 className="h-3 w-3" />
                АКТИВЕН В CODEX
              </span>

              <span
                className="rounded-xs px-2 py-0.5 font-mono-tech text-[10px] font-bold tracking-wider"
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
                    setConfirmReset((v) => !v);
                  }}
                  onMouseEnter={() => {
                    sfx.playHover();
                    setHoveredIntent({
                      kind: 'reset_credit_btn',
                      label: account.label,
                      count: resetCount,
                      remaining: primaryRem ?? null,
                    });
                  }}
                  onMouseLeave={() => setHoveredIntent(null)}
                  title={resetTooltip}
                  className={`inline-flex items-center gap-1 rounded-xs border px-2 py-0.5 font-mono-tech text-[10px] font-bold tracking-wider transition hover:brightness-125 cursor-pointer ${
                    resetExpiringSoon
                      ? 'border-[#FFB800]/60 bg-[#FFB800]/16 text-[#FFB800]'
                      : 'border-[#38F2D6]/55 bg-[#38F2D6]/14 text-[#38F2D6]'
                  }`}
                >
                  <RotateCcw className={`h-3 w-3 ${isResetting ? 'animate-spin' : ''}`} />
                  СБРОСОВ: {resetCount}
                </button>
              )}

              <span className="font-mono-tech text-[10px] text-[#787894]">
                обновлено: {formatRelativeChecked(account.lastCheckedAt, nowMs)}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
              <h2 className="truncate font-display text-lg font-extrabold tracking-tight text-white">
                {account.label}
              </h2>
              <button
                onClick={() => void handleCopyEmail()}
                title="Нажми, чтобы скопировать email"
                className="group inline-flex items-center gap-1.5 truncate font-mono-tech text-xs text-[#A5A5C2] transition hover:text-white cursor-pointer"
              >
                <span>{maskEmail(account.email, settings.privacyMode)}</span>
                {copied ? (
                  <Check className="h-3 w-3 text-[#C8FF2E]" />
                ) : (
                  <Copy className="h-3 w-3 opacity-0 transition group-hover:opacity-70" />
                )}
              </button>
            </div>
            {account.note && <div className="mt-1 text-xs text-[#8D8DA8]">{account.note}</div>}
          </div>

          <div className="flex items-center gap-2">
            {resetCount > 0 && (
              <button
                onClick={() => {
                  sfx.playClick();
                  setConfirmReset((v) => !v);
                }}
                onMouseEnter={() => {
                  sfx.playHover();
                  setHoveredIntent({
                    kind: 'reset_credit_btn',
                    label: account.label,
                    count: resetCount,
                    remaining: primaryRem ?? null,
                  });
                }}
                onMouseLeave={() => setHoveredIntent(null)}
                disabled={isResetting}
                title={resetTooltip}
                className="flex h-9 items-center gap-1.5 rounded-xs border border-[#38F2D6]/55 bg-[#38F2D6]/14 px-3 text-xs font-semibold text-[#38F2D6] transition hover:bg-[#38F2D6] hover:text-[#071514] disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className={`h-3.5 w-3.5 ${isResetting ? 'animate-spin' : ''}`} />
                Сбросить
              </button>
            )}

            <button
              onClick={() => void refreshOne(account.id)}
              onMouseEnter={() => {
                sfx.playHover();
                setHoveredIntent({ kind: 'refresh_btn' });
              }}
              onMouseLeave={() => setHoveredIntent(null)}
              disabled={isRefreshing}
              className="flex h-9 items-center gap-1.5 rounded-xs border border-[#2D2D44] bg-[#181826] px-3 text-xs font-semibold text-[#E5E5F2] transition hover:border-[#38F2D6]/60 hover:text-[#38F2D6] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-[#38F2D6]' : ''}`} />
              Обновить
            </button>

            {accounts.length > 1 && (
              <button
                onClick={() => void smartSwitch()}
                onMouseEnter={() => {
                  sfx.playHover();
                  setHoveredIntent({ kind: 'switch_cta' });
                }}
                onMouseLeave={() => setHoveredIntent(null)}
                disabled={switchingId !== null}
                style={{
                  backgroundColor: comp.accent,
                  color: comp.ctaText,
                  boxShadow: `0 0 20px ${comp.accent}55`,
                }}
                className="clip-chamfer-sm flex h-9 items-center gap-1.5 px-3.5 font-display text-[11px] font-extrabold tracking-wide transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5 fill-current" />
                СВИТЧ НА ЛУЧШИЙ
              </button>
            )}
          </div>
        </div>

        <AnimatePresence>
          {confirmReset && resetCount > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xs border border-[#38F2D6]/50 bg-[#0D1A1D] px-3.5 py-2">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xs border border-[#38F2D6]/45 bg-[#0A1014]">
                    <img
                      src={minLeft != null && minLeft >= 40 ? comp.sprites.tease : comp.sprites.hyped}
                      alt={comp.name}
                      className="h-full w-full scale-[1.6] object-cover object-[50%_15%]"
                    />
                  </div>
                  <div className="text-xs text-[#D6FFF8]">
                    {minLeft != null && minLeft >= 40
                      ? `У слота «${account.label}» ещё ${minLeft}% заряда — точно тратим 1 сброс из ${resetCount}?`
                      : `Применить 1 сброс к «${account.label}» (останется ${Math.max(0, resetCount - 1)}) и вернуть лимит?`}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setConfirmReset(false)}
                    disabled={isResetting}
                    className="rounded-xs px-2.5 py-1 text-xs text-[#9A9AB5] hover:text-white cursor-pointer"
                  >
                    Отмена
                  </button>
                  <button
                    onClick={() => {
                      void consumeResetCredit(account.id).then((ok) => {
                        if (ok) setConfirmReset(false);
                      });
                    }}
                    disabled={isResetting}
                    className="clip-chamfer-sm bg-[#38F2D6] px-3.5 py-1 font-display text-[11px] font-extrabold text-[#071514] transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    {isResetting ? 'СБРАСЫВАЮ...' : 'ДА, СБРОСИТЬ'}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-1 gap-4 rounded-xs border border-[#222234] bg-[#0D0D14]/85 p-3.5 sm:grid-cols-2">
          <QuotaBar
            windowData={account.quota?.primary}
            fallbackTitle="5Ч ОКНО"
            nowMs={nowMs}
            size="lg"
          />
          <QuotaBar
            windowData={account.quota?.secondary}
            fallbackTitle="7Д ЛИМИТ"
            nowMs={nowMs}
            size="lg"
          />
        </div>

        {(account.quota?.credits?.hasCredits || account.lastError) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            {account.quota?.credits?.hasCredits && (
              <span className="inline-flex items-center gap-1.5 font-mono-tech text-[#C8FF2E]">
                <Terminal className="h-3 w-3" />
                Кредиты: {account.quota.credits.unlimited ? 'Безлимит' : account.quota.credits.balance ?? '0'}
              </span>
            )}
            {account.lastError && (
              <span className="truncate font-mono-tech text-[#FF6B91]">⚠ {account.lastError}</span>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
