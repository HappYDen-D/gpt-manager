import crypto from 'node:crypto';
import type { PlanType } from '../shared/types';

export interface ParsedAuthIdentity {
  id: string;
  email: string;
  name: string;
  planType: PlanType;
  subscriptionUntil: string | null;
  accessTokenExp: number | null;
}

export interface RawCodexAuthFile {
  auth_mode?: string;
  OPENAI_API_KEY?: string | null;
  tokens?: {
    id_token?: string;
    access_token?: string;
    refresh_token?: string;
    account_id?: string;
    login_owner_id?: string;
    oauth_provenance?: {
      issuer?: string;
      client_id?: string;
    };
  };
  last_refresh?: string;
  [key: string]: unknown;
}

export function decodeJwtPayload(jwt: string | undefined | null): Record<string, unknown> | null {
  if (!jwt || typeof jwt !== 'string') return null;
  const parts = jwt.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padLen);
    const jsonStr = Buffer.from(padded, 'base64').toString('utf8');
    const parsed = JSON.parse(jsonStr);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function normalizePlanType(raw: unknown): PlanType {
  if (typeof raw !== 'string') return 'unknown';
  const v = raw.trim().toLowerCase();
  if (v === 'free') return 'free';
  if (v === 'plus') return 'plus';
  if (v === 'pro') return 'pro';
  if (v === 'team') return 'team';
  if (v === 'enterprise' || v === 'edu') return 'enterprise';
  return 'unknown';
}

export function extractIdentityFromAuth(raw: RawCodexAuthFile): ParsedAuthIdentity {
  const tokens = raw?.tokens ?? {};
  const idPayload = decodeJwtPayload(tokens.id_token);
  const accessPayload = decodeJwtPayload(tokens.access_token);

  const idAuth = (idPayload?.['https://api.openai.com/auth'] ?? {}) as Record<string, unknown>;
  const accessAuth = (accessPayload?.['https://api.openai.com/auth'] ?? {}) as Record<string, unknown>;
  const accessProfile = (accessPayload?.['https://api.openai.com/profile'] ?? {}) as Record<string, unknown>;

  const email =
    (typeof idPayload?.email === 'string' && idPayload.email) ||
    (typeof accessProfile?.email === 'string' && accessProfile.email) ||
    'unknown@chatgpt.local';

  const name =
    (typeof idPayload?.name === 'string' && idPayload.name) ||
    (typeof accessProfile?.name === 'string' && accessProfile.name) ||
    email.split('@')[0] ||
    'ChatGPT Account';

  const accountId =
    (typeof tokens.account_id === 'string' && tokens.account_id) ||
    (typeof idAuth.chatgpt_account_id === 'string' && idAuth.chatgpt_account_id) ||
    (typeof accessAuth.chatgpt_account_id === 'string' && accessAuth.chatgpt_account_id) ||
    (typeof idPayload?.sub === 'string' && idPayload.sub) ||
    crypto.createHash('sha256').update(email.toLowerCase()).digest('hex').slice(0, 16);

  const planType = normalizePlanType(idAuth.chatgpt_plan_type ?? accessAuth.chatgpt_plan_type);

  const subscriptionUntil =
    (typeof idAuth.chatgpt_subscription_active_until === 'string' && idAuth.chatgpt_subscription_active_until) ||
    (typeof accessAuth.chatgpt_subscription_active_until === 'string' &&
      accessAuth.chatgpt_subscription_active_until) ||
    null;

  const accessTokenExp = typeof accessPayload?.exp === 'number' ? accessPayload.exp : null;

  return {
    id: accountId,
    email,
    name,
    planType,
    subscriptionUntil,
    accessTokenExp,
  };
}
