import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { safeStorage } from 'electron';
import type { AccountProfile, ActivityLogEntry, AppSettings } from '../shared/types';
import { extractIdentityFromAuth, type RawCodexAuthFile } from './jwt';

const ACCENT_PALETTE = [
  '#FF2A5F',
  '#C8FF2E',
  '#00E5FF',
  '#FFB800',
  '#FF5E3A',
  '#A855F7',
  '#FF4D94',
  '#38BDF8',
];

export const DEFAULT_SETTINGS: AppSettings = {
  companion: 'seren',
  privacyMode: false,
  compactMode: false,
  autoRefreshMinutes: 15,
  minimizeToTray: true,
  restartDaemonOnSwitch: true,
  restartCodexDesktopOnSwitch: true,
  reducedMotion: false,
  codexHomeOverride: '',
  cliSplitEnabled: false,
  cliCodexHomeOverride: '',
  soundEnabled: true,
  soundVolume: 0.45,
  globalShortcut: 'CommandOrControl+Alt+S',
  launchOnStartup: false,
  notifyOnGlobalSwitch: true,
};

interface MetaStoreFile {
  version: number;
  accounts: AccountProfile[];
  activityLog?: ActivityLogEntry[];
  settings: AppSettings;
}

interface VaultStoreFile {
  version: number;
  encrypted: boolean;
  entries: Record<string, string>;
}

export class AccountVault {
  private readonly baseDir: string;
  private readonly metaPath: string;
  private readonly vaultPath: string;
  private accounts: AccountProfile[] = [];
  private activityLog: ActivityLogEntry[] = [];
  private settings: AppSettings = { ...DEFAULT_SETTINGS };
  private vaultEntries: Record<string, string> = {};

  constructor(baseDir: string) {
    this.baseDir = baseDir;
    this.metaPath = path.join(baseDir, 'accounts.meta.json');
    this.vaultPath = path.join(baseDir, 'vault.dat');
    fs.mkdirSync(baseDir, { recursive: true });
    this.load();
    this.backfillSubscriptionDates();
  }

