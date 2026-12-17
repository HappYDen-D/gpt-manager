import { create } from 'zustand';
import type {
  AccountProfile,
  ActivityLogEntry,
  AppSettings,
  AppStateSnapshot,
  CliBridgeStatus,
  CompanionId,
  LoginSessionEvent,
  UpdateDownloadProgress,
  UpdateInfo,
} from '../../shared/types';
import type { HoveredIntent } from '../data/companions';
import { sfx } from '../utils/sound';

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}

export interface SwitchCutInPayload {
  id: number;
  companion: CompanionId;
  label: string;
  email: string;
  remainingPrimary: number | null;
  overdrive: boolean;
  channel?: 'app' | 'cli';
}

interface ManagerStore {
  initialized: boolean;
  accounts: AccountProfile[];
  activeAccountId: string | null;
  cliActiveAccountId: string | null;
  cliBridge: CliBridgeStatus | null;
  codexCliVersion: string | null;
  daemonRunning: boolean;
  codexDesktopRunning: boolean;
  shortcutRegistered: boolean;
  availableUpdate: UpdateInfo | null;
  activityLog: ActivityLogEntry[];
  settings: AppSettings;

  activeTab: 'slots' | 'fleet';
  refreshingIds: Record<string, boolean>;
  resettingIds: Record<string, boolean>;
  isRefreshingAll: boolean;
  isRestartingDesktop: boolean;
  isTogglingCliSplit: boolean;
  switchingId: string | null;

  searchQuery: string;
  sortBy: 'smart' | 'primary' | 'secondary' | 'expiring' | 'label';

  addModalOpen: boolean;
  settingsOpen: boolean;
  updateModalOpen: boolean;
  updateProgress: UpdateDownloadProgress;
  loginEvent: LoginSessionEvent | null;

  hoveredIntent: HoveredIntent;
  companionClickCount: number;
  companionSwapCount: number;
  pokeStreak: number;
  lastPokeAt: number;
  justSwitchedUntil: number;
  justResetUntil: number;
  justChangedCompanionUntil: number;
  cutIn: SwitchCutInPayload | null;
  toasts: ToastMessage[];

  init: () => Promise<() => void>;
  applySnapshot: (snap: AppStateSnapshot) => void;
  setActiveTab: (tab: 'slots' | 'fleet') => void;
  setSearchQuery: (q: string) => void;
  setSortBy: (s: 'smart' | 'primary' | 'secondary' | 'expiring' | 'label') => void;
  setAddModalOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setUpdateModalOpen: (open: boolean) => void;
  startUpdateDownload: () => Promise<void>;
  cancelUpdateDownload: () => Promise<void>;
  setHoveredIntent: (intent: HoveredIntent) => void;
  selectCompanion: (id: CompanionId) => Promise<void>;
  pokeCompanion: () => void;
  pushToast: (kind: ToastMessage['kind'], title: string, detail?: string) => void;
  dismissToast: (id: string) => void;

  refreshOne: (id: string) => Promise<void>;
  refreshAll: () => Promise<void>;
  restartCodexDesktop: () => Promise<void>;
  consumeResetCredit: (id: string, creditId?: string | null) => Promise<boolean>;
  switchTo: (id: string) => Promise<void>;
  smartSwitch: () => Promise<void>;
  switchCliTo: (id: string) => Promise<void>;
  smartSwitchCli: () => Promise<void>;
  toggleCliSplit: (enabled: boolean) => Promise<void>;
  openCliConfig: () => Promise<void>;
  importCurrentCodex: () => Promise<void>;
  importAuthFile: () => Promise<void>;
  updateMeta: (
    id: string,
    patch: { label?: string; note?: string; accentColor?: string; pinned?: boolean }
  ) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  clearActivityLog: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  startLogin: (mode: 'oauth' | 'device') => Promise<void>;
  cancelLogin: () => Promise<void>;
  clearLoginEvent: () => void;
}

