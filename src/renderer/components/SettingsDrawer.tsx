import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FileCode2, Keyboard, ShieldCheck, Terminal, Volume2, X } from 'lucide-react';
import { useManagerStore } from '../store/useManagerStore';
import { sfx } from '../utils/sound';
import { COMPANIONS } from '../data/companions';
import type { CompanionId } from '../../shared/types';

const SHORTCUT_PRESETS = [
  { label: 'Ctrl+Alt+S', value: 'CommandOrControl+Alt+S' },
  { label: 'Ctrl+Shift+S', value: 'CommandOrControl+Shift+S' },
  { label: 'Alt+Shift+Q', value: 'Alt+Shift+Q' },
  { label: 'Выкл', value: '' },
];

export const SettingsDrawer: React.FC = () => {
  const {
    settingsOpen,
    settings,
    cliBridge,
    isTogglingCliSplit,
    shortcutRegistered,
    setSettingsOpen,
    selectCompanion,
    updateSettings,
    toggleCliSplit,
    openCliConfig,
    pushToast,
  } = useManagerStore();
  const [codexPathDraft, setCodexPathDraft] = useState(settings.codexHomeOverride);
  const [cliCodexPathDraft, setCliCodexPathDraft] = useState(settings.cliCodexHomeOverride);
  const comp = COMPANIONS[settings.companion];

  useEffect(() => {
    setCodexPathDraft(settings.codexHomeOverride);
    setCliCodexPathDraft(settings.cliCodexHomeOverride);
  }, [settings.codexHomeOverride, settings.cliCodexHomeOverride, settingsOpen]);

  const saveCodexPath = async () => {
    sfx.playClick();
    await updateSettings({ codexHomeOverride: codexPathDraft.trim() });
    pushToast('success', 'Путь CODEX_HOME обновлён');
  };

  const saveCliCodexPath = async () => {
    sfx.playClick();
    await updateSettings({ cliCodexHomeOverride: cliCodexPathDraft.trim() });
    pushToast('success', 'Папка CLI CODEX_HOME обновлена');
  };

  return (
    <AnimatePresence>
      {settingsOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setSettingsOpen(false)}
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col justify-between border-l border-[#2B2B40] bg-[#0F0F17] p-6 shadow-2xl"
          >
            <div className="flex flex-col gap-4 overflow-y-auto pr-1">
              <div className="flex items-center justify-between border-b border-[#222234] pb-3.5">
                <div>
                  <div
                    className="font-mono-tech text-[10px] font-bold tracking-[0.2em]"
                    style={{ color: comp.accent }}
                  >
                    SYSTEM CONFIG // v2.4.0
                  </div>
                  <h2 className="mt-0.5 font-display text-lg font-extrabold text-white">Настройки</h2>
                </div>
                <button
                  onClick={() => setSettingsOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-xs border border-[#28283D] bg-[#181826] text-[#9A9AB5] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Companion Picker */}
              <div className="rounded-xs border border-[#242438] bg-[#14141F] p-3.5">
                <div className="text-xs font-semibold text-white">Напарница пульта</div>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {(['seren', 'mira'] as CompanionId[]).map((cid) => {
                    const c = COMPANIONS[cid];
                    const active = settings.companion === cid;
                    return (
                      <button
                        key={cid}
                        onClick={() => void selectCompanion(cid)}
                        style={
                          active
                            ? { borderColor: c.accent, backgroundColor: `${c.accent}18` }
                            : undefined
                        }
                        className={`flex items-center gap-2.5 rounded-xs border p-2 text-left transition cursor-pointer ${
                          active ? '' : 'border-[#2A2A3F] bg-[#0E0E16] hover:border-[#3E3E58]'
                        }`}
                      >
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xs bg-[#0A0A10]">
                          <img
                            src={c.sprites.idle}
                            alt={c.name}
                            className="h-full w-full scale-[1.8] object-cover object-[50%_18%]"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-display text-xs font-bold text-white">{c.name}</div>
                          <div className="truncate text-[10px] text-[#8E8EAA]">{c.role}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sound & Immersion */}
              <div className="rounded-xs border border-[#242438] bg-[#14141F] p-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Volume2 className="h-4 w-4" style={{ color: comp.accent }} />
                    <span className="text-xs font-semibold text-white">Тактические звуки пульта</span>
                  </div>
                  <button
                    onClick={() => {
                      const next = !settings.soundEnabled;
                      void updateSettings({ soundEnabled: next });
                      if (next) setTimeout(() => sfx.playSwitch(false), 30);
                    }}
                    style={settings.soundEnabled ? { backgroundColor: comp.accent } : undefined}
                    className={`relative h-5 w-9 rounded-full transition-colors cursor-pointer ${
                      settings.soundEnabled ? '' : 'bg-[#2A2A3F]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                        settings.soundEnabled ? 'translate-x-4' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                {settings.soundEnabled && (
                  <div className="mt-3 flex items-center gap-3">
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={settings.soundVolume}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        sfx.configure(true, v);
                        void updateSettings({ soundVolume: v });
                      }}
                      style={{ accentColor: comp.accent }}
                      className="h-1.5 flex-1 cursor-pointer"
                    />
                    <button
                      onClick={() => sfx.playSwitch(true)}
                      className="rounded-xs border border-white/15 bg-[#1A1C2A] px-2.5 py-1 font-mono-tech text-[11px] text-[#E2E6F5] hover:border-white/35 cursor-pointer"
                    >
                      Тест
                    </button>
                  </div>
                )}
              </div>

              {/* Global Smart Switch Shortcut */}
              <div className="rounded-xs border border-[#242438] bg-[#14141F] p-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Keyboard className="h-4 w-4" style={{ color: comp.accent }} />
                    <span className="text-xs font-semibold text-white">Глобальный хоткей авто-свитча</span>
                  </div>
                  {settings.globalShortcut && (
                    <span
                      className={`rounded-xs px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                        shortcutRegistered
                          ? 'bg-[#34D399]/15 text-[#34D399]'
                          : 'bg-[#F43F5E]/20 text-[#FB7185]'
                      }`}
                    >
                      {shortcutRegistered ? 'ACTIVE' : 'BUSY'}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-[11px] text-[#8E8EAA]">
                  Переключает Codex на лучший свободный слот прямо из терминала или IDE
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                  {SHORTCUT_PRESETS.map((opt) => (
                    <button
                      key={opt.label}
                      onClick={() => {
                        sfx.playClick();
                        void updateSettings({ globalShortcut: opt.value });
                      }}
                      style={
                        settings.globalShortcut === opt.value
                          ? { borderColor: comp.accent, backgroundColor: `${comp.accent}1A`, color: comp.accent }
                          : undefined
                      }
                      className={`rounded-xs border py-1.5 font-mono-tech text-xs font-semibold transition cursor-pointer ${
                        settings.globalShortcut === opt.value
                          ? ''
                          : 'border-[#2A2A3F] bg-[#0E0E16] text-[#9A9AB5] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Behavior Toggles */}
              <div className="flex flex-col gap-2.5">
                <ToggleRow
                  title="Перезапускать Codex Desktop при свитче"
                  desc="Если открыто окно Codex Desktop, мягко перезапустит его, чтобы сразу подхватился новый слот"
                  checked={settings.restartCodexDesktopOnSwitch}
                  accent={comp.accent}
                  onChange={(v) => void updateSettings({ restartCodexDesktopOnSwitch: v })}
                />
                <ToggleRow
                  title="Перезапускать codex daemon при свитче"
                  desc="Если запущен фоновый codex app-server daemon — автоматически обновит сессию"
                  checked={settings.restartDaemonOnSwitch}
                  accent={comp.accent}
                  onChange={(v) => void updateSettings({ restartDaemonOnSwitch: v })}
                />
                <ToggleRow
                  title="Уведомления при свитче хоткеем"
                  desc={`Системное уведомление от ${comp.name} с именем нового слота`}
                  checked={settings.notifyOnGlobalSwitch}
                  accent={comp.accent}
                  onChange={(v) => void updateSettings({ notifyOnGlobalSwitch: v })}
                />
                <ToggleRow
                  title="Сворачивать в трей при закрытии"
                  desc="Быстрый свитч аккаунтов прямо из трея Windows"
                  checked={settings.minimizeToTray}
                  accent={comp.accent}
                  onChange={(v) => void updateSettings({ minimizeToTray: v })}
                />
                <ToggleRow
                  title="Запускать вместе с Windows"
                  desc="Автостарт приложения при входе в систему"
                  checked={settings.launchOnStartup}
                  accent={comp.accent}
                  onChange={(v) => void updateSettings({ launchOnStartup: v })}
                />
                <ToggleRow
                  title="Уменьшить анимации"
                  desc="Отключает параллакс, дыхание напарницы и Switch Cut-In"
                  checked={settings.reducedMotion}
                  accent={comp.accent}
                  onChange={(v) => void updateSettings({ reducedMotion: v })}
                />
              </div>

              {/* Auto-refresh selector */}
              <div className="rounded-xs border border-[#242438] bg-[#14141F] p-3.5">
                <div className="text-xs font-semibold text-white">Фоновое авто-обновление лимитов</div>
                <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                  {[
                    { label: 'Выкл', val: 0 },
                    { label: '10 мин', val: 10 },
                    { label: '15 мин', val: 15 },
                    { label: '30 мин', val: 30 },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      onClick={() => {
                        sfx.playClick();
                        void updateSettings({ autoRefreshMinutes: opt.val });
                      }}
                      style={
                        settings.autoRefreshMinutes === opt.val
                          ? { borderColor: comp.accent, backgroundColor: `${comp.accent}1A`, color: comp.accent }
                          : undefined
                      }
                      className={`rounded-xs border py-1.5 font-mono-tech text-xs font-semibold transition cursor-pointer ${
                        settings.autoRefreshMinutes === opt.val
                          ? ''
                          : 'border-[#2A2A3F] bg-[#0E0E16] text-[#9A9AB5] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Split APP / CLI (CMD) Mode */}
              <div className="rounded-xs border border-[#38BDF8]/30 bg-[#0D141F] p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Terminal className="h-4 w-4 text-[#38BDF8]" />
                    <span className="text-xs font-semibold text-white">
                      Разделение APP / CLI (CMD)
                    </span>
                  </div>
                  <button
                    disabled={isTogglingCliSplit}
                    onClick={() => void toggleCliSplit(!settings.cliSplitEnabled)}
                    style={settings.cliSplitEnabled ? { backgroundColor: '#38BDF8' } : undefined}
                    className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-50 cursor-pointer ${
                      settings.cliSplitEnabled ? '' : 'bg-[#2A2A3F]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                        settings.cliSplitEnabled ? 'translate-x-4' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                <div className="mt-1.5 text-[11px] leading-relaxed text-[#9AB0C9]">
                  В Codex App остаётся один аккаунт (оркестрант), а <code className="text-[#E2F1FF]">codex</code> в CMD/PowerShell работает через отдельный слот. Перехват живёт <strong className="text-white">только пока GPT Manager запущен</strong> — при закрытии или удалении программы <code className="text-[#E2F1FF]">codex</code> мгновенно возвращается на обычный <code className="text-[#E2F1FF]">~/.codex</code>.
                </div>

                {settings.cliSplitEnabled && (
                  <div className="mt-3 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono-tech text-[10px]">
                      <span
                        className={`rounded-xs px-1.5 py-0.5 font-bold ${
                          cliBridge?.pipeActive
                            ? 'bg-[#34D399]/15 text-[#34D399]'
                            : 'bg-[#F59E0B]/15 text-[#FCD34D]'
                        }`}
                      >
                        PIPE: {cliBridge?.pipeActive ? 'LIVE' : 'OFF'}
                      </span>
                      <span
                        className={`rounded-xs px-1.5 py-0.5 font-bold ${
                          cliBridge?.inUserPath
                            ? 'bg-[#38BDF8]/15 text-[#7DD3FC]'
                            : 'bg-[#F59E0B]/15 text-[#FCD34D]'
                        }`}
                      >
                        PATH: {cliBridge?.inUserPath ? 'OK' : 'CHECK'}
                      </span>
                      <button
                        onClick={() => void openCliConfig()}
                        className="ml-auto inline-flex items-center gap-1 rounded-xs border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#7DD3FC] hover:bg-[#38BDF8]/20 cursor-pointer"
                      >
                        <FileCode2 className="h-3 w-3" />
                        Открыть CLI config.toml
                      </button>
                    </div>

                    {cliBridge?.lastError && (
                      <div className="rounded-xs bg-[#F43F5E]/15 px-2 py-1 font-mono-tech text-[11px] text-[#FDA4AF]">
                        ⚠ {cliBridge.lastError}
                      </div>
                    )}

                    <div className="mt-1 flex gap-2">
                      <input
                        value={cliCodexPathDraft}
                        onChange={(e) => setCliCodexPathDraft(e.target.value)}
                        placeholder="CLI home (по умолчанию %USERPROFILE%\.codex-cli)"
                        className="flex-1 rounded-xs border border-[#2A3348] bg-[#090D16] px-2.5 py-1.5 font-mono-tech text-[11px] text-white outline-none focus:border-[#38BDF8]"
                      />
                      <button
                        onClick={() => void saveCliCodexPath()}
                        className="rounded-xs bg-[#1E293B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#38BDF8] hover:text-[#06131D] cursor-pointer"
                      >
                        ОК
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Custom CODEX_HOME */}
              <div className="rounded-xs border border-[#242438] bg-[#14141F] p-3.5">
                <div className="text-xs font-semibold text-white">Папка CODEX_HOME (опционально)</div>
                <div className="mt-2 flex gap-2">
                  <input
                    value={codexPathDraft}
                    onChange={(e) => setCodexPathDraft(e.target.value)}
                    placeholder="По умолчанию (%USERPROFILE%\.codex)"
                    className="flex-1 rounded-xs border border-[#2A2A3F] bg-[#0B0B12] px-2.5 py-1.5 font-mono-tech text-xs text-white outline-none focus:border-[#FF2A5F]"
                  />
                  <button
                    onClick={() => void saveCodexPath()}
                    className="rounded-xs bg-[#26263A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#FF2A5F] cursor-pointer"
                  >
                    ОК
                  </button>
                </div>
              </div>
            </div>

            {/* Security footer with active companion stealth portrait */}
            <div className="mt-4 flex items-center gap-3 rounded-xs border border-[#34D399]/25 bg-[#34D399]/6 p-2.5 text-xs text-[#A7D7C5]">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xs border border-[#34D399]/35 bg-[#0D0D15]">
                <img
                  src={comp.sprites.stealth}
                  alt="DPAPI Vault"
                  className="h-full w-full scale-[1.7] object-cover object-[50%_18%]"
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1 font-mono-tech text-[11px] font-bold text-[#34D399]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  WINDOWS DPAPI ENCRYPTED VAULT
                </div>
                <span>Токены хранятся только локально. Никакой сторонней телеметрии.</span>
              </div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const ToggleRow: React.FC<{
  title: string;
  desc: string;
  checked: boolean;
  accent: string;
  onChange: (val: boolean) => void;
}> = ({ title, desc, checked, accent, onChange }) => (
  <button
    onClick={() => {
      sfx.playClick();
      onChange(!checked);
    }}
    className="flex items-center justify-between gap-3 rounded-xs border border-[#242438] bg-[#14141F] p-3 text-left transition hover:border-[#343450] cursor-pointer"
  >
    <div>
      <div className="text-xs font-semibold text-white">{title}</div>
      <div className="mt-0.5 text-[11px] text-[#8A8AA6]">{desc}</div>
    </div>
    <div
      style={checked ? { backgroundColor: accent } : undefined}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
        checked ? '' : 'bg-[#2A2A3F]'
      }`}
    >
      <span
        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0.5'
        }`}
      />
    </div>
  </button>
);
