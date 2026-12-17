import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import type { LoginSessionEvent } from '../shared/types';
import type { AccountVault } from './vault';

interface ActiveLoginSession {
  sessionId: string;
  child: ChildProcess;
  tempDir: string;
  cancelled: boolean;
}

const sessions = new Map<string, ActiveLoginSession>();

function findIncognitoBrowser(): { exe: string; flag: string; name: string } | null {
  const candidates: Array<{ exe: string; flag: string; name: string }> = [
    {
      exe: path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft\\Edge\\Application\\msedge.exe'),
      flag: '--inprivate',
      name: 'Microsoft Edge (InPrivate)',
    },
    {
      exe: path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft\\Edge\\Application\\msedge.exe'),
      flag: '--inprivate',
      name: 'Microsoft Edge (InPrivate)',
    },
    {
      exe: path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google\\Chrome\\Application\\chrome.exe'),
      flag: '--incognito',
      name: 'Google Chrome (Incognito)',
    },
    {
      exe: path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Google\\Chrome\\Application\\chrome.exe'),
      flag: '--incognito',
      name: 'Google Chrome (Incognito)',
    },
    {
      exe: path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
      flag: '--incognito',
      name: 'Google Chrome (Incognito)',
    },
    {
      exe: path.join(process.env.LOCALAPPDATA || '', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe'),
      flag: '--incognito',
      name: 'Brave (Incognito)',
    },
    {
      exe: path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Mozilla Firefox\\firefox.exe'),
      flag: '-private-window',
      name: 'Firefox (Private)',
    },
  ];

  for (const c of candidates) {
    if (c.exe && fs.existsSync(c.exe)) return c;
  }
  return null;
}

export function openUrlInIncognito(url: string): { ok: boolean; browser?: string; error?: string } {
  if (!url || !/^https?:\/\//i.test(url)) {
    return { ok: false, error: 'Некорректная ссылка авторизации' };
  }
  const found = findIncognitoBrowser();
  if (!found) {
    return { ok: false, error: 'Не найден Edge, Chrome, Brave или Firefox для режима Инкогнито' };
  }
  try {
    const child = spawn(found.exe, [found.flag, url], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.unref();
    return { ok: true, browser: found.name };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function startIsolatedCodexLogin(
  mode: 'oauth' | 'device',
  vault: AccountVault,
  emit: (ev: LoginSessionEvent) => void,
  onAccountAdded: (accountId: string) => void
): string {
  // Cancel any stale active session first
  for (const id of sessions.keys()) {
    cancelLoginSession(id, emit);
  }

  const sessionId = crypto.randomUUID();
  const tempDir = path.join(os.tmpdir(), `gpt-mgr-login-${sessionId}`);
  fs.mkdirSync(tempDir, { recursive: true });

  const codexArgs = mode === 'device' ? ['login', '--device-auth'] : ['login'];
  const command = process.platform === 'win32' ? process.env.ComSpec || 'cmd.exe' : 'codex';
  const args = process.platform === 'win32' ? ['/d', '/s', '/c', 'codex', ...codexArgs] : codexArgs;

  emit({
    sessionId,
    state: 'starting',
    message: mode === 'device' ? 'Запрашиваю код устройства OpenAI...' : 'Запускаю изолированный OAuth-сервер Codex...',
  });

  const child = spawn(command, args, {
    env: { ...process.env, CODEX_HOME: tempDir, GPT_MGR_BYPASS_CLI: '1' },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const session: ActiveLoginSession = { sessionId, child, tempDir, cancelled: false };
  sessions.set(sessionId, session);

  let detectedUrl: string | undefined;
  let detectedCode: string | undefined;
  let rawLog = '';

  const inspectChunk = (chunk: Buffer) => {
    const text = chunk.toString('utf8');
    // Strip ANSI escape codes
    const clean = text.replace(/\u001b\[[0-9;]*[a-zA-Z]/g, '');
    rawLog += clean;

    const urlMatch = clean.match(/https:\/\/[^\s"'<>]+/);
    if (urlMatch && !detectedUrl) {
      detectedUrl = urlMatch[0].replace(/[.,;)]+$/, '');
      emit({
        sessionId,
        state: mode === 'device' ? 'device_code' : 'waiting_browser',
        authUrl: detectedUrl,
        verificationUrl: detectedUrl,
        deviceCode: detectedCode,
        message:
          mode === 'device'
            ? 'Открой ссылку в браузере (лучше в Инкогнито) и введи код'
            : 'Браузер открыт! Если там старый аккаунт — жми «Открыть в Инкогнито»',
      });
    }

    if (mode === 'device') {
      const codeMatch = clean.match(/\b([A-Z0-9]{4,5}-[A-Z0-9]{4,5})\b/);
      if (codeMatch && !detectedCode) {
        detectedCode = codeMatch[1];
        emit({
          sessionId,
          state: 'device_code',
          authUrl: detectedUrl,
          verificationUrl: detectedUrl,
          deviceCode: detectedCode,
          message: 'Введи этот одноразовый код на странице OpenAI',
        });
      }
    }
  };

  child.stdout?.on('data', inspectChunk);
  child.stderr?.on('data', inspectChunk);

  child.on('error', (err) => {
    cleanupSession(sessionId);
    emit({
      sessionId,
      state: 'error',
      message: `Ошибка запуска codex login: ${err.message}`,
    });
  });

  child.on('close', (code) => {
    const cur = sessions.get(sessionId);
    const wasCancelled = cur?.cancelled ?? false;
    const authFile = path.join(tempDir, 'auth.json');

    if (wasCancelled) {
      cleanupSession(sessionId);
      return;
    }

    if (code === 0 && fs.existsSync(authFile)) {
      try {
        const rawJson = fs.readFileSync(authFile, 'utf8');
        const profile = vault.upsertFromAuthJson(rawJson);
        cleanupSession(sessionId);
        emit({
          sessionId,
          state: 'success',
          account: profile,
          message: `Аккаунт ${profile.email} успешно добавлен!`,
        });
        onAccountAdded(profile.id);
        return;
      } catch (err) {
        cleanupSession(sessionId);
        emit({
          sessionId,
          state: 'error',
          message: err instanceof Error ? err.message : 'Не удалось сохранить токены аккаунта',
        });
        return;
      }
    }

    cleanupSession(sessionId);
    emit({
      sessionId,
      state: 'error',
      message: rawLog.trim().slice(-240) || `Авторизация не завершена (код ${code ?? '?'})`,
    });
  });

  return sessionId;
}

function cleanupSession(sessionId: string): void {
  const s = sessions.get(sessionId);
  if (!s) return;
  sessions.delete(sessionId);
  try {
    fs.rmSync(s.tempDir, { recursive: true, force: true });
  } catch {
    setTimeout(() => {
      try {
        fs.rmSync(s.tempDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }, 1500);
  }
}

export function cancelLoginSession(sessionId: string, emit?: (ev: LoginSessionEvent) => void): void {
  const s = sessions.get(sessionId);
  if (!s) return;
  s.cancelled = true;
  try {
    if (process.platform === 'win32' && s.child.pid) {
      spawn('taskkill', ['/pid', String(s.child.pid), '/f', '/t'], { windowsHide: true });
    } else {
      s.child.kill();
    }
  } catch {
    // ignore
  }
  cleanupSession(sessionId);
  emit?.({ sessionId, state: 'cancelled', message: 'Авторизация отменена' });
}
