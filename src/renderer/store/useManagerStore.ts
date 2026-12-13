import { create } from 'zustand';
import type {
  AccountProfile,
  AppSettings,
  AppStateSnapshot,
  LoginSessionEvent,
} from '../../shared/types';

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}

export interface SwitchCutInPayload {
  id: number;
  label: string;
  email: string;
  remainingPrimary: number | null;
}

interface ManagerStore {
  initialized: boolean;
  accounts: AccountProfile[];
  activeAccountId: string | null;
  codexCliVersion: string | null;
  daemonRunning: boolean;
  settings: AppSettings;

  refreshingIds: Record<string, boolean>;
  isRefreshingAll: boolean;
  switchingId: string | null;

  searchQuery: string;
  sortBy: 'smart' | 'primary' | 'secondary' | 'label';

  addModalOpen: boolean;
  settingsOpen: boolean;
  loginEvent: LoginSessionEvent | null;

  erisClickCount: number;
  justSwitchedUntil: number;
  cutIn: SwitchCutInPayload | null;
  toasts: ToastMessage[];

  init: () => Promise<() => void>;
  applySnapshot: (snap: AppStateSnapshot) => void;
  setSearchQuery: (q: string) => void;
  setSortBy: (s: 'smart' | 'primary' | 'secondary' | 'label') => void;
  setAddModalOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  pokeEris: () => void;
  pushToast: (kind: ToastMessage['kind'], title: string, detail?: string) => void;
  dismissToast: (id: string) => void;

  refreshOne: (id: string) => Promise<void>;
  refreshAll: () => Promise<void>;
  switchTo: (id: string) => Promise<void>;
  smartSwitch: () => Promise<void>;
  importCurrentCodex: () => Promise<void>;
  importAuthFile: () => Promise<void>;
  updateMeta: (id: string, patch: { label?: string; note?: string; accentColor?: string }) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  startLogin: (mode: 'oauth' | 'device') => Promise<void>;
  cancelLogin: () => Promise<void>;
  clearLoginEvent: () => void;
}

const DEFAULT_SETTINGS: AppSettings = {
  privacyMode: false,
  compactMode: false,
  autoRefreshMinutes: 15,
  minimizeToTray: true,
  restartDaemonOnSwitch: true,
  reducedMotion: false,
  codexHomeOverride: '',
};

let cutInSeq = 1;

export const useManagerStore = create<ManagerStore>((set, get) => ({
  initialized: false,
  accounts: [],
  activeAccountId: null,
  codexCliVersion: null,
  daemonRunning: false,
  settings: DEFAULT_SETTINGS,

  refreshingIds: {},
  isRefreshingAll: false,
  switchingId: null,

  searchQuery: '',
  sortBy: 'smart',

  addModalOpen: false,
  settingsOpen: false,
  loginEvent: null,

  erisClickCount: 0,
  justSwitchedUntil: 0,
  cutIn: null,
  toasts: [],

  applySnapshot: (snap) =>
    set({
      initialized: true,
      accounts: snap.accounts,
      activeAccountId: snap.activeAccountId,
      codexCliVersion: snap.codexCliVersion,
      daemonRunning: snap.daemonRunning,
      settings: snap.settings,
    }),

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
        get().pushToast('success', 'Аккаунт добавлен', ev.account.email);
      } else if (ev.state === 'error' && ev.message) {
        get().pushToast('error', 'Ошибка авторизации', ev.message);
      }
    });

    return () => {
      offState();
      offRefresh();
      offLogin();
    };
  },

  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSortBy: (sortBy) => set({ sortBy }),
  setAddModalOpen: (addModalOpen) => set({ addModalOpen }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  pokeEris: () => set((s) => ({ erisClickCount: s.erisClickCount + 1 })),

  pushToast: (kind, title, detail) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, title, detail }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 4200);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  refreshOne: async (id) => {
    const res = await window.gptManager.refreshAccount(id);
    if (!res.ok && res.error) {
      get().pushToast('error', 'Не удалось обновить лимит', res.error);
    }
  },

  refreshAll: async () => {
    if (get().isRefreshingAll) return;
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

  switchTo: async (id) => {
    set({ switchingId: id });
    try {
      const res = await window.gptManager.switchAccount(id);
      if (res.ok && res.account) {
        const now = Date.now();
        const cid = ++cutInSeq;
        set({
          activeAccountId: res.activeAccountId,
          justSwitchedUntil: now + 5500,
          erisClickCount: get().erisClickCount + 1,
          cutIn: get().settings.reducedMotion
            ? null
            : {
                id: cid,
                label: res.account.label,
                email: res.account.email,
                remainingPrimary: res.account.quota?.primary?.remainingPercent ?? null,
              },
        });
        setTimeout(() => {
          if (get().cutIn?.id === cid) set({ cutIn: null });
        }, 700);
        setTimeout(() => {
          if (Date.now() >= get().justSwitchedUntil) {
            set({ justSwitchedUntil: 0 });
          }
        }, 5600);

        get().pushToast(
          'success',
          `Codex переключён → ${res.account.label}`,
          res.daemonRestarted
            ? 'auth.json обновлён, демон перезапущен'
            : 'auth.json обновлён — новые запуски Codex уже на этом слоте'
        );
      } else {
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
        const now = Date.now();
        const cid = ++cutInSeq;
        set({
          activeAccountId: res.activeAccountId,
          justSwitchedUntil: now + 5500,
          erisClickCount: get().erisClickCount + 1,
          cutIn: get().settings.reducedMotion
            ? null
            : {
                id: cid,
                label: res.account.label,
                email: res.account.email,
                remainingPrimary: res.account.quota?.primary?.remainingPercent ?? null,
              },
        });
        setTimeout(() => {
          if (get().cutIn?.id === cid) set({ cutIn: null });
        }, 700);
        get().pushToast('success', `Авто-свитч → ${res.account.label}`, 'Выбран слот с лучшим запасом');
      } else {
        get().pushToast('error', 'Авто-свитч невозможен', res.error || 'Нет свободных аккаунтов');
      }
    } finally {
      set({ switchingId: null });
    }
  },

  importCurrentCodex: async () => {
    const res = await window.gptManager.importCurrentCodex();
    if (res.ok && res.account) {
      get().pushToast('success', 'Импортирован текущий Codex', res.account.email);
    } else {
      get().pushToast('error', 'Не найден auth.json', res.error);
    }
  },

  importAuthFile: async () => {
    const res = await window.gptManager.importAuthFile();
    if (res.ok && res.account) {
      get().pushToast('success', 'Импортирован auth.json', res.account.email);
      set({ addModalOpen: false });
    } else if (res.error && res.error !== 'Выбор отменён') {
      get().pushToast('error', 'Ошибка импорта', res.error);
    }
  },

  updateMeta: async (id, patch) => {
    await window.gptManager.updateAccountMeta(id, patch);
  },

  deleteAccount: async (id) => {
    await window.gptManager.deleteAccount(id);
    get().pushToast('info', 'Слот удалён из хранилища');
  },

  updateSettings: async (patch) => {
    const next = await window.gptManager.updateSettings(patch);
    set({ settings: next });
  },

  startLogin: async (mode) => {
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
