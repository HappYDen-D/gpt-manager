export type PlanType = 'free' | 'plus' | 'pro' | 'team' | 'enterprise' | 'unknown';

export type AccountStatus = 'ok' | 'limited' | 'relogin' | 'error' | 'unknown';

export type CompanionId = 'seren' | 'mira';

export type CompanionMood =
  | 'idle'
  | 'hyped'
  | 'ready_switch'
  | 'scanning'
  | 'tease'
  | 'burned'
  | 'stealth'
  | 'welcome'
  | 'warning';

export interface QuotaWindow {
  /** 0..100 — сколько процентов ИСПОЛЬЗОВАНО */
  usedPercent: number;
  /** 0..100 — сколько процентов ОСТАЛОСЬ */
  remainingPercent: number;
  /** Длительность окна в минутах (300 = 5h, 10080 = 7d) */
  windowDurationMins: number;
  /** Unix timestamp в секундах */
  resetsAt: number | null;
}

export interface ExtraLimit {
  limitId: string;
  limitName: string | null;
  primary: QuotaWindow | null;
  secondary: QuotaWindow | null;
}

export interface CreditsInfo {
  hasCredits: boolean;
  unlimited: boolean;
  balance: string | null;
}

export interface ResetCreditItem {
  id: string;
  resetType: string;
  status: 'available' | 'redeeming' | 'redeemed' | 'unknown';
  grantedAt: number | null;
  expiresAt: number | null;
  title: string | null;
  description: string | null;
}

export interface ResetCreditsInfo {
  availableCount: number;
  credits: ResetCreditItem[] | null;
}

export interface QuotaSnapshot {
  fetchedAt: number;
  planType: PlanType;
  ordinaryUsageAllowed: boolean;
  spendControlReached: boolean;
  rateLimitReachedType: string | null;
  primary: QuotaWindow | null;
  secondary: QuotaWindow | null;
  extraLimits: ExtraLimit[];
  credits: CreditsInfo | null;
  resetCredits?: ResetCreditsInfo | null;
}

export interface AccountProfile {
  /** Уникальный ID профиля (chatgpt_account_id или sub/hash) */
  id: string;
  email: string;
  name: string;
  label: string;
  note: string;
  accentColor: string;
  pinned?: boolean;
  planType: PlanType;
  subscriptionUntil: string | null;
  addedAt: number;
  lastSwitchedAt: number | null;
  lastCheckedAt: number | null;
  status: AccountStatus;
  lastError: string | null;
  quota: QuotaSnapshot | null;
}

export interface ActivityLogEntry {
  id: string;
  ts: number;
  kind: 'switch' | 'smart_switch' | 'added' | 'refresh' | 'reset_credit' | 'error';
  accountLabel?: string;
  detail: string;
}

export interface AppSettings {
  companion: CompanionId;
  privacyMode: boolean;
  compactMode: boolean;
  autoRefreshMinutes: number; // 0 = выкл
  minimizeToTray: boolean;
  restartDaemonOnSwitch: boolean;
  restartCodexDesktopOnSwitch: boolean;
  reducedMotion: boolean;
  codexHomeOverride: string;
  cliSplitEnabled: boolean;
  cliCodexHomeOverride: string;
  soundEnabled: boolean;
  soundVolume: number; // 0..1
  globalShortcut: string;
  launchOnStartup: boolean;
  notifyOnGlobalSwitch: boolean;
}

export interface CliBridgeStatus {
  enabled: boolean;
  pipeActive: boolean;
  shimInstalled: boolean;
  inUserPath: boolean;
  cliCodexHome: string;
  shimBinDir: string;
  realCodexFound: boolean;
  lastError: string | null;
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  releaseNotes: string | null;
  releaseUrl: string;
  portableUrl: string | null;
  portableSize: number | null;
  setupUrl: string | null;
  setupSize: number | null;
  isPortable: boolean;
  publishedAt: string | null;
}

export interface UpdateDownloadProgress {
  state: 'idle' | 'downloading' | 'verifying' | 'applying' | 'error' | 'cancelled';
  percent: number;
  receivedBytes: number;
  totalBytes: number;
  message?: string;
}

