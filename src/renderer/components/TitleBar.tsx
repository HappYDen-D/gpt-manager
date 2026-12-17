import React from 'react';
import {
  ArrowUpCircle,
  Eye,
  EyeOff,
  LayoutGrid,
  Minus,
  Monitor,
  RefreshCw,
  RotateCw,
  Settings,
  Sparkles,
  Square,
  Terminal,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { useManagerStore } from '../store/useManagerStore';
import { COMPANIONS } from '../data/companions';
import { sfx } from '../utils/sound';

export const TitleBar: React.FC = () => {
  const {
    codexCliVersion,
    daemonRunning,
    codexDesktopRunning,
    cliBridge,
    availableUpdate,
    isRestartingDesktop,
    isTogglingCliSplit,
    settings,
    isRefreshingAll,
    accounts,
    updateSettings,
    toggleCliSplit,
    refreshAll,
    restartCodexDesktop,
    setSettingsOpen,
    setUpdateModalOpen,
    setHoveredIntent,
  } = useManagerStore();

  const comp = COMPANIONS[settings.companion];

  return (
    <header className="drag-region relative z-40 flex h-12 shrink-0 items-center justify-between border-b border-[#222232] bg-[#0B0B11]/95 px-4 backdrop-blur-md">
      {/* Subtle companion accent top hairline */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] opacity-80 transition-all duration-500"
        style={{
          background: `linear-gradient(90deg, ${comp.accent} 0%, ${comp.accent}44 48%, transparent 100%)`,
        }}
      />

      {/* Left: Brand */}
      <div className="flex items-center gap-3">
        <div
          className="relative flex h-7 w-7 items-center justify-center clip-chamfer-sm transition-colors duration-300"
          style={{
            backgroundColor: comp.accent,
            boxShadow: `0 0 16px ${comp.accent}77`,
          }}
        >
          <Zap className="h-4 w-4 fill-[#09090D] text-[#09090D]" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="font-display text-xs font-extrabold tracking-wider text-white">
            GPT MANAGER
          </span>
          <span
            className="font-mono-tech text-[10px] font-semibold tracking-widest transition-colors duration-300"
            style={{ color: comp.accent }}
          >
            // {comp.enName} SWITCHBOARD
          </span>
        </div>

        {/* Codex CLI pill */}
        <div className="ml-2 hidden items-center gap-2 rounded-sm border border-[#282A3E] bg-[#131420] px-2.5 py-1 sm:flex">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              codexCliVersion ? 'bg-[#34D399] shadow-[0_0_8px_#34D399]' : 'bg-[#F43F5E]'
            }`}
          />
          <span className="font-mono-tech text-[11px] text-[#B4B9D2]">
            {codexCliVersion || 'codex CLI не найден'}
          </span>
          {daemonRunning && (
            <span className="rounded-xs bg-[#34D399]/14 px-1.5 py-0.2 font-mono-tech text-[10px] font-semibold text-[#6EE7B7]">
              DAEMON
            </span>
          )}
        </div>

        {/* Split APP / CLI quick toggle */}
        <button
          onClick={() => void toggleCliSplit(!settings.cliSplitEnabled)}
          disabled={isTogglingCliSplit}
          title={
            settings.cliSplitEnabled
              ? 'Режим Split APP / CLI активен (работает пока менеджер запущен). Кликни, чтобы выключить и очистить PATH.'
              : 'Разделить аккаунты: один для Codex App (оркестрант), другой для CMD / CLI (исполнители).'
          }
          className={`no-drag flex h-7 items-center gap-1.5 rounded-sm border px-2.5 font-mono-tech text-[11px] font-semibold transition disabled:opacity-50 cursor-pointer ${
            settings.cliSplitEnabled
              ? cliBridge?.pipeActive && !cliBridge?.lastError
                ? 'border-[#38BDF8]/60 bg-[#38BDF8]/15 text-[#7DD3FC] hover:brightness-125'
                : 'border-[#F59E0B]/60 bg-[#F59E0B]/15 text-[#FCD34D] hover:brightness-125'
              : 'border-[#282A3E] bg-[#131420] text-[#989EB8] hover:border-[#38BDF8]/45 hover:text-[#E2E6F5]'
          }`}
        >
          <Terminal className="h-3.5 w-3.5" />
          <span>SPLIT CLI</span>
          {settings.cliSplitEnabled && (
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                cliBridge?.pipeActive && !cliBridge?.lastError
                  ? 'bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]'
                  : 'bg-[#F59E0B]'
              }`}
            />
          )}
        </button>

        {/* Codex Desktop quick-restart status pill */}
        {codexDesktopRunning && (
          <button
            onClick={() => void restartCodexDesktop()}
            disabled={isRestartingDesktop}
            title="Codex Desktop запущен — кликни, чтобы мягко перезапустить его с активным слотом"
            style={{
              borderColor: `${comp.accent}55`,
              backgroundColor: `${comp.accent}12`,
              color: comp.accent,
            }}
            className="no-drag hidden h-7 items-center gap-1.5 rounded-sm border px-2.5 font-mono-tech text-[11px] font-semibold transition hover:brightness-125 disabled:opacity-50 lg:flex cursor-pointer"
          >
            <Monitor className="h-3.5 w-3.5" />
            <span>CODEX APP</span>
            <RotateCw className={`h-3 w-3 opacity-80 ${isRestartingDesktop ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {/* Right: Quick Toggles & Window Controls */}
      <div className="no-drag flex items-center gap-1.5">
        {availableUpdate && (
          <button
            onClick={() => setUpdateModalOpen(true)}
            onMouseEnter={() => {
              sfx.playHover();
              setHoveredIntent({ kind: 'update_btn', version: availableUpdate.latestVersion });
            }}
            onMouseLeave={() => setHoveredIntent(null)}
            title={`Доступна новая версия GPT Manager v${availableUpdate.latestVersion} — нажми, чтобы скачать и обновить`}
            style={{
              borderColor: `${comp.accent}88`,
              backgroundColor: `${comp.accent}1C`,
              color: comp.accent,
            }}
            className="clip-chamfer-sm flex h-7 items-center gap-1.5 border px-2.5 font-mono-tech text-[11px] font-bold transition hover:brightness-125 cursor-pointer"
          >
            <ArrowUpCircle className="h-3.5 w-3.5" />
            <span>ОБНОВА v{availableUpdate.latestVersion}</span>
          </button>
        )}

        <button
          onClick={() => void refreshAll()}
          onMouseEnter={() => {
            sfx.playHover();
            setHoveredIntent({ kind: 'refresh_btn' });
          }}
          onMouseLeave={() => setHoveredIntent(null)}
          disabled={isRefreshingAll || accounts.length === 0}
          title="Обновить лимиты всех аккаунтов (Ctrl+R)"
          className="flex h-7 items-center gap-1.5 rounded-xs border border-white/12 bg-white/[0.05] px-2.5 text-xs font-medium text-[#E5E8F5] transition hover:border-white/25 hover:bg-white/[0.1] hover:text-white disabled:opacity-40 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingAll ? 'animate-spin' : ''}`} />
          <span className="hidden md:inline">Обновить все</span>
        </button>

        <button
          onClick={() => {
            const next = !settings.soundEnabled;
            void updateSettings({ soundEnabled: next });
            if (next) setTimeout(() => sfx.playClick(), 30);
          }}
          title={settings.soundEnabled ? 'Выключить звуки пульта' : 'Включить звуки пульта'}
          style={
            settings.soundEnabled
              ? { borderColor: `${comp.accent}55`, color: comp.accent }
              : undefined
          }
          className={`flex h-7 w-7 items-center justify-center rounded-xs border bg-[#141522] transition cursor-pointer ${
            settings.soundEnabled
              ? 'hover:brightness-125'
              : 'border-[#282A3E] text-[#868CA8] hover:text-white'
          }`}
        >
          {settings.soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
        </button>

        <button
          onClick={() => {
            sfx.playClick();
            void updateSettings({ privacyMode: !settings.privacyMode });
          }}
          onMouseEnter={() => {
            sfx.playHover();
            setHoveredIntent({ kind: 'privacy_toggle' });
          }}
          onMouseLeave={() => setHoveredIntent(null)}
          title={settings.privacyMode ? 'Показать почты' : 'Скрыть почты (Privacy Mode)'}
          style={
            settings.privacyMode
              ? { borderColor: `${comp.accent}BB`, backgroundColor: `${comp.accent}22`, color: comp.accent }
              : undefined
          }
          className={`flex h-7 w-7 items-center justify-center rounded-xs border transition cursor-pointer ${
            settings.privacyMode
              ? ''
              : 'border-[#252536] bg-[#14141F] text-[#9A9AB5] hover:text-white'
          }`}
        >
          {settings.privacyMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>

        <button
          onClick={() => {
            sfx.playClick();
            void updateSettings({ compactMode: !settings.compactMode });
          }}
          title={settings.compactMode ? 'Показать напарницу' : 'Компактный режим'}
          style={
            !settings.compactMode
              ? { borderColor: `${comp.accent}77`, backgroundColor: `${comp.accent}18`, color: comp.accent }
              : undefined
          }
          className={`flex h-7 w-7 items-center justify-center rounded-xs border transition cursor-pointer ${
            !settings.compactMode
              ? ''
              : 'border-[#252536] bg-[#14141F] text-[#9A9AB5] hover:text-white'
          }`}
        >
          {settings.compactMode ? <LayoutGrid className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
        </button>

        <button
          onClick={() => setSettingsOpen(true)}
          title="Настройки"
          className="flex h-7 w-7 items-center justify-center rounded-xs border border-[#252536] bg-[#14141F] text-[#9A9AB5] transition hover:border-[#3A3A52] hover:text-white cursor-pointer"
        >
          <Settings className="h-3.5 w-3.5" />
        </button>

        <div className="mx-1 h-4 w-px bg-[#252536]" />

        <button
          onClick={() => void window.gptManager.windowMinimize()}
          className="flex h-7 w-8 items-center justify-center text-[#9A9AB5] transition hover:bg-[#1E1E2C] hover:text-white cursor-pointer"
          aria-label="Свернуть"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => void window.gptManager.windowMaximize()}
          className="flex h-7 w-8 items-center justify-center text-[#9A9AB5] transition hover:bg-[#1E1E2C] hover:text-white cursor-pointer"
          aria-label="Развернуть"
        >
          <Square className="h-3 w-3" />
        </button>
        <button
          onClick={() => void window.gptManager.windowClose()}
          className="flex h-7 w-8 items-center justify-center text-[#9A9AB5] transition hover:bg-[#FF3B6B] hover:text-white cursor-pointer"
          aria-label="Закрыть"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
