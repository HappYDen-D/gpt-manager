import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  Notification,
  shell,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AccountProfile,
  AppSettings,
  AppStateSnapshot,
  ConsumeResetCreditResult,
  LoginSessionEvent,
  RefreshProgressEvent,
  SwitchResult,
  UpdateDownloadProgress,
  UpdateInfo,
} from '../shared/types';
import { AccountVault } from './vault';
import {
  consumeAccountResetCredit,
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
import { bootstrapCliCodexHome, CliBridgeController } from './cli-bridge';
import { isCodexDesktopRunning, restartCodexDesktop } from './codex-desktop';
import {
  cancelActiveUpdateDownload,
  checkForGithubUpdate,
  downloadAndApplyUpdate,
} from './updater';
import { isQuotaExhausted } from './quota-parser';
import { revealWindow, TrayController } from './tray';

let mainWindow: BrowserWindow | null = null;
let vault: AccountVault;
let cliBridge: CliBridgeController;
let tray: TrayController;
let isQuitting = false;
let codexVersionCache: string | null = null;
let daemonRunningCache = false;
let codexDesktopRunningCache = false;
let shortcutRegisteredCache = false;
let availableUpdateCache: UpdateInfo | null = null;
let autoRefreshTimer: NodeJS.Timeout | null = null;

const isDev = !app.isPackaged;

function resolveIconPath(): string | undefined {
  const candidates = [
    path.join(__dirname, '../../build/icon.png'),
    path.join(process.resourcesPath || '', 'icon.png'),
  ];
  return candidates.find((p) => p && fs.existsSync(p));
}

function buildStateSnapshot(): AppStateSnapshot {
  const accounts = vault.listAccounts();
  const activeAccountId = vault.detectLiveActiveAccountId();
  const settings = vault.getSettings();
  const cliActiveAccountId = settings.cliSplitEnabled ? vault.detectCliActiveAccountId() : activeAccountId;
  const cliBridgeStatus = cliBridge
    ? cliBridge.getStatus()
    : {
        enabled: false,
        pipeActive: false,
        shimInstalled: false,
        inUserPath: false,
        cliCodexHome: vault.getCliCodexHomeDir(),
        shimBinDir: '',
        realCodexFound: Boolean(codexVersionCache),
        lastError: null,
      };
  tray?.update(
    accounts,
    activeAccountId,
    settings.privacyMode,
    settings.cliSplitEnabled,
    cliActiveAccountId
  );
  return {
    accounts,
    activeAccountId,
    cliActiveAccountId,
    cliBridge: cliBridgeStatus,
    codexCliVersion: codexVersionCache,
    daemonRunning: daemonRunningCache,
    codexDesktopRunning: codexDesktopRunningCache,
    shortcutRegistered: shortcutRegisteredCache,
    availableUpdate: availableUpdateCache,
    activityLog: vault.listActivityLog(),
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

function sendUpdateProgress(ev: UpdateDownloadProgress): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update:progress', ev);
  }
}

function applySystemSettings(): void {
  const settings = vault.getSettings();

  // Global shortcut for instant Smart Switch
  globalShortcut.unregisterAll();
  shortcutRegisteredCache = false;
  const accel = settings.globalShortcut?.trim();
  if (accel) {
    try {
      shortcutRegisteredCache = globalShortcut.register(accel, () => {
        void performSmartSwitch(true);
      });
    } catch {
      shortcutRegisteredCache = false;
    }
  }

  // Launch on Windows startup (only when packaged to avoid registering dev electron.exe)
  if (app.isPackaged) {
    try {
      app.setLoginItemSettings({
        openAtLogin: settings.launchOnStartup,
      });
    } catch {
      // ignore OS policy errors
    }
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
      if (vault.detectLiveActiveAccountId() === accountId) {
        try {
          atomicWriteAuthFile(vault.getLiveAuthPath(), updatedAuthJson);
        } catch {
          // Non-fatal
        }
      }
      if (vault.getSettings().cliSplitEnabled && vault.detectCliActiveAccountId() === accountId) {
        try {
          atomicWriteAuthFile(vault.getCliAuthPath(), updatedAuthJson);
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
  vault.appendLog('refresh', `Обновлено слотов: ${updated}${failed > 0 ? `, ошибок: ${failed}` : ''}`);
  broadcastState();
  return { ok: true, updated, failed };
}

async function performSwitchAccount(
  targetId: string,
  viaSmart = false,
  fromGlobalHotkey = false
): Promise<SwitchResult> {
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
    vault.syncLiveCodexAccount(true);
    atomicWriteAuthFile(vault.getLiveAuthPath(), rawAuth);

    const updated = vault.updateAccount(targetId, { lastSwitchedAt: Date.now() });

    let daemonRestarted = false;
    const appCodexHome = vault.getCodexHomeDir();
    daemonRunningCache = await isCodexDaemonRunning(appCodexHome);
    if (daemonRunningCache && vault.getSettings().restartDaemonOnSwitch) {
      daemonRestarted = await restartCodexDaemon(appCodexHome);
    }

    let desktopRestarted = false;
    if (vault.getSettings().restartCodexDesktopOnSwitch) {
      const desktopRes = await restartCodexDesktop(false);
      desktopRestarted = desktopRes.restarted;
      codexDesktopRunningCache = desktopRes.restarted || (await isCodexDesktopRunning());
    } else {
      codexDesktopRunningCache = await isCodexDesktopRunning();
    }

    const pRem = updated?.quota?.primary?.remainingPercent;
    const sRem = updated?.quota?.secondary?.remainingPercent;
    const quotaText =
      pRem != null ? `5ч: ${pRem}%${sRem != null ? ` · 7д: ${sRem}%` : ''}` : 'квота не проверена';
    const restartSuffix = desktopRestarted ? ' · Codex Desktop перезапущен' : '';

    vault.appendLog(
      viaSmart ? 'smart_switch' : 'switch',
      `${fromGlobalHotkey ? '[Хоткей] ' : ''}Codex переключён (${quotaText})${restartSuffix}`,
      updated?.label ?? account.label
    );

    if (fromGlobalHotkey && vault.getSettings().notifyOnGlobalSwitch && Notification.isSupported()) {
      const compName = vault.getSettings().companion === 'mira' ? 'Мира' : 'Серен';
      new Notification({
        title: `${compName} переключила Codex → ${updated?.label ?? account.label}`,
        body: `Слот активен (${quotaText})${restartSuffix}`,
        icon: resolveIconPath(),
      }).show();
    }

    broadcastState();
    return {
      ok: true,
      activeAccountId: targetId,
      cliActiveAccountId: vault.getSettings().cliSplitEnabled
        ? vault.detectCliActiveAccountId()
        : targetId,
      target: 'app',
      account: updated ?? account,
      daemonRestarted,
      desktopRestarted,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    vault.appendLog('error', `Ошибка свитча: ${msg}`, account.label);
    broadcastState();
    return {
      ok: false,
      activeAccountId: vault.detectLiveActiveAccountId(),
      cliActiveAccountId: vault.getSettings().cliSplitEnabled
        ? vault.detectCliActiveAccountId()
        : vault.detectLiveActiveAccountId(),
      target: 'app',
      error: msg,
    };
  }
}

async function performSmartSwitch(fromGlobalHotkey = false): Promise<SwitchResult> {
  const accounts = vault.listAccounts();
  const activeId = vault.detectLiveActiveAccountId();
  const best = pickBestAccount(accounts, activeId);
  if (!best) {
    if (fromGlobalHotkey && vault.getSettings().notifyOnGlobalSwitch && Notification.isSupported()) {
      const compName = vault.getSettings().companion === 'mira' ? 'Мира' : 'Серен';
      new Notification({
        title: `${compName}: свободных слотов нет`,
        body: 'Все аккаунты либо выжжены, либо требуют перелогина.',
        icon: resolveIconPath(),
      }).show();
    }
    return {
      ok: false,
      activeAccountId: activeId,
      target: 'app',
      error: 'Нет свободных аккаунтов с доступным лимитом',
    };
  }
  return performSwitchAccount(best.id, true, fromGlobalHotkey);
}

async function ensureCliSlotInitialized(): Promise<void> {
  if (!vault.getSettings().cliSplitEnabled) return;
  const currentCliId = vault.detectCliActiveAccountId();
  if (currentCliId && vault.getAccount(currentCliId)) return;

  const accounts = vault.listAccounts();
  if (accounts.length === 0) return;

  const appActiveId = vault.detectLiveActiveAccountId();
  const picked =
    pickBestAccount(accounts, null, appActiveId ? [appActiveId] : []) ??
    accounts.find((a) => a.id !== appActiveId) ??
    accounts[0];

  if (!picked) return;
  const rawAuth = vault.getRawAuthJson(picked.id);
  if (!rawAuth) return;

  bootstrapCliCodexHome(vault.getCodexHomeDir(), vault.getCliCodexHomeDir());
  atomicWriteAuthFile(vault.getCliAuthPath(), rawAuth);
}

async function syncCliBridgeState(): Promise<void> {
  if (!cliBridge) return;
  const settings = vault.getSettings();
  await cliBridge.syncState({
    enabled: settings.cliSplitEnabled,
    appCodexHome: vault.getCodexHomeDir(),
    cliCodexHome: vault.getCliCodexHomeDir(),
  });
  if (settings.cliSplitEnabled) {
    await ensureCliSlotInitialized();
  }
}

async function performSwitchCliAccount(
  targetId: string,
  viaSmart = false
): Promise<SwitchResult> {
  const account = vault.getAccount(targetId);
  const appActiveId = vault.detectLiveActiveAccountId();
  if (!account) {
    return {
      ok: false,
      activeAccountId: appActiveId,
      cliActiveAccountId: vault.detectCliActiveAccountId(),
      target: 'cli',
      error: 'Аккаунт не найден',
    };
  }
  const rawAuth = vault.getRawAuthJson(targetId);
  if (!rawAuth) {
    return {
      ok: false,
      activeAccountId: appActiveId,
      cliActiveAccountId: vault.detectCliActiveAccountId(),
      target: 'cli',
      error: 'Токены аккаунта отсутствуют — авторизуйся заново',
    };
  }

  try {
    if (!vault.getSettings().cliSplitEnabled) {
      vault.updateSettings({ cliSplitEnabled: true });
      await syncCliBridgeState();
    } else {
      bootstrapCliCodexHome(vault.getCodexHomeDir(), vault.getCliCodexHomeDir());
    }

    vault.syncCliCodexAccount(false);
    atomicWriteAuthFile(vault.getCliAuthPath(), rawAuth);

    const updated = vault.updateAccount(targetId, { lastSwitchedAt: Date.now() });

    let daemonRestarted = false;
    const cliHome = vault.getCliCodexHomeDir();
    if (vault.getSettings().restartDaemonOnSwitch && (await isCodexDaemonRunning(cliHome))) {
      daemonRestarted = await restartCodexDaemon(cliHome);
    }

    const pRem = updated?.quota?.primary?.remainingPercent;
    const sRem = updated?.quota?.secondary?.remainingPercent;
    const quotaText =
      pRem != null ? `5ч: ${pRem}%${sRem != null ? ` · 7д: ${sRem}%` : ''}` : 'квота не проверена';

    vault.appendLog(
      viaSmart ? 'smart_switch' : 'switch',
      `[CLI / CMD] Слот исполнителей переключён (${quotaText})`,
      updated?.label ?? account.label
    );

    broadcastState();
    return {
      ok: true,
      activeAccountId: appActiveId,
      cliActiveAccountId: targetId,
      target: 'cli',
      account: updated ?? account,
      daemonRestarted,
      desktopRestarted: false,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    vault.appendLog('error', `[CLI] Ошибка свитча: ${msg}`, account.label);
    broadcastState();
    return {
      ok: false,
      activeAccountId: appActiveId,
      cliActiveAccountId: vault.detectCliActiveAccountId(),
      target: 'cli',
      error: msg,
    };
  }
}

async function performSmartSwitchCli(): Promise<SwitchResult> {
  const accounts = vault.listAccounts();
  const appActiveId = vault.detectLiveActiveAccountId();
  const cliActiveId = vault.detectCliActiveAccountId();
  const best = pickBestAccount(accounts, cliActiveId, appActiveId ? [appActiveId] : []);
  if (!best) {
    return {
      ok: false,
      activeAccountId: appActiveId,
      cliActiveAccountId: cliActiveId,
      target: 'cli',
      error: 'Нет свободных аккаунтов с доступным лимитом для CLI',
    };
  }
  return performSwitchCliAccount(best.id, true);
}

async function performConsumeResetCredit(
  accountId: string,
  creditId?: string | null
): Promise<ConsumeResetCreditResult> {
  const account = vault.getAccount(accountId);
  if (!account) {
    return { ok: false, error: 'Аккаунт не найден' };
  }

  const liveActiveId = vault.detectLiveActiveAccountId();
  const cliActiveId = vault.getSettings().cliSplitEnabled ? vault.detectCliActiveAccountId() : null;
  if (liveActiveId === accountId) {
    vault.syncLiveCodexAccount(true);
  }
  if (cliActiveId === accountId) {
    vault.syncCliCodexAccount(false);
  }

  const rawAuth = vault.getRawAuthJson(accountId);
  if (!rawAuth) {
    return { ok: false, error: 'Токены аккаунта отсутствуют — авторизуйся заново' };
  }

  try {
    const { outcome, updatedAuthJson } = await consumeAccountResetCredit(rawAuth, creditId);
    if (updatedAuthJson) {
      vault.updateRawAuthJsonIfValid(accountId, updatedAuthJson);
      if (liveActiveId === accountId) {
        try {
          atomicWriteAuthFile(vault.getLiveAuthPath(), updatedAuthJson);
        } catch {
          // ignore live write error
        }
      }
      if (cliActiveId === accountId) {
        try {
          atomicWriteAuthFile(vault.getCliAuthPath(), updatedAuthJson);
        } catch {
          // ignore cli write error
        }
      }
    }

    if (outcome !== 'reset') {
      const outcomeMsg: Record<typeof outcome, string> = {
        nothingToReset: 'Лимиты этого слота сейчас не требуют сброса',
        noCredit: 'На этом аккаунте нет доступных сбросов лимита',
        alreadyRedeemed: 'Этот купон сброса уже был использован',
      };
      // Refresh quota anyway so UI count stays in sync
      const refreshed = await refreshSingleAccount(accountId);
      return {
        ok: false,
        outcome,
        account: refreshed.account ?? vault.getAccount(accountId) ?? account,
        error: outcomeMsg[outcome],
      };
    }

    const refreshed = await refreshSingleAccount(accountId);
    let desktopRestarted = false;
    if (liveActiveId === accountId && vault.getSettings().restartCodexDesktopOnSwitch) {
      const desktopRes = await restartCodexDesktop(false);
      desktopRestarted = desktopRes.restarted;
      codexDesktopRunningCache = desktopRes.restarted || (await isCodexDesktopRunning());
    }

    const latest = refreshed.account ?? vault.getAccount(accountId) ?? account;
    const leftCount = latest.quota?.resetCredits?.availableCount;
    const leftText = leftCount != null ? ` · осталось сбросов: ${leftCount}` : '';
    const restartText = desktopRestarted ? ' · Codex Desktop перезапущен' : '';

    vault.appendLog(
      'reset_credit',
      `Использован сброс лимита${leftText}${restartText}`,
      latest.label
    );
    broadcastState();

    return {
      ok: true,
      outcome: 'reset',
      account: latest,
      desktopRestarted,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    vault.appendLog('error', `Ошибка сброса лимита: ${msg}`, account.label);
    broadcastState();
    return { ok: false, error: msg };
  }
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
  mainWindow = new BrowserWindow({
    width: 1340,
    height: 850,
    minWidth: 1040,
    minHeight: 690,
    frame: false,
    backgroundColor: '#09090D',
    icon: resolveIconPath(),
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

  mainWindow.on('focus', () => {
    void isCodexDesktopRunning().then((running) => {
      if (running !== codexDesktopRunningCache) {
        codexDesktopRunningCache = running;
        broadcastState();
      }
    });
  });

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
    const [daemon, desktop] = await Promise.all([
      isCodexDaemonRunning(vault.getCodexHomeDir()),
      isCodexDesktopRunning(),
    ]);
    daemonRunningCache = daemon;
    codexDesktopRunningCache = desktop;
    return buildStateSnapshot();
  });

  ipcMain.handle('codex:restartDesktop', async () => {
    const res = await restartCodexDesktop(true);
    codexDesktopRunningCache = res.restarted || (await isCodexDesktopRunning());
    if (res.restarted) {
      vault.appendLog('switch', 'Codex Desktop перезапущен вручную');
    }
    broadcastState();
    return { ok: res.restarted, restarted: res.restarted, error: res.error };
  });

  ipcMain.handle('accounts:importCurrentCodex', async () => {
    const imported = vault.syncLiveCodexAccount(true);
    if (!imported) {
      return { ok: false, error: 'В текущей папке .codex не найден авторизованный auth.json' };
    }
    vault.appendLog('added', 'Импортирован из текущего ~/.codex', imported.label);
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
      vault.appendLog('added', 'Импортирован из файла auth.json', account.label);
      broadcastState();
      void refreshSingleAccount(account.id);
      return { ok: true, account };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('accounts:startLogin', (_e, mode: 'oauth' | 'device') => {
    const sessionId = startIsolatedCodexLogin(mode, vault, sendLoginEvent, (accountId) => {
      const acc = vault.getAccount(accountId);
      if (acc) {
        vault.appendLog('added', `Авторизован через ${mode === 'device' ? 'Device Code' : 'OAuth'}`, acc.label);
      }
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
  ipcMain.handle('accounts:switch', (_e, accountId: string) => performSwitchAccount(accountId, false, false));
  ipcMain.handle('accounts:smartSwitch', () => performSmartSwitch(false));
  ipcMain.handle('accounts:switchCli', (_e, accountId: string) => performSwitchCliAccount(accountId, false));
  ipcMain.handle('accounts:smartSwitchCli', () => performSmartSwitchCli());
  ipcMain.handle('cliBridge:setEnabled', async (_e, enabled: boolean) => {
    vault.updateSettings({ cliSplitEnabled: Boolean(enabled) });
    await syncCliBridgeState();
    const status = cliBridge.getStatus();
    vault.appendLog(
      'switch',
      enabled
        ? 'Режим Split (APP / CLI) включён — CMD использует отдельный слот пока менеджер запущен'
        : 'Режим Split (APP / CLI) выключен — shim и запись PATH удалены'
    );
    broadcastState();
    return { ok: !status.lastError, cliBridge: status, error: status.lastError ?? undefined };
  });
  ipcMain.handle('cliBridge:openConfig', async () => {
    try {
      const cliHome = vault.getCliCodexHomeDir();
      bootstrapCliCodexHome(vault.getCodexHomeDir(), cliHome);
      const cfgPath = path.join(cliHome, 'config.toml');
      if (!fs.existsSync(cfgPath)) {
        fs.writeFileSync(
          cfgPath,
          '# Независимый конфиг для CLI / CMD исполнителей (CODEX_HOME = .codex-cli)\n',
          'utf8'
        );
      }
      const errMsg = await shell.openPath(cfgPath);
      if (errMsg) return { ok: false, path: cfgPath, error: errMsg };
      return { ok: true, path: cfgPath };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
  ipcMain.handle('accounts:consumeResetCredit', (_e, accountId: string, creditId?: string | null) =>
    performConsumeResetCredit(accountId, creditId)
  );

  ipcMain.handle('update:startDownload', async () => {
    if (!availableUpdateCache) {
      return { ok: false, error: 'Нет доступного обновления' };
    }
    return downloadAndApplyUpdate(
      availableUpdateCache,
      (ev) => sendUpdateProgress(ev),
      () => {
        isQuitting = true;
        app.quit();
      }
    );
  });

  ipcMain.handle('update:cancelDownload', () => {
    cancelActiveUpdateDownload();
  });

  ipcMain.handle(
    'accounts:updateMeta',
    (
      _e,
      accountId: string,
      patch: { label?: string; note?: string; accentColor?: string; pinned?: boolean }
    ) => {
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

  ipcMain.handle('activity:clear', () => {
    vault.clearActivityLog();
    broadcastState();
  });

  ipcMain.handle('settings:update', async (_e, patch: Partial<AppSettings>) => {
    const prev = vault.getSettings();
    const updated = vault.updateSettings(patch);
    scheduleAutoRefresh();
    applySystemSettings();
    if (
      prev.cliSplitEnabled !== updated.cliSplitEnabled ||
      prev.cliCodexHomeOverride !== updated.cliCodexHomeOverride ||
      prev.codexHomeOverride !== updated.codexHomeOverride
    ) {
      await syncCliBridgeState();
    }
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
    cliBridge = new CliBridgeController(dataDir);

    const synced = vault.syncLiveCodexAccount(true);
    if (vault.getSettings().cliSplitEnabled) {
      vault.syncCliCodexAccount(false);
    }

    codexVersionCache = await getCodexVersion();
    daemonRunningCache = await isCodexDaemonRunning(vault.getCodexHomeDir());
    codexDesktopRunningCache = await isCodexDesktopRunning();

    await syncCliBridgeState();

    tray = new TrayController({
      onShowWindow: () => revealWindow(mainWindow),
      onSwitchAccount: (id) => {
        void performSwitchAccount(id, false, false);
      },
      onSmartSwitch: () => {
        void performSmartSwitch(false);
      },
      onSwitchCliAccount: (id) => {
        void performSwitchCliAccount(id, false);
      },
      onSmartSwitchCli: () => {
        void performSmartSwitchCli();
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
    applySystemSettings();
    createWindow();
    scheduleAutoRefresh();

    if (synced && !synced.quota) {
      setTimeout(() => {
        void refreshSingleAccount(synced.id);
      }, 800);
    }

    // Одноразовая тихая проверка обновлений на GitHub при старте (без спама и таймеров)
    setTimeout(() => {
      void checkForGithubUpdate(app.getVersion()).then((info) => {
        if (info) {
          availableUpdateCache = info;
          broadcastState();
        }
      });
    }, 3200);
  });

  app.on('before-quit', () => {
    isQuitting = true;
    globalShortcut.unregisterAll();
    void cliBridge?.shutdown();
    tray?.destroy();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !vault?.getSettings().minimizeToTray) {
      app.quit();
    }
  });
}