const DEFAULT_SETTINGS: AppSettings = {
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

let cutInSeq = 1;
let pokeResetTimer: ReturnType<typeof setTimeout> | null = null;
let companionChangeTimer: ReturnType<typeof setTimeout> | null = null;

export const useManagerStore = create<ManagerStore>((set, get) => ({
  initialized: false,
  accounts: [],
  activeAccountId: null,
  cliActiveAccountId: null,
  cliBridge: null,
  codexCliVersion: null,
  daemonRunning: false,
  codexDesktopRunning: false,
  shortcutRegistered: false,
  availableUpdate: null,
  activityLog: [],
  settings: DEFAULT_SETTINGS,

  activeTab: 'slots',
  refreshingIds: {},
  resettingIds: {},
  isRefreshingAll: false,
  isRestartingDesktop: false,
  isTogglingCliSplit: false,
  switchingId: null,

  searchQuery: '',
  sortBy: 'smart',

  addModalOpen: false,
  settingsOpen: false,
  updateModalOpen: false,
  updateProgress: { state: 'idle', percent: 0, receivedBytes: 0, totalBytes: 0 },
  loginEvent: null,

  hoveredIntent: null,
  companionClickCount: 0,
  companionSwapCount: 0,
  pokeStreak: 0,
  lastPokeAt: 0,
  justSwitchedUntil: 0,
  justResetUntil: 0,
  justChangedCompanionUntil: 0,
  cutIn: null,
  toasts: [],

  applySnapshot: (snap) => {
    const merged: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...snap.settings,
      companion: snap.settings?.companion === 'mira' ? 'mira' : 'seren',
    };
    sfx.configure(merged.soundEnabled, merged.soundVolume);
    set({
      initialized: true,
      accounts: snap.accounts,
      activeAccountId: snap.activeAccountId,
      cliActiveAccountId: snap.cliActiveAccountId ?? null,
      cliBridge: snap.cliBridge ?? null,
      codexCliVersion: snap.codexCliVersion,
      daemonRunning: snap.daemonRunning,
      codexDesktopRunning: Boolean(snap.codexDesktopRunning),
      shortcutRegistered: Boolean(snap.shortcutRegistered),
      availableUpdate: snap.availableUpdate ?? null,
      activityLog: Array.isArray(snap.activityLog) ? snap.activityLog : [],
      settings: merged,
    });
  },

  init: async () => {
    const snap = await window.gptManager.getState();
    get().applySnapshot(snap);

    const offState = window.gptManager.onStateChanged((next) => {
      get().applySnapshot(next);
    });

    const offRefresh = window.gptManager.onRefreshProgress((ev) => {
      set((s) => {
        const nextMap = { ...s.refreshingIds };
        if (ev.phase === 'started') nextMap[ev.accountId] = true;
        else delete nextMap[ev.accountId];
        return { refreshingIds: nextMap };
      });
    });

    const offLogin = window.gptManager.onLoginEvent((ev) => {
      set({ loginEvent: ev });
      if (ev.state === 'success' && ev.account) {
        sfx.playSwitch(true);
        get().pushToast('success', 'Аккаунт добавлен', ev.account.email);
      } else if (ev.state === 'error' && ev.message) {
        sfx.playWarn();
        get().pushToast('error', 'Ошибка авторизации', ev.message);
      }
    });

    const offUpdate = window.gptManager.onUpdateProgress((ev) => {
      set({ updateProgress: ev });
      if (ev.state === 'error' && ev.message) {
        sfx.playWarn();
        get().pushToast('error', 'Ошибка загрузки обновления', ev.message);
      }
    });

    return () => {
      offState();
      offRefresh();
      offLogin();
      offUpdate();
    };
  },

  setActiveTab: (activeTab) => {
    sfx.playClick();
    set({ activeTab });
  },
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSortBy: (sortBy) => {
    sfx.playClick();
    set({ sortBy });
  },
  setAddModalOpen: (addModalOpen) => {
    if (addModalOpen) sfx.playClick();
    set({ addModalOpen });
  },
  setSettingsOpen: (settingsOpen) => {
    if (settingsOpen) sfx.playClick();
    set({ settingsOpen });
  },
  setUpdateModalOpen: (updateModalOpen) => {
    if (updateModalOpen) sfx.playClick();
    set((s) => ({
      updateModalOpen,
      updateProgress:
        !updateModalOpen && s.updateProgress.state !== 'downloading' && s.updateProgress.state !== 'applying'
          ? { state: 'idle', percent: 0, receivedBytes: 0, totalBytes: 0 }
          : s.updateProgress,
    }));
  },
  startUpdateDownload: async () => {
    const st = get().updateProgress.state;
    if (st === 'downloading' || st === 'verifying' || st === 'applying') return;
    sfx.playClick();
    await window.gptManager.startUpdateDownload();
  },
  cancelUpdateDownload: async () => {
    sfx.playClick();
    await window.gptManager.cancelUpdateDownload();
    set({ updateProgress: { state: 'idle', percent: 0, receivedBytes: 0, totalBytes: 0 } });
  },
  setHoveredIntent: (hoveredIntent) => set({ hoveredIntent }),

  selectCompanion: async (id) => {
    if (get().settings.companion === id) return;
    sfx.playPoke();
    const until = Date.now() + 4200;
    set((s) => ({
      settings: { ...s.settings, companion: id },
      pokeStreak: 0,
      justChangedCompanionUntil: until,
      companionSwapCount: s.companionSwapCount + 1,
      companionClickCount: s.companionClickCount + 1,
    }));
    if (companionChangeTimer) clearTimeout(companionChangeTimer);
    companionChangeTimer = setTimeout(() => {
      if (Date.now() >= get().justChangedCompanionUntil) {
        set({ justChangedCompanionUntil: 0 });
      }
    }, 4300);
    await get().updateSettings({ companion: id });
  },

  pokeCompanion: () => {
    sfx.playPoke();
    const now = Date.now();
    const prev = get();
    const nextStreak = now - prev.lastPokeAt < 3500 ? prev.pokeStreak + 1 : 1;
    set({
      companionClickCount: prev.companionClickCount + 1,
      pokeStreak: nextStreak,
      lastPokeAt: now,
      justChangedCompanionUntil: 0,
    });
    if (pokeResetTimer) clearTimeout(pokeResetTimer);
    pokeResetTimer = setTimeout(() => {
      set({ pokeStreak: 0 });
    }, 5200);
  },

  pushToast: (kind, title, detail) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, title, detail }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 4200);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  refreshOne: async (id) => {
    sfx.playScan();
    const res = await window.gptManager.refreshAccount(id);
    if (!res.ok && res.error) {
      sfx.playWarn();
      get().pushToast('error', 'Не удалось обновить лимит', res.error);
    }
  },

  refreshAll: async () => {
    if (get().isRefreshingAll) return;
    sfx.playScan();
    set({ isRefreshingAll: true });
    try {
      const res = await window.gptManager.refreshAll();
      get().pushToast(
        res.failed === 0 ? 'success' : 'info',
        'Лимиты обновлены',
        `Успешно: ${res.updated}${res.failed > 0 ? ` · Ошибок: ${res.failed}` : ''}`
      );
    } finally {
      set({ isRefreshingAll: false });
    }
  },

  restartCodexDesktop: async () => {
    if (get().isRestartingDesktop) return;
    sfx.playClick();
    set({ isRestartingDesktop: true });
    try {
      const res = await window.gptManager.restartCodexDesktop();
      if (res.ok && res.restarted) {
        sfx.playSwitch(false);
        get().pushToast('success', 'Codex Desktop перезапущен', 'Приложение подхватило текущий активный слот');
      } else {
        sfx.playWarn();
        get().pushToast('error', 'Не удалось перезапустить Codex Desktop', res.error || 'Пакет OpenAI.Codex не найден');
      }
    } finally {
      set({ isRestartingDesktop: false });
    }
  },

  consumeResetCredit: async (id, creditId) => {
    if (get().resettingIds[id]) return false;
    sfx.playScan();
    set((s) => ({ resettingIds: { ...s.resettingIds, [id]: true } }));
    try {
      const res = await window.gptManager.consumeResetCredit(id, creditId);
      if (res.ok && res.account) {
        sfx.playSwitch(true);
        const until = Date.now() + 6500;
        set((s) => ({
          justResetUntil: until,
          justChangedCompanionUntil: 0,
          hoveredIntent: null,
          companionClickCount: s.companionClickCount + 1,
        }));
        setTimeout(() => {
          if (Date.now() >= get().justResetUntil) {
            set({ justResetUntil: 0 });
          }
        }, 6600);
        const left = res.account.quota?.resetCredits?.availableCount;
        const details: string[] = ['Лимит обнулён'];
        if (left != null) details.push(`осталось сбросов: ${left}`);
        if (res.desktopRestarted) details.push('Codex Desktop перезапущен');
        get().pushToast('success', `Сброс сработал → ${res.account.label}`, details.join(' · '));
        return true;
      } else {
        sfx.playWarn();
        get().pushToast('error', 'Сброс не применён', res.error || 'Не удалось использовать купон сброса');
        return false;
      }
    } finally {
      set((s) => {
        const next = { ...s.resettingIds };
        delete next[id];
        return { resettingIds: next };
      });
    }
  },

  switchTo: async (id) => {
    set({ switchingId: id });
    try {
      const res = await window.gptManager.switchAccount(id);
      if (res.ok && res.account) {
        sfx.playSwitch(false);
        const now = Date.now();
        const cid = ++cutInSeq;
        const comp = get().settings.companion;
        set({
          activeAccountId: res.activeAccountId,
          justSwitchedUntil: now + 5500,
          justChangedCompanionUntil: 0,
          companionClickCount: get().companionClickCount + 1,
          hoveredIntent: null,
          cutIn: get().settings.reducedMotion
            ? null
            : {
                id: cid,
                companion: comp,
                label: res.account.label,
                email: res.account.email,
                remainingPrimary: res.account.quota?.primary?.remainingPercent ?? null,
                overdrive: false,
              },
        });
        setTimeout(() => {
          if (get().cutIn?.id === cid) set({ cutIn: null });
        }, 780);
        setTimeout(() => {
          if (Date.now() >= get().justSwitchedUntil) {
            set({ justSwitchedUntil: 0 });
          }
        }, 5600);

        const switchDetails: string[] = ['auth.json обновлён'];
        if (res.desktopRestarted) switchDetails.push('Codex Desktop перезапущен');
        else if (res.daemonRestarted) switchDetails.push('демон перезапущен');
        else switchDetails.push('новые запуски Codex уже на этом слоте');

        get().pushToast('success', `Codex переключён → ${res.account.label}`, switchDetails.join(' · '));
      } else {
        sfx.playWarn();
        get().pushToast('error', 'Ошибка переключения', res.error || 'Неизвестная ошибка');
      }
    } finally {
      set({ switchingId: null });
    }
  },

  smartSwitch: async () => {
    set({ switchingId: '__smart__' });
    try {
      const res = await window.gptManager.smartSwitch();
      if (res.ok && res.account) {
        sfx.playSwitch(true);
        const now = Date.now();
        const cid = ++cutInSeq;
        const comp = get().settings.companion;
        set({
          activeAccountId: res.activeAccountId,
          justSwitchedUntil: now + 5500,
          justChangedCompanionUntil: 0,
          companionClickCount: get().companionClickCount + 1,
          hoveredIntent: null,
          cutIn: get().settings.reducedMotion
            ? null
            : {
                id: cid,
                companion: comp,
                label: res.account.label,
                email: res.account.email,
                remainingPrimary: res.account.quota?.primary?.remainingPercent ?? null,
                overdrive: true,
              },
        });
        setTimeout(() => {
          if (get().cutIn?.id === cid) set({ cutIn: null });
        }, 820);
        get().pushToast(
          'success',
          `Авто-свитч → ${res.account.label}`,
          res.desktopRestarted
            ? 'Лучший слот активен · Codex Desktop перезапущен'
            : 'Выбран слот с лучшим запасом'
        );
      } else {
        sfx.playWarn();
        get().pushToast('error', 'Авто-свитч невозможен', res.error || 'Нет свободных аккаунтов');
      }
    } finally {
      set({ switchingId: null });
    }
  },

  switchCliTo: async (id) => {
    set({ switchingId: `cli:${id}` });
    try {
      const res = await window.gptManager.switchCliAccount(id);
      if (res.ok && res.account) {
        sfx.playSwitch(false);
        const now = Date.now();
        const cid = ++cutInSeq;
        const comp = get().settings.companion;
        set({
          cliActiveAccountId: res.cliActiveAccountId ?? id,
          justSwitchedUntil: now + 4500,
          justChangedCompanionUntil: 0,
          companionClickCount: get().companionClickCount + 1,
          hoveredIntent: null,
          cutIn: get().settings.reducedMotion
            ? null
            : {
                id: cid,
                companion: comp,
                label: res.account.label,
                email: res.account.email,
                remainingPrimary: res.account.quota?.primary?.remainingPercent ?? null,
                overdrive: false,
                channel: 'cli',
              },
        });
        setTimeout(() => {
          if (get().cutIn?.id === cid) set({ cutIn: null });
        }, 720);
        setTimeout(() => {
          if (Date.now() >= get().justSwitchedUntil) {
            set({ justSwitchedUntil: 0 });
          }
        }, 4600);

        get().pushToast(
          'success',
          `CLI / CMD → ${res.account.label}`,
          'Codex App не перезапускался · новые вызовы codex в терминале уже на этом слоте'
        );
      } else {
        sfx.playWarn();
        get().pushToast('error', 'Ошибка свитча CLI', res.error || 'Неизвестная ошибка');
      }
    } finally {
      set({ switchingId: null });
    }
  },

  smartSwitchCli: async () => {
    set({ switchingId: '__smart_cli__' });
    try {
      const res = await window.gptManager.smartSwitchCli();
      if (res.ok && res.account) {
        sfx.playSwitch(true);
        const now = Date.now();
        const cid = ++cutInSeq;
        const comp = get().settings.companion;
        set({
          cliActiveAccountId: res.cliActiveAccountId ?? res.account.id,
          justSwitchedUntil: now + 4500,
          justChangedCompanionUntil: 0,
          companionClickCount: get().companionClickCount + 1,
          hoveredIntent: null,
          cutIn: get().settings.reducedMotion
            ? null
            : {
                id: cid,
                companion: comp,
                label: res.account.label,
                email: res.account.email,
                remainingPrimary: res.account.quota?.primary?.remainingPercent ?? null,
                overdrive: true,
                channel: 'cli',
              },
        });
        setTimeout(() => {
          if (get().cutIn?.id === cid) set({ cutIn: null });
        }, 780);
        get().pushToast(
          'success',
          `Авто-свитч CLI → ${res.account.label}`,
          'Выбран лучший слот для исполнителей · Codex App не затронут'
        );
      } else {
        sfx.playWarn();
        get().pushToast('error', 'Авто-свитч CLI невозможен', res.error || 'Нет свободных аккаунтов');
      }
    } finally {
      set({ switchingId: null });
    }
  },

  toggleCliSplit: async (enabled) => {
    if (get().isTogglingCliSplit) return;
    sfx.playClick();
    set({ isTogglingCliSplit: true });
    try {
      const res = await window.gptManager.setCliSplitEnabled(enabled);
      set({ cliBridge: res.cliBridge });
      if (res.ok) {
        if (enabled) {
          sfx.playSwitch(false);
          get().pushToast(
            'success',
            'Split APP / CLI включён',
            'Новые окна CMD/PowerShell пустят codex на CLI-слот, пока менеджер запущен'
          );
        } else {
          get().pushToast(
            'info',
            'Split APP / CLI выключен',
            'Перехват снят и запись PATH удалена — codex работает стандартно'
          );
        }
      } else {
        sfx.playWarn();
        get().pushToast('error', 'Ошибка настройки CLI Split', res.error || 'Проверь права на PATH');
      }
    } finally {
      set({ isTogglingCliSplit: false });
    }
  },

  openCliConfig: async () => {
    sfx.playClick();
    const res = await window.gptManager.openCliConfig();
    if (!res.ok) {
      sfx.playWarn();
      get().pushToast('error', 'Не удалось открыть CLI config.toml', res.error);
    }
  },

  importCurrentCodex: async () => {
    const res = await window.gptManager.importCurrentCodex();
    if (res.ok && res.account) {
      sfx.playSwitch(false);
      get().pushToast('success', 'Импортирован текущий Codex', res.account.email);
    } else {
      sfx.playWarn();
      get().pushToast('error', 'Не найден auth.json', res.error);
    }
  },

  importAuthFile: async () => {
    const res = await window.gptManager.importAuthFile();
    if (res.ok && res.account) {
      sfx.playSwitch(false);
      get().pushToast('success', 'Импортирован auth.json', res.account.email);
      set({ addModalOpen: false });
    } else if (res.error && res.error !== 'Выбор отменён') {
      sfx.playWarn();
      get().pushToast('error', 'Ошибка импорта', res.error);
    }
  },

  updateMeta: async (id, patch) => {
    await window.gptManager.updateAccountMeta(id, patch);
  },

  deleteAccount: async (id) => {
    sfx.playWarn();
    await window.gptManager.deleteAccount(id);
    set({ hoveredIntent: null });
    get().pushToast('info', 'Слот удалён из хранилища');
  },

  clearActivityLog: async () => {
    sfx.playClick();
    await window.gptManager.clearActivityLog();
  },

  updateSettings: async (patch) => {
    const next = await window.gptManager.updateSettings(patch);
    sfx.configure(next.soundEnabled ?? true, next.soundVolume ?? 0.45);
    set({ settings: next });
  },

  startLogin: async (mode) => {
    sfx.playClick();
    set({ loginEvent: null });
    await window.gptManager.startLogin(mode);
  },

  cancelLogin: async () => {
    const cur = get().loginEvent;
    if (cur?.sessionId) {
      await window.gptManager.cancelLogin(cur.sessionId);
    }
    set({ loginEvent: null });
  },

  clearLoginEvent: () => set({ loginEvent: null }),
}));
