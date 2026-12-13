import { describe, expect, it } from 'vitest';
import { decodeJwtPayload, extractIdentityFromAuth, normalizePlanType } from '../src/main/jwt';

function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.signature`;
}

describe('jwt helpers', () => {
  it('decodes valid JWT payload and rejects malformed tokens', () => {
    const token = makeJwt({ email: 'eris@example.com', sub: 'user-123' });
    expect(decodeJwtPayload(token)).toEqual({ email: 'eris@example.com', sub: 'user-123' });
    expect(decodeJwtPayload('not-a-jwt')).toBeNull();
    expect(decodeJwtPayload(undefined)).toBeNull();
  });

  it('normalizes known plan types', () => {
    expect(normalizePlanType('PLUS')).toBe('plus');
    expect(normalizePlanType('Pro')).toBe('pro');
    expect(normalizePlanType('team')).toBe('team');
    expect(normalizePlanType('edu')).toBe('enterprise');
    expect(normalizePlanType('mystery')).toBe('unknown');
  });

  it('extracts full identity from Codex auth.json structure', () => {
    const idToken = makeJwt({
      email: 'pilot@openai.test',
      name: 'Pilot',
      'https://api.openai.com/auth': {
        chatgpt_account_id: 'acc-999',
        chatgpt_plan_type: 'pro',
        chatgpt_subscription_active_until: '2027-01-01T00:00:00Z',
      },
    });
    const accessToken = makeJwt({ exp: 1890000000 });

    const id = extractIdentityFromAuth({
      auth_mode: 'chatgpt',
      tokens: {
        id_token: idToken,
        access_token: accessToken,
        account_id: 'acc-999',
      },
    });

    expect(id.id).toBe('acc-999');
    expect(id.email).toBe('pilot@openai.test');
    expect(id.name).toBe('Pilot');
    expect(id.planType).toBe('pro');
    expect(id.subscriptionUntil).toBe('2027-01-01T00:00:00Z');
    expect(id.accessTokenExp).toBe(1890000000);
  });
});
