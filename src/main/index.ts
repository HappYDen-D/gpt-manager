import { app, BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AccountProfile,
  AppSettings,
  AppStateSnapshot,
  LoginSessionEvent,
  RefreshProgressEvent,
  SwitchResult,
} from '../shared/types';
import { AccountVault } from './vault';
import {
  getCodexVersion,
  isCodexDaemonRunning,
  probeAccountQuota,
  restartCodexDaemon,
} from './codex-rpc';
import {
  cancelLoginSession,
  openUrlInIncognito,
  startIsolatedCodexLogin,
} from './codex-login';
import { atomicWriteAuthFile, pickBestAccount } from './switcher';
import { isQuotaExhausted } from './quota-parser';
import { revealWindow, TrayController } from './tray';

let mainWindow: BrowserWindow | null = null;
let vault: AccountVault;
let tray: TrayController;
let isQuitting = false;
let codexVersionCache: string | null = null;
let daemonRunningCache = false;
let autoRefreshTimer: NodeJS.Timeout | null = null;

const isDev = !app.isPackaged;

function buildStateSnapshot(): AppStateSnapshot {
  const accounts = vault.listAccounts();
  const activeAccountId = vault.detectLiveActiveAccountId();
  const settings = vault.getSettings();
  tray?.update(accounts, activeAccountId, settings.privacyMode);
  return {
    accounts,
    activeAccountId,
    codexCliVersion: codexVersionCache,
    daemonRunning: daemonRunningCache,
    settings,
  };
}

function broadcastState(): void {
  const snapshot = buildStateSnapshot();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('app:stateChanged', snapshot);
  }
}

function sendLoginEvent(ev: LoginSessionEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('login:event', ev);
  }
}

function sendRefreshProgress(ev: RefreshProgressEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('refresh:progress', ev);
  }
}

async function refreshSingleAccount(
  accountId: string
): Promise<{ ok: boolean; account?: AccountProfile; error?: string }> {
  const rawAuth = vault.getRawAuthJson(accountId);
  if (!rawAuth) {
    const err = 'Токены аккаунта не найдены в хранилище — перелогинься';
    const updated = vault.updateAccount(accountId, {
      status: 'relogin',
      lastError: err,
      lastCheckedAt: Date.now(),
    });
    sendRefreshProgress({ accountId, phase: 'error', account: updated ?? undefined, error: err });
    broadcastState();
    return { ok: false, account: updated ?? undefined, error: err };
  }

  sendRefreshProgress({ accountId, phase: 'started' });

  try {
    const { quota, updatedAuthJson } = await probeAccountQuota(rawAuth);
    if (updatedAuthJson) {
      vault.updateRawAuthJsonIfValid(accountId, updatedAuthJson);
      // If this account is currently active in live ~/.codex, keep live auth fresh too
      if (vault.detectLiveActiveAccountId() === accountId) {
        try {
          atomicWriteAuthFile(vault.getLiveAuthPath(), updatedAuthJson);
        } catch {
          // Non-fatal
        }
      }
    }

    const status = isQuotaExhausted(quota) ? 'limited' : 'ok';
    const existing = vault.getAccount(accountId);
    const updated = vault.updateAccount(accountId, {
      quota,
      planType: quota.planType !== 'unknown' ? quota.planType : existing?.planType ?? 'unknown',
      status,
      lastError: null,
      lastCheckedAt: Date.now(),
    });

    sendRefreshProgress({ accountId, phase: 'done', account: updated ?? undefined });
    broadcastState();
    return { ok: true, account: updated ?? undefined };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const lower = msg.toLowerCase();
    const needsRelogin =
      lower.includes('401') ||
      lower.includes('unauthorized') ||
      lower.includes('invalid_grant') ||
      lower.includes('refresh') ||
      lower.includes('sign in') ||
      lower.includes('re-auth');

    const updated = vault.updateAccount(accountId, {
      status: needsRelogin ? 'relogin' : 'error',
      lastError: msg,
      lastCheckedAt: Date.now(),
    });

    sendRefreshProgress({ accountId, phase: 'error', account: updated ?? undefined, error: msg });
    broadcastState();
    return { ok: false, account: updated ?? undefined, error: msg };
  }
}

