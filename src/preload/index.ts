import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  AppStateSnapshot,
  GptManagerApi,
  LoginSessionEvent,
  RefreshProgressEvent,
  UpdateDownloadProgress,
} from '../shared/types';

const api: GptManagerApi = {
  getState: () => ipcRenderer.invoke('app:getState'),
  restartCodexDesktop: () => ipcRenderer.invoke('codex:restartDesktop'),
  consumeResetCredit: (accountId, creditId) =>
    ipcRenderer.invoke('accounts:consumeResetCredit', accountId, creditId),
  startUpdateDownload: () => ipcRenderer.invoke('update:startDownload'),
  cancelUpdateDownload: () => ipcRenderer.invoke('update:cancelDownload'),
  importCurrentCodex: () => ipcRenderer.invoke('accounts:importCurrentCodex'),
  importAuthFile: () => ipcRenderer.invoke('accounts:importAuthFile'),
  startLogin: (mode) => ipcRenderer.invoke('accounts:startLogin', mode),
  cancelLogin: (sessionId) => ipcRenderer.invoke('accounts:cancelLogin', sessionId),
  openInIncognito: (url) => ipcRenderer.invoke('shell:openInIncognito', url),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  copyText: (text) => ipcRenderer.invoke('shell:copyText', text),
  refreshAccount: (accountId) => ipcRenderer.invoke('accounts:refreshOne', accountId),
  refreshAll: () => ipcRenderer.invoke('accounts:refreshAll'),
  switchAccount: (accountId) => ipcRenderer.invoke('accounts:switch', accountId),
  smartSwitch: () => ipcRenderer.invoke('accounts:smartSwitch'),
  switchCliAccount: (accountId) => ipcRenderer.invoke('accounts:switchCli', accountId),
  smartSwitchCli: () => ipcRenderer.invoke('accounts:smartSwitchCli'),
  setCliSplitEnabled: (enabled) => ipcRenderer.invoke('cliBridge:setEnabled', enabled),
  openCliConfig: () => ipcRenderer.invoke('cliBridge:openConfig'),
  updateAccountMeta: (accountId, patch) =>
    ipcRenderer.invoke('accounts:updateMeta', accountId, patch),
  deleteAccount: (accountId) => ipcRenderer.invoke('accounts:delete', accountId),
  clearActivityLog: () => ipcRenderer.invoke('activity:clear'),
  updateSettings: (patch: Partial<AppSettings>) => ipcRenderer.invoke('settings:update', patch),
  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowMaximize: () => ipcRenderer.invoke('window:maximize'),
  windowClose: () => ipcRenderer.invoke('window:close'),
  onLoginEvent: (cb: (ev: LoginSessionEvent) => void) => {
    const handler = (_: Electron.IpcRendererEvent, ev: LoginSessionEvent) => cb(ev);
    ipcRenderer.on('login:event', handler);
    return () => ipcRenderer.removeListener('login:event', handler);
  },
  onRefreshProgress: (cb: (ev: RefreshProgressEvent) => void) => {
    const handler = (_: Electron.IpcRendererEvent, ev: RefreshProgressEvent) => cb(ev);
    ipcRenderer.on('refresh:progress', handler);
    return () => ipcRenderer.removeListener('refresh:progress', handler);
  },
  onUpdateProgress: (cb: (ev: UpdateDownloadProgress) => void) => {
    const handler = (_: Electron.IpcRendererEvent, ev: UpdateDownloadProgress) => cb(ev);
    ipcRenderer.on('update:progress', handler);
    return () => ipcRenderer.removeListener('update:progress', handler);
  },
  onStateChanged: (cb: (state: AppStateSnapshot) => void) => {
    const handler = (_: Electron.IpcRendererEvent, state: AppStateSnapshot) => cb(state);
    ipcRenderer.on('app:stateChanged', handler);
    return () => ipcRenderer.removeListener('app:stateChanged', handler);
  },
};

contextBridge.exposeInMainWorld('gptManager', api);
