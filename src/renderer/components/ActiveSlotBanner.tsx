import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, RefreshCw, Sparkles, Terminal, Zap } from 'lucide-react';
import type { AccountProfile } from '../../shared/types';
import { useManagerStore } from '../store/useManagerStore';
import { COMPANIONS } from '../data/companions';
import {
  formatRelativeChecked,
  getPlanBadgeStyle,
  getQuotaColor,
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
    switchingId,
    accounts,
    refreshOne,
    smartSwitch,
    setAddModalOpen,
    setHoveredIntent,
    pushToast,
  } = useManagerStore();

  const [copied, setCopied] = useState(false);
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
  const badge = getPlanBadgeStyle(account.planType);
  const primaryRem = account.quota?.primary?.remainingPercent;
  const secondaryRem = account.quota?.secondary?.remainingPercent;
  const minLeft =
    primaryRem != null && secondaryRem != null
      ? Math.min(primaryRem, secondaryRem)
      : primaryRem ?? secondaryRem ?? null;
  const quotaColor = getQuotaColor(minLeft);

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