  private backfillSubscriptionDates(): void {
    let changed = false;
    for (const acc of this.accounts) {
      if (acc.subscriptionUntil) continue;
      const raw = this.getRawAuthJson(acc.id);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as RawCodexAuthFile;
        const identity = extractIdentityFromAuth(parsed);
        if (identity.subscriptionUntil) {
          acc.subscriptionUntil = identity.subscriptionUntil;
          changed = true;
        }
      } catch {
        // ignore invalid stored json
      }
    }
    if (changed) {
      this.saveMeta();
    }
  }

  private load(): void {
    if (fs.existsSync(this.metaPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.metaPath, 'utf8')) as Partial<MetaStoreFile>;
        if (Array.isArray(parsed.accounts)) {
          this.accounts = parsed.accounts;
        }
        if (Array.isArray(parsed.activityLog)) {
          this.activityLog = parsed.activityLog.slice(0, 50);
        }
        if (parsed.settings && typeof parsed.settings === 'object') {
          this.settings = { ...DEFAULT_SETTINGS, ...parsed.settings };
        }
      } catch {
        this.accounts = [];
        this.activityLog = [];
        this.settings = { ...DEFAULT_SETTINGS };
      }
    }

    if (fs.existsSync(this.vaultPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.vaultPath, 'utf8')) as Partial<VaultStoreFile>;
        if (parsed.entries && typeof parsed.entries === 'object') {
          this.vaultEntries = { ...parsed.entries };
        }
      } catch {
        this.vaultEntries = {};
      }
    }
  }

  private saveMeta(): void {
    const payload: MetaStoreFile = {
      version: 2,
      accounts: this.accounts,
      activityLog: this.activityLog,
      settings: this.settings,
    };
    const tmp = `${this.metaPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmp, this.metaPath);
  }

  private saveVault(): void {
    const payload: VaultStoreFile = {
      version: 1,
      encrypted: safeStorage.isEncryptionAvailable(),
      entries: this.vaultEntries,
    };
    const tmp = `${this.vaultPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload), 'utf8');
    fs.renameSync(tmp, this.vaultPath);
  }

  private encryptAuth(rawJson: string): string {
    if (safeStorage.isEncryptionAvailable()) {
      return `dpapi:${safeStorage.encryptString(rawJson).toString('base64')}`;
    }
    return `plain:${Buffer.from(rawJson, 'utf8').toString('base64')}`;
  }

  private decryptAuth(encoded: string): string | null {
    try {
      if (encoded.startsWith('dpapi:')) {
        if (!safeStorage.isEncryptionAvailable()) return null;
        const buf = Buffer.from(encoded.slice(6), 'base64');
        return safeStorage.decryptString(buf);
      }
      if (encoded.startsWith('plain:')) {
        return Buffer.from(encoded.slice(6), 'base64').toString('utf8');
      }
      return Buffer.from(encoded, 'base64').toString('utf8');
    } catch {
      return null;
    }
  }

  getCodexHomeDir(): string {
    const custom = this.settings.codexHomeOverride?.trim();
    if (custom) return custom;
    return process.env.CODEX_HOME?.trim() || path.join(os.homedir(), '.codex');
  }

  getLiveAuthPath(): string {
    return path.join(this.getCodexHomeDir(), 'auth.json');
  }

  getCliCodexHomeDir(): string {
    const custom = this.settings.cliCodexHomeOverride?.trim();
    if (custom) return custom;
    return path.join(os.homedir(), '.codex-cli');
  }

  getCliAuthPath(): string {
    return path.join(this.getCliCodexHomeDir(), 'auth.json');
  }

  getSettings(): AppSettings {
    return { ...this.settings };
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.settings = { ...this.settings, ...patch };
    this.saveMeta();
    return this.getSettings();
  }

  listActivityLog(): ActivityLogEntry[] {
    return this.activityLog.map((e) => ({ ...e }));
  }

  appendLog(kind: ActivityLogEntry['kind'], detail: string, accountLabel?: string): void {
    const entry: ActivityLogEntry = {
      id: crypto.randomUUID().slice(0, 8),
      ts: Date.now(),
      kind,
      accountLabel,
      detail,
    };
    this.activityLog = [entry, ...this.activityLog].slice(0, 50);
    this.saveMeta();
  }

  clearActivityLog(): void {
    this.activityLog = [];
    this.saveMeta();
  }

  listAccounts(): AccountProfile[] {
    return this.accounts.map((a) => ({ ...a }));
  }

  getAccount(id: string): AccountProfile | null {
    const found = this.accounts.find((a) => a.id === id);
    return found ? { ...found } : null;
  }

  getRawAuthJson(id: string): string | null {
    const enc = this.vaultEntries[id];
    if (!enc) return null;
    return this.decryptAuth(enc);
  }

  upsertFromAuthJson(rawJson: string, customLabel?: string): AccountProfile {
    const parsed = JSON.parse(rawJson) as RawCodexAuthFile;
    if (!parsed || typeof parsed !== 'object' || !parsed.tokens?.access_token) {
      throw new Error('Файл auth.json не содержит валидных OAuth-токенов ChatGPT');
    }

    const identity = extractIdentityFromAuth(parsed);
    const existingIdx = this.accounts.findIndex((a) => a.id === identity.id);

    this.vaultEntries[identity.id] = this.encryptAuth(rawJson);
    this.saveVault();

    if (existingIdx >= 0) {
      const existing = this.accounts[existingIdx];
      const updated: AccountProfile = {
        ...existing,
        email: identity.email,
        name: identity.name,
        planType: identity.planType !== 'unknown' ? identity.planType : existing.planType,
        subscriptionUntil: identity.subscriptionUntil ?? existing.subscriptionUntil,
        label: customLabel !== undefined ? customLabel : existing.label,
        status: existing.status === 'relogin' ? 'ok' : existing.status,
        lastError: existing.status === 'relogin' ? null : existing.lastError,
      };
      this.accounts[existingIdx] = updated;
      this.saveMeta();
      return { ...updated };
    }

    const color = ACCENT_PALETTE[this.accounts.length % ACCENT_PALETTE.length];
    const slotNum = this.accounts.length + 1;
    const created: AccountProfile = {
      id: identity.id,
      email: identity.email,
      name: identity.name,
      label: customLabel || `Слот #${slotNum}`,
      note: '',
      accentColor: color,
      pinned: false,
      planType: identity.planType,
      subscriptionUntil: identity.subscriptionUntil,
      addedAt: Date.now(),
      lastSwitchedAt: null,
      lastCheckedAt: null,
      status: 'unknown',
      lastError: null,
      quota: null,
    };

    this.accounts.push(created);
    this.saveMeta();
    return { ...created };
  }

  updateAccount(id: string, patch: Partial<AccountProfile>): AccountProfile | null {
    const idx = this.accounts.findIndex((a) => a.id === id);
    if (idx < 0) return null;
    this.accounts[idx] = { ...this.accounts[idx], ...patch, id };
    this.saveMeta();
    return { ...this.accounts[idx] };
  }

  updateRawAuthJsonIfValid(id: string, rawJson: string): void {
    try {
      const parsed = JSON.parse(rawJson) as RawCodexAuthFile;
      if (parsed?.tokens?.access_token) {
        this.vaultEntries[id] = this.encryptAuth(rawJson);
        this.saveVault();
        const idx = this.accounts.findIndex((a) => a.id === id);
        if (idx >= 0) {
          const identity = extractIdentityFromAuth(parsed);
          if (identity.subscriptionUntil && identity.subscriptionUntil !== this.accounts[idx].subscriptionUntil) {
            this.accounts[idx].subscriptionUntil = identity.subscriptionUntil;
            this.saveMeta();
          }
        }
      }
    } catch {
      // Ignore invalid JSON
    }
  }

  deleteAccount(id: string): boolean {
    const before = this.accounts.length;
    this.accounts = this.accounts.filter((a) => a.id !== id);
    delete this.vaultEntries[id];
    this.saveMeta();
    this.saveVault();
    return this.accounts.length < before;
  }

  detectLiveActiveAccountId(): string | null {
    return this.detectAuthFileAccountId(this.getLiveAuthPath());
  }

  detectCliActiveAccountId(): string | null {
    return this.detectAuthFileAccountId(this.getCliAuthPath());
  }

  private detectAuthFileAccountId(authPath: string): string | null {
    if (!fs.existsSync(authPath)) return null;
    try {
      const raw = JSON.parse(fs.readFileSync(authPath, 'utf8')) as RawCodexAuthFile;
      if (!raw?.tokens?.access_token) return null;
      return extractIdentityFromAuth(raw).id;
    } catch {
      return null;
    }
  }

  syncLiveCodexAccount(autoImportIfMissing = true): AccountProfile | null {
    return this.syncAuthFileAccount(this.getLiveAuthPath(), autoImportIfMissing, 'Основной (Codex)');
  }

  syncCliCodexAccount(autoImportIfMissing = false): AccountProfile | null {
    return this.syncAuthFileAccount(this.getCliAuthPath(), autoImportIfMissing, 'CLI (CMD)');
  }

  private syncAuthFileAccount(
    authPath: string,
    autoImportIfMissing: boolean,
    defaultLabel: string
  ): AccountProfile | null {
    if (!fs.existsSync(authPath)) return null;
    try {
      const rawStr = fs.readFileSync(authPath, 'utf8');
      const parsed = JSON.parse(rawStr) as RawCodexAuthFile;
      if (!parsed?.tokens?.access_token) return null;
      const identity = extractIdentityFromAuth(parsed);
      const exists = this.accounts.some((a) => a.id === identity.id);
      if (!exists && !autoImportIfMissing) return null;
      return this.upsertFromAuthJson(rawStr, exists ? undefined : defaultLabel);
    } catch {
      return null;
    }
  }
}
