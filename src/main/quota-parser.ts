import type {
  CreditsInfo,
  ExtraLimit,
  QuotaSnapshot,
  QuotaWindow,
  ResetCreditItem,
  ResetCreditsInfo,
} from '../shared/types';
import { normalizePlanType } from './jwt';

function clampPercent(n: unknown): number {
  const num = typeof n === 'number' && Number.isFinite(n) ? n : 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function parseWindow(raw: unknown): QuotaWindow | null {
  if (!raw || typeof raw !== 'object') return null;
  const w = raw as Record<string, unknown>;
  if (typeof w.usedPercent !== 'number') return null;
  const usedPercent = clampPercent(w.usedPercent);
  const windowDurationMins =
    typeof w.windowDurationMins === 'number' && Number.isFinite(w.windowDurationMins)
      ? w.windowDurationMins
      : 300;
  const resetsAt = typeof w.resetsAt === 'number' && Number.isFinite(w.resetsAt) ? w.resetsAt : null;

  return {
    usedPercent,
    remainingPercent: 100 - usedPercent,
    windowDurationMins,
    resetsAt,
  };
}

function parseCredits(raw: unknown): CreditsInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  return {
    hasCredits: Boolean(c.hasCredits),
    unlimited: Boolean(c.unlimited),
    balance: c.balance != null ? String(c.balance) : null,
  };
}

function normalizeResetCreditStatus(raw: unknown): ResetCreditItem['status'] {
  if (raw === 'available' || raw === 'redeeming' || raw === 'redeemed') return raw;
  return 'unknown';
}

function parseResetCredits(raw: unknown): ResetCreditsInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const countRaw =
    typeof r.availableCount === 'number'
      ? r.availableCount
      : typeof r.availableCount === 'string'
      ? Number(r.availableCount)
      : NaN;
  const availableCount = Number.isFinite(countRaw) ? Math.max(0, Math.floor(countRaw)) : 0;

  let credits: ResetCreditItem[] | null = null;
  if (Array.isArray(r.credits)) {
    credits = r.credits
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        id: typeof item.id === 'string' ? item.id : '',
        resetType: typeof item.resetType === 'string' ? item.resetType : 'codexRateLimits',
        status: normalizeResetCreditStatus(item.status),
        grantedAt: typeof item.grantedAt === 'number' && Number.isFinite(item.grantedAt) ? item.grantedAt : null,
        expiresAt: typeof item.expiresAt === 'number' && Number.isFinite(item.expiresAt) ? item.expiresAt : null,
        title: typeof item.title === 'string' ? item.title : null,
        description: typeof item.description === 'string' ? item.description : null,
      }))
      .filter((item) => item.id.length > 0);
  }

  return {
    availableCount,
    credits,
  };
}

export function parseRateLimitsRpcResult(result: unknown, fetchedAt = Date.now()): QuotaSnapshot {
  const root = (result && typeof result === 'object' ? result : {}) as Record<string, unknown>;
  const rl = (root.rateLimits && typeof root.rateLimits === 'object'
    ? root.rateLimits
    : {}) as Record<string, unknown>;

  const primary = parseWindow(rl.primary);
  const secondary = parseWindow(rl.secondary);
  const credits = parseCredits(rl.credits);
  const resetCredits = parseResetCredits(root.rateLimitResetCredits);
  const planType = normalizePlanType(rl.planType);

  const extraLimits: ExtraLimit[] = [];
  const byId = root.rateLimitsByLimitId;
  if (byId && typeof byId === 'object') {
    const primaryLimitId = typeof rl.limitId === 'string' ? rl.limitId : 'codex';
    for (const [key, val] of Object.entries(byId as Record<string, unknown>)) {
      if (key === primaryLimitId || !val || typeof val !== 'object') continue;
      const item = val as Record<string, unknown>;
      extraLimits.push({
        limitId: typeof item.limitId === 'string' ? item.limitId : key,
        limitName: typeof item.limitName === 'string' ? item.limitName : key,
        primary: parseWindow(item.primary),
        secondary: parseWindow(item.secondary),
      });
    }
  }

  return {
    fetchedAt,
    planType,
    ordinaryUsageAllowed: root.ordinaryUsageAllowed !== false,
    spendControlReached: Boolean(rl.spendControlReached),
    rateLimitReachedType: typeof rl.rateLimitReachedType === 'string' ? rl.rateLimitReachedType : null,
    primary,
    secondary,
    extraLimits,
    credits,
    resetCredits,
  };
}

export function isQuotaExhausted(quota: QuotaSnapshot | null): boolean {
  if (!quota) return false;
  if (!quota.ordinaryUsageAllowed) return true;
  if (quota.primary && quota.primary.remainingPercent <= 0) return true;
  if (quota.secondary && quota.secondary.remainingPercent <= 0) return true;
  return false;
}
