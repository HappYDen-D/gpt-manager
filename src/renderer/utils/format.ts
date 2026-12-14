import type { PlanType, QuotaSnapshot, QuotaWindow } from '../../shared/types';

export function maskEmail(email: string, privacyMode: boolean): string {
  if (!privacyMode) return email;
  const at = email.indexOf('@');
  if (at <= 1) return '***@***';
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const visible = local.length <= 3 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}••••@${domain}`;
}

export function getQuotaColor(remainingPercent: number | null | undefined): string {
  if (remainingPercent == null) return '#6C6C86';
  if (remainingPercent <= 15) return '#FF2A5F';
  if (remainingPercent <= 45) return '#FFB800';
  return '#C8FF2E';
}

export function formatResetCountdown(resetsAt: number | null | undefined, nowMs = Date.now()): string {
  if (!resetsAt) return '—';
  const diffSec = Math.floor(resetsAt - nowMs / 1000);
  if (diffSec <= 0) return 'скоро сброс';
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);

  if (days > 0) return `${days}д ${hours}ч`;
  if (hours > 0) return `${hours}ч ${mins}м`;
  if (mins > 0) return `${mins}м`;
  return '< 1м';
}

export function formatResetClock(resetsAt: number | null | undefined): string {
  if (!resetsAt) return '';
  const d = new Date(resetsAt * 1000);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const today = new Date();
  const isSameDay =
    d.getDate() === today.getDate() &&
    d.getMonth() === today.getMonth() &&
    d.getFullYear() === today.getFullYear();
  return isSameDay ? `${hh}:${mi}` : `${dd}.${mm} ${hh}:${mi}`;
}

export function formatWindowTitle(w: QuotaWindow | null | undefined, fallback: string): string {
  if (!w) return fallback;
  const mins = w.windowDurationMins;
  if (mins === 300) return '5Ч ОКНО';
  if (mins === 10080) return '7Д ЛИМИТ';
  if (mins % 1440 === 0) return `${mins / 1440}Д ЛИМИТ`;
  if (mins % 60 === 0) return `${mins / 60}Ч ОКНО`;
  return `${mins}М`;
}

export function formatRelativeChecked(ts: number | null | undefined, nowMs = Date.now()): string {
  if (!ts) return 'не проверялся';
  const sec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (sec < 15) return 'только что';
  if (sec < 60) return `${sec}с назад`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}м назад`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}ч назад`;
  return `${Math.floor(hrs / 24)}д назад`;
}

export function getPlanBadgeStyle(plan: PlanType): { label: string; bg: string; text: string; border: string } {
  switch (plan) {
    case 'pro':
      return {
        label: 'PRO',
        bg: 'rgba(255, 42, 95, 0.16)',
        text: '#FF5C85',
        border: 'rgba(255, 42, 95, 0.45)',
      };
    case 'plus':
      return {
        label: 'PLUS',
        bg: 'rgba(200, 255, 46, 0.12)',
        text: '#C8FF2E',
        border: 'rgba(200, 255, 46, 0.35)',
      };
    case 'team':
      return {
        label: 'TEAM',
        bg: 'rgba(0, 229, 255, 0.12)',
        text: '#38E8FF',
        border: 'rgba(0, 229, 255, 0.38)',
      };
    case 'enterprise':
      return {
        label: 'ENT',
        bg: 'rgba(255, 184, 0, 0.14)',
        text: '#FFB800',
        border: 'rgba(255, 184, 0, 0.4)',
      };
    case 'free':
      return {
        label: 'FREE',
        bg: 'rgba(138, 138, 163, 0.12)',
        text: '#A2A2BC',
        border: 'rgba(138, 138, 163, 0.3)',
      };
    default:
      return {
        label: 'CHATGPT',
        bg: 'rgba(138, 138, 163, 0.1)',
        text: '#8A8AA3',
        border: 'rgba(138, 138, 163, 0.25)',
      };
  }
}

export function getResetCreditsCount(quota: QuotaSnapshot | null | undefined): number {
  const rc = quota?.resetCredits;
  if (!rc) return 0;
  if (typeof rc.availableCount === 'number' && Number.isFinite(rc.availableCount)) {
    return Math.max(0, rc.availableCount);
  }
  return rc.credits?.filter((c) => c.status === 'available').length ?? 0;
}

export function getNearestResetCreditExpiry(quota: QuotaSnapshot | null | undefined): number | null {
  const list = quota?.resetCredits?.credits;
  if (!list || list.length === 0) return null;
  const exp = list
    .filter((c) => c.status === 'available' && typeof c.expiresAt === 'number' && c.expiresAt > 0)
    .map((c) => c.expiresAt as number)
    .sort((a, b) => a - b);
  return exp[0] ?? null;
}

export function isResetCreditExpiringSoon(
  quota: QuotaSnapshot | null | undefined,
  nowMs = Date.now()
): boolean {
  const exp = getNearestResetCreditExpiry(quota);
  if (!exp) return false;
  const leftSec = exp - nowMs / 1000;
  return leftSec > 0 && leftSec <= 48 * 3600;
}

export function formatResetCreditTooltip(
  quota: QuotaSnapshot | null | undefined,
  nowMs = Date.now()
): string {
  const count = getResetCreditsCount(quota);
  if (count <= 0) return '';
  const parts: string[] = [`Доступно сбросов лимита: ${count}`];
  const first = quota?.resetCredits?.credits?.find((c) => c.status === 'available');
  if (first?.title) parts.push(first.title);
  if (first?.description) parts.push(first.description);
  const nearestExp = getNearestResetCreditExpiry(quota);
  if (nearestExp) {
    parts.push(`Ближайший сгорает через ${formatResetCountdown(nearestExp, nowMs)} (${formatResetClock(nearestExp)})`);
  }
  return parts.join('\n');
}
