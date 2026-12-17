import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AccountProfile } from '../src/shared/types';
import { atomicWriteAuthFile, pickBestAccount } from '../src/main/switcher';

function makeAcc(
  id: string,
  primaryRem: number,
  secondaryRem: number,
  opts?: { status?: AccountProfile['status']; planType?: AccountProfile['planType']; allowed?: boolean }
): AccountProfile {
  return {
    id,
    email: `${id}@test.local`,
    name: id,
    label: id,
    note: '',
    accentColor: '#FF2A5F',
    planType: opts?.planType ?? 'plus',
    subscriptionUntil: null,
    addedAt: 1,
    lastSwitchedAt: null,
    lastCheckedAt: 1,
    status: opts?.status ?? 'ok',
    lastError: null,
    quota: {
      fetchedAt: 1,
      planType: opts?.planType ?? 'plus',
      ordinaryUsageAllowed: opts?.allowed ?? true,
      spendControlReached: false,
      rateLimitReachedType: null,
      primary: {
        usedPercent: 100 - primaryRem,
        remainingPercent: primaryRem,
        windowDurationMins: 300,
        resetsAt: null,
      },
      secondary: {
        usedPercent: 100 - secondaryRem,
        remainingPercent: secondaryRem,
        windowDurationMins: 10080,
        resetsAt: null,
      },
      extraLimits: [],
      credits: null,
    },
  };
}

describe('switcher', () => {
  it('picks the non-active account with best bottleneck remaining quota', () => {
    const a1 = makeAcc('a1', 5, 80); // currently active, almost burned
    const a2 = makeAcc('a2', 90, 20); // weekly bottleneck 20
    const a3 = makeAcc('a3', 85, 75); // balanced and strong
    const a4 = makeAcc('a4', 100, 100, { status: 'relogin' }); // needs relogin

    const best = pickBestAccount([a1, a2, a3, a4], 'a1');
    expect(best?.id).toBe('a3');
  });

  it('prefers accounts outside preferredExcludeIds when picking CLI slot', () => {
    const appAcc = makeAcc('app', 100, 100, { planType: 'pro' });
    const cliOld = makeAcc('cliOld', 10, 40);
    const cliFresh = makeAcc('cliFresh', 80, 70);

    // Should pick cliFresh and avoid appAcc even though appAcc has higher quota
    const best = pickBestAccount([appAcc, cliOld, cliFresh], 'cliOld', ['app']);
    expect(best?.id).toBe('cliFresh');

    // If only appAcc is alive, falls back gracefully to appAcc
    const exhausted = makeAcc('dead', 0, 0);
    expect(pickBestAccount([appAcc, exhausted], 'dead', ['app'])?.id).toBe('app');
  });

  it('returns null when every account is exhausted or needs relogin', () => {
    const a1 = makeAcc('a1', 0, 50);
    const a2 = makeAcc('a2', 50, 0);
    const a3 = makeAcc('a3', 90, 90, { status: 'relogin' });
    expect(pickBestAccount([a1, a2, a3], 'a1')).toBeNull();
  });

  it('atomically replaces auth.json cleanly', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gpt-mgr-switch-test-'));
    try {
      const target = path.join(dir, 'auth.json');
      fs.writeFileSync(target, '{"old":true}', 'utf8');
      atomicWriteAuthFile(target, '{"tokens":{"access_token":"fresh"}}');
      expect(JSON.parse(fs.readFileSync(target, 'utf8'))).toEqual({
        tokens: { access_token: 'fresh' },
      });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
