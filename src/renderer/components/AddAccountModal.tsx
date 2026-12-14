import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Globe,
  KeyRound,
  Loader2,
  Shield,
  X,
} from 'lucide-react';
import { useManagerStore } from '../store/useManagerStore';
import { COMPANIONS, getAccessGateTip } from '../data/companions';
import { sfx } from '../utils/sound';

export const AddAccountModal: React.FC = () => {
  const {
    addModalOpen,
    loginEvent,
    settings,
    setAddModalOpen,
    startLogin,
    cancelLogin,
    clearLoginEvent,
    importCurrentCodex,
    importAuthFile,
    pushToast,
  } = useManagerStore();

  const comp = COMPANIONS[settings.companion];

  const isRunning =
    loginEvent &&
    (loginEvent.state === 'starting' ||
      loginEvent.state === 'waiting_browser' ||
      loginEvent.state === 'device_code');

  const handleClose = async () => {
    sfx.playClick();
    if (isRunning) {
      await cancelLogin();
    } else {
      clearLoginEvent();
    }
    setAddModalOpen(false);
  };

  const handleIncognito = async (url: string) => {
    sfx.playClick();
    const res = await window.gptManager.openInIncognito(url);
    if (res.ok) {
      pushToast('info', 'Открыто в Инкогнито', res.browser);
    } else {
      sfx.playWarn();
      pushToast('error', 'Не удалось открыть Инкогнито', res.error);
    }
  };

  const handleCopy = async (text: string, label: string) => {
    sfx.playClick();
    await window.gptManager.copyText(text);
    pushToast('info', `${label} скопирован`);
  };

  const spriteSrc =
    loginEvent?.state === 'success'
      ? comp.sprites.hyped
      : loginEvent?.state === 'error'
      ? comp.sprites.warning
      : loginEvent?.authUrl
      ? comp.sprites.stealth
      : comp.sprites.welcome;

  const tip = getAccessGateTip(settings.companion, loginEvent?.state, Boolean(loginEvent?.authUrl));

  return (
    <AnimatePresence>
      {addModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4 backdrop-blur-sm"
          onClick={() => void handleClose()}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="clip-chamfer relative flex w-full max-w-2xl overflow-hidden border border-[#303048] bg-[#11111A] shadow-[0_28px_90px_rgba(0,0,0,0.85)]"
          >
            {/* Accent top bar */}
            <div
              className="absolute inset-x-0 top-0 z-30 h-[2px]"
              style={{
                background: `linear-gradient(90deg, ${comp.accent} 0%, ${comp.secondary} 60%, transparent 100%)`,
              }}
            />

            {/* Left Visual Column: Active Companion */}
            <div className="bg-hud-scanlines relative hidden w-[235px] shrink-0 flex-col justify-between overflow-hidden border-r border-[#242438] bg-gradient-to-b from-[#151622] via-[#0F1019] to-[#0A0A10] sm:flex">
              <div
                className="pointer-events-none absolute -left-8 top-8 h-48 w-48 rounded-full blur-[65px]"
                style={{ backgroundColor: comp.bgTint }}
              />
              <div className="relative z-10 px-4 pt-4">
                <div
                  className="font-mono-tech text-[9px] font-bold tracking-[0.22em]"
                  style={{ color: comp.accent }}
                >
                  {comp.enName} // ACCESS GATE
                </div>
              </div>

              <div className="relative flex flex-1 items-end justify-center overflow-hidden px-2 pt-2">
                <motion.img
                  key={spriteSrc}
                  initial={{ opacity: 0, y: 10, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.2 }}
                  src={spriteSrc}
                  alt={comp.name}
                  className="max-h-[295px] w-auto object-contain object-bottom drop-shadow-[0_14px_28px_rgba(0,0,0,0.85)]"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#0A0A10] to-transparent" />
              </div>

              <div className="relative z-10 border-t border-[#222234] bg-[#0B0B13]/95 p-3.5">
                <div
                  className="font-display text-[10px] font-extrabold tracking-wider"
                  style={{ color: comp.accent }}
                >
                  {comp.name.toUpperCase()}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#D8D8EC]">{tip}</p>
              </div>
            </div>

            {/* Right Interactive Column */}
            <div className="flex min-w-0 flex-1 flex-col p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div
                    className="font-mono-tech text-[10px] font-bold tracking-[0.2em]"
                    style={{ color: comp.accent }}
                  >
                    ISOLATED CODEX_HOME // SAFE AUTH
                  </div>
                  <h2 className="mt-1 font-display text-lg font-extrabold text-white">
                    Добавить аккаунт ChatGPT
                  </h2>
                </div>
                <button
                  onClick={() => void handleClose()}
                  className="flex h-8 w-8 items-center justify-center rounded-xs border border-[#28283D] bg-[#181826] text-[#9A9AB5] transition hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {loginEvent ? (
                <div className="mt-5 flex-1 rounded-xs border border-[#28283E] bg-[#0B0B12] p-4">
                  {loginEvent.state === 'success' ? (
                    <div className="flex flex-col items-center py-4 text-center">
                      <CheckCircle2 className="h-10 w-10 text-[#34D399]" />
                      <div className="mt-2 font-display text-base font-bold text-white">
                        Слот подключён!
                      </div>
                      <div className="mt-1 font-mono-tech text-xs text-[#B4B9D2]">
                        {loginEvent.account?.email}
                      </div>
                      <div className="mt-5 flex gap-2">
                        <button
                          onClick={() => clearLoginEvent()}
                          className="rounded-xs border border-white/15 bg-[#181926] px-4 py-2 text-xs font-semibold text-white transition hover:border-white/35 cursor-pointer"
                        >
                          Добавить ещё один
                        </button>
                        <button
                          onClick={() => void handleClose()}
                          style={{ backgroundColor: comp.accent, color: comp.ctaText }}
                          className="clip-chamfer-sm px-5 py-2 font-display text-xs font-extrabold transition hover:brightness-110 cursor-pointer"
                        >
                          ГОТОВО
                        </button>
                      </div>
                    </div>
                  ) : loginEvent.state === 'error' ? (
                    <div className="flex flex-col gap-3">
                      <div className="font-display text-sm font-bold text-[#FF6B91]">
                        Ошибка авторизации
                      </div>
                      <div className="max-h-28 overflow-auto rounded-xs bg-[#181118] p-2.5 font-mono-tech text-[11px] text-[#FF8CA8]">
                        {loginEvent.message}
                      </div>
                      <button
                        onClick={() => clearLoginEvent()}
                        className="self-start rounded-xs border border-[#303048] bg-[#1A1A28] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#FF3B6B] cursor-pointer"
                      >
                        Попробовать снова
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3.5">
                      <div className="flex items-center gap-2.5">
                        <Loader2 className="h-4 w-4 animate-spin text-[#38F2D6]" />
                        <span className="text-xs font-semibold text-white">
                          {loginEvent.message || 'Ожидаю завершения входа в браузере...'}
                        </span>
                      </div>

                      {loginEvent.deviceCode && (
                        <div className="flex items-center justify-between rounded-xs border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-3.5 py-2.5">
                          <div>
                            <div className="font-mono-tech text-[10px] text-[#7DD3FC]">КОД УСТРОЙСТВА</div>
                            <div className="font-mono-tech text-xl font-bold tracking-[0.2em] text-white">
                              {loginEvent.deviceCode}
                            </div>
                          </div>
                          <button
                            onClick={() => void handleCopy(loginEvent.deviceCode!, 'Код')}
                            className="flex items-center gap-1.5 rounded-xs bg-[#38BDF8] px-3 py-1.5 font-mono-tech text-xs font-bold text-[#06131D] cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Копировать
                          </button>
                        </div>
                      )}

                      {loginEvent.authUrl && (
                        <div className="flex flex-col gap-2">
                          <div className="rounded-xs border border-[#232336] bg-[#12121B] p-2 font-mono-tech text-[10px] text-[#8E8EAA] break-all line-clamp-2">
                            {loginEvent.authUrl}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              onClick={() => void handleIncognito(loginEvent.authUrl!)}
                              style={{ backgroundColor: comp.accent, color: comp.ctaText }}
                              className="clip-chamfer-sm flex flex-1 items-center justify-center gap-1.5 px-3.5 py-2 font-display text-[11px] font-extrabold transition hover:brightness-110 cursor-pointer"
                            >
                              <Shield className="h-3.5 w-3.5" />
                              ОТКРЫТЬ В ИНКОГНИТО
                            </button>
                            <button
                              onClick={() => void window.gptManager.openExternal(loginEvent.authUrl!)}
                              className="flex items-center gap-1.5 rounded-xs border border-[#2C2C44] bg-[#181826] px-3 py-2 text-xs font-medium text-[#E5E5F2] hover:border-white/30 cursor-pointer"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Браузер
                            </button>
                            <button
                              onClick={() => void handleCopy(loginEvent.authUrl!, 'URL')}
                              className="flex items-center gap-1.5 rounded-xs border border-[#2C2C44] bg-[#181826] px-3 py-2 text-xs font-medium text-[#E5E5F2] hover:border-white/30 cursor-pointer"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              Копировать
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex justify-end pt-1">
                        <button
                          onClick={() => void cancelLogin()}
                          className="text-xs text-[#8E8EAA] hover:text-[#FF6B91] cursor-pointer"
                        >
                          Отменить авторизацию
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-5 grid grid-cols-1 gap-2.5">
                  <button
                    onClick={() => void startLogin('oauth')}
                    onMouseEnter={() => sfx.playHover()}
                    style={{
                      borderColor: `${comp.accent}66`,
                      backgroundColor: `${comp.accent}14`,
                    }}
                    className="clip-chamfer-sm group flex items-center justify-between border p-4 text-left transition hover:brightness-115 cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center"
                        style={{ backgroundColor: comp.accent, color: comp.ctaText }}
                      >
                        <Globe className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="font-display text-sm font-bold text-white">
                          Войти через браузер (OAuth)
                        </div>
                        <div className="mt-0.5 text-xs text-[#B5B5CF]">
                          С кнопкой Инкогнито для быстрого добавления 2-го и 3-го аккаунта
                        </div>
                      </div>
                    </div>
                    <span
                      className="ml-2 shrink-0 font-mono-tech text-[11px] font-bold"
                      style={{ color: comp.accent }}
                    >
                      TOP
                    </span>
                  </button>

                  <button
                    onClick={() => void startLogin('device')}
                    onMouseEnter={() => sfx.playHover()}
                    className="flex items-center gap-3.5 rounded-xs border border-[#282A3E] bg-[#161724] p-3.5 text-left transition hover:border-white/25 hover:bg-[#1B1D2E] cursor-pointer"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xs bg-[#38BDF8]/15 text-[#7DD3FC]">
                      <KeyRound className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-white">
                        Вход по коду устройства (Device Auth)
                      </div>
                      <div className="text-xs text-[#9AA0BA]">
                        Удобно для другого профиля браузера или входа с телефона
                      </div>
                    </div>
                  </button>

                  <div className="mt-1 grid grid-cols-2 gap-2.5">
                    <button
                      onClick={() => void importCurrentCodex().then(() => setAddModalOpen(false))}
                      className="flex items-center justify-center gap-2 rounded-xs border border-[#282A3E] bg-[#151622] px-3 py-2.5 text-xs font-medium text-[#D8DCED] transition hover:border-white/30 hover:text-white cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Из ~/.codex
                    </button>
                    <button
                      onClick={() => void importAuthFile()}
                      className="flex items-center justify-center gap-2 rounded-xs border border-[#28283E] bg-[#151520] px-3 py-2.5 text-xs font-medium text-[#D5D5E8] transition hover:border-white/30 hover:text-white cursor-pointer"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      Импорт auth.json
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
