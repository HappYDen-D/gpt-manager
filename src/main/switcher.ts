import fs from 'node:fs';
import path from 'node:path';
import type { AccountProfile } from '../shared/types';
import { isQuotaExhausted } from './quota-parser';

/**
 * Выбирает оптимальный аккаунт для «Умного свитча».
 * Приоритет:
 * 1. Не требует перелогина, не исчерпан (`ordinaryUsageAllowed && primary > 0 && secondary > 0`).
 * 2. Если есть живой аккаунт отличный от текущего — предпочитаем его (если текущий уже ниже 20% или явно запрошен свитч).
 * 3. Сортировка по минимальному запасу из (5ч, 7д), затем по 5-часовому запасу, затем по тарифу (pro > team > plus > free).
 */
export function pickBestAccount(
  accounts: AccountProfile[],
  currentActiveId: string | null,
  preferredExcludeIds: string[] = []
): AccountProfile | null {
  const planWeight: Record<string, number> = {
    enterprise: 5,
    pro: 4,
    team: 3,
    plus: 2,
    free: 1,
    unknown: 0,
  };

  const scoreAccount = (a: AccountProfile): number => {
    if (a.status === 'relogin') return -1000;
    if (isQuotaExhausted(a.quota)) return -500;

    if (!a.quota) {
      // Не проверен — даём средний базовый приоритет, чтобы проверенные свежие были выше
      return 100 + (planWeight[a.planType] ?? 0) * 5;
    }

    const p = a.quota.primary?.remainingPercent ?? 100;
    const s = a.quota.secondary?.remainingPercent ?? 100;
    const bottleneck = Math.min(p, s);
    return bottleneck * 10 + p * 2 + s + (planWeight[a.planType] ?? 0) * 8;
  };

  const candidates = accounts
    .filter((a) => a.status !== 'relogin' && !isQuotaExhausted(a.quota))
    .sort((a, b) => scoreAccount(b) - scoreAccount(a));

  if (candidates.length === 0) return null;

  const excludeSet = new Set(preferredExcludeIds.filter(Boolean));
  if (excludeSet.size > 0) {
    const nonExcludedNonActive = candidates.filter(
      (c) => c.id !== currentActiveId && !excludeSet.has(c.id)
    );
    if (nonExcludedNonActive.length > 0) {
      return nonExcludedNonActive[0];
    }
    const nonExcluded = candidates.filter((c) => !excludeSet.has(c.id));
    if (nonExcluded.length > 0) {
      return nonExcluded[0];
    }
  }

  // Если лучший кандидат — это другой аккаунт, берём его;
  // если лучший — текущий, но есть другой живой кандидат (при ручном «Свитч на лучший»), выбираем другого живого, если у него запас >= 25%
  const nonActive = candidates.filter((c) => c.id !== currentActiveId);
  if (nonActive.length > 0) {
    const topOther = nonActive[0];
    const current = accounts.find((a) => a.id === currentActiveId);
    if (!current || isQuotaExhausted(current.quota) || (current.quota?.primary?.remainingPercent ?? 100) < 30) {
      return topOther;
    }
    if (scoreAccount(topOther) >= scoreAccount(current)) {
      return topOther;
    }
    // Если пользователь явно нажал Smart Switch — всё равно переключим на лучший альтернативный, если он живой
    return topOther;
  }

  return candidates[0];
}

/**
 * Атомарная запись auth.json в целевую папку CODEX_HOME.
 */
export function atomicWriteAuthFile(targetAuthPath: string, rawJson: string): void {
  const dir = path.dirname(targetAuthPath);
  fs.mkdirSync(dir, { recursive: true });

  // Validate JSON before touching live file
  const parsed = JSON.parse(rawJson);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Некорректное содержимое auth.json');
  }

  const tmpPath = path.join(dir, `.auth.json.gptmgr.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmpPath, rawJson, 'utf8');

  try {
    fs.renameSync(tmpPath, targetAuthPath);
  } catch {
    // Fallback for Windows AV / lock edge-case
    fs.copyFileSync(tmpPath, targetAuthPath);
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
  }
}
