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
  if (remainingPercent == null) return '#8E93AD';
  if (remainingPercent <= 15) return '#F43F5E';
  if (remainingPercent <= 45) return '#F59E0B';
  return '#34D399';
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
        bg: 'rgba(192, 132, 252, 0.14)',
        text: '#D8B4FE',
        border: 'rgba(192, 132, 252, 0.35)',
      };
    case 'plus':
      return {
        label: 'PLUS',
        bg: 'rgba(255, 255, 255, 0.07)',
        text: '#E2E6F5',
        border: 'rgba(255, 255, 255, 0.16)',
      };
    case 'team':
      return {
        label: 'TEAM',
        bg: 'rgba(56, 189, 248, 0.12)',
        text: '#7DD3FC',
        border: 'rgba(56, 189, 248, 0.32)',
      };
    case 'enterprise':
      return {
        label: 'ENT',
        bg: 'rgba(245, 158, 11, 0.14)',
        text: '#FCD34D',
        border: 'rgba(245, 158, 11, 0.35)',
      };
    case 'free':
      return {
        label: 'FREE',
        bg: 'rgba(148, 154, 180, 0.12)',
        text: '#B4B8D0',
        border: 'rgba(148, 154, 180, 0.25)',
      };
    default:
      return {
        label: 'CHATGPT',
        bg: 'rgba(148, 154, 180, 0.1)',
        text: '#A5ABC5',
        border: 'rgba(148, 154, 180, 0.22)',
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

export interface SubscriptionBadgeInfo {
  state: 'normal' | 'soon' | 'grace';
  label: string;
  tooltip: string;
  daysLeft: number;
  untilMs: number;
}

export function getSubscriptionBadgeInfo(
  subscriptionUntil: string | null | undefined,
  planType: PlanType,
  resetCount = 0,
  nowMs = Date.now()
): SubscriptionBadgeInfo | null {
  if (!subscriptionUntil || planType === 'free') return null;
  const untilMs = Date.parse(subscriptionUntil);
  if (!Number.isFinite(untilMs)) return null;

  const d = new Date(untilMs);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const shortDate = `${dd}.${mm}`;
  const fullDate = `${dd}.${mm}.${yyyy}`;

  const diffMs = untilMs - nowMs;
  const daysLeft = Math.ceil(diffMs / 86400000);

  if (diffMs < 0) {
    const daysAgo = Math.max(1, Math.floor(-diffMs / 86400000));
    const resetHint =
      resetCount > 0
        ? ` На слоте ${resetCount} неиспользованных сброса — трать в первую очередь, пока не сгорели!`
        : ' Выжигай лимиты в первую очередь, пока OpenAI не снял тариф.';
    return {
      state: 'grace',
      label: `грейс с ${shortDate}`,
      tooltip: `Дата подписки прошла ${daysAgo}д назад (${fullDate}), но OpenAI ещё держит тариф.${resetHint}`,
      daysLeft,
      untilMs,
    };
  }

  if (daysLeft <= 5) {
    const dayTag = daysLeft <= 1 ? '≤1д' : `${daysLeft}д`;
    const resetHint =
      resetCount > 0
        ? ` На слоте ещё ${resetCount} сброс(а) — не копи, используй до окончания подписки!`
        : ' Скоро закончится оплаченный период.';
    return {
      state: 'soon',
      label: `до ${shortDate} · ${dayTag}`,
      tooltip: `Подписка до ${fullDate} (осталось ${daysLeft}д).${resetHint}`,
      daysLeft,
      untilMs,
    };
  }

  return {
    state: 'normal',
    label: `до ${shortDate}`,
    tooltip: `Подписка до ${fullDate} (осталось ${daysLeft}д)`,
    daysLeft,
    untilMs,
  };
}