export interface AppStateSnapshot {
  accounts: AccountProfile[];
  activeAccountId: string | null;
  cliActiveAccountId: string | null;
  cliBridge: CliBridgeStatus;
  codexCliVersion: string | null;
  daemonRunning: boolean;
  codexDesktopRunning: boolean;
  shortcutRegistered: boolean;
  availableUpdate: UpdateInfo | null;
  activityLog: ActivityLogEntry[];
  settings: AppSettings;
}

export interface LoginSessionEvent {
  sessionId: string;
  state: 'starting' | 'waiting_browser' | 'device_code' | 'success' | 'error' | 'cancelled';
  authUrl?: string;
  deviceCode?: string;
  verificationUrl?: string;
  message?: string;
  account?: AccountProfile;
}

export interface RefreshProgressEvent {
  accountId: string;
  phase: 'started' | 'done' | 'error';
  account?: AccountProfile;
  error?: string;
}

export interface SwitchResult {
  ok: boolean;
  activeAccountId: string | null;
  cliActiveAccountId?: string | null;
  target?: 'app' | 'cli';
  account?: AccountProfile;
  daemonRestarted?: boolean;
  desktopRestarted?: boolean;
  error?: string;
}

export type ResetCreditOutcome = 'reset' | 'nothingToReset' | 'noCredit' | 'alreadyRedeemed';

export interface ConsumeResetCreditResult {
  ok: boolean;
  outcome?: ResetCreditOutcome;
  account?: AccountProfile;
  desktopRestarted?: boolean;
  error?: string;
}

export interface GptManagerApi {
  getState: () => Promise<AppStateSnapshot>;
  restartCodexDesktop: () => Promise<{ ok: boolean; restarted: boolean; error?: string }>;
  consumeResetCredit: (accountId: string, creditId?: string | null) => Promise<ConsumeResetCreditResult>;
  startUpdateDownload: () => Promise<{ ok: boolean; error?: string }>;
  cancelUpdateDownload: () => Promise<void>;
  importCurrentCodex: () => Promise<{ ok: boolean; account?: AccountProfile; error?: string }>;
  importAuthFile: () => Promise<{ ok: boolean; account?: AccountProfile; error?: string }>;
  startLogin: (mode: 'oauth' | 'device') => Promise<{ sessionId: string }>;
  cancelLogin: (sessionId: string) => Promise<void>;
  openInIncognito: (url: string) => Promise<{ ok: boolean; browser?: string; error?: string }>;
  openExternal: (url: string) => Promise<void>;
  copyText: (text: string) => Promise<void>;
  refreshAccount: (accountId: string) => Promise<{ ok: boolean; account?: AccountProfile; error?: string }>;
  refreshAll: () => Promise<{ ok: boolean; updated: number; failed: number }>;
  switchAccount: (accountId: string) => Promise<SwitchResult>;
  smartSwitch: () => Promise<SwitchResult>;
  switchCliAccount: (accountId: string) => Promise<SwitchResult>;
  smartSwitchCli: () => Promise<SwitchResult>;
  setCliSplitEnabled: (enabled: boolean) => Promise<{ ok: boolean; cliBridge: CliBridgeStatus; error?: string }>;
  openCliConfig: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  updateAccountMeta: (
    accountId: string,
    patch: { label?: string; note?: string; accentColor?: string; pinned?: boolean }
  ) => Promise<AccountProfile | null>;
  deleteAccount: (accountId: string) => Promise<{ ok: boolean }>;
  clearActivityLog: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  windowMinimize: () => Promise<void>;
  windowMaximize: () => Promise<void>;
  windowClose: () => Promise<void>;
  onLoginEvent: (cb: (ev: LoginSessionEvent) => void) => () => void;
  onRefreshProgress: (cb: (ev: RefreshProgressEvent) => void) => () => void;
  onUpdateProgress: (cb: (ev: UpdateDownloadProgress) => void) => () => void;
  onStateChanged: (cb: (state: AppStateSnapshot) => void) => () => void;
}
