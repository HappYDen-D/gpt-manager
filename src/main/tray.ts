import { Menu, Tray, nativeImage, type BrowserWindow } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import type { AccountProfile } from '../shared/types';

export interface TrayCallbacks {
  onShowWindow: () => void;
  onSwitchAccount: (id: string) => void;
  onSmartSwitch: () => void;
  onSwitchCliAccount: (id: string) => void;
  onSmartSwitchCli: () => void;
  onRefreshAll: () => void;
  onQuit: () => void;
}

export class TrayController {
  private tray: Tray | null = null;
  private readonly callbacks: TrayCallbacks;

  constructor(callbacks: TrayCallbacks) {
    this.callbacks = callbacks;
  }

  private resolveIcon(): Electron.NativeImage {
    const candidates = [
      path.join(__dirname, '../../build/icon.png'),
      path.join(__dirname, '../../dist/icon.png'),
      path.join(process.resourcesPath || '', 'icon.png'),
    ];
    for (const p of candidates) {
      if (p && fs.existsSync(p)) {
        const img = nativeImage.createFromPath(p);
        if (!img.isEmpty()) return img.resize({ width: 20, height: 20 });
      }
    }
    // Crisp fallback SVG icon (crimson diamond)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#09090D"/><polygon points="16,4 28,16 16,28 4,16" fill="#FF2A5F"/><circle cx="16" cy="16" r="4" fill="#C8FF2E"/></svg>`;
    return nativeImage.createFromDataURL(
      `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
    );
  }

  init(): void {
    if (this.tray) return;
    this.tray = new Tray(this.resolveIcon());
    this.tray.setToolTip('GPT Manager // Switchboard');
    this.tray.on('click', () => this.callbacks.onShowWindow());
    this.update([], null, false);
  }

  update(
    accounts: AccountProfile[],
    activeId: string | null,
    privacyMode: boolean,
    cliSplitEnabled = false,
    cliActiveId: string | null = null
  ): void {
    if (!this.tray) return;

    const mask = (email: string) => {
      if (!privacyMode) return email;
      const [user, domain] = email.split('@');
      if (!domain) return '***';
      return `${user.slice(0, 2)}***@${domain}`;
    };

    const fmtQuota = (a: AccountProfile) => {
      if (!a.quota) return '—';
      const p = a.quota.primary?.remainingPercent;
      const s = a.quota.secondary?.remainingPercent;
      const pStr = p != null ? `5ч:${p}%` : '';
      const sStr = s != null ? `7д:${s}%` : '';
      return [pStr, sStr].filter(Boolean).join(' · ') || '—';
    };

    const active = accounts.find((a) => a.id === activeId);
    const cliActive = accounts.find((a) => a.id === cliActiveId);
    const tip = active
      ? cliSplitEnabled && cliActive
        ? `GPT Manager — APP: ${active.label} | CLI: ${cliActive.label}`
        : `GPT Manager — ${active.label} (${fmtQuota(active)})`
      : 'GPT Manager // Switchboard';
    this.tray.setToolTip(tip);

    const accountItems: Electron.MenuItemConstructorOptions[] =
      accounts.length > 0
        ? accounts.map((a) => ({
            label: `${a.id === activeId ? '● ' : '   '}${a.label} (${mask(a.email)})  [${fmtQuota(a)}]`,
            enabled: a.id !== activeId,
            click: () => this.callbacks.onSwitchAccount(a.id),
          }))
        : [{ label: 'Нет добавленных аккаунтов', enabled: false }];

    const cliSection: Electron.MenuItemConstructorOptions[] = cliSplitEnabled
      ? [
          { type: 'separator' },
          {
            label: `⌨ CLI / CMD слот${cliActive ? ` (${cliActive.label})` : ''}`,
            submenu:
              accounts.length > 0
                ? [
                    ...accounts.map((a) => ({
                      label: `${a.id === cliActiveId ? '● ' : '   '}${a.label} (${mask(a.email)})  [${fmtQuota(a)}]`,
                      enabled: a.id !== cliActiveId,
                      click: () => this.callbacks.onSwitchCliAccount(a.id),
                    })),
                    { type: 'separator' as const },
                    {
                      label: '⚡ Лучший свободный для CLI',
                      enabled: accounts.length > 1,
                      click: () => this.callbacks.onSmartSwitchCli(),
                    },
                  ]
                : [{ label: 'Нет добавленных аккаунтов', enabled: false }],
          },
        ]
      : [];

    const menu = Menu.buildFromTemplate([
      {
        label: cliSplitEnabled
          ? '⚡ GPT Manager Switchboard [SPLIT APP/CLI]'
          : '⚡ GPT Manager Switchboard',
        enabled: false,
      },
      { type: 'separator' },
      ...accountItems,
      ...cliSection,
      { type: 'separator' },
      {
        label: cliSplitEnabled ? '⚡ Лучший свободный в APP' : '⚡ Кинуть лучший свободный',
        enabled: accounts.length > 1,
        click: () => this.callbacks.onSmartSwitch(),
      },
      {
        label: '↻ Обновить все лимиты',
        enabled: accounts.length > 0,
        click: () => this.callbacks.onRefreshAll(),
      },
      { type: 'separator' },
      { label: 'Открыть GPT Manager', click: () => this.callbacks.onShowWindow() },
      { label: 'Выйти полностью', click: () => this.callbacks.onQuit() },
    ]);

    this.tray.setContextMenu(menu);
  }

  destroy(): void {
    this.tray?.destroy();
    this.tray = null;
  }
}

export function revealWindow(win: BrowserWindow | null): void {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