async function refreshAllAccounts(): Promise<{ ok: boolean; updated: number; failed: number }> {
  const accounts = vault.listAccounts();
  let updated = 0;
  let failed = 0;
  const concurrency = 3;
  let cursor = 0;

  const worker = async () => {
    while (cursor < accounts.length) {
      const idx = cursor++;
      const acc = accounts[idx];
      const res = await refreshSingleAccount(acc.id);
      if (res.ok) updated++;
      else failed++;
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, accounts.length) }, () => worker()));
  return { ok: true, updated, failed };
}

async function performSwitchAccount(targetId: string): Promise<SwitchResult> {
  const account = vault.getAccount(targetId);
  if (!account) {
    return { ok: false, activeAccountId: vault.detectLiveActiveAccountId(), error: 'Аккаунт не найден' };
  }
  const rawAuth = vault.getRawAuthJson(targetId);
  if (!rawAuth) {
    return {
      ok: false,
      activeAccountId: vault.detectLiveActiveAccountId(),
      error: 'Токены аккаунта отсутствуют — авторизуйся заново',
    };
  }

  try {
    // 1. Перед заменой подхватываем свежие токены текущего активного аккаунта обратно в vault
    vault.syncLiveCodexAccount(true);

    // 2. Атомарно записываем целевой auth.json
    atomicWriteAuthFile(vault.getLiveAuthPath(), rawAuth);

    const updated = vault.updateAccount(targetId, { lastSwitchedAt: Date.now() });

    // 3. Проверяем/перезапускаем daemon если включено и он запущен
    let daemonRestarted = false;
    daemonRunningCache = await isCodexDaemonRunning();
    if (daemonRunningCache && vault.getSettings().restartDaemonOnSwitch) {
      daemonRestarted = await restartCodexDaemon();
    }

    broadcastState();
    return {
      ok: true,
      activeAccountId: targetId,
      account: updated ?? account,
      daemonRestarted,
    };
  } catch (err) {
    return {
      ok: false,
      activeAccountId: vault.detectLiveActiveAccountId(),
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function performSmartSwitch(): Promise<SwitchResult> {
  const accounts = vault.listAccounts();
  const activeId = vault.detectLiveActiveAccountId();
  const best = pickBestAccount(accounts, activeId);
  if (!best) {
    return {
      ok: false,
      activeAccountId: activeId,
      error: 'Нет свободных аккаунтов с доступным лимитом',
    };
  }
  return performSwitchAccount(best.id);
}

function scheduleAutoRefresh(): void {
  if (autoRefreshTimer) {
    clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }
  const mins = vault.getSettings().autoRefreshMinutes;
  if (mins && mins >= 5) {
    autoRefreshTimer = setInterval(() => {
      if (vault.listAccounts().length > 0) {
        void refreshAllAccounts();
      }
    }, mins * 60 * 1000);
  }
}

function createWindow(): void {
  const iconCandidate = path.join(__dirname, '../../build/icon.png');
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 1020,
    minHeight: 680,
    frame: false,
    backgroundColor: '#09090D',
    icon: fs.existsSync(iconCandidate) ? iconCandidate : undefined,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (isDev) {
    void mainWindow.loadURL('http://localhost:5173');
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  mainWindow.on('close', (e) => {
    if (!isQuitting && vault.getSettings().minimizeToTray) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });
}

function registerIpc(): void {
  ipcMain.handle('app:getState', async () => {
    codexVersionCache = codexVersionCache ?? (await getCodexVersion());
    daemonRunningCache = await isCodexDaemonRunning();
    return buildStateSnapshot();
  });

  ipcMain.handle('accounts:importCurrentCodex', async () => {
    const imported = vault.syncLiveCodexAccount(true);
    if (!imported) {
      return { ok: false, error: 'В текущей папке .codex не найден авторизованный auth.json' };
    }
    broadcastState();
    void refreshSingleAccount(imported.id);
    return { ok: true, account: imported };
  });

  ipcMain.handle('accounts:importAuthFile', async () => {
    const picked = await dialog.showOpenDialog({
      title: 'Выбери файл auth.json от Codex',
      filters: [{ name: 'Codex Auth JSON', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (picked.canceled || picked.filePaths.length === 0) {
      return { ok: false, error: 'Выбор отменён' };
    }
    try {
      const raw = fs.readFileSync(picked.filePaths[0], 'utf8');
      const account = vault.upsertFromAuthJson(raw);
      broadcastState();
      void refreshSingleAccount(account.id);
      return { ok: true, account };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('accounts:startLogin', (_e, mode: 'oauth' | 'device') => {
    const sessionId = startIsolatedCodexLogin(mode, vault, sendLoginEvent, (accountId) => {
      broadcastState();
      void refreshSingleAccount(accountId);
    });
    return { sessionId };
  });

  ipcMain.handle('accounts:cancelLogin', (_e, sessionId: string) => {
    cancelLoginSession(sessionId, sendLoginEvent);
  });

  ipcMain.handle('shell:openInIncognito', (_e, url: string) => openUrlInIncognito(url));

  ipcMain.handle('shell:openExternal', async (_e, url: string) => {
    if (/^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
    }
  });

  ipcMain.handle('shell:copyText', (_e, text: string) => {
    clipboard.writeText(String(text ?? ''));
  });

  ipcMain.handle('accounts:refreshOne', (_e, accountId: string) => refreshSingleAccount(accountId));
  ipcMain.handle('accounts:refreshAll', () => refreshAllAccounts());
  ipcMain.handle('accounts:switch', (_e, accountId: string) => performSwitchAccount(accountId));
  ipcMain.handle('accounts:smartSwitch', () => performSmartSwitch());

  ipcMain.handle(
    'accounts:updateMeta',
    (_e, accountId: string, patch: { label?: string; note?: string; accentColor?: string }) => {
      const updated = vault.updateAccount(accountId, patch);
      broadcastState();
      return updated;
    }
  );

  ipcMain.handle('accounts:delete', (_e, accountId: string) => {
    const ok = vault.deleteAccount(accountId);
    broadcastState();
    return { ok };
  });

  ipcMain.handle('settings:update', (_e, patch: Partial<AppSettings>) => {
    const updated = vault.updateSettings(patch);
    scheduleAutoRefresh();
    broadcastState();
    return updated;
  });

  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.handle('window:close', () => mainWindow?.close());
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    revealWindow(mainWindow);
  });

  app.whenReady().then(async () => {
    const dataDir = path.join(app.getPath('appData'), 'GPT-Manager');
    vault = new AccountVault(dataDir);

    // Авто-импорт текущего залогиненного Codex аккаунта при старте (если есть)
    const synced = vault.syncLiveCodexAccount(true);

    codexVersionCache = await getCodexVersion();
    daemonRunningCache = await isCodexDaemonRunning();

    tray = new TrayController({
      onShowWindow: () => revealWindow(mainWindow),
      onSwitchAccount: (id) => {
        void performSwitchAccount(id);
      },
      onSmartSwitch: () => {
        void performSmartSwitch();
      },
      onRefreshAll: () => {
        void refreshAllAccounts();
      },
      onQuit: () => {
        isQuitting = true;
        app.quit();
      },
    });
    tray.init();

    registerIpc();
    createWindow();
    scheduleAutoRefresh();

    // Если при первом запуске подхватился аккаунт без свежих лимитов — мягко обновим его
    if (synced && !synced.quota) {
      setTimeout(() => {
        void refreshSingleAccount(synced.id);
      }, 800);
    }
  });

  app.on('before-quit', () => {
    isQuitting = true;
    tray?.destroy();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !vault?.getSettings().minimizeToTray) {
      app.quit();
    }
  });
}
