import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ShieldCheck, X } from 'lucide-react';
import { useManagerStore } from '../store/useManagerStore';

export const SettingsDrawer: React.FC = () => {
  const { settingsOpen, settings, setSettingsOpen, updateSettings, pushToast } = useManagerStore();
  const [codexPathDraft, setCodexPathDraft] = useState(settings.codexHomeOverride);

  const saveCodexPath = async () => {
    await updateSettings({ codexHomeOverride: codexPathDraft.trim() });
    pushToast('success', 'Путь CODEX_HOME обновлён');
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
            <div className="flex flex-col gap-5 overflow-y-auto pr-1">
              <div className="flex items-center justify-between border-b border-[#222234] pb-4">
                <div>
                  <div className="font-mono-tech text-[10px] font-bold tracking-[0.2em] text-[#FF2A5F]">
                    SYSTEM CONFIG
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

              {/* Toggles */}
              <div className="flex flex-col gap-3">
                <ToggleRow
                  title="Сворачивать в трей при закрытии"
                  desc="Быстрый свитч аккаунтов прямо из трея Windows"
                  checked={settings.minimizeToTray}
                  onChange={(v) => void updateSettings({ minimizeToTray: v })}
                />
                <ToggleRow
                  title="Перезапускать codex daemon при свитче"
                  desc="Если запущен фоновый codex app-server daemon — автоматически обновит сессию"
                  checked={settings.restartDaemonOnSwitch}
                  onChange={(v) => void updateSettings({ restartDaemonOnSwitch: v })}
                />
                <ToggleRow
                  title="Режим приватности (Privacy Mode)"
                  desc="Маскирует email-адреса для скринов и демонстрации экрана"
                  checked={settings.privacyMode}
                  onChange={(v) => void updateSettings({ privacyMode: v })}
                />
                <ToggleRow
                  title="Уменьшить анимации"
                  desc="Отключает параллакс Эрис и вспышку Switch Cut-In"
                  checked={settings.reducedMotion}
                  onChange={(v) => void updateSettings({ reducedMotion: v })}
                />
              </div>

              {/* Auto-refresh selector */}
              <div className="rounded-xs border border-[#242438] bg-[#14141F] p-3.5">
                <div className="text-xs font-semibold text-white">Фоновое авто-обновление лимитов</div>
                <div className="mt-0.5 text-[11px] text-[#8E8EAA]">
                  Как часто перепроверять 5ч/7д остатки всех слотов в фоне
                </div>
                <div className="mt-3 grid grid-cols-4 gap-1.5">
                  {[
                    { label: 'Выкл', val: 0 },
                    { label: '10 мин', val: 10 },
                    { label: '15 мин', val: 15 },
                    { label: '30 мин', val: 30 },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      onClick={() => void updateSettings({ autoRefreshMinutes: opt.val })}
                      className={`rounded-xs border py-1.5 font-mono-tech text-[11px] font-semibold transition cursor-pointer ${
                        settings.autoRefreshMinutes === opt.val
                          ? 'border-[#C8FF2E] bg-[#C8FF2E]/15 text-[#C8FF2E]'
                          : 'border-[#2A2A3F] bg-[#0E0E16] text-[#9A9AB5] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom CODEX_HOME */}
              <div className="rounded-xs border border-[#242438] bg-[#14141F] p-3.5">
                <div className="text-xs font-semibold text-white">Папка CODEX_HOME (опционально)</div>
                <div className="mt-0.5 text-[11px] text-[#8E8EAA]">
                  По умолчанию используется <code className="font-mono-tech text-[#C8FF2E]">~/.codex</code>
                </div>
                <div className="mt-2.5 flex gap-2">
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
                    Сохранить
                  </button>
                </div>
              </div>
            </div>

            {/* Security footer */}
            <div className="mt-4 flex items-center gap-2.5 rounded-xs border border-[#C8FF2E]/25 bg-[#C8FF2E]/5 p-3 text-[11px] text-[#B8C49A]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#C8FF2E]" />
              <span>
                Все токены хранятся локально в <code className="font-mono-tech">%APPDATA%\GPT-Manager</code> и
                шифруются нативным Windows DPAPI. Никакой сторонней телеметрии.
              </span>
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
  onChange: (val: boolean) => void;
}> = ({ title, desc, checked, onChange }) => (
  <button
    onClick={() => onChange(!checked)}
    className="flex items-center justify-between gap-3 rounded-xs border border-[#242438] bg-[#14141F] p-3.5 text-left transition hover:border-[#343450] cursor-pointer"
  >
    <div>
      <div className="text-xs font-semibold text-white">{title}</div>
      <div className="mt-0.5 text-[11px] text-[#8A8AA6]">{desc}</div>
    </div>
    <div
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
        checked ? 'bg-[#FF2A5F]' : 'bg-[#2A2A3F]'
      }`}
    >
      <span
        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0.5'
        }`}
      />
    </div>
  </button>
);
