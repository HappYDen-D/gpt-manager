import { describe, expect, it } from 'vitest';
import { isQuotaExhausted, parseRateLimitsRpcResult } from '../src/main/quota-parser';

describe('quota-parser', () => {
  it('parses real Codex app-server rateLimits payload accurately', () => {
    const raw = {
      ordinaryUsageAllowed: true,
      rateLimits: {
        limitId: 'codex',
        primary: { usedPercent: 33, windowDurationMins: 300, resetsAt: 1797189590 },
        secondary: { usedPercent: 45, windowDurationMins: 10080, resetsAt: 1797700342 },
        credits: { hasCredits: true, unlimited: false, balance: '12.5' },
        planType: 'plus',
        spendControlReached: false,
        rateLimitReachedType: null,
      },
      rateLimitsByLimitId: {
        codex: {
          limitId: 'codex',
          primary: { usedPercent: 33, windowDurationMins: 300, resetsAt: 1797189590 },
        },
        spark: {
          limitId: 'spark',
          limitName: 'Spark Fast',
          primary: { usedPercent: 10, windowDurationMins: 300, resetsAt: 1797189590 },
        },
      },
    };

    const parsed = parseRateLimitsRpcResult(raw, 1000);
    expect(parsed.fetchedAt).toBe(1000);
    expect(parsed.planType).toBe('plus');
    expect(parsed.ordinaryUsageAllowed).toBe(true);
    expect(parsed.primary?.remainingPercent).toBe(67);
    expect(parsed.secondary?.remainingPercent).toBe(55);
    expect(parsed.credits?.balance).toBe('12.5');
    expect(parsed.extraLimits).toHaveLength(1);
    expect(parsed.extraLimits[0].limitName).toBe('Spark Fast');
    expect(parsed.extraLimits[0].primary?.remainingPercent).toBe(90);
    expect(isQuotaExhausted(parsed)).toBe(false);
  });

  it('detects exhausted quota when primary hits 100% used or ordinaryUsageAllowed is false', () => {
    const burned = parseRateLimitsRpcResult({
      ordinaryUsageAllowed: true,
      rateLimits: {
        primary: { usedPercent: 100, windowDurationMins: 300, resetsAt: 1797189590 },
        secondary: { usedPercent: 20, windowDurationMins: 10080, resetsAt: 1797700342 },
      },
    });
    expect(isQuotaExhausted(burned)).toBe(true);

    const blocked = parseRateLimitsRpcResult({
      ordinaryUsageAllowed: false,
      rateLimits: {
        primary: { usedPercent: 10, windowDurationMins: 300, resetsAt: 1797189590 },
      },
    });
    expect(isQuotaExhausted(blocked)).toBe(true);
  });
});
