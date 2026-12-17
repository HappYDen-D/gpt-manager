import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Copy,
  Edit3,
  FileCode2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import type { AccountProfile } from '../../shared/types';
import { useManagerStore } from '../store/useManagerStore';
import { COMPANIONS } from '../data/companions';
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

interface ActiveSlotBannerProps {
  account: AccountProfile | null;
  cliAccount: AccountProfile | null;
  nowMs: number;
}

export const ActiveSlotBanner: React.FC<ActiveSlotBannerProps> = ({
  account,
  cliAccount,
  nowMs,
}) => {
  const {
    settings,
    cliBridge,
    refreshingIds,
    resettingIds,
    switchingId,
    accounts,
    refreshOne,
    consumeResetCredit,
    updateMeta,
    smartSwitch,
    smartSwitchCli,
    openCliConfig,
    setAddModalOpen,
    setHoveredIntent,
    pushToast,
  } = useManagerStore();

  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const comp = COMPANIONS[settings.companion];

  if (!account) {
    return (
      <div className="clip-chamfer relative shrink-0 overflow-hidden border border-[#2D3048] bg-[#13141F] p-5">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div
              className="font-mono-tech text-[11px] font-semibold tracking-widest"
              style={{ color: comp.accent }}
            >
              ОСНОВНОЙ СЛОТ CODEX // НЕ ВЫБРАН
            </div>
            <h2 className="mt-1.5 font-display text-xl font-extrabold text-white">
              Нет активного аккаунта в Codex
            </h2>
            <p className="mt-1 text-[13px] text-[#A8ACC4]">
              Добавь первый аккаунт ChatGPT или импортируй текущий из{' '}
              <code className="font-mono-tech text-[#E2E6F5]">~/.codex/auth.json</code>.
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
              boxShadow: `0 0 24px ${comp.accent}44`,
            }}
            className="clip-chamfer-sm flex h-10 items-center gap-2 px-5 font-display text-xs font-extrabold transition hover:brightness-110 cursor-pointer"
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
  const isExhausted =
    account.status === 'limited' ||
    (account.quota && (!account.quota.ordinaryUsageAllowed || (minLeft != null && minLeft <= 0)));
  const heroAccent = isExhausted ? '#F43F5E' : comp.accent;

  const resetCount = getResetCreditsCount(account.quota);
  const resetExpiringSoon = isResetCreditExpiringSoon(account.quota, nowMs);
  const resetTooltip = formatResetCreditTooltip(account.quota, nowMs);
  const subInfo = getSubscriptionBadgeInfo(account.subscriptionUntil, account.planType, resetCount, nowMs);

  const openEditor = () => {
    sfx.playClick();
    setDraftLabel(account.label);
    setDraftNote(account.note || '');
    setEditing(true);
  };

  const commitEdit = () => {
    sfx.playClick();
    const cleanLabel = draftLabel.trim() || account.label;
    const cleanNote = draftNote.trim();
    setEditing(false);
    void updateMeta(account.id, { label: cleanLabel, note: cleanNote });
  };

  const handleCopyEmail = async () => {
    sfx.playClick();
    await window.gptManager.copyText(account.email);
    setCopied(true);
    pushToast('info', 'Email скопирован');
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <section
      className="clip-chamfer relative shrink-0 overflow-hidden bg-gradient-to-br from-[#181A28] via-[#131521] to-[#0E1019] p-5 transition-colors duration-300"
      style={{
        border: `1.5px solid ${heroAccent}5C`,
        boxShadow: `0 18px 46px rgba(0, 0, 0, 0.52), inset 0 1px 0 ${heroAccent}44`,
      }}
    >
      {/* Dominant top bar & subtle ambient wash */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] transition-all duration-500"
        style={{
          background: `linear-gradient(90deg, ${heroAccent} 0%, ${heroAccent}66 55%, transparent 100%)`,
        }}
      />
      <div
        className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full blur-[90px] transition-colors duration-500"
        style={{ backgroundColor: `${heroAccent}22` }}
      />

      {/* Scan overlay when refreshing */}
      {isRefreshing && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="animate-scan-sweep h-full w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
        </div>
      )}

      <div className="relative z-10 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            {/* Top Meta Row */}
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-xs px-2.5 py-0.5 font-mono-tech text-[11px] font-bold tracking-wider"
                style={{
                  backgroundColor: `${heroAccent}1F`,
                  color: heroAccent,
                  boxShadow: `inset 0 0 0 1px ${heroAccent}55`,
                }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: heroAccent,
                    boxShadow: `0 0 8px ${heroAccent}`,
                  }}
                />
                {isExhausted
                  ? settings.cliSplitEnabled
                    ? 'APP // ЛИМИТ ИСЧЕРПАН'
                    : 'ЛИМИТ ИСЧЕРПАН'
                  : settings.cliSplitEnabled
                  ? 'APP // ОРКЕСТРАНТ'
                  : 'АКТИВЕН В CODEX'}
              </span>

              <span
                className="rounded-xs px-2 py-0.5 font-mono-tech text-[11px] font-semibold tracking-wider"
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
                  className={`rounded-xs border px-2 py-0.5 font-mono-tech text-[11px] font-semibold ${
                    subInfo.state === 'grace'
                      ? 'border-[#F43F5E]/45 bg-[#F43F5E]/12 text-[#FDA4AF]'
                      : subInfo.state === 'soon'
                      ? 'border-[#F59E0B]/45 bg-[#F59E0B]/12 text-[#FCD34D]'
                      : 'border-white/10 bg-white/[0.04] text-[#B4B9D2]'
                  }`}
                >
                  {subInfo.label}
                </span>
              )}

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
                  className={`inline-flex items-center gap-1 rounded-xs border px-2 py-0.5 font-mono-tech text-[11px] font-bold tracking-wider transition hover:brightness-125 cursor-pointer ${
                    resetExpiringSoon
                      ? 'border-[#F59E0B]/60 bg-[#F59E0B]/15 text-[#FBBF24]'
                      : 'border-[#38BDF8]/50 bg-[#38BDF8]/12 text-[#7DD3FC]'
                  }`}
                >
                  <RotateCcw className={`h-3 w-3 ${isResetting ? 'animate-spin' : ''}`} />
                  ×{resetCount}
                </button>
              )}

              <span className="font-mono-tech text-xs text-[#989EB8]">
                {formatRelativeChecked(account.lastCheckedAt, nowMs)}
              </span>
            </div>

            {/* Hero Slot Name & Email */}
            <div className="mt-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <div className="flex items-center gap-2">
                <h2
                  onDoubleClick={openEditor}
                  title="Двойной клик для редактирования"
                  className="truncate font-display text-[22px] font-extrabold leading-tight tracking-tight text-white"
                >
                  {account.label}
                </h2>
                <button
                  onClick={openEditor}
                  title="Переименовать или изменить заметку"
                  className="flex h-6 w-6 items-center justify-center rounded-xs text-[#8E94AE] transition hover:bg-white/[0.08] hover:text-white cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                onClick={() => void handleCopyEmail()}
                title="Нажми, чтобы скопировать email"
                className="group inline-flex items-center gap-1.5 truncate font-mono-tech text-[13px] text-[#B8BDD4] transition hover:text-white cursor-pointer"
              >
                <span>{maskEmail(account.email, settings.privacyMode)}</span>
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-[#34D399]" />
                ) : (
                  <Copy className="h-3 w-3 opacity-40 transition group-hover:opacity-100" />
                )}
              </button>
            </div>

            {account.note && !editing && (
              <div className="mt-1.5 text-[13px] text-[#9FA5BF]">{account.note}</div>
            )}
          </div>

          {/* Hero Actions: 1 Dominant Primary CTA + Calm Secondary Actions */}
          <div className="flex flex-wrap items-center gap-2">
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
                className="flex h-10 items-center gap-1.5 rounded-xs border border-[#38BDF8]/45 bg-[#38BDF8]/10 px-3.5 text-xs font-semibold text-[#7DD3FC] transition hover:bg-[#38BDF8]/20 hover:text-white disabled:opacity-50 cursor-pointer"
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
              className="flex h-10 items-center gap-1.5 rounded-xs border border-white/12 bg-white/[0.05] px-3.5 text-xs font-semibold text-[#E2E6F5] transition hover:border-white/25 hover:bg-white/[0.1] hover:text-white disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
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
                  boxShadow: `0 0 24px ${comp.accent}48`,
                }}
                className="clip-chamfer-sm flex h-10 items-center gap-2 px-4 font-display text-xs font-extrabold tracking-wide transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                <Zap className="h-4 w-4 fill-current" />
                СВИТЧ НА ЛУЧШИЙ
              </button>
            )}
          </div>
        </div>

        {/* Inline Editor for Active Hero Slot */}
        <AnimatePresence>
          {editing && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="flex flex-wrap items-center gap-2 rounded-xs border border-white/15 bg-[#0C0D15] p-3">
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
                  className="h-8 flex-1 min-w-[160px] rounded-xs border border-white/12 bg-[#141624] px-2.5 font-display text-xs font-bold text-white outline-none focus:border-white/40"
                />
                <input
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitEdit();
                    if (e.key === 'Escape') setEditing(false);
                  }}
                  maxLength={64}
                  placeholder="Заметка..."
                  className="h-8 flex-[1.5] min-w-[200px] rounded-xs border border-white/12 bg-[#141624] px-2.5 text-xs text-[#E2E6F5] outline-none focus:border-white/40"
                />
                <button
                  onClick={() => setEditing(false)}
                  className="h-8 rounded-xs px-2.5 text-xs text-[#9AA0BA] hover:text-white cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  onClick={commitEdit}
                  style={{ backgroundColor: comp.accent, color: comp.ctaText }}
                  className="h-8 rounded-xs px-3 font-display text-xs font-bold cursor-pointer"
                >
                  Сохранить
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Confirm Reset Credit Strip */}
        <AnimatePresence>
          {confirmReset && resetCount > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xs border border-[#38BDF8]/45 bg-[#0D1622] px-3.5 py-2.5">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xs border border-[#38BDF8]/40 bg-[#0A1018]">
                    <img
                      src={minLeft != null && minLeft >= 40 ? comp.sprites.tease : comp.sprites.hyped}
                      alt={comp.name}
                      className="h-full w-full scale-[1.6] object-cover object-[50%_15%]"
                    />
                  </div>
                  <div className="text-[13px] text-[#E0F2FE]">
                    {minLeft != null && minLeft >= 40
                      ? `У слота «${account.label}» ещё ${minLeft}% заряда — точно тратим 1 сброс из ${resetCount}?`
                      : `Применить 1 сброс к «${account.label}» (останется ${Math.max(0, resetCount - 1)}) и обнулить лимит?`}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setConfirmReset(false)}
                    disabled={isResetting}
                    className="rounded-xs px-3 py-1.5 text-xs text-[#A8ACC4] hover:text-white cursor-pointer"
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
                    className="clip-chamfer-sm bg-[#38BDF8] px-3.5 py-1.5 font-display text-xs font-extrabold text-[#06131D] transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    {isResetting ? 'СБРАСЫВАЮ...' : 'ДА, СБРОСИТЬ'}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Big Hero Quota Readout */}
        <div className="grid grid-cols-1 gap-5 rounded-xs border border-white/[0.08] bg-[#0B0C14]/85 p-4 sm:grid-cols-2">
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
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            {account.quota?.credits?.hasCredits && (
              <span className="inline-flex items-center gap-1.5 font-mono-tech text-[#34D399]">
                <Terminal className="h-3.5 w-3.5" />
                Кредиты: {account.quota.credits.unlimited ? 'Безлимит' : account.quota.credits.balance ?? '0'}
              </span>
            )}
            {account.lastError && (
              <span className="truncate font-mono-tech text-[#FB7185]">⚠ {account.lastError}</span>
            )}
          </div>
        )}

        {/* CLI / CMD Worker Channel Strip (visible only when Split mode is ON) */}
        {settings.cliSplitEnabled && (() => {
          const cliBadge = cliAccount ? getPlanBadgeStyle(cliAccount.planType) : null;
          const cliP = cliAccount?.quota?.primary?.remainingPercent;
          const cliS = cliAccount?.quota?.secondary?.remainingPercent;
          const sameAsApp = Boolean(cliAccount && cliAccount.id === account.id);
          const bridgeReady = Boolean(cliBridge?.pipeActive && !cliBridge?.lastError);

          return (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xs border border-[#38BDF8]/35 bg-[#0A111B]/95 px-3.5 py-2.5">
              <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-xs border border-[#38BDF8]/50 bg-[#38BDF8]/15 px-2 py-0.5 font-mono-tech text-[11px] font-bold tracking-wider text-[#7DD3FC]">
                  <Terminal className="h-3 w-3" />
                  CLI // CMD
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      bridgeReady ? 'bg-[#34D399] shadow-[0_0_6px_#34D399]' : 'bg-[#F59E0B]'
                    }`}
                  />
                </span>

                {cliAccount ? (
                  <>
                    <span className="truncate font-display text-sm font-bold text-white">
                      {cliAccount.label}
                    </span>
                    {cliBadge && (
                      <span
                        className="rounded-xs px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold"
                        style={{
                          backgroundColor: cliBadge.bg,
                          color: cliBadge.text,
                          border: `1px solid ${cliBadge.border}`,
                        }}
                      >
                        {cliBadge.label}
                      </span>
                    )}
                    <span className="hidden font-mono-tech text-xs text-[#9AA4BF] sm:inline">
                      {maskEmail(cliAccount.email, settings.privacyMode)}
                    </span>
                    <span className="font-mono-tech text-xs font-bold">
                      <span className="text-[#8B96B2]">5ч:</span>{' '}
                      <span style={{ color: getQuotaColor(cliP) }}>
                        {cliP != null ? `${cliP}%` : '—'}
                      </span>
                      <span className="mx-1.5 text-[#3B425E]">·</span>
                      <span className="text-[#8B96B2]">7д:</span>{' '}
                      <span style={{ color: getQuotaColor(cliS) }}>
                        {cliS != null ? `${cliS}%` : '—'}
                      </span>
                    </span>
                    {sameAsApp && accounts.length > 1 && (
                      <span className="rounded-xs border border-[#F59E0B]/45 bg-[#F59E0B]/12 px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold text-[#FCD34D]">
                        совпадает с APP — выбери другой ниже
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-xs text-[#FCD34D]">
                    CLI-слот не назначен — нажми «В CLI» на любой карточке ниже
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  onClick={() => void openCliConfig()}
                  title="Открыть отдельный config.toml для CLI-исполнителей (можно задать другую модель/reasoning)"
                  className="flex h-7 items-center gap-1 rounded-xs border border-white/12 bg-white/[0.04] px-2.5 font-mono-tech text-[11px] text-[#B8C4DC] transition hover:border-[#38BDF8]/50 hover:text-white cursor-pointer"
                >
                  <FileCode2 className="h-3.5 w-3.5 text-[#7DD3FC]" />
                  <span>config.toml</span>
                </button>
                {accounts.length > 1 && (
                  <button
                    onClick={() => void smartSwitchCli()}
                    disabled={switchingId !== null}
                    title="Переключить только CMD / CLI на лучший свободный слот (не трогая Codex App)"
                    className="flex h-7 items-center gap-1.5 rounded-xs border border-[#38BDF8]/55 bg-[#38BDF8]/15 px-2.5 font-display text-[11px] font-bold text-[#7DD3FC] transition hover:bg-[#38BDF8] hover:text-[#06131D] disabled:opacity-50 cursor-pointer"
                  >
                    <Zap className="h-3 w-3 fill-current" />
                    <span>СВИТЧ CLI</span>
                  </button>
                )}
              </div>
            </div>
          );
        })()}
      </div>
    </section>
  );
};
